// The rig's timed jobs on a tour: connections, flow checks, trips, casing and
// the leak-off test, counting down and handing over to what comes next. The
// crew's own rules are src/sim/crew.ts; this file keeps the tour's part of it
// out of tour.ts.
//
// Pure: no DOM, no clock, no Math.random.

import casingTuning from '../data/tuning/casing.json';
import drill from '../data/tuning/drilling.json';
import wellTuning from '../data/tuning/well.json';
import { type BitType, layerAt, type RegionSpec, RIGS, type WellSpec } from './data';
import { createColumn } from './column';
import { thawCementFactor } from './arctic';
import { annulusBbl, clamp } from './drilling';
import { casingRunFactor, tripFactor } from './kit';
import { washoutCementFactor } from './salt';
import { slowRateDue, takeSlowRate } from './kill';
import { bitFor, holeInFor } from './plan';
import { say } from './radio';
import { type RngStreams } from './rng';
import { craneLift } from './seatour';
import { trueLayerAt } from './truth';
import {
  bitMarginPpg,
  connectionSeconds,
  geometryNow,
  holeNow,
  nextCasingFt,
  pullCall,
  restingMode,
  round1,
  shoeMaaspPsi,
  stringPpgOf,
  type TourState,
} from './tour';

export function tickMode(state: TourState, well: WellSpec, streams: RngStreams, jobSeconds: number): void {
  const t = state.seconds;
  // Flow with the pumps off (the step that starts an automatic check still
  // has the pumps' returns in it).
  if (state.mode === 'flowCheck' && state.live.gpm <= 0 && state.live.flowOutBblMin > drill.flowCheck.flowingBblPerMin) {
    state.flowCheck.sawFlow = true;
  }
  if (state.modeSecondsLeft <= 0) return;
  // Stuck on a connection or a trip: nothing moves until the string is free.
  if (state.stuck.pipe && (state.mode === 'connection' || state.mode === 'trip')) return;
  state.modeSecondsLeft -= Math.min(state.modeSecondsLeft, jobSeconds);
  if (state.modeSecondsLeft > 0) return;

  switch (state.mode) {
    case 'connection': {
      state.mode = 'drilling';
      // The crew takes a fresh slow pump rate when the last one is stale.
      const stringPpg = stringPpgOf(state.column);
      if (slowRateDue(state.scr, stringPpg, state.holeDepthFt)) {
        state.scr = takeSlowRate(stringPpg, state.holeDepthFt);
        say(state.radio, t, 'derrickhand', 'radio.scr', 'info', { psi: Math.round(state.scr.psi), spm: wellTuning.kill.scrSpm }, 0);
      }
      // A thin overbalance shows up as a gas spike a bottoms-up later.
      const g = drill.gas;
      const margin = Math.min(state.live.staticMarginPpg, bitMarginPpg(state));
      if (margin < g.connectionGasMarginPpg) {
        const thin = 1 - clamp(margin / g.connectionGasMarginPpg, 0, 1);
        const units = g.connectionMin + (g.connectionMax - g.connectionMin) * thin * streams.gas.range(0.7, 1);
        state.gas.parcels.push({ units, outAtBbl: state.circulatedBbl + annulusBbl(state.holeDepthFt, holeNow(state)) });
      }
      break;
    }
    case 'flowCheck':
      say(state.radio, t, 'toolpush', state.flowCheck.sawFlow ? 'radio.flowCheckFlowing' : 'radio.flowCheckStatic', state.flowCheck.sawFlow ? 'danger' : 'info', {}, 0);
      if (state.flowCheck.thenConnection) {
        // An automatic flow check runs on into the connection it came before.
        state.flowCheck.thenConnection = false;
        state.mode = 'connection';
        state.modeSecondsLeft = connectionSeconds(state);
      } else {
        state.mode = 'drilling';
      }
      break;
    case 'trip':
      state.mode = restingMode(state, well);
      newBit(state, state.bit.type);
      say(state.radio, t, 'toolpush', 'radio.tripDone', 'info', {}, 0);
      break;
    case 'casing':
      setShoe(state, well, streams);
      state.mode = 'drilling';
      say(state.radio, t, 'toolpush', 'radio.casingDone', 'info', { depthFt: state.shoe.ft, newFt: casingTuning.newHoleFt }, 0);
      break;
    case 'leakOff': {
      const shoe = state.shoe;
      shoe.testedPpg = shoe.strengthPpg;
      state.mode = 'drilling';
      const maasp = Math.round(shoeMaaspPsi(shoe, stringPpgOf(state.column)));
      const params = { ppg: round1(shoe.strengthPpg), maasp };
      if (shoe.poorCement) say(state.radio, t, 'toolpush', 'radio.leakOffPoor', 'warn', { ...params, forecast: round1(shoe.forecastPpg) }, 0);
      else say(state.radio, t, 'toolpush', 'radio.leakOff', 'info', params, 0);
      break;
    }
    default:
      break;
  }
}

