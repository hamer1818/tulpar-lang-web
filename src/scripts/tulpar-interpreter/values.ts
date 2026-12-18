import type { Node } from './ast.ts';

export type Value =
	| { kind: 'int'; value: number }
	| { kind: 'float'; value: number }
	| { kind: 'str'; value: string }
	| { kind: 'bool'; value: boolean }
	| { kind: 'array'; value: Value[] }
	| { kind: 'object'; value: Map<string, Value> }
	| { kind: 'null' }
	| { kind: 'void' }
	| {
			kind: 'function';
			name: string;
			params: { name: string; declType: string | null }[];
			body: Node;
			closure: Env;
	  }
	| {
			kind: 'native';
			name: string;
			fn: (args: Value[]) => Value;
	  }
	| { kind: 'struct'; def: StructDef; fields: Map<string, Value> };

/** A `struct` / `type` declaration: its fields in declaration order. */
export interface StructDef {
	name: string;
	fields: { name: string; type: string }[];
	/**
	 * Every field is int, float or bool. The compiler keeps such a struct
	 * unboxed: assigning, passing or returning it copies it. Any other
	 * struct is a reference, shared the same way as arrays and json.
	 */
	isValue: boolean;
}

/** A copy where the compiler copies (value structs); the value itself otherwise. */
export function copyValue(v: Value): Value {
	if (v.kind !== 'struct' || !v.def.isValue) return v;
	return { kind: 'struct', def: v.def, fields: new Map(v.fields) };
}

export class TulparError extends Error {
	line?: number;
	col?: number;
	constructor(message: string, line?: number, col?: number) {
		super(message);
		this.line = line;
		this.col = col;
	}
}

export class TulparThrow {
	value: Value;
	constructor(value: Value) {
		this.value = value;
	}
}

export class ReturnSignal {
	value: Value;
	constructor(value: Value) {
		this.value = value;
	}
}

export class BreakSignal {}
export class ContinueSignal {}

export class Env {
	private vars = new Map<string, Value>();
	parent: Env | null;
	constructor(parent: Env | null = null) {
		this.parent = parent;
	}

	define(name: string, value: Value): void {
		this.vars.set(name, value);
	}

	get(name: string): Value | undefined {
		if (this.vars.has(name)) return this.vars.get(name);
		if (this.parent) return this.parent.get(name);
		return undefined;
	}

	set(name: string, value: Value): boolean {
		if (this.vars.has(name)) {
			this.vars.set(name, value);
			return true;
		}
		if (this.parent) return this.parent.set(name, value);
		return false;
	}

	defineOrSet(name: string, value: Value): void {
		if (!this.set(name, value)) this.define(name, value);
	}

	has(name: string): boolean {
		if (this.vars.has(name)) return true;
		return this.parent ? this.parent.has(name) : false;
	}
}

export const NULL: Value = { kind: 'null' };
export const VOID: Value = { kind: 'void' };

export function makeInt(n: number): Value {
	return { kind: 'int', value: Math.trunc(n) };
}
export function makeFloat(n: number): Value {
	return { kind: 'float', value: n };
}
export function makeStr(s: string): Value {
	return { kind: 'str', value: s };
}
export function makeBool(b: boolean): Value {
	return { kind: 'bool', value: b };
}
export function makeArr(items: Value[]): Value {
	return { kind: 'array', value: items };
}
export function makeObj(pairs: [string, Value][] = []): Value {
	const m = new Map<string, Value>();
	for (const [k, v] of pairs) m.set(k, v);
	return { kind: 'object', value: m };
}

export function isTruthy(v: Value): boolean {
	switch (v.kind) {
		case 'bool':
			return v.value;
		case 'int':
		case 'float':
			return v.value !== 0;
		case 'str':
			return v.value.length > 0;
		case 'array':
			return v.value.length > 0;
		case 'object':
			return v.value.size > 0;
		case 'null':
		case 'void':
			return false;
		default:
			return true;
	}
}

