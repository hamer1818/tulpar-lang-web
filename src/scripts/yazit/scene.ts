// Yazıt Yolu 3D scene: a night steppe with a road of inscription stones.
//
// Each stone carries its lesson's inscription in Orkhon letters, laid out as
// on the real steles: vertical lines read top to bottom, lines from right to
// left. The stone and letter meshes come from public/yazit/yazit.glb, built
// by tools/blender/yazit.py. Everything else (terrain, sky, light) is made
// here, so the download stays small.

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { gsap } from 'gsap';
import { createTulpar } from './tulpar';
import type { Cast } from './cast';

const FIRUZE = new THREE.Color('#4cc9b8');
const GOLD = new THREE.Color('#e3a83b');
const NIGHT = new THREE.Color('#0e1a33');

/** Where the stones stand along the road (x, z); the first is nearest. */
const STONES: [number, number][] = [
	[0, 0],
	[7, -13],
	[-3, -27],
	[5, -41],
	[-2, -55],
	[6, -69],
	[-4, -83],
	[3, -97],
	[-3, -111],
];
const VIEW_DISTANCE = 6.4;
const VIEW_HEIGHT = 2.05;
const LOOK_HEIGHT = 1.7;

export interface YazitScene {
	/** Fly to stone `i` (or jump, when `instant`). */
	focus(i: number, instant?: boolean): Promise<void>;
	/** The inscription of stone `i` lights up, letter by letter. */
	solve(i: number): Promise<void>;
	/** Show stone `i` as already read, without the moment. */
	markSolved(i: number): void;
	dispose(): void;
}

/* --- Small deterministic noise for the terrain ----------------------------- */

