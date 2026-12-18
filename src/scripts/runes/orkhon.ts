// Latin → Orkhon (Old Turkic) letters, shared by the site's rune intro and
// the Yazıt Yolu game. tools/blender/yazit.py builds a 3D letter for every
// code point used here; keep the two lists in step.

export const R = (cp: number) => String.fromCodePoint(cp);

// Orkhon letters by Latin letter: [back-vowel word, front-vowel word]. Old
// Turkic writes most consonants in two forms by vowel harmony; letters it
// lacks (f, h, v, w, x, q, j) borrow the closest sound.
const PAIRS: Record<string, [number, number]> = {
	a: [0x10c00, 0x10c00], e: [0x10c00, 0x10c00],
	ı: [0x10c03, 0x10c03], i: [0x10c03, 0x10c03],
	o: [0x10c06, 0x10c06], u: [0x10c06, 0x10c06],
	ö: [0x10c07, 0x10c07], ü: [0x10c07, 0x10c07],
	b: [0x10c09, 0x10c0b], v: [0x10c09, 0x10c0b], w: [0x10c09, 0x10c0b],
	c: [0x10c31, 0x10c31], ç: [0x10c31, 0x10c31], j: [0x10c31, 0x10c31],
	d: [0x10c11, 0x10c13],
	g: [0x10c0d, 0x10c0f], ğ: [0x10c0d, 0x10c0f],
	k: [0x10c34, 0x10c1a], q: [0x10c34, 0x10c1a], h: [0x10c34, 0x10c1a], x: [0x10c34, 0x10c1a],
	l: [0x10c1e, 0x10c20],
	m: [0x10c22, 0x10c22],
	n: [0x10c23, 0x10c24],
	p: [0x10c2f, 0x10c2f], f: [0x10c2f, 0x10c2f],
	r: [0x10c3a, 0x10c3c],
	s: [0x10c3d, 0x10c3e],
	ş: [0x10c3f, 0x10c41],
	t: [0x10c43, 0x10c45],
	y: [0x10c16, 0x10c18],
	z: [0x10c14, 0x10c14],
};
const FRONT_VOWELS = new Set(['e', 'i', 'ö', 'ü']);
const VOWELS = new Set(['a', 'e', 'ı', 'i', 'o', 'u', 'ö', 'ü']);
/** Every Orkhon letter used, for decode flicker. */
export const FLICKER = [...new Set(Object.values(PAIRS).flat())].map(R);

/** The Orkhon letter for each code point of `word` ('' where there is none). */
export function runesFor(word: string, lang: string): string[] {
	const lower = [...word].map((c) => [...c.toLocaleLowerCase(lang)][0]);
	const lastVowel = [...lower].reverse().find((c) => VOWELS.has(c));
	const side = lastVowel && FRONT_VOWELS.has(lastVowel) ? 1 : 0;
	return lower.map((c) => (PAIRS[c] ? R(PAIRS[c][side]) : ''));
}

/**
 * `text` as an inscription: one array of Orkhon letters per word, words in
 * reading order. Letters with no Orkhon form (digits, punctuation) are left out.
 */
export function inscription(text: string, lang: string): string[][] {
	return text
		.split(/\P{L}+/u)
		.filter(Boolean)
		.map((word) => runesFor(word, lang).filter(Boolean))
		.filter((runes) => runes.length);
}
