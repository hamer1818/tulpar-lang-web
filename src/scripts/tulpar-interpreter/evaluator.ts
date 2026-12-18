import type {
	Node,
	Program,
	VarDecl,
	Assign,
	BinaryOp,
	LogicalOp,
	Conditional,
	UnaryOp,
	Postfix,
	Call,
	IndexExpr,
	MemberExpr,
	IntLit,
	FloatLit,
	StringLit,
	BoolLit,
	Identifier,
	ArrayLit,
	ObjectLit,
	Block,
	IfStmt,
	WhileStmt,
	ForStmt,
	ForInStmt,
	FuncDecl,
	ReturnStmt,
	TryStmt,
	ThrowStmt,
	ExprStmt,
	ImportStmt,
	MatchExpr,
	MatchPattern,
	StructDecl,
} from './ast.ts';
import {
	BreakSignal,
	ContinueSignal,
	Env,
	NULL,
	ReturnSignal,
	TulparError,
	TulparThrow,
	VOID,
	copyValue,
	formatValue,
	isTruthy,
	makeArr,
	makeBool,
	makeFloat,
	makeInt,
	makeObj,
	makeStr,
	valuesEqual,
} from './values.ts';
import type { StructDef, Value } from './values.ts';
import { messages, type Locale } from './i18n.ts';

export interface RunOptions {
	stdout: (line: string) => void;
	maxOps?: number; // execution-step ceiling to keep the browser alive
	locale?: Locale;
}

export interface RunContext {
	stdout: (s: string) => void;
	ops: number;
	maxOps: number;
	msg: ReturnType<typeof messages>;
}

// The built-in type names a declaration can carry; anything else is a struct.
const BUILTIN_TYPES = new Set([
	'int', 'float', 'str', 'bool', 'void', 'json',
	'array', 'arrayInt', 'arrayFloat', 'arrayStr', 'arrayBool', 'arrayJson',
]);

export class Evaluator {
	private globalEnv = new Env(null);
	private ctx: RunContext;
	private structs = new Map<string, StructDef>();
	/** Methods by `Type.name`; each takes `self` as its first parameter. */
	private methods = new Map<string, Value>();

	constructor(opts: RunOptions) {
		this.ctx = {
			stdout: opts.stdout,
			ops: 0,
			maxOps: opts.maxOps ?? 5_000_000,
			msg: messages(opts.locale ?? 'en'),
		};
	}

	get globals(): Env {
		return this.globalEnv;
	}

	run(program: Program): void {
		// First pass: hoist struct and function declarations so they can be
		// used before the line that declares them.
		for (const stmt of program.body) {
			if (stmt.kind === 'StructDecl') this.declareStruct(stmt as StructDecl);
		}
		for (const stmt of program.body) {
			if (stmt.kind === 'FuncDecl') {
				this.execFuncDecl(stmt as FuncDecl, this.globalEnv);
			}
		}
		for (const stmt of program.body) {
			if (stmt.kind === 'FuncDecl' || stmt.kind === 'StructDecl') continue;
			this.execStmt(stmt, this.globalEnv);
		}
	}

	private declareStruct(node: StructDecl): void {
		this.structs.set(node.name, {
			name: node.name,
			fields: node.fields,
			isValue: node.fields.every((f) => f.type === 'int' || f.type === 'float' || f.type === 'bool'),
		});
	}

	/** A struct whose fields were never set: zeros for a value struct, no fields otherwise. */
	private emptyStruct(def: StructDef): Value {
		const fields = new Map<string, Value>();
		if (def.isValue) for (const f of def.fields) fields.set(f.name, defaultForType(f.type));
		return { kind: 'struct', def, fields };
	}

