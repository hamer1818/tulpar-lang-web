// The others on the road, from Turkic legend (public/yazit/karakterler.glb,
// built by tools/blender/canlilar.py):
//
//   Bozkurt  the grey wolf that led the Turks out of Ergenekon. It sits
//            beside the stone being read, runs ahead to the next one with
//            Tulpar, and howls when an inscription is read.
//   Hüma     the bird of fortune that never lands. It circles high over the
//            road and swoops low over a stone that has just been read.
//   Ak geyik the white stag. It grazes by the stone ahead and, when the
//            visitor arrives, lifts its head and bounds on down the road.
//   Tepegöz  the one-eyed giant of the Book of Dede Korkut, guarding the
//            stone on errors. He roars when the visitor reaches it and
//            sinks to his knees once its error is caught.
//
// Every pose is bone turns from the standing model (see rig.ts).

import * as THREE from 'three';
import type { GLTF } from 'three/addons/loaders/GLTFLoader.js';
import { gsap } from 'gsap';
import { Rig, mix } from './rig';
import { creatureMaterials, dress } from './tulpar';

export interface World {
	stones: { group: THREE.Group; view: THREE.Vector3 }[];
	/** The road, through the front of every stone; stone i sits at roadU[i]. */
	road: THREE.CatmullRomCurve3;
	roadU: number[];
	heightAt(x: number, z: number): number;
	/** The stone Tepegöz guards, or -1. */
	guardian: number;
}

export interface Cast {
	/** The camera is setting off for stone `i` (or jumping there). */
	focus(i: number, instant: boolean): void;
	solve(i: number): void;
	markSolved(i: number): void;
	update(t: number, dt: number, camera: THREE.Camera): void;
}

const SIDES = [
	[1, 'r'],
	[-1, 'l'],
] as const;

const smooth = THREE.MathUtils.smoothstep;
const clamp = THREE.MathUtils.clamp;

/** A creature in the world: a wrapper the page moves, the rig inside. */
function body(root: THREE.Object3D, name: string, scale: number) {
	const node = root.getObjectByName(`${name}_rig`);
	if (!node) throw new Error(`karakterler.glb has no ${name}_rig`);
	const mats = creatureMaterials();
	dress(node, mats);
	const object = new THREE.Group();
	node.scale.setScalar(scale);
	object.add(node);
	return { object, rig: new Rig(node), mats };
}

/** Yaw that turns +Z towards (dx, dz). */
const yawTo = (dx: number, dz: number) => Math.atan2(dx, dz);

/** The shortest signed turn from angle a to b. */
const turnTo = (a: number, b: number) => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Where something stands near stone i: `local` in the stone's own space, on the ground. */
function spotBy(world: World, i: number, local: THREE.Vector3) {
	const g = world.stones[i].group;
	g.updateWorldMatrix(true, false);
	const p = g.localToWorld(local.clone());
	p.y = world.heightAt(p.x, p.z);
	return p;
}

/** A path along the road from `from` to `to`, near road positions uFrom..uTo. */
function roadPath(world: World, from: THREE.Vector3, to: THREE.Vector3, uFrom: number, uTo: number) {
	const pts = [from.clone()];
	const steps = Math.max(1, Math.round(Math.abs(uTo - uFrom) * 60));
	for (let k = 1; k < steps; k++) {
		const p = world.road.getPoint(mix(uFrom, uTo, k / steps));
		p.y = 0;
		pts.push(p);
	}
	pts.push(to.clone());
	return new THREE.CatmullRomCurve3(pts, false, 'centripetal');
}

/* --- Bozkurt ------------------------------------------------------------- */

