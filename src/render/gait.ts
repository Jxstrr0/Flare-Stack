// How one of the crew moves across the floor: a body that glides from spot
// to spot, and two feet that step to keep under it (Kelbo, 21 Dec 2026: the
// crew should look right and glassy smooth, not janky or jumpy).
//
// The first two crews played a recorded walk and slid the figure along, so
// the feet skated and every change of clip was a jolt. Here a foot on the
// ground never moves. When the body leans too far from its feet, one foot
// lifts, swings to where the body will be, and lands. Walking, turning,
// side steps, stepping back, starting and stopping all come out of that one
// rule, at any speed and any frame rate.
//
// Everything that moves is a Glide: it picks up and slows down, and can be
// sent somewhere else halfway without a jump.
//
// Pure: no DOM and no three, so the tests can run it. Lengths in metres,
// angles in radians (0 faces +z, turning toward +x), time in real seconds.
// Numbers are in render.json crew.gait.

import tuning from '../data/tuning/render.json';
import { approach, Glide, smooth, spring, substeps } from './pose';

const G = tuning.crew.gait;

/** The signed short way from angle `from` to angle `to`. */
export function angleTo(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

/** The floor under an ankle: its height, and the nearest place a whole boot turned to `yaw` fits (not half over an edge, nor its toe in one). */
export type Ground = (x: number, z: number, yaw: number) => { x: number; y: number; z: number };
export const FLAT: Ground = (x, z) => ({ x, y: 0, z });

export interface GaitGoal {
  x: number;
  z: number;
  /** Facing once there. */
  heading: number;
  /** Fastest walk, m/s (left out: crew.gait.walkMps). */
  speed?: number;
  /** 0 to 1: feet planted wider and one ahead of the other, to put their weight into something. */
  brace?: number;
  /** How fast the spot itself is moving, m/s: they go along with it, and step for where it will be. */
  vx?: number;
  vz?: number;
}

export interface Foot {
  /** 1 the left foot, -1 the right. */
  readonly side: 1 | -1;
  /** Under the ankle, on the sole. */
  x: number;
  y: number;
  z: number;
  yaw: number;
  /** The height of the ground it stands on, or is stepping between (y without the lift). */
  floor: number;
  /** How far through a step, 0 to 1; null while it stands on the ground. */
  swing: number | null;
  /** Where it lands, and seconds until it does (0 on the ground), so the hips can be ready for it. */
  to: { x: number; y: number; z: number };
  landsIn: number;
  /** Seconds since it landed. */
  since: number;
  /** How big the last step was, 0 to 1 (a shuffle, a full stride). */
  stride: number;
}

/** Where a foot lifts from or lands, and the count of steps there (Gait.cycle). */
interface Mark {
  x: number;
  y: number;
  z: number;
  yaw: number;
  cycle: number;
}

interface FootState extends Foot {
  from: Mark;
  to: Mark;
  seconds: number;
}

/** The gliding body: where it is, how fast, and the point that leads it. */
interface Root {
  x: number;
  z: number;
  vx: number;
  vz: number;
  lx: number;
  lz: number;
  h: number;
  vh: number;
  lh: number;
}

function glideRoot(r: Root, goal: GaitGoal, dt: number): void {
  // The spring trails what it follows by 2 / bodyEase seconds: lead a moving spot by as much.
  const dx = goal.x + (goal.vx ?? 0) * (2 / G.bodyEase) - r.lx;
  const dz = goal.z + (goal.vz ?? 0) * (2 / G.bodyEase) - r.lz;
  const left = Math.hypot(dx, dz);
  // Nobody goes as fast sideways or backwards as ahead (unless the work they hold does).
  const ahead = left > 1e-9 ? (dx * Math.sin(r.h) + dz * Math.cos(r.h)) / left : 1;
  const share = goal.vx || goal.vz ? 1 : G.sideShare + (1 - G.sideShare) * smooth(ahead);
  const go = Math.min(left, (goal.speed ?? G.walkMps) * share * dt);
  if (left > 1e-9) {
    r.lx += (dx / left) * go;
    r.lz += (dz / left) * go;
  }
  // Going some way: face the way they walk, and turn to the work as they arrive.
  const far = Math.hypot(goal.x - r.x, goal.z - r.z);
  const heading = far > G.faceAwayM ? Math.atan2(goal.x - r.x, goal.z - r.z) : goal.heading;
  r.lh += approach(0, angleTo(r.lh, heading), G.turnRadS * dt);
  [r.x, r.vx] = spring(r.x, r.vx, r.lx, G.bodyEase, dt);
  [r.z, r.vz] = spring(r.z, r.vz, r.lz, G.bodyEase, dt);
  [r.h, r.vh] = spring(r.h, r.vh, r.lh, G.turnEase, dt);
}

/** A foot on the ground at the middle of the floor, for whoever puts it somewhere. */
export function newFoot(side: 1 | -1): Foot {
  return { side, x: 0, y: 0, z: 0, yaw: 0, floor: 0, swing: null, to: { x: 0, y: 0, z: 0 }, landsIn: 0, since: 9, stride: 0 };
}

/** The height of the floor under someone: between their two feet. */
export function floorUnder([a, b]: readonly [Foot, Foot]): number {
  return (a.floor + b.floor) / 2;
}

export class Gait {
  readonly feet: [Foot, Foot];
  /** Counts steps: 0.5 for each, left foot first (0 to 0.5 as the left swings), for the arms to swing with. */
  cycle = 0;
  private readonly f: [FootState, FootState];
  /** How braced they stand, 0 to 1. */
  private readonly brace = new Glide(0, 2.5, 8);
  private readonly r: Root = { x: 0, z: 0, vx: 0, vz: 0, lx: 0, lz: 0, h: 0, vh: 0, lh: 0 };
  /** Which foot stepped last. */
  private last = 1;
  /** Standing still at this spot, with nothing to do until they are sent to another (null while they move). */
  private rest: GaitGoal | null = null;

  constructor(
    x: number,
    z: number,
    heading: number,
    private readonly ground: Ground = FLAT,
  ) {
    const mark: Mark = { x, y: 0, z, yaw: heading, cycle: 0 };
    const foot = (side: 1 | -1): FootState => ({ ...newFoot(side), from: { ...mark }, to: { ...mark }, seconds: 1 });
    this.f = [foot(1), foot(-1)];
    this.feet = this.f;
    this.place(x, z, heading);
  }

  get x(): number {
    return this.r.x;
  }
  get z(): number {
    return this.r.z;
  }
  get heading(): number {
    return this.r.h;
  }
  /** Which way they are going, m/s. */
  get vx(): number {
    return this.r.vx;
  }
  get vz(): number {
    return this.r.vz;
  }
  /** Speed over the ground, m/s. */
  get speed(): number {
    return Math.hypot(this.r.vx, this.r.vz);
  }
  /** 1 at a walk, more when they hurry: quicker steps as well as longer ones. */
  private get brisk(): number {
    return Math.max(1, this.speed / G.walkMps);
  }
  /** Speed the way they face, m/s (negative stepping back). */
  get forward(): number {
    return this.r.vx * Math.sin(this.r.h) + this.r.vz * Math.cos(this.r.h);
  }

  /** Stands them here at once, feet together under them (the first frame, reduced motion). */
  place(x: number, z: number, heading: number): void {
    this.rest = null;
    Object.assign(this.r, { x, z, vx: 0, vz: 0, lx: x, lz: z, h: heading, vh: 0, lh: heading });
    // Wherever the feet were doesn't matter.
    for (const f of this.f) f.swing = 1;
    for (const f of this.f) {
      const at = this.home(this.r, f);
      Object.assign(f, at, { floor: at.y, swing: null, landsIn: 0, since: 9, stride: 0 });
    }
  }

  /** Where a foot belongs with the body at `r`: on its own side of the other one, wherever that stands. */
  private home(r: Root, foot: FootState): { x: number; y: number; z: number; yaw: number } {
    const { side } = foot;
    const sin = Math.sin(r.h);
    const cos = Math.cos(r.h);
    const across = side * (G.halfStanceM + G.braceWideM * this.brace.x);
    const along = G.ankleAheadM + side * G.braceStepM * this.brace.x;
    const yaw = r.h + side * G.toeOutRad;
    let x = r.x + across * cos + along * sin;
    let z = r.z - across * sin + along * cos;
    const other = this.f[side === 1 ? 1 : 0];
    // How far a spot is short of its own side of the other foot. One well ahead of the
    // other may cross its line, as in a stride round a corner; level with it, it would go through it.
    const short = (px: number, pz: number): number => {
      const level = Math.abs((px - other.x) * sin + (pz - other.z) * cos) < G.levelM;
      return other.swing === null && level ? G.apartM - ((px - other.x) * cos - (pz - other.z) * sin) * side : 0;
    };
    const over = Math.max(0, short(x, z));
    x += side * over * cos;
    z -= side * over * sin;
    const at = { ...this.ground(x, z, yaw), yaw };
    // Stepping round a hole in the floor may put it across the other foot: wait for that one to move on instead.
    if (short(at.x, at.z) > G.apartM) {
      const { x: hx, y, z: hz, yaw: hyaw } = foot.swing === null ? foot : foot.to;
      return { x: hx, y, z: hz, yaw: hyaw };
    }
    return at;
  }

  /** The body some seconds from now, if nothing changes. */
  private ahead(goal: GaitGoal, seconds: number): Root {
    const r = { ...this.r };
    const n = Math.max(1, Math.ceil(seconds / 0.05));
    const { vx = 0, vz = 0 } = goal;
    const to = { ...goal };
    for (let i = 1; i <= n; i++) {
      to.x = goal.x + (vx * i * seconds) / n;
      to.z = goal.z + (vz * i * seconds) / n;
      glideRoot(r, to, seconds / n);
    }
    return r;
  }

  step(goal: GaitGoal, dt: number): void {
    const at = this.rest;
    if (at && !goal.vx && !goal.vz && goal.x === at.x && goal.z === at.z && goal.heading === at.heading && (goal.brace ?? 0) === (at.brace ?? 0)) return;
    this.rest = null;
    this.brace.step(goal.brace ?? 0, dt);
    substeps(dt, (h) => this.tick(goal, h));
  }

  private tick(goal: GaitGoal, dt: number): void {
    glideRoot(this.r, goal, dt);
    const swinging = this.f.find((f) => f.swing !== null);
    for (const f of this.f) f.since += dt;
    if (swinging) return this.swing(swinging, goal, dt);
    // Both feet down: does one need to catch up with the body?
    if (this.f.some((f) => f.since < G.bothDownS)) return;
    const soon = this.ahead(goal, (G.stepS + G.standS) / this.brisk);
    const going = Math.hypot(soon.x - this.r.x, soon.z - this.r.z) > 0.04 || this.speed > 0.08;
    if (this.f.some((f) => f.since < (going ? G.bothDownS : G.restS))) return;
    let pick: FootState | null = null;
    let most = 0;
    for (const f of this.f) {
      const to = this.home(soon, f);
      const off = Math.hypot(to.x - f.x, to.z - f.z);
      const turn = Math.abs(angleTo(f.yaw, to.yaw));
      let need = Math.max(off / (going ? G.stepOffM : G.settleM), turn / G.stepTurnRad);
      if (need < 1) continue;
      // Take turns; from a stand, the foot on the side they are going leads.
      if (going && f.side === this.last && this.f.every((o) => o.since < 1)) need *= 0.4;
      need += ((to.x - f.x) * Math.cos(f.yaw) - (to.z - f.z) * Math.sin(f.yaw)) * f.side * 2;
      if (need > most || !pick) {
        pick = f;
        most = need;
      }
    }
    if (!pick) {
      const { r } = this;
      const still = !goal.vx && !goal.vz && this.f.every((f) => f.since > 1) && this.speed < 1e-4 && Math.abs(r.vh) < 1e-4;
      if (still && Math.hypot(goal.x - r.x, goal.z - r.z) < 1e-3 && Math.abs(angleTo(r.h, goal.heading)) < 1e-3) this.rest = { ...goal };
      return;
    }
    const to = this.home(soon, pick);
    // The left foot swings through the first half of each count, the right through the second.
    const half = pick.side === 1 ? 0 : 0.5;
    pick.from = { x: pick.x, y: pick.y, z: pick.z, yaw: pick.yaw, cycle: this.cycle };
    pick.to = { ...to, cycle: Math.ceil(this.cycle - half - 1e-6) + half + 0.5 };
    pick.swing = 0;
    pick.stride = Math.min(1, Math.hypot(to.x - pick.x, to.z - pick.z) / G.strideM);
    pick.seconds = (G.stepS / this.brisk) * (Math.abs(to.y - pick.y) > 0.05 ? 1.2 : 1);
    this.last = pick.side;
  }

  private swing(f: FootState, goal: GaitGoal, dt: number): void {
    const t = Math.min(1, f.swing! + dt / f.seconds);
    if (t < 0.55) {
      // Keep aiming for where the body will be halfway through this foot's
      // stand, but never change between the floor and a step in mid air.
      const want = this.home(this.ahead(goal, (1 - t) * f.seconds + G.standS / this.brisk), f);
      if (want.y === f.to.y) {
        const k = 1 - Math.exp(-dt * G.aimEase);
        f.to.x += (want.x - f.to.x) * k;
        f.to.z += (want.z - f.to.z) * k;
        f.to.yaw += angleTo(f.to.yaw, want.yaw) * k;
      }
    }
    const rise = f.to.y - f.from.y;
    // Up a step the foot rises before it goes in over the edge, and down one it's clear of the edge before it drops.
    const s = smooth(rise > 0.05 ? (t - 0.2) / 0.8 : rise < -0.05 ? t / 0.8 : t);
    const climb = smooth(rise > 0 ? t / 0.55 : (t - 0.45) / 0.55);
    const lift = (G.liftM + G.strideLiftM * f.stride + Math.abs(rise) * 0.25) * 16 * t * t * (1 - t) * (1 - t);
    f.x = f.from.x + (f.to.x - f.from.x) * s;
    f.z = f.from.z + (f.to.z - f.from.z) * s;
    f.floor = f.from.y + rise * climb;
    f.y = f.floor + lift;
    f.yaw = f.from.yaw + angleTo(f.from.yaw, f.to.yaw) * s;
    this.cycle = f.from.cycle + (f.to.cycle - f.from.cycle) * t;
    f.swing = t;
    f.landsIn = (1 - t) * f.seconds;
    if (t >= 1) {
      f.swing = null;
      f.since = 0;
    }
  }
}
