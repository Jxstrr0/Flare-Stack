// Station-keeping on the drillship (docs/rules/GREYBANKS.md, section 12): no
// anchors, so thrusters hold the ship over the well against the sea. When
// they can't (the engines trip, a squall, a bad position fix) the ship heads
// off the well, and the driller has two ways out: give the thrusters the
// drilling's share of the power (pumps and rotary back), or disconnect while
// there is still time to do it cleanly. The disconnect itself is the semi's
// (riser.ts); this file says how far off the ship is and what that costs.
//
// Everything about power and push is a share of the thrusters' full push.
// The watch circle is a share of the water depth, because the riser leans by
// the angle: the deeper the water, the more room there is.
//
// Pure: no DOM, no clock, no Math.random. Events come from their own seeded
// stream (`station`), drawn ahead, so they never depend on the frame rate.

import tuning from '../data/tuning/station.json';
import { RIGS, type RegionSpec, type RigSpec, type WellSpec } from './data';
import { say } from './radio';
import type { Rng } from './rng';
import { seaNowFt } from './seatour';
import type { TourState } from './tour';

/** What can push the ship off: part of the power plant tripping, wind and current, or a bad position fix. */
export type StationEventKind = keyof typeof tuning.events;
export const STATION_EVENTS = Object.keys(tuning.events) as StationEventKind[];

export interface StationEvent {
  kind: StationEventKind;
  /** Game seconds it still has to run, of how many. */
  secondsLeft: number;
  totalSeconds: number;
  /** Blackout: the share of the engines left at the start. Squall and drive-off: the extra push. */
  size: number;
}

/** The ship over the well through a tour, saved with it (null on every other rig). */
export interface StationState {
  /** How far the ship is off the well, ft. */
  offsetFt: number;
  /** How fast it is moving, ft a minute: away from the well over 0, back toward it under 0. */
  driftFtMin: number;
  event: StationEvent | null;
  /** Game seconds of drilling and connections until the next event. */
  nextIn: number;
}

/** Where the ship is on the watch circle. */
export type Watch = 'green' | 'yellow' | 'red';

/** The ship over the well at the start of a tour, or null for a rig that isn't held by thrusters. */
export function newStation(rig: RigSpec, rng: Rng): StationState | null {
  if (!rig.offshore?.thrusters) return null;
  return { offsetFt: 0, driftFtMin: 0, event: null, nextIn: nextEventSeconds(rng) };
}

/** Seconds of drilling until the next event: the gap, then an exponential wait around the mean. */
function nextEventSeconds(rng: Rng): number {
  return (tuning.gapHours - Math.log(1 - rng.next()) * tuning.meanHours) * 3600;
}

/** The watch circle on this well, ft off the well: amber from, red from, and the riser's limit. */
export function watchCircle(well: WellSpec): { yellowFt: number; redFt: number; limitFt: number } {
  const waterDepthFt = well.waterDepthFt ?? 0;
  return {
    yellowFt: tuning.yellowShare * waterDepthFt,
    redFt: tuning.redShare * waterDepthFt,
    limitFt: tuning.limitShare * waterDepthFt,
  };
}

/** The amber and red rings as shares of the riser's limit, to draw the circle by. */
export const WATCH_RINGS = { yellow: tuning.yellowShare / tuning.limitShare, red: tuning.redShare / tuning.limitShare } as const;

/** The thrust the sea asks for, a share of the thrusters' full push: base + (Hs / demandHsFt)^2. */
export function seaDemand(hs: number): number {
  return tuning.demandBase + (hs / tuning.demandHsFt) ** 2;
}

/** The share of the engines' power the drilling is using. */
export function drillingLoad(rig: RigSpec, rpm: number, gpm: number): number {
  return tuning.loadRotary * (rpm / rig.rpm[1]) + tuning.loadPumps * (gpm / rig.gpm[1]);
}

