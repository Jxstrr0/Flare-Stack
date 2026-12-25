// The semi-submersible's riser and subsea BOP on a tour (docs/rules/GREYBANKS.md,
// section 6): shutting in at the seabed, gas that got past the stack rising in
// the open riser and unloading it, the Divert button, and the emergency
// disconnect in a storm. The formulas are src/sim/offshore.ts; this file keeps
// the tour's part of it out of tour.ts.
//
// How the column sees it: with the riser latched and the BOP open, the
// annulus above the seabed is the riser (Geometry.riser). Shutting in cuts the
// riser off: its contents are taken out of the column, and the annulus above
// the seabed becomes the choke line, so the kill comes up the thin line with
// its own friction, and gas racing up it drops the casing gauge as it would
// on a real rig. Opening up puts the riser back, refilled with the pits' mud
// (the crew circulates it with the booster line while the BOP is shut).
//
// Pure: no DOM, no clock, no Math.random.

import { RIGS, type RegionSpec, type RigSpec, type WellSpec } from './data';
import { addAtTop, averagePpg, mud, takeTop, volumeBbl, type Column, type Slug } from './column';
import { rollTask } from './crew';
import { chokeLineBblPerFt, mudlineFt, riserAnnulusBblPerFt, riserGasBbl, riserUnloads } from './offshore';
import { say } from './radio';
import type { Rng } from './rng';
import { limitFt, seaAllows } from './sea';
import { seaNowFt, seaOutlook } from './seatour';
import { disconnectSeconds, fishHours, latched, onStation, pastLimit, shearPipe, stationTrouble, watchOf } from './station';
import drilling from '../data/tuning/drilling.json';
import tuning from '../data/tuning/offshore.json';
import type { TourState } from './tour';

/** The emergency disconnect's stages: unlatching (the crew hangs off and unlatches), off (riding out the storm), relatching. */
export type DisconnectPhase = 'unlatching' | 'off' | 'relatching';

/** The riser through a tour, saved with it (null on a rig without a subsea BOP: all but the semi and the drillship). */
export interface RiserState {
  /** The BOP is shut and the riser cut off from the hole: the annulus above the seabed is the choke line. */
  isolated: boolean;
  /** Gas that got past the stack, rising in the open riser: its pressure × volume and its depth, ft. Null: none. */
  gas: { pv: number; ft: number } | null;
  /** The diverter is lined up: what comes up the riser goes overboard, not onto the floor. */
  diverting: boolean;
  /**
   * The emergency disconnect under way, or null while latched. `adrift`: the
   * drillship came off the well, not a storm; `cut`: the shear rams cut the pipe.
   */
  eds: { phase: DisconnectPhase; secondsLeft: number; adrift?: boolean; cut?: boolean } | null;
  /** When the toolpush called a disconnect for a storm in the outlook (game seconds), or null. */
  calledAt: number | null;
  /** The riser bent: the rig stayed latched past the latch limit after the call. */
  bent: boolean;
  /** Times the riser unloaded this tour. */
  unloads: number;
  /** What the riser has cost this tour: mud thrown overboard or lost on a disconnect, a bent riser. */
  dollars: number;
}

/** The riser at the start of a tour, or null for a rig without a subsea BOP. */
export function newRiser(well: WellSpec, rig: RigSpec): RiserState | null {
  if (rig.offshore?.bop !== 'subsea' || well.waterDepthFt === undefined) return null;
  return { isolated: false, gas: null, diverting: false, eds: null, calledAt: null, bent: false, unloads: 0, dollars: 0 };
}

/** The rig's choke line, bbl per ft. */
function lineBblPerFt(rig: RigSpec): number {
  return chokeLineBblPerFt(rig.offshore?.chokeLineIdIn);
}

/** RKB to the seabed on this well, ft (0 without water). */
function mudlineOf(well: WellSpec, rig: RigSpec): number {
  return rig.offshore && well.waterDepthFt !== undefined ? mudlineFt(rig.offshore.airGapFt, well.waterDepthFt) : 0;
}

