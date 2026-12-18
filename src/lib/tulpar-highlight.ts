// Build-time highlighter for the landing page's hand-picked Tulpar snippets.
// Emits `.kw/.str/.num/.fn/.cm` spans (styled in custom.css) and wraps every
// source line in `.ln`, which LandingMotion uses for the typing reveal.

// English + Turkish keywords and type names (both spellings compile to the same thing).
const KEYWORDS = new Set([
	'import', 'func', 'return', 'if', 'else', 'for', 'while', 'in', 'var', 'break', 'continue',
	'true', 'false', 'null', 'try', 'catch', 'finally', 'throw', 'match', 'async', 'await', 'struct', 'type', 'tip', 'self',
	'int', 'float', 'str', 'bool', 'array', 'json', 'void',
	'içe_aktar', 'ice_aktar', 'fonk', 'fonksiyon', 'işlev', 'islev', 'döndür', 'dondur', 'don',
	'eğer', 'eger', 'değilse', 'degilse', 'yoksa', 'için', 'icin', 'içinde', 'icinde',
	'değişken', 'degisken', 'iken', 'tekrar', 'dur', 'devam', 'devam_et',
	'dene', 'yakala', 'sonunda', 'fırlat', 'firlat', 'eşle', 'esle', 'bekle',
	'tamsayı', 'tamsayi', 'ondalık', 'ondalik', 'metin', 'mantıksal', 'mantiksal', 'dizi',
	'doğru', 'dogru', 'yanlış', 'yanlis',
]);

const TOKEN = /(\/\/[^\n]*)|("(?:\\.|[^"\\\n])*")|(\b\d+(?:\.\d+)?\b)|([\p{L}_][\p{L}\p{N}_]*)/gu;

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string) => escape(s).replace(/"/g, '&quot;');

interface Token {
	text: string;
	cls: string;
	/** Source text between the previous token and this one (punctuation, spaces). */
	gap: string;
}

function tokenize(code: string): { tokens: Token[]; tail: string } {
	const tokens: Token[] = [];
	let last = 0;
	for (const m of code.matchAll(TOKEN)) {
		const [text, comment, string, number, ident] = m;
		const start = m.index ?? 0;
		const gap = code.slice(last, start);
		last = start + text.length;
		let cls = '';
		if (comment) cls = 'cm';
		else if (string) cls = 'str';
		else if (number) cls = 'num';
		else if (ident && KEYWORDS.has(ident)) cls = 'kw';
		else if (ident && /^\s*\(/.test(code.slice(last))) cls = 'fn';
		tokens.push({ text, cls, gap });
	}
	return { tokens, tail: code.slice(last) };
}

// Tokens never span lines, so splitting the highlighted HTML on \n is safe.
const wrapLines = (html: string) =>
	html
		.split('\n')
		.map((line) => `<span class="ln">${line}</span>`)
		.join('\n');

export function highlightTulpar(code: string): string {
	const { tokens, tail } = tokenize(code);
	let out = '';
	for (const { text, cls, gap } of tokens) {
		out += escape(gap);
		out += cls ? `<span class="${cls}">${escape(text)}</span>` : escape(text);
	}
	return wrapLines(out + escape(tail));
}

/**
 * Highlights one program written twice — once per keyword language — as a
 * single listing. Both versions must have the same shape (same tokens in the
 * same order, same punctuation and spacing between them); only token texts
 * may differ. Every token that differs carries both spellings in
 * `data-<lang>` attributes, so the page can swap them in place.
 */
export function highlightPair(shown: { lang: string; code: string }, other: { lang: string; code: string }): string {
	const a = tokenize(shown.code);
	const b = tokenize(other.code);
	const mismatch = (why: string) => {
		throw new Error(`highlightPair: the ${shown.lang} and ${other.lang} versions differ in shape (${why})`);
	};
	if (a.tokens.length !== b.tokens.length) mismatch(`${a.tokens.length} vs ${b.tokens.length} tokens`);
	if (a.tail !== b.tail) mismatch('trailing text');
	let out = '';
	a.tokens.forEach((t, i) => {
		const u = b.tokens[i];
		if (t.gap !== u.gap) mismatch(`text before token ${i + 1}: ${JSON.stringify(t.gap)} vs ${JSON.stringify(u.gap)}`);
		if (t.cls !== u.cls && !(t.cls && u.cls)) mismatch(`token ${i + 1} kind: ${t.text} vs ${u.text}`);
		out += escape(t.gap);
		const alt = t.text === u.text ? '' : ` data-${shown.lang}="${escapeAttr(t.text)}" data-${other.lang}="${escapeAttr(u.text)}"`;
		out += t.cls || alt ? `<span${t.cls ? ` class="${t.cls}"` : ''}${alt}>${escape(t.text)}</span>` : escape(t.text);
	});
	return wrapLines(out + escape(a.tail));
}
