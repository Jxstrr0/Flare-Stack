// What the rig floor is doing, worked out from the tour: how high the top
// drive hangs, whether the slips are set and how fast the pipe turns. The 3D
// window draws from this pose; it never changes the tour.
//
// Also here: the small motion helpers the moving parts share, what the floor
// crew's work looks like to the parts that draw it (FloorWork, played by
// src/render/rigkit/pipework.ts), and the cab's shake.
//
// Pure: no DOM and no three, so the tests can run it.

import tuning from '../data/tuning/render.json';
import type { FloorSound } from '../audio/floorsounds';
import { jobDone } from '../sim/crew';
import { RIGS } from '../sim/data';
import { getWell, type TourState } from '../sim/tour';
import type { RoughneckPose } from './roughneckwork';

const FT = 0.3048;

export interface RigPose {
  /** Height of the top drive's quill (where the pipe hangs) above the rig floor, m. */
  quillM: number;
  /** The slips hold the pipe in the rotary table (connections, trips). */
  slips: boolean;
  /** Pipe turning speed, rpm (negative while breaking out a connection). */
  rpm: number;
  /** Height of the quill at the top of its travel, m (one stand above the table). */
  topM: number;
}

const r = tuning.rig;

/** 0 to 1 within a stretch of `p` from `a` to `b`. */
const span = (p: number, a: number, b: number): number => Math.min(1, Math.max(0, (p - a) / (b - a)));
export const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Eases in and out, so the top drive starts and stops gently. */
export const ease = (t: number): number => t * t * (3 - 2 * t);
/** Eases in and out with no jolt at either end (minimum jerk: how people move what they carry). */
export const smooth = (t: number): number => {
  const u = clamp01(t);
  return u * u * u * (u * (u * 6 - 15) + 10);
};
/** Moves `x` toward `want` by at most `step`. */
export function approach(x: number, want: number, step: number): number {
  return want > x ? Math.min(want, x + step) : Math.max(want, x - step);
}

/** The longest step of the motion's own clock: a slow frame is worked out as several. */
const SUBSTEP_S = 1 / 120;

/** Runs `f` over `dt` in short even steps, so 30 and 60 frames a second move alike. */
export function substeps(dt: number, f: (h: number) => void): void {
  if (dt <= 0) return;
  const n = Math.ceil(dt / SUBSTEP_S);
  for (let i = 0; i < n; i++) f(dt / n);
}

/** A critically damped spring: `x` moving at `v`, drawn to `to` for `dt` seconds; `ease` is how tight. Gives the new x and v. */
export function spring(x: number, v: number, to: number, ease: number, dt: number): [number, number] {
  const e = Math.exp(-ease * dt);
  const d = x - to;
  const j = (v + ease * d) * dt;
  return [to + (d + j) * e, (v - ease * j) * e];
}

/**
 * A number that glides to its goal: never faster than `rate` a second, and
 * eased at both ends by a critically damped spring (`ease` is how tight).
 */
export class Glide {
  v = 0;
  private lead: number;
  constructor(
    public x: number,
    private readonly rate: number,
    private readonly ease: number,
  ) {
    this.lead = x;
  }
  step(goal: number, dt: number, rate = this.rate): number {
    substeps(dt, (h) => {
      this.lead = approach(this.lead, goal, rate * h);
      [this.x, this.v] = spring(this.x, this.v, this.lead, this.ease, h);
    });
    return this.x;
  }
  /** It has got to `goal`, or so near that nobody could tell. */
  at(goal: number): boolean {
    if (Math.abs(this.x - goal) > 0.004) return false;
    this.snap(goal);
    return true;
  }
  snap(x: number): void {
    this.x = this.lead = x;
    this.v = 0;
  }
}

/** The top drive on screen is still on its way to the sim's (more than 0.3 m short of it). */
function isCatchingUp(simQuillM: number, shownM: number): boolean {
  return shownM < simQuillM - 0.3;
}

/**
 * The pose the 3D window draws while its top drive (`shownM`) catches up
 * with the sim's: still rising to the top, it isn't turning yet.
 */
export function shownPose(pose: RigPose, shownM: number): RigPose {
  return { ...pose, quillM: shownM, rpm: isCatchingUp(pose.quillM, shownM) ? 0 : pose.rpm };
}

