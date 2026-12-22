// The automatic pipe handler in 3D (the pipeHandler upgrade, src/sim/kit.ts),
// shown on rig v2 when the rig has one:
//
//   - the racker: a column beside the V-door with two carriages riding it,
//     each with a scissor arm and a gripper head, that carries stands
//     between the well and its own row of fingers;
//   - the catwalk machine: a trough that runs up the V-door ramp on rails,
//     with a skate that pushes the joint out and arms that roll it in;
//   - all the pipe they handle, and the string in the well (../pipe.ts).
//
// Where everything is comes from pipework.ts, which has the order of work and
// no drawing in it; this file has no timing in it. The machines are one
// skinned mesh of the shared worn-paint material (../machine.ts): every rigid
// part follows one bone, and the hoses are shared between two, so they flex.
// One draw call for the machines and one for the pipe.
//
// With the handler fitted nobody handles pipe on the floor, which is why the
// upgrade cuts incidents (Kelbo, 19 Dec 2026).

import * as THREE from 'three';
import tuning from '../../data/tuning/handler.json';
import type { LeaveOut } from '../bakedRig';
import { box, merge, place, rod, tube, type MachineKit, type Placing, type Surface } from '../machine';
import { createPipes, JOINT_M } from '../pipe';
import { layoutOf, onRails, troughAt, type Grip, type Layout, type PipeScene, type V3 } from './pipework';
import { kitSizes, mastHalfAt, type KitStyle } from './style';

const K = tuning.racker;
const C = tuning.catwalk;

export interface Handler {
  group: THREE.Group;
  /** Draws the machines and the pipe. */
  update(scene: PipeScene): void;
  dispose(): void;
}

// --- A machine of many moving parts in one mesh ----------------------------------

interface Rigged {
  mesh: THREE.SkinnedMesh;
  /** Where each bone is, in the rig's frame: write these each frame. */
  bones: THREE.Matrix4[];
}

/** Collects parts by the bone they follow, then makes one skinned mesh of them. */
function createParts() {
  const made: THREE.BufferGeometry[] = [];
  const rest: THREE.Matrix4[] = [];
  const skin = (g: THREE.BufferGeometry, a: number, b: number, share: (i: number) => number): void => {
    const n = g.getAttribute('position').count;
    const index = new Uint16Array(n * 4);
    const weight = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      const w = a === b ? 0 : share(i);
      index.set([a, b], i * 4);
      weight.set([1 - w, w], i * 4);
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(index, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weight, 4));
    made.push(g);
  };
  return {
    /** A new bone. `at`: where it is while its hoses are laid out. */
    bone(at = new THREE.Matrix4()): number {
      return rest.push(at) - 1;
    },
    /** A rigid part, placed in its bone's own frame. */
    add(bone: number, shape: THREE.BufferGeometry, surface: Surface, how?: Placing): void {
      skin(place(shape, surface, how).applyMatrix4(rest[bone]!), bone, bone, () => 0);
    },
    /** A hose from one bone to another through points in the rig's frame, with both at rest. */
    hose(from: number, to: number, points: V3[], r: number, steps = 10): void {
      const g = tube(points, r, steps, 5);
      const at = g.getAttribute('position');
      const a = new THREE.Vector3(...points[0]!);
      const along = new THREE.Vector3(...points[points.length - 1]!).sub(a);
      const p = new THREE.Vector3();
      const shares = Float32Array.from({ length: at.count }, (_, i) => THREE.MathUtils.smoothstep(p.fromBufferAttribute(at, i).sub(a).dot(along) / along.lengthSq(), 0, 1));
      skin(place(g, 'rubber'), from, to, (i) => shares[i]!);
    },
    build(kit: MachineKit): Rigged {
      const bones = rest.map(() => {
        const b = new THREE.Bone();
        b.matrixAutoUpdate = b.matrixWorldAutoUpdate = false;
        return b;
      });
      const mesh = new THREE.SkinnedMesh(merge(made), kit.material);
      mesh.bindMode = THREE.DetachedBindMode;
      mesh.bind(new THREE.Skeleton(bones, rest.map((m) => m.clone().invert())), new THREE.Matrix4());
      mesh.frustumCulled = false;
      return { mesh, bones: bones.map((b) => b.matrixWorld) };
    },
  };
}
type Parts = ReturnType<typeof createParts>;

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
const P = new THREE.Vector3();
const Q = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);
const spun = new THREE.Matrix4();
const lean = new THREE.Quaternion();

