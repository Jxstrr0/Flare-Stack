// The iron roughneck as you see it: a slewing pedestal, a folding two-link
// arm with levelling rods, and a head with a lower jaw that holds the box, an
// upper wrench on two hydraulic cylinders, a spinner of four rollers under
// two tall motors, a control panel and its hoses. Modelled on the pedestal
// mounted machines land rigs use (NOV's ST-80 and ST-120), built here in code
// as one mesh with moving parts (steelwork.ts). What it does and when comes
// from roughneckwork.ts.
//
// The machine's own space: the well centre is the origin on the rig floor,
// +x runs out to its pedestal, y is up, and -z is the side the driller sees.
// The head's parts are drawn in head space: the pipe is the y axis and the
// joint is at y 0.

import * as THREE from 'three';
import tuning from '../data/tuning/render.json';
import type { AddShadow } from './shadows';
import type { RoughneckPose } from './roughneckwork';
import { Steelwork, elbowAt, linkAt, turnAbout } from './steelwork';
import * as shape from './machine';
import type { MachineKit, Surface } from './machine';

const N = tuning.roughneck;
const JOINT_Y = tuning.rig.stickUp;
const [PARK_X, PARK_Z] = tuning.floorTools.roughneckPark as [number, number];
/** From the well to the pedestal. */
const OUT = Math.hypot(PARK_X, PARK_Z);
const STROKE = (N.strokeDeg * Math.PI) / 180;

/** The moving parts. */
const enum P {
  Base,
  Lower, // the arm's lower link, from the pedestal up to the elbow
  Upper, // its upper link, from the elbow to the head
  RodLower, // the levelling rods beside them
  RodUpper,
  Elbow,
  LiftBarrel, // the cylinder that folds the arm
  LiftRod,
  Head,
  JawL,
  JawR,
  Wrench, // the upper wrench, turning about the pipe
  BiteL,
  BiteR,
  SpinL,
  SpinR,
  Roller0,
  Roller1,
  Roller2,
  Roller3,
  PullBarrelL,
  PullRodL,
  PullBarrelR,
  PullRodR,
  Hose0, // the hose bundle's chain
}
const HOSE_LINKS = 8;
const PARTS = P.Hose0 + HOSE_LINKS;

/** The arm: two links this long, from the shoulder on the pedestal to the bracket on the head. */
const LINK = 1.15;
const SHOULDER = new THREE.Vector3(OUT - 0.12, 1.16, 0);
/** The arm's bracket on the head (head space), and how far out the levelling rods run from the links' pins. */
const BRACKET = new THREE.Vector3(0.72, 0.42, 0);
const LEVEL = new THREE.Vector3(0.16, 0.05, 0);
/** The folding cylinder: its foot on the pedestal, and how far up the lower link it pushes. */
const LIFT_FOOT = new THREE.Vector3(OUT - 0.34, 0.62, 0);
const LIFT_ON = 0.5;
/** The spinner's arms hinge here (head space, the +z one), and swing out this far to open. */
const HINGE = new THREE.Vector3(0.38, 0, 0.17);
const SPIN_OPEN = 0.36;
const ROLLER_R = 0.06;
const ROLLER_AT = [0.078, 0.0885] as const;
/** The jaws stand this far off the joint when open, and their dies sit this far from the pipe's middle when shut. */
const JAW_OPEN = 0.055;
const DIE_AT = tuning.floorTools.jointRadius + 0.001;
/** The wrench's cylinders: from the frame to the lugs on the wrench. */
const PULL_FROM = new THREE.Vector3(0.56, 0.1, 0.42);
const LUG = new THREE.Vector3(0, 0.1, 0.33);

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

// --- Pieces, in the machine's paint (machine.ts) ---

