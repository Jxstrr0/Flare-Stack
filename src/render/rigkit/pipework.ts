// How the pipe handler works (the pipeHandler upgrade): the catwalk machine,
// the racker in the mast, the top drive and the slips making hole and tripping
// pipe with nobody at the table, in the order a real rig does it. The machines
// are drawn in handler.ts, the pipe in ../pipe.ts; this only says where
// everything is.
//
//   - Pulling out: the top drive hoists a stand, the slips go in, the joint at
//     the table is broken out, the racker takes hold of the stand top and
//     bottom, the top drive lets go, and the racker carries the stand back
//     into the fingers while the empty block comes down for the next one.
//   - Running in, and a connection on a rig that drills with stands: the same
//     the other way round.
//   - A connection on the single, and casing on every rig: the catwalk's
//     trough brings a joint up the V-door ramp, its skate pushes the box end
//     out over the floor, the elevators tilt out and latch it, the block
//     picks it up, and the racker's lower arm walks the pin end in from the
//     V-door to the well.
//
// Without the upgrade the crew does it (`byHand`):
//
//   - On a trip the elevators carry the string. The stand is broken out with
//     the tongs (or the iron roughneck), the hands walk its pin back to the
//     setback while it hangs, and the derrickhand ropes its top into the
//     fingers. Running in, and a connection from the setback, go the other way.
//   - From the catwalk, a winch line pulls each joint up the V-door for the
//     elevators, and a hand walks its pin in to the well.
//
// Each machine is a small script (a generator) that yields once a step, so a
// job reads top to bottom and one machine can wait for another. A job that has
// started always finishes: whatever the tour does meanwhile, pipe is never
// dropped, and never jumps. The sim is far ahead by then (it makes a
// connection in under a second); the top drive catches up afterwards.
//
// Pure: no DOM and no three, so the tests can run it. Numbers are in
// src/data/tuning/handler.json. Metres, seconds, and the rig's own axes: the
// well is x 0, z 0, the V-door toward -z.

import tuning from '../../data/tuning/handler.json';
import render from '../../data/tuning/render.json';
import type { FloorSound } from '../../audio/floorsounds';
import type { HandlerSound } from '../../audio/handlersounds';
import { approach, Glide, smooth, type FloorStep, type FloorWork, type Holding, type PipeCall } from '../pose';
import { EAR_Y, LINK_M } from '../hoistmotion';
import { JOINT_M, type PipeLength } from '../pipe';
import { createRoughneckJob } from '../roughneckwork';
import { kitSizes, mastHalfAt, rampRun, type KitStyle } from './style';

export type V3 = [number, number, number];

const K = tuning.racker;
const C = tuning.catwalk;
const H = tuning.hoist;
const M = tuning.byHand;
const F = render.floorTools;
const STICK = render.rig.stickUp;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const lerp3 = (a: V3, b: V3, t: number): V3 => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const along = (a: V3, d: V3, m: number): V3 => [a[0] + d[0] * m, a[1] + d[1] * m, a[2] + d[2] * m];
const unit = (v: V3): V3 => {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};

// --- Moves ------------------------------------------------------------------

/**
 * How far along a move of `d` metres is, `t` seconds in: picking up smoothly
 * to `v` over `ramp` seconds, and slowing the same way. Gives the distance
 * and how long the whole move takes.
 */
export function travel(d: number, v: number, ramp: number): { at(t: number): number; seconds: number } {
  // A short move never gets up to speed.
  const top = Math.min(v, d / ramp);
  const cruise = top > 0 ? (d - top * ramp) / top : 0;
  const seconds = top > 0 ? 2 * ramp + cruise : 0;
  const start = (t: number): number => {
    const u = Math.min(1, Math.max(0, t / ramp));
    return top * ramp * (u * u * u - (u * u * u * u) / 2);
  };
  return {
    seconds,
    at(t) {
      if (t >= seconds) return d;
      if (t <= ramp) return start(t);
      if (t <= ramp + cruise) return (top * ramp) / 2 + top * (t - ramp);
      return d - start(seconds - t);
    },
  };
}

/** A path through points with its corners rounded off, walked by distance. */
export function roundedPath(points: readonly (readonly [number, number])[], radius: number): { length: number; at(d: number): [number, number] } {
  const out: [number, number][] = [];
  const last = points.length - 1;
  points.forEach((p, i) => {
    if (i === 0 || i === last) {
      out.push([p[0], p[1]]);
      return;
    }
    const a = points[i - 1]!;
    const b = points[i + 1]!;
    const la = Math.hypot(a[0] - p[0], a[1] - p[1]);
    const lb = Math.hypot(b[0] - p[0], b[1] - p[1]);
    const r = Math.min(radius, la / 2, lb / 2);
    const from = [p[0] + ((a[0] - p[0]) * r) / la, p[1] + ((a[1] - p[1]) * r) / la];
    const to = [p[0] + ((b[0] - p[0]) * r) / lb, p[1] + ((b[1] - p[1]) * r) / lb];
    for (let k = 0; k <= 12; k++) {
      const t = k / 12;
      const u = 1 - t;
      out.push([u * u * from[0]! + 2 * u * t * p[0] + t * t * to[0]!, u * u * from[1]! + 2 * u * t * p[1] + t * t * to[1]!]);
    }
  });
  const sums = [0];
  for (let i = 1; i < out.length; i++) sums.push(sums[i - 1]! + Math.hypot(out[i]![0] - out[i - 1]![0], out[i]![1] - out[i - 1]![1]));
  const length = sums[sums.length - 1]!;
  return {
    length,
    at(d) {
      const x = Math.min(length, Math.max(0, d));
      let i = 1;
      while (i < sums.length - 1 && sums[i]! < x) i++;
      const span = sums[i]! - sums[i - 1]! || 1;
      const t = (x - sums[i - 1]!) / span;
      return [lerp(out[i - 1]![0], out[i]![0], t), lerp(out[i - 1]![1], out[i]![1], t)];
    },
  };
}

// --- Where things are on each rig ---------------------------------------------

export interface Slot {
  /** The stand's pin on the setback. */
  foot: V3;
  /** Up the stand, leaning back into the fingers. */
  up: V3;
}

export interface Layout {
  /** Joints in a stand, and its length. */
  joints: number;
  standM: number;
  /** Top of a racked stand, m, and the height of the racker's fingers. */
  topY: number;
  fingerY: number;
  /** The slots the racker fills, the furthest first. */
  slots: Slot[];
  /** The floor's edge, the ramp's foot and the catwalk's top. */
  edgeZ: number;
  rampZ: number;
  catwalkY: number;
  /** The ramp's slope, radians. */
  slope: number;
  /** How far the trough travels from its rest to the V-door, m along its rails. */
  troughM: number;
}