// --- The racker --------------------------------------------------------------------

/** Half the width of the column, and how far the arm's bars sit to either side. */
const COL = 0.13;
const BAR_OUT = 0.125;
const BAR_IN = 0.078;

interface Arm {
  carriage: number;
  bars: number[];
  ramBody: number;
  ramRod: number;
  head: number;
  jaws: [number, number];
}

/** One arm: its carriage on the column, crossed bars, the ram that folds them, and the head. `restY`: the carriage's height at rest. */
function buildArm(p: Parts, restY: number, small: boolean): Arm {
  const cut = small ? 0 : 0.012;
  const [cx, cz] = [K.column[0]!, K.column[1]!];
  // Laid out facing the well, reached out a metre, so its hoses hang true.
  const carriageRest = new THREE.Matrix4().makeTranslation(cx, restY, cz);
  // The head's own frame faces back to the column.
  const headRest = new THREE.Matrix4().makeRotationY(Math.PI).setPosition(cx, restY, cz + K.pivotM + 1 + K.headM);
  const carriage = p.bone(carriageRest);
  const half = K.barM / 2;
  // The carriage: a sleeve round the column, the slewing ring under it, and the guide the bars' ends slide in.
  p.add(carriage, rod(0.225, 0.5, small ? 8 : 14), 'orange', { worn: 0.1 });
  p.add(carriage, rod(0.25, 0.07, small ? 8 : 16), 'steelDark', { at: [0, -0.27, 0], worn: 0.3 });
  p.add(carriage, rod(0.25, 0.05, small ? 8 : 16), 'steelDark', { at: [0, 0.27, 0] });
  for (const x of [-1, 1]) {
    p.add(carriage, box(0.035, half * 2 + 0.12, 0.09, cut), 'orange', { at: [x * 0.175, 0, K.pivotM] });
    p.add(carriage, box(0.02, half * 2, 0.03, 0), 'bright', { at: [x * 0.152, 0, K.pivotM], worn: 0.6 });
    p.add(carriage, box(0.05, 0.12, 0.2, 0), 'orange', { at: [x * 0.18, 0.2, 0.16] });
    p.add(carriage, box(0.05, 0.12, 0.2, 0), 'orange', { at: [x * 0.18, -0.2, 0.16] });
  }
  // The slewing motor and its valve block, on the back.
  p.add(carriage, box(0.24, 0.26, 0.16, cut), 'blue', { at: [0, 0.02, -0.28] });
  p.add(carriage, rod(0.06, 0.24, 8), 'steelDark', { at: [0.05, -0.2, -0.29] });
  // The bars: every other one lies outside, so they pass each other.
  const bars = Array.from({ length: K.cells * 2 }, (_, i) => {
    const bone = p.bone();
    const out = i % 2 ? BAR_OUT : BAR_IN;
    for (const x of [-1, 1]) p.add(bone, box(0.026, K.barM + 0.07, 0.085, cut), 'orange', { at: [x * out, 0, 0], worn: 0.12 });
    // A pin through each end, and one through the crossing.
    for (const y of [-half, half]) p.add(bone, rod(0.024, out * 2 + 0.06, 6), 'bright', { at: [0, y, 0], turn: [0, 0, Math.PI / 2], worn: 0.5 });
    if (i % 2) p.add(bone, rod(0.032, 0.32, 8), 'grease', { turn: [0, 0, Math.PI / 2] });
    if (i % 2) p.add(bone, box(0.05, 0.05, 0.05, 0), 'orange', { at: [0, half - 0.25, 0] });
    return bone;
  });
  // The ram stands in the guide, between the two sliding pins.
  const ramBody = p.bone();
  p.add(ramBody, rod(0.045, 0.52, 8), 'steelDark', { at: [0, 0.3, 0] });
  p.add(ramBody, rod(0.052, 0.05, 8), 'steel', { at: [0, 0.54, 0] });
  const ramRod = p.bone();
  p.add(ramRod, rod(0.026, 0.56, 8), 'bright', { at: [0, -0.3, 0], worn: 1 });
  // The head: its guide, a body over the pipe, and two jaws.
  const head = p.bone(headRest);
  const back = K.headM;
  for (const x of [-1, 1]) {
    p.add(head, box(0.03, half * 2 + 0.1, 0.07, cut), 'orange', { at: [x * 0.17, 0, back] });
    p.add(head, box(0.07, 0.3, 0.16, cut), 'orange', { at: [x * 0.15, 0, back - 0.07] });
    for (const y of [-0.12, 0.12]) p.add(head, rod(0.024, 0.16, 6), 'bright', { at: [x * 0.145, y, 0.085], worn: 0.6 });
  }
  p.add(head, box(0.3, 0.3, 0.05, cut), 'steelDark', { at: [0, 0, back - 0.05], shade: 0.2 });
  // The roller pads the pipe beds against.
  p.add(head, rod(0.03, 0.24, 6), 'bright', { at: [-0.045, 0, 0.088], worn: 0.8 });
  p.add(head, rod(0.03, 0.24, 6), 'bright', { at: [0.045, 0, 0.088], worn: 0.8 });
  const jaw = (x: 1 | -1): number => {
    const bone = p.bone();
    for (const y of [-0.075, 0.075]) {
      p.add(bone, box(0.04, 0.075, 0.2, cut), 'orange', { at: [-x * 0.03, y, -0.1], turn: [0, x * 0.18, 0], worn: 0.3 });
      p.add(bone, box(0.1, 0.075, 0.035, cut), 'orange', { at: [-x * 0.075, y, -0.185], worn: 0.4 });
    }
    // The die that bites the pipe, polished by it.
    p.add(bone, box(0.022, 0.21, 0.06, 0), 'bright', { at: [-x * 0.072, 0, -0.1], worn: 1 });
    return bone;
  };
  const jaws: [number, number] = [jaw(-1), jaw(1)];
  // Hoses: from the valve block along the arm to the head, sagging as it folds.
  if (!small) {
    for (const x of [0.2, 0.225]) {
      p.hose(carriage, head, [[cx + x, restY + 0.18, cz + 0.05], [cx + x + 0.02, restY - 0.05, cz + 0.35], [cx + x + 0.02, restY - 0.22, cz + 0.75], [cx + x, restY - 0.1, cz + 1.05], [cx + x - 0.03, restY + 0.06, cz + K.pivotM + 1.08]], 0.013, 14);
    }
  }
  // And the loop that feeds the carriage from the column, long enough for its travel.
  p.hose(0, carriage, [[cx - 0.02, restY + 1.5, cz - COL - 0.05], [cx - 0.02, restY + 0.8, cz - 0.42], [cx, restY + 0.2, cz - 0.52], [cx, restY + 0.06, cz - 0.36]], 0.03, small ? 6 : 12);
  return { carriage, bars, ramBody, ramRod, head, jaws };
}

