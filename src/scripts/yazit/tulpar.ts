// Tulpar, the winged horse of Turkic legend, guiding the visitor down the
// road: a dapple grey (ak boz) with feathered wings. It hovers up and to
// the right of the stone being read, turned three quarters towards the
// viewer, legs paddling slowly; between stones it flies ahead of the
// camera with its forelegs tucked, banking into the turns; when an
// inscription is read it rears, strikes out with its forelegs and its mane,
// tail and feathers catch a turquoise light.
//
// The skinned mesh `tulpar` under `tulpar_rig` in public/yazit/yazit.glb
// comes from tools/blender/canlilar.py, standing, wings spread; every pose
// here is bone turns from that (see rig.ts).

import * as THREE from 'three';
import { gsap } from 'gsap';
import { Rig, mix } from './rig';

const FIRUZE = new THREE.Color('#4cc9b8');

/** Where the horse hovers, in the stone's own space, and where it faces. */
const PERCH = new THREE.Vector3(1.35, 2.7, 0.7);
const HEADING = new THREE.Vector3(-1, 0, 0.55).normalize();
const SCALE = 0.55;
/** Height of the barrel above the hooves in the model, in metres. */
const BODY_HEIGHT = 1.32;

// Wingbeats per second, resting and in flight.
const BEAT_HOVER = 1.1;
const BEAT_FLIGHT = 1.9;
const BEAT_CHEER = 2.6;

export interface Tulpar {
	object: THREE.Group;
	/** Hover by `stone` straight away. */
	place(stone: THREE.Object3D): void;
	/** Hover somewhere in the open, facing `towards` (the start of the road). */
	placeAt(position: THREE.Vector3, towards: THREE.Vector3): void;
	/** Fly to `stone`'s perch. */
	fly(stone: THREE.Object3D, duration: number): Promise<void>;
	/** Rear up and flare: the inscription was read. */
	cheer(): void;
	update(t: number, dt: number): void;
}

const perchOf = (stone: THREE.Object3D) => {
	stone.updateWorldMatrix(true, false);
	const position = stone.localToWorld(PERCH.clone());
	const heading = HEADING.clone().transformDirection(stone.matrixWorld).setY(0).normalize();
	return { position, heading };
};

/** The rotation that points the horse's nose (+Z) along `dir`. */
const facing = (dir: THREE.Vector3) =>
	new THREE.Quaternion().setFromRotationMatrix(
		new THREE.Matrix4().lookAt(new THREE.Vector3(), dir.clone().negate(), new THREE.Vector3(0, 1, 0)),
	);

/** The materials every creature shares, by their slot names in the .glb. */
export function creatureMaterials() {
	// `isik` glows in its own vertex colours: emissive times the colour.
	const isik = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.4, emissive: '#ffffff', emissiveIntensity: 0.45, side: THREE.DoubleSide });
	isik.onBeforeCompile = (shader) => {
		shader.fragmentShader = shader.fragmentShader.replace('vec3 totalEmissiveRadiance = emissive;', 'vec3 totalEmissiveRadiance = emissive * vColor.rgb;');
	};
	isik.customProgramCacheKey = () => 'yazit-isik';
	return {
		deri: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }),
		tuy: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.72, metalness: 0, side: THREE.DoubleSide }),
		goz: new THREE.MeshStandardMaterial({ color: '#0a0a0c', roughness: 0.12, metalness: 0.2 }),
		isik,
	};
}

/** Give every mesh under `root` its material by slot name; casts shadows. */
export function dress(root: THREE.Object3D, mats: Record<string, THREE.Material>) {
	root.traverse((o) => {
		if (!(o instanceof THREE.Mesh)) return;
		const name = (o.material as THREE.Material).name;
		o.material = mats[name] ?? mats.deri;
		o.castShadow = true;
	});
}

