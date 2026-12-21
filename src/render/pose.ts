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
import { RIGS } from '../sim/data';
import { getWell, type TourState } from '../sim/tour';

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
/** Eases in and out, so the top drive starts and stops gently. */
export const ease = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));
/** Moves `x` toward `want` by at most `step`. */
export function approach(x: number, want: number, step: number): number {
  return want > x ? Math.min(want, x + step) : Math.max(want, x - step);
}

/** On a trip the slips are set while the top drive is in the bottom 8% of its travel. */
const TRIP_SLIPS_H = 0.08;
/**
 * The share of each trip stand's cycle the slips stay set. The top drive's
 * eased travel is under TRIP_SLIPS_H for x/2 of the cycle at each end, where
 * x is the inverse of the ease: x = 1/2 - sin(asin(1 - 2y) / 3). About 0.17.
 */
export const tripSlipsShare = 0.5 - Math.sin(Math.asin(1 - 2 * TRIP_SLIPS_H) / 3);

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
 * with the sim's: still rising to the top, it is mid-connection on screen,
 * so the slips stay set and the new joint waits until it gets there.
 */
export function shownPose(pose: RigPose, shownM: number): RigPose & { catchingUp: boolean } {
  const catchingUp = isCatchingUp(pose.quillM, shownM);
  return {
    ...pose,
    quillM: shownM,
    slips: pose.slips || catchingUp,
    newJoint: pose.newJoint && !catchingUp,
    rpm: catchingUp ? 0 : pose.rpm,
    catchingUp,
  };
}

/**
 * The rig floor's pose for a tour. `realSeconds` is a running real-time
 * clock, used only for trips and casing runs, where the crew works stand
 * after stand faster than the game shows them one by one.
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
      // pull the slips. The crew does it in rig.connectionMinutes.
      const total = rig.connectionMinutes * 60;
      const p = total > 0 ? 1 - Math.min(1, Math.max(0, state.modeSecondsLeft / total)) : 1;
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
// The top drive breaks out of the pipe, climbs the derrick, its elevators
// latch the new stand, then the tongs (or the iron roughneck, where the rig
// has one) come in at the table to spin the joint up and torque it, and the
// slips come out. On a trip or a casing run the tongs come in each time the
// slips are set.
//
// The sim is through a routine connection in under a second, so, like the
// top drive above, the window plays the same steps at a believable pace and
// lets the sim run ahead. Each frame this works out which step the floor is
// on and how far through it, and tells the window to hold the top drive or
// the slips while the crew works. The tools themselves are drawn in
// rotary.ts (createFloorTools). Times are in render.json `floorTools`.

const F = tuning.floorTools;

export type FloorStep = 'idle' | 'breakOut' | 'up' | 'latch' | 'makeUp' | 'trip';

/** What the window knows this frame, before it moves the top drive. */
export interface FloorWorkInput {
  /** The tour is in a connection, or the shown top drive is still catching up after one. */
  connection: boolean;
  /** The tour is drilling, in a connection or flow checking: a connection on screen may carry on. */
  drilling: boolean;
  /** The tour is tripping or running casing (stand after stand). */
  tripping: boolean;
  /** The slips are set (the sim's pose, or the top drive is still catching up). */
  slips: boolean;
  /** The top drive on screen is at the table (within reach of the tongs). */
  atTable: boolean;
  /** The top drive on screen has caught up with the sim's. */
  caughtUp: boolean;
  /** Seconds per trip stand (the pose's cycleS): the tongs fit inside the time the slips are set. */
  cycleS: number;
  /** The rig has the iron roughneck: it makes the joint up instead of the hand tongs. */
  roughneck: boolean;
}

/** What the window draws and does this frame. */
export interface FloorWork {
  step: FloorStep;
  /** Keep the top drive where it is on screen (breaking out, latching, making up). */
  holdQuill: boolean;
  /** Keep the slips set and the new stand hanging (until the joint is made up). */
  holdSlips: boolean;
  /** Turn the pipe at this many rpm instead of the pose's (null: the pose's). */
  rpm: number | null;
  /** The tongs or roughneck: 0 parked, 1 at the pipe (already eased). */
  reach: number;
  /** How far the tongs have turned the joint for torque, 0 to 1. */
  torque: number;
  /** The hand tongs are doing the work (no iron roughneck): the floorhands go to the handles. */
  tongs: boolean;
  /** The elevators: 0 tilted back clear of the pipe, 1 latched round the stand. */
  elevator: number;
  /** Sounds that start this frame. */
  sounds: FloorSound[];
}

export interface MakeUpTimes {
  swing: number;
  spin: number;
  torque: number;
  total: number;
}

/** The make-up at the table, in seconds from its start: swing in, spin, torque, swing out. */
export function makeUpTimes(roughneck: boolean): MakeUpTimes {
  const swing = roughneck ? F.roughneckTravelS : F.swingS;
  const spin = roughneck ? F.roughneckSpinS : F.spinS;
  const torque = roughneck ? F.roughneckTorqueS : F.torqueS;
  return { swing, spin, torque, total: 2 * swing + spin + torque };
}
// Worked out once: the tuning doesn't change while the game runs.
const HAND_TIMES = makeUpTimes(false);
const ROUGHNECK_TIMES = makeUpTimes(true);
const timesFor = (roughneck: boolean): MakeUpTimes => (roughneck ? ROUGHNECK_TIMES : HAND_TIMES);