/** A block, its middle at `at`. Big ones get worn, cut edges; small ones are plain, to save triangles. */
function slab(w: number, h: number, d: number, at: THREE.Vector3, surface: Surface, worn = 0): THREE.BufferGeometry {
  return shape.place(shape.box(w, h, d, Math.max(w, h, d) > 0.4 ? 0.012 : 0), surface, { at: at.toArray(), worn });
}
/** A pin, drum or bar along an axis, its middle at `at`. */
function rod(r: number, long: number, at: THREE.Vector3, axis: 'x' | 'y' | 'z', surface: Surface, sides = 7, open = false): THREE.BufferGeometry {
  const turn = axis === 'x' ? ([0, 0, -Math.PI / 2] as const) : axis === 'z' ? ([Math.PI / 2, 0, 0] as const) : undefined;
  return shape.place(shape.rod(r, long, sides, r, open), surface, { at: at.toArray(), ...(turn ? { turn } : {}) });
}
/** A rod without its two ends, for one whose ends are buried in something: half the triangles. */
const sleeve = (r: number, long: number, at: THREE.Vector3, axis: 'x' | 'y' | 'z', surface: Surface, sides: number): THREE.BufferGeometry => rod(r, long, at, axis, surface, sides, true);
/** A plate cut to an outline: upright ([x, y] points, `at` its z) or lying flat ([x, z] points, `at` its y). Its cut edges are worn. */
function plate(outline: readonly (readonly [number, number])[], thick: number, lie: 'z' | 'y', at: number, surface: Surface): THREE.BufferGeometry {
  const g = shape.plate(lie === 'z' ? outline : outline.map(([x, z]) => [x, -z] as const), thick);
  const n = g.getAttribute('normal');
  g.setAttribute('aWorn', new THREE.Float32BufferAttribute(Array.from({ length: n.count }, (_, i) => (Math.abs(n.getZ(i)) < 0.5 ? 0.3 : 0.08)), 1));
  return shape.place(g, surface, lie === 'z' ? { at: [0, 0, at] } : { at: [0, at, 0], turn: [-Math.PI / 2, 0, 0] });
}
function tube(points: THREE.Vector3[], r: number, surface: Surface, steps: number, sides: number): THREE.BufferGeometry {
  return shape.place(shape.tube(points.map((p) => p.toArray()), r, steps, sides), surface);
}
export interface Roughneck {
  readonly group: THREE.Group;
  update(pose: RoughneckPose): void;
  shadows(add: AddShadow): void;
  dispose(): void;
}