function hash(x: number, y: number) {
	const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
	return s - Math.floor(s);
}
function valueNoise(x: number, y: number) {
	const xi = Math.floor(x);
	const yi = Math.floor(y);
	const xf = x - xi;
	const yf = y - yi;
	const u = xf * xf * (3 - 2 * xf);
	const v = yf * yf * (3 - 2 * yf);
	const a = hash(xi, yi);
	const b = hash(xi + 1, yi);
	const c = hash(xi, yi + 1);
	const d = hash(xi + 1, yi + 1);
	return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
function fbm(x: number, y: number) {
	let sum = 0;
	let amp = 0.5;
	let f = 1;
	for (let o = 0; o < 4; o++) {
		sum += amp * valueNoise(x * f, y * f);
		amp *= 0.5;
		f *= 2.03;
	}
	return sum;
}

/* --- Pieces ---------------------------------------------------------------- */

function sky() {
	const geo = new THREE.SphereGeometry(220, 32, 16);
	const mat = new THREE.ShaderMaterial({
		side: THREE.BackSide,
		depthWrite: false,
		fog: false,
		uniforms: {
			zenith: { value: new THREE.Color('#050a1a') },
			horizon: { value: new THREE.Color('#1f3160') },
			glow: { value: new THREE.Color('#3a4f86') },
			moonDir: { value: new THREE.Vector3(-0.5, 0.42, -0.76).normalize() },
		},
		vertexShader: /* glsl */ `
			varying vec3 vDir;
			void main() {
				vDir = normalize(position);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}`,
		fragmentShader: /* glsl */ `
			uniform vec3 zenith; uniform vec3 horizon; uniform vec3 glow; uniform vec3 moonDir;
			varying vec3 vDir;
			void main() {
				float h = clamp(vDir.y, 0.0, 1.0);
				vec3 c = mix(horizon, zenith, pow(h, 0.55));
				float m = max(dot(vDir, moonDir), 0.0);
				c += glow * pow(m, 18.0) * 0.55;
				gl_FragColor = vec4(c, 1.0);
			}`,
	});
	return new THREE.Mesh(geo, mat);
}

function stars(count = 1800) {
	const pos = new Float32Array(count * 3);
	const phase = new Float32Array(count);
	const size = new Float32Array(count);
	for (let i = 0; i < count; i++) {
		const u = Math.random() * Math.PI * 2;
		const y = 0.06 + Math.pow(Math.random(), 0.7) * 0.94;
		const r = Math.sqrt(1 - y * y);
		pos.set([Math.cos(u) * r * 200, y * 200, Math.sin(u) * r * 200], i * 3);
		phase[i] = Math.random() * Math.PI * 2;
		size[i] = 1 + Math.pow(Math.random(), 6) * 2.6;
	}
	const geo = new THREE.BufferGeometry();
	geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
	geo.setAttribute('phase', new THREE.BufferAttribute(phase, 1));
	geo.setAttribute('size', new THREE.BufferAttribute(size, 1));
	const mat = new THREE.ShaderMaterial({
		transparent: true,
		depthWrite: false,
		fog: false,
		uniforms: { time: { value: 0 }, pixelRatio: { value: 1 } },
		vertexShader: /* glsl */ `
			attribute float phase; attribute float size;
			uniform float time; uniform float pixelRatio;
			varying float vAlpha;
			void main() {
				vAlpha = 0.55 + 0.45 * sin(time * (0.6 + fract(phase) * 1.4) + phase);
				gl_PointSize = size * pixelRatio * (1.2 + 0.25 * vAlpha);
				gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
			}`,
		fragmentShader: /* glsl */ `
			varying float vAlpha;
			void main() {
				float d = length(gl_PointCoord - 0.5);
				float a = smoothstep(0.5, 0.0, d) * vAlpha;
				gl_FragColor = vec4(0.95, 0.93, 0.87, a);
			}`,
	});
	return new THREE.Points(geo, mat);
}

function moon(dir: THREE.Vector3) {
	const c = document.createElement('canvas');
	c.width = c.height = 128;
	const g = c.getContext('2d')!;
	const grad = g.createRadialGradient(64, 64, 0, 64, 64, 64);
	grad.addColorStop(0, 'rgba(243,236,221,1)');
	grad.addColorStop(0.22, 'rgba(243,236,221,1)');
	grad.addColorStop(0.26, 'rgba(190,205,255,0.35)');
	grad.addColorStop(1, 'rgba(190,205,255,0)');
	g.fillStyle = grad;
	g.fillRect(0, 0, 128, 128);
	const tex = new THREE.CanvasTexture(c);
	tex.colorSpace = THREE.SRGBColorSpace;
	const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false }));
	sprite.position.copy(dir).multiplyScalar(190);
	sprite.scale.setScalar(36);
	return sprite;
}

/** Distance from (x, z) to the road polyline. */
function roadDistance(x: number, z: number, road: THREE.Vector3[]) {
	let best = Infinity;
	for (let i = 0; i < road.length - 1; i++) {
		const a = road[i];
		const b = road[i + 1];
		const abx = b.x - a.x;
		const abz = b.z - a.z;
		const t = Math.max(0, Math.min(1, ((x - a.x) * abx + (z - a.z) * abz) / (abx * abx + abz * abz)));
		const dx = a.x + abx * t - x;
		const dz = a.z + abz * t - z;
		best = Math.min(best, Math.hypot(dx, dz));
	}
	return best;
}

/** The height of the steppe at (x, z): flat along the road, hills away from it. */
function ground(road: THREE.Vector3[]) {
	const near = road[0].z;
	const far = road[road.length - 1].z;
	const midZ = (near + far) / 2;
	return (x: number, z: number) => {
		const d = roadDistance(x, z, road);
		const flat = THREE.MathUtils.smoothstep(d, 2.5, 14);
		// Hills rise with the distance from the road, more so at its sides.
		const away = THREE.MathUtils.smoothstep(Math.hypot(x, Math.max(0, Math.abs(z - midZ) - Math.abs(near - far) / 2)), 30, 110);
		return (fbm(x * 0.045, z * 0.045) - 0.45) * (2.2 + Math.max(away, THREE.MathUtils.smoothstep(d, 20, 90)) * 9) * flat;
	};
}

