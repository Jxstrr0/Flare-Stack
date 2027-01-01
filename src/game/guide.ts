// The guided first tour (plan v2, "Teaching and assists"): on a well with a
// `guide` block, the toolpush takes the player through the job one control at
// a time. Two kinds of moment (Kelbo, 21 Dec 2026: teach the faders, and give
// one instruction at a time in the kill):
//
// Hands-on steps (HANDS_ON): the clock runs and the card stays up until the
// player has done it; a tap on the card doesn't skip it.
//
//   pumps, rotary, weight    the first tour starts with all three at zero
//   killChoke, killPumps     the kill's first two moves, in the right order
//   weightUp                 kill mud: the mud fader up to kill weight (below)
//
// Stops: the clock waits until the player carries on or uses the control.
//
//   rate         making hole: what the Rate readout says
//   connection   the first connection: pumps off, watch the pit
//   flowCheck    the drilling break into the sand: tap Flow check
//   gain         the well flows: hold Shut in
//   killSheet    shut in and the sheet's up: open the Kill tab
//   killHold     the pumps are up: hold the drillpipe on the chart's line
//   killFast     holding it: 4x runs the pumping
//   dead         the well's dead: open up and drill on
//   td           at TD: tap Run casing to hand the well over
//
// Two more stand outside that order: `brake`, the first time the brake
// handle holds the weight (the landscape cab, milestone 9), shown whenever
// that first happens while drilling; and `weightUp`, on a driller's method
// kill (the pumps came on before the kill mud was mixed) when the first
// circulation has the kick out and the pits need weighting up. A wait and
// weight kill never needs it (Kelbo picked the TD and weight-up cards after
// the tutorial check, 21 Dec 2026).
//
// This file only reads the tour and decides which moment is due. main.ts
// stops the clock while a stop shows; the screen shows the words and the ring
// around the control. Each moment shows once. A later moment marks the
// earlier ones seen, so a player who shuts in early skips "gain".

import { atKillWeight, slowRateGpm } from '../sim/kill';
import { getWell, type Inputs, type TourState } from '../sim/tour';
import { killOnSchedule } from '../sim/killtour';
import guideTuning from '../data/tuning/guide.json';

export type GuideId =
  | 'pumps'
  | 'rotary'
  | 'weight'
  | 'rate'
  | 'connection'
  | 'flowCheck'
  | 'gain'
  | 'killSheet'
  | 'killChoke'
  | 'killPumps'
  | 'killHold'
  | 'killFast'
  | 'dead'
  | 'td'
  | 'brake'
  | 'weightUp';

/** The moments in the order they come in a tour (the brake and weight-up moments are outside it). */
export const GUIDE_ORDER: readonly GuideId[] = [
  'pumps',
  'rotary',
  'weight',
  'rate',
  'connection',
  'flowCheck',
  'gain',
  'killSheet',
  'killChoke',
  'killPumps',
  'killHold',
  'killFast',
  'dead',
  'td',
];

/** Steps the player does with the clock running; the card waits for them. */
const HANDS_ON: readonly GuideId[] = ['pumps', 'rotary', 'weight', 'killChoke', 'killPumps', 'weightUp'];

/** The first three, done while drilling. */
const FADER_STEPS: readonly GuideId[] = ['pumps', 'rotary', 'weight'];

/** The kill's first steps wait for the kill sheet's own card. */
const AFTER: Partial<Record<GuideId, GuideId>> = { killChoke: 'killSheet', killPumps: 'killSheet' };

/** The control each moment points at (the screen finds the element). */
export type GuideTarget =
  | 'pumps'
  | 'rotary'
  | 'wob'
  | 'rate'
  | 'pit'
  | 'flowCheck'
  | 'shutIn'
  | 'killTab'
  | 'choke'
  | 'killRate'
  | 'killChart'
  | 'speed'
  | 'openUp'
  | 'brake'
  | 'runCasing'
  | 'mud';