	/** `v` as a `def`: from a literal such as `{ ad: "Ada", yas: 36 }`, or another struct. */
	private toStruct(v: Value, def: StructDef, line?: number): Value {
		if (v.kind === 'struct') {
			if (v.def !== def) throw new TulparError(`Cannot use a ${v.def.name} as a ${def.name}`, line);
			return copyValue(v);
		}
		if (v.kind === 'object') {
			const s = this.emptyStruct(def) as Extract<Value, { kind: 'struct' }>;
			for (const [key, val] of v.value) {
				const field = def.fields.find((f) => f.name === key);
				if (!field) throw new TulparError(`'${def.name}' has no field '${key}'`, line);
				s.fields.set(key, this.convert(val, field.type, line));
			}
			return s;
		}
		if (v.kind === 'void' || v.kind === 'null') return this.emptyStruct(def);
		throw new TulparError(`Cannot use ${v.kind} as a ${def.name}`, line);
	}

	/**
	 * A value going into a place declared as `declType` (a variable, a
	 * parameter or a struct field); `undefined` gives that type's default.
	 */
	private convert(v: Value | undefined, declType: string, line?: number): Value {
		if (BUILTIN_TYPES.has(declType)) {
			return v === undefined ? defaultForType(declType) : coerceToDeclType(copyValue(v), declType);
		}
		if (declType.endsWith('[]')) {
			const def = this.structOf(declType.slice(0, -2), line);
			if (!def.isValue) {
				throw new TulparError(
					`'${declType}': a struct array needs a struct whose fields are all int/bool/float; use \`array\` for ${def.name}`,
					line,
				);
			}
			if (v === undefined) return makeArr([]);
			if (v.kind !== 'array') throw new TulparError(`Cannot use ${v.kind} as ${declType}`, line);
			return makeArr(v.value.map((item) => this.toStruct(item, def, line)));
		}
		const def = this.structOf(declType, line);
		return v === undefined ? this.emptyStruct(def) : this.toStruct(v, def, line);
	}

	private structOf(name: string, line?: number): StructDef {
		const def = this.structs.get(name);
		if (!def) throw new TulparError(`Unknown type '${name}'`, line);
		return def;
	}

	private tick(line?: number): void {
		this.ctx.ops++;
		if (this.ctx.ops > this.ctx.maxOps) {
			throw new TulparError(
				this.ctx.msg.execLimit(this.ctx.maxOps.toLocaleString()),
				line,
			);
		}
	}

	private execStmt(node: Node, env: Env): void {
		this.tick(node.line);
		switch (node.kind) {
			case 'VarDecl':
				this.execVarDecl(node, env);
				return;
			case 'ExprStmt':
				this.evaluate((node as ExprStmt).expr, env);
				return;
			case 'Block':
				this.execBlock(node as Block, new Env(env));
				return;
			case 'If':
				this.execIf(node as IfStmt, env);
				return;
			case 'While':
				this.execWhile(node as WhileStmt, env);
				return;
			case 'For':
				this.execFor(node as ForStmt, env);
				return;
			case 'ForIn':
				this.execForIn(node as ForInStmt, env);
				return;
			case 'FuncDecl':
				this.execFuncDecl(node as FuncDecl, env);
				return;
			case 'StructDecl':
				this.declareStruct(node as StructDecl);
				return;
			case 'Return': {
				const r = node as ReturnStmt;
				const v = r.value ? this.evaluate(r.value, env) : VOID;
				throw new ReturnSignal(copyValue(v));
			}
			case 'Break':
				throw new BreakSignal();
			case 'Continue':
				throw new ContinueSignal();
			case 'Try':
				this.execTry(node as TryStmt, env);
				return;
			case 'Throw': {
				const t = node as ThrowStmt;
				const v = this.evaluate(t.value, env);
				throw new TulparThrow(v);
			}
			case 'Import':
				// Modules are not loaded in the playground. Silently ignore.
				return;
			default:
				throw new TulparError(`Unsupported statement: ${node.kind}`, node.line);
		}
	}

	private execVarDecl(node: VarDecl, env: Env): void {
		const init = node.init ? this.evaluate(node.init, env) : undefined;
		env.define(node.name, this.convert(init, node.declType, node.line));
	}

	private execBlock(node: Block, env: Env): void {
		for (const s of node.body) {
			this.execStmt(s, env);
		}
	}

