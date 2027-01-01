// Kicks and kills on a tour: opening the kick record, filling in the kill
// sheet, running the kill's phases, the toolpush's coaching and the report's
// kick list. The formulas are src/sim/kill.ts; this file keeps the tour's
// part of it out of tour.ts.
//
// Pure: no DOM, no clock, no Math.random.

import alarmTuning from '../data/tuning/alarms.json';
import drill from '../data/tuning/drilling.json';
import wellTuning from '../data/tuning/well.json';
import { annulusCapacityBbl } from './column';
import { RIGS } from './data';
import { chokeLineFrictionPsi, killRateShare } from './offshore';
import {
  advanceKill,
  atKillWeight,
  checkSheet,
  kickGrade,
  type KickRecord,
  type KillEvent,
  type KillSheet,
  makeKillSheet,
  SHEET_LINES,
  type SheetEntries,
  type SheetMarks,
  slowRateGpm,
  startKill,
} from './kill';
import { say } from './radio';
import { landingMdFt, tvdAt } from './path';
import { coachTuning, geometryOf, getWell, openPorePpg, profileNow, stringMarginPpg, stringPpgOf, type TourState } from './tour';

/**
 * The driller hands their kill sheet to the toolpush to check (Senior
 * driller and up). The toolpush says whether it checks out; the marks say
 * which lines are off. Null when there's no kill sheet for this shut-in.
 * Nothing in the tour changes but the radio: the sim always kills on the
 * toolpush's own working, and a sheet that checks out matches it.
 */
export function checkKillSheet(state: TourState, entries: SheetEntries): SheetMarks | null {
  const sheet = state.killSheet;
  if (state.mode !== 'shutIn' || !sheet || sheet.atSeconds < state.shutIn.startedAt) return null;
  const marks = checkSheet(sheet, entries);
  const right = SHEET_LINES.every((line) => marks[line]);
  say(state.radio, state.seconds, 'toolpush', right ? 'radio.killSheetRight' : 'radio.killSheetWrong', 'info', {}, 0);
  return marks;
}

/** Both gauges read (next to) nothing. On its own that doesn't mean the well is dead: see gaugesDead. */
function gaugesNearZero(state: TourState): boolean {
  const near = drill.shutIn.deadWithinPsi;
  return state.live.sidppPsi <= near && state.live.casingPsi <= near;
}

/**
 * Both gauges read nothing (or only the drillpipe does, on heavier mud
 * outside it) and the mud is holding the well. An open choke
 * with the pumps off bleeds both gauges to zero while the well flows out
 * through it, so the open rock mustn't be pushing in by more than the
 * gauges could hide either (the first tour called that "Well's dead" with
 * the kick untreated; play audit, 21 Dec 2026).
 */
export function gaugesDead(state: TourState): boolean {
  const { poreMarginPpg, tvdFt } = state.live;
  const near = drill.shutIn.deadWithinPsi;
  const pushingInPsi = -poreMarginPpg * wellTuning.psiPerFtPerPpg * tvdFt;
  if (pushingInPsi > near) return false;
  // Nothing on the casing but the drillpipe still reads: the mud outside the
  // pipe is a touch heavier than the mud in it and pushes back up the string.
  // No choke can bleed that off, so with mud in the pipe that holds the rock
  // it counts as dead (balance run, 22 Dec 2026: a Grey Banks well sat at
  // 54 psi for two hours, was opened up as live, and kicked on every trip).
  return gaugesNearZero(state) || (state.live.casingPsi <= near && stringMarginPpg(state) >= -wellTuning.kill.trappedMarginPpg);
}

/**
 * True once a kick has been killed and the well is still shut in, dead:
 * nothing is left to do but open up and drill on (the screen's Back to
 * drilling). A shut-in that found no kick doesn't count.
 */
export function killedAndDead(state: TourState): boolean {
  return state.mode === 'shutIn' && !!openKick(state)?.deadAt && state.live.kickInHoleBbl < drill.shutIn.kickInHoleBbl && gaugesDead(state);
}