/** Reaches an arm out to its grip. */
function poseArm(arm: Arm, bones: THREE.Matrix4[], g: Grip): void {
  const [cx, cz] = [K.column[0]!, K.column[1]!];
  // The way out from the column to the pipe, on the level.
  Z.set(g.at[0] - cx, 0, g.at[2] - cz);
  const d = Z.length();
  Z.divideScalar(d);
  X.crossVectors(UP, Z);
  // Folded right up beside the column there is no room left to stand off.
  const reach = Math.max(0.05, d - K.pivotM - K.headM - g.off);
  const y = g.at[1];
  const put = (bone: number, out: number, up: number): THREE.Matrix4 => bones[bone]!.makeBasis(X, UP, Z).setPosition(cx + Z.x * out, y + up, cz + Z.z * out);
  put(arm.carriage, 0, 0);
  // Each pair of bars crosses one cell: the wider the cell, the flatter they lie.
  const cell = reach / K.cells;
  const lean = Math.asin(Math.min(1, cell / K.barM));
  arm.bars.forEach((bone, i) => {
    put(bone, K.pivotM + cell * (Math.floor(i / 2) + 0.5), 0).multiply(spun.makeRotationX(i % 2 ? lean : -lean));
  });
  const end = (K.barM / 2) * Math.cos(lean);
  put(arm.ramBody, K.pivotM - 0.09, -end);
  put(arm.ramRod, K.pivotM - 0.09, end);
  // The head stays square to the pipe, so it leans with a stand in the fingers.
  Y.fromArray(g.up);
  const head = bones[arm.head]!;
  P.copy(Z).negate();
  Q.crossVectors(Y, P).normalize(); // its x
  P.crossVectors(Q, Y); // its z, back to the column
  const out = K.pivotM + reach + K.headM;
  head.makeBasis(Q, Y, P).setPosition(cx + Z.x * out, y, cz + Z.z * out);
  // Open, the jaws swing right back; casing holds them a little wider.
  const open = 1.25 * (1 - g.jaw) + (g.casing ? 0.28 * g.jaw : 0);
  arm.jaws.forEach((bone, i) => {
    const x = i ? 1 : -1;
    bones[bone]!.copy(head).multiply(spun.makeRotationY(-x * open).setPosition(x * 0.145, 0, 0.085));
  });
}