	private execIf(node: IfStmt, env: Env): void {
		const cond = this.evaluate(node.cond, env);
		if (isTruthy(cond)) {
			this.execStmt(node.then, env);
		} else if (node.else_) {
			this.execStmt(node.else_, env);
		}
	}

	private execWhile(node: WhileStmt, env: Env): void {
		while (true) {
			const c = this.evaluate(node.cond, env);
			if (!isTruthy(c)) break;
			try {
				this.execStmt(node.body, env);
			} catch (e) {
				if (e instanceof BreakSignal) break;
				if (e instanceof ContinueSignal) continue;
				throw e;
			}
		}
	}

	private execFor(node: ForStmt, env: Env): void {
		const loopEnv = new Env(env);
		if (node.init) this.execStmt(node.init, loopEnv);
		while (true) {
			if (node.cond) {
				const c = this.evaluate(node.cond, loopEnv);
				if (!isTruthy(c)) break;
			}
			try {
				this.execStmt(node.body, loopEnv);
			} catch (e) {
				if (e instanceof BreakSignal) break;
				if (e instanceof ContinueSignal) {
					// fall through to update
				} else {
					throw e;
				}
			}
			if (node.update) this.evaluate(node.update, loopEnv);
		}
	}

	private execForIn(node: ForInStmt, env: Env): void {
		const iter = this.evaluate(node.iter, env);
		const loopEnv = new Env(env);
		loopEnv.define(node.varName, NULL);
		const items = iterableValues(iter, node.line);
		for (const item of items) {
			loopEnv.set(node.varName, copyValue(item));
			try {
				this.execStmt(node.body, loopEnv);
			} catch (e) {
				if (e instanceof BreakSignal) break;
				if (e instanceof ContinueSignal) continue;
				throw e;
			}
		}
	}

	private execFuncDecl(node: FuncDecl, env: Env): void {
		if (node.receiver) {
			// func Type.name(...): `self` is an implicit first parameter.
			this.methods.set(`${node.receiver}.${node.name}`, {
				kind: 'function',
				name: `${node.receiver}.${node.name}`,
				params: [{ name: 'self', declType: node.receiver }, ...node.params],
				body: node.body,
				closure: env,
			});
			return;
		}
		const fn: Value = {
			kind: 'function',
			name: node.name,
			params: node.params,
			body: node.body,
			closure: env,
		};
		env.define(node.name, fn);
	}

	private execTry(node: TryStmt, env: Env): void {
		try {
			this.execStmt(node.body, new Env(env));
		} catch (e) {
			if (e instanceof TulparThrow) {
				if (node.catchBody) {
					const catchEnv = new Env(env);
					if (node.catchVar) catchEnv.define(node.catchVar, e.value);
					this.execStmt(node.catchBody, catchEnv);
				} else {
					if (node.finallyBody) this.execStmt(node.finallyBody, new Env(env));
					throw e;
				}
			} else {
				if (node.finallyBody) this.execStmt(node.finallyBody, new Env(env));
				throw e;
			}
		}
		if (node.finallyBody) this.execStmt(node.finallyBody, new Env(env));
	}

	// === Expressions ===

