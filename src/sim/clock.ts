// How fast game time runs, and the game's wall clock.
//
// The speed is set by what the rig is doing (plan v2, time.json): played
// drilling at 60x, routine connections and trips by the crew at 240x, casing
// and cement at 1440x, played
// connections and flow checks at 15x, shut-in at 10x (60x waiting on kill
// mud once the pressures are read, 30x circulating a kill). Any warning sign drops
// the crew clock, and the fast button, back to played time, so the player
// never misses a kick at speed.
//
// Pausing is the screen's job: a paused game just isn't stepped.
// Pure: the screen tells it how much real time passed.

import type { RadioCall } from './radio';
import calls from '../data/tuning/drilling.json';
import offshore from '../data/tuning/offshore.json';
import time from '../data/tuning/time.json';
import { lampAcked, lamps, slowingLamp, slowsClock, type Acked, type LampId } from './alarms';
import { dateAfter } from './arctic';
import { callThresholds } from './assists';
import { stoppedWork } from './crew';
import { REGIONS } from './data';
import { drifting } from './station';
import { fishing } from './stuck';
import { getWell, shownGasUnits, step, type Inputs, type TourState } from './tour';
import { killOnSchedule } from './killtour';

/**
 * The speed button: played time, Fast (x4), or Skip, which runs quiet
 * drilling much faster still and turns itself off at the first sign of
 * anything the driller can act on (skipStop). Skip is Fast everywhere else. Both only skip time:
 * the crew works at its own pace (safety.json pace), never faster or
 * riskier for the button (Kelbo, 20 Dec 2026).
 */
export type Speed = 'normal' | 'fast' | 'skip';

/** True for Fast and Skip: the clock runs fast when quiet (time only, no added risk). */
export const hurried = (speed: Speed): boolean => speed !== 'normal';

/**
 * A warning sign the crew would stop for: a lamp that slows the clock, a pit
 * gain, gas coming up, or the well flowing with the pumps off. `acked` is
 * what the driller has acknowledged (src/game/alarmack.ts): those lamps stop
 * counting, but the pit, gas and flow signs of a kick always count.
 */
export function warningSign(state: TourState, withDrag = true, acked?: Acked): boolean {
  return slowsClock(state, withDrag, acked) || kickSign(state) !== null;
}

/** The sign of a kick showing now: the pits gaining, gas coming up, or the well flowing with the pumps off. */
export type KickSign = 'pit' | 'gas' | 'flow';

function kickSign(state: TourState): KickSign | null {
  const at = callThresholds(state.assists);
  if (state.pit.shownBbl >= at.pitGainBbl) return 'pit';
  if (shownGasUnits(state) >= at.gasUnits) return 'gas';
  return state.live.gpm <= 0 && state.live.flowOutBblMin > calls.flowCheck.flowingBblPerMin ? 'flow' : null;
}

/**
 * True for a warning or danger call the driller can do something about. A
 * near miss is over before it's called, so it never slows the clock or stops
 * Skip (Kelbo, 21 Dec 2026); it stays in the radio log and on the report.
 */
function needsDriller(call: RadioCall): boolean {
  return call.urgency !== 'info' && call.key.split('.')[1] !== 'nearMiss';
}

/**
 * True if the crew called a warning or danger on the radio in the last few
 * game minutes. A warning the driller has acknowledged doesn't count (a
 * danger call always does).
 */
export function recentCrewCall(state: TourState, acked?: Acked): boolean {
  const since = state.seconds - time.fastCallSeconds;
  return state.radio.calls.some((c) => needsDriller(c) && c.atSeconds >= since && !callAcked(acked, c));
}

/** True for a warning call whose key the driller has acknowledged. */
export function callAcked(acked: Acked | undefined, call: { key: string; urgency: string }): boolean {
  return !!acked && call.urgency === 'warn' && acked.calls[call.key] !== undefined;
}

/**
 * Steady fast mode (an assist): true when a warning sign should turn the
 * fast button off for good, so it stays off until the player turns it on.
 */
export function steadyFastDrops(state: TourState, speed: Speed, acked?: Acked): boolean {
  return speed === 'fast' && state.assists.steadyFast && (warningSign(state, true, acked) || recentCrewCall(state, acked));
}