function terrain(road: THREE.Vector3[], heightAt: (x: number, z: number) => number) {
	// Centred on the road, with 100 units of steppe around it on every side.
	const near = road[0].z;
	const far = road[road.length - 1].z;
	const midZ = (near + far) / 2;
	const length = Math.abs(near - far) + 200;
	const geo = new THREE.PlaneGeometry(240, length, 180, Math.round(length * 0.75));
	geo.rotateX(-Math.PI / 2);
	geo.translate(0, 0, midZ);
	const pos = geo.attributes.position as THREE.BufferAttribute;
	const colors = new Float32Array(pos.count * 3);
	const dry = new THREE.Color('#2f3a2b');
	const deep = new THREE.Color('#161f1d');
	const c = new THREE.Color();
	for (let i = 0; i < pos.count; i++) {
		const x = pos.getX(i);
		const z = pos.getZ(i);
		pos.setY(i, heightAt(x, z));
		c.copy(deep).lerp(dry, THREE.MathUtils.clamp(fbm(x * 0.12 + 40, z * 0.12) * 1.4 - 0.25, 0, 1));
		colors.set([c.r, c.g, c.b], i * 3);
	}
	geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
	geo.computeVertexNormals();
	const mesh = new THREE.Mesh(
		geo,
		new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, flatShading: true }),
	);
	mesh.receiveShadow = true;
	return mesh;
}

function rocks(road: THREE.Vector3[]) {
	const near = road[0].z + 4;
	const span = Math.abs(near - road[road.length - 1].z) + 20;
	const count = Math.round(span * 1.75);
	const geo = new THREE.IcosahedronGeometry(0.3, 0);
	const mat = new THREE.MeshStandardMaterial({ color: '#4a4d55', roughness: 0.95, flatShading: true });
	const mesh = new THREE.InstancedMesh(geo, mat, count);
	const m = new THREE.Matrix4();
	const q = new THREE.Quaternion();
	const e = new THREE.Euler();
	let placed = 0;
	while (placed < count) {
		const x = (Math.random() - 0.5) * 70;
		const z = near - Math.random() * span;
		const d = roadDistance(x, z, road);
		if (d < 2.2 || d > 26) continue;
		const s = 0.4 + Math.pow(Math.random(), 3) * 2.2;
		q.setFromEuler(e.set(Math.random() * 3, Math.random() * 3, Math.random() * 3));
		m.compose(new THREE.Vector3(x, 0.05 * s, z), q, new THREE.Vector3(s, s * 0.6, s));
		mesh.setMatrixAt(placed++, m);
	}
	mesh.castShadow = true;
	mesh.receiveShadow = true;
	return mesh;
}

/** Small lights along the road, like lanterns marking the way. */
function roadLights(curve: THREE.CatmullRomCurve3) {
	const count = Math.round(curve.getLength() * 1.6);
	const mesh = new THREE.InstancedMesh(
		new THREE.SphereGeometry(0.045, 8, 6),
		new THREE.MeshBasicMaterial({ color: FIRUZE, transparent: true, opacity: 0.7 }),
		count,
	);
	const m = new THREE.Matrix4();
	for (let i = 0; i < count; i++) {
		const p = curve.getPointAt(i / (count - 1));
		m.makeTranslation(p.x, 0.06, p.z);
		mesh.setMatrixAt(i, m);
	}
	return mesh;
}

/* --- Inscription stones ---------------------------------------------------- */

interface Stone {
	group: THREE.Group;
	glyphs: THREE.MeshStandardMaterial[];
	light: THREE.PointLight;
	view: THREE.Vector3;
	look: THREE.Vector3;
	solved: boolean;
}

interface Kit {
	stele: THREE.Mesh;
	base: THREE.Mesh;
	letters: Map<string, { geo: THREE.BufferGeometry; width: number }>;
	sep: { geo: THREE.BufferGeometry; width: number };
}

/**
 * A kit mesh's geometry in its own node's space. Compression stores positions
 * as small integers and puts the scale and offset that undo it on the node;
 * the stones use only the geometry, so that transform is baked back in (as
 * floats, so letters of every size still merge into one stone).
 */
