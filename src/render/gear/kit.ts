// The moving mud and well control gear (Kelbo, 21 Dec 2026: "a major pass of
// the automating and mechanical aspects"), on top of the shared machine
// material (src/render/machine.ts).
//
// A machine is many small pieces merged into ONE mesh, so it costs one draw
// call and drops out of the frame whole when the camera can't see it. What
// moves is split into numbered parts, and each part is a bone of three's own
// skinned mesh. A piece can also hang between the still frame and its part
// (`hang`), which is how a coil spring squeezes or a hose gives.

import * as THREE from 'three';
import { place, plate, rod, type MachineKit, type Placing, type Surface } from '../machine';

export interface Look extends Pick<Placing, 'worn' | 'shade' | 'mud'> {
  surface: Surface;
  /** The moving part it belongs to (0, the default, never moves). */
  part?: number;
  /** How far a point goes with its part, 0 (stays) to 1 (goes with it), by its place before the part moves. */
  hang?: (x: number, y: number, z: number) => number;
  /** For a hose: how many parts along it a point is, by its place before the parts move. It bends between the two nearest. */
  along?: (x: number, y: number, z: number) => number;
}

type V3 = readonly [number, number, number];

/** A round bar `long` metres up the y axis from 0. */
export function bar(radius: number, long: number, sides = 10): THREE.BufferGeometry {
  return rod(radius, long, sides).translate(0, long / 2, 0);
}

/** A flat plate cut to an outline in (z, y) and `thick` across x: a machine's side. */
export function sidePlate(outline: readonly (readonly [number, number])[], thick: number, holes: readonly { x: number; y: number; r: number }[] = []): THREE.BufferGeometry {
  return plate(outline, thick, holes).rotateY(-Math.PI / 2);
}

