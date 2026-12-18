// Landing page choreography, driven by GSAP. The hero carries the one big
// moment: the code types in, then its keywords turn into the other language
// in place. Each section below plays once when it scrolls into view.
// Interaction (copy buttons, the keyword switch) also works for
// reduced-motion visitors; everything that moves is gated on `.tlp-anim`.

import {
	EASE,
	ScrollTrigger,
	countUp,
	gsap,
	markBooted,
	motionEnabled,
	onEnter,
	scrollProgress,
	typeLines,
	watchReducedMotion,
} from '../motion/core';
import { keywordSwitch, type KeywordSwitch } from './keyword-switch';
import { runeIntro } from '../runes/intro';

/* --- Hero --------------------------------------------------------------- */

/**
 * The hero settles in while the screen reads in runes; once the runes have
 * decoded (`readable`), the program types in and then switches language.
 */
function heroTimeline(hero: Element, kw: KeywordSwitch | null, readable: Promise<void>) {
	const q = gsap.utils.selector(hero);
	const reveal = { autoAlpha: 1, y: 0, duration: 0.8, ease: EASE };
	const tl = gsap.timeline({ defaults: { overwrite: 'auto' } });
	const code = gsap.timeline({ paused: true });

	tl.fromTo(q('.tlp-hero__runes'), { autoAlpha: 0, x: 40 }, { autoAlpha: 1, x: 0, duration: 1.8, ease: 'power2.out' }, 0)
		.fromTo(q('.tlp-hero__title'), { autoAlpha: 0, y: 34 }, reveal, 0.1)
		.fromTo(q('.tlp-hero__lead'), { autoAlpha: 0, y: 16 }, reveal, '<0.15')
		.fromTo(q('.tlp-install, .tlp-install__note'), { autoAlpha: 0, y: 12 }, reveal, '<0.1')
		.fromTo(q('.tlp-hero__actions > *'), { autoAlpha: 0, y: 10 }, { ...reveal, stagger: 0.06 }, '<0.08')
		.fromTo(q('.tlp-kw'), { autoAlpha: 0, y: 30 }, { ...reveal, duration: 1 }, 0.3);
	typeLines(q('.tlp-kw__code .ln'), code);
	// The moment: the same program, now in the other language.
	if (kw) {
		const other = kw.current === 'en' ? 'tr' : 'en';
		code.add(() => kw.set(other, true), '+=0.7');
		kw.onTouch(() => {
			// The visitor took over: no auto-switch.
			tl.progress(1);
			code.progress(1);
		});
	}
	readable.then(() => code.play());
	return tl;
}

/* --- Sections ----------------------------------------------------------- */

function sectionHead(head: Element) {
	const q = gsap.utils.selector(head);
	const tl = gsap.timeline({ defaults: { ease: EASE } });
	tl.fromTo(
		q('h2'),
		{ autoAlpha: 0, y: 26, clipPath: 'inset(0 0 100% 0)' },
		{ autoAlpha: 1, y: 0, clipPath: 'inset(0 0 0% 0)', duration: 0.8, clearProps: 'clipPath' },
	);
	if (q('p').length) tl.fromTo(q('p'), { autoAlpha: 0, y: 14 }, { autoAlpha: 1, y: 0, duration: 0.6 }, '<0.2');
	onEnter(head, tl, 'top 85%');
}