/** The rest carry three. */
const JOINTS: Partial<Record<KitStyle, number>> = { single: 1, double: 2 };

export function layoutOf(style: KitStyle): Layout {
  const k = kitSizes(style);
  const joints = JOINTS[style] ?? 3;
  const standM = joints * JOINT_M;
  // Stands lean the way the baked ones beside them do (land.py racked_stands).
  const mastHalf = mastHalfAt(style, k.rackingBoardY);
  const slots: Slot[] = [];
  for (let col = K.columns - 1; col >= 0; col--) {
    for (const row of K.rows) {
      const foot: V3 = [1.05 + col * 0.26, 0.06, -2.4 + row * 0.26];
      const top: V3 = [0.7 + col * 0.3, k.rackingBoardY + 0.4, -mastHalf - 1.2 - 0.85 + row * 0.34];
      slots.push({ foot, up: unit([top[0] - foot[0], top[1] - foot[1], top[2] - foot[2]]) });
    }
  }
  const run = rampRun(style);
  const catwalkY = -k.floorHeight + 1.05;
  const slope = Math.atan2(-0.05 - catwalkY, run);
  const topY = slots[0]!.foot[1] + slots[0]!.up[1] * standM;
  return {
    joints,
    standM,
    topY,
    fingerY: topY - K.fingersBelowTopM,
    slots,
    edgeZ: -k.floorHalf,
    rampZ: -k.floorHalf - run,
    catwalkY,
    slope,
    troughM: C.restM + (run + C.overFloorM) / Math.cos(slope),
  };
}

/** A point `d` metres along the trough's rails: along the catwalk, up the ramp, and on out over the floor. */
export function onRails(l: Layout, d: number): [number, number] {
  const footY = l.catwalkY + C.railM;
  const flat = d - C.restM;
  return flat <= 0 ? [footY, l.rampZ + flat] : [footY + flat * Math.sin(l.slope), l.rampZ + flat * Math.cos(l.slope)];
}

export interface Trough {
  /** The front lip and the back end. */
  front: V3;
  back: V3;
  /** Along the trough toward its front. */
  dir: V3;
}

/** The trough with its lip `d` metres along the rails, its back end following on the same rails. */
export function troughAt(l: Layout, d: number): Trough {
  const [fy, fz] = onRails(l, d);
  // The back end is a trough's length behind in a straight line: where that meets the rails.
  let lo = d - C.troughM * 1.2;
  let hi = d - C.troughM * 0.8;
  for (let i = 0; i < 24; i++) {
    const mid = (lo + hi) / 2;
    const [y, z] = onRails(l, mid);
    if (Math.hypot(fy - y, fz - z) > C.troughM) lo = mid;
    else hi = mid;
  }
  const [by, bz] = onRails(l, hi);
  const front: V3 = [0, fy, fz];
  const back: V3 = [0, by, bz];
  return { front, back, dir: unit([0, fy - by, fz - bz]) };
}

// --- What the window draws ----------------------------------------------------

/** One of the racker's two gripper heads. */
export interface Grip {
  /** The point on the pipe's middle it is at, or would be. */
  at: V3;
  /** Up the pipe there. */
  up: V3;
  /** How far the head stands off the pipe toward its column, m. */
  off: number;
  /** Jaws: 0 open, 1 closed on the pipe. */
  jaw: number;
  /** What it is closing on is casing, which is wider. */
  casing: boolean;
}

export interface PipeScene {
  /** The top drive's quill, m over the floor. */
  quillM: number;
  /** Every length of pipe to draw. */
  pipe: PipeLength[];
  upper: Grip;
  lower: Grip;
  /** Finger latches by slot: 0 open, 1 shut behind a stand. */
  latches: number[];
  /** The trough's lip, metres along its rails, and the skate behind the joint, metres back from the lip. */
  trough: number;
  skate: number;
  /** The kicker arms that roll a joint off the rack into the trough: 0 down, 1 up. */
  kicker: number;
  /** How far the elevators' links tilt, radians: + toward the V-door, 0 plumb; null while they are parked back out of the way. */
  linkTilt: number | null;
  sounds: HandlerSound[];
  /** By hand: the stand's top the derrickhand has their rope on, and how firmly (0 to 1). */
  rope: { at: V3; hold: number } | null;
  /** By hand: the hook of the winch line that pulls joints up the V-door. */
  winch: V3 | null;
}

export interface PipeWorkInput {
  /** Where the sim has the quill while drilling. */
  simQuillM: number;
  /** The tour is making a connection right now. */
  connection: boolean;
  /** The tour is drilling, making a connection or checking for flow. */
  drilling: boolean;
  /** The crew's job: pulling out, running in, running casing, or none of them. */
  job: 'out' | 'in' | 'casing' | null;
  /** The pipe's speed while drilling, rpm. */
  rpm: number;
  roughneck: boolean;
  /** What the crew had hold of last frame; null when nobody is called to the pipe (Fast and Skip): then nothing waits for hands. */
  holding: Holding | null;
}

export interface PipeWorker {
  /** Each frame, `dt` seconds after the last one. With reduced motion (`still`) nothing works; the pipe just stands where the sim has it. */
  step(input: PipeWorkInput, dt: number, still: boolean): { floor: FloorWork; scene: PipeScene };
}

type Script = Generator<void, void, void>;
/** The longest step a script is worked out in: a slow frame is several. */
const STEP_S = 1 / 60;
/** Links leaned back out of the way. */
const BACK = -1;
/** How far under the quill a pipe hanging in the elevators tops out, the links plumb. */
const LINKS_M = LINK_M - EAR_Y - C.latchM;

/** The elevators' middle for a quill height and a link tilt. */
export function elevatorAt(quillM: number, tilt: number): V3 {
  return [0, quillM + EAR_Y - LINK_M * Math.cos(tilt), -LINK_M * Math.sin(tilt)];
}

/** Where along the trough's line (0 the lip, - back down it) the pin end is when the pipe is held at `held`, `reach` metres above the pin. */
export function pinOnTrough(held: V3, lip: V3, dir: V3, reach: number): number {
  const y = held[1] - lip[1];
  const z = held[2] - lip[2];
  const b = y * dir[1] + z * dir[2];
  const c = y * y + z * z - reach * reach;
  return b - Math.sqrt(Math.max(0, b * b - c));
}

const UP: V3 = [0, 1, 0];