/** The pedestal: a bolted plate, the slewing ring, the column with the arm's shoulder, and its valves. */
function addBase(w: Steelwork): void {
  const x = OUT;
  w.add(P.Base, slab(0.94, 0.05, 0.94, v(x, 0.025, 0), 'dark'));
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    w.add(P.Base, rod(0.02, 0.035, v(x + Math.cos(a) * 0.38, 0.065, Math.sin(a) * 0.38), 'y', 'steel', 5));
  }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) w.add(P.Base, rod(0.03, 0.05, v(x + sx * 0.4, 0.07, sz * 0.4), 'y', 'steel', 5));
  w.add(P.Base, rod(0.33, 0.1, v(x, 0.1, 0), 'y', 'steel', 14), sleeve(0.34, 0.03, v(x, 0.165, 0), 'y', 'grease', 14), rod(0.3, 0.12, v(x, 0.24, 0), 'y', 'orange', 14));
  w.add(P.Base, slab(0.42, 0.62, 0.4, v(x, 0.6, 0), 'orange'));
  // The cheeks that carry the shoulder pin and the levelling rod's pin.
  for (const s of [-1, 1]) {
    const cheek: [number, number][] = [[x - 0.26, 0.55], [x + 0.2, 0.55], [x + 0.2, 1.1], [x + 0.12, 1.3], [x - 0.04, 1.31], [x - 0.24, 1.2]];
    w.add(P.Base, plate(cheek, 0.035, 'z', s * 0.275, 'orange'));
    w.add(P.Base, slab(0.05, 0.3, 0.03, v(x + 0.02, 0.4, s * 0.21), 'orange'));
  }
  w.add(P.Base, rod(0.05, 0.62, SHOULDER, 'z', 'bright', 10), rod(0.028, 0.62, SHOULDER.clone().add(LEVEL), 'z', 'bright', 7));
  // The folding cylinder's foot, and the valve bank and its lines on the back.
  w.add(P.Base, slab(0.14, 0.12, 0.1, LIFT_FOOT.clone().add(v(0.06, 0, 0)), 'steel'), rod(0.03, 0.2, LIFT_FOOT, 'z', 'bright', 7));
  w.add(P.Base, slab(0.14, 0.34, 0.34, v(x + 0.27, 0.72, 0), 'steel'));
  for (let i = 0; i < 4; i++) w.add(P.Base, rod(0.025, 0.12, v(x + 0.38, 0.6 + i * 0.08, -0.09), 'x', 'dark', 5), rod(0.025, 0.12, v(x + 0.38, 0.6 + i * 0.08, 0.09), 'x', 'dark', 5));
  for (const z of [-0.06, 0, 0.06]) w.add(P.Base, tube([v(x + 0.3, 0.86, z), v(x + 0.36, 1.05, z), v(x + 0.3, 1.2, z), v(x + 0.18, 1.24, z)], 0.02, 'rubber', 5, 4));
  w.add(P.Base, tube([v(x + 0.34, 0.6, 0.1), v(x + 0.5, 0.3, 0.16), v(x + 0.6, 0.06, 0.3), v(x + 1.0, 0.04, 0.5)], 0.028, 'rubber', 7, 4));
  w.add(P.Base, tube([v(x + 0.34, 0.6, 0.02), v(x + 0.52, 0.3, 0.06), v(x + 0.66, 0.06, 0.16), v(x + 1.04, 0.04, 0.36)], 0.028, 'rubber', 7, 4));
}

/** A link's side view: a plate that is deepest in the middle, along +x from pin to pin. */
function linkSide(deepEnd: number, deepMid: number): [number, number][] {
  return [[-0.07, -0.04], [-0.04, -deepEnd], [0.05, -deepEnd], [LINK * 0.45, -deepMid], [LINK - 0.05, -deepEnd], [LINK + 0.04, -deepEnd], [LINK + 0.07, -0.04], [LINK + 0.07, 0.04], [LINK + 0.04, deepEnd], [LINK - 0.05, deepEnd], [LINK * 0.45, deepMid], [0.05, deepEnd], [-0.04, deepEnd], [-0.07, 0.04]];
}

