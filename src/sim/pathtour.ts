// Directional wells on a tour (docs/rules/FIREWEED.md, sections 2 and 3): the
// directional driller's calls, the slide under way, the section gauge and the
// in-zone footage. The formulas are src/sim/path.ts; this file keeps the
// tour's part of it out of tour.ts.
//
// Pure: no DOM, no clock, no Math.random.

import wellTuning from '../data/tuning/well.json';
import { layerAt, type WellSpec } from './data';
import { say } from './radio';
import { bitLayerTvd, curveSlideFt, lateralCall, type PathState, pathTuning, sensorOffsetFt, type Toolface, type Zone } from './path';
import { getWell, type TourState } from './tour';

/** What the section gauge shows on a directional well (docs/rules/FIREWEED.md, section 3). */
export interface SectionReading {
  /** The MWD is over its temperature rating and reads nothing: the gauge goes blank. */
  dark: boolean;
  incDeg: number;
  /** The gamma's height above the zone's centre line, ft (- below it); it reads gammaLagFt behind the bit. */
  aboveCentreFt: number;
  /** Half the zone's thickness, ft: past it the gamma reads out of zone. */
  halfFt: number;
  toolface: Toolface;
  call: PathState['call'];
  landed: boolean;
  kopFt: number;
}

/** The section gauge's readings, or null on a vertical well. */
export function sectionReading(state: TourState): SectionReading | null {
  const path = state.path;
  const well = getWell(state.wellId);
  const zone = targetZone(well);
  if (!path || !well.path || !zone) return null;
  return {
    dark: state.heat.mwdDark,
    incDeg: path.incDeg,
    aboveCentreFt: -sensorOffsetFt(path, zone),
    halfFt: (zone.baseFt - zone.topFt) / 2,
    toolface: path.toolface,
    call: path.call,
    landed: path.landed === true,
    kopFt: well.path.kopFt,
  };
}

/** True while a slide the DD called is still to do, with the bit on bottom to do it. */
export function slideDue(state: TourState): boolean {
  return state.mode === 'drilling' && (state.path?.call?.leftFt ?? 0) > 0;
}

/** True while the crew has the rotary for the called slide (the Slide button, or the assist). */
export function crewSliding(state: TourState): boolean {
  return slideDue(state) && (state.assists.ddSlides || state.path?.call?.crew === true);
}

/** The well's target zone (the layer marked `target`), or null on a well without one. */
function targetZone(well: WellSpec): Zone | null {
  const layer = well.layers.find((l) => l.target);
  return layer ? { topFt: layer.topFt, baseFt: layer.baseFt } : null;
}

/**
 * The slide under way against the DD's call: feet on the called toolface
 * count off the call; feet on the wrong toolface, or slid with no slide
 * called, get a word from him (docs/rules/FIREWEED.md, section 3).
 */
export function slideProgress(state: TourState, ft: number): void {
  const path = state.path;
  if (!path?.slide) return;
  const dd = pathTuning.dd;
  const call = path.call;
  const slidSoFar = path.slide.ft + ft;
  if (call && call.leftFt > 0) {
    if (path.toolface === call.toolface) {
      // The crew hands the rotary back by itself, so there's nothing to tell the driller.
      const byCrew = crewSliding(state);
      call.leftFt = Math.max(0, call.leftFt - ft);
      if (call.leftFt === 0 && !byCrew) say(state.radio, state.seconds, 'directional', 'radio.ddDone', 'info', {}, 0);
    } else if (slidSoFar > dd.wrongSideFt) {
      const key = call.toolface === 'high' ? 'radio.ddWantHigh' : 'radio.ddWantLow';
      say(state.radio, state.seconds, 'directional', key, 'warn', {}, dd.nagQuietSeconds);
    }
  } else if (slidSoFar > dd.overSlideFt) {
    say(state.radio, state.seconds, 'directional', 'radio.ddStopSlide', 'warn', {}, dd.nagQuietSeconds);
  }
}

/**
 * The directional driller (docs/rules/FIREWEED.md, section 3): from the
 * kickoff point he calls the slide for each stand of the curve, calls the
 * landing, then calls corrections in the lateral from the gamma, and says
 * when the bit is out of the zone or the slide is hanging up.
 */