	evaluate(node: Node, env: Env): Value {
		this.tick(node.line);
		switch (node.kind) {
			case 'IntLit':
				return makeInt((node as IntLit).value);
			case 'FloatLit':
				return makeFloat((node as FloatLit).value);
			case 'StringLit':
				return makeStr((node as StringLit).value);
			case 'BoolLit':
				return makeBool((node as BoolLit).value);
			case 'NullLit':
				return NULL;
			case 'Identifier': {
				const id = node as Identifier;
				const v = env.get(id.name);
				if (v === undefined) {
					throw new TulparError(`Undefined name '${id.name}'`, node.line);
				}
				return v;
			}
			case 'ArrayLit': {
				const arr = node as ArrayLit;
				return makeArr(arr.elements.map((e) => this.evaluate(e, env)));
			}
			case 'ObjectLit': {
				const obj = node as ObjectLit;
				const pairs: [string, Value][] = obj.pairs.map((p) => [
					p.key,
					this.evaluate(p.value, env),
				]);
				return makeObj(pairs);
			}
			case 'BinaryOp':
				return this.evalBinary(node as BinaryOp, env);
			case 'LogicalOp':
				return this.evalLogical(node as LogicalOp, env);
			case 'Conditional': {
				// Lazy: evaluate the condition, then ONLY the taken branch.
				const c = node as Conditional;
				return isTruthy(this.evaluate(c.cond, env))
					? this.evaluate(c.then, env)
					: this.evaluate(c.otherwise, env);
			}
			case 'UnaryOp':
				return this.evalUnary(node as UnaryOp, env);
			case 'Postfix':
				return this.evalPostfix(node as Postfix, env);
			case 'Assign':
				return this.evalAssign(node as Assign, env);
			case 'Call':
				return this.evalCall(node as Call, env);
			case 'Index':
				return this.evalIndex(node as IndexExpr, env);
			case 'Member':
				return this.evalMember(node as MemberExpr, env);
			case 'ExprStmt':
				return this.evaluate((node as ExprStmt).expr, env);
			case 'Match':
				return this.evalMatch(node as MatchExpr, env);
		}
		throw new TulparError(`Unsupported expression: ${node.kind}`, node.line);
	}

	// First arm whose pattern matches wins. A block body executes for effect
	// (statement position) and yields void; an expression body yields its value.
	private evalMatch(node: MatchExpr, env: Env): Value {
		const subject = this.evaluate(node.subject, env);
		for (const arm of node.arms) {
			for (const pat of arm.patterns) {
				if (this.matchPattern(pat, subject, env)) {
					if (arm.body.kind === 'Block') {
						this.execStmt(arm.body, env);
						return VOID;
					}
					return this.evaluate(arm.body, env);
				}
			}
		}
		return VOID; // no arm matched (an `_` arm avoids this)
	}

	private matchPattern(pat: MatchPattern, subject: Value, env: Env): boolean {
		if (pat.kind === 'wildcard') return true;
		if (pat.kind === 'literal') {
			return valuesEqual(this.evaluate(pat.value!, env), subject);
		}
		// range: inclusive lo..hi, numeric only
		const lo = this.evaluate(pat.lo!, env);
		const hi = this.evaluate(pat.hi!, env);
		const n = this.asNumber(subject);
		const a = this.asNumber(lo);
		const b = this.asNumber(hi);
		if (n === null || a === null || b === null) return false;
		return n >= a && n <= b;
	}

	private asNumber(v: Value): number | null {
		return v.kind === 'int' || v.kind === 'float' ? v.value : null;
	}

	private evalBinary(node: BinaryOp, env: Env): Value {
		const left = this.evaluate(node.left, env);
		const right = this.evaluate(node.right, env);
		return applyBinary(node.op, left, right, node.line);
	}

	private evalLogical(node: LogicalOp, env: Env): Value {
		const left = this.evaluate(node.left, env);
		if (node.op === '&&') {
			if (!isTruthy(left)) return makeBool(false);
			const right = this.evaluate(node.right, env);
			return makeBool(isTruthy(right));
		}
		// ||
		if (isTruthy(left)) return makeBool(true);
		const right = this.evaluate(node.right, env);
		return makeBool(isTruthy(right));
	}

	private evalUnary(node: UnaryOp, env: Env): Value {
		const v = this.evaluate(node.operand, env);
		switch (node.op) {
			case '-':
				if (v.kind === 'int') return makeInt(-v.value);
				if (v.kind === 'float') return makeFloat(-v.value);
				throw new TulparError(`Cannot negate ${v.kind}`, node.line);
			case '+':
				return v;
			case '!':
				return makeBool(!isTruthy(v));
		}
	}

	private evalPostfix(node: Postfix, env: Env): Value {
		const old = this.evaluate(node.operand, env);
		const delta = node.op === '++' ? 1 : -1;
		let next: Value;
		if (old.kind === 'int') next = makeInt(old.value + delta);
		else if (old.kind === 'float') next = makeFloat(old.value + delta);
		else throw new TulparError(`Cannot ${node.op} non-numeric`, node.line);
		this.assignTo(node.operand, next, env);
		return old;
	}