/** The kick record for the present shut-in, if the shut-in found a kick. */
export function openKick(state: TourState): KickRecord | undefined {
  const last = state.kicks[state.kicks.length - 1];
  return last && !last.ignored && last.shutInAt === state.shutIn.startedAt && last.openedAt === null ? last : undefined;
}

/** The kick being left open right now, if there is one (trackOpenKick). */
export function openIgnoredKick(state: TourState): KickRecord | undefined {
  const last = state.kicks[state.kicks.length - 1];
  return last?.ignored && last.openedAt === null ? last : undefined;
}

/**
 * A kick nobody shuts in goes on the record too (Kelbo, 21 Dec 2026). It
 * starts when the pit gauge the driller sees reaches the red KICK lamp with
 * something new in the hole since the well was last opened up, keeps the
 * biggest gain, and closes when the gain is back under the amber lamp, so a
 * later kick is its own.
 */
export function trackOpenKick(state: TourState): void {
  if (state.mode === 'shutIn') return;
  const lamp = alarmTuning.kick;
  const shown = state.pit.shownBbl;
  const open = openIgnoredKick(state);
  if (open) {
    open.sizeBbl = Math.max(open.sizeBbl, state.pit.gainBbl);
    if (shown < lamp.warnGainBbl) open.openedAt = state.seconds;
    return;
  }
  if (shown < lamp.dangerGainBbl || state.pit.influxBbl - state.pit.kickBaseBbl < drill.shutIn.kickInHoleBbl) return;
  state.kicks.push({
    shutInAt: state.seconds,
    sizeBbl: Math.max(shown, state.pit.gainBbl),
    sidppPsi: 0,
    sicpPsi: 0,
    maxCasingPsi: 0,
    maaspPsi: state.live.maaspPsi,
    method: null,
    deadAt: null,
    openedAt: null,
    openedLive: false,
    ignored: true,
  });
  say(state.radio, state.seconds, 'toolpush', 'radio.kickOpen', 'danger', {}, 0);
}

/**
 * Whether lighter mud would let a kick in (again), as far as the crew knows:
 * the well is kicking with no kill sheet read yet, or the pits are no heavier
 * than the kill mud this hole's last kick asked for. While it holds, nobody
 * answers lost returns with "cut the weight": a badly choked kill breaks down
 * the shoe, and the crew used to ask for kill mud and lighter mud at once
 * (AI playtest, 22 Dec 2026). Casing set past the kick clears it.
 */
export function kickNeedsMud(state: TourState): boolean {
  if (openIgnoredKick(state) || (state.mode === 'shutIn' && !state.shutIn.announced)) return true;
  const sheet = state.killSheet;
  return sheet !== null && sheet.depthFt > state.shoe.ft && state.mud.ppg <= sheet.mixPpg + wellTuning.kill.weightTolerancePpg;
}

/** The toolpush fills in the kill sheet from the settled shut-in pressures. */
export function fillKillSheet(state: TourState, sizeBbl: number): void {
  const geo = geometryOf(state);
  // On the semi with the BOP shut, the choke line's friction at the slow rate.
  const line = state.riser?.isolated ? geo.riser ?? null : null;
  const mudPpg = stringPpgOf(state.column);
  const clfPsi = line ? chokeLineFrictionPsi(mudPpg, slowRateGpm(), line.bottomFt, RIGS[getWell(state.wellId).rig].offshore?.chokeLineIdIn) : 0;
  // A tight zone a hair over the mud builds pressure so slowly that the
  // drillpipe still reads nothing. With the mud already on a mixing step the
  // sheet asked for the same mud again, and the well flowed as soon as it was
  // opened (balance run, 21 Dec 2026: 90 small kicks in a row at one casing point).
  const hidden = state.live.sidppPsi <= drill.shutIn.deadWithinPsi;
  state.killSheet = makeKillSheet({
    ...(hidden ? { floorPpg: openPorePpg(state) } : {}),
    ...(line ? { clfPsi, rateShare: killRateShare(state.live.sicpPsi, clfPsi) } : {}),
    atSeconds: state.seconds,
    depthFt: state.holeDepthFt,
    sidppPsi: state.live.sidppPsi,
    sicpPsi: state.live.sicpPsi,
    gainBbl: sizeBbl,
    mudPpg: stringPpgOf(state.column),
    scr: state.scr,
    stringBbl: geo.stringBblPerFt * geo.depthFt,
    annulusBbl: annulusCapacityBbl(geo),
    shoeFt: state.shoe.ft,
    shoePpg: state.shoe.testedPpg ?? state.shoe.forecastPpg,
    ...(state.path ? { tvdFt: state.path.tvdFt, bends: bendsOf(state) } : {}),
  });
}

