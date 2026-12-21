// Machines with moving parts, drawn in one go. A rig-floor machine is dozens
// of plates, pins, rods and hoses on ten or twenty parts that move against
// each other; as separate meshes that would be dozens of draw calls. Here
// every piece says which part it rides on and they are all merged into one
// skinned mesh (three's own SkinnedMesh, one bone a part), so a whole machine
// is one draw call and moving it is setting a few matrices.
//
// Pieces are drawn in their part's own coordinates. A hose or a hydraulic line
// runs between parts: flex() blends it from one to the next along its length.

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/** Which parts a point moves with: [part, share] pairs, the shares adding up to 1. */
export type Weights = [part: number, share: number][];

export class Steelwork {
  private readonly pieces: THREE.BufferGeometry[] = [];

  /** @param parts how many parts move. */
  constructor(readonly parts: number) {}

  /** Adds a piece that rides on one part. */
  add(part: number, ...geometries: THREE.BufferGeometry[]): void {
    for (const g of geometries) this.flex(g, () => [[part, 1]]);
  }

  /** Adds a piece whose points move with a mix of up to four parts (a hose): `mix` says which, from the point's place. */
  flex(geometry: THREE.BufferGeometry, mix: (at: THREE.Vector3, index: number) => Weights): void {
    const g = geometry.index ? geometry.toNonIndexed() : geometry;
    if (g !== geometry) geometry.dispose();
    const at = g.getAttribute('position');
    const index = new Uint8Array(at.count * 4);
    const weight = new Float32Array(at.count * 4);
    const p = new THREE.Vector3();
    for (let i = 0; i < at.count; i++) {
      mix(p.fromBufferAttribute(at, i), i).forEach(([part, share], k) => {
        index[i * 4 + k] = part;
        weight[i * 4 + k] = share;
      });
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    this.pieces.push(g);
  }

  /** Merges the pieces into one mesh. Its `parts` are matrices in the mesh's own space: set them, then call moved(). */
  build(material: THREE.Material): Machine {
    const geometry = mergeGeometries(this.pieces);
    for (const p of this.pieces) p.dispose();
    this.pieces.length = 0;
    const mesh = new THREE.SkinnedMesh(geometry, material);
    const bones = Array.from({ length: this.parts }, () => {
      const b = new THREE.Bone();
      b.matrixAutoUpdate = false;
      mesh.add(b);
      return b;
    });
    mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    // Its box would be the parts' own, all at the origin; the machine is always near the table anyway.
    mesh.frustumCulled = false;
    return {
      mesh,
      parts: bones.map((b) => b.matrix),
      moved() {
        for (const b of bones) b.matrixWorldNeedsUpdate = true;
      },
      dispose() {
        geometry.dispose();
        mesh.skeleton.dispose();
      },
    };
  }
}

export interface Machine {
  readonly mesh: THREE.SkinnedMesh;
  /** Where each part is, in the mesh's space. */
  readonly parts: THREE.Matrix4[];
  /** Call once the matrices are set for the frame. */
  moved(): void;
  dispose(): void;
}

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);
const ONE = new THREE.Vector3(1, 1, 1);
const q = new THREE.Quaternion();
const d = new THREE.Vector3();

/** A part at `at`, turned so its own +x points along (x, y) in the machine's side view: a link between two pins. */
export function linkAt(out: THREE.Matrix4, from: THREE.Vector3, to: THREE.Vector3): THREE.Matrix4 {
  d.subVectors(to, from).normalize();
  return out.compose(from, q.setFromUnitVectors(X, d), ONE);
}

/** A part turned by `angle` about an upright or level axis through `pivot`. */
export function turnAbout(out: THREE.Matrix4, pivot: THREE.Vector3, axis: 'y' | 'z', angle: number): THREE.Matrix4 {
  q.setFromAxisAngle(axis === 'y' ? Y : Z, angle);
  d.copy(pivot).applyQuaternion(q);
  return out.compose(d.subVectors(pivot, d), q, ONE);
}

/**
 * Where the elbow of a two-link arm goes: the links are `l1` from the
 * shoulder and `l2` to the hand, both in the machine's side view (z is the
 * shoulder's), with the elbow on the upper side.
 */
export function elbowAt(shoulder: THREE.Vector3, hand: THREE.Vector3, l1: number, l2: number, out: THREE.Vector3): THREE.Vector3 {
  const dx = hand.x - shoulder.x;
  const dy = hand.y - shoulder.y;
  const reach = Math.min(Math.hypot(dx, dy), l1 + l2 - 1e-6);
  const along = (reach * reach + l1 * l1 - l2 * l2) / (2 * reach);
  const off = Math.sqrt(Math.max(0, l1 * l1 - along * along));
  const ux = dx / Math.hypot(dx, dy);
  const uy = dy / Math.hypot(dx, dy);
  // Square to the line between them, whichever way is up.
  const side = ux < 0 ? -1 : 1;
  return out.set(shoulder.x + ux * along - uy * off * side, shoulder.y + uy * along + ux * off * side, shoulder.z);
}
