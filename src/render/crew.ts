// The floor crew in the 3D window: two floorhands and the motorhand. This
// decides where each one is, where their feet are and what their hands hold;
// the people drawn from it are rigkit/kitCrew.ts, and low-poly box figures
// built here in code (coveralls with reflective stripes, hard hats, boots)
// stand in until those have loaded. If the well blows out they clear the rig
// (the route and timing come from src/render/blowout.ts).
//
// One job each, in one spot (Kelbo, 21 Dec 2026: fewer moves, and the ones
// left right and glassy smooth). Two hands stand behind their own tong all
// the time and walk it in and out of the pipe; the third stands by the table
// and handles the slips. The tools move with their hands on them, so the
// floor work (pose.ts createFloorWork) waits for `holding`. Where the rig has
// bought the machines the hands stand back: the iron roughneck does the
// tongs' work, and with the pipe handler nobody works at the table.
//
// Never graphic: the figures only stand, work, walk and run. Nobody falls or
// gets hurt on screen (Kelbo, 17 Dec 2026).

import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import tuning from '../data/tuning/render.json';
import { CREW, crewAt, type CrewMember, type Vec3 } from './blowout';
import { angleTo, floorUnder, Gait, type GaitGoal, type Ground } from './gait';
import { Glide, smooth, type FloorWork, type Holding, type PipeCall } from './pose';
import type { PipeScene } from './rigkit/pipework';
import { slipsGrips, TONGS, tongPlace } from './rotary';

const K = tuning.crew;
const W = K.work;
const G = K.gestures;
/** Somewhere between the two, seconds. */
const between = ([from, to]: number[]): number => from! + Math.random() * (to! - from!);
const UP = new THREE.Vector3(0, 1, 0);

/** Where a hand holds something: the middle of the palm, the way the fingers point and the way the palm faces (unit vectors). */
export interface Grip {
  at: THREE.Vector3;
  fingers: THREE.Vector3;
  palm: THREE.Vector3;
}
export const newGrip = (): Grip => ({ at: new THREE.Vector3(), fingers: new THREE.Vector3(0, 0, 1), palm: new THREE.Vector3(0, -1, 0) });

/** What a hand does with nothing to hold (render.json crew.gestures). */
export type Gesture = 'hips' | 'brow' | 'signal';

/** One of the crew this frame: all a body needs to be drawn (rigkit/body.ts, or the box figures). */
export interface BodyPose {
  /** Where they stand and where their feet are. */
  gait: Pick<Gait, 'x' | 'z' | 'vx' | 'vz' | 'heading' | 'forward' | 'cycle' | 'feet'>;
  /** What the left and right hands hold, or held last (they let go of it gently). */
  grips: readonly [Grip, Grip];
  /** 0 hands at their sides, 1 on the grips. */
  hold: number;
  /** Leaning into the work, radians. */
  lean: number;
  /** 0 to 1: elbows in and knees out, as in a ladder's cage. */
  snug?: number;
  /** 0 to 1: how hard they are working at what they hold. */
  effort?: number;
  /** -1 to 1: which leg they rest on while they stand (1 the left). */
  rest?: number;
  /** What each free hand is doing, and how far into it (0 at their side, 1 there). Never at the same time as a hold. */
  gesture?: { is: Gesture; left: number; right: number; t: number };
  /** 0 to 1: how out of breath they are. */
  tired?: number;
  /** The point they are watching. */
  look: THREE.Vector3;
}

/** How far a boot reaches from its ankle toward a wall or an edge that is at `cos` to the way it points, m. */
const bootM = (cos: number): number => (cos > 0 ? 0.21 : -0.05) * cos + 0.05 * Math.sqrt(Math.max(0, 1 - cos * cos)) + 0.01;