function baked(mesh: THREE.Mesh) {
	const geo = new THREE.BufferGeometry();
	for (const [name, attr] of Object.entries(mesh.geometry.attributes)) {
		const a = attr as THREE.BufferAttribute;
		const out = new Float32Array(a.count * a.itemSize);
		for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) out[i * a.itemSize + k] = a.getComponent(i, k);
		geo.setAttribute(name, new THREE.BufferAttribute(out, a.itemSize));
	}
	if (mesh.geometry.index) geo.setIndex(mesh.geometry.index.clone());
	mesh.updateMatrix();
	geo.applyMatrix4(mesh.matrix);
	mesh.geometry = geo;
	mesh.position.set(0, 0, 0);
	mesh.quaternion.identity();
	mesh.scale.set(1, 1, 1);
	return mesh;
}

function kitFrom(root: THREE.Object3D): Kit {
	const find = (name: string) => {
		const o = root.getObjectByName(name);
		if (!(o instanceof THREE.Mesh)) throw new Error(`yazit.glb has no ${name}`);
		return baked(o);
	};
	const measure = (geo: THREE.BufferGeometry) => {
		geo.computeBoundingBox();
		const b = geo.boundingBox!;
		return b.max.x - b.min.x;
	};
	const letters = new Map<string, { geo: THREE.BufferGeometry; width: number }>();
	root.traverse((o) => {
		const m = /^rune_([0-9a-f]+)$/.exec(o.name);
		if (m && o instanceof THREE.Mesh) {
			baked(o);
			letters.set(String.fromCodePoint(parseInt(m[1], 16)), { geo: o.geometry, width: measure(o.geometry) });
		}
	});
	const sep = find('sep');
	return { stele: find('stele'), base: find('base'), letters, sep: { geo: sep.geometry, width: measure(sep.geometry) } };
}

const stoneMaterial = (tint: number) =>
	new THREE.MeshStandardMaterial({
		color: new THREE.Color('#62666f').offsetHSL(0, 0, tint),
		roughness: 0.93,
		metalness: 0,
	});

function runeMaterial() {
	return new THREE.MeshStandardMaterial({
		color: '#7d6a45',
		roughness: 0.42,
		metalness: 0.55,
		emissive: new THREE.Color(0, 0, 0),
		emissiveIntensity: 1,
	});
}

/**
 * Lay `words` out on the stone's face: each line runs top to bottom, lines
 * go right to left, words are split by the two-dot separator.
 */
function carve(kit: Kit, words: string[][], group: THREE.Group) {
	const TOP = 2.78;
	const BOTTOM = 0.72;
	const FACE_Z = 0.2;
	const FACE_WIDTH = 0.96; // the stele is 1.1 wide; keep a margin at the edges
	type Piece = { geo: THREE.BufferGeometry; width: number };

	// Vertical lines, read top to bottom; a word moves to the next line whole.
	const layout = (size: number, gap: number) => {
		const lines: Piece[][] = [[]];
		let used = 0;
		words.forEach((word, w) => {
			const pieces: Piece[] = word.map((r) => kit.letters.get(r)).filter(Boolean) as Piece[];
			if (w > 0) pieces.unshift(kit.sep);
			const length = pieces.reduce((s, p) => s + p.width * size + gap, 0);
			if (used > 0 && used + length > TOP - BOTTOM) {
				lines.push([]);
				used = 0;
				if (pieces[0] === kit.sep) pieces.shift(); // a line never starts with a separator
			}
			lines[lines.length - 1].push(...pieces);
			used += pieces.reduce((s, p) => s + p.width * size + gap, 0);
		});
		return lines;
	};
	// Letters 0.2 tall where the inscription fits; smaller where it would
	// run off the sides of the stone.
	let SIZE = 0.2;
	let GAP = SIZE * 0.2;
	let LINE = SIZE * 1.4;
	let lines = layout(SIZE, GAP);
	while (SIZE > 0.12 && (lines.length - 1) * LINE + SIZE > FACE_WIDTH) {
		SIZE -= 0.01;
		GAP = SIZE * 0.2;
		LINE = SIZE * 1.4;
		lines = layout(SIZE, GAP);
	}
	const materials: THREE.MeshStandardMaterial[] = [];
	const firstX = ((lines.length - 1) * LINE) / 2;
	lines.forEach((line, l) => {
		let y = TOP;
		const x = firstX - l * LINE;
		for (const piece of line) {
			const h = piece.width * SIZE;
			const mat = runeMaterial();
			const mesh = new THREE.Mesh(piece.geo, mat);
			mesh.scale.set(SIZE, SIZE, SIZE * 2.2);
			mesh.rotation.z = -Math.PI / 2; // the script turned to run downwards
			mesh.position.set(x, y - h / 2, FACE_Z);
			mesh.castShadow = true;
			group.add(mesh);
			materials.push(mat);
			y -= h + GAP;
		}
	});
	return materials;
}