/** The column from the deck to over the upper arm, tied to the top drive's rail, and the fingers with their latches. */
function buildColumn(p: Parts, l: Layout, style: KitStyle, small: boolean): { bone: number; hinge: V3 }[] {
  const cut = small ? 0 : 0.015;
  const [cx, cz] = [K.column[0]!, K.column[1]!];
  const top = l.standM - 0.25;
  p.add(0, box(COL * 2, top, COL * 2, cut), 'blue', { at: [cx, top / 2, cz] });
  // The tracks the carriages ride, and a toothed rack up the back.
  for (const x of [-1, 1]) for (const z of [-1, 1]) p.add(0, box(0.03, top - 0.4, 0.03, 0), 'bright', { at: [cx + x * COL, top / 2 + 0.1, cz + z * COL], worn: 0.7 });
  p.add(0, box(0.06, top - 0.3, 0.03, 0), 'steelDark', { at: [cx - 0.06, top / 2, cz - COL - 0.02] });
  // The foot: a base plate, its gussets and bolts, and the power unit.
  p.add(0, box(0.72, 0.05, 0.72, cut), 'steelDark', { at: [cx, 0.03, cz], worn: 0.3 });
  for (const t of [0, 1, 2, 3]) {
    const a = (t * Math.PI) / 2;
    p.add(0, box(0.03, 0.34, 0.2, 0), 'blue', { at: [cx + Math.sin(a) * 0.22, 0.2, cz + Math.cos(a) * 0.22], turn: [0, a, 0] });
    if (!small) p.add(0, rod(0.028, 0.05, 6), 'steel', { at: [cx + Math.sin(a + 0.785) * 0.42, 0.07, cz + Math.cos(a + 0.785) * 0.42] });
  }
  p.add(0, box(0.4, 0.5, 0.3, cut), 'orange', { at: [cx, 0.32, cz - 0.52] });
  p.add(0, rod(0.09, 0.3, 8), 'steelDark', { at: [cx, 0.68, cz - 0.52] });
  p.add(0, rod(0.02, 1.4, 5), 'rubber', { at: [cx - 0.1, 1.1, cz - 0.24] });
  p.add(0, box(COL * 2 + 0.16, 0.1, COL * 2 + 0.16, cut), 'blue', { at: [cx, top, cz] });
  // Ties to the rail, clear of where either arm works.
  const rail = kitSizes(style).guideRailZ - 0.09;
  const free = l.standM - 3.6;
  const ties: number[] = [top - 0.1];
  for (let y = 4.4; y <= free; y += Math.max(1.4, (free - 4.4) / Math.max(1, Math.round((free - 4.4) / 5)))) ties.push(y);
  for (const y of ties) {
    const long = Math.hypot(-0.42 - cx, rail - cz);
    p.add(0, box(0.09, 0.09, long, 0), 'blue', { at: [(cx - 0.42) / 2, y, (cz + rail) / 2], turn: [0, Math.atan2(-0.42 - cx, rail - cz), 0] });
    p.add(0, box(0.2, 0.16, 0.2, 0), 'steelDark', { at: [-0.42, y, rail + 0.09] });
  }

  // A latch across the front of every slot, hinged on the bar beside it.
  const { spots, gap, y } = buildFingers(p, l, style, cut);
  return spots.map((s) => {
    const bone = p.bone();
    p.add(bone, box(gap - 0.05, 0.03, 0.045, 0), 'red', { at: [gap / 2 - 0.02, 0, 0], worn: 0.5 });
    p.add(bone, box(0.07, 0.07, 0.07, 0), 'steelDark');
    return { bone, hinge: [s[0] - gap / 2, y + 0.075, s[2] + 0.12] };
  });
}

