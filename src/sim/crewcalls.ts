// What the crew says as the tour goes on: the routine warnings and calls on
// the radio, checked every step. The radio itself is src/sim/radio.ts; this
// file keeps the tour's calls out of tour.ts.
//
// Pure: no DOM, no clock, no Math.random.

import drill from '../data/tuning/drilling.json';
import wellTuning from '../data/tuning/well.json';
import { annularVelocityFtMin } from './drilling';
import { callThresholds } from './assists';
import { callFactor, feelBitFactor, steadyCallFactor } from './crewskill';
import tripTuning from '../data/tuning/trip.json';
import { type KillSheet } from './kill';
import { sensorFlags } from './kit';
import { say } from './radio';
import { overloaded } from './hookload';
import { coachKill, fillKillSheet, gaugesDead, kickNeedsMud, openIgnoredKick, openKick, trackOpenKick } from './killtour';
import { cleaningVelocity, holeNow, NO_MARGIN, rigOf, round1, round2, shownGasUnits, type TourState } from './tour';

/** The crew's warnings, each with a cooldown so the radio doesn't nag. */
export function crewCalls(state: TourState, sheetYours: boolean, chokeOpen: number): void {
  const t = state.seconds;
  const live = state.live;
  const shown = state.pit.shownBbl;
  const a = drill.calls;
  const at = callThresholds(state.assists);
  // A better crew calls the warning signs sooner (docs/rules/OSSARA.md, section 7).
  // Gord's steady crew calls them a little sooner again, and Shay feels a worn bit coming (docs/rules/CREW.md).
  const sooner = callFactor(state.crew.stars) * steadyCallFactor(state.crew.traits);
  at.pitGainBbl *= sooner;
  at.gasUnits *= sooner;
  at.bitPct *= feelBitFactor(state.crew.traits);
  if (shown >= at.pitGainBbl) say(state.radio, t, 'mudLogger', 'radio.pitGain', shown >= a.pitGainBbl * 2 ? 'danger' : 'warn', { bbl: round1(shown) });
  // On a trip the hand on the trip tank counts what the hole takes back, kit or no kit.
  if ((state.mode === 'trip' || state.mode === 'casing') && live.kickInHoleBbl >= tripTuning.warnGainBbl) say(state.radio, t, 'mudLogger', 'radio.tripFill', 'warn', {}, tripTuning.warnEverySeconds);
  trackOpenKick(state);
  // Losing mud while a kick needs its weight: ease the pumps, never lighten the mud.
  const hold = kickNeedsMud(state);
  if (-shown >= a.pitLossBbl) say(state.radio, t, 'mudLogger', hold ? 'radio.pitLossHold' : 'radio.pitLoss', 'warn', { bbl: round1(-shown) });
  // The floorhand sees the flowline: his call when the well gives back far
  // more than the pumps put in, however late the pits are read.
  if (state.pit.flowingHardSeconds >= a.flowingHardSeconds) say(state.radio, t, 'floorhand', 'radio.flowingHard', 'danger');
  // The flow sensor's call: more out than in, before the pits have gained enough to show.
  if (sensorFlags(state.pit.sensorSeconds)) say(state.radio, t, 'mudLogger', live.gpm > 0 ? 'radio.flowSensor' : 'radio.flowSensorOff', 'warn');
  // More weight is no answer to gas while the hole is taking mud.
  const gas = shownGasUnits(state);
  if (gas >= at.gasUnits) say(state.radio, t, 'mudLogger', live.lossBblMin > 0 ? 'radio.gasLosing' : 'radio.gas', 'warn', { units: Math.round(gas) });
  if (state.bit.lifePct <= at.bitPct && state.mode === 'drilling') say(state.radio, t, 'derrickhand', 'radio.bitWorn', 'warn', { pct: Math.round(state.bit.lifePct) });
  if (live.bitBouncing) say(state.radio, t, 'floorhand', 'radio.bitBounce', 'warn');
  const topWob = rigOf(state).wobKlb[1];
  if (state.mode === 'drilling' && overloaded(live.wobKlb, topWob)) say(state.radio, t, 'floorhand', 'radio.overload', 'warn', { klb: Math.round(live.wobKlb), maxKlb: topWob });
  // The toolpush only knows the forecast (and the shoe test), so the warning comes from that.
  const toldFracMargin = live.windowFracPpg === null ? NO_MARGIN : live.windowFracPpg - live.ecdPpg;
  if (live.gpm > 0 && toldFracMargin < a.fracMarginPpg && toldFracMargin > 0) say(state.radio, t, 'toolpush', hold ? 'radio.nearFracHold' : 'radio.nearFrac', 'warn', { ppg: round2(live.ecdPpg) });
  if (live.lossBblMin > 0) say(state.radio, t, 'mudLogger', hold ? 'radio.lossesHold' : 'radio.losses', 'danger');
  if (live.stickingRisk) say(state.radio, t, 'toolpush', 'radio.sticking', 'warn');
  // Too slow to clean this hole: the rate that lifts cuttings here (the same
  // test that builds the cuttings bed), but never more than the pumps can
  // nearly give, so a big surface hole the pumps can't clean doesn't nag.
  // It was a flat 300 gpm, which called in small hole that was cleaning fine
  // (Kelbo, 21 Dec 2026: "absolutely spammed").
  const cleanGpm = Math.min(cleaningVelocity(state) / annularVelocityFtMin(1, holeNow(state)), rigOf(state).gpm[1] * a.lowFlowShareOfMaxPumps);
  if (live.gpm > 0 && live.gpm < cleanGpm && state.mode === 'drilling' && live.wobKlb > 0) say(state.radio, t, 'toolpush', 'radio.lowFlow', 'warn');
  // A kill sheet once the pressures settle: for pressure on the gauges, or
  // for kick fluid in the hole that barely shows on them (drilling.json).
  const kickToCirculate = live.kickInHoleBbl >= drill.shutIn.kickInHoleBbl;
  if (state.mode === 'shutIn' && live.shutInSettled && !state.shutIn.announced && (live.sidppPsi + live.casingPsi > drill.shutIn.deadWithinPsi || kickToCirculate)) {
    state.shutIn.announced = true;
    fillKillSheet(state, state.shutIn.sizeBbl);
    // Shut in after all: this record takes the place of the one for leaving it open.
    if (openIgnoredKick(state)) state.kicks.pop();
    state.kicks.push({
      shutInAt: state.shutIn.startedAt,
      sizeBbl: state.shutIn.sizeBbl,
      sidppPsi: live.sidppPsi,
      sicpPsi: live.sicpPsi,
      maxCasingPsi: live.casingPsi,
      maaspPsi: live.maaspPsi,
      method: null,
      deadAt: null,
      openedAt: null,
      openedLive: false,
    });
    if (sheetYours) say(state.radio, t, 'toolpush', 'radio.killSheetYours', 'warn', {}, 0);
    else say(state.radio, t, 'toolpush', 'radio.shutInRead', 'warn', { sidpp: Math.round(live.sidppPsi), sicp: Math.round(live.sicpPsi), kmw: state.killSheet?.mixPpg ?? round1(live.killMudPpg + 0.05) }, 0);
    // On the semi: the choke line's friction, and the casing to hold as the pumps come up.
    const sheet = state.killSheet as KillSheet | null;
    if (sheet?.clfPsi !== undefined && !sheetYours) {
      const params = { clf: Math.round(sheet.clfPsi), start: Math.round(sheet.startCasingPsi ?? 0), spm: sheet.scrSpm };
      say(state.radio, t, 'toolpush', sheet.scrSpm < wellTuning.kill.scrSpm ? 'radio.clfSlow' : 'radio.clfRead', 'warn', params, 0);
    }
  }
  const wellDead = gaugesDead(state) && live.kickInHoleBbl < drill.shutIn.kickInHoleBbl;
  if (state.mode === 'shutIn' && state.shutIn.announced && live.gpm <= 0 && wellDead) {
    say(state.radio, t, 'toolpush', 'radio.wellDead', 'info');
    const kick = openKick(state);
    if (kick && kick.deadAt === null) kick.deadAt = t;
    if (state.kill) state.kill.phase = 'dead';
  }
  coachKill(state, wellDead, chokeOpen > 0);
}