function wolf(root: THREE.Object3D, world: World) {
	const { object, rig } = body(root, 'kurt', 1.15);
	const SEAT = new THREE.Vector3(-1.75, 0, 1.3);
	const s = { run: 0, sit: 1, howl: 0, gait: 0, heading: 0, at: -1, path: null as THREE.CatmullRomCurve3 | null, travelled: 0, length: 0 };
	let looking = 0;

	const faceView = (i: number, p: THREE.Vector3) => yawTo(world.stones[i].view.x - p.x, world.stones[i].view.z - p.z) + 0.35;

	const sitAt = (i: number) => {
		const p = spotBy(world, i, SEAT);
		object.position.copy(p);
		s.heading = faceView(i, p);
		s.path = null;
		s.run = 0;
		s.sit = 1;
		s.at = i;
	};

	const pose = (t: number) => {
		rig.reset();
		const { run, sit, howl } = s;
		const g = s.gait;
		const breathe = Math.sin(t * 1.4) * 0.02;

		// Gallop: the hind pair leads, each leg a little after its partner.
		const legs = [
			['fl', 'r', 0.0],
			['fl', 'l', 0.25],
			['hl', 'r', Math.PI],
			['hl', 'l', Math.PI + 0.25],
		] as const;
		for (const [kind, n, off] of legs) {
			const a = Math.sin(g + off);
			const lift = Math.max(0, Math.cos(g + off));
			if (kind === 'fl') {
				rig.turn(`fl_upper_${n}`, 'x', run * 0.65 * a);
				rig.turn(`fl_fore_${n}`, 'x', run * -0.25 * lift);
				rig.turn(`fl_paw_${n}`, 'x', run * 1.0 * lift);
			} else {
				rig.turn(`hl_thigh_${n}`, 'x', run * 0.6 * a);
				rig.turn(`hl_shin_${n}`, 'x', run * -0.4 * lift);
				rig.turn(`hl_foot_${n}`, 'x', run * 0.6 * lift);
			}
		}
		rig.turn('chest', 'x', run * 0.1 * Math.sin(g + 0.5));
		rig.turn('neck', 'x', run * (0.25 - 0.08 * Math.sin(g)));

		// Sitting: the body pitches up about the hips and drops; the hind legs
		// fold under it; the forelegs stay upright.
		const pitch = 0.78 * sit;
		rig.turn('hip', 'x', -pitch);
		rig.shift('hip', 0, -0.36 * sit, -0.02 * sit);
		for (const [, n] of SIDES) {
			rig.turn(`fl_upper_${n}`, 'x', pitch);
			rig.turn(`hl_thigh_${n}`, 'x', -1.0 * sit);
			rig.turn(`hl_shin_${n}`, 'x', 2.25 * sit);
			rig.turn(`hl_foot_${n}`, 'x', -1.45 * sit);
		}
		rig.turn('neck', 'x', sit * (0.55 + breathe));
		rig.turn('head', 'x', sit * 0.15);

		// Looking about, and at the camera; howling at the moon.
		rig.turn('neck', 'y', looking * (1 - howl) * 0.7);
		rig.turn('head', 'y', looking * (1 - howl) * 0.3);
		rig.turn('neck', 'x', -howl * 1.45);
		rig.turn('head', 'x', -howl * 0.7);
		rig.turn('jaw', 'x', howl * (0.32 + 0.05 * Math.sin(t * 9)));
		for (const [, n] of SIDES) rig.turn(`ear_${n}`, 'x', -0.4 * howl - 0.4 * Math.pow(Math.max(0, Math.sin(t * 0.8 + (n === 'r' ? 0 : 2))), 14));

		// Tail: streaming out in the run, curled on the ground when sitting.
		rig.turn('tail_1', 'x', run * 0.9 + sit * 0.9 + 0.08 * Math.sin(t * 1.3));
		rig.turn('tail_2', 'x', run * 0.2 + sit * 0.6);
		rig.turn('tail_3', 'x', sit * 0.4);
		rig.turn('tail_2', 'z', 0.15 * Math.sin(t * 1.1) + run * 0.1 * Math.sin(g));
		rig.turn('tail_3', 'z', 0.2 * Math.sin(t * 1.1 - 0.7));

		object.rotation.set(0, s.heading, 0);
		rig.root.position.y = run * 0.05 * Math.abs(Math.sin(g));
	};

	return {
		object,
		focus(i: number, instant: boolean) {
			if (instant || s.at < 0) return sitAt(i);
			const from = object.position.clone();
			const to = spotBy(world, i, SEAT);
			const path = roadPath(world, from, to, world.roadU[s.at], world.roadU[i]);
			if (path.getLength() > 45) return sitAt(i);
			s.path = path;
			s.length = path.getLength();
			s.travelled = 0;
			s.at = i;
			s.howl = 0;
			gsap.to(s, { sit: 0, duration: 0.25 });
			gsap.to(s, { run: 1, duration: 0.35 });
		},
		howl() {
			gsap.timeline().to(s, { howl: 1, duration: 0.7, delay: 0.5, ease: 'power2.out' }).to(s, { howl: 0, duration: 0.9, delay: 1.6, ease: 'power2.inOut' });
		},
		update(t: number, dt: number, camera: THREE.Camera) {
			if (s.path) {
				const speed = 7.5 * s.run + 0.5;
				s.travelled = Math.min(s.length, s.travelled + speed * dt);
				const u = s.travelled / s.length;
				const p = s.path.getPointAt(u);
				p.y = world.heightAt(p.x, p.z);
				object.position.copy(p);
				const tan = s.path.getTangentAt(Math.min(u, 0.999));
				s.heading += turnTo(s.heading, yawTo(tan.x, tan.z)) * Math.min(1, dt * 8);
				s.gait += (speed * dt) / 1.7 * Math.PI * 2;
				if (s.travelled >= s.length) {
					s.path = null;
					const target = faceView(s.at, object.position);
					gsap.to(s, { run: 0, duration: 0.3 });
					gsap.to(s, { sit: 1, duration: 0.7, delay: 0.15, ease: 'power2.inOut' });
					gsap.to(s, { heading: s.heading + turnTo(s.heading, target), duration: 0.8 });
				}
			}
			// Turn its head towards the camera, now and then.
			const to = camera.position.clone().sub(object.position);
			const wanted = clamp(turnTo(s.heading, yawTo(to.x, to.z)), -0.9, 0.9) * (0.5 + 0.5 * Math.sin(t * 0.21));
			looking += (wanted - looking) * Math.min(1, dt * 2);
			pose(t);
		},
	};
}