/** Where a directional well's hole bends, for the kill schedule: the KOP and the end of the curve, as drilled. */
function bendsOf(state: TourState): { md: number; tvd: number }[] {
  const plan = getWell(state.wellId).path;
  const profile = profileNow(state);
  if (!plan || !profile) return [];
  const md = [plan.kopFt, landingMdFt(plan)].filter((m) => m < state.holeDepthFt);
  return md.map((m) => ({ md: m, tvd: tvdAt(profile, m) }));
}

/**
 * Shut in with the pumps on: start a kill once there's a kill sheet for
 * this shut-in (the mud in the pits says which method), then count the
 * strokes and say when each stage comes round.
 */
export function runKill(state: TourState, pumpedBbl: number): void {
  const sheet = state.killSheet;
  if (pumpedBbl <= 0 || !sheet || sheet.atSeconds < state.shutIn.startedAt) return;
  const t = state.seconds;
  const toBit = Math.round(sheet.strokesToBit);
  const round = Math.round(sheet.strokesToBit + sheet.strokesBitToSurface);
  if (!state.kill) {
    state.kill = startKill(sheet, state.mud.ppg, t);
    const kick = openKick(state);
    if (kick) kick.method = state.kill.method;
    if (state.kill.method === 'waitWeight') {
      say(state.radio, t, 'toolpush', 'radio.killStartWW', 'info', { icp: Math.round(sheet.icpPsi), fcp: Math.round(sheet.fcpPsi), strokes: toBit }, 0);
    } else {
      say(state.radio, t, 'toolpush', 'radio.killStartDrillers', 'info', { icp: Math.round(sheet.icpPsi), strokes: round }, 0);
    }
  }
  const events = advanceKill(state.kill, sheet, pumpedBbl, state.mud.ppg);
  const params: Record<KillEvent, Record<string, number>> = {
    killMudAtBit: { fcp: Math.round(sheet.fcpPsi) },
    kickOut: { kmw: sheet.mixPpg },
    secondCirculation: { kmw: sheet.mixPpg, icp: Math.round(sheet.icpPsi), fcp: Math.round(sheet.fcpPsi) },
    killMudAtSurface: {},
  };
  // Kill mud round wants the pumps stopped: coachKill repeats that one if they aren't.
  for (const e of events) {
    if (e === 'kickOut') state.kill.kickOutAt = t;
    // The guided tour's own card says it, and keeps the pumps on: his "stop the pumps" right after it was two orders at once.
    if (e === 'kickOut' && getWell(state.wellId).guide) continue;
    say(state.radio, t, 'toolpush', `radio.${e}`, e === 'killMudAtSurface' ? 'warn' : 'info', params[e], e === 'killMudAtSurface' ? wellTuning.kill.coachRepeatSeconds : 0);
  }
}

/** The toolpush's calls for a kill gone off its schedule. */
const DRIFT_CALLS = ['radio.killRate', 'radio.killHigh', 'radio.killLow'];

/**
 * The toolpush on the kill: the pump rate, then the drillpipe gauge against
 * the schedule. After kill mud is round and the gauges settle with pressure
 * still on, a new kill sheet goes up.
 */