/**
 * Where the tongs are `t` seconds into a make-up `scale` times as long as
 * usual (a trip stand squeezes it into the time the slips are set).
 */
export function makeUpPose(t: number, roughneck: boolean, scale = 1): { reach: number; torque: number; spinning: boolean } {
  const m = timesFor(roughneck);
  const swing = m.swing * scale;
  const spin = m.spin * scale;
  const torque = m.torque * scale;
  if (t < swing) return { reach: ease(t / swing), torque: 0, spinning: false };
  if (t < swing + spin) return { reach: 1, torque: 0, spinning: true };
  if (t < swing + spin + torque) return { reach: 1, torque: ease((t - swing - spin) / torque), spinning: false };
  const out = 1 - ease(clamp01((t - swing - spin - torque) / swing));
  return { reach: out, torque: out, spinning: false };
}

export interface FloorWorker {
  /** Each frame: what to draw, `dt` real seconds after the last. With reduced motion nothing moves. */
  step(input: FloorWorkInput, dt: number, still: boolean): FloorWork;
}

export function createFloorWork(): FloorWorker {
  let step: FloorStep = 'idle';
  let t = 0; // seconds into the step
  let scale = 1; // how much a trip stand squeezes the make-up
  let wasSlips = false;
  let elevator = 0;
  let torqued = false; // the hand tongs' bite has sounded in this make-up

  function go(next: FloorStep, nextScale = 1): void {
    step = next;
    t = 0;
    scale = nextScale;
    torqued = false;
  }

  /** This frame's work: anything not given is parked and holds nothing. */
  const frame = (sounds: FloorSound[], work: Partial<FloorWork> = {}): FloorWork => ({
    step,
    holdQuill: false,
    holdSlips: false,
    rpm: null,
    reach: 0,
    torque: 0,
    tongs: false,
    elevator,
    sounds,
    ...work,
  });

  return {
    step(input, dt, still) {
      const sounds: FloorSound[] = [];
      const slipsCameIn = input.slips && !wasSlips;
      wasSlips = input.slips;
      if (still) {
        // Reduced motion: the tools stay parked and nothing is held back.
        go('idle');
        elevator = 0;
        return frame(sounds);
      }
      t += Math.max(0, dt);
      const m = timesFor(input.roughneck);

      // Out of a connection or a trip (a shut-in, a trip, a new tour): park.
      // The sim is usually drilling again long before the window has made the
      // joint up, so a connection on screen carries on while it drills.
      if ((step === 'trip' && !input.tripping) || (step !== 'trip' && step !== 'idle' && !input.drilling)) go('idle');

      // The steps, in order.
      if (step === 'idle' && input.connection && input.slips && input.atTable) go('breakOut');
      else if (step === 'idle' && input.tripping && slipsCameIn) {
        go('trip', Math.min(1, (input.cycleS * tripSlipsShare * F.tripShare) / m.total));
        sounds.push(makeUpSound(input.roughneck));
      }
      if (step === 'breakOut' && t >= F.breakOutS) go('up');
      if (step === 'up' && input.caughtUp) {
        go('latch');
        sounds.push('elevatorLatch');
      }
      if (step === 'latch' && t >= F.latchS) {
        go('makeUp');
        sounds.push(makeUpSound(input.roughneck));
      }
      if ((step === 'makeUp' || step === 'trip') && t >= m.total * scale) go('idle');

      // The elevators: on a connection they swing in at the top to take the
      // new stand, and lean back once it is made up; otherwise they hang back
      // clear of the pipe (on a trip too: drawn straight down at the table
      // they would sink into the floor).
      elevator = approach(elevator, step === 'latch' || step === 'makeUp' ? 1 : 0, dt / F.latchS);

      switch (step) {
        case 'breakOut':
          // The top drive's own wrench breaks it out of the pipe, then spins out.
          return frame(sounds, { holdQuill: true, holdSlips: true, rpm: F.breakOutRpm });
        case 'up':
          return frame(sounds, { holdSlips: true, rpm: 0 });
        case 'latch':
          return frame(sounds, { holdQuill: true, holdSlips: true, rpm: 0 });
        case 'makeUp':
        case 'trip': {
          const p = makeUpPose(t, input.roughneck, scale);
          // The hand tongs bite and break the joint tight as the torque starts.
          if (!input.roughneck && !torqued && p.torque > 0 && t < (m.total - m.swing) * scale) {
            torqued = true;
            sounds.push('tongBreak');
          }
          const connection = step === 'makeUp';
          return frame(sounds, {
            holdQuill: connection,
            holdSlips: connection,
            rpm: p.spinning ? F.spinRpm : connection ? 0 : null,
            reach: p.reach,
            torque: p.torque,
            tongs: !input.roughneck,
          });
        }
        default:
          return frame(sounds);
      }
    },
  };
}

/** The sound a make-up starts with: the roughneck's own, or the spinner (the tongs' bite follows). */
function makeUpSound(roughneck: boolean): FloorSound {
  return roughneck ? 'roughneck' : 'spinner';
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