/** How many turns the iron roughneck gives a joint, so the pin goes home exactly as it stops. */
function jointTurns(work: 'make' | 'break'): number {
  const job = createRoughneckJob();
  let turns = 0;
  while (!job.done) turns += (Math.abs(job.step(STEP_S, work).rpm) / 60) * STEP_S;
  return turns;
}
const JOINT_TURNS = { make: jointTurns('make'), break: jointTurns('break') };

/** `byHand`: there is no pipe handler, so the crew does its work (see the top of this file). */
export function createPipeWork(style: KitStyle, byHand = false): PipeWorker {
  const l = layoutOf(style);
  const drillsWithStands = l.joints > 1;
  const TOP = STICK + l.standM;

  let h = 0; // this step's seconds
  let input: PipeWorkInput = { simQuillM: TOP, connection: false, drilling: true, job: null, rpm: 0, roughneck: false, holding: null };
  let handlerSounds: HandlerSound[] = [];
  let floorSounds: FloorSound[] = [];

  // --- The world ---------------------------------------------------------------
  const quill = new Glide(TOP, H.mps, H.ease);
  let slips = 0;
  let step: FloorStep = 'idle';
  const roughneck = createRoughneckJob();
  /** What the iron roughneck is asked to do. */
  let joint: 'make' | 'break' | null = null;
  let linkTilt = BACK;
  let elevator = 0;
  /** The pipe in the well: its top is on the quill while `engaged`, else in the slips at `stringTop`. */
  let engaged = true;
  /** How far under the quill the pipe it carries tops out: 0 screwed in, LINKS_M hanging in the elevators. */
  let below = 0;
  let stringTop = TOP;
  let stringCasing = false;
  let stringSpin = 0;
  /** The pipe between the machines: made up to nothing yet. */
  let loose: PipeLength | null = null;
  let quillRpm = 0;
  /** By hand: what the crew is called to. */
  let slipsCall = false;
  let tongsCall = false;
  let pipeCall: PipeCall | null = null;
  let reach = 0;
  let torque = 0;
  let rope: PipeScene['rope'] = null;
  /** The winch line is wanted on the joint in the V-door, and how far over it has got from where it is tied back (0 to 1). */
  let winchOn = false;
  let winched = 0;
  let owed = false;
  /** By hand: the stand whose top the derrickhand has. */
  let leaning: PipeLength | null = null;
  const filled = l.slots.map((_, i) => i < (drillsWithStands ? K.stockStands : K.stockSingles));
  const latches: number[] = filled.map((f) => (f ? 1 : 0));

  // The racker: where a stand would be in its grip.
  let foot: V3 = [K.park[0]!, K.parkFootM, K.park[1]!];
  let up: V3 = UP;
  let off = 0;
  let jaw = 0;
  let carrying = false;
  /** The turn of the stand it carries. */
  let carriedSpin = 0;
  /** The lower arm walks a pin end in from the V-door: how far it is from its place on the racker's own line (0) to the joint (1). */
  let tail = 0;
  /** Only the lower arm is working, on a joint from the V-door. */
  let tailing = false;
  const tailLipZ = troughAt(l, l.troughM).front[2];
  let tailAt: { at: V3; up: V3 } | null = null;
  let rackerBusy = false;
  /** The racker is clear of the top drive's way down. */
  let rackerClear = true;
  /** It holds a stand by the well, ready to be stabbed. */
  let staged = false;

  // The catwalk.
  let trough = drillsWithStands ? 0 : l.troughM;
  let kicker = 0;
  /** The joint in the trough: how far its box end is past the lip (- is back inside); null when empty. */
  let inTrough: { out: number; casing: boolean } | null = drillsWithStands ? null : { out: C.waitOutM, casing: false };
  /** The skate behind a joint that waits in the trough. */
  const WAIT = C.waitOutM - JOINT_M;
  let skate = WAIT;
  let rolling = 1; // the joint coming off the rack: 0 on the rack, 1 in the trough
  let troughBusy = false;

  const scripts = new Set<Script>();

  // --- Words the scripts are written in ------------------------------------------
  function* until(done: () => boolean): Script {
    while (!done()) yield;
  }
  function* over(seconds: number, each: (t: number) => void): Script {
    for (let t = 0; t < seconds; ) {
      yield;
      t += h;
      each(smooth(t / seconds));
    }
    each(1);
  }
  function* all(...parts: Script[]): Script {
    let left = parts;
    while ((left = left.filter((p) => !p.next().done)).length > 0) yield;
  }
  /** Travels `d` metres at up to `v`, picking up and slowing over `ramp` seconds. */
  function* go(d: number, v: number, ramp: number, each: (m: number) => void): Script {
    const m = travel(d, v, ramp);
    for (let t = 0; t < m.seconds; ) {
      yield;
      t += h;
      each(m.at(t));
    }
  }
  /** The top drive is screwed into the pipe, so they turn together; pipe in the elevators turns without it. */
  const onTopDrive = (): boolean => engaged && below === 0;
  /** Waits for the crew to have hold of something, but never for long. */
  function* hands(has: (held: Holding) => boolean): Script {
    for (let t = 0; input.holding && !has(input.holding) && t < F.waitS; t += h) yield;
  }
  function* hoistTo(y: number, mps = H.mps): Script {
    const from = quill.x;
    yield* go(Math.abs(y - from), mps, H.rampS, (d) => {
      const was = quill.x;
      quill.snap(from + Math.sign(y - from) * d);
      quill.v = h > 0 ? (quill.x - was) / h : 0;
    });
    quill.snap(y);
  }
  function* setSlips(to: 0 | 1): Script {
    if (slips === to) return;
    const from: number = slips;
    slipsCall = true;
    if (byHand) yield* hands((held) => held.slips);
    floorSounds.push(to ? 'slipsSet' : 'slipsPull');
    yield* over(byHand ? render.rotary.moveSeconds + 0.4 : H.slipsS, (t) => (slips = lerp(from, to, t)));
    slipsCall = false;
  }
  /** Turns whatever is on the quill (or the loose pipe) at `rpm` for a while, picking up and slowing down. */
  function* turn(rpm: number, seconds: number, what: 'quill' | 'pipe' | 'both'): Script {
    for (let t = 0; t < seconds; ) {
      yield;
      t += h;
      const now = rpm * smooth(Math.min(t, seconds - t) / Math.min(0.35, seconds / 2));
      if (what !== 'pipe') quillRpm = now;
      if (what !== 'quill' && loose) loose.spin += (now / 60) * Math.PI * 2 * h;
    }
    quillRpm = 0;
  }
  const rotaryTurn = (): void => void (stringSpin += (quillRpm / 60) * Math.PI * 2 * h);

  /** The hand tongs: they swing in, the spinner runs the pin in and the lead tong pulls it tight; breaking out, the pull comes first. */
  function* tongs(way: 1 | -1, thread: (t: number) => void): Script {
    tongsCall = true;
    yield* hands((held) => held.tongs);
    yield* over(F.swingS, (t) => (reach = t));
    const pull = function* (): Script {
      floorSounds.push('tongBreak');
      yield* over(F.torqueS, (t) => (torque = way * t));
      yield* over(F.letOffS, (t) => (torque = way * (1 - t)));
    };
    const spin = function* (): Script {
      floorSounds.push('spinner');
      yield* all(turn(way * F.spinRpm, F.spinS, onTopDrive() ? 'both' : 'pipe'), over(F.spinS, thread));
    };
    if (way > 0) yield* spin();
    yield* pull();
    if (way < 0) yield* spin();
    yield* over(F.swingS, (t) => (reach = 1 - t));
    tongsCall = false;
  }

  /** The joint at the table: the iron roughneck comes in for it, or without one the top drive turns the stand itself (by hand, the tongs). */
  function* tableJoint(making: boolean): Script {
    const driven = onTopDrive();
    const way = making ? 1 : -1;
    step = 'makeUp';
    // The pin threads down into the box (or backs up out of it).
    const y0 = loose!.foot[1];
    const q0 = quill.x;
    const thread = (t: number): void => {
      loose!.foot[1] = y0 - way * H.threadM * t;
      if (engaged) quill.snap(q0 - way * H.threadM * t);
    };
    if (!input.roughneck) {
      if (byHand) yield* tongs(way, thread);
      else yield* all(turn(way * H.spinRpm, H.topDriveSpinS, driven ? 'both' : 'pipe'), over(H.topDriveSpinS, thread));
      return;
    }
    let turned = 0;
    joint = making ? 'make' : 'break';
    while (!roughneck.done) {
      yield;
      const turns = (roughneck.pose.rpm / 60) * h;
      turned += turns;
      loose!.spin += turns * Math.PI * 2;
      if (driven) quillRpm = roughneck.pose.rpm;
      thread(Math.min(1, Math.abs(turned) / JOINT_TURNS[joint]));
    }
    thread(1);
    quillRpm = 0;
    joint = null;
  }

  /** The top drive lets go of the pipe under it and rises clear. */
  function* letGo(): Script {
    step = 'breakOut';
    if (engaged && !loose) stringTop = quill.x - below;
    engaged = false;
    const from = quill.x;
    yield* all(
      turn(-H.spinRpm, H.quillSpinS, 'quill'),
      over(H.quillSpinS, (t) => quill.snap(from + H.threadM * t)),
    );
  }
  /** The top drive comes down on the pipe top at `y` and screws into it. */
  function* takeHold(y: number): Script {
    yield* hoistTo(y + H.threadM);
    yield* all(
      turn(H.spinRpm, H.quillSpinS, 'quill'),
      over(H.quillSpinS, (t) => quill.snap(y + H.threadM * (1 - t))),
    );
  }
  /** The loose stand is made up top and bottom: it is part of the string now. */
  function join(): void {
    stringSpin = loose!.spin;
    loose = null;
    engaged = true;
  }

  // --- The racker ------------------------------------------------------------------
  const WELL: [number, number] = [0, 0];
  const GATE: [number, number] = [0, K.gateZ];
  const PARK: [number, number] = [K.park[0]!, K.park[1]!];
  const lane = (s: Slot): [number, number] => [s.foot[0], K.laneZ];
  const HANG = STICK + H.liftM + H.threadM;

  /** Moves the grip through `points`, its foot height and lean going over between shares `a` and `b` of the way. */
  function* carry(points: [number, number][], toY: number, toUp: V3, a = 0, b = 1): Script {
    const path = roundedPath(points, K.cornerM);
    // Leaning a tall stand swings its top much further than its foot: never faster than topMps.
    const swing = Math.hypot(toUp[0] - up[0], toUp[1] - up[1], toUp[2] - up[2]) * l.standM * 1.9;
    const slowest = swing > 0.01 ? (K.topMps * path.length * (b - a)) / swing : Infinity;
    const fromY = foot[1];
    const fromUp = up;
    handlerSounds.push('rackerMotor');
    yield* go(path.length, Math.min(slowest, carrying ? K.carryMps : K.emptyMps), K.rampS, (d) => {
      const [x, z] = path.at(d);
      const s = smooth((d / path.length - a) / (b - a));
      foot = [x, lerp(fromY, toY, s), z];
      up = unit(lerp3(fromUp, toUp, s));
    });
  }
  /** The heads stand off the pipe's line (1), or go to it (0). */
  function standOff(to: 0 | 1): Script {
    const from = off;
    return over(K.reachS, (t) => (off = lerp(from, K.standOffM * to, t)));
  }
  function* grip(): Script {
    yield* standOff(0);
    handlerSounds.push('clamp');
    yield* over(K.jawS, (t) => (jaw = t));
  }
  function* release(): Script {
    handlerSounds.push('release');
    yield* over(K.jawS, (t) => (jaw = 1 - t));
    yield* standOff(1);
  }
  /** Lifts or lowers what it holds. */
  function* lift(toY: number, seconds: number): Script {
    const from = foot[1];
    yield* over(seconds, (t) => (foot = [foot[0], lerp(from, toY, t), foot[2]]));
  }
  function* rackerScript(work: Script): Script {
    yield* until(() => !rackerBusy);
    rackerBusy = true;
    yield* work;
    rackerBusy = false;
  }
  /** Empty, from its park to the stand standing at the well, open jaws either side of it. */
  function* toWell(): Script {
    rackerClear = false;
    yield* all(
      standOff(1),
      // Where the pin will be once it is broken out.
      carry([PARK, GATE, WELL], STICK + H.threadM, UP),
    );
  }
  function* parkFrom(points: [number, number][]): Script {
    yield* carry([...points, PARK], K.parkFootM, UP, 0, 0.6);
    rackerClear = true;
    yield* standOff(0);
  }
  /** Takes the stand it has hold of at the well to slot `i`, then parks. */
  function* rackIt(i: number): Script {
    const slot = l.slots[i]!;
    yield* lift(HANG, H.liftS);
    yield* all(
      carry([WELL, GATE, lane(slot), [slot.foot[0], slot.foot[2]]], slot.foot[1] + H.liftM, slot.up, K.leanFrom, 1),
      (function* () {
        yield* until(() => foot[2] < K.clearZ);
        rackerClear = true;
      })(),
    );
    yield* lift(slot.foot[1], H.liftS);
    filled[i] = true;
    carrying = false;
    yield* all(release(), over(K.latchS, (t) => void (latches[i] = t)));
    yield* parkFrom([[slot.foot[0], slot.foot[2]], lane(slot), GATE]);
  }
  /** Fetches the nearest stand and waits with it by the well. */
  function* fetch(): Script {
    const i = filled.lastIndexOf(true);
    const slot = l.slots[i]!;
    yield* all(
      standOff(1),
      carry([PARK, GATE, lane(slot), [slot.foot[0], slot.foot[2]]], slot.foot[1], slot.up, K.leanFrom, 1),
    );
    yield* grip();
    yield* over(K.latchS, (t) => void (latches[i] = 1 - t));
    filled[i] = false;
    carrying = true;
    yield* lift(slot.foot[1] + H.liftM, H.liftS);
    yield* carry([[slot.foot[0], slot.foot[2]], lane(slot), GATE], HANG, UP, 0, 1 - K.leanFrom);
    staged = true;
  }

  let line: { d: number; lip: V3; dir: V3 } | null = null;
  /** The middle of a joint lying in the trough: where it crosses the lip, and up the pipe. */
  function pipeLine(d: number): { lip: V3; dir: V3 } {
    if (line?.d === d) return line; // asked for twice a frame, and mostly at rest
    const { front, dir } = troughAt(l, d);
    line = { d, dir, lip: along(front, [0, dir[2], -dir[1]], byHand ? M.rampOverM - C.railM : C.pipeOverM) };
    return line;
  }

  // --- The catwalk ------------------------------------------------------------------
  function* troughTo(d: number): Script {
    if (trough === d) return;
    const from = trough;
    handlerSounds.push(d > from ? 'troughLift' : 'troughLower');
    yield* go(Math.abs(d - from), C.troughMps, C.rampS, (m) => (trough = from + Math.sign(d - from) * m));
    trough = d;
  }
  /** Pushes the joint until its box end is `out` metres past the lip. */
  function* push(out: number, seconds: number): Script {
    const from = inTrough!.out;
    handlerSounds.push('pipeSlide');
    yield* over(seconds, (t) => {
      inTrough!.out = lerp(from, out, t);
      skate = inTrough!.out - JOINT_M;
    });
  }
  /** Down to the racks for a joint (rolling back one of the wrong kind), and up to the V-door with it. */
  function* loadTrough(casing: boolean): Script {
    troughBusy = true;
    const skateFrom = skate;
    if (inTrough && inTrough.out > C.waitOutM) yield* push(C.waitOutM, C.pushS);
    yield* all(
      troughTo(0),
      over(C.pushS, (t) => {
        if (!inTrough) skate = lerp(skateFrom, WAIT, t);
      }),
    );
    if (inTrough) {
      yield* over(C.rollS, (t) => {
        kicker = Math.sin(t * Math.PI);
        rolling = 1 - t;
      });
    }
    inTrough = { out: C.waitOutM, casing };
    rolling = 0;
    yield* over(C.rollS, (t) => {
      kicker = Math.sin(t * Math.PI);
      rolling = t;
    });
    winchOn = byHand;
    yield* troughTo(l.troughM);
    troughBusy = false;
  }

  // --- The jobs ------------------------------------------------------------------------
  /** The string hangs in the slips with its top at the table, the top drive screwed into it. */
  function* landString(): Script {
    if (engaged && quill.x > STICK + below + 0.001) {
      yield* setSlips(0);
      yield* hoistTo(STICK + below);
    }
    step = 'setSlips';
    yield* setSlips(1);
  }
  function* pullStand(): Script {
    step = 'pullSlips';
    yield* setSlips(0);
    step = 'up';
    yield* until(() => rackerClear);
    yield* hoistTo(TOP);
    step = 'setSlips';
    yield* setSlips(1);
    loose = { foot: [0, STICK, 0], up: UP, joints: l.joints, casing: stringCasing, spin: stringSpin };
    stringTop = STICK;
    yield* all(tableJoint(false), rackerScript(toWell()));
    yield* rackerScript(grip());
    yield* letGo();
    yield* hoistTo(TOP + H.clearM);
    foot = [...loose.foot];
    carriedSpin = loose.spin;
    carrying = true;
    loose = null;
    const slot = filled.indexOf(false);
    scripts.add(rackerScript(rackIt(slot)));
    yield* until(() => rackerClear);
    step = 'up';
    yield* takeHold(STICK);
    engaged = true;
  }
  /** Adds a stand from the setback to the string in the slips. */
  function* addStand(): Script {
    if (!staged && !rackerBusy) scripts.add(rackerScript(fetch()));
    yield* letGo();
    step = 'up';
    yield* hoistTo(TOP + H.clearM);
    if (!staged && !rackerBusy) scripts.add(rackerScript(fetch()));
    yield* until(() => staged);
    staged = false;
    rackerClear = false;
    yield* carry([GATE, WELL], HANG, UP);
    step = 'makeUp';
    yield* lift(STICK + H.threadM, H.liftS);
    loose = { foot: [...foot], up: UP, joints: l.joints, casing: false, spin: carriedSpin };
    carrying = false;
    yield* takeHold(TOP + H.threadM);
    engaged = true;
    stringTop = STICK;
    yield* all(
      tableJoint(true),
      rackerScript(
        (function* () {
          yield* release();
          yield* parkFrom([WELL, GATE]);
        })(),
      ),
    );
    join();
    step = 'pullSlips';
    yield* setSlips(0);
    // One comes forward from the baked rows behind, so there is always one to fetch while drilling.
    restock();
  }
  function restock(): void {
    if (input.job !== null || filled.filter(Boolean).length >= K.restockUnder) return;
    const i = filled.indexOf(false);
    filled[i] = true;
    latches[i] = 1;
  }
  // --- The same by hand ----------------------------------------------------------------
  /** Calls the crew to take hold of the loose pipe at chest height, or as near its pin as hands go. */
  function callPipe(): void {
    if (loose) pipeCall = { at: along(loose.foot, loose.up, Math.max(M.pinM, M.gripM - loose.foot[1])), up: loose.up, hold: true };
  }
  /** Hangs the loose stand in the elevators with its pin at `foot` and the links tilted by `tilt`: that sets the block's height. */
  function hang(foot: V3, tilt: number): void {
    const at = hangAt(foot, tilt);
    linkTilt = tilt;
    quill.snap(at.quillM);
    loose!.foot = foot;
    loose!.up = at.up;
  }
  /** Where the quill is, and which way up a stand hangs, for its pin to be there. */
  function hangAt(foot: V3, tilt: number): { quillM: number; up: V3 } {
    const held = l.standM - C.latchM;
    const z = elevatorAt(0, tilt)[2];
    const dz = z - foot[2];
    const y = foot[1] + Math.sqrt(held * held - foot[0] * foot[0] - dz * dz);
    return { quillM: y - elevatorAt(0, tilt)[1], up: unit([-foot[0], y - foot[1], dz]) };
  }
  /** The pin's way between the well and slot `s`: straight back between the rails, then across. */
  const handPath = (s: Slot): { length: number; at(d: number): [number, number] } => roundedPath([WELL, [0, K.laneZ], [s.foot[0], s.foot[2]]], K.cornerM);
  /** The hands walk the pin of the hanging stand to slot `s` (or back to the well), the links leaning out over the setback. */
  function* walkPin(s: Slot, out: boolean): Script {
    const path = handPath(s);
    callPipe();
    yield* hands((held) => held.pipe);
    yield* go(path.length, M.walkMps, M.rampS, (d) => {
      const m = out ? d : path.length - d;
      const [x, z] = path.at(m);
      const t = smooth(m / path.length);
      // Leaning out before the pin goes across, so the pipe passes behind the top drive's rails.
      hang([x, lerp(STICK + H.threadM, s.foot[1], t) + H.liftM, z], M.giveTilt * smooth(m / -K.laneZ));
      callPipe();
    });
  }
  /** The derrickhand swings the top of a stand between the elevators (0) and its place in the fingers (1). */
  function* swingTop(stand: PipeLength, from: V3, to: V3): Script {
    const at = (): V3 => along(stand.foot, stand.up, l.standM - M.ropeM);
    yield* over(M.ropeS, (t) => (rope = { at: at(), hold: t }));
    yield* over(M.swingS, (t) => {
      stand.up = unit(lerp3(from, to, t));
      rope = { at: at(), hold: 1 };
    });
  }
  function* dropRope(): Script {
    const last = rope;
    if (last) yield* over(M.ropeS, (t) => (rope = { at: last.at, hold: 1 - t }));
    rope = null;
  }
  function* closeElevators(): Script {
    step = 'latch';
    floorSounds.push('elevatorLatch');
    yield* over(H.latchS, (t) => (elevator = t));
  }
  /** The elevators open; whatever hung in them stands by itself. */
  function* openElevators(): Script {
    engaged = false;
    below = 0;
    yield* over(H.latchS, (t) => (elevator = 1 - t));
  }
  /** Sets the loose pipe's pin down in the box at the table. */
  function* stab(): Script {
    step = 'makeUp';
    const from = quill.x;
    yield* over(H.liftS, (t) => {
      quill.snap(from - H.liftM * t);
      loose!.foot = [0, STICK + H.threadM + H.liftM * (1 - t), 0];
      if (pipeCall) callPipe();
    });
    loose!.up = UP;
    pipeCall = null;
  }
  /** The elevators close under the box of the string standing in the slips. */
  function* latchString(): Script {
    if (engaged && below > 0) return;
    if (engaged) {
      yield* landString();
      yield* letGo();
    }
    step = 'up';
    if (linkTilt !== 0) {
      const tilt = linkTilt;
      yield* all(hoistTo(STICK + LINKS_M + H.overPickM), over(H.tiltS * 0.5, (t) => (linkTilt = lerp(tilt, 0, t))));
    }
    yield* hoistTo(STICK + LINKS_M);
    yield* closeElevators();
    engaged = true;
    below = LINKS_M;
  }
  /** From hanging in the elevators to screwed into the top drive: they open, and the quill comes down on it. */
  function* screwIn(top: number): Script {
    if (below === 0) return;
    stringTop = top;
    yield* openElevators();
    yield* all(takeHold(top), over(H.tiltS * 0.5, (t) => (linkTilt = BACK * t)));
    engaged = true;
  }
  function* pullStandByHand(): Script {
    yield* latchString();
    step = 'pullSlips';
    yield* setSlips(0);
    step = 'up';
    yield* hoistTo(TOP + below);
    step = 'setSlips';
    yield* setSlips(1);
    loose = { foot: [0, STICK, 0], up: UP, joints: l.joints, casing: stringCasing, spin: stringSpin };
    stringTop = STICK;
    yield* tableJoint(false);
    const slot = filled.indexOf(false);
    const s = l.slots[slot]!;
    const stand = loose;
    const q0 = quill.x;
    yield* over(H.liftS, (t) => {
      quill.snap(q0 + H.liftM * t);
      stand.foot = [0, STICK + H.threadM + H.liftM * t, 0];
    });
    yield* walkPin(s, true);
    yield* over(H.liftS, (t) => {
      hang([s.foot[0], s.foot[1] + H.liftM * (1 - t), s.foot[2]], M.giveTilt);
      callPipe();
    });
    pipeCall = null;
    // The derrickhand has it before the elevators open.
    leaning = stand;
    loose = null;
    yield* all(
      openElevators(),
      swingTop(stand, stand.up, s.up),
    );
    leaning = null;
    filled[slot] = true;
    scripts.add(dropRope());
    yield* latchString();
  }
  function* addStandByHand(): Script {
    const slot = filled.lastIndexOf(true);
    const s = l.slots[slot]!;
    if (onTopDrive()) yield* letGo();
    else if (engaged) {
      stringTop = STICK;
      yield* openElevators();
    }
    step = 'up';
    // Up to where the elevators meet the stand's top, a little over it, leaning out for it.
    const stand: PipeLength = { foot: [...s.foot], up: s.up, joints: l.joints, casing: false, spin: 0 };
    const { quillM: pick, up: taken } = hangAt(s.foot, M.giveTilt);
    const tilt = linkTilt;
    yield* all(hoistTo(pick), over(H.tiltS, (t) => (linkTilt = lerp(tilt, M.giveTilt, t))));
    filled[slot] = false;
    leaning = stand;
    yield* swingTop(stand, s.up, taken);
    yield* closeElevators();
    leaning = null;
    loose = stand;
    engaged = true;
    below = LINKS_M;
    scripts.add(dropRope());
    yield* over(H.liftS, (t) => hang([s.foot[0], s.foot[1] + H.liftM * t, s.foot[2]], M.giveTilt));
    yield* walkPin(s, false);
    yield* stab();
    stringTop = STICK;
    yield* tableJoint(true);
    join();
    if (input.job === null) yield* screwIn(TOP);
    step = 'pullSlips';
    yield* setSlips(0);
    restock();
  }

  /** Adds a joint from the catwalk to the string in the slips. */
  function* addJoint(casing: boolean): Script {
    const line = pipeLine(l.troughM);
    const lip = line.lip;
    // The elevators meet the pipe where their tilted links put them, C.latchM under the box.
    const pickZ = -LINK_M * Math.sin(H.pickTilt);
    const out = (pickZ - lip[2]) / line.dir[2] + C.latchM;
    const pickY = lip[1] + (out - C.latchM) * line.dir[1];
    const pickQ = pickY - EAR_Y + LINK_M * Math.cos(H.pickTilt);
    const held = JOINT_M - C.latchM;
    yield* letGo();
    step = 'up';
    const tiltFrom = linkTilt;
    yield* all(hoistTo(pickQ + H.overPickM), over(H.tiltS, (t) => (linkTilt = lerp(tiltFrom, H.pickTilt, t))));
    yield* until(() => !troughBusy && inTrough !== null);
    winchOn = byHand;
    yield* push(out, C.pushS);
    yield* hoistTo(pickQ);
    yield* closeElevators();

    // Up it goes: the pin end follows up the trough, then the racker's lower arm walks it in.
    step = 'up';
    loose = { foot: along(lip, line.dir, out - JOINT_M), up: line.dir, joints: 1, casing, spin: 0 };
    inTrough = null;
    winchOn = false;
    const hangQ = STICK + H.threadM + H.liftM + held + LINK_M - EAR_Y;
    /** The links and the pipe's held point with the quill at `q`. */
    const links = (q: number): number => H.pickTilt * (1 - smooth((q - pickQ) / H.plumbM));
    /** Where the pin end is on the trough then, m past the lip (- is still on it). */
    const pinAt = (q: number): number => pinOnTrough(elevatorAt(q, links(q)), lip, line.dir, held);
    let lipQ = pickQ;
    for (let hi = hangQ, i = 0; i < 24; i++) {
      const mid = (lipQ + hi) / 2;
      if (pinAt(mid) < 0) lipQ = mid;
      else hi = mid;
    }
    let sent = false;
    // First with the pin end sliding up the trough; the block stops with it at the lip.
    scripts.add(hoistTo(lipQ));
    while (quill.x !== lipQ) {
      yield;
      const s = pinAt(quill.x);
      if (!byHand && !sent && s > -K.tailFromM) {
        sent = true;
        rackerClear = false;
        tailing = true;
        scripts.add(
          rackerScript(
            all(
              standOff(1),
              over(K.tailReachS, (t) => (tail = t)),
            ),
          ),
        );
      }
      linkTilt = links(quill.x);
      loose.foot = along(lip, line.dir, s);
      const e = elevatorAt(quill.x, linkTilt);
      loose.up = unit([0, e[1] - loose.foot[1], e[2] - loose.foot[2]]);
      skate = s;
      if (byHand) pipeCall = { at: [0, lip[1] + M.pinM, lip[2]], up: UP, hold: false }; // over to where it comes in
    }
    if (byHand) {
      callPipe();
      yield* hands((held) => held.pipe);
    } else yield* rackerScript(grip());
    scripts.add(loadTrough(casing));
    // Then up and in together, the arm holding the pin end back so it never swings.
    const z = new Glide(loose.foot[2], K.tailMps, K.tailEase);
    scripts.add(hoistTo(hangQ));
    while (quill.x !== hangQ || !z.at(0)) {
      yield;
      z.step(0, h);
      linkTilt = links(quill.x);
      const e = elevatorAt(quill.x, linkTilt);
      const dz = z.x - e[2];
      loose.foot = [0, e[1] - Math.sqrt(held * held - dz * dz), z.x];
      loose.up = unit([0, e[1] - loose.foot[1], e[2] - loose.foot[2]]);
      if (byHand) callPipe();
    }
    // Stab it, slide the elevators down off the box and screw in.
    yield* stab();
    yield* over(H.latchS, (s) => (elevator = 1 - s));
    yield* all(takeHold(STICK + H.threadM + JOINT_M), over(H.tiltS, (s) => (linkTilt = BACK * s)));
    engaged = true;
    stringTop = STICK;
    yield* all(
      tableJoint(true),
      byHand ? all() : rackerScript(
        (function* () {
          yield* release();
          yield* over(K.tailReachS, (s) => (tail = 1 - s));
          rackerClear = true;
          yield* standOff(0);
          tailing = false;
        })(),
      ),
    );
    join();
    step = 'pullSlips';
    yield* setSlips(0);
  }
  /** Changes between the drill string and the casing: the one lands out of sight below the table, the other comes up. */
  function* swapString(casing: boolean): Script {
    yield* landString();
    yield* setSlips(0);
    yield* hoistTo(H.landM);
    stringCasing = casing;
    yield* hoistTo(STICK);
    yield* setSlips(1);
  }

  /** What the rig does, over and over. */
  function* rig(): Script {
    for (;;) {
      const job = input.job;
      const casing = job === 'casing';
      // Out of a trip by hand: back onto the top drive.
      if (below > 0 && job !== 'out' && job !== 'in') {
        yield* landString();
        yield* screwIn(STICK);
      }
      if (casing !== stringCasing) {
        if (!troughBusy && inTrough?.casing !== casing && (casing || !drillsWithStands)) scripts.add(loadTrough(casing));
        yield* swapString(casing);
        continue;
      }
      if (job === 'out' && filled.includes(false)) {
        yield* byHand ? pullStandByHand() : pullStand();
      } else if (job === 'in' && (staged || filled.includes(true))) {
        yield* landString();
        yield* byHand ? addStandByHand() : addStand();
        yield* landString();
      } else if (casing) {
        yield* landString();
        yield* addJoint(true);
        yield* landString();
      } else if (owed && input.drilling) {
        step = 'idle';
        yield* landString();
        owed = false;
        if (drillsWithStands) yield* byHand ? addStandByHand() : addStand();
        else yield* addJoint(false);
      } else {
        // Drilling: the pipe follows the sim's down, or comes back up to it.
        step = 'pullSlips';
        yield* setSlips(0);
        step = 'idle';
        if (!byHand && drillsWithStands && !staged && !rackerBusy && filled.includes(true) && input.drilling) scripts.add(rackerScript(fetch()));
        quill.step(owed ? STICK : Math.max(STICK, input.simQuillM), h);
        quillRpm = lerp(quillRpm, input.rpm, 1 - Math.exp(-h * H.rpmEase));
        rotaryTurn();
        yield;
      }
      quillRpm = 0;
    }
  }
  let main = rig();

  /** Everything where it would be with the sim's pipe drilling and the machines idle. */
  function settle(): void {
    scripts.clear();
    main = rig();
    quill.snap(Math.max(STICK, input.simQuillM));
    roughneck.park();
    joint = null;
    if (leaning) filled[filled.indexOf(false)] = true;
    leaning = pipeCall = rope = null;
    slipsCall = tongsCall = winchOn = false;
    reach = torque = below = winched = 0;
    slips = elevator = quillRpm = off = jaw = tail = kicker = 0;
    linkTilt = BACK;
    step = 'idle';
    engaged = true;
    stringCasing = false;
    loose = null;
    foot = [PARK[0], K.parkFootM, PARK[1]];
    up = UP;
    if (carrying) filled[filled.indexOf(false)] = true;
    carrying = staged = rackerBusy = tailing = troughBusy = owed = false;
    rackerClear = true;
    filled.forEach((f, i) => (latches[i] = f ? 1 : 0));
    trough = drillsWithStands ? 0 : l.troughM;
    inTrough = drillsWithStands ? null : { out: C.waitOutM, casing: false };
    skate = WAIT;
    rolling = 1;
  }

  function lengths(): PipeLength[] {
    const out: PipeLength[] = [];
    // The string: from its top down through the table, out of sight.
    const top = engaged && !loose ? quill.x - below : stringTop;
    const joints = Math.ceil((top + 1) / JOINT_M);
    out.push({ foot: [0, top - joints * JOINT_M, 0], up: UP, joints, casing: stringCasing, spin: stringSpin });
    if (carrying) out.push({ foot, up, joints: l.joints, casing: false, spin: carriedSpin });
    else if (loose) out.push(loose);
    if (leaning) out.push(leaning);
    l.slots.forEach((s, i) => {
      if (filled[i]) out.push({ ...s, joints: l.joints, casing: false, spin: 0 });
    });
    if (inTrough) {
      const at = pipeLine(trough);
      const pin = along(at.lip, at.dir, inTrough.out - JOINT_M);
      // Rolling off the rack: across, over the trough's side and down into it.
      const away = 1 - rolling;
      out.push({ foot: [-C.rackM * away, pin[1] + C.rollM * Math.sin(Math.PI * rolling), pin[2]], up: at.dir, joints: 1, casing: inTrough.casing, spin: away * 6 });
    }
    return out;
  }

  /** The racker's grips on the stand it holds, or would hold; the lower one goes to a joint coming in from the V-door. */
  function grips(): { upper: Grip; lower: Grip } {
    const rackJaw = tailing ? 0 : jaw;
    const low = along(foot, up, K.lowGripM);
    const upper: Grip = { at: along(foot, up, l.standM - K.topGripM), up, off: tailing ? 0 : off, jaw: rackJaw, casing: false };
    if (tail > 0) {
      // While the pin end is still down the trough the pipe runs through the open jaws at the lip.
      if (loose) tailAt = { at: along(loose.foot, loose.up, K.tailGripM + Math.max(0, tailLipZ - loose.foot[2])), up: loose.up };
      const to = tailAt ?? { at: low, up };
      return { upper, lower: { at: lerp3(low, to.at, tail), up: unit(lerp3(up, to.up, tail)), off, jaw, casing: loose?.casing ?? false } };
    }
    return { upper, lower: { at: low, up, off, jaw, casing: false } };
  }

  /** What the crew is called to this frame. */
  function called(): FloorWork['crew'] {
    if (!byHand || !input.holding) return { slips: 'off', tongs: false, pipe: null };
    const left = input.drilling && step === 'idle' ? quill.x - STICK : Infinity;
    const W = render.crew.work;
    const near = slipsCall || left < W.gripM;
    return { slips: near ? 'on' : step !== 'idle' || left < W.readyM ? 'by' : 'off', tongs: tongsCall, pipe: pipeCall };
  }
  /** The winch line's hook: just under the box of the joint it pulls up the ramp, or tied back by a mast leg. */
  function winchAt(): V3 | null {
    if (!byHand) return null;
    if (inTrough) {
      const { lip, dir } = pipeLine(trough);
      winchTo = along(lip, dir, inTrough.out - M.winchM);
    }
    return lerp3(M.winchPark as V3, winchTo, smooth(winched));
  }
  let winchTo: V3 = M.winchPark as V3;

  let wasConnection = false;
  let lastSim: number | null = null;
  return {
    step(next, dt, still) {
      input = next;
      handlerSounds = [];
      floorSounds = [];
      // The sim has started another stand: a connection seen, or (at Skip) one that came and went between frames.
      const jumped = lastSim !== null && next.drilling && !next.connection && !wasConnection && next.simQuillM > lastSim + JOINT_M / 2;
      if (lastSim === null && !still) quill.snap(Math.max(STICK, next.simQuillM));
      if ((next.connection && !wasConnection) || jumped) owed = true;
      wasConnection = next.connection;
      lastSim = next.simQuillM;
      if (!next.drilling || next.job) owed = false;
      if (still) settle();
      else {
        const n = Math.max(1, Math.ceil(Math.max(0, dt) / STEP_S));
        for (let i = 0; i < n && dt > 0; i++) {
          h = dt / n;
          roughneck.step(h, joint);
          if (roughneck.sound) floorSounds.push('roughneck');
          main.next();
          winched = approach(winched, winchOn ? 1 : 0, h / M.winchS);
          for (const s of [...scripts]) if (s.next().done) scripts.delete(s);
        }
      }
      return {
        floor: {
          step,
          quill: 'hold',
          onSlips: slips > 0.5,
          newJoint: loose !== null,
          rpm: quillRpm,
          slips,
          reach: input.roughneck ? roughneck.pose.travel : reach,
          torque: input.roughneck ? roughneck.pose.torque : torque,
          roughneck: roughneck.pose,
          tongs: byHand && !input.roughneck,
          elevator,
          crew: called(),
          handsOff: !byHand,
          quillM: quill.x,
          sounds: floorSounds,
        },
        scene: {
          quillM: quill.x,
          pipe: lengths(),
          ...grips(),
          latches,
          trough,
          skate,
          kicker,
          linkTilt: linkTilt === BACK ? null : linkTilt,
          sounds: byHand ? [] : handlerSounds,
          rope,
          winch: winchAt(),
        },
      };
    },
  };
}