/** The share of the engines running: all of them, or what a blackout has left, coming back in stages. */
export function powerShare(event: StationEvent | null): number {
  if (event?.kind !== 'blackout') return 1;
  const { stages } = tuning.events.blackout;
  const done = Math.floor((1 - event.secondsLeft / event.totalSeconds) * stages) / stages;
  return event.size + (1 - event.size) * done;
}

/**
 * How far short of holding the well the thrusters are, a share of full push
 * (under 0: power to spare). A drive-off pushes the ship by itself, so
 * more power doesn't stop it.
 */
export function shortfall(event: StationEvent | null, hs: number, load: number): number {
  const push = event?.kind === 'squall' ? event.size : 0;
  const short = seaDemand(hs) + push - (powerShare(event) - load);
  return event?.kind === 'driveOff' ? event.size + Math.max(0, short) : short;
}

/** Where the ship sits on its watch circle now (green on every other rig). */
export function watchOf(state: TourState, well: WellSpec): Watch {
  const off = state.station?.offsetFt ?? 0;
  if (off <= 0) return 'green';
  const { yellowFt, redFt } = watchCircle(well);
  return off >= redFt ? 'red' : off >= yellowFt ? 'yellow' : 'green';
}

/** True while the riser is still on the stack, a disconnect under way or not. */
export function latched(state: TourState): boolean {
  const eds = state.riser?.eds;
  return !eds || eds.phase === 'unlatching';
}

/** True once the ship has gone as far as the riser can follow. */
export function pastLimit(state: TourState, well: WellSpec): boolean {
  return !!state.station && state.station.offsetFt >= watchCircle(well).limitFt;
}

/** True while the riser is on and the ship is in trouble: an event under way, or outside the green. */
export function stationTrouble(state: TourState, well: WellSpec): boolean {
  const s = state.station;
  return !!s && latched(state) && (s.event !== null || watchOf(state, well) !== 'green');
}

/** True while the clock should give the driller time: still latched, and moving off or in the red. */
export function drifting(state: TourState, well: WellSpec): boolean {
  return stationTrouble(state, well) && ((state.station?.driftFtMin ?? 0) > 0 || watchOf(state, well) === 'red');
}

/** The bridge's guess of the minutes an event has left, rounded up. */
export function minutesLeft(event: StationEvent): number {
  return Math.ceil(event.secondsLeft / 60 / tuning.estimateMinutes) * tuning.estimateMinutes;
}

/** The next ring out on the watch circle, and the minutes until the ship gets there; null while it isn't moving off. */
export function nextRing(state: TourState, well: WellSpec): { ring: 'yellow' | 'red' | 'limit'; minutes: number } | null {
  const s = state.station;
  if (!s || s.driftFtMin <= 0) return null;
  const watch = watchOf(state, well);
  const ring = watch === 'green' ? 'yellow' : watch === 'yellow' ? 'red' : 'limit';
  return { ring, minutes: Math.max(0, watchCircle(well)[`${ring}Ft`] - s.offsetFt) / s.driftFtMin };
}

/** True when pulling the pumps and rotary back would leave the thrusters noticeably more (a drive-off isn't short of power). */
export function powerHelps(state: TourState, well: WellSpec): boolean {
  return state.station?.event?.kind !== 'driveOff' && drillingLoad(RIGS[well.rig], state.live.rpm, state.live.gpm) > tuning.noticedLoad;
}

/** Seconds an emergency disconnect takes from here: the pipe hung off, or cut once the ship is in the red. */
export function disconnectSeconds(shear: boolean): number {
  return shear ? tuning.shearSeconds : tuning.hangOffMinutes * 60;
}

/** The shear rams cut the pipe hung in the stack: paid for now, fished out once the riser is back on (fishHours). */
export function shearPipe(state: TourState): void {
  const r = state.riser;
  if (!r?.eds || r.eds.cut) return;
  r.eds.cut = true;
  r.dollars += tuning.shearDollars;
  say(state.radio, state.seconds, 'toolpush', 'radio.station.shear', 'danger', {}, 0);
}