function addArm(w: Steelwork): void {
  // The lower link: two deep plates outside, tied by cross tubes.
  for (const s of [-1, 1]) {
    w.add(P.Lower, plate(linkSide(0.075, 0.115), 0.035, 'z', s * 0.22, 'orange'));
    for (const x of [0, LINK]) w.add(P.Lower, rod(0.085, 0.05, v(x, 0, s * 0.22), 'z', 'steel', 8));
    w.add(P.RodLower, rod(0.02, LINK, v(LINK / 2, 0, s * 0.3), 'x', 'steel', 6));
    for (const x of [0, LINK]) w.add(P.RodLower, rod(0.042, 0.035, v(x, 0, s * 0.3), 'z', 'steel', 5));
  }
  for (const f of [0.26, 0.74]) w.add(P.Lower, rod(0.045, 0.42, v(LINK * f, 0, 0), 'z', 'orange', 7));
  w.add(P.Lower, rod(0.03, 0.42, v(LINK * LIFT_ON, -0.06, 0), 'z', 'bright', 7));
  // The upper link folds down between them: a box girder.
  for (const s of [-1, 1]) {
    w.add(P.Upper, plate(linkSide(0.065, 0.1), 0.03, 'z', s * 0.13, 'orange'));
    for (const x of [0, LINK]) w.add(P.Upper, rod(0.075, 0.045, v(x, 0, s * 0.13), 'z', 'steel', 8));
    w.add(P.RodUpper, rod(0.018, LINK, v(LINK / 2, 0, s * 0.18), 'x', 'steel', 6));
    for (const x of [0, LINK]) w.add(P.RodUpper, rod(0.038, 0.03, v(x, 0, s * 0.18), 'z', 'steel', 5));
  }
  w.add(P.Upper, slab(LINK * 0.62, 0.03, 0.24, v(LINK * 0.5, 0.07, 0), 'orange'), slab(LINK * 0.62, 0.03, 0.24, v(LINK * 0.5, -0.07, 0), 'orange'));
  // The elbow: the pin, and the plates that keep the levelling rods true.
  w.add(P.Elbow, rod(0.045, 0.56, v(0, 0, 0), 'z', 'bright', 10), rod(0.026, 0.66, LEVEL, 'z', 'bright', 7));
  for (const s of [-1, 1]) w.add(P.Elbow, plate([[-0.07, -0.05], [0.05, -0.08], [0.21, -0.01], [0.22, 0.1], [0.12, 0.12], [-0.05, 0.08]], 0.025, 'z', s * 0.262, 'orange'));
  // The cylinder that folds and unfolds it.
  w.add(P.LiftBarrel, rod(0.055, 0.5, v(0.27, 0, 0), 'x', 'orange', 10), rod(0.062, 0.04, v(0.5, 0, 0), 'x', 'steel', 10), rod(0.05, 0.08, v(0, 0, 0), 'z', 'steel', 7));
  w.add(P.LiftRod, rod(0.03, 0.56, v(-0.28, 0, 0), 'x', 'bright', 7), rod(0.048, 0.08, v(0, 0, 0), 'z', 'steel', 7));
}

/** The front of a C-shaped housing: open toward the well (-x), `slot` half as wide as its mouth. */
function mouthed(back: number, half: number, front: number, slot: number, deep: number): [number, number][] {
  const one: [number, number][] = [[back, half - 0.04], [back - 0.04, half], [0.14, half + 0.02], [front + 0.05, half - 0.02], [front, half - 0.1], [front, slot + 0.05], [front + 0.04, slot], [deep - 0.03, slot], [deep, slot - 0.04]];
  return [...one, ...one.map(([x, z]): [number, number] => [x, -z]).reverse()];
}