/** The rig floor with the rotary table's housing on it: a step up, no foot half over its edge and no toe in its side, nor in the rathole or the mousehole. The tong hands stay down off it (`up` false). */
const floor = (up: boolean): Ground => (x, z, yaw) => {
  const half = tuning.rotary.housingHalf;
  const ax = Math.abs(x);
  const az = Math.abs(z);
  // The way each foot points, outward from the well (cos of the angle to each side's own outward way).
  const outX = Math.sin(yaw) * Math.sign(x);
  const outZ = Math.cos(yaw) * Math.sign(z);
  if (up && ax < half && az < half) {
    return { x: Math.sign(x) * Math.min(ax, half - bootM(outX)), y: tuning.rotary.tableTop, z: Math.sign(z) * Math.min(az, half - bootM(outZ)) };
  }
  // Round the rathole and the mousehole, whose rims stand up out of the floor.
  for (const [hx, hz, r] of K.holes.at as [number, number, number][]) {
    const dx = x - hx;
    const dz = z - hz;
    const d = Math.max(1e-3, Math.hypot(dx, dz));
    const clear = r + bootM(-(dx * Math.sin(yaw) + dz * Math.cos(yaw)) / d);
    if (d < clear) return { x: hx + (dx / d) * clear, y: 0, z: hz + (dz / d) * clear };
  }
  const offX = half + bootM(-outX);
  const offZ = half + bootM(-outZ);
  if (ax < offX && az < offZ) return offX - ax < offZ - az ? { x: Math.sign(x) * offX, y: 0, z } : { x, y: 0, z: Math.sign(z) * offZ };
  return { x, y: 0, z };
};

export const FLOOR = floor(true);

/** Where the slips' hand stands from a pipe they walk (x, z): beside it at the table, so the pipe in the slips is never in their way, then behind it. */
export function besidePipe(at: readonly [number, number, number]): [number, number] {
  const [near, far] = W.pipeRoundM as [number, number];
  const k = smooth((Math.hypot(at[0], at[2]) - near) / (far - near));
  const [ax, az] = W.pipeBeside as [number, number];
  const [bx, bz] = W.pipeFrom as [number, number];
  const turn = Math.atan2(az, ax) * (1 - k) + Math.atan2(bz, bx) * k;
  const out = Math.hypot(ax, az) * (1 - k) + Math.hypot(bx, bz) * k;
  return [Math.cos(turn) * out, Math.sin(turn) * out];
}

/** The way to `goal` from `from`: round any hole in the floor on it, a point just past it to walk by, not over the top. */
export function roundHoles(from: { x: number; z: number }, goal: GaitGoal): GaitGoal {
  const far = Math.hypot(goal.x - from.x, goal.z - from.z);
  if (far < 1e-6) return goal;
  const ux = (goal.x - from.x) / far;
  const uz = (goal.z - from.z) / far;
  for (const [hx, hz, r] of K.holes.at as [number, number, number][]) {
    const clear = r + K.holes.roundM;
    const along = (hx - from.x) * ux + (hz - from.z) * uz;
    // How far to the right of the hole's middle the straight way goes.
    const side = (from.x - hx) * uz - (from.z - hz) * ux;
    if (along <= 0 || along >= far || Math.abs(side) >= clear || Math.hypot(goal.x - hx, goal.z - hz) < clear) continue;
    const by = side < 0 ? -clear : clear;
    return { ...goal, x: hx + uz * by + ux * clear, z: hz - ux * by + uz * clear };
  }
  return goal;
}

/** Facing the well from (x, z), radians. */
const facing = (x: number, z: number): number => Math.atan2(-x, -z);

/** Where a tong's hand stands to work it: behindBarM behind the middle of its crossbar, facing it. */
export function atTong(id: keyof typeof TONGS, reach: number, torque: number): GaitGoal {
  const p = tongPlace(id, reach, torque);
  const ux = Math.cos(p.angle);
  const uz = -Math.sin(p.angle);
  const out = tuning.floorTools.tongHandleM + W.behindBarM;
  return { x: p.x + ux * out, z: p.z + uz * out, heading: Math.atan2(-ux, -uz) };
}