	private evalAssign(node: Assign, env: Env): Value {
		let next: Value;
		if (node.op === '=') {
			next = this.evaluate(node.value, env);
		} else {
			const cur = this.evaluate(node.target, env);
			const rhs = this.evaluate(node.value, env);
			const op = node.op[0]; // strip the trailing '='
			next = applyBinary(op, cur, rhs, node.line);
		}
		this.assignTo(node.target, next, env);
		return next;
	}

	private assignTo(target: Node, value: Value, env: Env): void {
		value = copyValue(value);
		if (target.kind === 'Identifier') {
			const name = (target as Identifier).name;
			if (env.has(name)) env.set(name, value);
			else env.define(name, value);
			return;
		}
		if (target.kind === 'Index') {
			const t = target as IndexExpr;
			const container = this.evaluate(t.target, env);
			const idx = this.evaluate(t.index, env);
			assignIndex(container, idx, value, t.line);
			return;
		}
		if (target.kind === 'Member') {
			const t = target as MemberExpr;
			const container = this.evaluate(t.target, env);
			if (container.kind === 'struct') {
				const field = container.def.fields.find((f) => f.name === t.name);
				if (!field) throw new TulparError(`'${container.def.name}' has no field '${t.name}'`, t.line);
				container.fields.set(t.name, this.convert(value, field.type, t.line));
				return;
			}
			if (container.kind !== 'object') {
				throw new TulparError('Member assignment on non-object', t.line);
			}
			container.value.set(t.name, value);
			return;
		}
		throw new TulparError('Invalid assignment target', target.line);
	}

	private evalCall(node: Call, env: Env): Value {
		if (node.callee.kind === 'Member') {
			const m = node.callee as MemberExpr;
			// Type.method(x): a method called through its struct's name.
			if (m.target.kind === 'Identifier') {
				const typeName = (m.target as Identifier).name;
				if (this.structs.has(typeName) && !env.has(typeName)) {
					const method = this.methods.get(`${typeName}.${m.name}`);
					if (!method) throw new TulparError(`'${typeName}' has no method '${m.name}'`, node.line);
					return this.callValue(method, node.args.map((a) => this.evaluate(a, env)), node.line);
				}
			}
			const target = this.evaluate(m.target, env);
			if (target.kind === 'struct') {
				// x.name(...): the struct's method, or else a function whose
				// first parameter is the struct (`area(r)` is `r.area()`).
				const args = [target, ...node.args.map((a) => this.evaluate(a, env))];
				const method = this.methods.get(`${target.def.name}.${m.name}`);
				// The compiler (v3.49) finds `x.name()` methods only on value
				// structs; on one with a str or array field the call fails at
				// run time, so it does here too.
				if (method && target.def.isValue) return this.callValue(method, args, node.line);
				const fn = env.get(m.name);
				if (fn && (fn.kind === 'function' || fn.kind === 'native')) return this.callValue(fn, args, node.line);
				if (method) {
					throw new TulparError(
						`'${m.name}' is neither a function nor a field holding a closure. Methods called as x.${m.name}() work only on structs whose fields are all int/float/bool; for ${target.def.name}, write func ${m.name}(${target.def.name} x) instead`,
						node.line,
					);
				}
				throw new TulparError(`'${target.def.name}' has no method '${m.name}'`, node.line);
			}
			// A json field holding a function.
			const callee = this.readMember(target, m.name, m.line);
			return this.callValue(callee, node.args.map((a) => this.evaluate(a, env)), node.line);
		}
		const callee = this.evaluate(node.callee, env);
		return this.callValue(callee, node.args.map((a) => this.evaluate(a, env)), node.line);
	}