/**
 * The rig floor's pose for a tour. On trips and casing runs the pipe work
 * (src/render/rigkit/pipework.ts) moves the top drive stand after stand, so
 * here it waits at the table.
 */
export function rigPose(state: TourState): RigPose {
  const well = getWell(state.wellId);
  const rig = RIGS[well.rig];
  const standM = rig.standFt * FT;
  const low = r.stickUp;
  const high = r.stickUp + standM;
  // How much of the current stand is drilled down: the quill rides from the
  // top of its travel down to the table as the stand goes in.
  const left = Math.min(rig.standFt, Math.max(0, state.nextConnectionFt - state.holeDepthFt));
  const quillDrilling = low + (left / rig.standFt) * standM;

  switch (state.mode) {
    case 'connection': {
      // A connection, in order: set the slips, break out and spin off, run
      // the top drive up the derrick, latch the new joint, stab and make up,
      // pull the slips.
      const p = jobDone(state);
      const up = ease(span(p, 0.25, 0.6));
      return {
        quillM: low + (high - low) * up,
        slips: p < 0.92,
        rpm: p >= 0.15 && p < 0.25 ? -30 : p >= 0.8 && p < 0.9 ? 40 : 0,
        topM: high,
      };
    }
    case 'trip':
    case 'casing':
      return { quillM: low, slips: true, rpm: 0, topM: high };
    default:
      return { quillM: quillDrilling, slips: false, rpm: state.live.rpm, topM: high };
  }
}

// --- The floor crew's work ---------------------------------------------------
// What pipework.ts plays and the crew (crew.ts) and the tools (rotary.ts,
// roughneck.ts, hoist.ts) draw. The sim is through a routine connection in
// under a second, so the window plays the steps at a believable pace and
// lets the sim run ahead.
//
// The tools only move with hands on them (Kelbo, 21 Dec 2026: the crew must
// look right): a step that moves the slips or the tongs waits until the crew
// says it has hold (Holding), though never longer than waitS. With Fast or
// Skip on the crew stands by, tools parked: at that pace nobody could work
// them, and trying to was what looked jumpy.

export type FloorStep = 'idle' | 'setSlips' | 'breakOut' | 'up' | 'latch' | 'makeUp' | 'pullSlips';

/** What has the hands on it: the slips, both tongs, and a pipe the crew walks. */
export interface Holding {
  slips: boolean;
  tongs: boolean;
  pipe: boolean;
}

/** What the slips' hand is asked for: nothing, to stand by at the table, or to take hold. */
export type SlipsCall = 'off' | 'by' | 'on';

/** A pipe the crew walks: where on it their hands go, which way it runs up, and whether to take hold yet. */
export interface PipeCall {
  at: [number, number, number];
  up: [number, number, number];
  hold: boolean;
}

/** What the window draws and does this frame. */
export interface FloorWork {
  step: FloorStep;
  /** The slips carry the pipe: only the stump stands in the table, or the new stand hangs over it. */
  onSlips: boolean;
  /** Turn the pipe at this many rpm instead of the pose's (null: the pose's). */
  rpm: number | null;
  /** The slips: 0 standing on the table, 1 seated in the bowl. */
  slips: number;
  /** The tongs or roughneck: 0 parked, 1 at the pipe (eased). */
  reach: number;
  /** How far the tongs have turned the joint for torque, 0 to 1 (eased). */
  torque: number;
  /** The hand tongs do this rig's make-up (no iron roughneck, no pipe handler). */
  tongs: boolean;
  /** Every part of the iron roughneck (roughneckwork.ts); reach and torque follow it where it does the work. */
  roughneck: RoughneckPose;
  /** The elevators: 0 tilted back clear of the pipe, 1 latched round the stand. */
  elevator: number;
  /** What the crew should be doing: their hand on the slips, and on the tongs. */
  crew: { slips: SlipsCall; tongs: boolean; pipe: PipeCall | null };
  /** The pipe handler works the pipe: everyone keeps clear of it. */
  handsOff: boolean;
  /** How high the top drive is over the floor, for the crew to watch, m. */
  quillM: number;
  /** Sounds that start this frame. */
  sounds: FloorSound[];
}

// --- Cab shake ---------------------------------------------------------------
// The doghouse sits on the rig floor, so it feels the work: a rattle while the
// top drive strains near its torque limit, a jolt when it stalls or the torque
// spikes, and a thump when the slips drop into the table. The view nudges by
// a fraction of a degree (render.json shake); rig.ts turns it off with reduced
// motion or the Settings switch, but still reports the jolts so the phone can
// buzz (src/audio/haptics.ts).

