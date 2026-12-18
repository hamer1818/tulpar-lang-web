// Rune intro: on arrival, everything on screen reads in Orkhon script for a
// moment, then decodes, letter by letter, into the page language.
//
// It plays on the landing page every time and on any other page once per
// visit (the first page of the session). The inline gate in Head.astro
// decides before first paint: it adds `.tlp-runes-pending`, which keeps the
// page invisible until the runes are in place (never longer than ~2.5 s).
//
// How a letter becomes a rune: each text node on screen is replaced by one
// `<tlp-text>` holding its letters as `<tlp-rune data-r="𐰀">a</tlp-rune>`.
// The Latin letter stays in the DOM with a transparent fill, so layout, line
// breaks, copy, find-in-page and screen readers are untouched; the rune is
// drawn over it by `::after` (absolutely positioned, so it cannot move
// anything). One wrapper per text node keeps flex and grid containers from
// treating every letter as an item of their own, and custom tag names keep
// the site's `span` selectors off them. At the end the original text nodes
// are put back.

import { gsap } from '../motion/core';
import { FLICKER, R, runesFor } from './orkhon';

const HOLD = 1.1; // seconds the screen stays in runes
const DECODE = 1.7; // seconds for the decode to sweep the screen
const SWEEP = 0.75; // share of DECODE the sweep takes; the rest is per-letter flicker
const FONT_WAIT = 1200; // ms to wait for the Orkhon font before giving up

// Text that is not prose on screen, or that must stay as it is.
const SKIP = 'script, style, noscript, template, textarea, select, option, svg, .sr-only, [data-no-runes], .tlp-hero__runes';

interface Glyph {
	el: HTMLElement;
	latin: string;
	rune: string;
	at: number; // 0..1: when, within the sweep, this letter starts to turn
}
interface Swap {
	original: Text;
	wrapper: HTMLElement;
}

interface Seen {
	node: Text;
	oneLine: boolean;
}

/** Where `node` renders now: null when it is off screen. */
function place(node: Text, vw: number, vh: number): Seen | null {
	const range = document.createRange();
	range.selectNodeContents(node);
	const rects = [...range.getClientRects()].filter((r) => r.width > 0);
	if (!rects.some((r) => r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw)) return null;
	return { node, oneLine: rects.every((r) => Math.abs(r.top - rects[0].top) < 2) };
}

/** Every text node with letters that is (at least partly) on screen now. */
function visibleText(): Seen[] {
	const vw = innerWidth;
	const vh = innerHeight;
	const out: Seen[] = [];
	const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
		acceptNode: (n) => {
			const parent = n.parentElement;
			if (!parent || !/\p{L}/u.test(n.nodeValue ?? '') || parent.closest(SKIP)) return NodeFilter.FILTER_REJECT;
			return NodeFilter.FILTER_ACCEPT;
		},
	});
	for (let n = walker.nextNode(); n; n = walker.nextNode()) {
		const seen = place(n as Text, vw, vh);
		if (seen) out.push(seen);
	}
	return out;
}

/** Replace one text node by a wrapper of plain runs and one element per letter. */
function runify({ node: text, oneLine }: Seen, lang: string, glyphs: Glyph[]): Swap {
	const value = text.nodeValue ?? '';
	const wrapper = document.createElement('tlp-text');
	// Letters in separate elements lose a hair of kerning: text that fits on
	// one line (a button label, a menu entry) must not wrap because of it.
	if (oneLine) wrapper.className = 'is-one-line';
	let plain = '';
	const flush = () => {
		if (plain) wrapper.append(plain);
		plain = '';
	};
	// Words keep their separators; vowel harmony is decided per word.
	for (const part of value.split(/(\P{L}+)/u)) {
		if (!part) continue;
		if (/^\P{L}+$/u.test(part)) {
			plain += part;
			continue;
		}
		const runes = runesFor(part, lang);
		[...part].forEach((latin, i) => {
			const rune = runes[i];
			if (!rune) {
				plain += latin;
				return;
			}
			flush();
			const glyph = document.createElement('tlp-rune');
			glyph.dataset.r = rune;
			glyph.textContent = latin;
			wrapper.append(glyph);
			glyphs.push({ el: glyph, latin, rune, at: 0 });
		});
	}
	flush();
	text.replaceWith(wrapper);
	return { original: text, wrapper };
}

function restore(swaps: Swap[]) {
	// A wrapper that is gone was rewritten meanwhile (e.g. a counter): skip it.
	for (const { original, wrapper } of swaps) if (wrapper.isConnected) wrapper.replaceWith(original);
}

