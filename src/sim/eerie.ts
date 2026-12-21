// Eerie moments in quiet wells (Kelbo, 21 Dec 2026; docs/SIM.md, Eerie moments).
//
// Most Esker wells never kick. Now and then one gives the crew something else
// to talk about: gas from rock that holds none, a drop into old mine workings,
// or a light on the horizon that turns out to be another rig's flare. They
// unsettle; they never decide a well. Which one, if any, is drawn once from the
// tour's seed on a stream of its own, so it never shifts the rock or the kicks.
//
// Pure: no DOM, no clock, no Math.random. Numbers are in
// src/data/tuning/eerie.json, words under radio.eerie.* in the string table.

import tuning from '../data/tuning/eerie.json';
import { RIGS, canFlow, layerAt, type WellSpec } from './data';
import { bitLayerTvd } from './path';
import { say, type Speaker } from './radio';
import { Rng } from './rng';
import type { TourState } from './tour';

export type EerieId = 'strangeGas' | 'oldMine' | 'farLight';

export interface Eerie {
  id: EerieId;
  /** It may start once the hole is this deep, ft. */
  fromFt: number;
  /** When it started, game seconds; null until it does. */
  startedAt: number | null;
  /** How far through it the last step got, minutes, so nothing happens twice. */
  doneMinutes: number;
}

/** Who says each line, in order: radio.eerie.<id>.1, .2 and so on. */
const SPEAKERS: Record<EerieId, readonly Speaker[]> = {
  strangeGas: ['mudLogger', 'mudLogger', 'mudLogger'],
  oldMine: ['floorhand', 'derrickhand', 'toolpush'],
  farLight: ['floorhand', 'floorhand', 'toolpush', 'toolpush'],
};

/** This tour's eerie moment, or null. Job-board and daily wells only: never a lesson, a legend or a free-play well. */
export function drawEerie(well: WellSpec, seed: string): Eerie | null {
  if (!well.template || well.legend || well.tutorial || well.truthIsForecast) return null;
  const rng = Rng.fromSeed(`${seed}:eerie`);
  if (rng.next() >= tuning.chance) return null;
  const [lo, hi] = tuning.fromShare as [number, number];
  const fromFt = well.startDepthFt + rng.range(lo, hi) * (well.tdFt - well.startDepthFt);
  const ids: EerieId[] = [];
  // A helium well's detector shows nothing, so a gas show there would mean something else.
  if (!well.helium) ids.push('strangeGas');
  if (tuning.oldMine.regions.includes(well.region) && fromFt <= tuning.oldMine.maxFt) ids.push('oldMine');
  if (!RIGS[well.rig].offshore) ids.push('farLight');
  return ids.length === 0 ? null : { id: ids[rng.int(0, ids.length - 1)] as EerieId, fromFt, startedAt: null, doneMinutes: -1 };
}

/** True when nothing else is going on and the moment's own conditions hold. */
function mayStart(state: TourState, well: WellSpec, e: Eerie): boolean {
  if (state.mode !== 'drilling' || state.holeDepthFt < e.fromFt || state.kicks.length > 0 || state.pit.influxBbl > 0 || state.stuck.pipe) return false;
  switch (e.id) {
    case 'strangeGas':
      return !canFlow(layerAt(well, bitLayerTvd(state.path, state.holeDepthFt)));
    case 'oldMine':
      return state.holeDepthFt <= tuning.oldMine.maxFt;
    case 'farLight': {
      const [from, to] = tuning.farLight.hours as [number, number];
      const hour = ((well.start.minute + state.seconds / 60) / 60) % 24;
      return hour >= from || hour < to;
    }
  }
}

/** Moves the moment on by `dt` seconds (after state.seconds has moved): starts it, says its lines, makes its changes. */
export function updateEerie(state: TourState, well: WellSpec, dt: number): void {
  const e = state.eerie;
  if (!e) return;
  if (e.startedAt === null) {
    if (!mayStart(state, well, e)) return;
    e.startedAt = state.seconds;
  }
  const minutes = (state.seconds - e.startedAt) / 60;
  const before = e.doneMinutes;
  e.doneMinutes = minutes;
  const passed = (at: number): boolean => minutes >= at && before < at;
  const { linesAt } = tuning[e.id];

  if (e.id === 'strangeGas' && tuning.strangeGas.pulsesAt.some(passed)) state.gas.arrivedUnits += tuning.strangeGas.units;
  if (e.id === 'oldMine') {
    const { lossBbl, lossMinutes } = tuning.oldMine;
    if (minutes < lossMinutes) state.pit.gainBbl -= (lossBbl / lossMinutes) * (dt / 60);
    // Topped up: the pits read true again, so a later kick shows as it should.
    if (passed(linesAt[linesAt.length - 1] as number)) state.pit.gainBbl += lossBbl;
  }

  // With the well shut in, nobody is telling stories.
  if (state.mode === 'shutIn') return;
  linesAt.forEach((at, i) => {
    if (passed(at)) say(state.radio, state.seconds, SPEAKERS[e.id][i] as Speaker, `radio.eerie.${e.id}.${i + 1}`, i === 0 && e.id !== 'farLight' ? 'warn' : 'info', {}, 0);
  });
}

/** How bright the other rig's flare is on the horizon, 0 to 1 (the 3D view draws it). */
export function farLight(state: TourState): number {
  const e = state.eerie;
  if (e?.id !== 'farLight' || e.startedAt === null) return 0;
  const minutes = (state.seconds - e.startedAt) / 60;
  const points = tuning.farLight.brightness as [number, number][];
  const next = points.findIndex(([at]) => at > minutes);
  if (next < 0) return 0;
  const [t1, b1] = points[next]!;
  const [t0, b0] = points[Math.max(0, next - 1)]!;
  return t1 === t0 ? b1 : b0 + ((b1 - b0) * (minutes - t0)) / (t1 - t0);
}