/** A moment the doghouse feels: the top drive stalling, a torque spike, the slips set. */
export type Jolt = 'stall' | 'torque' | 'slips' | 'bop';

export interface ShakeInput {
  /** The top drive's torque over its limit (floorsounds.ts torqueShare). */
  share: number;
  stalled: boolean;
  /** The slips went in this frame (as drawn by the rotary table). */
  slipsSet: boolean;
  /** How hard a kick is felt, 0 to 1 (floorsounds.ts kickFeel). */
  kick?: number;
  /** How hard a blowout shakes the rig, 0 to 1 (rig.ts, from the spray and the fire). */
  blowout?: number;
  /** How hard the bit chatters past the rock's sweet spot, 0 to 1 (floorsounds.ts chatterFeel). */
  chatter?: number;
  /** The well was shut in this frame. */
  shutIn?: boolean;
}

export interface ShakeView {
  /** How far to tip the view, degrees (+ up, + right). 0 with the shake off. */
  pitchDeg: number;
  yawDeg: number;
  /** What the doghouse felt this frame, for a buzz and a rattle; null most frames. */
  jolt: Jolt | null;
}

export interface CabShake {
  /** One drawn frame of `dt` real seconds. With `on` false the view stays put, but jolts still come back. */
  step(input: ShakeInput, dt: number, on: boolean): ShakeView;
}

export function createCabShake(): CabShake {
  const s = tuning.shake;
  let clock = 0;
  /** The jolt's leftover energy, 0 to 1, fading over decayS. */
  let energy = 0;
  /** Seconds since the slips last went in (Infinity before the first time). */
  let sinceSlips = Infinity;
  /** Seconds since the BOP last slammed shut. */
  let sinceBop = Infinity;
  let wasStalled = false;
  /** A torque spike jolts once, then waits for the torque to ease below rattleFrom (no buzz storm while it hovers). */
  let spikeArmed = true;
  return {
    step(input, dt, on) {
      clock += dt;
      sinceSlips += dt;
      sinceBop += dt;
      energy *= Math.exp(-dt / s.decayS);
      let jolt: Jolt | null = null;
      if (input.shutIn) jolt = 'bop';
      else if (input.stalled && !wasStalled) jolt = 'stall';
      else if (spikeArmed && input.share >= s.spikeShare) jolt = 'torque';
      else if (input.slipsSet) jolt = 'slips';
      wasStalled = input.stalled;
      if (input.share >= s.spikeShare) spikeArmed = false;
      else if (input.share < s.rattleFrom) spikeArmed = true;
      if (jolt === 'bop') sinceBop = 0;
      if (jolt === 'slips') sinceSlips = 0;
      else if (jolt) energy = Math.max(energy, s.kick[jolt]);
      if (!on) return { pitchDeg: 0, yawDeg: 0, jolt };
      // The rattle: steady while the torque runs past rattleFrom of the limit.
      // (The torque is 0 unless the pipe turns or strains against a stall.)
      const strain = span(input.share, s.rattleFrom, 1);
      const amp = energy * s.kickDeg + strain * s.rattleDeg + (input.kick ?? 0) * s.rumbleDeg + (input.chatter ?? 0) * s.chatterDeg + (input.blowout ?? 0) * s.blowoutDeg;
      // Two unrelated tones per axis, so the shake never looks like a loop.
      const wave = (a: number, b: number, phase: number): number =>
        0.6 * Math.sin(clock * 2 * Math.PI * a + phase) + 0.4 * Math.sin(clock * 2 * Math.PI * b + 2 * phase);
      // The thump: one dip and back over thumpS.
      const thump = sinceSlips < s.thumpS ? -s.thumpDeg * Math.sin((Math.PI * sinceSlips) / s.thumpS) : 0;
      // The push: the BOP slams shut and the view lunges down and settles back.
      const push = sinceBop < s.pushS ? -s.pushDeg * Math.sin((Math.PI * sinceBop) / s.pushS) : 0;
      return {
        pitchDeg: amp * wave(s.hz[0]!, s.hz[1]!, 0) + thump + push,
        yawDeg: amp * s.yawShare * wave(s.hz[1]!, s.hz[2]!, 1.3),
        jolt,
      };
    },
  };
}