/* --- Hüma ---------------------------------------------------------------- */

function huma(root: THREE.Object3D, world: World) {
	const { object, rig } = body(root, 'huma', 1.2);
	const light = new THREE.PointLight('#f0b84a', 0.6, 9, 1.6);
	object.add(light);
	const center = new THREE.Vector3();
	const target = new THREE.Vector3();
	const s = { angle: 0, swoop: 0, wing: 0, flapping: 1 };
	let ready = false;

	const over = (i: number) => {
		const g = world.stones[i].group;
		return g.localToWorld(new THREE.Vector3(0, 0, -5)).setY(10);
	};

	return {
		object,
		focus(i: number, instant: boolean) {
			target.copy(over(i));
			if (instant || !ready) center.copy(target);
			ready = true;
		},
		swoop() {
			gsap.timeline().to(s, { swoop: 1, duration: 1.6, ease: 'power2.inOut' }).to(s, { swoop: 0, duration: 2.4, delay: 2.5, ease: 'power2.inOut' });
		},
		update(t: number, dt: number) {
			center.lerp(target, Math.min(1, dt * 0.45));
			const radius = mix(7.5, 3.6, s.swoop);
			s.angle += dt * mix(0.28, 0.62, s.swoop);
			const height = mix(0, -6.2, s.swoop) + Math.sin(t * 0.4) * 0.6;
			object.position.set(center.x + Math.cos(s.angle) * radius, center.y + height, center.z + Math.sin(s.angle) * radius);
			// Flying anticlockwise round the centre, banked into the turn.
			const heading = yawTo(-Math.sin(s.angle), Math.cos(s.angle));
			object.rotation.set(0, heading, 0);
			object.rotateZ(-mix(0.32, 0.5, s.swoop));

			// A few beats, then a long glide.
			const cycle = (t % 5.5) / 5.5;
			const flap = Math.max(s.swoop, smooth(cycle, 0, 0.05) * (1 - smooth(cycle, 0.35, 0.45)));
			s.wing += dt * mix(0.6, 1.7, flap) * Math.PI * 2;
			const w = s.wing;
			rig.reset();
			for (const [side, n] of SIDES) {
				const up = Math.sin(w);
				rig.turn(`wing_1_${n}`, 'z', side * (0.12 + mix(0.06, 0.7, flap) * up));
				rig.turn(`wing_2_${n}`, 'z', side * mix(0.02, 0.25, flap) * Math.sin(w - 0.7));
				rig.turn(`wing_3_${n}`, 'z', side * (mix(0.05, 0.3, flap) * Math.sin(w - 1.2) - 0.04));
				rig.turn(`wing_2_${n}`, 'y', side * 0.3 * flap * Math.max(0, Math.cos(w)));
				rig.turn(`wing_3_${n}`, 'y', side * 0.4 * flap * Math.max(0, Math.cos(w)));
				rig.turn(`leg_${n}`, 'x', 0.5);
			}
			for (let k = 1; k <= 3; k++) {
				rig.turn(`tail_${k}`, 'x', 0.1 * Math.sin(t * 1.6 - k * 0.8));
				rig.turn(`tail_${k}`, 'y', 0.12 * Math.sin(t * 1.1 - k * 0.9));
			}
			rig.turn('crest', 'x', 0.15 * Math.sin(t * 2.3));
			rig.turn('neck', 'x', 0.1 * flap * Math.sin(w + 1));
			light.intensity = 0.6 + s.swoop * 1.6;
		},
	};
}