/** The fingers the stands lean in, and where each stand crosses them. */
function buildFingers(p: Parts, l: Layout, style: KitStyle, cut: number): { spots: V3[]; gap: number; y: number } {
  // Bars either side of each row of stands, on a beam behind them, hung from the racking board.
  const at = (i: number): V3 => {
    const s = l.slots[i]!;
    const m = (l.fingerY - s.foot[1]) / s.up[1];
    return [s.foot[0] + s.up[0] * m, l.fingerY, s.foot[2] + s.up[2] * m];
  };
  const spots = l.slots.map((_, i) => at(i));
  const xs = [...new Set(spots.map((s) => s[0].toFixed(3)))].map(Number).sort((a, b) => a - b);
  const zFront = Math.max(...spots.map((s) => s[2])) + 0.22;
  const zBack = Math.min(...spots.map((s) => s[2])) - 0.95;
  const gap = xs[1]! - xs[0]!;
  const y = l.fingerY;
  for (let k = 0; k <= xs.length; k++) {
    const x = xs[0]! + (k - 0.5) * gap;
    p.add(0, box(0.07, 0.1, zFront - zBack, cut), 'yellow', { at: [x, y, (zFront + zBack) / 2], worn: 0.25 });
  }
  p.add(0, box(gap * xs.length + 0.3, 0.16, 0.12, cut), 'yellow', { at: [xs[0]! + (gap * (xs.length - 1)) / 2, y + 0.12, zBack + 0.1] });
  const board = kitSizes(style).rackingBoardY;
  for (const k of [0, xs.length]) {
    p.add(0, box(0.06, board - y, 0.06, 0), 'yellow', { at: [xs[0]! + (k - 0.5) * gap, (board + y) / 2, zBack + 0.1] });
  }
  return { spots, gap, y };
}

// --- The catwalk machine ----------------------------------------------------------------

interface Catwalk {
  trough: number;
  skate: number;
  kicker: number;
  kickerAt: V3;
}