export interface Crew {
  group: THREE.Group;
  /** Where each hand stands now, in the order of CREW: for the blowout to start their routes from, and their shadows. */
  positions(): Vec3[];
  /**
   * Moves the crew. `work` is what the floor is doing (they work the slips
   * and the tongs with it); `blowout` is the crew's escape, if the well is
   * lost. They always move at a person's pace, whatever the game's speed.
   */
  update(dt: number, clock: number, work: FloorWork, blowout: { crew: CrewMember[]; t: number } | null, still: boolean): void;
  /** Which tools the crew has hold of, for the floor work's next frame. */
  holding(): Holding;
  /**
   * Rig v2 only (rigkit/kitCrew.ts): sends the derrickhand up to the monkey
   * board (`aloft`) or back down. `rope` is where on a stand they have their
   * rope, and how firmly (0 to 1), as they pull its top into the fingers or
   * let it out to the elevators.
   */
  board?(aloft: boolean, rope: PipeScene['rope']): void;
  /** Rig v2 only: the derrickhand's way off the rig while they're up the derrick or on the way (null when they aren't). */
  aloft?(): CrewMember | null;
  /** Longlight-coloured hard hats for a Supporter (looks only), or the everyday ones. */
  setSupporter(yes: boolean): void;
  dispose(): void;
}

/** Running from the rig in a blowout: follows the escape's timeline (blowout.ts crewAt), easing off its marks and round its corners. */
export class Runner {
  readonly at = new THREE.Vector3();
  /** Metres run so far, for the stride. */
  metres = 0;
  running = false;
  off = false;
  private readonly glides: [Glide, Glide, Glide];
  private readonly turn: Glide;

  constructor(
    [x, y, z]: Vec3,
    heading: number,
    private readonly ground: Ground = FLOOR,
  ) {
    this.at.set(x, y, z);
    this.glides = [new Glide(x, Infinity, 11), new Glide(y, Infinity, 11), new Glide(z, Infinity, 11)];
    this.turn = new Glide(heading, 6, 11);
  }
  get heading(): number {
    return this.turn.x;
  }
  step(to: { at: Vec3; heading: number; running: boolean; off: boolean }, dt: number): void {
    this.off = to.off;
    this.running = to.running;
    if (!to.running) return;
    const [x, y, z] = to.at;
    const [gx, gy, gz] = this.glides;
    const wasX = gx.x;
    const wasZ = gz.x;
    gx.step(x, dt);
    gz.step(z, dt);
    gy.step(y + (y > -0.25 ? this.ground(gx.x, gz.x, this.heading).y : 0), dt);
    this.at.set(gx.x, gy.x, gz.x);
    const step = Math.hypot(gx.x - wasX, gz.x - wasZ);
    this.metres += step;
    if (step > 1e-4) this.turn.step(this.heading + angleTo(this.heading, to.heading), dt);
  }
}

/** One hand: their body for this frame, and their run once the well is lost. */
export interface Hand extends BodyPose {
  gait: Gait;
  run: Runner | null;
}

/** The figures' own crew, and the hands behind them (for the people drawn over the figures). */
export interface FigureCrew extends Crew {
  hands(): readonly Hand[];
}

/** What a hand remembers between frames. */
interface Worker extends Hand {
  member: CrewMember;
  holdGlide: Glide;
  leanGlide: Glide;
  effortGlide: Glide;
  /** The jolt through them as their tong bites and lets go: a small swing of the back that dies away (radians, and per second). */
  give: number;
  giveV: number;
  lastTorque: number;
  gesture: { is: Gesture; left: number; right: number; t: number };
  hands: [Glide, Glide];
  /** Which hands go on with the gesture, for how much longer, and how long until the next. */
  gestureOn: [boolean, boolean];
  gestureFor: number;
  gestureIn: number;
  tired: number;
  /** They have worked since they last wiped their brow, or signalled the driller. */
  owesWipe: boolean;
  owesSignal: boolean;
  /** How far the slips were in last frame, to feel their weight as they move. */
  lastSlips: number;
  restGlide: Glide;
  /** The leg they are shifting to, and for how much longer. */
  restOn: number;
  restFor: number;
  /** Seconds since the floor last needed them. */
  idleFor: number;
  /** Where their tong's spot was last frame (null away from it), to walk with it instead of after it. */
  last: GaitGoal | null;
  /** Which of the slips' hand's two jobs their hands are on. */
  on: 'slips' | 'pipe';
  /** What they watch when idle, and for how much longer. */
  watch: THREE.Vector3;
  watchFor: number;
}