/** The crew's jobs that Auto-slow drops the speed button for (Settings, Game). */
const CREW_JOBS: readonly TourState['mode'][] = ['connection', 'trip', 'casing'];

/**
 * Auto-slow (a setting, off unless the player turns it on; Kelbo, 21 Dec
 * 2026): true when the rig has just moved on to a connection, a trip or a
 * casing run while Fast or Skip is on, so the player can watch the crew
 * work at played speed. Fast and Skip only skip time, so this is for the
 * view, not for safety. `before` is the rig's mode on the last step.
 */
export function autoSlowDrops(before: TourState['mode'], state: TourState, speed: Speed): boolean {
  return hurried(speed) && state.mode !== before && CREW_JOBS.includes(state.mode);
}

/**
 * How many times faster than played speed a speed setting runs the rig, for
 * the 3D view to hurry its top drive and pipe handler by as much: Fast is
 * fastCrew (4), Skip is skip over the played clock.
 */
export function speedUp(speed: Speed): number {
  return speed === 'skip' ? time.skip / time.played : speed === 'fast' ? time.fastCrew : 1;
}

/** Where a skip started: the radio's next call id and the rig's mode. */
export interface SkipMark {
  callId: number;
  mode: TourState['mode'];
}

export function skipMark(state: TourState): SkipMark {
  return { callId: state.radio.nextId, mode: state.mode };
}

/** Why Skip stopped, for the time control to say. */
export type SkipStop =
  | { kind: 'lamp'; lamp: LampId }
  | { kind: 'sign'; sign: KickSign }
  /** A warning on the radio since the skip started. */
  | { kind: 'call' }
  /** The directional driller wants a slide, or has one done. */
  | { kind: 'directional' }
  /** The rig is waiting on the driller: a casing point, TD, shut in. */
  | { kind: 'rig' };

/** What Skip runs straight through: drilling, and the crew's own jobs, which need nothing from the driller. */
const SKIPS_THROUGH: readonly TourState['mode'][] = ['drilling', 'connection', 'trip', 'casing', 'leakOff'];

/**
 * Why a skip should stop and hand the clock back, or null to carry on: a
 * warning sign, a warning or danger call since it started, a call from the
 * directional driller (their slide calls are info but need the player, unless
 * the crew takes the slides), an eerie moment's lines (src/sim/eerie.ts: info,
 * but worth hearing), or the rig stopping for the driller (a casing
 * point, TD), unless it was already doing that when Skip went on.
 */
export function skipStop(state: TourState, mark: SkipMark, acked?: Acked): SkipStop | null {
  const lamp = slowingLamp(state, true, acked);
  const sign = kickSign(state);
  // The well flowing says more than the lamp it lights.
  if (sign === 'flow') return { kind: 'sign', sign };
  if (lamp) return { kind: 'lamp', lamp };
  if (sign) return { kind: 'sign', sign };
  const since = state.radio.calls.filter((c) => c.id >= mark.callId);
  if (since.some((c) => c.speaker === 'directional' && !(state.assists.ddSlides && c.urgency === 'info'))) return { kind: 'directional' };
  if (since.some((c) => (needsDriller(c) && !callAcked(acked, c)) || /^radio\.eerie\./.test(c.key))) return { kind: 'call' };
  // The Auto flow check assist's check before a connection is routine too.
  const routine = SKIPS_THROUGH.includes(state.mode) || (state.mode === 'flowCheck' && state.flowCheck.thenConnection);
  return !routine && state.mode !== mark.mode ? { kind: 'rig' } : null;
}

/**
 * The clock over the crew's routine work, sped up by the Fast button: fastCrew
 * times (4x, as drilling), but never past fastCrewMax, the most sim steps a
 * phone can run (a casing run would otherwise ask for 5,760 a second).
 */
function crewClockScale(base: number, speed: Speed): number {
  return hurried(speed) ? Math.min(base * time.fastCrew, Math.max(base, time.fastCrewMax)) : base;
}