export function valuesEqual(a: Value, b: Value): boolean {
	if ((a.kind === 'int' || a.kind === 'float') && (b.kind === 'int' || b.kind === 'float')) {
		return a.value === b.value;
	}
	if (a.kind !== b.kind) return false;
	switch (a.kind) {
		case 'str':
			return a.value === (b as { value: string }).value;
		case 'bool':
			return a.value === (b as { value: boolean }).value;
		case 'null':
		case 'void':
			return true;
		case 'array': {
			const ba = b as Extract<Value, { kind: 'array' }>;
			if (a.value.length !== ba.value.length) return false;
			for (let i = 0; i < a.value.length; i++) {
				if (!valuesEqual(a.value[i], ba.value[i])) return false;
			}
			return true;
		}
		case 'object': {
			const bo = b as Extract<Value, { kind: 'object' }>;
			if (a.value.size !== bo.value.size) return false;
			for (const [k, v] of a.value) {
				if (!bo.value.has(k)) return false;
				if (!valuesEqual(v, bo.value.get(k)!)) return false;
			}
			return true;
		}
		default:
			return a === b;
	}
}

/**
 * Format a value the same way Tulpar's runtime print does:
 * - int  -> %lld
 * - float -> the shortest text that reads back as the same number
 * - str  -> raw chars
 * - bool -> "true" / "false"
 * - array -> [a, b, c]
 * - object -> {"key": value, ...}
 * - struct -> Name { field: value, ... } (fields never set are left out)
 */
export function formatValue(v: Value): string {
	switch (v.kind) {
		case 'int':
			return String(v.value);
		case 'float':
			return formatFloat(v.value);
		case 'str':
			return v.value;
		case 'bool':
			return v.value ? 'true' : 'false';
		case 'null':
			return 'null';
		case 'void':
			return 'void';
		case 'array':
			return '[' + v.value.map(formatValueQuoted).join(', ') + ']';
		case 'object': {
			const parts: string[] = [];
			for (const [k, val] of v.value) {
				parts.push('"' + k + '": ' + formatValueQuoted(val));
			}
			return '{' + parts.join(', ') + '}';
		}
		case 'function':
			return `<func ${v.name}>`;
		case 'native':
			return `<native ${v.name}>`;
		case 'struct': {
			const parts: string[] = [];
			for (const f of v.def.fields) {
				const val = v.fields.get(f.name);
				if (val) parts.push(`${f.name}: ${formatValueQuoted(val)}`);
			}
			return parts.length ? `${v.def.name} { ${parts.join(', ')} }` : `${v.def.name} {}`;
		}
	}
}

function formatValueQuoted(v: Value): string {
	if (v.kind === 'str') return '"' + v.value + '"';
	return formatValue(v);
}

/**
 * The compiler's float printing (aot_format_float in
 * src/vm/runtime_bindings.cpp): the fewest significant digits, 1 to 17,
 * whose `%.*g` text reads back as the same double. 0.1 + 0.2 prints
 * 0.30000000000000004 and 1000000.5 prints 1000000.5. Where `%g` turns
 * scientific for a number between 1e-4 and 1e16 (30.0 -> "3e+01"), it is
 * written out plainly instead, if that is still exact.
 */
function formatFloat(n: number): string {
	if (!Number.isFinite(n)) {
		if (Number.isNaN(n)) return 'nan';
		return n > 0 ? 'inf' : '-inf';
	}
	for (let prec = 1; prec <= 17; prec++) {
		const s = printfG(n, prec);
		if (Number(s) !== n) continue;
		if (!s.includes('e')) return s;
		const abs = Math.abs(n);
		if (abs < 1e-4 || abs >= 1e16) return s;
		const plain = n.toFixed(0);
		return Number(plain) === n ? plain : s;
	}
	return printfG(n, 17);
}

/** C's printf("%.*g", prec, n): `prec` significant digits, trailing zeros dropped. */
function printfG(n: number, prec: number): string {
	if (n === 0) return Object.is(n, -0) ? '-0' : '0';
	const [mantissa, exp] = n.toExponential(prec - 1).split('e');
	const x = Number(exp);
	const trim = (s: string) => (s.includes('.') ? s.replace(/0+$/, '').replace(/\.$/, '') : s);
	if (x < -4 || x >= prec) {
		// The exponent has at least two digits, as in C: 1e-07, 1e+16.
		return `${trim(mantissa)}e${x < 0 ? '-' : '+'}${String(Math.abs(x)).padStart(2, '0')}`;
	}
	return trim(n.toFixed(prec - 1 - x));
}
