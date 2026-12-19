// Frostbank on the tour (docs/rules/FROSTBANK.md): the Arctic winter rig's
// state, the ice-road season clock and the cold rule for the crew. The
// formulas are in src/sim/arctic.ts; tour.ts calls these each step.
//
// Part 1 (save 18) runs the season clock and the cold. The permafrost thaw,
// the mud chiller, hydrate gas, choke plugs and cold-gelled mud (part 2)
// keep their state here from the start, so they need no second save change.
//
// Pure: no DOM, no clock, no Math.random.

import tuning from '../data/tuning/arctic.json';
import { dayOfYear, deadlineDay, roadGone, roadSoftening } from './arctic';
import { RIGS, type RegionSpec, type WellSpec } from './data';
import { say } from './radio';
import type { TourState } from './tour';

/** The Arctic winter rig's state on a tour. */
export interface ArcticTour {
  /** How far the open permafrost has thawed, 0 to 100 (section 4). */
  thawPct: number;
  /** The Chill switch: the mud chiller on (section 4). */
  chill: boolean;
  /** The flowline temperature, °F: moves toward the chiller's or the pits' over the chiller's lag. */
  mudF: number;
  /** The choke's hydrate plug, % of its opening lost (section 5). */
  plugPct: number;
  /** Glycol clearing the choke: game seconds left, 0 when none. */
  glycolLeft: number;
  /** How long the pumps have been off, game seconds (the gel builds, section 6). */
  offSeconds: number;
  /** Gelled mud breaking as the pumps start: its full pressure, mud pumped since, a slow start. Null when none. */
  gel: { fullPsi: number; pumpedBbl: number; slow: boolean; startedAt: number } | null;
  /** The ground under the cellar has settled and the substructure was re-levelled. */
  settled: boolean;
  /** The road-softening call has been made. */
  softWarned: boolean;
  /** The cold rule is on: under coldBelowF, outside work is riskier. */
  coldOn: boolean;
  /** The road went soft first: the well was suspended and the rig raced out (section 3). */
  stranded: boolean;
  /** What the Arctic cost on this well: the chiller and glycol. Dollars, paid as "Other". */
  dollars: number;
}

/** The pits' mud on the enclosed, heated rig, °F: what unchilled mud comes back at in the surface hole. */
export const WARM_MUD_F = 45;

/** A tour's Arctic state: on the Arctic winter rig only, else null. */
export function newArcticTour(well: WellSpec): ArcticTour | null {
  if (RIGS[well.rig]?.arctic !== true) return null;
  return {
    thawPct: 0,
    chill: false,
    mudF: WARM_MUD_F,
    plugPct: 0,
    glycolLeft: 0,
    offSeconds: 0,
    gel: null,
    settled: false,
    softWarned: false,
    coldOn: false,
    stranded: false,
    dollars: 0,
  };
}

/** The day of the year at this tour time, with the hours as a fraction (1 = midnight on 1 January). */
export function dayNow(well: WellSpec, seconds: number): number {
  return dayOfYear(well.start.month, well.start.day) + (well.start.minute + seconds / 60) / 1440;
}

/** Days left before the rig must leave, on the forecast season (what the crew is told), or null off the ice road. */
export function forecastDaysLeft(well: WellSpec, seconds: number): number | null {
  if (!well.season) return null;
  return deadlineDay({ openDay: tuning.seasonOpenDay, softDay: tuning.seasonSoftDay }) - dayNow(well, seconds);
}

/**
 * The season clock and the cold, once a step. Returns 'stranded' on the
 * step the road goes soft with the well unfinished: tour.ts suspends it.
 * Never while shut in: a live well is killed first.
 */
export function updateArctic(state: TourState, well: WellSpec, region: RegionSpec, airF: number): 'stranded' | null {
  const a = state.arctic;
  if (!a) return null;
  // The cold rule (section 6): said once each way.
  const cold = airF < tuning.coldBelowF;
  if (cold !== a.coldOn) {
    a.coldOn = cold;
    say(state.radio, state.seconds, 'toolpush', cold ? 'radio.coldOn' : 'radio.coldOff', cold ? 'warn' : 'info', { tempF: Math.round(airF) }, 0);
  }
  const season = well.season;
  if (!season || !region.iceRoad) return null;
  const day = dayNow(well, state.seconds);
  if (!a.softWarned && roadSoftening(season, day)) {
    a.softWarned = true;
    say(state.radio, state.seconds, 'toolpush', 'radio.roadSoftening', 'warn', { days: Math.max(0, Math.round(deadlineDay(season) - day)) }, 0);
  }
  if (roadGone(season, day) && state.mode !== 'shutIn') return 'stranded';
  return null;
}

/**
 * The road has gone soft with the well unfinished (section 3): the hole is
 * cemented back to the last shoe and the rig races out. The settlement puts
 * the stranded rig's summer barge on Sundog's bill (src/game/economy.ts).
 */
export function strand(state: TourState): void {
  const a = state.arctic;
  if (!a || a.stranded) return;
  a.stranded = true;
  say(state.radio, state.seconds, 'toolpush', 'radio.roadGone', 'danger', { ft: Math.round(state.holeDepthFt) }, 0);
}