/** Hours of fishing before drilling starts again, once the riser is back on: none unless the pipe was cut. */
export function fishHours(cut: boolean | undefined): number {
  return cut ? tuning.fishHours : 0;
}

/** True once the ship is back over the well with nothing pushing it: the riser can go back on. */
export function onStation(state: TourState): boolean {
  const s = state.station;
  return !s || (s.event === null && s.offsetFt <= tuning.backOnFt);
}

const between = (rng: Rng, [lo, hi]: readonly number[]): number => rng.range(lo as number, hi as number);

/** Draws an event: which kind, how long and how big. */
export function drawEvent(rng: Rng): StationEvent {
  const e = tuning.events;
  const roll = rng.next() * (e.blackout.weight + e.squall.weight + e.driveOff.weight);
  const kind: StationEventKind = roll < e.blackout.weight ? 'blackout' : roll < e.blackout.weight + e.squall.weight ? 'squall' : 'driveOff';
  const totalSeconds = between(rng, e[kind].minutes) * 60;
  const size = between(rng, kind === 'blackout' ? e.blackout.powerShare : e[kind].push);
  return { kind, secondsLeft: totalSeconds, totalSeconds, size };
}

/** Starts an event and has the bridge call it. */
export function startEvent(state: TourState, event: StationEvent): void {
  if (!state.station) return;
  state.station.event = event;
  say(state.radio, state.seconds, 'bridge', `radio.station.${event.kind}`, 'danger', {}, 0);
}

/** The ship each step: the event pushing it, and the drift. */
export function updateStation(state: TourState, well: WellSpec, region: RegionSpec, rng: Rng, dtSeconds: number): void {
  const s = state.station;
  if (!s) return;
  const rig = RIGS[well.rig];
  const minutes = dtSeconds / 60;

  // The next event: only while making hole on a quiet, latched well.
  const working = state.mode === 'drilling' || state.mode === 'connection';
  const quiet = working && !state.stuck.pipe && !state.sea?.waitingFor && state.live.kickInHoleBbl <= 0 && state.riser?.calledAt === null;
  if (quiet && !s.event && s.offsetFt <= 0) {
    s.nextIn -= dtSeconds;
    if (s.nextIn <= 0) {
      startEvent(state, drawEvent(rng));
      s.nextIn = nextEventSeconds(rng);
    }
  } else if (s.event) {
    const before = powerShare(s.event);
    s.event.secondsLeft -= dtSeconds;
    if (s.event.secondsLeft <= 0) {
      say(state.radio, state.seconds, 'bridge', `radio.station.over.${s.event.kind}`, 'info', {}, 0);
      s.event = null;
    } else if (powerShare(s.event) > before) {
      say(state.radio, state.seconds, 'bridge', 'radio.station.engine', 'info', { minutes: minutesLeft(s.event) }, 0);
    }
  }

  // The drift: the shortfall's speed, eased into (a ship takes a while to get going).
  if (!s.event && s.offsetFt <= 0) return;
  const was = watchOf(state, well);
  const short = shortfall(s.event, seaNowFt(state, well, region), drillingLoad(rig, state.live.rpm, state.live.gpm));
  const target = short > 0 ? short * tuning.driftFtMinPerShare : -tuning.returnFtMin;
  s.driftFtMin += (target - s.driftFtMin) * Math.min(1, minutes / tuning.driftEaseMinutes);
  s.offsetFt += s.driftFtMin * minutes;
  if (s.offsetFt <= 0) {
    s.offsetFt = 0;
    s.driftFtMin = 0;
  }
  if (!latched(state)) return;

  const now = watchOf(state, well);
  if (now !== was && s.driftFtMin > 0 && !state.riser?.eds) {
    say(state.radio, state.seconds, 'bridge', now === 'red' ? 'radio.station.red' : 'radio.station.yellow', 'danger', { offsetFt: Math.round(s.offsetFt / 10) * 10 }, 0);
  } else if (now === 'green' && was !== 'green') {
    say(state.radio, state.seconds, 'bridge', 'radio.station.green', 'info', {}, 0);
  }
}
