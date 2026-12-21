// What the rig floor is doing, worked out from the tour: how high the top
// drive hangs, whether the slips are set, whether a new joint is hanging in
// the derrick and how fast the pipe turns. The 3D window draws this pose; it
// never changes the tour.
//
// It also plays the floor crew's work at a connection (createFloorWork, at
// the end).
//
// Pure: no DOM and no three, so the tests can run it.

import tuning from '../data/tuning/render.json';
import type { FloorSound } from '../audio/floorsounds';
import { jobDone } from '../sim/crew';
import { RIGS } from '../sim/data';
import { getWell, type TourState } from '../sim/tour';
import { createRoughneckJob, type RoughneckPose } from './roughneckwork';

const FT = 0.3048;

export interface RigPose {
  /** Height of the top drive's quill (where the pipe hangs) above the rig floor, m. */
  quillM: number;
  /** The slips hold the pipe in the rotary table (connections, trips). */
  slips: boolean;
  /** A new joint hangs between the top drive and the pipe in the table. */
  newJoint: boolean;
  /** Pipe turning speed, rpm (negative while breaking out a connection). */
  rpm: number;
  /** Pumps running, gpm. */
  gpm: number;
  /** Height of the quill at the top of its travel, m (one stand above the table). */
  topM: number;
  /** Seconds for one stand up the derrick and back down while tripping. */
  cycleS: number;
}

const r = tuning.rig;

/** 0 to 1 within a stretch of `p` from `a` to `b`. */
const span = (p: number, a: number, b: number): number => Math.min(1, Math.max(0, (p - a) / (b - a)));
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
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

/** On a trip the slips are set while the top drive is in the bottom 8% of its travel. */
const TRIP_SLIPS_H = 0.08;

/** The top drive on screen is still on its way to the sim's (more than 0.3 m short of it). */
export function isCatchingUp(simQuillM: number, shownM: number): boolean {
  return shownM < simQuillM - 0.3;
}

/**
 * Real seconds for one stand up the derrick and back down while tripping:
 * longer stands take longer, so the top drive moves at the same speed on a
 * single's 31 ft stand as on a triple's 93 ft one. With the easing, its top
 * speed is 3 x stand length / cycle, which tripSecondsPerMetre keeps near
 * topDriveMps.
 */
export function tripCycleSeconds(standFt: number): number {
  return standFt * FT * r.tripSecondsPerMetre;
}

/**
 * Moves the top drive shown on screen towards where the sim puts it, never
 * faster than `maxMps`. The game clock runs 60 to 240 times real time, so a
 * routine connection is over in under a second; drawn as is, the top drive
 * would leap up the mast. The view catches up at a believable speed instead.
 */
export function followQuill(shownM: number, wantM: number, dt: number, maxMps: number = r.topDriveMps): number {
  const step = Math.max(0, dt) * maxMps;
  return shownM + Math.max(-step, Math.min(step, wantM - shownM));
}

/**
 * The pose the 3D window draws while its top drive (`shownM`) catches up
 * with the sim's: still rising to the top, it isn't turning yet. The slips
 * and the new joint go by the floor crew's work (createFloorWork below).
 */
export function shownPose(pose: RigPose, shownM: number): RigPose & { catchingUp: boolean } {
  const catchingUp = isCatchingUp(pose.quillM, shownM);
  return {
    ...pose,
    quillM: shownM,
    rpm: catchingUp ? 0 : pose.rpm,
    catchingUp,
  };
}

/**
 * The rig floor's pose for a tour. `realSeconds` is the
 * floor work's trip clock (FloorWorker.tripS), used only for trips and
 * casing runs, where the crew works stand after stand faster than the game
 * shows them one by one.
 */