/* --- Ak geyik ------------------------------------------------------------ */

function stag(root: THREE.Object3D, world: World) {
	const { object, rig } = body(root, 'geyik', 1.05);
	const GRAZE = new THREE.Vector3(3.9, 0, -1.6);
	const last = world.stones.length - 1;
	const s = { run: 0, graze: 1, alert: 0, gait: 0, heading: 0, home: -1, path: null as THREE.CatmullRomCurve3 | null, travelled: 0, length: 0, gone: false };

	const settleAt = (i: number) => {
		if (i > last) {
			s.gone = true;
			object.visible = false;
			return;
		}
		s.gone = false;
		object.visible = true;
		const p = spotBy(world, i, GRAZE);
		object.position.copy(p);
		const g = world.stones[i].group;
		const side = new THREE.Vector3(1, 0, 0.35).transformDirection(g.matrixWorld);
		s.heading = yawTo(side.x, side.z);
		s.home = i;
		s.path = null;
		s.run = 0;
		s.graze = 1;
		s.alert = 0;
	};

	const flee = (to: number) => {
		const from = object.position.clone();
		const end = to > last ? spotBy(world, last, new THREE.Vector3(8, 0, -14)) : spotBy(world, to, GRAZE);
		const uTo = world.roadU[Math.min(to, last)];
		s.path = roadPath(world, from, end, world.roadU[s.home], uTo);
		// Off to the side of the road, not along it.
		const pts = s.path.points.map((p, k, all) => (k === 0 || k === all.length - 1 ? p : p.clone().add(new THREE.Vector3(3.2, 0, 0))));
		s.path = new THREE.CatmullRomCurve3(pts, false, 'centripetal');
		s.length = s.path.getLength();
		s.travelled = 0;
		s.home = to;
		gsap.timeline()
			.to(s, { graze: 0, alert: 1, duration: 0.45, ease: 'power2.out' })
			.to(s, { run: 1, alert: 0, duration: 0.35, delay: 0.55 });
	};

	const pose = (t: number) => {
		rig.reset();
		const { run, graze, alert } = s;
		const g = s.gait;
		const legs = [
			['fl', 'r', 0.0],
			['fl', 'l', 0.3],
			['hl', 'r', Math.PI],
			['hl', 'l', Math.PI + 0.3],
		] as const;
		for (const [kind, n, off] of legs) {
			const a = Math.sin(g + off);
			const lift = Math.max(0, Math.cos(g + off));
			if (kind === 'fl') {
				rig.turn(`fl_upper_${n}`, 'x', run * 0.6 * a);
				rig.turn(`fl_fore_${n}`, 'x', run * -0.4 * lift);
				rig.turn(`fl_cannon_${n}`, 'x', run * 1.3 * lift);
			} else {
				rig.turn(`hl_thigh_${n}`, 'x', run * 0.55 * a);
				rig.turn(`hl_gaskin_${n}`, 'x', run * -0.3 * lift);
				rig.turn(`hl_cannon_${n}`, 'x', run * 0.5 * lift);
			}
		}
		rig.turn('chest', 'x', run * 0.08 * Math.sin(g + 0.4));

		// Grazing: neck down to the grass, a slow nibble; alert: head high.
		const nibble = Math.max(0, Math.sin(t * 0.5)) * 0.06 * Math.sin(t * 7);
		rig.turn('neck_1', 'x', graze * 1.0 - alert * 0.15 + run * 0.15);
		rig.turn('neck_2', 'x', graze * 0.55 - alert * 0.1);
		rig.turn('head', 'x', graze * (0.4 + nibble) - alert * 0.1);
		for (const [side, n] of SIDES) {
			rig.turn(`fl_upper_${n}`, 'z', graze * side * 0.06);
			rig.turn(`ear_${n}`, 'x', -alert * 0.5 + 0.3 * Math.pow(Math.max(0, Math.sin(t * 0.7 + side)), 16));
			rig.turn(`ear_${n}`, 'y', side * alert * 0.4);
		}
		rig.turn('neck_2', 'y', alert * 0.5);
		rig.turn('tail', 'x', -0.6 * Math.pow(Math.max(0, Math.sin(t * 1.3)), 20) - run * 0.5);
		object.rotation.set(0, s.heading, 0);
		rig.root.position.y = run * 0.12 * Math.abs(Math.sin(g));
	};

	return {
		object,
		focus(i: number, instant: boolean) {
			if (instant || s.home < 0 || s.home < i || s.home > i + 2) return settleAt(i + 1);
			if (s.home === i && !s.gone) flee(i + 2);
		},
		update(t: number, dt: number) {
			if (s.gone) return;
			if (s.path && s.run > 0) {
				const speed = 8 * s.run;
				s.travelled = Math.min(s.length, s.travelled + speed * dt);
				const u = s.travelled / s.length;
				const p = s.path.getPointAt(u);
				p.y = world.heightAt(p.x, p.z);
				object.position.copy(p);
				const tan = s.path.getTangentAt(Math.min(u, 0.999));
				s.heading += turnTo(s.heading, yawTo(tan.x, tan.z)) * Math.min(1, dt * 6);
				s.gait += (speed * dt) / 2.6 * Math.PI * 2;
				if (s.travelled >= s.length) settleAt(s.home);
			}
			pose(t);
		},
	};
}