/** Game seconds per real second right now. */
export function timeScale(state: TourState, speed: Speed, acked?: Acked): number {
  // The drillship drifting off comes first: the pace of a shut-in, so there's time to act.
  if (drifting(state, getWell(state.wellId))) return time.shutIn;
  // A lost-time stop: the clock runs on to the next crew change at the
  // crew's casing pace, unless the well shows a sign.
  if (stoppedWork(state) && !warningSign(state, true, acked)) return time.crew.casing;
  // Fishing for stuck pipe, or sidetracking round it: the crew's job, at
  // the casing pace, unless the well shows a sign.
  if (fishing(state.stuck) && !warningSign(state, true, acked)) return time.crew.casing;
  switch (state.mode) {
    case 'shutIn':
      // The semi with its riser off in a storm: a day in a minute, as any weather wait.
      if (state.riser?.eds && !warningSign(state, true, acked)) return time.crew.waitOnWeather;
      // Gas past the stack on its way up the riser: slow, so there's time to divert.
      if (state.riser?.gas && !state.riser.diverting && state.riser.gas.ft <= offshore.riserGasWatchFt) return time.shutIn;
      // Circulating a kill at 30x, and Fast runs it four times that while the
      // drillpipe is on schedule (Kelbo, 21 Dec 2026); waiting on kill mud at
      // 60x once the pressures are read (back to 10x if the shoe is getting close).
      if (state.live.gpm > 0) return killCirculationScale(state) * (hurried(speed) && killOnSchedule(state) ? time.fastCrew : 1);
      if (state.live.shutInSettled) {
        const shoe = lamps(state).shoe;
        if (shoe === 'off' || lampAcked(acked, 'shoe', shoe)) return time.shutInWaiting;
      }
      return time.shutIn;
    case 'flowCheck':
      // The Auto flow check assist's check before a connection runs at the
      // crew's pace unless it finds something.
      if (state.flowCheck.thenConnection && !warningSign(state, true, acked)) return time.crew.connection;
      return time.flowCheck;
    case 'connection':
      return warningSign(state, true, acked) ? time.playedConnection : crewClockScale(time.crew.connection, speed);
    case 'trip':
      return warningSign(state, true, acked) ? time.played : crewClockScale(time.crew.trip, speed);
    case 'casing':
      return warningSign(state, true, acked) ? time.played : crewClockScale(time.crew.casing, speed);
    case 'casingPoint':
      // Offshore, waiting on weather to bring the casing aboard: a day in a minute.
      // DRAG doesn't count here: waiting on weather to run casing, nobody
      // can work the pipe, so a drag reading would only hold the clock at
      // played speed for days of weather with nothing to do (the
      // Storm Gate balance run found 15 real minutes of it).
      if (state.sea?.waitingFor && !warningSign(state, false, acked)) return time.crew.waitOnWeather;
      if (hurried(speed) && !warningSign(state, true, acked) && !recentCrewCall(state, acked)) return time.fast;
      return time.played;
    case 'leakOff':
      return warningSign(state, true, acked) ? time.played : crewClockScale(time.crew.leakOff, speed);
    default: {
      // The semi waiting on weather with the bit off bottom: a day in a minute.
      if (state.sea?.waitingFor === 'drill' && !warningSign(state, true, acked)) return time.crew.waitOnWeather;
      const quiet = !warningSign(state, true, acked) && !recentCrewCall(state, acked);
      // Skip: routine hole at skip speed (a stand in a second or two).
      if (speed === 'skip' && quiet && state.mode === 'drilling' && !state.stuck.pipe) return time.skip;
      if (hurried(speed) && quiet) return time.fast;
      // A stuck string isn't quiet drilling: jarring plays at the played clock.
      if (state.mode === 'drilling' && quiet && !state.stuck.pipe) return time.played * quietDrillingScale(state);
      return time.played;
    }
  }
}

/** What holds Fast or Skip back to the played clock (speedNow). */
export type HeldBy =
  /** A lamp that slows the clock (the first in panel order). */
  | { kind: 'lamp'; lamp: LampId }
  /** A kick's signs: a pit gain, gas coming up, or flow with the pumps off. */
  | { kind: 'sign'; sign: KickSign }
  /** A crew warning on the radio in the last few game minutes (its string key). */
  | { kind: 'call'; key: string }
  /** What the rig is doing runs at its own pace whatever the button says (shut in, a kill, a flow check). */
  | { kind: 'rig' };

