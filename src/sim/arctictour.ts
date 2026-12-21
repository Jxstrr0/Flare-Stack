// Frostbank on the tour (docs/rules/FROSTBANK.md): the Arctic winter rig's
// state, the ice-road season clock and the cold rule for the crew. The
// formulas are in src/sim/arctic.ts; tour.ts calls these each step.
//
// The season clock and the cold (sections 3 and 6); the permafrost thaw and
// the mud chiller (section 4); gas off the hydrates and hydrate plugs in the
// choke (section 5); cold-gelled mud on a pump start (section 6).
//
// Pure: no DOM, no clock, no Math.random.

import tuning from '../data/tuning/arctic.json';
import {
  chillToward,
  chokePlugPct,
  dayOfYear,
  deadlineDay,
  gelBasePsi,
  gelLeftPsi,
  gelPsi,
  groundSettles,
  hydrateCuttingsGasBbl,
  hydrateWallGasBblPerHour,
  roadGone,
  roadSoftening,
  startStillSlow,
  thawPctPerHour,
  type GelBreak,
} from './arctic';
import { rollTask } from './crew';
import { RIGS, type RegionSpec, type WellLayer, type WellSpec } from './data';
import { say } from './radio';
import type { Rng } from './rng';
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
  gel: GelBreak | null;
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

// ------------------------------------------------- the ground and the chiller

/** True while the permafrost is open hole: the last shoe above its base and the hole drilled past the shoe. */
export function permafrostOpen(state: TourState, well: WellSpec): boolean {
  const base = well.permafrostBaseFt;
  return state.arctic !== null && base !== undefined && state.shoe.ft < base && state.holeDepthFt > state.shoe.ft;
}

/** The hydrate layers open to the hole: below the last shoe, their top already drilled. */
export function openHydrates(state: TourState, well: WellSpec): WellLayer[] {
  if (!state.arctic) return [];
  return well.layers.filter((l) => l.hydrate && l.baseFt > state.shoe.ft && l.topFt < state.holeDepthFt);
}

/**
 * True while the chiller does any good: the permafrost or a hydrate layer is
 * not yet behind casing (it takes the flowline 20 minutes to cool, so the
 * switch is there before the bit gets to them).
 */
export function chillUseful(state: TourState, well: WellSpec): boolean {
  if (!state.arctic) return false;
  const base = well.permafrostBaseFt;
  return (base !== undefined && state.shoe.ft < base) || well.layers.some((l) => l.hydrate && l.baseFt > state.shoe.ft);
}

/** The Chill switch (section 4): on or off, said on the radio. Only on the Arctic rig, and only while it helps. */
export function setChill(state: TourState, well: WellSpec, on: boolean): boolean {
  const a = state.arctic;
  if (!a || a.chill === on || (on && !chillUseful(state, well))) return false;
  a.chill = on;
  say(state.radio, state.seconds, 'derrickhand', on ? 'radio.chillOn' : 'radio.chillOff', 'info', {}, 0);
  return true;
}

/** Annular friction's multiplier from chilled, thicker mud. */
export function chillFriction(state: TourState): number {
  return state.arctic?.chill ? tuning.chilledFriction : 1;
}

/** Thaw's multiplier on the annular velocity the hole needs to stay clean: the washed-out permafrost is wider. */
export function thawCleaningFactor(state: TourState, well: WellSpec): number {
  const a = state.arctic;
  return a && permafrostOpen(state, well) ? 1 / (1 - Math.min(100, a.thawPct) / 200) : 1;
}

/** Gas let out by the hydrates this step: surface bbl, and where it goes in (null: at the bit). */
export interface HydrateGas {
  surfaceBbl: number;
  atFt: number | null;
}

/**
 * The ground and the mud for one step (sections 4 and 5). The flowline
 * moves toward the chiller's 28 °F or the warm pits' 45 °F while the pumps
 * run; warm mud thaws open permafrost, and past settleAtPct the ground under
 * the cellar settles and the crew stops to re-level. Drilling a hydrate
 * layer lets out its gas at the bit, and warm mud past an open hydrate wall
 * lets out more there. Returns the gas for tour.ts to put in the column.
 */
export function updateGround(
  state: TourState,
  well: WellSpec,
  p: { gpm: number; minutes: number; hydrateDrilledFt: number; psiAt: (ft: number) => number; rng: Rng },
): HydrateGas[] {
  const a = state.arctic;
  if (!a) return [];
  const hours = p.minutes / 60;
  // The chiller goes off by itself once nothing open needs it.
  if (a.chill && !chillUseful(state, well)) setChill(state, well, false);
  if (p.gpm > 0) a.mudF = chillToward(a.mudF, a.chill ? tuning.chilledF : WARM_MUD_F, p.minutes);
  if (a.chill && p.gpm > 0) a.dollars += tuning.chillerDollarsPerHour * hours;
  const thawBefore = a.thawPct;
  if (p.gpm > 0 && permafrostOpen(state, well)) a.thawPct = Math.min(100, a.thawPct + thawPctPerHour(a.mudF) * hours);
  // The derrickhand sees the washout at the shakers before the ground goes.
  if (thawBefore < tuning.thawWarnPct && a.thawPct >= tuning.thawWarnPct) {
    say(state.radio, state.seconds, 'derrickhand', 'radio.thawWarn', 'warn', {}, 0);
  }
  if (!a.settled && groundSettles(a.thawPct)) {
    a.settled = true;
    say(state.radio, state.seconds, 'toolpush', 'radio.groundSettled', 'danger', { hours: tuning.relevelHours }, 0);
    state.crew.stopUntil = Math.max(state.crew.stopUntil ?? 0, state.seconds + tuning.relevelHours * 3600);
    rollTask(state, well, 'casingJoint', p.rng);
  }
  const gas: HydrateGas[] = [];
  if (p.hydrateDrilledFt > 0) gas.push({ surfaceBbl: hydrateCuttingsGasBbl(p.hydrateDrilledFt), atFt: null });
  if (p.gpm > 0) {
    for (const l of openHydrates(state, well)) {
      const mid = (Math.max(l.topFt, state.shoe.ft) + Math.min(l.baseFt, state.holeDepthFt)) / 2;
      const bbl = hydrateWallGasBblPerHour(a.mudF, p.psiAt(mid)) * hours;
      if (bbl > 0) gas.push({ surfaceBbl: bbl, atFt: mid });
    }
  }
  if (gas.length > 0) say(state.radio, state.seconds, 'mudLogger', 'radio.hydrateGas', 'warn', {}, 6 * 3600);
  return gas;
}