/** Top-left letters turn first, bottom-right last: a diagonal sweep. */
function schedule(glyphs: Glyph[]) {
	const vw = innerWidth || 1;
	const vh = innerHeight || 1;
	const rects = glyphs.map((g) => g.el.getBoundingClientRect()); // one layout, many reads
	glyphs.forEach((g, i) => {
		const r = rects[i];
		const y = Math.min(1, Math.max(0, r.top / vh));
		const x = Math.min(1, Math.max(0, r.left / vw));
		g.at = Math.min(1, y * 0.6 + x * 0.4 + Math.random() * 0.06);
	});
}

function decodeTween(glyphs: Glyph[], onDone: () => void) {
	const flicker = 1 - SWEEP;
	const state = { p: 0 };
	const render = () => {
		for (const g of glyphs) {
			if (!g.rune) continue;
			const local = (state.p - g.at * SWEEP) / flicker;
			if (local >= 0.6 || state.p >= 1) {
				g.rune = '';
				g.el.classList.remove('is-turning');
				g.el.removeAttribute('data-r');
				g.el.classList.add('is-read');
			} else if (local > 0) {
				g.el.classList.add('is-turning');
				g.el.dataset.r = FLICKER[(Math.random() * FLICKER.length) | 0];
			}
		}
	};
	return gsap.to(state, {
		p: 1,
		duration: DECODE,
		ease: 'none',
		delay: HOLD,
		onUpdate: render,
		onComplete: () => {
			render();
			onDone();
		},
	});
}

export interface RuneIntro {
	/** The intro is playing (false: the page was shown as it is). */
	playing: boolean;
	/** The page is visible (in runes, or plain if the intro did not play). */
	ready: Promise<void>;
	/** Everything reads in the page language again. */
	done: Promise<void>;
	/** Decode now (e.g. the visitor started interacting). */
	finish(): void;
}

let intro: RuneIntro | null = null;

/** Start the intro (once per page); every caller gets the same handle. */
export function runeIntro(): RuneIntro {
	if (intro) return intro;
	const root = document.documentElement;
	const playing = root.classList.contains('tlp-runes-pending');
	if (!playing) {
		intro = { playing, ready: Promise.resolve(), done: Promise.resolve(), finish() {} };
		return intro;
	}
	(window as any).__tlpRunes = true; // tell the gate's safety net we are here

	let tween: gsap.core.Tween | null = null;
	let finished = false;
	let markReady!: () => void;
	let markDone!: () => void;
	const ready = new Promise<void>((r) => (markReady = r));
	const done = new Promise<void>((r) => (markDone = r));
	const show = () => {
		root.classList.remove('tlp-runes-pending');
		markReady();
	};

	const start = () => {
		if (finished) return;
		const glyphs: Glyph[] = [];
		const lang = root.lang || 'en';
		const swaps = visibleText().map((t) => runify(t, lang, glyphs));
		schedule(glyphs);
		root.classList.add('tlp-runes-live');
		show();
		const end = () => {
			finished = true;
			restore(swaps);
			root.classList.remove('tlp-runes-live');
			markDone();
		};
		if (import.meta.env.DEV && new URLSearchParams(location.search).get('tlp-runes') === 'hold') return;
		tween = decodeTween(glyphs, end);
	};

	intro = {
		playing,
		ready,
		done,
		finish: () => {
			if (tween) tween.progress(1);
			else if (!finished) {
				finished = true;
				show();
				markDone();
			}
		},
	};

	// Without the Orkhon font the runes would be empty boxes: wait for it,
	// but never keep the hidden page waiting long.
	const font = document.fonts?.load('1em "Noto Sans Old Turkic"', R(0x10c00)) ?? Promise.resolve();
	// Let the page's other scripts set up first (they may reveal or rewrite
	// text), then take the screen as it will first be seen.
	const settled = new Promise<void>((r) => {
		const frame = () => requestAnimationFrame(() => r());
		if (document.readyState === 'loading') addEventListener('DOMContentLoaded', frame, { once: true });
		else setTimeout(frame, 0);
	});
	Promise.all([Promise.race([font, new Promise((r) => setTimeout(r, FONT_WAIT))]), settled]).then(start, start);
	// The visitor reaches for the keyboard: they want to read, not watch.
	addEventListener('keydown', () => intro?.finish(), { once: true });
	return intro;
}