/* --- The scene ------------------------------------------------------------- */

export interface SceneOptions {
	/** The stone Tepegöz guards (the lesson on errors), or -1. */
	guardian?: number;
}

export async function createScene(canvas: HTMLCanvasElement, inscriptions: string[][][], options: SceneOptions = {}): Promise<YazitScene> {
	const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
	renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
	renderer.outputColorSpace = THREE.SRGBColorSpace;
	renderer.toneMapping = THREE.ACESFilmicToneMapping;
	renderer.toneMappingExposure = 1.15;
	renderer.shadowMap.enabled = true;
	renderer.shadowMap.type = THREE.PCFSoftShadowMap;

	const scene = new THREE.Scene();
	scene.background = NIGHT;
	scene.fog = new THREE.Fog('#16244a', 16, 85);
	const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 500);

	const moonDir = new THREE.Vector3(-0.5, 0.42, -0.76).normalize();
	scene.add(sky(), moon(moonDir));
	const starField = stars();
	scene.add(starField);

	scene.add(new THREE.HemisphereLight('#41558f', '#0b0f18', 1.1));
	const moonLight = new THREE.DirectionalLight('#c3d1ff', 2.1);
	moonLight.position.copy(moonDir).multiplyScalar(40).add(new THREE.Vector3(0, 0, -25));
	moonLight.target.position.set(0, 0, -25);
	moonLight.castShadow = true;
	moonLight.shadow.mapSize.set(2048, 2048);
	Object.assign(moonLight.shadow.camera, { left: -32, right: 32, top: 40, bottom: -40, near: 1, far: 120 });
	moonLight.shadow.bias = -0.0008;
	moonLight.shadow.normalBias = 0.03;
	scene.add(moonLight, moonLight.target);
	// The moon rims the stones from behind; a soft sky light from the road's
	// side lets the chisel marks on their faces read.
	const fill = new THREE.DirectionalLight('#9fb4ec', 1.25);
	fill.position.set(9, 7, 22);
	fill.target.position.set(0, 1, -25);
	scene.add(fill, fill.target);

	// The road: from the start, past the front of every stone.
	const count = Math.min(inscriptions.length, STONES.length);
	const spots = STONES.slice(0, count).map(([x, z]) => new THREE.Vector3(x, 0, z));
	const start = new THREE.Vector3(spots[0].x + 1.5, 0, spots[0].z + 12);
	const facing = spots.map((s, i) => {
		const from = i === 0 ? start : spots[i - 1];
		return new THREE.Vector3().subVectors(from, s).setY(0).normalize();
	});
	const roadPoints = [start, ...spots.map((s, i) => s.clone().addScaledVector(facing[i], 2.2))];
	const roadCurve = new THREE.CatmullRomCurve3(roadPoints, false, 'centripetal');
	const road = roadCurve.getSpacedPoints(80);
	const heightAt = ground(road);
	scene.add(terrain(road, heightAt), rocks(road), roadLights(roadCurve));

	// The models are meshopt-compressed (npm run yazit:3d); the decoder ships with three.
	const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
	const gltf = await loader.loadAsync('/yazit/yazit.glb');
	const kit = kitFrom(gltf.scene);

	const stones: Stone[] = spots.map((spot, i) => {
		const group = new THREE.Group();
		const tint = (hash(i, 3) - 0.5) * 0.06;
		const stele = new THREE.Mesh(kit.stele.geometry, stoneMaterial(tint));
		const base = new THREE.Mesh(kit.base.geometry, stoneMaterial(tint - 0.04));
		for (const m of [stele, base]) {
			m.castShadow = true;
			m.receiveShadow = true;
			group.add(m);
		}
		const glyphs = carve(kit, inscriptions[i], group);
		const light = new THREE.PointLight(FIRUZE, 0, 6, 1.6);
		light.position.set(0, 1.7, 1.2);
		group.add(light);
		group.position.copy(spot);
		group.rotation.y = Math.atan2(facing[i].x, facing[i].z) + (hash(i, 9) - 0.5) * 0.12;
		scene.add(group);
		const look = spot.clone().setY(LOOK_HEIGHT);
		const view = spot.clone().addScaledVector(facing[i], VIEW_DISTANCE).setY(VIEW_HEIGHT);
		return { group, glyphs, light, view, look, solved: false };
	});

	// Tulpar waits high over the start of the road and leads the way in.
	const tulpar = createTulpar(gltf.scene);
	tulpar.placeAt(start.clone().add(new THREE.Vector3(-1.5, 4.2, 2)), spots[0]);
	scene.add(tulpar.object);

	// The others on the road come in their own file, once the road is up.
	let cast: Cast | null = null;
	const solvedStones = new Set<number>();
	let castAt = -1;
	Promise.all([import('./cast'), loader.loadAsync('/yazit/karakterler.glb')])
		.then(([{ createCast }, file]) => {
			cast = createCast(
				file,
				{
					stones,
					road: roadCurve,
					roadU: stones.map((_, i) => (i + 1) / (roadPoints.length - 1)),
					heightAt,
					guardian: options.guardian ?? -1,
				},
				scene,
			);
			for (const i of solvedStones) cast.markSolved(i);
			if (castAt >= 0) cast.focus(castAt, true);
		})
		.catch((e) => console.warn('Yazıt Yolu: the other characters did not load', e));

	// Camera rig: a base position and target, plus a slow breath of motion.
	const rig = {
		pos: new THREE.Vector3(start.x + 6, 9, start.z + 14),
		look: stones[0].look.clone(),
	};
	let active = -1;

	const resize = () => {
		const { clientWidth: w, clientHeight: h } = canvas.parentElement ?? canvas;
		if (!w || !h) return;
		renderer.setSize(w, h, false);
		camera.aspect = w / h;
		// Keep the whole stone in frame in tall, narrow views.
		camera.fov = THREE.MathUtils.clamp(40 / Math.min(1, camera.aspect / 1.1), 40, 62);
		camera.updateProjectionMatrix();
		(starField.material as THREE.ShaderMaterial).uniforms.pixelRatio.value = renderer.getPixelRatio();
	};
	const observer = new ResizeObserver(resize);
	observer.observe(canvas.parentElement ?? canvas);
	resize();

	const clock = new THREE.Clock();
	renderer.setAnimationLoop(() => {
		const dt = Math.min(clock.getDelta(), 0.1);
		const t = clock.elapsedTime;
		tulpar.update(t, dt);
		cast?.update(t, dt, camera);
		// The moon's shadow box (a few stones wide) travels with the view.
		moonLight.target.position.set(rig.look.x, 0, rig.look.z);
		moonLight.position.copy(moonLight.target.position).addScaledVector(moonDir, 40);
		(starField.material as THREE.ShaderMaterial).uniforms.time.value = t;
		camera.position.set(rig.pos.x + Math.sin(t * 0.21) * 0.07, rig.pos.y + Math.sin(t * 0.33) * 0.05, rig.pos.z);
		camera.lookAt(rig.look);
		// The stone waiting to be read breathes in turquoise.
		stones.forEach((s, i) => {
			if (i !== active || s.solved) return;
			const k = 0.05 + 0.07 * (0.5 + 0.5 * Math.sin(t * 1.6));
			for (const g of s.glyphs) g.emissive.copy(FIRUZE).multiplyScalar(k);
			s.light.intensity = 0.6 + Math.sin(t * 1.6) * 0.25;
		});
		renderer.render(scene, camera);
	});

	const settle = (i: number) => {
		active = i;
		stones.forEach((s, j) => {
			if (!s.solved && j !== i) {
				for (const g of s.glyphs) g.emissive.setRGB(0, 0, 0);
				s.light.intensity = 0;
			}
		});
	};

	return {
		focus(i, instant = false) {
			i = Math.max(0, Math.min(stones.length - 1, i));
			const to = stones[i];
			cast?.focus(i, instant || castAt < 0);
			castAt = i;
			if (instant) {
				rig.pos.copy(to.view);
				rig.look.copy(to.look);
				tulpar.place(to.group);
				settle(i);
				return Promise.resolve();
			}
			// Tulpar leads: it sets off at once and lands as the camera arrives.
			const horse = tulpar.fly(to.group, 2.7);
			const fromPos = rig.pos.clone();
			const fromLook = rig.look.clone();
			const mid = fromPos.clone().lerp(to.view, 0.5);
			mid.y += 2.8 + fromPos.distanceTo(to.view) * 0.08;
			const path = new THREE.CatmullRomCurve3([fromPos, mid, to.view.clone()]);
			const state = { t: 0 };
			return new Promise<void>((resolve) => {
				gsap.to(state, {
					t: 1,
					duration: 2.6,
					ease: 'power2.inOut',
					onUpdate: () => {
						rig.pos.copy(path.getPoint(state.t));
						rig.look.lerpVectors(fromLook, to.look, gsap.parseEase('power1.inOut')(state.t));
						// Mid-flight the camera follows the horse it is flying behind.
						rig.look.lerp(tulpar.object.position, Math.sin(Math.PI * state.t) * 0.75);
					},
					onComplete: () => {
						settle(i);
						horse.then(() => resolve());
					},
				});
			});
		},

		solve(i) {
			const s = stones[i];
			s.solved = true;
			solvedStones.add(i);
			tulpar.cheer();
			cast?.solve(i);
			const tl = gsap.timeline();
			s.glyphs.forEach((g, n) => {
				const flash = { k: 0 };
				tl.to(
					flash,
					{
						k: 1,
						duration: 1.1,
						ease: 'none',
						onUpdate: () => {
							// Turquoise flare, then it settles into gold.
							const k = flash.k;
							const c = k < 0.25 ? FIRUZE.clone().multiplyScalar(0.3 + k * 8) : FIRUZE.clone().lerp(GOLD, (k - 0.25) / 0.75).multiplyScalar(2.3 - (k - 0.25) * 2.2);
							g.emissive.copy(c);
						},
					},
					n * 0.07,
				);
			});
			tl.to(s.light, { intensity: 3.2, duration: 0.5, ease: 'power2.out' }, 0)
				.add(() => s.light.color.copy(GOLD), 0.6)
				.to(s.light, { intensity: 1.1, duration: 1.2, ease: 'power2.inOut' }, 0.6);
			return new Promise<void>((resolve) => tl.eventCallback('onComplete', () => resolve()));
		},

		markSolved(i) {
			const s = stones[i];
			s.solved = true;
			solvedStones.add(i);
			cast?.markSolved(i);
			for (const g of s.glyphs) g.emissive.copy(GOLD).multiplyScalar(0.55);
			s.light.color.copy(GOLD);
			s.light.intensity = 1.1;
		},

		dispose() {
			renderer.setAnimationLoop(null);
			observer.disconnect();
			renderer.dispose();
		},
	};
}