function pipelineMotion(pipe: HTMLElement) {
	const stages = [...pipe.querySelectorAll<HTMLElement>('.tlp-pipe__stage')];
	const fill = pipe.querySelector('.tlp-pipe__fill');
	const packet = pipe.querySelector('.tlp-pipe__packet');
	const rail = pipe.querySelector<HTMLElement>('.tlp-pipe__rail');
	if (!stages.length || !fill || !packet || !rail) return;

	const STEP = 0.55;
	const mm = gsap.matchMedia();
	mm.add({ wide: '(min-width: 50.0625rem)', narrow: '(max-width: 50rem)' }, (ctx) => {
		const wide = !!ctx.conditions?.wide;
		const axis = wide ? 'x' : 'y';
		const scale = wide ? 'scaleX' : 'scaleY';
		const travel = () => (wide ? rail.offsetWidth : rail.offsetHeight);

		const tl = gsap.timeline({
			paused: true,
			onStart: () => pipe.classList.add('is-running'),
			onComplete: () => pipe.classList.remove('is-running'),
		});
		tl.fromTo(fill, { [scale]: 0 }, { [scale]: 1, duration: STEP * (stages.length - 1), ease: 'none' }, 0)
			.fromTo(
				packet,
				{ [axis]: 0, autoAlpha: 1 },
				{ [axis]: travel, duration: STEP * (stages.length - 1), ease: 'none' },
				0,
			)
			.to(packet, { autoAlpha: 0, duration: 0.25 });
		stages.forEach((stage, i) => {
			tl.add(() => stage.classList.add('is-lit'), i * STEP + 0.01);
			tl.fromTo(
				stage.querySelector('.tlp-pipe__node'),
				{ scale: 1 },
				{ scale: 1.35, duration: 0.18, yoyo: true, repeat: 1, ease: 'power2.out' },
				i * STEP,
			);
		});

		const run = () => {
			stages.forEach((s) => s.classList.remove('is-lit'));
			tl.play(0);
		};
		ScrollTrigger.create({ trigger: pipe, start: 'top 72%', once: true, onEnter: run });
		const replay = pipe.querySelector('[data-pipe-replay]');
		replay?.addEventListener('click', run);
		return () => {
			replay?.removeEventListener('click', run);
			stages.forEach((s) => s.classList.add('is-lit'));
		};
	});
}

function benchMotion(bench: Element) {
	const tl = gsap.timeline();
	tl.fromTo(
		bench.querySelectorAll('.tlp-bench__fill'),
		{ scaleX: 0 },
		{ scaleX: 1, duration: 1.3, ease: EASE, stagger: 0.12 },
		0,
	);
	bench.querySelectorAll('.tlp-bench__val').forEach((v, i) => tl.add(countUp(v, 1.3), i * 0.12));
	onEnter(bench, tl, 'top 78%');
}

function compareMotion(table: Element) {
	const tl = gsap.timeline({ defaults: { ease: EASE } });
	tl.fromTo(table.querySelectorAll('thead th'), { autoAlpha: 0, y: -8 }, { autoAlpha: 1, y: 0, duration: 0.4, stagger: 0.05 })
		.fromTo(
			table.querySelectorAll('tbody tr'),
			{ autoAlpha: 0, x: -18 },
			{ autoAlpha: 1, x: 0, duration: 0.5, stagger: 0.07 },
			'<0.1',
		)
		.fromTo(
			table.querySelectorAll('.tlp-compare__mark'),
			{ scale: 0 },
			{ scale: 1, duration: 0.45, ease: 'back.out(2.5)', stagger: 0.03 },
			'<0.25',
		);
	onEnter(table, tl);
}

function bentoMotion(grid: Element) {
	const items = grid.querySelectorAll('.tlp-bento__item');
	gsap.set(items, { autoAlpha: 0, y: 30 });
	ScrollTrigger.batch(items, {
		start: 'top 88%',
		once: true,
		onEnter: (batch) =>
			gsap.to(batch, { autoAlpha: 1, y: 0, duration: 0.7, ease: EASE, stagger: 0.08, overwrite: true }),
	});

	// The feature card "switches on" what Wings gives you, one by one.
	const chips = [...grid.querySelectorAll('.tlp-chips li')];
	const tl = gsap.timeline();
	chips.forEach((li, i) => tl.add(() => li.classList.add('is-on'), 0.5 + i * 0.14));
	onEnter(grid, tl, 'top 75%');
}

function playgroundMotion(frame: Element) {
	const tl = gsap.timeline();
	tl.fromTo(frame, { autoAlpha: 0, y: 36, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.8, ease: EASE });
	onEnter(frame, tl, 'top 85%');
}

function crudMotion(crud: Element) {
	const routes = [...crud.querySelectorAll('.tlp-routes li')];
	const tl = gsap.timeline({ defaults: { ease: EASE } });
	tl.fromTo(crud.querySelector('.tlp-crud__code'), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.7 })
		.fromTo(crud.querySelector('.tlp-routes'), { autoAlpha: 0, y: 30 }, { autoAlpha: 1, y: 0, duration: 0.7 }, '<0.12');
	// Routes register one after another, like a server coming up.
	routes.forEach((li, i) => {
		const at = 0.7 + i * 0.22;
		tl.add(() => li.classList.add('is-on'), at);
		tl.fromTo(
			li,
			{ backgroundColor: 'rgba(0, 229, 255, 0.16)' },
			{ backgroundColor: 'rgba(0, 229, 255, 0)', duration: 0.9, ease: 'power2.out', clearProps: 'backgroundColor' },
			at,
		);
	});
	onEnter(crud, tl, 'top 75%');
}