export const GUIDE_TARGET: Record<GuideId, GuideTarget> = {
  pumps: 'pumps',
  rotary: 'rotary',
  weight: 'wob',
  rate: 'rate',
  connection: 'pit',
  flowCheck: 'flowCheck',
  gain: 'shutIn',
  killSheet: 'killTab',
  killChoke: 'choke',
  killPumps: 'killRate',
  killHold: 'killChart',
  killFast: 'speed',
  dead: 'openUp',
  td: 'runCasing',
  brake: 'brake',
  weightUp: 'mud',
};

export interface GuideState {
  /** Moments already shown (or skipped past). */
  seen: GuideId[];
  /** The moment on screen now; null while playing. */
  showing: GuideId | null;
}

/** A fresh guide for a tour, or null if the well isn't a guided one. */
export function createGuide(tour: TourState): GuideState | null {
  return getWell(tour.wellId).guide ? { seen: [], showing: null } : null;
}

/** The words a moment's card shows, by their string key. Holding the kill, "right on the line" is only for a drillpipe that is. */
export function guideWords(id: GuideId, tour: TourState): string {
  const { sppPsi, killTargetPsi } = tour.live;
  const near = id === 'killFast' && killTargetPsi !== null && Math.abs(sppPsi - killTargetPsi) > guideTuning.onLinePsi;
  return near ? 'guide.killFastNear' : `guide.${id}`;
}

/** Where a hands-on step wants its fader, for the dashed line on it (null for a step with no fader to set). */
export function guideAim(id: GuideId | null): Partial<Inputs> | null {
  switch (id) {
    case 'pumps':
      return { gpm: guideTuning.gpm };
    case 'rotary':
      return { rpm: guideTuning.rpm };
    case 'weight':
      return { wobKlb: guideTuning.brakeWobKlb };
    case 'killChoke':
      return { chokeOpen: guideTuning.chokeOpen };
    default:
      return null;
  }
}

/** True while the card on screen stops the clock (a hands-on step doesn't). */
export function guideStops(guide: GuideState | null | undefined): boolean {
  return !!guide?.showing && !HANDS_ON.includes(guide.showing);
}

/** True while the card only goes away by doing what it says: a hands-on step, or the first Shut in. */
export function guideWaits(id: GuideId): boolean {
  return id === 'gain' || HANDS_ON.includes(id);
}

/** Whether the player has done a hands-on step, or it no longer applies. */
function handsOnDone(id: GuideId, tour: TourState, chokeOpen: number): boolean {
  const near = guideTuning.nearShare;
  const { live, mode } = tour;
  switch (id) {
    case 'pumps':
      return mode !== 'drilling' || live.gpm >= guideTuning.gpm * near;
    case 'rotary':
      return mode !== 'drilling' || live.rpm >= guideTuning.rpm * near;
    case 'weight':
      return mode !== 'drilling' || live.wobKlb >= guideTuning.brakeWobKlb * near;
    case 'killChoke':
      return mode !== 'shutIn' || tour.kill !== null || chokeOpen >= guideTuning.chokeOpen * near;
    case 'killPumps':
      return mode !== 'shutIn' || live.gpm >= slowRateGpm() * near;
    case 'weightUp':
      // A tenth of a ppg short and the second circulation never starts, so this one has to be right.
      return tour.kill?.phase !== 'weightUp' || !tour.killSheet || atKillWeight(tour.killSheet, tour.mud.targetPpg);
    default:
      return true;
  }
}