export function rigPose(state: TourState, realSeconds: number): RigPose {
  const well = getWell(state.wellId);
  const rig = RIGS[well.rig];
  const standM = rig.standFt * FT;
  const low = r.stickUp;
  const high = r.stickUp + standM;
  // How much of the current stand is drilled down: the quill rides from the
  // top of its travel down to the table as the stand goes in.
  const left = Math.min(rig.standFt, Math.max(0, state.nextConnectionFt - state.holeDepthFt));
  const quillDrilling = low + (left / rig.standFt) * standM;
  const live = { rpm: state.live.rpm, gpm: state.live.gpm };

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
        newJoint: p >= 0.6,
        rpm: p >= 0.15 && p < 0.25 ? -30 : p >= 0.8 && p < 0.9 ? 40 : 0,
        gpm: 0,
        topM: high,
        cycleS: tripCycleSeconds(rig.standFt),
      };
    }
    case 'trip':
    case 'casing': {
      // Stand after stand: up the derrick and back down, slips set at the bottom.
      const cycle = tripCycleSeconds(rig.standFt);
      const p = (((realSeconds % cycle) + cycle) % cycle) / cycle;
      const h = p < 0.5 ? ease(p / 0.5) : ease(1 - (p - 0.5) / 0.5);
      return { quillM: low + (high - low) * h, slips: h < TRIP_SLIPS_H, newJoint: false, rpm: 0, gpm: 0, topM: high, cycleS: cycle };
    }
    default:
      return { quillM: quillDrilling, slips: false, newJoint: false, rpm: live.rpm, gpm: live.gpm, topM: high, cycleS: tripCycleSeconds(rig.standFt) };
  }
}

// --- The floor crew at a connection ----------------------------------------
// The slips go in, the top drive breaks out of the pipe and climbs the
// derrick, its elevators latch the new stand, the tongs (or the iron
// roughneck, where the rig has one) come in at the table to spin the joint
// up and torque it, and the slips come out. On a trip or a casing run the
// top drive waits at the table with each stand while the crew does the same.
//
// The sim is through a routine connection in under a second, so, like the
// top drive above, the window plays the steps at a believable pace and lets
// the sim run ahead. Each frame this works out which step the floor is on,
// where the slips and the tongs are, and what it needs from the crew.
//
// The tools only move with hands on them (Kelbo, 21 Dec 2026: the crew must
// look right): a step that moves the slips or the tongs waits until the crew
// says it has hold (crew.ts holding), though never longer than waitS. With
// Fast or Skip on the block runs and the crew stands by, tools parked: at
// that pace nobody could work them, and trying to was what looked jumpy.
// The tools are drawn in rotary.ts. Times are in render.json `floorTools`.

const F = tuning.floorTools;
const W = tuning.crew.work;

export type FloorStep = 'idle' | 'setSlips' | 'breakOut' | 'up' | 'latch' | 'makeUp' | 'pullSlips';

/** What has the hands on a tool: the slips, and both tongs. */
export interface Holding {
  slips: boolean;
  tongs: boolean;
}

/** What the window knows this frame, before it moves the top drive. */
export interface FloorWorkInput {
  /** The tour is in a connection, or the shown top drive is still catching up after one. */
  connection: boolean;
  /** The tour is drilling, in a connection or flow checking: a connection on screen may carry on. */
  drilling: boolean;
  /** The tour is tripping or running casing (stand after stand). */
  tripping: boolean;
  /** The top drive on screen is at the table (within reach of the tongs). */
  atTable: boolean;
  /** The top drive on screen has caught up with the sim's. */
  caughtUp: boolean;
  /** Metres of this stand still to drill down on screen (Infinity when not drilling), so the slips are in hand in time. */
  leftM: number;
  /** Seconds per trip stand (the pose's cycleS). */
  cycleS: number;
  /** The rig has the iron roughneck: it makes the joint up instead of the hand tongs. */
  roughneck: boolean;
  /** The rig has the pipe handler: the slips and the make-up are the machines', and nobody is at the table. */
  handsOff: boolean;
  /** Fast or Skip is on. */
  hurry: boolean;
  /** What the crew had hold of last frame. */
  holding: Holding;
}

/** What the slips' hand is asked for: nothing, to stand by at the table, or to take hold. */
export type SlipsCall = 'off' | 'by' | 'on';

/** What the window draws and does this frame. */
export interface FloorWork {
  step: FloorStep;
  /**
   * What the top drive on screen does: go where the sim's is, stay where it
   * is while the crew works, or finish drilling this stand down to the table
   * first (the sim is already on the next one).
   */
  quill: 'follow' | 'hold' | 'lower';
  /** The slips carry the pipe: only the stump stands in the table, or the new stand hangs over it. */
  onSlips: boolean;
  /** The new stand hangs from the elevators. */
  newJoint: boolean;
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
  crew: { slips: SlipsCall; tongs: boolean };
  /** Sounds that start this frame. */
  sounds: FloorSound[];
}