export function directionalDriller(state: TourState, well: WellSpec, now: { sliding: boolean; setKlb: number; bitKlb: number }): void {
  const path = state.path;
  const plan = well.path;
  const zone = targetZone(well);
  if (!path || !plan || !zone || state.mode !== 'drilling') return;
  const dd = pathTuning.dd;
  const md = state.holeDepthFt;
  const hanging = now.sliding && now.setKlb >= dd.wontSlideMinKlb && now.bitKlb < dd.wontSlideShare * now.setKlb;
  if (hanging) say(state.radio, state.seconds, 'directional', 'radio.ddWontSlide', 'info', {}, dd.outQuietSeconds);
  // A called slide that hangs up (the drag holds the weight off the bit) for
  // giveUpSeconds of sliding: he calls it off. He calls it off sooner if the
  // pipe has sat dead still as long as the toolpush's sticking call
  // (well.json sticking.stillMinutes): a hung slide is how strings stick,
  // and with "DD slides for you" on the driller can't turn the pipe himself.
  const pending = path.call;
  if (pending && pending.leftFt > 0 && !hanging) pending.progressAt = state.seconds;
  const sittingStill = state.stillSeconds >= wellTuning.sticking.stillMinutes * 60;
  if (pending && pending.leftFt > 0 && hanging && (sittingStill || state.seconds - (pending.progressAt ?? pending.atSeconds) > dd.giveUpSeconds)) {
    pending.leftFt = 0;
    pending.untilMd = md + dd.settleFt;
    say(state.radio, state.seconds, 'directional', 'radio.ddGiveUp', 'warn', {}, 0);
  }
  if (md < plan.kopFt) return;
  // The MWD is dark (too hot): no surveys and no gamma, so nothing new to call until it's back.
  if (state.heat.mwdDark) return;
  const at = state.seconds;
  if (!path.landed && path.incDeg >= dd.landMinDeg) {
    path.landed = true;
    path.call = null;
    const inZone = layerAt(well, bitLayerTvd(path, md)).target === true;
    say(state.radio, at, 'directional', inZone ? 'radio.ddLanded' : 'radio.ddLandedOut', inZone ? 'info' : 'warn', { inc: Math.round(path.incDeg) }, 0);
    return;
  }
  const call = path.call;
  if (!path.landed) {
    // The curve: one call a stand, the slide for the rest of it.
    if (call && md < call.untilMd) return;
    // At the end of a stand the call waits for the connection.
    const standLeft = Math.round(state.nextConnectionFt - md);
    if (standLeft < 1) return;
    const ft = curveSlideFt(path, plan, zone, standLeft);
    const leftFt = Math.min(ft, state.nextConnectionFt - md); // a whole stand is done at the connection
    path.call = { kind: ft > 0 ? 'slide' : 'rotate', ft, leftFt, toolface: 'high', atSeconds: at, untilMd: state.nextConnectionFt };
    // Still rotating from the last stand: nothing for the driller to change.
    if (ft <= 0 && call?.kind === 'rotate') return;
    const key = ft <= 0 ? 'radio.ddCurveRotate' : ft >= standLeft ? 'radio.ddCurveAll' : 'radio.ddCurve';
    say(state.radio, at, 'directional', key, 'info', { slideFt: ft }, 0);
    return;
  }
  // The lateral: corrections from the gamma, and a word when it reads out of zone.
  const off = sensorOffsetFt(path, zone);
  const half = (zone.baseFt - zone.topFt) / 2;
  if (Math.abs(off) > half) {
    say(state.radio, at, 'directional', off > 0 ? 'radio.ddOutBelow' : 'radio.ddOutAbove', 'warn', {}, dd.outQuietSeconds);
  }
  if (call && (call.leftFt > 0 || md < call.untilMd)) return;
  const fix = lateralCall(path, zone);
  if (!fix) return;
  path.call = { kind: 'slide', ft: fix.ft, leftFt: fix.ft, toolface: fix.toolface, atSeconds: at, untilMd: md + fix.ft + dd.settleFt };
  say(state.radio, at, 'directional', fix.toolface === 'high' ? 'radio.ddHigh' : 'radio.ddLow', 'info', { slideFt: fix.ft }, 0);
}

/** The share of the lateral drilled inside the target zone, % (null with no lateral drilled). */
export function inZonePct(state: TourState): number | null {
  const path = state.path;
  if (!path || path.lateralFt <= 0) return null;
  return (100 * path.inZoneFt) / path.lateralFt;
}

/** Lateral footage, and how much of it is inside the target zone (Fireweed's in-zone %). */
export function countLateral(state: TourState, well: WellSpec, ft: number): void {
  const path = state.path;
  if (!path || path.incDeg < pathTuning.lateralFromDeg) return;
  path.lateralFt += ft;
  if (layerAt(well, bitLayerTvd(path, state.holeDepthFt)).target) path.inZoneFt += ft;
}