/** Whether a moment's sign is on the tour now. */
function due(id: GuideId, tour: TourState, chokeOpen: number): boolean {
  const well = getWell(tour.wellId);
  const done = (step: GuideId): boolean => handsOnDone(step, tour, chokeOpen);
  switch (id) {
    // One fader at a time: each step waits for the one before it.
    case 'pumps':
      return !done('pumps');
    case 'rotary':
      return done('pumps') && !done('rotary');
    case 'weight':
      return done('pumps') && done('rotary') && !done('weight');
    case 'rate':
      return tour.mode === 'drilling' && tour.holeDepthFt >= well.startDepthFt + guideTuning.rateAfterFt;
    case 'connection':
      return tour.mode === 'connection';
    case 'flowCheck':
      return tour.mode === 'drilling' && tour.holeDepthFt >= (well.guide?.flowCheckFt ?? Infinity);
    case 'gain':
      // The flow check saw flow, or the pit shows a barrel's gain, and the
      // well isn't shut in yet.
      return (
        tour.mode !== 'shutIn' &&
        tour.mode !== 'flowCheck' &&
        (tour.flowCheck.sawFlow || tour.pit.shownBbl >= guideTuning.gainBbl)
      );
    case 'killSheet':
      return tour.mode === 'shutIn' && tour.killSheet !== null && tour.kill === null;
    case 'killChoke':
      return tour.killSheet !== null && !done('killChoke');
    case 'killPumps':
      return tour.killSheet !== null && tour.kill === null && done('killChoke') && !done('killPumps');
    case 'killHold':
      return tour.mode === 'shutIn' && tour.kill?.phase === 'circulating' && done('killPumps');
    case 'killFast':
      return killOnSchedule(tour);
    case 'dead':
      return tour.mode === 'shutIn' && tour.kill?.phase === 'dead';
    case 'td':
      return tour.mode === 'td';
    case 'brake':
      return tour.mode === 'drilling';
    case 'weightUp':
      return tour.mode === 'shutIn' && tour.kill?.phase === 'weightUp' && !done('weightUp');
  }
}

/**
 * The moment to show now, if one is due and not yet seen. Checks the later
 * moments first, so a skipped step never pops up after the fact. `brake` is
 * true while the brake handle holds the weight: its card teaches the weight
 * then, so it takes the `weight` step's place.
 */
export function dueGuide(tour: TourState, guide: GuideState, chokeOpen = 0, brake = false): GuideId | null {
  if (guide.showing) return null;
  if (!guide.seen.includes('weightUp') && due('weightUp', tour, chokeOpen)) return 'weightUp';
  for (let i = GUIDE_ORDER.length - 1; i >= 0; i--) {
    const id = GUIDE_ORDER[i] as GuideId;
    if (guide.seen.includes(id)) break; // nothing earlier can still be due
    const after = AFTER[id];
    if (after && !guide.seen.includes(after)) continue;
    if (due(id, tour, chokeOpen) && !(brake && id === 'weight')) return id;
  }
  return brake && !guide.seen.includes('brake') && due('brake', tour, chokeOpen) ? 'brake' : null;
}

/**
 * Takes a hands-on card down once it's done (or once the phone turns to the
 * cab while it asks for the weight fader, where the brake has its own card).
 * A fader's card taken down only because the player did something else first
 * (a flow check, a shut in) isn't seen yet: it comes back with the drilling,
 * and after a shut in, which puts every fader down, so do the ones before it.
 */
export function clearDone(tour: TourState, guide: GuideState, chokeOpen: number, brake = false): boolean {
  const id = guide.showing;
  if (!id || !HANDS_ON.includes(id)) return false;
  if (!handsOnDone(id, tour, chokeOpen) && !(brake && id === 'weight')) return false;
  if (FADER_STEPS.includes(id) && tour.mode !== 'drilling') {
    const again = tour.mode === 'shutIn' ? FADER_STEPS : [id];
    guide.seen = guide.seen.filter((x) => !again.includes(x));
  }
  guide.showing = null;
  return true;
}

/** Puts a moment on screen and marks it and every earlier one seen. */
export function showGuide(guide: GuideState, id: GuideId): void {
  guide.showing = id;
  if (!GUIDE_ORDER.includes(id)) {
    if (!guide.seen.includes(id)) guide.seen.push(id);
    return;
  }
  const upTo = GUIDE_ORDER.indexOf(id);
  for (const earlier of GUIDE_ORDER.slice(0, upTo + 1)) {
    if (!guide.seen.includes(earlier)) guide.seen.push(earlier);
  }
}