function ctaMotion(cta: Element) {
	const tl = gsap.timeline({ defaults: { ease: EASE } });
	tl.fromTo(cta, { autoAlpha: 0, y: 40, scale: 0.97 }, { autoAlpha: 1, y: 0, scale: 1, duration: 0.9 });
	typeLines([...cta.querySelectorAll('.tlp-cta__cmd .ln')], tl, 0.022);
	tl.fromTo(
		cta.querySelectorAll('.tlp-cta__links > *'),
		{ autoAlpha: 0, y: 12 },
		{ autoAlpha: 1, y: 0, duration: 0.5, stagger: 0.08 },
		'<0.2',
	);
	onEnter(cta, tl, 'top 85%');
}

/* --- Interaction (also without motion) ---------------------------------- */

function copyButtons(root: Element) {
	root.querySelectorAll<HTMLButtonElement>('[data-copy]').forEach((btn) => {
		const label = btn.querySelector('span');
		const idle = label?.textContent ?? '';
		btn.addEventListener('click', async () => {
			const text = btn.parentElement?.querySelector('[data-copy-text]')?.textContent?.trim() ?? '';
			try {
				await navigator.clipboard.writeText(text);
			} catch {
				return; // no clipboard permission: the command stays selectable
			}
			btn.classList.add('is-done');
			if (label) label.textContent = btn.dataset.labelDone ?? idle;
			setTimeout(() => {
				btn.classList.remove('is-done');
				if (label) label.textContent = idle;
			}, 1800);
		});
	});
}

/** The vertical (narrow-layout) rail spans first node → last node; CSS can't know that height. */
function measureRail(pipe: HTMLElement) {
	const nodes = pipe.querySelectorAll<HTMLElement>('.tlp-pipe__node');
	if (nodes.length < 2) return;
	const update = () => {
		const first = nodes[0].getBoundingClientRect();
		const last = nodes[nodes.length - 1].getBoundingClientRect();
		pipe.style.setProperty('--rail-h', `${Math.max(0, last.top - first.top)}px`);
	};
	new ResizeObserver(update).observe(pipe);
	update();
}

/* --- Boot ----------------------------------------------------------------- */

export function boot() {
	const landing = document.querySelector('.tlp-landing');
	if (!landing) return;
	const $$ = <T extends Element = HTMLElement>(sel: string) => [...landing.querySelectorAll<T>(sel)];
	const motion = motionEnabled();

	$$('[data-pipe]').forEach(measureRail);
	copyButtons(landing);
	const switchRoot = landing.querySelector<HTMLElement>('[data-keyword-switch]');
	const kw = switchRoot ? keywordSwitch(switchRoot, motion) : null;
	const hero = landing.querySelector<HTMLElement>('.tlp-hero');
	if (!motion) return;
	markBooted();

	if (hero) {
		// The page may still be hidden while the rune intro gets ready: start
		// the entrance when it can be seen.
		const intro = runeIntro();
		intro.ready.then(() => {
			if (!motionEnabled()) return; // reduced motion switched on meanwhile
			const tl = heroTimeline(hero, kw, intro.done);
			if (import.meta.env.DEV) {
				// Seek harness for screenshot checks: /?tlp-t=1.2 freezes the hero at 1.2s.
				const t = new URLSearchParams(location.search).get('tlp-t');
				if (t !== null) tl.pause().seek(parseFloat(t), false);
			}
		});
	}
	$$('.tlp-section__head').forEach(sectionHead);
	$$('[data-pipe]').forEach(pipelineMotion);
	$$('.tlp-bench').forEach(benchMotion);
	$$('.tlp-compare').forEach(compareMotion);
	$$('[data-bento]').forEach(bentoMotion);
	$$('.tlp-try').forEach(playgroundMotion);
	$$('.tlp-crud').forEach(crudMotion);
	$$('[data-cta]').forEach(ctaMotion);
	scrollProgress();

	watchReducedMotion();
}