function addHead(w: Steelwork): void {
  const H = P.Head;
  // The lower wrench's housing round the box, its wear plate, and the greasy bearing the upper one turns on.
  w.add(H, plate(mouthed(0.6, 0.36, -0.1, 0.13, 0.15), 0.15, 'y', -0.115, 'orange'));
  w.add(H, plate(mouthed(0.5, 0.31, -0.06, 0.14, 0.16), 0.022, 'y', -0.026, 'grease'));
  w.add(H, plate(mouthed(0.54, 0.3, -0.05, 0.15, 0.17), 0.02, 'y', -0.198, 'steel'));
  for (const s of [-1, 1]) {
    // The nose of the housing in hazard stripes, and its hinge bolts.
    for (let i = 0; i < 4; i++) w.add(H, slab(0.012, 0.13, 0.03, v(-0.104, -0.115, s * (0.19 + i * 0.03)), i % 2 ? 'dark' : 'yellow'));
    for (const x of [0.1, 0.28, 0.46]) w.add(H, rod(0.02, 0.02, v(x, -0.035, s * 0.33), 'y', 'steel', 4));
    // The frame's side plates, from the housing up past the spinner.
    w.add(H, plate([[0.4, -0.19], [0.64, -0.19], [0.66, 0.3], [0.8, 0.36], [0.94, 0.42], [0.94, 0.54], [0.72, 0.56], [0.62, 0.78], [0.42, 0.78], [0.42, 0.6], [0.5, 0.5], [0.5, 0.24], [0.4, 0.2]], 0.03, 'z', s * 0.225, 'orange'));
    // The pull cylinders' brackets.
    w.add(H, slab(0.1, 0.16, 0.16, v(0.56, 0.1, s * 0.33), 'orange'), rod(0.026, 0.2, v(PULL_FROM.x, PULL_FROM.y, s * PULL_FROM.z), 'y', 'bright', 7));
    w.add(H, rod(0.035, 0.5, v(HINGE.x, 0.46, s * HINGE.z), 'y', 'bright', 8));
  }
  w.add(H, slab(0.1, 0.62, 0.42, v(0.6, 0.12, 0), 'orange'), slab(0.2, 0.07, 0.48, v(0.52, 0.76, 0), 'orange'));
  w.add(H, slab(0.14, 0.05, 0.4, v(0.4, 0.27, 0), 'orange'), slab(0.14, 0.05, 0.4, v(0.4, 0.69, 0), 'orange'));
  w.add(H, rod(0.045, 0.52, BRACKET, 'z', 'bright', 10), rod(0.026, 0.52, BRACKET.clone().add(LEVEL), 'z', 'bright', 7));
  // The valve block on top with its solenoids, where the hoses come in.
  w.add(H, slab(0.18, 0.12, 0.34, v(0.55, 0.86, 0), 'steel'));
  for (let i = 0; i < 5; i++) w.add(H, rod(0.024, 0.09, v(0.5, 0.96, -0.13 + i * 0.065), 'y', 'dark', 5));
  // The control panel on the driller's side: dial, levers, and a guard rail round it.
  const px = 0.42;
  const pz = -0.4;
  w.add(H, slab(0.3, 0.42, 0.1, v(px, 0.46, pz), 'orange'), slab(0.25, 0.36, 0.012, v(px, 0.46, pz - 0.053), 'white'));
  w.add(H, slab(0.1, 0.06, 0.16, v(px + 0.06, 0.36, pz + 0.12), 'orange'), slab(0.1, 0.06, 0.16, v(px + 0.06, 0.56, pz + 0.12), 'orange'));
  w.add(H, rod(0.09, 0.02, v(px, 0.54, pz - 0.062), 'z', 'dark', 14), rod(0.077, 0.006, v(px, 0.54, pz - 0.073), 'z', 'white', 14), slab(0.012, 0.07, 0.006, v(px + 0.015, 0.565, pz - 0.077), 'red'));
  for (let i = 0; i < 5; i++) w.add(H, sleeve(0.007, 0.07, v(px - 0.09 + i * 0.045, 0.37, pz - 0.09), 'z', 'bright', 4), rod(0.014, 0.024, v(px - 0.09 + i * 0.045, 0.37, pz - 0.125), 'z', 'dark', 5));
  w.add(H, tube([v(px - 0.17, 0.24, pz), v(px - 0.18, 0.28, pz - 0.09), v(px - 0.18, 0.5, pz - 0.1), v(px - 0.17, 0.66, pz - 0.09), v(px - 0.09, 0.71, pz - 0.09), v(px + 0.09, 0.71, pz - 0.09), v(px + 0.17, 0.66, pz - 0.09), v(px + 0.18, 0.5, pz - 0.1), v(px + 0.18, 0.28, pz - 0.09), v(px + 0.17, 0.24, pz)], 0.014, 'dark', 15, 4));
  for (let i = 0; i < 4; i++) w.add(H, tube([v(px - 0.07 + i * 0.05, 0.26, pz), v(px - 0.05 + i * 0.05, 0.12, pz + 0.01), v(px + 0.06 + i * 0.02, 0.05, pz + 0.05), v(0.58, 0.02, -0.26)], 0.011, 'rubber', 5, 3));

  // The jaws: a block each side with a bright toothed die, sliding in on the joint.
  for (const [part, bite, s] of [[P.JawL, P.BiteL, 1], [P.JawR, P.BiteR, -1]] as const) {
    w.add(part, slab(0.15, 0.12, 0.1, v(0, -0.115, s * (DIE_AT + 0.078)), 'steel'), slab(0.1, 0.11, 0.028, v(0, -0.115, s * (DIE_AT + 0.014)), 'bright'));
    w.add(bite, slab(0.14, 0.11, 0.1, v(0, 0.105, s * (DIE_AT + 0.078)), 'steel'), slab(0.1, 0.1, 0.028, v(0, 0.105, s * (DIE_AT + 0.014)), 'bright'));
  }
  // The upper wrench: a heavy C round the pipe with a lug each side for its cylinder.
  const c: [number, number][] = [];
  const gap = 0.52;
  for (let i = 0; i <= 14; i++) {
    const a = Math.PI - gap - (i / 14) * (2 * Math.PI - 2 * gap);
    c.push([Math.cos(a) * 0.29, Math.sin(a) * 0.29]);
  }
  c.push([-0.1, -0.13], [0.09, -0.13], [0.13, -0.09], [0.13, 0.09], [0.09, 0.13], [-0.1, 0.13]);
  w.add(P.Wrench, plate(c, 0.13, 'y', 0.105, 'orange'), plate(c.map(([x, z]): [number, number] => [x * 0.9, z * 0.93]), 0.014, 'y', 0.177, 'steel'));
  for (const s of [-1, 1]) {
    w.add(P.Wrench, slab(0.12, 0.05, 0.14, v(0, 0.065, s * 0.3), 'orange'), slab(0.12, 0.05, 0.14, v(0, 0.145, s * 0.3), 'orange'), rod(0.024, 0.17, v(LUG.x, LUG.y, s * LUG.z), 'y', 'bright', 7));
  }
  // The cylinders that pull it round.
  for (const [barrel, piston] of [[P.PullBarrelL, P.PullRodL], [P.PullBarrelR, P.PullRodR]] as const) {
    w.add(barrel, sleeve(0.043, 0.3, v(0.17, 0, 0), 'x', 'steel', 8), rod(0.05, 0.03, v(0.31, 0, 0), 'x', 'orange', 8), rod(0.04, 0.05, v(0, 0, 0), 'y', 'steel', 6));
    w.add(piston, sleeve(0.021, 0.4, v(-0.2, 0, 0), 'x', 'bright', 7), rod(0.036, 0.028, v(0, 0, 0), 'y', 'steel', 6));
  }
  // The spinner: an arm each side with two rollers and a tall motor over them.
  for (const [part, s, r0] of [[P.SpinL, 1, P.Roller0], [P.SpinR, -1, P.Roller2]] as const) {
    const arm = ([[HINGE.x + 0.05, 0.13], [HINGE.x + 0.05, 0.21], [0.2, 0.22], [0.1, 0.2], [-0.1, 0.17], [-0.13, 0.12], [-0.12, 0.07], [0.12, 0.07], [0.24, 0.12]] as [number, number][]).map(([x, z]): [number, number] => [x, z * s]);
    if (s < 0) arm.reverse();
    w.add(part, plate(arm, 0.035, 'y', 0.33, 'orange'), plate(arm, 0.035, 'y', 0.64, 'orange'));
    w.add(part, slab(0.16, 0.26, 0.025, v(0.02, 0.485, s * 0.175), 'orange'));
    for (const [i, sx] of [-1, 1].entries()) {
      w.add(r0 + i, rod(ROLLER_R, 0.25, v(0, 0, 0), 'y', 'bright', 10), sleeve(0.03, 0.32, v(0, 0, 0), 'y', 'steel', 5));
      // A keyway up each roller, so you can see it turn.
      w.add(r0 + i, slab(0.016, 0.24, 0.02, v(ROLLER_R - 0.007, 0, 0), 'dark'));
      w.add(part, sleeve(0.04, 0.05, v(sx * ROLLER_AT[0], 0.68, s * ROLLER_AT[1]), 'y', 'steel', 6));
    }
    w.add(part, sleeve(0.078, 0.06, v(0.03, 0.69, s * 0.135), 'y', 'steel', 10), sleeve(0.068, 0.24, v(0.03, 0.84, s * 0.135), 'y', 'orange', 10), sleeve(0.074, 0.025, v(0.03, 0.78, s * 0.135), 'y', 'bright', 10), sleeve(0.074, 0.025, v(0.03, 0.9, s * 0.135), 'y', 'bright', 10), rod(0.055, 0.05, v(0.03, 0.985, s * 0.135), 'y', 'dark', 10));
    // Two lines from the valve block to each motor, bending as the arm swings.
    for (const k of [0, 1]) {
      const path = [v(0.5, 0.9, s * (0.1 + k * 0.05)), v(0.36, 1.06, s * (0.12 + k * 0.05)), v(0.2, 1.06, s * (0.13 + k * 0.04)), v(0.08, 0.94 - k * 0.1, s * (0.15 + k * 0.03))];
      w.flex(tube(path, 0.013, 'rubber', 6, 3), (at) => {
        const f = Math.min(1, Math.max(0, (0.48 - at.x) / 0.38));
        return [[H, 1 - f], [part, f]];
      });
    }
  }
}