function createHands(): { hands: Worker[]; update(dt: number, work: FloorWork, blowout: { crew: CrewMember[]; t: number } | null, still: boolean): void; holding(): Holding } {
  const hands = CREW.map((member): Worker => {
    const [x, , z] = member.at;
    return {
      member,
      gait: new Gait(x, z, facing(x, z), floor(member.job === 'slips')),
      grips: [newGrip(), newGrip()],
      hold: 0,
      lean: 0,
      look: new THREE.Vector3(0, 1, 0),
      run: null,
      holdGlide: new Glide(0, 1.5 / W.holdS, 10),
      leanGlide: new Glide(0, 0.7, 7),
      effortGlide: new Glide(0, 3, 9),
      give: 0,
      giveV: 0,
      lastTorque: 0,
      gesture: { is: 'hips', left: 0, right: 0, t: 0 },
      hands: [new Glide(0, G.perS, G.ease), new Glide(0, G.perS, G.ease)],
      gestureOn: [false, false],
      gestureFor: 0,
      gestureIn: between(G.everyS),
      tired: 0,
      owesWipe: false,
      owesSignal: false,
      lastSlips: 0,
      restGlide: new Glide(0, 0.9, 3),
      restOn: 1,
      restFor: Math.random() * 6,
      idleFor: Infinity,
      last: null,
      on: 'slips',
      watch: new THREE.Vector3(0, 1, 0),
      watchFor: 1 + Math.random() * 3,
    };
  });
  let started = false;
  const across = new THREE.Vector3();
  const toward = new THREE.Vector3();
  const up = new THREE.Vector3();

  /** Puts both hands on a tong's crossbar: palms on the back of it, fingers over the top. */
  function gripBar(h: Worker, at: GaitGoal, y: number): void {
    toward.set(Math.sin(at.heading), 0, Math.cos(at.heading));
    across.set(toward.z, 0, -toward.x);
    h.grips.forEach((g, i) => {
      g.fingers.copy(toward).multiplyScalar(0.72).addScaledVector(UP, 0.69);
      g.palm.copy(toward).multiplyScalar(0.69).addScaledVector(UP, -0.72);
      g.at.set(at.x, y, at.z).addScaledVector(toward, W.behindBarM).addScaledVector(across, i === 0 ? W.handsApartM : -W.handsApartM).addScaledVector(g.palm, -0.03);
    });
  }
  /** Puts a hand on each of the slips' two near handles, thumbs up. */
  function gripSlips(h: Worker, t: number): void {
    slipsGrips(t, h.grips[0].at, h.grips[1].at);
    h.grips.forEach((g, i) => {
      g.fingers.set(-1, 0, 0);
      g.palm.set(0, 0, i === 0 ? -1 : 1);
      g.at.addScaledVector(g.palm, -0.016);
    });
  }

  /** Now and then their weight goes to the other leg, or evenly on both. */
  function shiftWeight(h: Worker, busy: boolean, dt: number): void {
    h.restFor -= dt;
    if (h.restFor < 0) {
      h.restFor = between(W.restS);
      h.restOn = Math.random() < 0.3 ? 0 : h.restOn > 0 ? -1 : 1;
    }
    h.rest = h.restGlide.step(busy ? 0 : h.restOn, dt);
  }

  /** Puts both hands round a pipe, from the near side of it, one over the other. */
  function gripPipe(h: Worker, call: PipeCall, heading: number): void {
    toward.set(Math.sin(heading), 0, Math.cos(heading));
    across.set(toward.z, 0, -toward.x);
    h.grips.forEach((g, i) => {
      const side = i === 0 ? 1 : -1;
      g.palm.copy(toward).multiplyScalar(0.6).addScaledVector(across, -0.8 * side);
      g.fingers.copy(toward).multiplyScalar(0.8).addScaledVector(across, 0.6 * side);
      g.at.fromArray(call.at).addScaledVector(up.fromArray(call.up), W.pipeHandsM * side).addScaledVector(g.palm, -W.pipeRadiusM);
    });
  }

  function idleWatch(h: Worker, i: number, dt: number): void {
    h.watchFor -= dt;
    if (h.watchFor > 0) return;
    h.watchFor = between(W.lookS);
    const mate = hands[(i + 1 + Math.floor(Math.random() * 2)) % hands.length]!;
    const choice = Math.random();
    if (choice < 0.45) h.watch.set(0, 0.9, 0); // the pipe in the table
    else if (choice < 0.65) h.watch.set(0, 9, 0); // up at the block
    else if (choice < 0.85) h.watch.set(mate.gait.x, 1.6, mate.gait.z);
    else h.watch.set(tuning.camera.x, tuning.camera.y, tuning.camera.z); // the driller
  }

  /** What their free hands do: the signal to the driller once the slips are out, a wipe of the brow after hard work, hands on hips. `free` is false while they walk or are wanted. */
  function gesture(h: Worker, free: boolean, dt: number): void {
    const g = h.gesture;
    g.t += dt;
    h.gestureFor -= dt;
    h.gestureIn -= dt;
    const start = (is: Gesture, left: boolean, right: boolean, forS: number): void => {
      g.is = is;
      g.t = 0;
      h.gestureOn = [left, right];
      h.gestureFor = forS;
      h.gestureIn = forS + between(G.everyS);
    };
    if (!free || h.gestureFor < 0) h.gestureOn = [false, false];
    const down = h.hands.every((hand, i) => !h.gestureOn[i] && hand.at(0));
    if (free && down && h.gestureFor < 0 && h.hold < 0.004) {
      if (h.owesSignal) {
        h.owesSignal = false;
        start('signal', true, false, G.signalS);
      } else if (hands.some((o) => o.gestureOn[0] || o.gestureOn[1])) {
        // One at a time.
      } else if (h.owesWipe && h.idleFor > W.leaveAfterS) {
        h.owesWipe = false;
        start('brow', false, true, G.browS);
      } else if (h.gestureIn < 0 && !h.owesWipe) {
        const one = Math.random();
        start('hips', one < 0.75, one > 0.25, between(G.hipsS));
      }
    }
    g.left = h.hands[0].step(h.gestureOn[0] ? 1 : 0, dt);
    g.right = h.hands[1].step(h.gestureOn[1] ? 1 : 0, dt);
  }
  /** The back's small swing as the tong bites, or lets go: a spring pushed by the change in torque. */
  function jolt(h: Worker, torque: number, dt: number): void {
    if (dt <= 0) return;
    const push = (torque - h.lastTorque) / dt;
    h.lastTorque = torque;
    for (let t = dt; t > 1e-6; t -= 1 / 120) {
      const s = Math.min(t, 1 / 120);
      h.giveV += (W.giveEase ** 2 * (push * W.giveRad - h.give) - 2 * W.giveDamping * W.giveEase * h.giveV) * s;
      h.give += h.giveV * s;
    }
  }

  let lastQuill = 0;
  const blockMps = new Glide(0, Infinity, 6);

  return {
    hands,
    holding() {
      const has = (h: Worker): boolean => h.hold > 0.97;
      const at = (on: Worker['on']): boolean => hands.every((h) => h.member.job !== 'slips' || (h.on === on && has(h)));
      return { slips: at('slips'), pipe: at('pipe'), tongs: hands.every((h) => h.member.job === 'slips' || has(h)) };
    },
    update(dt, work, blowout, still) {
      const escape = blowout ? crewAt(blowout.t, blowout.crew) : null;
      if (dt > 0) blockMps.step(THREE.MathUtils.clamp((work.quillM - lastQuill) / dt, -3, 3), dt);
      lastQuill = work.quillM;
      hands.forEach((h, i) => {
        const { member: m, gait } = h;
        const job = m.job!;
        if (escape) {
          // They let go and look, then run.
          h.run ??= new Runner([gait.x, FLOOR(gait.x, gait.z, gait.heading).y, gait.z], gait.heading);
          h.run.step(escape[i]!, dt);
          h.hold = h.holdGlide.step(0, dt);
          h.lean = h.leanGlide.step(0, dt);
          gesture(h, false, dt);
          h.look.set(0, 1.5, 0);
          return;
        }
        const spot = (work.handsOff && m.clearAt) || m.at;
        if (h.run || !started) {
          // A new tour: at their spot.
          h.run = null;
          gait.place(spot[0], spot[2], facing(spot[0], spot[2]));
        }
        // The slips' hand walks the pipe's pin end too, when the crew moves pipe by hand.
        const pipe = job === 'slips' && work.crew.slips !== 'on' ? work.crew.pipe : null;
        const call = pipe ? (pipe.hold ? 'on' : 'by') : job === 'slips' ? work.crew.slips : work.crew.tongs ? 'on' : 'off';
        // Hands go from one to the other only once they have let go completely, or they would jump the last bit.
        const wants = pipe ? 'pipe' : 'slips';
        if (h.hold < 0.002) h.on = wants;
        // The tong hands come to their tongs, too, when the slips' hand is called to the table.
        const wanted = call !== 'off' || (work.tongs && work.crew.slips !== 'off');
        h.idleFor = wanted ? 0 : h.idleFor + dt;
        const atWork = h.idleFor < W.leaveAfterS;
        const bar = job === 'slips' ? null : atTong(job, work.reach, work.torque);
        const [slipsX, slipsZ] = W.slipsAt as [number, number];
        const [pipeX, pipeZ] = pipe ? besidePipe(pipe.at) : [0, 0];
        const goal: GaitGoal = pipe
          ? { x: pipe.at[0] + pipeX, z: pipe.at[2] + pipeZ, heading: facing(pipeX, pipeZ) }
          : !atWork ? { x: spot[0], z: spot[2], heading: facing(spot[0], spot[2]) } : (bar ?? { x: slipsX, z: slipsZ, heading: facing(slipsX, slipsZ) });
        if (bar) gripBar(h, bar, TONGS[job as keyof typeof TONGS].y);
        else if (h.on === 'slips') gripSlips(h, work.slips);
        else if (pipe) gripPipe(h, pipe, goal.heading);
        const near = Math.hypot(goal.x - gait.x, goal.z - gait.z) < W.reachM;
        // The slips out and set down, their hand signals the driller. They finish with a gesture before they take hold of anything.
        if (pipe) h.owesSignal = false;
        const signalling = work.step === 'idle' && (h.owesSignal || (h.gestureOn[0] && h.gesture.is === 'signal'));
        const holds = call === 'on' && !signalling && (job !== 'slips' || h.on === wants) && (near || h.hold > 0.5) && h.gesture.left + h.gesture.right < 0.004 ? 1 : 0;
        if (still) {
          // Reduced motion: at their spots, hands at their sides, looking at the work.
          gait.place(goal.x, goal.z, goal.heading);
          h.holdGlide.snap(0);
          h.leanGlide.snap(0);
          h.hold = h.lean = h.effort = h.rest = h.tired = 0;
          for (const g of h.hands) g.snap(0);
          h.gesture.left = h.gesture.right = 0;
          h.look.set(0, 0.9, 0);
          return;
        }
        // Walk with the tong as it moves, not after it.
        if (h.last && atWork && dt > 0) {
          goal.vx = (goal.x - h.last.x) / dt;
          goal.vz = (goal.z - h.last.z) / dt;
        }
        h.last = (bar && atWork) || pipe?.hold ? goal : null;
        // What it takes: a tong is pushed in, hauled back out and leaned on for
        // the torque; the slips are lifted with the legs, the back held up; a hanging pipe is walked.
        const drive = THREE.MathUtils.clamp(((goal.vx ?? 0) * Math.sin(goal.heading) + (goal.vz ?? 0) * Math.cos(goal.heading)) / W.driveMps, -1, 1);
        const lift = dt > 0 ? Math.min(1, (Math.abs(work.slips - h.lastSlips) / dt) * tuning.rotary.moveSeconds) : 0;
        h.lastSlips = work.slips;
        const effort = holds ? (bar ? Math.max(Math.abs(drive), work.torque) : pipe ? Math.abs(drive) : lift) : 0;
        goal.brace = bar ? holds : 0;
        gait.step(goal.vx || goal.vz ? goal : roundHoles(gait, goal), dt);
        h.hold = h.holdGlide.step(holds, dt);
        h.effort = h.effortGlide.step(effort, dt);
        jolt(h, holds && bar ? work.torque : 0, dt);
        // Hands empty, the slips hand leans out of the block's way as it comes down past them, and anyone winded stoops a little.
        const clear = bar || !atWork ? 0 : smooth((W.blockNearM - work.quillM) / W.blockNearM) * smooth(-blockMps.x / W.blockMps);
        const upright = h.tired * W.stoopRad - clear * W.clearRad;
        h.lean = h.leanGlide.step(holds ? (bar ? drive * W.driveRad + work.torque * W.pushRad : pipe ? drive * W.driveRad : -lift * W.driveRad * 0.6) : upright, dt) + h.give;
        // Hard work leaves them short of breath for a while, with a brow to wipe.
        h.tired = effort > 0.3 ? Math.min(1, h.tired + (effort * dt) / W.tiresS) : Math.max(0, h.tired - dt / W.restedS);
        if (effort > 0.3 && h.tired > 0.5) h.owesWipe = true;
        if (!bar && call === 'on' && work.step === 'pullSlips') h.owesSignal = !work.handsOff;
        const standing = gait.speed < 0.1 && Math.hypot(goal.x - gait.x, goal.z - gait.z) < 0.05;
        gesture(h, standing && (!wanted || signalling), dt);
        shiftWeight(h, holds > 0 || gait.speed > 0.1, dt);
        idleWatch(h, i, dt);
        const block = work.quillM + 1;
        if (holds || h.hold > 0.1) h.look.addVectors(h.grips[0].at, h.grips[1].at).multiplyScalar(0.5).lerp(UP, bar ? 0.75 : 0.1);
        // Anyone near work that's going on watches it: the block on its way up, or the table.
        else if (h.gesture.left > 0.1 && h.gesture.is === 'signal') h.look.set(tuning.camera.x, tuning.camera.y, tuning.camera.z);
        // Wiping their brow they look at nothing much.
        else if (h.gesture.right > 0.01 && h.gesture.is === 'brow') h.look.set(gait.x + Math.sin(gait.heading) * 3, 1.3, gait.z + Math.cos(gait.heading) * 3);
        // Nobody takes their eyes off the block while it is moving near them.
        else if (Math.abs(blockMps.x) > W.blockMps && work.quillM < W.blockWatchM) h.look.set(0, block, 0);
        else if (call === 'by' || work.step !== 'idle') h.look.set(0, work.step === 'up' ? block : 1, 0);
        else if (h.watch.y > 5) h.look.set(0, block, 0);
        else h.look.copy(h.watch);
      });
      started = true;
    },
  };
}