/* --- Tepegöz --------------------------------------------------------------- */

function giant(root: THREE.Object3D, world: World) {
	const { object, rig, mats } = body(root, 'tepegoz', 2.4);
	const i = world.guardian;
	const eyeLight = new THREE.PointLight('#ffae42', 1.2, 7, 1.6);
	eyeLight.position.set(0, 1.9 * 2.4, 0.5 * 2.4);
	object.add(eyeLight);
	const s = { kneel: 0, roar: 0, look: 0, lookUp: 0, eye: 1 };
	const p = spotBy(world, i, new THREE.Vector3(-3.9, 0, -2.4));
	object.position.copy(p);
	const view = world.stones[i].view;
	const heading = yawTo(view.x - p.x, view.z - p.z) - 0.25;
	object.rotation.set(0, heading, 0);

	const pose = (t: number) => {
		rig.reset();
		const { kneel, roar } = s;
		const breathe = Math.sin(t * 0.9);
		rig.turn('spine', 'x', 0.03 * breathe + kneel * 0.28);
		rig.turn('chest', 'x', -0.02 * breathe - roar * 0.18 + kneel * 0.12);
		// Head towards the camera, eye on the visitor.
		rig.turn('neck', 'y', s.look * 0.4 * (1 - kneel));
		rig.turn('head', 'y', s.look * 0.6 * (1 - kneel));
		rig.turn('head', 'x', -s.lookUp * (1 - kneel) - roar * 0.3 + kneel * 0.45);
		rig.turn('neck', 'x', kneel * 0.35);
		rig.turn('jaw', 'x', roar * 0.5 + 0.03 * breathe + kneel * 0.1);
		for (const [side, n] of SIDES) {
			rig.turn(`arm_${n}`, 'z', side * (0.08 + 0.04 * breathe + roar * 0.55 - kneel * 0.05));
			rig.turn(`arm_${n}`, 'x', -roar * 0.35 - kneel * 0.35 + 0.03 * Math.sin(t * 0.6 + side));
			rig.turn(`fore_${n}`, 'x', -0.25 - roar * 0.5 - kneel * 0.15);
			// Kneeling: knees forward to the ground, shins flat behind.
			rig.turn(`thigh_${n}`, 'x', -0.3 * kneel);
			rig.turn(`shin_${n}`, 'x', 1.85 * kneel);
			rig.turn(`foot_${n}`, 'x', 0.75 * kneel);
			rig.turn(`thigh_${n}`, 'z', side * 0.05 * kneel);
		}
		rig.shift('pelvis', 0, -0.47 * kneel, 0.04 * kneel);
		// The club slips from his hand to lie in front of him.
		rig.turn('club', 'x', -1.3 * kneel);
		mats.isik.emissiveIntensity = 0.25 + 0.75 * s.eye + 0.1 * Math.sin(t * 3) * s.eye;
		eyeLight.intensity = 1.2 * s.eye;
	};

	return {
		object,
		roar() {
			if (s.kneel > 0) return;
			gsap.timeline().to(s, { roar: 1, duration: 0.6, delay: 2.4, ease: 'power3.out' }).to(s, { roar: 0, duration: 1.0, delay: 1.1, ease: 'power2.inOut' });
		},
		fall(instant: boolean) {
			gsap.killTweensOf(s);
			if (instant) {
				Object.assign(s, { kneel: 1, roar: 0, eye: 0 });
				return;
			}
			gsap.timeline()
				.to(s, { roar: 0.6, duration: 0.25 })
				.to(s, { roar: 0, kneel: 1, duration: 1.6, ease: 'bounce.out' })
				.to(s, { eye: 0, duration: 1.4, ease: 'power2.in' }, 0.4);
		},
		update(t: number, dt: number, camera: THREE.Camera) {
			const to = camera.position.clone().sub(object.position);
			const look = clamp(turnTo(heading, yawTo(to.x, to.z)), -0.8, 0.8);
			s.look += (look - s.look) * Math.min(1, dt * 1.5);
			const up = clamp(Math.atan2(camera.position.y - 4.4, Math.hypot(to.x, to.z)), -0.4, 0.3);
			s.lookUp += (up - s.lookUp) * Math.min(1, dt * 1.5);
			pose(t);
		},
	};
}