/**
 * The speed the clock really runs (Kelbo, 21 Dec 2026: the speed button
 * said Fast while a warning held the game at played time). `times` is game
 * seconds per real second over the played clock (1 played, 4 Fast, 16 Skip,
 * more for the crew's routine work); `held` says why Fast or Skip makes no
 * difference right now, or null when it does (or the button is off).
 */
export function speedNow(state: TourState, speed: Speed, acked?: Acked): { times: number; held: HeldBy | null } {
  const scale = timeScale(state, speed, acked);
  const times = scale / time.played;
  if (speed === 'normal' || scale > timeScale(state, 'normal', acked)) return { times, held: null };
  const lamp = slowingLamp(state, true, acked);
  if (lamp) return { times, held: { kind: 'lamp', lamp } };
  const sign = kickSign(state);
  if (sign) return { times, held: { kind: 'sign', sign } };
  const since = state.seconds - time.fastCallSeconds;
  const call = [...state.radio.calls].reverse().find((c) => needsDriller(c) && c.atSeconds >= since && !callAcked(acked, c));
  if (call) return { times, held: { kind: 'call', key: call.key } };
  return { times, held: { kind: 'rig' } };
}

/**
 * The quiet drilling clock, a multiple of the played clock: the well's own
 * (a legend well), else the region's (regions.json quietDrillingScale), else 1.
 */
export function quietDrillingScale(state: TourState): number {
  const well = getWell(state.wellId);
  return well.quietDrillingScale ?? REGIONS[well.region]?.quietDrillingScale ?? 1;
}

/**
 * A kill circulation runs at killCirculation (30x), but never takes more
 * than killCirculationMaxRealMinutes of real time for one full circulation
 * (the kill sheet's strokes at the slow rate): a deep well's kill speeds up
 * so it plays about as long as a shallow one.
 */
export function killCirculationScale(state: TourState): number {
  const sheet = state.killSheet;
  if (!sheet) return time.killCirculation;
  const circulationSeconds = ((sheet.strokesToBit + sheet.strokesBitToSurface) / sheet.scrSpm) * 60;
  const well = getWell(state.wellId);
  const maxMinutes = well.killCirculationMaxRealMinutes ?? REGIONS[well.region]?.killCirculationMaxRealMinutes ?? time.killCirculationMaxRealMinutes;
  return Math.max(time.killCirculation, circulationSeconds / (maxMinutes * 60));
}

/** True while the crew is running the clock fast (for the screen to say so). */
export function crewClock(state: TourState, acked?: Acked): boolean {
  const crewWork = fishing(state.stuck) || state.mode === 'connection' || state.mode === 'trip' || state.mode === 'casing' || state.mode === 'leakOff' || !!state.sea?.waitingFor || !!state.riser?.eds;
  return crewWork && !warningSign(state, true, acked);
}

/**
 * Runs the tour forward for `realSeconds` of real time, in steps of at most
 * one game second. Returns the game seconds it ran.
 */
export function advance(state: TourState, inputs: Inputs, realSeconds: number, speed: Speed, acked?: Acked): number {
  let realLeft = Math.max(0, realSeconds);
  let ran = 0;
  while (realLeft > 1e-9 && state.mode !== 'done') {
    // Asked every step, because the speed can change mid-way (a lamp lights,
    // the well is shut in).
    const scale = timeScale(state, speed, acked);
    const dt = Math.min(time.maxStepSeconds, realLeft * scale);
    // A warning slows the clock so there's time to look, but the job in hand
    // (a connection, a flow check) still gets done at the crew's pace.
    step(state, inputs, dt, Math.max(1, time.jobSecondsPerRealSecond / scale));
    realLeft -= dt / scale;
    ran += dt;
  }
  return ran;
}

/** The wall clock in the cab: month, day and time of day, now or at another second of the tour. */
export function wallClock(state: TourState, seconds = state.seconds): { month: number; day: number; hour: number; minute: number } {
  const start = getWell(state.wellId).start;
  const total = start.minute + Math.floor(seconds / 60);
  const days = Math.floor(total / 1440);
  const inDay = total - days * 1440;
  return {
    ...dateAfter(start, days),
    hour: Math.floor(inDay / 60),
    minute: inDay % 60,
  };
}
