// The floor crew's work at a connection, as the 3D window shows it: the top
// drive breaks out of the pipe, climbs the derrick, its elevators latch the
// new stand, then the tongs (or the iron roughneck, where the rig has one)
// come in at the table to spin the joint up and torque it, and the slips
// come out. On a trip or a casing run the tongs come in each time the slips
// are set.
//
// The game clock runs 60 to 240 times real time, so the sim is through a
// routine connection in under a second; the window plays the same steps at
// a believable pace and lets the sim run ahead (as the top drive already
// does, src/render/pose.ts). This works out, each frame, which step the
// floor is on and how far through it, and tells the window to hold the top
// drive or the slips while the crew works.
//
// Pure: no three.js, no DOM. Presentation only: it never changes the tour.
// Times are in render.json `floorTools`.

import tuning from '../data/tuning/render.json';
import type { FloorSound } from '../audio/floorsounds';

const T = tuning.floorTools;

export type FloorStep = 'idle' | 'breakOut' | 'up' | 'latch' | 'makeUp' | 'trip';

/** What the window knows this frame, before it moves the top drive. */
export interface FloorWorkInput {
  /** The tour is in a connection, or the shown top drive is still catching up after one. */
  connection: boolean;
  /** The tour is drilling, in a connection or flow checking: a connection on screen may carry on. */
  drilling: boolean;
  /** The tour is tripping or running casing (stand after stand). */
  tripping: boolean;
  /** The slips are set in the pose drawn last frame. */
  slips: boolean;
  /** The top drive on screen is at the table (within reach of the tongs). */
  atTable: boolean;
  /** The top drive on screen has caught up with the sim's. */
  caughtUp: boolean;
  /** Seconds the slips stay set on each trip stand (the tongs fit inside it). */
  tripSlipsSeconds: number;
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
  /** The tongs or roughneck: 0 parked, 1 at the pipe. */
  reach: number;
  /** How far the tongs have turned the joint for torque, 0 to 1. */
  torque: number;
  /** The elevators: 0 tilted back clear of the pipe, 1 latched round the stand. */
  elevator: number;
  /** Sounds that start this frame. */
  sounds: FloorSound[];
}

/** Eases in and out. */
const ease = (t: number): number => t * t * (3 - 2 * t);
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** The make-up at the table, in seconds from its start: swing in, spin, torque, swing out. */
export function makeUpTimes(roughneck: boolean): { swing: number; spin: number; torque: number; total: number } {
  const swing = roughneck ? T.roughneckTravelS : T.swingS;
  const spin = roughneck ? T.roughneckSpinS : T.spinS;
  const torque = roughneck ? T.roughneckTorqueS : T.torqueS;
  return { swing, spin, torque, total: 2 * swing + spin + torque };
}

/**
 * Where the tongs are `t` seconds into a make-up `scale` times as long as
 * usual (a trip stand squeezes it into the time the slips are set).
 */
export function makeUpPose(t: number, roughneck: boolean, scale = 1): { reach: number; torque: number; spinning: boolean } {
  const m = makeUpTimes(roughneck);
  const swing = m.swing * scale;
  const spin = m.spin * scale;
  const torque = m.torque * scale;
  if (t < swing) return { reach: ease(t / swing), torque: 0, spinning: false };
  if (t < swing + spin) return { reach: 1, torque: 0, spinning: true };
  if (t < swing + spin + torque) return { reach: 1, torque: ease((t - swing - spin) / torque), spinning: false };
  const out = (t - swing - spin - torque) / swing;
  return { reach: 1 - ease(clamp01(out)), torque: 1 - ease(clamp01(out)), spinning: false };
}

export interface FloorWorker {
  /** Each frame: what to draw, `dt` real seconds after the last. With reduced motion nothing moves. */
  step(input: FloorWorkInput, dt: number, still: boolean): FloorWork;
}