// ---------------------------------------------------------- the choke, the gel

/** The choke's real opening with any hydrate plug in it (section 5). */
export function chokeWithPlug(state: TourState, open: number): number {
  const plug = state.arctic?.plugPct ?? 0;
  return open * (1 - Math.min(100, Math.max(0, plug)) / 100);
}

/**
 * The choke's hydrate plug for one step (section 5): it grows while gas
 * passes the choke in air under 32 °F (halved by the Arctic rig's heated
 * choke house) and clears while glycol goes in. Open, the crew thaws it.
 */
export function updateChoke(state: TourState, gasAtChoke: boolean, airF: number, dt: number): void {
  const a = state.arctic;
  if (!a) return;
  if (state.mode !== 'shutIn') {
    a.plugPct = 0;
    a.glycolLeft = 0;
    return;
  }
  const before = a.plugPct;
  a.plugPct = chokePlugPct(a.plugPct, dt / 60, gasAtChoke, airF, true, a.glycolLeft > 0);
  if (a.glycolLeft > 0) {
    a.glycolLeft = Math.max(0, a.glycolLeft - dt);
    if (a.glycolLeft === 0) say(state.radio, state.seconds, 'floorhand', 'radio.glycolDone', 'info', {}, 0);
  }
  if (before < PLUG_CALL_PCT && a.plugPct >= PLUG_CALL_PCT) say(state.radio, state.seconds, 'floorhand', 'radio.chokePlugging', 'warn', {}, 0);
}

/** The plug's size at which the floorhand calls it, %. */
export const PLUG_CALL_PCT = 15;

/** Glycol at the choke (section 5): the crew injects it, clearing the plug over glycolMinutes. */
export function injectGlycol(state: TourState, well: WellSpec, rng: Rng): boolean {
  const a = state.arctic;
  if (!a || state.mode !== 'shutIn' || a.plugPct <= 0 || a.glycolLeft > 0) return false;
  a.glycolLeft = tuning.glycolMinutes * 60;
  a.dollars += tuning.glycolDollars;
  say(state.radio, state.seconds, 'floorhand', 'radio.glycol', 'info', {}, 0);
  rollTask(state, well, 'mixMud', rng);
  return true;
}

/** True while the Glycol button is offered: shut in on the Arctic rig with a plug in the choke. */
export function glycolOffered(state: TourState): boolean {
  const a = state.arctic;
  return a !== null && state.mode === 'shutIn' && (a.plugPct > 0 || a.glycolLeft > 0);
}

/**
 * Gelled mud for one step, psi on bottom: the pumps-off time builds the gel;
 * on the first strokes it pushes on the hole, fading over one string volume
 * pumped, halved by a slow start. The toolpush says to break circulation easy
 * once the pumps have been off half an hour. On the Arctic rig it is the cold
 * (FROSTBANK.md, section 6); anywhere else it is the heat (OSSARA.md, section
 * 11), hotScale times the cold's base gel, kept with the tour's heat.
 */
export function updateGel(
  state: TourState,
  p: { gpm: number; maxGpm: number; pumpedBbl: number; stringBbl: number; depthFt: number; airF: number; hotScale: number; dt: number },
): number {
  const a: { offSeconds: number; gel: GelBreak | null } = state.arctic ?? state.heat;
  const gels = state.arctic !== null || p.hotScale > 0;
  if (p.gpm <= 0) {
    a.gel = null;
    const before = a.offSeconds;
    a.offSeconds += p.dt;
    if (gels && before < TEACH_OFF_SECONDS && a.offSeconds >= TEACH_OFF_SECONDS) say(state.radio, state.seconds, 'toolpush', 'radio.breakEasy', 'info', {}, 24 * 3600);
    return 0;
  }
  if (a.offSeconds > 0) {
    const off = a.offSeconds / 60;
    const full = state.arctic ? gelPsi(p.depthFt, off, p.airF) : gelBasePsi(p.depthFt, off) * p.hotScale;
    a.gel = full >= 1 ? { fullPsi: full, pumpedBbl: 0, slow: true, startedAt: state.seconds } : null;
    a.offSeconds = 0;
  }
  const g = a.gel;
  if (!g) return 0;
  g.pumpedBbl += p.pumpedBbl;
  g.slow = startStillSlow(g.slow, p.gpm / p.maxGpm, (state.seconds - g.startedAt) / 60);
  const left = gelLeftPsi(g.fullPsi, g.pumpedBbl / Math.max(1, p.stringBbl), g.slow);
  if (left < 0.5) {
    a.gel = null;
    return 0;
  }
  return left;
}

/** Pumps off this long and the toolpush reminds the driller to break circulation easy, game seconds. */
export const TEACH_OFF_SECONDS = 30 * 60;
