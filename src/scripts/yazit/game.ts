// Yazıt Yolu: the lesson panel, the editor and the road between the stones.
//
// The panel works on its own; the 3D scene (scene.ts, three.js) is loaded
// only when the browser has WebGL and the visitor allows motion. Without it
// the stage shows the current inscription as a flat stone.

import { LESSONS, judge, type Lesson, type Locale } from './lessons';
import { FLICKER, inscription } from '../runes/orkhon';
import { runTulparCode } from '../tulpar-interpreter';
import { highlightTulpar } from '../../lib/tulpar-highlight';
import type { YazitScene } from './scene';

interface Strings {
	stone: string; // "Taş {n} / {total}"
	stoneLabel: string; // "Taş {n}: {title}"
	solvedMark: string;
	lockedMark: string;
	run: string;
	running: string;
	ok: string;
	error: string;
	semicolon: string;
	output: string;
	expected: string;
	yours: string;
	empty: string;
	next: string;
	finish: string;
	unread: string;
	loading: string;
	noScene: string;
}

const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** Plain text with `code` spans. */
const inline = (s: string) => escape(s).replace(/`([^`]+)`/g, '<code>$1</code>');
const fill = (s: string, vars: Record<string, string | number>) => s.replace(/\{(\w+)\}/g, (_, k) => String(vars[k] ?? ''));

/* --- Saved progress (per page language) ----------------------------------- */

interface Saved {
	solved: string[];
	code: Record<string, string>;
}
function load(locale: Locale): Saved {
	try {
		const raw = JSON.parse(localStorage.getItem(`yazit:v1:${locale}`) ?? '');
		if (Array.isArray(raw.solved) && raw.code && typeof raw.code === 'object') return raw;
	} catch {}
	return { solved: [], code: {} };
}
function save(locale: Locale, s: Saved) {
	try {
		localStorage.setItem(`yazit:v1:${locale}`, JSON.stringify(s));
	} catch {}
}

/* --- Editor: a textarea over its own highlighted copy --------------------- */

function editor(root: HTMLElement, onRun: () => void, onChange: (code: string) => void) {
	const area = root.querySelector('textarea')!;
	const view = root.querySelector('code')!;
	const pre = root.querySelector('pre')!;
	let leaveOnTab = false;
	const paint = () => {
		view.innerHTML = highlightTulpar(area.value) + '\n';
		area.rows = Math.max(7, area.value.split('\n').length + 1);
	};
	const insert = (text: string) => {
		// execCommand keeps the browser's undo history; setRangeText is the fallback.
		if (!document.execCommand('insertText', false, text)) {
			area.setRangeText(text, area.selectionStart, area.selectionEnd, 'end');
		}
	};
	area.addEventListener('input', () => {
		paint();
		onChange(area.value);
	});
	area.addEventListener('scroll', () => {
		pre.scrollTop = area.scrollTop;
		pre.scrollLeft = area.scrollLeft;
	});
	area.addEventListener('keydown', (e) => {
		if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
			e.preventDefault();
			onRun();
			return;
		}
		if (e.key === 'Escape') {
			leaveOnTab = true; // Esc, then Tab: move on instead of indenting
			return;
		}
		if (e.key === 'Tab' && !e.shiftKey && !leaveOnTab) {
			e.preventDefault();
			insert('    ');
			return;
		}
		leaveOnTab = false;
		if (e.key === 'Enter' && !e.shiftKey) {
			// Keep the line's indent; one level deeper after an opening brace.
			const before = area.value.slice(0, area.selectionStart);
			const line = before.slice(before.lastIndexOf('\n') + 1);
			const indent = /^\s*/.exec(line)![0] + (/\{\s*$/.test(line) ? '    ' : '');
			e.preventDefault();
			insert('\n' + indent);
		}
	});
	area.addEventListener('blur', () => (leaveOnTab = false));
	return {
		get value() {
			return area.value;
		},
		set(code: string) {
			area.value = code;
			paint();
		},
		focus: () => area.focus({ preventScroll: true }),
	};
}

/* --- The inscription read out on the stage --------------------------------- */

function reading(root: HTMLElement, locale: Locale) {
	const runes = root.querySelector<HTMLElement>('.yz-reading__runes')!;
	const latin = root.querySelector<HTMLElement>('.yz-reading__latin')!;
	const hint = root.querySelector<HTMLElement>('.yz-reading__hint')!;
	let raf = 0;
	return {
		show(lesson: Lesson, solved: boolean) {
			cancelAnimationFrame(raf);
			runes.textContent = inscription(lesson.inscription, locale)
				.map((w) => w.join(''))
				.join('\u00a0: '); // the separator stays with the word before it
			latin.textContent = solved ? lesson.inscription : '';
			root.classList.toggle('is-read', solved);
			hint.hidden = solved;
		},
		/** The Latin reading arrives letter by letter, as the site's intro does. */
		decode(lesson: Lesson, duration = 1400) {
			const target = [...lesson.inscription];
			const t0 = performance.now();
			root.classList.add('is-read');
			hint.hidden = true;
			const frame = (now: number) => {
				const p = Math.min(1, (now - t0) / duration);
				latin.textContent = target
					.map((c, i) => {
						if (/\s/.test(c) || p >= 1) return c;
						const at = (i / target.length) * 0.75;
						if (p >= at + 0.2) return c;
						return p >= at ? FLICKER[(Math.random() * FLICKER.length) | 0] : ' ';
					})
					.join('');
				if (p < 1) raf = requestAnimationFrame(frame);
			};
			raf = requestAnimationFrame(frame);
		},
	};
}

/* --- Boot ------------------------------------------------------------------- */

function webgl() {
	try {
		const c = document.createElement('canvas');
		return !!(c.getContext('webgl2') || c.getContext('webgl'));
	} catch {
		return false;
	}
}

export function boot(app: HTMLElement) {
	const locale: Locale = app.dataset.locale === 'tr' ? 'tr' : 'en';
	const t: Strings = JSON.parse(app.querySelector('#yz-strings')!.textContent!);
	const lessons = LESSONS[locale];
	const saved = load(locale);
	const isSolved = (i: number) => saved.solved.includes(lessons[i].id);
	const isOpen = (i: number) => i === 0 || isSolved(i - 1);

	const $ = <T extends HTMLElement = HTMLElement>(sel: string) => app.querySelector<T>(sel)!;
	const panel = $('.yz-lesson');
	const finale = $('.yz-finale');
	const nav = $('.yz-stones ol');
	const feedback = $('.yz-feedback');
	const output = $<HTMLPreElement>('.yz-output');
	const after = $('.yz-after');
	const runBtn = $<HTMLButtonElement>('[data-run]');
	const nextBtn = $<HTMLButtonElement>('[data-next]');
	const docLink = $<HTMLAnchorElement>('[data-doc]');
	const stage = $('.yz-stage');
	const read = reading($('.yz-reading'), locale);

	let current = Math.max(0, lessons.findIndex((_, i) => !isSolved(i)));
	if (current < 0 || lessons.every((_, i) => isSolved(i))) current = lessons.length - 1;
	let scene: YazitScene | null = null;
	let busy = false;

	const ed = editor(
		$('.yz-editor'),
		() => run(),
		(code) => {
			saved.code[lessons[current].id] = code;
			save(locale, saved);
		},
	);

	function renderNav() {
		nav.innerHTML = '';
		nav.style.setProperty('--yz-count', String(lessons.length)); // sizes the diamonds
		lessons.forEach((l, i) => {
			const li = document.createElement('li');
			const b = document.createElement('button');
			b.type = 'button';
			b.className = 'yz-stone';
			const n = document.createElement('span');
			n.textContent = String(i + 1);
			b.append(n);
			b.disabled = !isOpen(i);
			b.classList.toggle('is-solved', isSolved(i));
			b.classList.toggle('is-current', i === current);
			if (i === current) b.setAttribute('aria-current', 'step');
			const state = isSolved(i) ? t.solvedMark : isOpen(i) ? '' : t.lockedMark;
			b.setAttribute('aria-label', fill(t.stoneLabel, { n: i + 1, title: l.title }) + (state ? ` (${state})` : ''));
			b.addEventListener('click', () => go(i));
			li.append(b);
			nav.append(li);
		});
	}

	function renderLesson() {
		const l = lessons[current];
		panel.hidden = false;
		finale.hidden = true;
		$('.yz-count').textContent = fill(t.stone, { n: current + 1, total: lessons.length });
		$('.yz-lesson h1').textContent = l.title;
		$('.yz-body').innerHTML = l.body.map((p) => `<p>${inline(p)}</p>`).join('');
		$('.yz-task').innerHTML = inline(l.task);
		ed.set(saved.code[l.id] ?? l.starter);
		feedback.textContent = '';
		feedback.className = 'yz-feedback';
		output.hidden = true;
		after.hidden = !isSolved(current);
		docLink.href = l.doc.href;
		docLink.querySelector('span')!.textContent = l.doc.label;
		nextBtn.textContent = current === lessons.length - 1 ? t.finish : t.next;
		read.show(l, isSolved(current));
		renderNav();
		$('.yz-panel').scrollTo({ top: 0 });
	}

	async function go(i: number) {
		if (busy || i === current || !isOpen(i)) return;
		busy = true;
		current = i;
		app.classList.add('is-travelling');
		renderNav();
		await scene?.focus(i);
		app.classList.remove('is-travelling');
		renderLesson();
		busy = false;
	}

	async function run() {
		if (busy) return;
		const l = lessons[current];
		runBtn.disabled = true;
		runBtn.textContent = t.running;
		const source = ed.value;
		const { output: out, error } = await runTulparCode(source, locale);
		runBtn.disabled = false;
		runBtn.textContent = t.run;

		output.hidden = false;
		output.classList.toggle('is-error', Boolean(error));
		output.textContent = error ? (out ? out.replace(/\n?$/, '\n') : '') + error : out || t.empty;

		const verdict = judge(l, source, out, error);
		feedback.className = 'yz-feedback ' + (verdict.ok ? 'is-ok' : 'is-off');
		if (verdict.ok) {
			feedback.textContent = t.ok;
			const first = !isSolved(current);
			if (first) {
				saved.solved.push(l.id);
				save(locale, saved);
			}
			read.decode(l);
			after.hidden = false;
			renderNav();
			// The glow plays on its own; the visitor may fly on before it ends.
			if (first) scene?.solve(current);
			nextBtn.focus({ preventScroll: true });
		} else if (verdict.kind === 'error') {
			feedback.innerHTML = inline(/Expected ';'/.test(verdict.message) ? t.semicolon : t.error);
		} else if (verdict.kind === 'output') {
			feedback.innerHTML = `${escape(t.output)}<span class="yz-expected"><b>${escape(t.expected)}</b><code>${escape(l.expected)}</code></span>`;
		} else {
			feedback.innerHTML = inline(verdict.hint);
		}
	}

	async function next() {
		if (current < lessons.length - 1) return go(current + 1);
		panel.hidden = true;
		finale.hidden = false;
		finale.querySelector<HTMLElement>('h2')?.focus();
	}

	runBtn.addEventListener('click', run);
	nextBtn.addEventListener('click', next);
	$('[data-reset]').addEventListener('click', () => {
		const l = lessons[current];
		delete saved.code[l.id];
		save(locale, saved);
		ed.set(l.starter);
		ed.focus();
	});
	$('[data-restart]').addEventListener('click', () => {
		saved.solved = [];
		saved.code = {};
		save(locale, saved);
		location.reload();
	});

	renderLesson();

	// The 3D road, when the browser can draw it and the visitor wants motion.
	const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (still || !webgl()) {
		app.classList.add('is-flat');
		return;
	}
	app.classList.add('is-loading');
	const canvas = $<HTMLCanvasElement>('.yz-canvas');
	import('./scene')
		.then(({ createScene }) =>
			createScene(
				canvas,
				lessons.map((l) => inscription(l.inscription, locale)),
				{ guardian: lessons.findIndex((l) => l.id === 'hata') },
			),
		)
		.then(async (s) => {
			scene = s;
			lessons.forEach((_, i) => isSolved(i) && s.markSolved(i));
			app.classList.remove('is-loading');
			app.classList.add('is-3d');
			busy = true;
			await s.focus(current);
			busy = false;
		})
		.catch((e) => {
			console.error('Yazıt Yolu: 3D scene failed', e);
			app.classList.remove('is-loading');
			app.classList.add('is-flat');
			$('.yz-loading').textContent = t.noScene;
		});
}