export function createFloorWork(): FloorWorker {
  let step: FloorStep = 'idle';
  let t = 0; // seconds into the step
  let scale = 1; // a trip stand's make-up speed-up
  let wasSlips = false;
  let elevator = 0;
  let torqued = false; // the hand tongs' bite has sounded in this make-up

  const idle = (sounds: FloorSound[] = []): FloorWork => ({
    step: 'idle',
    holdQuill: false,
    holdSlips: false,
    rpm: null,
    reach: 0,
    torque: 0,
    elevator,
    sounds,
  });

  function go(next: FloorStep): void {
    step = next;
    t = 0;
    torqued = false;
  }

  return {
    step(input, dt, still) {
      const sounds: FloorSound[] = [];
      const slipsCameIn = input.slips && !wasSlips;
      wasSlips = input.slips;
      if (still) {
        // Reduced motion: the tools stay parked and nothing is held back.
        step = 'idle';
        elevator = 0;
        return idle();
      }
      t += Math.max(0, dt);

      // Out of a connection or a trip (a shut-in, a trip, a new tour): park.
      // The sim is usually drilling again long before the window has made the
      // joint up, so a connection on screen carries on while it drills.
      if ((step === 'trip' && !input.tripping) || (step !== 'trip' && step !== 'idle' && !input.drilling)) go('idle');

      if (step === 'idle') {
        if (input.connection && input.slips && input.atTable) {
          go('breakOut');
        } else if (input.tripping && slipsCameIn) {
          const m = makeUpTimes(input.roughneck);
          scale = Math.min(1, (input.tripSlipsSeconds * T.tripShare) / m.total);
          go('trip');
          sounds.push(...makeUpSounds(input.roughneck));
        }
      }

      // The elevators: on a connection they swing in at the top to take the
      // new stand, and lean back once it is made up; otherwise they hang back
      // clear of the pipe (on a trip too: drawn straight down at the table
      // they would sink into the floor).
      const elevatorWant = step === 'latch' || step === 'makeUp' ? 1 : 0;
      const de = dt / T.latchS;
      elevator = elevatorWant > elevator ? Math.min(1, elevator + de) : Math.max(0, elevator - de);

      switch (step) {
        case 'breakOut':
          // The top drive's own wrench breaks it out of the pipe, then spins out.
          if (t >= T.breakOutS) go('up');
          else return { step, holdQuill: true, holdSlips: true, rpm: T.breakOutRpm, reach: 0, torque: 0, elevator, sounds };
          break;
        case 'up':
          if (input.caughtUp) {
            go('latch');
            sounds.push('elevatorLatch');
          }
          else return { step, holdQuill: false, holdSlips: true, rpm: 0, reach: 0, torque: 0, elevator, sounds };
          break;
        case 'latch':
          if (t >= T.latchS) {
            go('makeUp');
            sounds.push(...makeUpSounds(input.roughneck));
          }
          else return { step, holdQuill: true, holdSlips: true, rpm: 0, reach: 0, torque: 0, elevator, sounds };
          break;
        default:
          break;
      }

      if (step === 'makeUp' || step === 'trip') {
        const s = step === 'trip' ? scale : 1;
        const m = makeUpTimes(input.roughneck);
        if (t >= m.total * s) {
          go('idle');
          return idle(sounds);
        }
        const p = makeUpPose(t, input.roughneck, s);
        // The hand tongs bite and break the joint tight as the torque starts.
        if (!input.roughneck && !torqued && p.torque > 0 && t < (m.total - m.swing) * s) {
          torqued = true;
          sounds.push('tongBreak');
        }
        const connection = step === 'makeUp';
        return {
          step,
          holdQuill: connection,
          holdSlips: connection,
          rpm: p.spinning ? T.spinRpm : connection ? 0 : null,
          reach: p.reach,
          torque: p.torque,
          elevator,
          sounds,
        };
      }
      return idle(sounds);
    },
  };
}

/** The sound a make-up starts with: the roughneck's own, or the spinner (the tongs' bite follows). */
function makeUpSounds(roughneck: boolean): FloorSound[] {
  return roughneck ? ['roughneck'] : ['spinner'];
}