/** Pipe through the given corners, its bends rounded off `bend` metres either side. */
export function pipeRun(points: readonly V3[], radius: number, bend = radius * 3, n = 10): THREE.BufferGeometry {
  const path = new THREE.CurvePath<THREE.Vector3>();
  const p = points.map((q) => new THREE.Vector3(...q));
  let from = p[0]!;
  let steps = 1;
  for (let i = 1; i < p.length; i++) {
    const here = p[i]!;
    const next = p[i + 1];
    if (!next) {
      path.add(new THREE.LineCurve3(from, here));
      break;
    }
    const cut = Math.min(bend, here.distanceTo(from) * 0.45, here.distanceTo(next) * 0.45);
    const into = here.clone().lerp(from, cut / here.distanceTo(from));
    const out = here.clone().lerp(next, cut / here.distanceTo(next));
    path.add(new THREE.LineCurve3(from, into));
    path.add(new THREE.QuadraticBezierCurve3(into, here, out));
    from = out;
    steps += 5;
  }
  // Rings only where the pipe bends: a straight run needs just its two ends.
  const at: number[] = [];
  const normals: number[] = [];
  const index: number[] = [];
  const rings: { p: THREE.Vector3; t: THREE.Vector3 }[] = [];
  for (const c of path.curves) {
    const k = c instanceof THREE.LineCurve3 ? 1 : 4;
    for (let i = rings.length ? 1 : 0; i <= k; i++) rings.push({ p: c.getPoint(i / k), t: c.getTangent(i / k) });
  }
  const side = new THREE.Vector3();
  const up = Math.abs(rings[0]!.t.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
  let across = side.crossVectors(rings[0]!.t, up).normalize().clone();
  for (const r of rings) {
    // Carry the cross-section along without twisting it.
    across = across.addScaledVector(r.t, -across.dot(r.t)).normalize();
    const other = new THREE.Vector3().crossVectors(r.t, across);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      const v = across.clone().multiplyScalar(Math.cos(a)).addScaledVector(other, Math.sin(a));
      normals.push(v.x, v.y, v.z);
      at.push(r.p.x + v.x * radius, r.p.y + v.y * radius, r.p.z + v.z * radius);
    }
  }
  for (let k = 1; k < rings.length; k++) {
    for (let i = 0; i < n; i++) {
      const a = (k - 1) * n + i;
      const b = (k - 1) * n + ((i + 1) % n);
      index.push(a, b, b + n, a, b + n, a + n);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  g.setIndex(index);
  return g.toNonIndexed();
}

/** A coil spring standing on y 0, `high` metres tall. */
export function spring(radius: number, wire: number, high: number, turns: number): THREE.BufferGeometry {
  class Coil extends THREE.Curve<THREE.Vector3> {
    constructor() {
      super();
    }
    override getPoint(t: number): THREE.Vector3 {
      const a = t * turns * Math.PI * 2;
      return new THREE.Vector3(Math.cos(a) * radius, wire + t * (high - 2 * wire), Math.sin(a) * radius);
    }
  }
  return new THREE.TubeGeometry(new Coil(), turns * 9, wire, 5, false).toNonIndexed();
}

/** Leaves out triangles with no area (the tip of a turned part), which cost as much to draw as real ones. */
function lean(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const at = g.getAttribute('position');
  const [a, b, c] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const keep: number[] = [];
  for (let i = 0; i < at.count; i += 3) {
    a.fromBufferAttribute(at, i);
    b.fromBufferAttribute(at, i + 1).sub(a);
    c.fromBufferAttribute(at, i + 2).sub(a);
    if (b.cross(c).lengthSq() > 1e-14) keep.push(i, i + 1, i + 2);
  }
  if (keep.length === at.count) return g;
  g.setIndex(keep);
  return g.toNonIndexed();
}

/** A machine in the scene: one mesh, and the place of each of its parts this frame (part 0 stays put). */
export interface Gear {
  mesh: THREE.SkinnedMesh;
  parts: THREE.Matrix4[];
}

/** Collects a machine's pieces and merges them into one mesh. */
export class GearBuilder {
  private pieces: THREE.BufferGeometry[] = [];

  /** Adds a piece at `at`, turned by `turn` (radians, x then y then z). */
  add(shape: THREE.BufferGeometry, look: Look, at: V3 = [0, 0, 0], turn: V3 = [0, 0, 0]): this {
    const g = lean(place(shape, look.surface, { ...look, at, turn }));
    const p = g.getAttribute('position');
    const bones = new Uint8Array(p.count * 4);
    const share = new Float32Array(p.count * 4);
    for (let i = 0; i < p.count; i++) {
      if (look.along) {
        const at = Math.max(0, look.along(p.getX(i), p.getY(i), p.getZ(i)));
        const first = Math.floor(at);
        bones.set([first, first + 1], i * 4);
        share.set([1 - (at - first), at - first], i * 4);
        continue;
      }
      const goes = look.hang ? look.hang(p.getX(i), p.getY(i), p.getZ(i)) : 1;
      bones[i * 4] = look.part ?? 0;
      share.set([goes, 1 - goes], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(bones, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(share, 4));
    this.pieces.push(g);
    return this;
  }

  /** The machine, with `count` parts (the still frame included). The kit frees it. */
  build(kit: MachineKit, name: string, count: number): Gear {
    const flat = kit.mesh(this.pieces);
    this.pieces = [];
    const mesh = new THREE.SkinnedMesh(flat.geometry, flat.material);
    mesh.name = name;
    const bones = Array.from({ length: count }, () => new THREE.Bone());
    // Each part's matrix is set by hand, in the machine's own frame, where it was built.
    for (const b of bones) b.matrixAutoUpdate = false;
    mesh.add(...bones);
    mesh.bind(new THREE.Skeleton(bones, bones.map(() => new THREE.Matrix4())), new THREE.Matrix4());
    mesh.geometry.computeBoundingSphere();
    // A little room for what the moving parts reach.
    mesh.boundingSphere = mesh.geometry.boundingSphere!.clone();
    mesh.boundingSphere.radius += 0.5;
    return { mesh, parts: bones.map((b) => b.matrix) };
  }
}