/**
 * The annulus above the seabed for the column now: the riser while it's
 * open to the hole, the choke line while the BOP is shut. Null: no riser.
 */
export function riserShape(state: TourState, well: WellSpec, rig: RigSpec): { bottomFt: number; bblPerFt: number } | null {
  if (!state.riser) return null;
  const bottomFt = mudlineOf(well, rig);
  if (bottomFt <= 0) return null;
  return { bottomFt, bblPerFt: state.riser.isolated ? lineBblPerFt(rig) : riserAnnulusBblPerFt(rig.pipeOdIn) };
}

/** What a barrel of lost mud costs: oil-based is dearer. */
export function mudDollarsPerBbl(state: TourState): number {
  return state.plan.mud === 'oil' ? drilling.mud.oil.dollarsPerBbl : drilling.mud.dollarsPerBbl;
}

/** The riser's own volume around the pipe, bbl. */
function riserBbl(well: WellSpec, rig: RigSpec): number {
  return mudlineOf(well, rig) * riserAnnulusBblPerFt(rig.pipeOdIn);
}

/**
 * Shutting in on the semi: the BOP closes at the seabed. Whatever is in the
 * riser comes out of the column; any gas in it is past the stack and keeps
 * rising with nothing to hold it. The choke line, full of the riser's mud,
 * takes its place. `belowBbl` is the annulus from the seabed to the bit.
 */
export function isolateRiser(state: TourState, well: WellSpec, rig: RigSpec, col: Column, belowBbl: number): void {
  const r = state.riser;
  if (!r || r.isolated) return;
  const mudline = mudlineOf(well, rig);
  const perFt = riserAnnulusBblPerFt(rig.pipeOdIn);
  const inRiser = Math.min(mudline * perFt, volumeBbl(col.annulus) - belowBbl);
  // The level is below the seabed (heavy losses): nothing in the riser to cut off.
  if (inRiser <= 0) return;
  const top = takeTop(col, inRiser);
  // The level's depth, if the riser isn't full to the flow line.
  let at = mudline - inRiser / perFt;
  let pv = r.gas?.pv ?? 0;
  let weighted = r.gas ? r.gas.ft * r.gas.pv : 0;
  const liquid: Slug[] = [];
  for (const s of top) {
    const ft = s.bbl / perFt;
    if (s.fluid === 'gas') {
      pv += s.pv;
      weighted += (at + ft / 2) * s.pv;
    } else liquid.push(s);
    at += ft;
  }
  // (With the riser already off, what was in it went over the side.)
  if (pv > 0 && r.eds?.phase !== 'off') {
    r.gas = { pv, ft: weighted / pv };
    say(state.radio, state.seconds, 'mudLogger', 'radio.gasPastStack', 'danger', {}, 0);
  }
  addAtTop(col, mud(averagePpg(liquid) || state.mud.ppg, mudline * lineBblPerFt(rig)));
  r.isolated = true;
}

/**
 * Opening up on the semi: the choke line's contents go to the gas buster
 * (any gas in it is vented), and the riser goes back on the hole, full of
 * the pits' mud. `belowBbl` is the annulus from the seabed to the bit.
 */
export function reconnectRiser(state: TourState, well: WellSpec, rig: RigSpec, col: Column, belowBbl: number): void {
  const r = state.riser;
  if (!r || !r.isolated) return;
  const line = mudlineOf(well, rig) * lineBblPerFt(rig);
  const out = takeTop(col, Math.max(0, Math.min(line, volumeBbl(col.annulus) - belowBbl)));
  for (const s of out) if (s.fluid === 'gas') state.pit.ventedBbl += s.bbl;
  addAtTop(col, mud(state.mud.ppg, riserBbl(well, rig)));
  r.isolated = false;
  r.diverting = false;
}

/** The Divert button: line up the diverter so riser gas goes overboard. Only with gas in the riser. */
export function divert(state: TourState): boolean {
  const r = state.riser;
  if (!r || !r.gas || r.diverting) return false;
  r.diverting = true;
  say(state.radio, state.seconds, 'floorhand', 'radio.diverting', 'info', {}, 0);
  return true;
}