export interface FloorWorker {
  /** Each frame: what to draw, `dt` real seconds after the last. With reduced motion nothing moves. */
  step(input: FloorWorkInput, dt: number, still: boolean): FloorWork;
  /** Seconds into the trip on screen (it waits at the table for the crew): the clock for rigPose and the racker. */
  readonly tripS: number;
}

export function createFloorWork(): FloorWorker {
  let step: FloorStep = 'idle';
  let t = 0; // seconds into the step (or into the part of the make-up it's on)
  let waited = 0; // seconds waiting for hands
  let part = 0; // the make-up: 0 in, 1 spin, 2 torque, 3 let off, 4 out
  let onTrip = false;
  let tripS = 0;
  let wasTripping = false;
  let owed = false; // the sim has started a connection the window hasn't
  // Where the tools are, 0 to 1: they only ever slide between, whatever the step.
  const slips = new Glide(0, 1 / tuning.rotary.moveSeconds, F.toolEase);
  const reach = new Glide(0, 1 / F.swingS, F.toolEase);
  const torque = new Glide(0, 1 / F.torqueS, F.toolEase);
  const roughneck = createRoughneckJob();
  let elevator = 0;

  function go(next: FloorStep): void {
    step = next;
    t = 0;
    waited = 0;
    part = 0;
  }

  return {
    get tripS() {
      return tripS;
    },
    step(input, dt, still) {
      const sounds: FloorSound[] = [];
      const byHand = !input.roughneck && !input.handsOff;
      const frame = (rpm: number | null): FloorWork => {
        const working = step !== 'idle';
        const onSlips = working && step !== 'setSlips';
        // Hands on the slips from just before they go in until they are
        // seated, and again from when the tongs start back out.
        const near = (m: number): boolean => step === 'idle' && !input.hurry && (owed || input.leftM < m);
        const slipsOn = step === 'setSlips' || step === 'pullSlips' || (step === 'makeUp' && part === 4) || (step === 'idle' && slips.x > 0) || near(W.gripM);
        // On a trip they stay at the table for the next stand.
        const slipsBy = ((working || input.tripping) && !(input.hurry && slips.x === 0)) || near(W.readyM);
        return {
          step,
          quill: step === 'up' ? 'follow' : (step === 'setSlips' && !input.atTable) || owed ? 'lower' : working ? 'hold' : 'follow',
          onSlips,
          newJoint: !onTrip && (step === 'latch' || step === 'makeUp' || step === 'pullSlips'),
          rpm,
          slips: slips.x,
          reach: input.roughneck ? roughneck.pose.travel : reach.x,
          torque: input.roughneck ? roughneck.pose.torque : torque.x,
          roughneck: roughneck.pose,
          tongs: byHand,
          elevator,
          crew: {
            slips: input.handsOff ? 'off' : slipsOn ? 'on' : slipsBy ? 'by' : 'off',
            tongs: byHand && (reach.x > 0 || step === 'latch' || (step === 'makeUp' && part < 4) || (onTrip && step === 'setSlips')),
          },
          sounds,
        };
      };
      if (still) {
        // Reduced motion: the tools stay parked and nothing is held back.
        go('idle');
        owed = false;
        reach.snap(0);
        torque.snap(0);
        roughneck.park();
        elevator = 0;
        slips.snap(input.connection || input.tripping ? 1 : 0);
        tripS = 0;
        return { ...frame(null), crew: { slips: 'off', tongs: false } };
      }
      dt = Math.max(0, dt);
      t += dt;
      /** A tool may move: hands on it (or a machine's), or they have been waited for long enough. */
      const ready = (hands: boolean): boolean => {
        if (hands || input.handsOff) return true;
        waited += dt;
        return waited > F.waitS;
      };
      /** Draws the slips out of the table; true once they are out. */
      const drawSlips = (): boolean => {
        if (!ready(input.holding.slips)) return false;
        if (slips.x === 1) sounds.push('slipsPull');
        slips.step(0, dt);
        return slips.at(0);
      };

      // --- Start, or drop, the work --------------------------------------------
      if (input.tripping && !wasTripping) tripS = 0;
      owed = (owed || input.connection) && input.drilling && step === 'idle';
      if (step === 'idle') {
        if (input.tripping) {
          // Each time the elevators are down at the table: the crew's turn.
          const stands = Math.floor(tripS / input.cycleS);
          const next = tripS + dt;
          if (!wasTripping || Math.floor(next / input.cycleS) > stands) {
            tripS = wasTripping ? (stands + 1) * input.cycleS : 0;
            onTrip = true;
            go('setSlips');
          } else tripS = next;
        } else if (owed && input.atTable) {
          owed = false;
          onTrip = false;
          // Hurrying, the top drive turns straight round.
          go(input.hurry ? 'up' : 'setSlips');
        }
      } else if (onTrip ? !input.tripping : !input.drilling) {
        // Shut in, or a new job: the work stops where it is, and the crew puts the tools away.
        go('idle');
      }
      wasTripping = input.tripping;

      // --- The steps, in order --------------------------------------------------
      let rpm: number | null = null;
      let reaching = false;
      let torquing = false;
      if (step === 'setSlips') {
        rpm = 0;
        if (slips.at(1)) {
          go(onTrip ? 'makeUp' : 'breakOut');
          if (onTrip && !input.roughneck) sounds.push('spinner');
        } else if (input.atTable && ready(input.holding.slips)) {
          if (slips.x === 0) sounds.push('slipsSet');
          slips.step(1, dt);
        }
      }
      if (step === 'breakOut') {
        // The top drive's own wrench breaks it out of the pipe, then spins out.
        rpm = F.breakOutRpm;
        if (t >= F.breakOutS) go('up');
      }
      if (step === 'up') {
        rpm = 0;
        if (input.caughtUp) {
          if (input.hurry && slips.x === 0) go('idle');
          else {
            go('latch');
            sounds.push('elevatorLatch');
          }
        }
      }
      if (step === 'latch') {
        rpm = 0;
        if (t >= F.latchS) {
          go('makeUp');
          if (!input.roughneck) sounds.push('spinner');
        }
      }
      if (step === 'makeUp' && input.roughneck) {
        // The machine works through its own steps: spin, bite, pull, home.
        if (roughneck.done) go('pullSlips');
        else if (roughneck.leaving) part = 4;
      } else if (step === 'makeUp') {
        rpm = 0;
        // With the pipe handler and no roughneck the top drive makes it up itself.
        const tool = !input.handsOff;
        reaching = part < 4 && tool && ready(!byHand || input.holding.tongs);
        torquing = part === 2 && tool;
        const next = (): void => {
          part++;
          t = 0;
        };
        if (part === 0) {
          if (!tool || reach.at(1)) next();
        } else if (part === 1) {
          rpm = F.spinRpm;
          if (t >= F.spinS) {
            next();
            // The hand tongs bite and break the joint tight as the torque starts.
            if (byHand) sounds.push('tongBreak');
          }
        } else if (part === 2) {
          if (torque.at(1)) next();
        } else if (part === 3) {
          if (torque.at(0)) next();
        } else if (reach.at(0)) go('pullSlips');
      }
      if (step === 'pullSlips') {
        rpm = 0;
        if (drawSlips()) {
          go('idle');
          rpm = null;
          if (onTrip) tripS += 1e-6; // past the mark, so this stand isn't worked twice
        }
      }
      const joint = roughneck.step(dt, step === 'makeUp' && input.roughneck ? 'make' : null);
      if (roughneck.sound) sounds.push('roughneck');
      if (step === 'makeUp' && input.roughneck) rpm = joint.rpm;
      // Work dropped halfway: the slips come back out, by hand as ever.
      if (step === 'idle' && slips.x > 0) drawSlips();
      // Parked, the tongs need no hands: they hang on their lines.
      if (reaching) reach.step(1, dt, 1 / F.swingS);
      else if (!(step === 'makeUp' && part < 4) && torque.x < 0.05) {
        reach.step(0, dt, 1 / F.swingS);
        reach.at(0);
      }
      torque.step(torquing ? 1 : 0, dt, 1 / (!torquing ? F.letOffS : F.torqueS));
      if (!torquing) torque.at(0);
      // The elevators: on a connection they swing in at the top to take the
      // new stand, and lean back once it is made up; otherwise they hang back
      // clear of the pipe (on a trip too: drawn straight down at the table
      // they would sink into the floor).
      elevator = approach(elevator, !onTrip && (step === 'latch' || step === 'makeUp') ? 1 : 0, dt / F.latchS);
      return frame(rpm);
    },
  };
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
      const amp = energy * s.kickDeg + strain * s.rattleDeg + (input.kick ?? 0) * s.rumbleDeg + (input.blowout ?? 0) * s.blowoutDeg;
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
