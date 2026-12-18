// Bends the skeletons that tools/blender/canlilar.py builds. Every creature
// is modelled standing in its rest pose; each frame the page resets the
// bones and turns them about the creature's own axes: x to its side, y up,
// z forward. A turn is taken in the bone's own frame, so a knee bends about
// the leg's sideways axis however the hip above it has turned.
//
// For a leg hanging down, a positive turn about x swings the foot backwards;
// about z, it lifts a limb on the +x side (its _r bones) outwards.

import * as THREE from 'three';

export type Axis = 'x' | 'y' | 'z';

const AXES: Record<Axis, THREE.Vector3> = {
	x: new THREE.Vector3(1, 0, 0),
	y: new THREE.Vector3(0, 1, 0),
	z: new THREE.Vector3(0, 0, 1),
};

interface Joint {
	bone: THREE.Bone;
	rest: THREE.Quaternion;
	restPosition: THREE.Vector3;
	axes: Record<Axis, THREE.Vector3>;
	/** From the creature's axes into the parent's frame, and its scale. */
	toParent: THREE.Quaternion;
	parentScale: number;
}

export class Rig {
	readonly root: THREE.Object3D;
	private joints = new Map<string, Joint>();
	private q = new THREE.Quaternion();
	private v = new THREE.Vector3();

	constructor(root: THREE.Object3D) {
		this.root = root;
		root.updateMatrixWorld(true);
		const inverse = root.matrixWorld.clone().invert();
		const m = new THREE.Matrix4();
		const p = new THREE.Vector3();
		const q = new THREE.Quaternion();
		const s = new THREE.Vector3();
		root.traverse((o) => {
			if ((o as THREE.SkinnedMesh).isSkinnedMesh) o.frustumCulled = false; // poses leave the rest-pose bounds
			if (!(o as THREE.Bone).isBone) return;
			m.multiplyMatrices(inverse, o.matrixWorld).decompose(p, q, s);
			const toBone = q.clone().invert();
			const pq = new THREE.Quaternion();
			const ps = new THREE.Vector3();
			m.multiplyMatrices(inverse, o.parent!.matrixWorld).decompose(new THREE.Vector3(), pq, ps);
			this.joints.set(o.name, {
				bone: o as THREE.Bone,
				rest: o.quaternion.clone(),
				restPosition: o.position.clone(),
				axes: {
					x: AXES.x.clone().applyQuaternion(toBone),
					y: AXES.y.clone().applyQuaternion(toBone),
					z: AXES.z.clone().applyQuaternion(toBone),
				},
				toParent: pq.invert(),
				parentScale: ps.x,
			});
		});
	}

	has(name: string) {
		return this.joints.has(name);
	}

	/** Back to the rest pose. */
	reset() {
		for (const j of this.joints.values()) {
			j.bone.quaternion.copy(j.rest);
			j.bone.position.copy(j.restPosition);
		}
	}

	/** Turn bone `name` by `angle` radians about the creature's `axis`. */
	turn(name: string, axis: Axis, angle: number) {
		if (!angle) return;
		const j = this.joints.get(name);
		if (!j) return;
		j.bone.quaternion.multiply(this.q.setFromAxisAngle(j.axes[axis], angle));
	}

	/** Move bone `name` by (x, y, z) along the creature's axes, in rig units. */
	shift(name: string, x: number, y: number, z: number) {
		const j = this.joints.get(name);
		if (!j) return;
		j.bone.position.add(this.v.set(x, y, z).applyQuaternion(j.toParent).divideScalar(j.parentScale));
	}
}

/** Linear blend. */
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