/** True while the emergency disconnect has the well: the string hung off, the pumps and choke out of reach. */
export function disconnected(state: TourState): boolean {
  return !!state.riser?.eds;
}

/** True when the Disconnect button is offered: a storm is called or the drillship is in trouble on station, and the riser is still latched. */
export function disconnectOffered(state: TourState, well: WellSpec): boolean {
  const r = state.riser;
  return !!r && !r.eds && (r.calledAt !== null || stationTrouble(state, well)) && state.mode !== 'done' && state.mode !== 'lost';
}

/**
 * Starts the emergency disconnect (the caller has shut the well in first):
 * the crew hangs the pipe off on the rams and unlatches the riser. With the
 * drillship drifting it is the quick way: hung off in minutes, or the pipe
 * cut by the shear rams once she's in the red (station.ts).
 */
export function beginDisconnect(state: TourState, well: WellSpec): void {
  const r = state.riser;
  if (!r || r.eds) return;
  if (!stationTrouble(state, well)) {
    r.eds = { phase: 'unlatching', secondsLeft: tuning.disconnectHours * 3600 };
    say(state.radio, state.seconds, 'toolpush', 'radio.disconnecting', 'warn', {}, 0);
    return;
  }
  const shear = watchOf(state, well) === 'red';
  r.eds = { phase: 'unlatching', secondsLeft: disconnectSeconds(shear), adrift: true };
  if (shear) shearPipe(state);
  else say(state.radio, state.seconds, 'toolpush', 'radio.station.hangOff', 'warn', {}, 0);
}

/** Still latched past what the riser can take: it bends, and the emergency system tears it off the stack. */
function bendRiser(state: TourState, well: WellSpec, rig: RigSpec, key: string): void {
  const r = state.riser;
  if (!r) return;
  r.bent = true;
  r.dollars += tuning.riserDamageShare * rig.price;
  say(state.radio, state.seconds, 'toolpush', key, 'danger', {}, 0);
  r.eds = { ...r.eds, phase: 'off', secondsLeft: 0 };
  riserOff(state, well, rig);
}

/** The riser coming off: its mud goes overboard, and any gas still in it with it. */
function riserOff(state: TourState, well: WellSpec, rig: RigSpec): void {
  const r = state.riser;
  if (!r) return;
  r.dollars += riserBbl(well, rig) * mudDollarsPerBbl(state);
  r.gas = null;
  r.diverting = false;
  say(state.radio, state.seconds, 'toolpush', 'radio.riserOff', 'warn', {}, 0);
}

/**
 * Riser gas reaching the top: it throws the riser's mud above it out. With
 * the diverter lined up that goes overboard (the mud is lost); without it,
 * mud and gas come up through the rotary table onto the floor: a crew task
 * roll at riserUnloadFactor times the usual chance.
 */
function unload(state: TourState, well: WellSpec, rig: RigSpec, gasBbl: number, rng: Rng): void {
  const r = state.riser;
  if (!r || !r.gas) return;
  const perFt = riserAnnulusBblPerFt(rig.pipeOdIn);
  const lost = Math.min(riserBbl(well, rig), r.gas.ft * perFt + gasBbl);
  r.dollars += lost * mudDollarsPerBbl(state);
  r.unloads += 1;
  state.pit.ventedBbl += gasBbl;
  if (r.diverting) {
    say(state.radio, state.seconds, 'floorhand', 'radio.riserUnloadDiverted', 'warn', { bbl: Math.round(lost) }, 0);
  } else {
    say(state.radio, state.seconds, 'floorhand', 'radio.riserUnload', 'danger', {}, 0);
    rollTask(state, well, 'riserUnload', rng, 1, tuning.riserUnloadFactor);
  }
  r.gas = null;
}

/**
 * The riser each step. Returns 'disconnectNow' when the sea has passed the
 * latch limit, or the drillship the riser's own, with the riser still on: the caller shuts in (if it isn't) and the riser comes off
 * by itself.
 */