export function coachKill(state: TourState, wellDead: boolean, chokeOpen: boolean): void {
  const kill = state.kill;
  const sheet = state.killSheet;
  const k = { ...wellTuning.kill, ...coachTuning(state) };
  const live = state.live;
  const t = state.seconds;
  // Waiting on kill mud with gas in the hole: both gauges climb as it
  // migrates, and the shoe takes the strain. Bleed to hold the drillpipe.
  if (state.mode === 'shutIn' && sheet && sheet.atSeconds >= state.shutIn.startedAt && live.gpm <= 0 && kill?.phase !== 'check') {
    if (live.sidppPsi > sheet.sidppPsi + k.bleedAbovePsi) {
      say(state.radio, t, 'toolpush', 'radio.bleed', 'warn', { sidpp: Math.round(sheet.sidppPsi) }, k.coachRepeatSeconds);
    }
  }
  // The choke open with the pumps off: both gauges fall to zero, but only
  // because the well is flowing out through the choke and more is coming in.
  // He lets the moment before the pumps come on go by: it takes more kick to say so.
  const more = state.pit.gainBbl - state.shutIn.sizeBbl > drill.shutIn.kickInHoleBbl;
  if (state.mode === 'shutIn' && state.shutIn.announced && live.gpm <= 0 && chokeOpen && more && gaugesNearZero(state) && !gaugesDead(state)) {
    say(state.radio, t, 'toolpush', 'radio.chokeFlowing', 'warn', {}, k.coachRepeatSeconds);
    return;
  }
  if (state.mode !== 'shutIn' || !kill || !sheet) return;
  // Between circulations the kill waits on kill mud for as long as it takes.
  // Set a tenth of a ppg short it never starts again, so he says what's missing.
  if (kill.phase === 'weightUp' && t - (kill.kickOutAt ?? kill.startedAt) >= k.coachEverySeconds) {
    if (!atKillWeight(sheet, state.mud.targetPpg)) say(state.radio, t, 'toolpush', 'radio.killMudShort', 'warn', { ppg: state.mud.targetPpg, kmw: sheet.mixPpg }, k.coachRepeatSeconds);
    else if (live.gpm <= 0 && atKillWeight(sheet, state.mud.ppg)) say(state.radio, t, 'toolpush', 'radio.killMudReady', 'info', { kmw: sheet.mixPpg }, k.coachRepeatSeconds);
  }
  if (kill.phase === 'check' && live.gpm <= 0 && live.shutInSettled && !wellDead) {
    // Kill mud all round and the drillpipe heavy enough, yet both gauges
    // read: the choke was shut on the pumps' friction pressure. That's
    // trapped, not the formation: bleed it off, and it stays off.
    if (stringMarginPpg(state) >= -k.trappedMarginPpg && live.kickInHoleBbl < drill.shutIn.kickInHoleBbl) {
      say(state.radio, t, 'toolpush', 'radio.trapped', 'warn', { psi: Math.round(live.sidppPsi) }, k.coachEverySeconds);
      return;
    }
    fillKillSheet(state, 0);
    state.kill = null;
    const next = state.killSheet as KillSheet | null;
    say(state.radio, t, 'toolpush', 'radio.killNotDead', 'warn', {
      sidpp: Math.round(live.sidppPsi),
      sicp: Math.round(live.sicpPsi),
      kmw: next ? next.mixPpg : sheet.mixPpg,
    }, 0);
    return;
  }
  // Still pumping with kill mud round: say it again now and then.
  if (kill.phase === 'check' && live.gpm > 0) {
    say(state.radio, t, 'toolpush', 'radio.killMudAtSurface', 'warn', {}, k.coachRepeatSeconds);
    return;
  }
  if (live.gpm <= 0 || live.killTargetPsi === null) return;
  // Bringing the pumps up: the choke should hold the casing where it was.
  if (t - kill.startedAt < k.coachGraceSeconds) {
    // On the semi the casing is held at SICP less the choke line's friction.
    const hold = sheet.startCasingPsi ?? sheet.sicpPsi;
    if (live.casingPsi > hold + k.coachTolerancePsi) {
      say(state.radio, t, 'toolpush', 'radio.killStartHigh', 'warn', { sicp: Math.round(hold) }, k.coachEverySeconds);
    }
    return;
  }
  // Kick's out and the pumps are coming off to weight up, as he asked: no schedule to hold.
  const slow = Math.abs(live.spm - sheet.scrSpm) > sheet.scrSpm * k.coachRateShare;
  if (slow && kill.phase === 'weightUp') return;
  // One call for each drift: back on schedule clears it (coachedAt 0), and
  // a drift of another kind is a new one.
  const last = state.radio.calls.filter((c) => DRIFT_CALLS.includes(c.key)).at(-1)?.key;
  const callDrift = (key: string, params: Record<string, number>): void => {
    if (key === last && kill.coachedAt > 0 && t - kill.coachedAt < k.coachRepeatSeconds) return;
    if (say(state.radio, t, 'toolpush', key, 'warn', params, k.coachEverySeconds)) kill.coachedAt = t;
  };
  if (slow) {
    // The fader reads gpm, so the call gives both (to the fader's 10 gpm).
    const gpm = Math.round((sheet.scrSpm * wellTuning.geometry.pumpBblPerStroke * 42) / 10) * 10;
    callDrift('radio.killRate', { spm: sheet.scrSpm, gpm });
    return;
  }
  const off = live.sppPsi - live.killTargetPsi;
  if (Math.abs(off) <= k.coachTolerancePsi) {
    if (Math.abs(off) <= k.coachTolerancePsi * k.coachBackShare) kill.coachedAt = 0;
    return;
  }
  callDrift(off > 0 ? 'radio.killHigh' : 'radio.killLow', { psi: Math.round(live.sppPsi), target: Math.round(live.killTargetPsi) });
}