/** A box with one colour painted on its vertices, ready to merge. */
function painted(w: number, h: number, d: number, x: number, y: number, z: number, hex: string): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d).translate(x, y, z).toNonIndexed();
  const c = new THREE.Color(hex);
  const n = g.getAttribute('position').count;
  const colours = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) c.toArray(colours, i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return g;
}

interface Figure {
  root: THREE.Group;
  legs: [THREE.Object3D, THREE.Object3D];
  arms: [THREE.Object3D, THREE.Object3D];
  body: THREE.Object3D;
  /** The body geometry and where its hard hat's vertices start (the hat is painted last). */
  bodyGeometry: THREE.BufferGeometry;
  hatFrom: number;
}

export function createCrew(): FigureCrew {
  const group = new THREE.Group();
  group.name = 'crew';
  const owned: { dispose(): void }[] = [];
  const material = new THREE.MeshLambertMaterial({ vertexColors: true });
  owned.push(material);

  const figures: Figure[] = CREW.map((_, i) => {
    const coveralls = K.colours.coveralls[i % K.colours.coveralls.length]!;
    const hat = K.colours.hat[i % K.colours.hat.length]!;
    const stripe = K.colours.stripe;
    // Body: torso with waist and chest stripes, head, hard hat with a brim.
    const bodyParts = [
      painted(0.44, 0.62, 0.26, 0, 1.2, 0, coveralls),
      painted(0.45, 0.05, 0.27, 0, 1.0, 0, stripe),
      painted(0.45, 0.05, 0.27, 0, 1.36, 0, stripe),
      painted(0.2, 0.22, 0.2, 0, 1.62, 0, K.colours.skin),
    ];
    const hatFrom = bodyParts.reduce((n, g) => n + g.getAttribute('position').count, 0);
    // The hard hat and its brim go last, so a Supporter's hat colour can be
    // painted over just these vertices (setSupporter) without a new mesh.
    bodyParts.push(painted(0.24, 0.1, 0.26, 0, 1.77, 0, hat), painted(0.3, 0.025, 0.32, 0, 1.73, 0.02, hat));
    const bodyGeometry = mergeGeometries(bodyParts);
    // A leg hangs from the hip (y 0.9) and an arm from the shoulder (y 1.46).
    const legGeometry = mergeGeometries([painted(0.17, 0.8, 0.2, 0, -0.4, 0, coveralls), painted(0.18, 0.1, 0.28, 0, -0.85, 0.04, K.colours.boots)]);
    const armGeometry = mergeGeometries([painted(0.12, 0.58, 0.14, 0, -0.29, 0, coveralls), painted(0.13, 0.05, 0.15, 0, -0.42, 0, stripe)]);
    owned.push(bodyGeometry, legGeometry, armGeometry);

    const root = new THREE.Group();
    // The upper body bends at the hips (y 0.9), carrying the arms with it.
    bodyGeometry.translate(0, -0.9, 0);
    const body = new THREE.Group();
    body.position.y = 0.9;
    body.add(new THREE.Mesh(bodyGeometry, material));
    const limb = (geometry: THREE.BufferGeometry, x: number, y: number): THREE.Object3D => {
      const pivot = new THREE.Group();
      pivot.position.set(x, y, 0);
      pivot.add(new THREE.Mesh(geometry, material));
      return pivot;
    };
    const legs: [THREE.Object3D, THREE.Object3D] = [limb(legGeometry, -0.11, 0.9), limb(legGeometry, 0.11, 0.9)];
    const arms: [THREE.Object3D, THREE.Object3D] = [limb(armGeometry, -0.29, 0.56), limb(armGeometry, 0.29, 0.56)];
    body.add(...arms);
    root.add(body, ...legs);
    group.add(root);
    return { root, legs, arms, body, bodyGeometry, hatFrom };
  });

  const crew = createHands();

  function draw(f: Figure, h: Hand, clock: number, still: boolean): void {
    const { run, gait } = h;
    if (run?.running || run?.off) {
      const swing = still ? 0 : Math.sin(run.metres * 3) * 0.75;
      f.root.visible = !run.off;
      f.root.position.copy(run.at);
      f.root.rotation.y = run.heading;
      f.body.rotation.x = 0.18;
      f.legs.forEach((l, i) => (l.rotation.x = i === 0 ? swing : -swing));
      f.arms.forEach((a, i) => (a.rotation.x = i === 0 ? -swing : swing));
      return;
    }
    f.root.visible = true;
    const sin = Math.sin(gait.heading);
    const cos = Math.cos(gait.heading);
    f.root.position.set(gait.x, floorUnder(gait.feet), gait.z);
    f.root.rotation.y = gait.heading;
    // The legs point at the feet the gait has planted; the arms swing with them, or go out to the work.
    f.legs.forEach((leg, i) => {
      const foot = gait.feet[i === 0 ? 1 : 0]; // the box figure's first leg is at -x, its right
      const swing = Math.asin(THREE.MathUtils.clamp(((foot.x - gait.x) * sin + (foot.z - gait.z) * cos) / 0.9, -0.9, 0.9));
      leg.rotation.x = -swing;
      f.arms[i]!.rotation.x = swing * 0.9 * (1 - h.hold) - 1.1 * h.hold;
    });
    f.body.rotation.x = h.lean + 0.3 * smooth(h.hold) + (still ? 0 : Math.sin(clock * 0.7 + gait.x) * 0.02);
  }

  return {
    group,
    positions: () => crew.hands.map(({ gait, run }): Vec3 => (run ? [run.at.x, run.at.y, run.at.z] : [gait.x, floorUnder(gait.feet), gait.z])),
    hands: () => crew.hands,
    holding: () => crew.holding(),
    update(dt, clock, work, blowout, still) {
      crew.update(dt, work, blowout, still);
      // Once the people have loaded these figures are off the scene, and only their hands go on working.
      if (group.parent) figures.forEach((f, i) => draw(f, crew.hands[i]!, clock, still));
    },
    setSupporter(yes) {
      const hats = yes ? K.colours.supporterHat : K.colours.hat;
      const c = new THREE.Color();
      figures.forEach((f, i) => {
        c.set(hats[i % hats.length]!);
        const colours = f.bodyGeometry.getAttribute('color') as THREE.BufferAttribute;
        for (let v = f.hatFrom; v < colours.count; v++) colours.setXYZ(v, c.r, c.g, c.b);
        colours.needsUpdate = true;
      });
    },
    dispose() {
      group.removeFromParent();
      for (const o of owned) o.dispose();
    },
  };
}