function buildCatwalk(p: Parts, l: Layout, small: boolean): Catwalk {
  const cut = small ? 0 : 0.015;
  const L = C.troughM;
  // The rails it runs on: along the catwalk, then up the ramp.
  const under = -0.22;
  const stretch = (from: number, to: number): void => {
    const a = onRails(l, from);
    const b = onRails(l, to);
    const long = Math.hypot(b[0] - a[0], b[1] - a[1]);
    for (const x of [-0.36, 0.36]) {
      p.add(0, box(0.09, 0.12, long, cut), 'steel', { at: [x, (a[0] + b[0]) / 2 + under, (a[1] + b[1]) / 2], turn: [-Math.atan2(b[0] - a[0], b[1] - a[1]), 0, 0], worn: 0.2 });
    }
  };
  stretch(-L - 0.3, C.restM);
  stretch(C.restM, C.restM + (l.edgeZ - l.rampZ) / Math.cos(l.slope) + 0.1);

  // The trough: a vee of plate between two deep sides, its front end at the origin and its length back along -z.
  const trough = p.bone();
  const paint: Surface = 'orange';
  for (const x of [-1, 1]) {
    p.add(trough, box(0.06, 0.26, L, cut), paint, { at: [x * 0.4, 0.05, -L / 2] });
    p.add(trough, box(0.1, 0.035, L, 0), paint, { at: [x * 0.4, 0.19, -L / 2], worn: 0.5 });
    // The vee's plates, worn bright down the middle where pipe slides.
    p.add(trough, box(0.38, 0.02, L - 0.1, 0), 'steel', { at: [x * 0.2, 0.06, -L / 2], turn: [0, 0, x * 0.32] });
    p.add(trough, box(0.075, 0.022, L - 0.1, 0), 'bright', { at: [x * 0.04, 0.008, -L / 2], turn: [0, 0, x * 0.32], worn: 1 });
    // Wheels on the rails, front and back.
    for (const z of [-0.6, -L + 0.4]) p.add(trough, rod(0.1, 0.07, small ? 8 : 12), 'steelDark', { at: [x * 0.36, -0.07, z], turn: [0, 0, Math.PI / 2], worn: 0.5 });
  }
  const ribs = small ? 4 : 8;
  for (let k = 0; k < ribs; k++) p.add(trough, box(0.76, 0.07, 0.08, 0), paint, { at: [0, -0.04, -0.25 - (k * (L - 0.5)) / (ribs - 1)] });
  // The roller at its lip, and a plate under it that meets the floor's edge.
  p.add(trough, rod(0.06, 0.5, 8), 'bright', { at: [0, 0.0, -0.02], turn: [0, 0, Math.PI / 2], worn: 0.8 });
  p.add(trough, box(0.84, 0.05, 0.3, cut), 'steelDark', { at: [0, -0.09, -0.16], worn: 0.6 });
  for (const x of [-1, 1]) p.add(trough, box(0.065, 0.12, 0.34, 0), 'yellow', { at: [x * 0.403, 0.05, -0.2], worn: 0.4 });

  const skate = p.bone();
  p.add(skate, box(0.34, 0.2, 0.42, cut), 'blue', { at: [0, 0.23, -0.24], worn: 0.2 });
  p.add(skate, box(0.2, 0.2, 0.04, 0), 'bright', { at: [0, 0.2, -0.02], worn: 1 });
  p.add(skate, rod(0.035, 0.5, 6), 'grease', { at: [0, 0.13, -0.3], turn: [0, 0, Math.PI / 2] });

  // The arms that lift a joint off the rack and roll it in.
  const kicker = p.bone();
  for (const z of [-0.8, 0, 0.8]) {
    p.add(kicker, box(0.85, 0.09, 0.09, cut), paint, { at: [-0.42, 0, z * 4], worn: 0.3 });
    p.add(kicker, box(0.08, 0.16, 0.1, 0), 'steelDark', { at: [-0.84, 0.06, z * 4], worn: 0.6 });
  }
  p.add(kicker, rod(0.05, 7.4, 6), 'steelDark', { turn: [Math.PI / 2, 0, 0] });
  const [y, z] = onRails(l, C.waitOutM - JOINT_M / 2);
  return { trough, skate, kicker, kickerAt: [-0.52, y - 0.14, z] };
}

// --- The braces the rails need ---------------------------------------------------------------

/**
 * The baked mast ties the top drive's rails together across the front, right
 * where a stand comes through. Those ties are left out while the handler works
 * (inTheWay, below), and these hold each rail to its own side instead.
 */
function buildBraces(p: Parts, style: KitStyle): void {
  const k = kitSizes(style);
  const z = k.guideRailZ - 0.09;
  for (let y = k.mastPanel; y < k.rackingBoardY; y += k.mastPanel) {
    const half = mastHalfAt(style, y);
    for (const x of [-1, 1]) p.add(0, rod(0.05, half - 0.42, 5), 'yellow', { at: [x * (0.42 + (half - 0.42) / 2), y, z], turn: [0, 0, Math.PI / 2] });
  }
}

/**
 * The baked steel in the way of a stand between the well and the fingers: the
 * ties and girts across the front of the mast below the racking board, and one
 * winch line that crosses the catwalk's way in.
 */