/** A new bit on the string, paid for. */
export function newBit(state: TourState, type: BitType): void {
  state.bit = { type, lifePct: 100, ftDrilled: 0, count: state.bit.count + 1 };
  state.money.bits += drill.bit.price[type];
}

function setShoe(state: TourState, well: WellSpec, streams: RngStreams): void {
  const c = casingTuning;
  const ft = nextCasingFt(state, well);
  // Cement over washed-out salt fills a wider, ragged hole: a poor job is likelier.
  // Frostbank: cement across thawed permafrost is likelier poor too (FROSTBANK.md, section 4).
  const acrossThaw = state.arctic && well.permafrostBaseFt !== undefined && state.shoe.ft < well.permafrostBaseFt && ft >= well.permafrostBaseFt;
  const thaw = acrossThaw ? thawCementFactor(state.arctic?.thawPct ?? 0) : 1;
  const poor = streams.rock.next() < c.poorCementChance * washoutCementFactor(state.salt) * thaw;
  const [minPpg, maxPpg] = c.poorCementPpg as [number, number];
  const weaker = poor ? streams.rock.range(minPpg, maxPpg) : 0;
  state.shoe = {
    ft,
    strengthPpg: trueLayerAt(state.truth.layers, ft).fracPpg - weaker,
    testedPpg: null,
    forecastPpg: layerAt(well, ft).fracPpg,
    poorCement: poor,
    broken: false,
  };
  const rig = RIGS[well.rig];
  const holeBefore = holeInFor(rig, state.casing.next, state.plan.casingPoints);
  state.casing = { next: state.casing.next + 1, paid: false };
  // The string was out of the hole anyway: a new bit goes back in, the plan's pick for this section.
  newBit(state, bitFor(state.plan, state.casing.next));
  state.hole = { cuttingsPct: 0, swellPct: 0 };
  // Into a smaller hole (the triple, after its intermediate casing): the
  // casing job circulated the hole, so it starts again full of the pit mud.
  if (holeInFor(rig, state.casing.next, state.plan.casingPoints) !== holeBefore) {
    state.column = createColumn(geometryNow(state, rig), state.mud.ppg);
  }
}

/** Mud forced into the rock under the shoe: it breaks down, holds less from now on, and the crew knows it. */
export function breakShoe(state: TourState, stringPpg: number): void {
  const shoe = state.shoe;
  shoe.broken = true;
  shoe.strengthPpg -= casingTuning.brokenDropPpg;
  shoe.testedPpg = shoe.strengthPpg;
  say(state.radio, state.seconds, 'toolpush', 'radio.shoeBroken', 'danger', {
    ppg: round1(shoe.strengthPpg),
    maasp: Math.round(shoeMaaspPsi(shoe, stringPpg)),
  }, 0);
}

/** A casing job's hours: the pipe handler speeds the trips and the run; the cement sets in its own time. */
export function casingJobHours(state: TourState): number {
  const c = casingTuning;
  return (state.holeDepthFt / 1000) * (drill.bit.tripHoursPer1000Ft * tripFactor(state.kit) + c.runHoursPer1000Ft * casingRunFactor(state.kit)) + c.cementHours;
}

/**
 * Starts the casing job at a casing point: paid once (even if a shut-in
 * interrupts it and it starts again), then the bit trips out, the casing is
 * run and cemented, and the bit trips back in. Offshore the casing comes
 * aboard by crane first.
 */
export function startCasingJob(state: TourState, well: WellSpec, region: RegionSpec, streams: RngStreams): void {
  const c = casingTuning;
  const ft = state.holeDepthFt;
  if (!state.casing.paid) {
    state.money.casing += ft * c.dollarsPerFt + c.cementJobDollars;
    state.casing.paid = true;
  }
  craneLift(state, well, region, streams.incident);
  const hours = casingJobHours(state);
  state.mode = 'casing';
  state.modeSecondsLeft = hours * 3600;
  pullCall(state, well);
  say(state.radio, state.seconds, 'toolpush', 'radio.casingStart', 'info', { hours: round1(hours) }, 0);
}