/** The hose bundle over the arm: three hoses along +x, 1 m long before it is laid on its curve. */
function addHoses(w: Steelwork): void {
  for (const z of [-0.055, 0, 0.055]) {
    w.flex(tube([v(0, 0, z), v(1, 0, z)], 0.02, 'rubber', 12, 5), (at) => {
      const f = Math.min(HOSE_LINKS - 1.0001, Math.max(0, at.x * (HOSE_LINKS - 1)));
      const i = Math.floor(f);
      return [[P.Hose0 + i, 1 - (f - i)], [P.Hose0 + i + 1, f - i]];
    });
  }
}

export function createRoughneck(kit: MachineKit): Roughneck {
  const work = new Steelwork(PARTS);
  addBase(work);
  addArm(work);
  addHead(work);
  addHoses(work);
  const machine = work.build(kit.material);
  const group = new THREE.Group();
  group.name = 'roughneck';
  // +x out to the pedestal.
  group.rotation.y = Math.atan2(-PARK_Z, PARK_X);
  group.add(machine.mesh);
  const M = machine.parts;

  const hand = v(0, 0, 0);
  const elbow = v(0, 0, 0);
  const a = v(0, 0, 0);
  const b = v(0, 0, 0);
  const t = v(0, 0, 0);
  const hose = new THREE.CatmullRomCurve3([v(0, 0, 0), v(0, 0, 0), v(0, 0, 0), v(0, 0, 0), v(0, 0, 0)]);
  const local = new THREE.Matrix4();
  const wrench = new THREE.Matrix4();
  let headX = 0;
  const PIPE = v(0, 0, 0);

  function update(p: RoughneckPose): void {
    headX = N.parkM * (1 - p.travel);
    const head = M[P.Head]!;
    // The head rocks about its bracket on the arm, and shudders as the joint comes up tight.
    const y = JOINT_Y - N.dropM * (1 - p.lift);
    turnAbout(head, BRACKET, 'z', p.sway);
    head.elements[12]! += headX;
    head.elements[13]! += y + p.shudder * 0.003;
    head.elements[14]! += p.shudder * 0.004;

    // The arm: both links, their rods, the elbow and the folding cylinder.
    hand.set(BRACKET.x + headX, BRACKET.y + y, 0);
    elbowAt(SHOULDER, hand, LINK, LINK, elbow);
    linkAt(M[P.Lower]!, SHOULDER, elbow);
    linkAt(M[P.Upper]!, elbow, hand);
    linkAt(M[P.RodLower]!, a.copy(SHOULDER).add(LEVEL), b.copy(elbow).add(LEVEL));
    linkAt(M[P.RodUpper]!, b, a.copy(hand).add(LEVEL));
    M[P.Elbow]!.makeTranslation(elbow.x, elbow.y, 0);
    a.set(LINK * LIFT_ON, -0.06, 0).applyMatrix4(M[P.Lower]!);
    linkAt(M[P.LiftBarrel]!, LIFT_FOOT, a);
    linkAt(M[P.LiftRod]!, LIFT_FOOT, a).setPosition(a);

    // Head parts ride on the head.
    const on = (part: number, m: THREE.Matrix4): void => void M[part]!.multiplyMatrices(head, m);
    on(P.JawL, local.makeTranslation(0, 0, JAW_OPEN * (1 - p.lower)));
    on(P.JawR, local.makeTranslation(0, 0, -JAW_OPEN * (1 - p.lower)));
    // Clockwise from above is a negative turn about y.
    turnAbout(wrench, PIPE, 'y', -p.way * STROKE * p.torque);
    on(P.Wrench, wrench);
    for (const [part, s] of [[P.BiteL, 1], [P.BiteR, -1]] as const) {
      local.makeTranslation(0, 0, s * JAW_OPEN * (1 - p.upper)).premultiply(wrench);
      on(part, local);
    }
    for (const [barrel, piston, s] of [[P.PullBarrelL, P.PullRodL, 1], [P.PullBarrelR, P.PullRodR, -1]] as const) {
      a.set(PULL_FROM.x, PULL_FROM.y, s * PULL_FROM.z);
      b.set(LUG.x, LUG.y, s * LUG.z).applyMatrix4(wrench);
      on(barrel, linkAt(local, a, b));
      on(piston, linkAt(local, a, b).setPosition(b));
    }
    for (const [part, s, r0] of [[P.SpinL, 1, P.Roller0], [P.SpinR, -1, P.Roller2]] as const) {
      // Out from the pipe: the +z arm swings its rollers toward +z.
      turnAbout(local, t.set(HINGE.x, 0, s * HINGE.z), 'y', s * SPIN_OPEN * (1 - p.spinner));
      on(part, local);
      for (const [i, sx] of [-1, 1].entries()) {
        turnAbout(M[r0 + i]!, PIPE, 'y', p.roll).setPosition(sx * ROLLER_AT[0], 0.485, s * ROLLER_AT[1]).premultiply(M[part]!);
      }
    }

    // The hoses: off the pedestal, over the elbow and down to the valve block.
    const pts = hose.points;
    pts[0]!.set(OUT + 0.18, 1.24, 0);
    pts[1]!.lerpVectors(SHOULDER, elbow, 0.55).add(t.set(0.2, 0.12, 0));
    pts[2]!.set(elbow.x, elbow.y + 0.22, 0);
    pts[3]!.lerpVectors(elbow, hand, 0.55).add(t.set(-0.06, 0.24, 0));
    pts[4]!.set(0.62, 0.9, 0).applyMatrix4(head);
    for (let i = 0; i < HOSE_LINKS; i++) {
      const f = i / (HOSE_LINKS - 1);
      hose.getPoint(f, a);
      hose.getTangent(f, b);
      linkAt(M[P.Hose0 + i]!, a, t.copy(a).add(b)).multiply(local.makeTranslation(-f, 0, 0));
    }
    machine.moved();
  }

  return {
    group,
    update,
    shadows(add) {
      const dark = tuning.shadows.contactDark;
      const { x, z } = { x: PARK_X / OUT, z: PARK_Z / OUT };
      const yaw = group.rotation.y;
      add(PARK_X, 0, PARK_Z, 0.35, 0.35, 0.15, yaw, dark);
      const hx = headX + 0.25;
      add(x * hx, 0, z * hx, 0.3, 0.25, 0.15, yaw, dark * 0.7);
    },
    dispose() {
      machine.dispose();
    },
  };
}