/** The pumps are only just on and the casing is holding: the gauges are still climbing to where the choke will hold them. */
export function killSettling(state: TourState): boolean {
  const { kill, killSheet: sheet, live } = state;
  const k = wellTuning.kill;
  if (!kill || !sheet || state.seconds - kill.startedAt >= k.coachGraceSeconds) return false;
  // Casing well over where it started: the choke is too far shut, and coachKill says so.
  return live.casingPsi <= (sheet.startCasingPsi ?? sheet.sicpPsi) + k.coachTolerancePsi;
}

/**
 * Whether a call is about a kill drifting off its schedule, and the drift is
 * over: the strip drops it, so it never says "open the choke" with the
 * drillpipe back on the line.
 */
export function driftOver(state: TourState, key: string): boolean {
  if (!DRIFT_CALLS.includes(key)) return false;
  const { live } = state;
  if (state.mode !== 'shutIn' || !state.kill || live.gpm <= 0 || live.killTargetPsi === null) return true;
  return killOnSchedule(state);
}

/**
 * True while a kill is being pumped the way it should be: the pumps near the
 * kill rate, the drillpipe on its schedule and the casing under the shoe's
 * limit. The clock may run Fast then (clock.ts); any drift hands it back.
 */
export function killOnSchedule(state: TourState): boolean {
  const { kill, killSheet: sheet, live } = state;
  const k = wellTuning.kill;
  return (
    state.mode === 'shutIn' &&
    !!kill &&
    !!sheet &&
    (kill.phase === 'circulating' || kill.phase === 'weightUp') &&
    live.killTargetPsi !== null &&
    state.seconds - kill.startedAt >= k.coachGraceSeconds &&
    Math.abs(live.spm - sheet.scrSpm) <= sheet.scrSpm * k.coachRateShare &&
    Math.abs(live.sppPsi - live.killTargetPsi) <= k.coachTolerancePsi &&
    live.casingPsi < live.maaspPsi
  );
}

/** How the tour's kicks were handled, for the report. */
export function kickReport(state: TourState): { kick: KickRecord; grade: ReturnType<typeof kickGrade> }[] {
  return state.kicks.map((kick) => ({ kick, grade: kickGrade(kick) }));
}