export function updateRiser(state: TourState, well: WellSpec, region: RegionSpec, rng: Rng, dtSeconds: number): 'disconnectNow' | null {
  const r = state.riser;
  if (!r) return null;
  const rig = RIGS[well.rig];
  const t = state.seconds;

  // Gas past the stack rises and grows; near the top it unloads the riser.
  if (r.gas) {
    r.gas.ft = Math.max(0, r.gas.ft - (tuning.riserGasRiseFtPerMin * dtSeconds) / 60);
    const bbl = riserGasBbl(r.gas.pv, state.mud.ppg, r.gas.ft);
    if (r.gas.ft <= tuning.unloadWindowFt && riserUnloads(bbl)) unload(state, well, rig, bbl, rng);
    else if (r.gas.ft <= 0) {
      // A little gas: it breaks out at the bell nipple and the shakers take it.
      state.pit.ventedBbl += bbl;
      r.gas = null;
    }
  }

  // The drillship ran out of room still latched, whatever the crew was part-way through.
  if (latched(state) && pastLimit(state, well)) {
    r.eds ??= { phase: 'unlatching', secondsLeft: 0, adrift: true };
    shearPipe(state);
    bendRiser(state, well, rig, 'radio.station.bent');
    return 'disconnectNow';
  }

  // The disconnect under way.
  if (r.eds) {
    const hs = seaNowFt(state, well, region);
    if (r.eds.phase === 'off') {
      if (seaAllows(well.rig, 'drill', hs) && onStation(state)) {
        const hours = tuning.relatchHours + fishHours(r.eds.cut);
        r.eds = { ...r.eds, phase: 'relatching', secondsLeft: hours * 3600 };
        if (r.eds.cut) say(state.radio, t, 'toolpush', 'radio.station.relatchFish', 'info', { hours }, 0);
        else if (r.eds.adrift) say(state.radio, t, 'toolpush', 'radio.station.relatch', 'info', { hours }, 0);
        else say(state.radio, t, 'toolpush', 'radio.relatching', 'info', { hsFt: Math.round(hs) }, 0);
      }
      return null;
    }
    r.eds.secondsLeft -= dtSeconds;
    // In the red before the pipe is hung off: no time left to do it cleanly.
    if (!r.eds.cut && r.eds.phase === 'unlatching' && watchOf(state, well) === 'red') {
      shearPipe(state);
      r.eds.secondsLeft = Math.min(r.eds.secondsLeft, disconnectSeconds(true));
    }
    if (r.eds.secondsLeft > 0) return null;
    if (r.eds.phase === 'unlatching') {
      r.eds = { ...r.eds, phase: 'off', secondsLeft: 0 };
      riserOff(state, well, rig);
    } else {
      r.eds = null;
      r.calledAt = null;
      say(state.radio, t, 'toolpush', 'radio.relatched', 'warn', {}, 0);
    }
    return null;
  }

  // The storm call, a block or so ahead of the latch limit.
  const latch = limitFt(well.rig, 'latch');
  if (latch === null || !state.sea) return null;
  const hs = seaNowFt(state, well, region);
  const ahead = (seaOutlook(state, well, region) ?? []).slice(0, tuning.disconnectCallBlocks + 1);
  const stormAhead = hs > latch || ahead.some((b) => b.centreFt > latch);
  if (r.calledAt === null && stormAhead && state.mode !== 'done' && state.mode !== 'lost') {
    r.calledAt = t;
    say(state.radio, t, 'toolpush', 'radio.disconnectCall', 'danger', { limitFt: latch }, 0);
  } else if (r.calledAt !== null && !stormAhead) {
    r.calledAt = null;
    say(state.radio, t, 'toolpush', 'radio.disconnectOff', 'info', {}, 0);
  }

  // Past the latch limit still latched. Called in time and ignored, the
  // riser bends; a storm that came up too fast to call, the crew just gets it off.
  if (hs > latch && state.mode !== 'done' && state.mode !== 'lost') {
    if (r.calledAt !== null && t - r.calledAt >= tuning.disconnectHours * 3600) {
      bendRiser(state, well, rig, 'radio.riserBent');
    } else beginDisconnect(state, well);
    return 'disconnectNow';
  }
  return null;
}
