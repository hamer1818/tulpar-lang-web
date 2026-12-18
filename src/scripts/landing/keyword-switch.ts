// The hero's English ⇄ Turkish switch. Every token that differs between the
// two versions carries both spellings (`data-en`, `data-tr`); switching
// rewrites them in place. With motion on, each token resolves letter by
// letter from the old spelling into the new one, staggered down the file, so
// the visitor sees exactly which words changed and that nothing else did.

type Lang = 'en' | 'tr';

// Letters a token passes through while it changes: both alphabets.
const GLYPHS = 'abcçdefgğhıijklmnoöprsştuüvyz';
const STAGGER = 26; // ms between consecutive tokens
const DURATION = 420; // ms per token

export interface KeywordSwitch {
	readonly current: Lang;
	set(lang: Lang, animate: boolean): void;
	/** Called once, the first time the visitor uses the switch. */
	onTouch(fn: () => void): void;
}

export function keywordSwitch(root: HTMLElement, animate: boolean): KeywordSwitch {
	const tokens = [...root.querySelectorAll<HTMLElement>('[data-en][data-tr]')];
	const buttons = [...root.querySelectorAll<HTMLButtonElement>('button[data-lang]')];
	const file = root.querySelector<HTMLElement>('[data-file-en]');
	let current = (root.dataset.lang as Lang) ?? 'en';
	let frame = 0;
	const touched: (() => void)[] = [];

	function finish(lang: Lang) {
		tokens.forEach((t) => {
			t.textContent = t.dataset[lang] ?? t.textContent;
			t.classList.remove('is-morphing');
		});
	}

	function set(lang: Lang, withMotion: boolean) {
		if (lang === current) return;
		cancelAnimationFrame(frame);
		finish(current); // a switch mid-morph starts from clean text
		current = lang;
		root.dataset.lang = lang;
		buttons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === lang)));
		if (file) file.textContent = (lang === 'en' ? file.dataset.fileEn : file.dataset.fileTr) ?? file.textContent;

		if (!withMotion) {
			finish(lang);
			return;
		}
		const jobs = tokens.map((el, i) => ({
			el,
			from: el.textContent ?? '',
			to: el.dataset[lang] ?? '',
			at: i * STAGGER,
		}));
		const t0 = performance.now();
		const step = (now: number) => {
			let running = false;
			for (const job of jobs) {
				const p = (now - t0 - job.at) / DURATION;
				if (p <= 0) {
					running = true;
					continue;
				}
				if (p >= 1) {
					if (job.el.textContent !== job.to) job.el.textContent = job.to;
					job.el.classList.remove('is-morphing');
					continue;
				}
				running = true;
				job.el.classList.add('is-morphing');
				const length = Math.round(job.from.length + (job.to.length - job.from.length) * p);
				let text = job.to.slice(0, Math.min(length, Math.floor(job.to.length * p)));
				while (text.length < length) text += GLYPHS[(Math.random() * GLYPHS.length) | 0];
				job.el.textContent = text;
			}
			if (running) frame = requestAnimationFrame(step);
		};
		frame = requestAnimationFrame(step);
	}

	buttons.forEach((b) =>
		b.addEventListener('click', () => {
			touched.splice(0).forEach((fn) => fn());
			set(b.dataset.lang as Lang, animate);
		}),
	);
	root.querySelector('.tlp-kw__switch')?.removeAttribute('hidden');

	return {
		get current() {
			return current;
		},
		set,
		onTouch: (fn) => touched.push(fn),
	};
}