	private callValue(callee: Value, args: Value[], line: number): Value {
		const node = { line };
		if (callee.kind === 'native') {
			try {
				return callee.fn(args.map(copyValue));
			} catch (e) {
				if (e instanceof TulparError) throw e;
				if (e instanceof TulparThrow) throw e;
				throw new TulparError(
					`Error in '${callee.name}': ${(e as Error).message}`,
					node.line,
				);
			}
		}
		if (callee.kind === 'function') {
			const callEnv = new Env(callee.closure);
			for (let i = 0; i < callee.params.length; i++) {
				const p = callee.params[i];
				const arg = i < args.length ? args[i] : VOID;
				callEnv.define(p.name, p.declType ? this.convert(arg, p.declType, line) : copyValue(arg));
			}
			try {
				this.execStmt(callee.body, callEnv);
			} catch (e) {
				if (e instanceof ReturnSignal) return e.value;
				throw e;
			}
			return VOID;
		}
		throw new TulparError(`Not callable: ${callee.kind}`, node.line);
	}

	private evalIndex(node: IndexExpr, env: Env): Value {
		const target = this.evaluate(node.target, env);
		const idx = this.evaluate(node.index, env);
		return readIndex(target, idx, node.line);
	}

	private evalMember(node: MemberExpr, env: Env): Value {
		return this.readMember(this.evaluate(node.target, env), node.name, node.line);
	}

	private readMember(target: Value, name: string, line: number): Value {
		if (target.kind === 'object') {
			const v = target.value.get(name);
			return v ?? NULL;
		}
		// A struct field that was never set reads as 0, as in the compiler.
		if (target.kind === 'struct') return target.fields.get(name) ?? makeInt(0);
		throw new TulparError(`Cannot read member '${name}' on ${target.kind}`, line);
	}
}

// === Helpers ===

function coerceToDeclType(v: Value, declType: string): Value {
	if (!declType) return v;
	switch (declType) {
		case 'int':
			if (v.kind === 'int') return v;
			if (v.kind === 'float') return makeInt(v.value);
			if (v.kind === 'bool') return makeInt(v.value ? 1 : 0);
			if (v.kind === 'str') {
				const n = parseInt(v.value, 10);
				return Number.isNaN(n) ? makeInt(0) : makeInt(n);
			}
			return v;
		case 'float':
			if (v.kind === 'float') return v;
			if (v.kind === 'int') return makeFloat(v.value);
			if (v.kind === 'str') {
				const n = parseFloat(v.value);
				return Number.isNaN(n) ? makeFloat(0) : makeFloat(n);
			}
			return v;
		case 'str':
			if (v.kind === 'str') return v;
			return makeStr(formatValue(v));
		case 'bool':
			if (v.kind === 'bool') return v;
			return makeBool(isTruthy(v));
		default:
			return v;
	}
}

function defaultForType(declType: string): Value {
	switch (declType) {
		case 'int':
			return makeInt(0);
		case 'float':
			return makeFloat(0);
		case 'str':
			return makeStr('');
		case 'bool':
			return makeBool(false);
		case 'array':
		case 'arrayInt':
		case 'arrayFloat':
		case 'arrayStr':
		case 'arrayBool':
			return makeArr([]);
		case 'arrayJson':
		case 'json':
			return makeObj();
		default:
			return NULL;
	}
}

function applyBinary(op: string, a: Value, b: Value, line?: number): Value {
	if (op === '+') {
		if (a.kind === 'str' || b.kind === 'str') {
			return makeStr(formatValue(a) + formatValue(b));
		}
		if (a.kind === 'array' && b.kind === 'array') {
			return makeArr([...a.value, ...b.value]);
		}
		return numericOp(a, b, '+', line);
	}
	if (op === '-' || op === '*' || op === '/' || op === '%') {
		return numericOp(a, b, op, line);
	}
	// The compiler (v3.49) has no struct equality: `==` on a struct is
	// always false, even against itself, and `!=` always true.
	if ((op === '==' || op === '!=') && (a.kind === 'struct' || b.kind === 'struct')) return makeBool(op === '!=');
	if (op === '==') return makeBool(valuesEqual(a, b));
	if (op === '!=') return makeBool(!valuesEqual(a, b));
	if (op === '<' || op === '>' || op === '<=' || op === '>=') {
		return compareOp(a, b, op, line);
	}
	throw new TulparError(`Unsupported operator '${op}'`, line);
}