export function inTheWay(style: KitStyle): LeaveOut {
  const k = kitSizes(style);
  const from = new THREE.Vector3(3.4, 0.58, -3.6);
  const line = new THREE.Line3(from, new THREE.Vector3(3.4 * 0.15, k.rackingBoardY + 1, -mastHalfAt(style, k.rackingBoardY)));
  const at = new THREE.Vector3();
  return (name, x, y, z) => {
    if (name === 'dark') return line.closestPointToPoint(at.set(x, y, z), true, P).distanceTo(at) < 0.05;
    if (name !== 'derrick' && name !== 'steel') return false;
    const half = mastHalfAt(style, y);
    if (y < 2.3 || y > k.rackingBoardY + 0.3 || Math.abs(x) > half - 0.12 || z < -half - 0.15) return false;
    // The rails themselves stay: they are the only steel here beside the well.
    return z < (Math.abs(x) < 0.34 ? k.guideRailZ + 0.06 : k.guideRailZ - 0.095);
  };
}

/** Makes one mesh of the machine's parts, and another of all the pipe on the rig; `pose` places the parts each frame. */
function finish(name: string, p: Parts, l: Layout, kit: MachineKit, small: boolean, pose: (bones: THREE.Matrix4[], scene: PipeScene) => void): Handler {
  const group = new THREE.Group();
  group.name = name;
  const machine = p.build(kit);
  const pipes = createPipes(kit, (l.slots.length + 4) * l.joints + 6, small ? 6 : 10);
  group.add(machine.mesh, pipes.mesh);
  return {
    group,
    update(scene) {
      pose(machine.bones, scene);
      pipes.draw(scene.pipe);
    },
    dispose() {
      machine.mesh.geometry.dispose();
      machine.mesh.skeleton.dispose();
      pipes.dispose();
    },
  };
}

export function createHandler(style: KitStyle, kit: MachineKit, small = false): Handler {
  const l = layoutOf(style);
  const p = createParts();
  p.bone(); // 0: whatever never moves
  const upper = buildArm(p, l.standM - K.topGripM + 1.1, small);
  const lower = buildArm(p, K.parkFootM + K.lowGripM, small);
  const latches = buildColumn(p, l, style, small);
  const catwalk = buildCatwalk(p, l, small);
  buildBraces(p, style);
  return finish('pipe-handler', p, l, kit, small, (bones, scene) => {
    poseArm(upper, bones, scene.upper);
    poseArm(lower, bones, scene.lower);
    latches.forEach(({ bone, hinge }, i) => {
      // Open, a latch stands up out of the way.
      bones[bone]!.makeRotationZ((1 - scene.latches[i]!) * 1.5).setPosition(...hinge);
    });
    const t = troughAt(l, scene.trough);
    Z.fromArray(t.dir);
    X.set(1, 0, 0);
    Y.crossVectors(Z, X);
    const trough = bones[catwalk.trough]!.makeBasis(X, Y, Z).setPosition(...t.front);
    bones[catwalk.skate]!.copy(trough).multiply(spun.makeTranslation(0, 0, scene.skate));
    bones[catwalk.kicker]!.makeRotationZ(-0.55 * scene.kicker).setPosition(...catwalk.kickerAt);
  });
}

/** The same without the upgrade: the pipe, the fingers it stands in, and the winch line that pulls joints up the V-door. */
export function createHandPipe(style: KitStyle, kit: MachineKit, small = false): Handler {
  const l = layoutOf(style);
  const p = createParts();
  p.bone(); // 0: whatever never moves
  buildFingers(p, l, style, small ? 0 : 0.012);
  buildBraces(p, style);
  // The line is a metre long at rest, hanging from its bone, which stretches it.
  const line = p.bone();
  p.add(line, rod(0.011, 1, 4), 'steelDark', { at: [0, -0.5, 0] });
  const hook = p.bone();
  p.add(hook, rod(0.05, 0.14, 6), 'yellow');
  const [topX, topShare, topZ] = tuning.byHand.winchTop as V3;
  const top = new THREE.Vector3(topX, topShare * kitSizes(style).rackingBoardY, topZ);
  return finish('hand-pipe', p, l, kit, small, (bones, scene) => {
    if (!scene.winch) return;
    P.fromArray(scene.winch);
    lean.setFromUnitVectors(UP, Q.copy(top).sub(P).normalize());
    bones[line]!.compose(top, lean, X.set(1, top.distanceTo(P), 1));
    bones[hook]!.compose(P, lean, X.set(1, 1, 1));
  });
}