/* --- Together ------------------------------------------------------------- */

/**
 * The four share bone names (hip, neck, ...), which GLTFLoader makes unique
 * across the file by adding _1, _2. Each bone gets its own name back from the
 * file, so every rig finds the bones it asks for.
 */
function restoreNames(file: GLTF) {
	const nodes = (file.parser.json.nodes ?? []) as { name?: string }[];
	file.scene.traverse((o) => {
		const index = file.parser.associations.get(o)?.nodes;
		const name = index === undefined ? undefined : nodes[index]?.name;
		if (name) o.name = name;
	});
}

export function createCast(file: GLTF, world: World, scene: THREE.Scene): Cast {
	restoreNames(file);
	const root = file.scene;
	const kurt = wolf(root, world);
	const bird = huma(root, world);
	const geyik = stag(root, world);
	const dev = world.guardian >= 0 && world.guardian < world.stones.length ? giant(root, world) : null;
	scene.add(kurt.object, bird.object, geyik.object);
	if (dev) scene.add(dev.object);

	return {
		focus(i, instant) {
			kurt.focus(i, instant);
			bird.focus(i, instant);
			geyik.focus(i, instant);
			if (dev && i === world.guardian && !instant) dev.roar();
		},
		solve(i) {
			kurt.howl();
			bird.swoop();
			if (dev && i === world.guardian) dev.fall(false);
		},
		markSolved(i) {
			if (dev && i === world.guardian) dev.fall(true);
		},
		update(t, dt, camera) {
			kurt.update(t, dt, camera);
			bird.update(t, dt);
			geyik.update(t, dt);
			dev?.update(t, dt, camera);
		},
	};
}