function numericOp(a: Value, b: Value, op: string, line?: number): Value {
	if (
		(a.kind !== 'int' && a.kind !== 'float') ||
		(b.kind !== 'int' && b.kind !== 'float')
	) {
		throw new TulparError(`Cannot apply '${op}' to ${a.kind} and ${b.kind}`, line);
	}
	const isFloat = a.kind === 'float' || b.kind === 'float';
	const x = a.value;
	const y = b.value;
	let r: number;
	switch (op) {
		case '+':
			r = x + y;
			break;
		case '-':
			r = x - y;
			break;
		case '*':
			r = x * y;
			break;
		case '/':
			if (y === 0) throw new TulparError('Division by zero', line);
			if (isFloat) r = x / y;
			else r = Math.trunc(x / y);
			break;
		case '%':
			if (y === 0) throw new TulparError('Modulo by zero', line);
			r = x % y;
			break;
		default:
			throw new TulparError(`Unsupported numeric op '${op}'`, line);
	}
	return isFloat ? makeFloat(r) : makeInt(r);
}

function compareOp(a: Value, b: Value, op: string, line?: number): Value {
	let cmp: number;
	if (
		(a.kind === 'int' || a.kind === 'float') &&
		(b.kind === 'int' || b.kind === 'float')
	) {
		cmp = a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
	} else if (a.kind === 'str' && b.kind === 'str') {
		cmp = a.value < b.value ? -1 : a.value > b.value ? 1 : 0;
	} else {
		throw new TulparError(`Cannot compare ${a.kind} and ${b.kind}`, line);
	}
	switch (op) {
		case '<':
			return makeBool(cmp < 0);
		case '>':
			return makeBool(cmp > 0);
		case '<=':
			return makeBool(cmp <= 0);
		case '>=':
			return makeBool(cmp >= 0);
	}
	return makeBool(false);
}

function readIndex(container: Value, idx: Value, line?: number): Value {
	if (container.kind === 'array') {
		if (idx.kind !== 'int' && idx.kind !== 'float') {
			throw new TulparError('Array index must be integer', line);
		}
		const i = Math.trunc(idx.value);
		if (i < 0 || i >= container.value.length) {
			throw new TulparError(`Array index out of range: ${i}`, line);
		}
		return container.value[i];
	}
	if (container.kind === 'object') {
		const key = idx.kind === 'str' ? idx.value : formatValue(idx);
		const v = container.value.get(key);
		return v ?? NULL;
	}
	if (container.kind === 'str') {
		if (idx.kind !== 'int' && idx.kind !== 'float') {
			throw new TulparError('String index must be integer', line);
		}
		const i = Math.trunc(idx.value);
		if (i < 0 || i >= container.value.length) {
			throw new TulparError(`String index out of range: ${i}`, line);
		}
		return makeStr(container.value[i]);
	}
	throw new TulparError(`Cannot index ${container.kind}`, line);
}

function assignIndex(container: Value, idx: Value, value: Value, line?: number): void {
	if (container.kind === 'array') {
		if (idx.kind !== 'int' && idx.kind !== 'float') {
			throw new TulparError('Array index must be integer', line);
		}
		const i = Math.trunc(idx.value);
		while (container.value.length <= i) container.value.push(NULL);
		container.value[i] = value;
		return;
	}
	if (container.kind === 'object') {
		const key = idx.kind === 'str' ? idx.value : formatValue(idx);
		container.value.set(key, value);
		return;
	}
	throw new TulparError(`Cannot assign index on ${container.kind}`, line);
}

function iterableValues(v: Value, line?: number): Value[] {
	if (v.kind === 'array') return v.value;
	if (v.kind === 'object') return Array.from(v.value.keys()).map((k) => makeStr(k));
	if (v.kind === 'str') return Array.from(v.value).map((c) => makeStr(c));
	throw new TulparError(`Cannot iterate ${v.kind}`, line);
}