export function createTulpar(root: THREE.Object3D): Tulpar {
	const node = root.getObjectByName('tulpar_rig');
	if (!node) throw new Error('yazit.glb has no tulpar_rig');
	const mats = creatureMaterials();
	mats.tuy.emissive.copy(FIRUZE);
	mats.tuy.emissiveIntensity = 0;
	dress(node, mats);

	const object = new THREE.Group();
	const lift = new THREE.Group(); // bobs and rears inside `object`
	lift.scale.setScalar(SCALE);
	object.add(lift);
	node.position.set(0, -BODY_HEIGHT, 0);
	lift.add(node);
	const rig = new Rig(node);

	// A little of its own light, so the stones and grass catch it passing.
	const light = new THREE.PointLight(FIRUZE, 0.7, 5, 1.8);
	light.position.set(0, 0.2, 0.3);
	object.add(light);

	const state = { beat: BEAT_HOVER, target: BEAT_HOVER, phase: 0, gait: 0, rear: 0, fly: 0, flying: false };
	const home = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };

	const settle = (position: THREE.Vector3, heading: THREE.Vector3) => {
		home.position.copy(position);
		home.quaternion.copy(facing(heading));
		object.position.copy(position);
		object.quaternion.copy(home.quaternion);
	};

	const glow = (k: number) => {
		mats.tuy.emissiveIntensity = k * 0.55;
		light.intensity = 0.7 + k * 2.4;
	};

	/** The pose for this frame: hovering, flying and rearing blended. */
	const pose = (t: number) => {
		rig.reset();
		const { fly, rear } = state;
		const w = state.phase;
		const up = Math.sin(w);
		const rising = Math.max(0, Math.cos(w)); // the upstroke folds the wing
		const g = state.gait;

		// Wings: shoulder, elbow and wrist follow one another a little late.
		const amp = mix(0.55, 0.8, fly) + rear * 0.15;
		for (const [s, n] of [
			[1, 'r'],
			[-1, 'l'],
		] as const) {
			rig.turn(`wing_1_${n}`, 'z', s * (0.18 + amp * up));
			rig.turn(`wing_2_${n}`, 'z', s * 0.28 * Math.sin(w - 0.7));
			rig.turn(`wing_3_${n}`, 'z', s * 0.32 * Math.sin(w - 1.2));
			rig.turn(`wing_2_${n}`, 'y', s * (0.12 + 0.3 * rising));
			rig.turn(`wing_3_${n}`, 'y', s * (0.1 + 0.45 * rising));
			rig.turn(`wing_1_${n}`, 'x', -0.12 * Math.cos(w)); // leading edge dips on the downstroke
		}

		// Legs: a slow canter in the air while hovering; tucked in flight;
		// striking out when it rears.
		for (const [s, n, off] of [
			[1, 'r', 0],
			[-1, 'l', 0.9],
		] as const) {
			const a = Math.sin(g + off);
			const b = Math.sin(g + off - 1.1);
			const hover = {
				flUpper: -0.25 + 0.22 * a,
				flFore: -0.15 + 0.2 * a,
				flCannon: 0.75 + 0.45 * Math.max(0, b),
				flHoof: 0.35,
				hlThigh: 0.18 - 0.2 * a,
				hlGaskin: -0.1 - 0.15 * a,
				hlCannon: 0.35 + 0.3 * Math.max(0, -b),
				hlHoof: 0.3,
			};
			const flight = { flUpper: -0.75, flFore: -0.55, flCannon: 1.9, flHoof: 0.6, hlThigh: 0.6, hlGaskin: 0.35, hlCannon: -0.15, hlHoof: 0.5 };
			const strike = Math.sin(t * 7 + off * 2);
			const rearing = {
				flUpper: -1.15 + 0.25 * strike,
				flFore: -0.45 + 0.2 * strike,
				flCannon: 1.25 + 0.35 * strike,
				flHoof: 0.4,
				hlThigh: -0.35,
				hlGaskin: 0.1,
				hlCannon: 0.15,
				hlHoof: 0.2,
			};
			const pick = (k: keyof typeof hover) => mix(mix(hover[k], flight[k], fly), rearing[k], rear);
			rig.turn(`fl_upper_${n}`, 'x', pick('flUpper'));
			rig.turn(`fl_fore_${n}`, 'x', pick('flFore'));
			rig.turn(`fl_cannon_${n}`, 'x', pick('flCannon'));
			rig.turn(`fl_hoof_${n}`, 'x', pick('flHoof'));
			rig.turn(`hl_thigh_${n}`, 'x', pick('hlThigh'));
			rig.turn(`hl_gaskin_${n}`, 'x', pick('hlGaskin'));
			rig.turn(`hl_cannon_${n}`, 'x', pick('hlCannon'));
			rig.turn(`hl_hoof_${n}`, 'x', pick('hlHoof'));
			rig.turn(`fl_upper_${n}`, 'z', s * 0.05);
			rig.turn(`hl_thigh_${n}`, 'z', s * 0.04);
		}

		// Tail: hangs while hovering, streams out behind in flight, swishes.
		const wave = (k: number, speed: number) => Math.sin(t * speed - k * 0.7);
		rig.turn('tail_1', 'x', mix(0.35, 1.15, fly) + rear * 0.25 + 0.06 * wave(0, 1.7));
		rig.turn('tail_2', 'x', mix(0.12, 0.25, fly) + 0.1 * wave(1, 2.2));
		rig.turn('tail_3', 'x', mix(0.08, 0.15, fly) + 0.12 * wave(2, 2.2));
		rig.turn('tail_4', 'x', 0.14 * wave(3, 2.2));
		for (let i = 1; i <= 4; i++) rig.turn(`tail_${i}`, 'z', (0.05 + i * 0.03) * wave(i, mix(1.1, 2.4, fly)));

		// Neck and head: stretched forward in flight, raised when rearing,
		// nodding with the wingbeat; ears flick now and then.
		const nod = 0.05 * Math.sin(w + 1.2);
		rig.turn('neck_1', 'x', 0.22 * fly - 0.3 * rear + nod);
		rig.turn('neck_2', 'x', 0.12 * fly - 0.2 * rear + nod * 0.6);
		rig.turn('head', 'x', -0.1 * fly + 0.15 * rear - nod);
		rig.turn('neck_2', 'y', 0.12 * Math.sin(t * 0.37) * (1 - fly));
		rig.turn('ear_r', 'x', -0.5 * Math.pow(Math.max(0, Math.sin(t * 0.9)), 12));
		rig.turn('ear_l', 'x', -0.5 * Math.pow(Math.max(0, Math.sin(t * 0.9 + 2.1)), 12));

		// The body rises as the wings push down, and lifts its front to rear.
		lift.position.y = -Math.cos(w) * 0.05;
		lift.rotation.x = -0.06 * Math.sin(w + 0.6) - rear * 0.75 + fly * 0.06;
	};

	return {
		object,

		place(stone) {
			const p = perchOf(stone);
			settle(p.position, p.heading);
		},

		placeAt(position, towards) {
			settle(position, towards.clone().sub(position).setY(0).normalize());
		},

		fly(stone, duration) {
			const to = perchOf(stone);
			const from = object.position.clone();
			const fromQ = object.quaternion.clone();
			const toQ = facing(to.heading);
			const ahead = to.position.clone().sub(from);
			const mid = from.clone().addScaledVector(ahead, 0.5);
			mid.y = Math.max(from.y, to.position.y) + 1.6 + ahead.length() * 0.06;
			// Lift off along its current heading, arc over, then glide in.
			const liftOff = from.clone().add(new THREE.Vector3(0, 0.9, 0)).addScaledVector(ahead, 0.15);
			const glideIn = to.position.clone().add(new THREE.Vector3(0, 0.6, 0)).addScaledVector(to.heading, -1.4);
			const path = new THREE.CatmullRomCurve3([from, liftOff, mid, glideIn, to.position.clone()], false, 'centripetal');
			const p = { t: 0 };
			const along = new THREE.Quaternion();
			const tangent = new THREE.Vector3();
			let lastYaw = Math.atan2(path.getTangentAt(0).x, path.getTangentAt(0).z);
			let bank = 0;
			state.flying = true;
			state.target = BEAT_FLIGHT;
			return new Promise<void>((resolve) => {
				gsap.to(p, {
					t: 1,
					duration,
					ease: 'power1.inOut',
					onUpdate: () => {
						const t = p.t;
						object.position.copy(path.getPointAt(t));
						path.getTangentAt(Math.min(t, 0.999), tangent);
						// Nose along the path; lean into turns; ease into the hover pose at both ends.
						along.copy(facing(tangent.clone().setY(tangent.y * 0.6).normalize()));
						const yaw = Math.atan2(tangent.x, tangent.z);
						let dyaw = yaw - lastYaw;
						dyaw = Math.atan2(Math.sin(dyaw), Math.cos(dyaw));
						lastYaw = yaw;
						bank += (THREE.MathUtils.clamp(-dyaw * 18, -0.6, 0.6) - bank) * 0.15;
						along.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), bank));
						const start = THREE.MathUtils.smoothstep(t, 0, 0.18);
						const end = THREE.MathUtils.smoothstep(t, 0.78, 1);
						object.quaternion.copy(fromQ).slerp(along, start).slerp(toQ, end);
						// Legs tuck as it lifts off and let down as it comes in.
						state.fly = start * (1 - end);
						if (t > 0.75) state.target = BEAT_HOVER;
					},
					onComplete: () => {
						state.flying = false;
						state.fly = 0;
						settle(to.position, to.heading);
						resolve();
					},
				});
			});
		},

		cheer() {
			const k = { v: 0 };
			gsap
				.timeline()
				.to(k, {
					v: 1,
					duration: 0.5,
					ease: 'power2.out',
					onStart: () => (state.target = BEAT_CHEER),
					onUpdate: () => {
						state.rear = k.v;
						glow(k.v);
					},
				})
				.to(k, {
					v: 0,
					duration: 1.4,
					ease: 'power2.inOut',
					delay: 0.45,
					onStart: () => (state.target = BEAT_HOVER),
					onUpdate: () => {
						state.rear = k.v;
						glow(k.v);
					},
				});
		},

		update(t, dt) {
			state.beat += (state.target - state.beat) * Math.min(1, dt * 3);
			state.phase += dt * state.beat * Math.PI * 2;
			state.gait += dt * mix(1.6, 0.4, state.fly) * Math.PI * 2 * 0.5;
			pose(t);
			if (!state.flying) {
				// Drift a little around the perch, never quite still.
				object.position.set(
					home.position.x + Math.sin(t * 0.47) * 0.14,
					home.position.y + Math.sin(t * 0.71) * 0.1,
					home.position.z + Math.cos(t * 0.39) * 0.1,
				);
				object.quaternion.copy(home.quaternion).multiply(
					new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), Math.sin(t * 0.33) * 0.12),
				);
			}
		},
	};
}
