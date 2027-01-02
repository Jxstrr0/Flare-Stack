// The game session: the tour being played, the fader positions, the player's
// settings, and saving them in this browser.
//
// Saves go in localStorage under flarestack.* only (src/game/save/moved.ts also reads the old doghouse.* names once, to bring Doghouse saves over) (never touch another key).
// A tour resumes where it stopped, with no rewinding (Kelbo, 17 Dec 2026):
// it autosaves as it runs, so reloading can't undo a bad call. The one way
// back is all the way: Start this well over (startOver; Kelbo, 24 Dec 2026).

import { cleanKeys, DEFAULT_KEYS, type KeyMap } from '../ui/controls';
import { TEXT_SCALE, type TextSize } from '../ui/layout';
import { putAside, readAside } from './save/aside';
import { withLook, type RigLook } from './rigLook';
import { forgetSavedWells, useSavedWell, type RigId } from '../sim/data';
import { ASSISTS, NO_ASSISTS, setAssists, type Assists } from '../sim/assists';
import { createTour, edgeNow, getWell, rigOf, takeChair, type Inputs, type TourState } from '../sim/tour';
import { kickReport } from '../sim/killtour';
import { releaseFor } from '../sim/hookload';
import { hasKit } from '../sim/kit';
import { handVoices, ROLES, workingTraits } from './hands';
import { buyKit, buyRig, crewHires, crewStarsFor, crewVoiceSet, finishWell, hireCrew, newCareer, kitForOffer, offerWellId, payRent, putBackJob, quitPad, RANKS, takePad, waitForIceRoad, waitOutBreakup, wellForOffer, type Career, type CareerChange, type Offer, type ShopRefusal, type UpgradeId } from './career';
import { buyFleetRig, chairWell, finishCallout, hireFleetCrew, leaveCallout, outfitFleetRig, sellFleetRig, sendOffer, sitIn, type FleetRefusal, type FleetResult } from './fleet';
import { buildYard, dropSponsor, sponsor, type CompanyRefusal, type SponsorId } from './company';
import { settle } from './economy';
import { makePlan, type PlanChoices } from '../sim/plan';
import { CURRENT_VERSION, fromLocalRecord, migrate, type SaveData } from './save/migrations';
import type { SkipStop, Speed } from '../sim/clock';
import { PACES, type Pace } from '../sim/crew';
import type { Units } from '../ui/format';
import { DEFAULT_VOLUMES, type Volumes } from '../audio/synth';
import { DEFAULT_GRAPHICS, cleanGraphics, type Graphics } from '../render/tiers';
import type { GaugeId } from '../ui/view';
import { createGuide, type GuideState } from './guide';
import { createTips, lessonFaders, type TipState } from './tips';
import { isSlotNo, type SlotNo } from './save/slots';
import { dailyDateOf, dailySeed, dailyTemplate, type DailyDate } from './daily';
import { generateWell } from '../sim/templates';

export type FaderId = 'wob' | 'rotary' | 'pumps' | 'mud' | 'choke';
export type View = 'rig' | 'hole' | 'kill';
/**
 * What drives weight on bit in the landscape cab (Kelbo, 18 Dec 2026): the
 * brake handle, or the weight fader as in portrait. A rig with the
 * autodriller holds the weight for you either way.
 */
export type WeightControl = 'brake' | 'fader';

/**
 * The wells a tour can start on, in menu order: the guided first tour (where
 * every new player starts), the Relief driller's three lesson wells, and the
 * practice well. Each well done moves Next well on to the one after it.
 */
export const WELL_CHOICES = ['first', 'cleanHole', 'bitTrip', 'losses', 'practice'] as const;
export type WellChoice = (typeof WELL_CHOICES)[number];

/** Fader positions, 0 (bottom) to 1 (top). */
export type FaderPositions = Record<FaderId, number>;

export interface Settings {
  units: Units;
  speed: Speed;
  view: View;
  gauge: GaugeId;
  /** Volume sliders on the pause card: alarms, radio, machinery (0 off to 1 full). */
  sound: Volumes;
  /** Everything silent, with the sliders left where they are (the pause card's Mute). */
  muted: boolean;
  /** Heard on an iPhone with its silent switch on (Settings, Sound; only where Safari allows it). */
  silentToo: boolean;
  /** How the cab window draws the rig, and how often (pause card). */
  graphics: Graphics;
  /** The well the next tour starts on (the pause card's Next well choice). */
  well: WellChoice;
  /** The assists that are on (plan v2.1, Assists): set when a career starts, changeable any time. */
  assists: Assists;
  /** Weight on bit in the landscape cab: the brake handle (the default) or the fader. */
  weight: WeightControl;
  /** Buzz the phone on alarms (src/audio/haptics.ts), where the browser can. */
  haptics: boolean;
  /** Gauges in plain ink instead of their own colours (trouble still shows amber and red). */
  plainGauges: boolean;
  /** Keep the phone's screen awake while a well is being drilled (where the browser can). */
  awake: boolean;
  /** The game's own text size (src/ui/layout.ts; Settings, Display). */
  textSize: TextSize;
  /** Gloves mode: bigger faders with − / + buttons (Settings, Controls). */
  gloves: boolean;
  /** The key for each thing a key can do (src/ui/controls.ts; Settings, Controls). */
  keys: KeyMap;
  /** Hold buttons (Shut in, Bit trip and the rest) take two taps instead (Settings, Controls). */
  twoTaps: boolean;
  /** Auto-slow: the speed button drops to played speed when the crew starts a connection, trip or casing run (Settings, Game). */
  autoSlow: boolean;
  /** Cab shake: the view rattles and jolts with the top drive and the slips (Settings, Display; off with reduced motion). */
  shake: boolean;
  /** Rig move day: a career well opens with the rig moving in (Settings, Display; off with reduced motion). */
  rigMoves: boolean;
  /** The crew's pace on routine jobs (pause card; safety.json pace). The speed button never changes it. */
  pace: Pace;
}

export interface Session {
  tour: TourState;
  /** The career the tour belongs to, or null for free play (guided, practice and tutorial wells). */
  career: Career | null;
  faders: FaderPositions;
  settings: Settings;
  /** The toolpush's guided moments, on the guided well only. */
  guide: GuideState | null;
  /** The toolpush's tips on every other well (src/game/tips.ts). Not saved. */
  tips: TipState | null;
  /** Set for a test scene (src/game/scenes.ts): nothing is saved. */
  scene?: string;
  /**
   * True while the landscape cab is on screen (src/ui/layout.ts). Not saved:
   * it follows the phone's shape.
   */
  cab?: boolean;
  /**
   * The brake handle, 0 (set) to 1 (fully off). Not saved: a loaded tour, or
   * a turn into the cab, sets the handle to hold the bit where it is
   * (handleToMatch).
   */
  brake?: number;
  /** The player has moved the handle since it took over (moveBrake). Not saved. */
  brakeMoved?: boolean;
  /** Why Skip last stopped, while the time control says so, and for how many more real seconds. Not saved. */
  skipStopped?: { stop: SkipStop; leftS: number };
  /**
   * True while the plan screen is up, before spud: the clock doesn't run.
   * Not saved; a tour that hasn't started yet opens on the plan screen again.
   */
  planning?: boolean;
  /**
   * The kill sheet the player filled in that checked out, by the time the
   * toolpush made it (KillSheet.atSeconds). Not saved: after a reload the
   * player checks their sheet again, unless the kill has started.
   */
  sheetChecked?: number;
  /**
   * The weight, rotary, pumps and brake as they were at the last shut in,
   * for Back to drilling after the kill. Not saved: after a reload the usual
   * drilling settings stand in (resumeLevers).
   */
  beforeShutIn?: Partial<Record<LeverId, number>>;
}

/** The levers a shut-in sets to nothing, and Back to drilling puts back. The mud stays at kill weight. */
const LEVERS = ['wob', 'rotary', 'pumps', 'brake'] as const;
type LeverId = (typeof LEVERS)[number];

/** Remembers where the levers are as the well is shut in. One already at nothing keeps its last setting. */
export function rememberLevers(session: Session): void {
  const now: Record<LeverId, number> = { ...session.faders, brake: session.brake ?? 0 };
  const kept = { ...session.beforeShutIn };
  for (const id of LEVERS) if (now[id] > 0) kept[id] = now[id];
  session.beforeShutIn = kept;
}

/** Back to drilling: the levers go back to where they were at the shut in, the choke shut. */
export function resumeLevers(session: Session): void {
  const usual = startingFaders(session.tour, !session.beforeShutIn);
  const before = session.beforeShutIn ?? {};
  for (const id of ['wob', 'rotary', 'pumps'] as const) session.faders[id] = before[id] ?? usual[id];
  session.faders.choke = 0;
  // With no brake setting to go back to, the handle feeds at the rate she was drilling.
  if (session.brake !== undefined) session.brake = before.brake ?? releaseFor(session.tour.ropAvgFtHr / 3600);
}

/** The tour being played: written on every autosave (localStorage finishes before the page closes). */
export const TOUR_KEY = 'flarestack.tour.v1';
const SETTINGS_KEY = 'flarestack.settings.v1';
/** Which save slot (1 to 3) the tour being played belongs to. */
export const ACTIVE_SLOT_KEY = 'flarestack.slots.v1';

const DEFAULT_SETTINGS: Settings = {
  units: 'oilfield',
  speed: 'normal',
  view: 'rig',
  gauge: 'ecd',
  sound: { ...DEFAULT_VOLUMES },
  muted: false,
  silentToo: false,
  graphics: { ...DEFAULT_GRAPHICS },
  // A new player starts on the guided first tour (plan v2).
  well: 'first',
  assists: { ...NO_ASSISTS },
  weight: 'brake',
  haptics: true,
  plainGauges: false,
  awake: true,
  textSize: 'normal',
  gloves: false,
  keys: { ...DEFAULT_KEYS },
  twoTaps: false,
  autoSlow: false,
  shake: true,
  rigMoves: true,
  pace: 'steady',
};

/**
 * Kick's usual drilling settings, as fader positions on the starter rig.
 * `drilling` is a tour already under way: the guided well's too, past its lesson on the faders.
 */
function startingFaders(tour: TourState, drilling = false): FaderPositions {
  const well = getWell(tour.wellId);
  const rig = rigOf(tour);
  // A lesson well may start a fader where the lesson needs it (tuning/tutorial.json).
  // The guided first tour starts with nothing running: the toolpush has the
  // player bring up the pumps, the rotary and the weight one at a time (guide.ts).
  const lesson = well.guide && !drilling ? { wobKlb: 0, rpm: 0, gpm: 0 } : lessonFaders(well.tutorial?.lesson);
  return {
    wob: toPosition(lesson.wobKlb ?? 35, rig.wobKlb),
    rotary: toPosition(lesson.rpm ?? 170, rig.rpm),
    pumps: toPosition(lesson.gpm ?? 850, rig.gpm),
    mud: toPosition(tour.mud.targetPpg, rig.mudPpg),
    choke: 0,
  };
}

/**
 * True when the brake handle drives weight on bit: in the landscape cab, with
 * the brake chosen, on a rig without the autodriller (which holds the weight
 * at the fader's setting, as the portrait fader does).
 */
export function brakeInCharge(session: Session): boolean {
  return !!session.cab && session.settings.weight === 'brake' && !hasKit(session.tour.kit, 'autodriller');
}

/**
 * Puts the brake handle where it holds the bit as it is: feeding at today's
 * drilling rate while drilling on bottom, set otherwise. Called when the
 * brake takes over (a turn into the cab, a loaded tour), so the weight
 * doesn't jump. The brake works on the rock's plain rate, without the sweet
 * spot's share (tour.ts moveString).
 */
export function handleToMatch(session: Session): void {
  const live = session.tour.live;
  const drilling = session.tour.mode === 'drilling' && live.wobKlb > 0 && live.ropFtHr > 0;
  session.brake = drilling ? releaseFor(live.ropFtHr / (edgeNow(session.tour)?.rate ?? 1) / 3600) : 0;
  delete session.brakeMoved;
}

/** The player moves the brake handle. */
export function moveBrake(session: Session, to: number): void {
  session.brake = to;
  session.brakeMoved = true;
}

/**
 * Back to the fader (the phone turned upright, the weight picked for it): it
 * picks up the weight the brake had on. With none on it goes to nothing only
 * if the player set the brake; while the crew has the string, or the handle
 * just wasn't touched, the fader keeps the weight it had, so the bit goes
 * back to work when the crew is done.
 */
export function faderToMatch(session: Session): void {
  const { tour } = session;
  const setByHand = session.brake === 0 && session.brakeMoved === true;
  if (tour.live.wobKlb > 0) session.faders.wob = positionsFor(tour, { ...inputsFrom(session), wobKlb: tour.live.wobKlb }).wob;
  else if (setByHand) session.faders.wob = 0;
  delete session.brake;
  delete session.brakeMoved;
}

/**
 * True when the player fills in the kill sheet themselves: a career tour at
 * Senior driller or above, without the Kill coach assist (plan v2: "filled
 * in by the player from Senior driller"; the assist fills it in again).
 */
export function sheetDuty(session: Session): boolean {
  const career = session.career;
  if (!career || session.tour.assists.killCoach) return false;
  return RANKS.indexOf(career.rank) >= RANKS.indexOf('senior');
}

/**
 * The state of the player's own kill sheet now: 'none' when there's nothing
 * for them to fill in (no duty, no sheet for this shut-in, or the kill has
 * already started), 'open' while it waits to check out, 'checked' once it has.
 */
export function sheetState(session: Session): 'none' | 'open' | 'checked' {
  const tour = session.tour;
  const sheet = tour.killSheet;
  if (!sheetDuty(session) || tour.mode !== 'shutIn' || !sheet || sheet.atSeconds < tour.shutIn.startedAt || tour.kill) return 'none';
  return session.sheetChecked === sheet.atSeconds ? 'checked' : 'open';
}

/** Fader positions turned into the sim's inputs, in real units. */
export function inputsFrom(session: Session): Inputs {
  const rig = rigOf(session.tour);
  const p = session.faders;
  const brake = brakeInCharge(session) ? { brakeRelease: session.brake ?? 0 } : {};
  const duty = sheetDuty(session);
  // The pumps stay off until the player's own kill sheet checks out (rules
  // page COLDSPRING.md, section 6): the kill starts when they come up.
  const held = duty && sheetState(session) === 'open';
  return {
    ...brake,
    ...(duty ? { sheetYours: true } : {}),
    wobKlb: Math.round(fromPosition(p.wob, rig.wobKlb)),
    rpm: Math.round(fromPosition(p.rotary, rig.rpm) / 5) * 5,
    gpm: held ? 0 : Math.round(fromPosition(p.pumps, rig.gpm) / 10) * 10,
    mudTargetPpg: Math.round(fromPosition(p.mud, rig.mudPpg) * 10) / 10,
    // Half-percent steps: near shut, a 1% change swings casing pressure by
    // tens of psi, so the kill needs a finer hand than the other faders.
    chokeOpen: Math.round(p.choke * 200) / 200,
    pace: session.settings.pace,
  };
}

/** Arrow-key steps for each fader, so one press is one sensible unit. */
export function faderSteps(session: Session): Record<FaderId, number> {
  const rig = rigOf(session.tour);
  return {
    wob: rig.wobKlb[1] - rig.wobKlb[0],
    rotary: (rig.rpm[1] - rig.rpm[0]) / 5,
    pumps: (rig.gpm[1] - rig.gpm[0]) / 10,
    mud: Math.round((rig.mudPpg[1] - rig.mudPpg[0]) * 10),
    choke: 200,
  };
}

/** Fader positions that give these inputs on the tour's rig (the reverse of inputsFrom). */
export function positionsFor(tour: TourState, inputs: Inputs): FaderPositions {
  const rig = rigOf(tour);
  const at = (value: number, range: [number, number]): number => Math.min(1, Math.max(0, toPosition(value, range)));
  return {
    wob: at(inputs.wobKlb, rig.wobKlb),
    rotary: at(inputs.rpm, rig.rpm),
    pumps: at(inputs.gpm, rig.gpm),
    mud: at(inputs.mudTargetPpg, rig.mudPpg),
    choke: inputs.chokeOpen,
  };
}

/** A fresh seed for a new well. Randomness for seeds lives here, never in the sim. */
function newSeed(): string {
  const bytes = new Uint32Array(2);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(36)).join('');
}

/** A free-play tour on the well picked in settings (no career). */
export function newTour(settings: Settings = loadSettings()): Session {
  forgetSavedWells(); // a new tour runs on today's well files
  const tour = createTour(settings.well, newSeed());
  setAssists(tour, settings.assists);
  const guide = createGuide(tour);
  return { tour, career: null, faders: startingFaders(tour), settings, guide, tips: createTips(tour), planning: needsPlan(tour, guide) };
}

/**
 * The daily tour for a date (src/game/daily.ts): the day's well on the shared
 * seed, free play with no career, opening on the plan screen like any well.
 */
export function dailyTour(settings: Settings, date: DailyDate): Session {
  forgetSavedWells();
  const seed = dailySeed(date);
  const well = generateWell(dailyTemplate(date), seed);
  useSavedWell(well);
  const tour = createTour(well.id, seed);
  setAssists(tour, settings.assists);
  return { tour, career: null, faders: startingFaders(tour), settings, guide: null, tips: createTips(tour), planning: true };
}

// ------------------------------------------------------------- the career

/**
 * Starts a new career on this session (the tour on screen stays until the
 * player takes a well off the job board).
 */
export function startCareer(session: Session, seed: string = newSeed()): Career {
  session.career = newCareer(seed);
  return session.career;
}

/**
 * Takes a well off the job board: the offer's well on Sundog's rig with the
 * kit Sundog owns, opening on the plan screen. Kit bought during a well
 * goes on the rig for the next one.
 */
export function takeOffer(session: Session, offer: Offer): void {
  if (!session.career) throw new Error('takeOffer needs a career');
  // A call-out still waiting goes to its crew: the player is off to their own well.
  if (session.career.callout) leaveCalloutFor(session);
  const career = session.career;
  if (!career) throw new Error('takeOffer needs a career');
  forgetSavedWells();
  const well = wellForOffer(career, offer);
  useSavedWell(well);
  // A pad's first well takes the whole pad; a leased rig is paid for now.
  session.career = payRent(takePad(career, offer), offer);
  const tour = createTour(well.id, newSeed(), undefined, kitForOffer(career, offer), crewStarsFor(career), workingTraits(career.hands));
  setAssists(tour, session.settings.assists);
  session.tour = tour;
  session.guide = null;
  session.faders = startingFaders(tour);
  session.tips = createTips(tour);
  session.planning = true;
}

/** True on a career well still on its plan screen: nothing is drilled, so the job can go back. */
export function canPutBack(session: Session): boolean {
  const { career, tour } = session;
  return career !== null && session.planning === true && !tour.practice && !tour.chair && !WELL_CHOICES.includes(tour.wellId as WellChoice) && dailyDateOf(tour.wellId) === null;
}

/** Puts a job back on the board before spud. The board comes out the same: it's drawn from the career. Free play waits underneath. */
export function putBack(session: Session): Session {
  if (!session.career || !canPutBack(session)) return session;
  // Worked out first: a new tour forgets the job's well.
  const career = putBackJob(session.career, getWell(session.tour.wellId));
  return { ...newTour(session.settings), career };
}

/**
 * Waits between wells: out spring breakup (docs/rules/SEASONS.md), or on the
 * Arctic rig for the ice road (docs/rules/FROSTBANK.md). Null when there's
 * nothing to wait for.
 */
export function waitBreakupFor(session: Session): CareerChange | null {
  if (!session.career) return null;
  const change = waitOutBreakup(session.career) ?? waitForIceRoad(session.career);
  if (change) session.career = change.career;
  return change;
}

/**
 * Pays the finished well into the career, once: null if there is no career,
 * the well is still being drilled, or it has been paid already.
 */
export function payCareerWell(session: Session): CareerChange | null {
  const { career, tour } = session;
  if (!career || (tour.mode !== 'done' && tour.mode !== 'lost')) return null;
  if (career.log.some((w) => w.wellId === tour.wellId)) return null;
  if (tour.chair) return payChair(session, career, tour);
  const change = finishWell(career, {
    wellId: tour.wellId,
    settlement: settle(tour),
    kicksKilledCleanly: kickReport(tour).filter((k) => k.grade === 'good').length,
    nearMisses: tour.crew.incidents.filter((i) => i.kind === 'nearMiss').length,
    recordables: tour.crew.incidents.filter((i) => i.kind === 'recordable').length,
    lostTime: tour.crew.incidents.filter((i) => i.kind === 'lostTime').length,
    assisted: tour.assistedEver,
    incidents: tour.crew.incidents,
  });
  session.career = change.career;
  return change;
}

/**
 * A call-out's kill is over: the kill as played (settled as handed back, or
 * lost) and the rest of the well rolled for its crew go in as one fleet well.
 * The career day doesn't move: the call-out came between the player's wells.
 */
function payChair(session: Session, career: Career, tour: TourState): CareerChange | null {
  const s = settle(tour);
  const incidents = (kind: 'recordable' | 'lostTime'): number => tour.crew.incidents.filter((i) => i.kind === kind).length;
  const out = finishCallout(career, {
    wellId: tour.wellId,
    profit: s.profit,
    reputationChange: s.reputation.change,
    lost: tour.mode === 'lost',
    writeUp: kickReport(tour).some((k) => k.grade === 'writeUp'),
    recordables: incidents('recordable'),
    lostTime: incidents('lostTime'),
    hours: tour.seconds / 3600,
  });
  if (!out) return null;
  session.career = out.career;
  return fleetOnlyChange(out.career, out.result);
}

/**
 * Which recorded cast speaks for each crew role on this tour (docs/VOICES.md,
 * crews): a call-out's fleet crew, or the player's own crew with its named
 * hands. Free play keeps the first cast.
 */
export function crewVoicesFor(session: Session): Record<string, number> {
  const career = session.career;
  if (!career) return {};
  const chair = session.tour.chair;
  const rig = chair ? career.fleet.find((r) => r.uid === chair.uid) : undefined;
  if (rig) {
    const set = crewVoiceSet(rig.crew, rig.uid);
    return Object.fromEntries(ROLES.map((role) => [role, set]));
  }
  return handVoices(crewVoiceSet(career.crew), career.hands);
}

/** A career change that is only one fleet rig's well (a call-out, played or left). */
function fleetOnlyChange(career: Career, result: FleetResult): CareerChange {
  return { career, interest: 0, reputationChange: result.well?.reputationChange ?? 0, promotedTo: null, padBonus: 0, walking: false, crewStar: 0, fleet: [result], legend: null };
}

/**
 * Takes the chair on the waiting call-out: a tour on the fleet rig's well,
 * with its kit and crew, a few feet above the sand. No plan screen: the
 * rig's toolpush planned this well. Returns false if there's no call-out.
 */
export function takeChairFor(session: Session): boolean {
  const career = session.career;
  const c = career?.callout;
  const rig = c ? career?.fleet.find((r) => r.uid === c.uid) : undefined;
  const well = career ? chairWell(career) : null;
  if (!c || !rig || !well) return false;
  forgetSavedWells();
  useSavedWell(well);
  const tour = createTour(well.id, c.seed, undefined, rig.upgrades, rig.crew.stars);
  takeChair(tour, rig.uid, c.depthFt);
  setAssists(tour, session.settings.assists);
  session.tour = tour;
  session.guide = null;
  session.faders = startingFaders(tour);
  session.tips = createTips(tour);
  session.planning = false;
  return true;
}

/** Leaves the waiting call-out to the rig's crew: the change, for the career screen's line, or null. */
export function leaveCalloutFor(session: Session): CareerChange | null {
  const out = session.career ? leaveCallout(session.career) : null;
  if (!out) return null;
  session.career = out.career;
  return fleetOnlyChange(out.career, out.result);
}

/** Walks away from the pad part-way (between wells): its other wells go, with some reputation. */
export function quitPadFor(session: Session): void {
  if (session.career) session.career = quitPad(session.career);
}

/**
 * Hires crew `index` off the Crew card: it works from the next well. For a
 * Rig manager's stacked fleet rig (`uid`), that rig's own crews for hire.
 */
export function hireCrewFor(session: Session, index: number, uid: number): void {
  const career = session.career;
  const hire = career ? crewHires(career, uid)[index] : undefined;
  if (!career || !hire) return;
  const out = uid === career.rigUid ? hireCrew(career, hire) : hireFleetCrew(career, uid, hire);
  if (typeof out !== 'string') session.career = out;
}

/**
 * Buys an upgrade for the career (it goes on the rig from the next well):
 * for the rig the player sits in, or a Rig manager's stacked fleet rig (`uid`).
 */
export function buyKitFor(session: Session, id: UpgradeId, secondHand: boolean, uid: number): ShopRefusal | 'none' | 'busy' | null {
  if (!session.career) return 'money';
  const out = uid === session.career.rigUid ? buyKit(session.career, id, secondHand) : outfitFleetRig(session.career, uid, id, secondHand);
  if (typeof out === 'string') return out;
  session.career = out;
  return null;
}

/** Moves the career to another rig (from the next well). */
export function buyRigFor(session: Session, rig: RigId): ShopRefusal | null {
  if (!session.career) return 'money';
  const out = buyRig(session.career, rig);
  if (typeof out === 'string') return out;
  session.career = out;
  return null;
}

/** Saves rig `uid`'s name and paint in the career (looks only: src/game/rigLook.ts). */
export function setRigLookFor(session: Session, uid: number, look: RigLook): void {
  if (!session.career) return;
  session.career = { ...session.career, looks: withLook(session.career.looks, uid, look) };
}

/** Sends a job board offer to a stacked fleet rig (Rig manager): its toolpush drills it off screen. */
export function sendOfferFor(session: Session, offer: Offer, uid: number): FleetRefusal | null {
  // The well in hand is one hole with one fee: the player's.
  if (session.tour.wellId === offerWellId(offer)) return 'busy';
  return changeCareer(session, (career) => sendOffer(career, offer, uid));
}

/** Buys another rig into the fleet (Rig manager, a free slot). */
export function buyFleetRigFor(session: Session, rig: RigId): FleetRefusal | null {
  return changeCareer(session, (career) => buyFleetRig(career, rig));
}

/** Sells a stacked fleet rig for its trade-in. */
export function sellFleetRigFor(session: Session, uid: number): FleetRefusal | null {
  return changeCareer(session, (career) => sellFleetRig(career, uid));
}

/** Moves the player to a stacked fleet rig (from the next well). */
export function sitInFor(session: Session, uid: number): FleetRefusal | null {
  return changeCareer(session, (career) => sitIn(career, uid));
}

/** Rig manager: builds the training yard (src/game/company.ts). Null when it went through. */
export function buildYardFor(session: Session): CompanyRefusal | 'none' | null {
  return changeCareer(session, buildYard);
}

/** Rig manager: signs (keep) or stops a community sponsorship. Null when it went through. */
export function sponsorFor(session: Session, id: SponsorId, keep: boolean): CompanyRefusal | 'none' | null {
  return changeCareer(session, (career) => (keep ? sponsor(career, id) : dropSponsor(career, id)));
}

/** Applies a between-wells change to the career: a refusal leaves it as it was. */
function changeCareer<R extends string>(session: Session, change: (career: Career) => Career | R): R | 'none' | null {
  if (!session.career) return 'none';
  const out = change(session.career);
  if (typeof out === 'string') return out;
  session.career = out;
  return null;
}

/**
 * A tour opens on the plan screen until it starts. The guided first tour
 * skips it: the toolpush has already planned that well, so a new player is
 * drilling straight away.
 */
function needsPlan(tour: TourState, guide: GuideState | null): boolean {
  // A call-out's well was planned by its own rig's toolpush.
  return guide === null && tour.seconds === 0 && !tour.chair;
}

/**
 * Spud: the tour starts again on the player's plan, from the same seed, so
 * the rock is the same rock the plan screen was showing the forecast for.
 */
export function spud(session: Session, choices: PlanChoices): void {
  const { wellId, seed, kit, assists, assistedEver, crew, practice } = session.tour;
  session.tour = createTour(wellId, seed, makePlan(getWell(wellId), choices), kit, crew.stars, crew.traits);
  session.tour.assistedEver = assistedEver;
  session.tour.practice = practice;
  setAssists(session.tour, assists);
  session.faders = startingFaders(session.tour);
  session.tips = createTips(session.tour);
  session.planning = false;
}

/**
 * A lost well can be tried again (Kelbo, 20 Dec 2026: quality of life): not
 * a daily tour (that waits, it can't be started over), a call-out's kill or
 * a test scene.
 */
export function canRetry(session: Session): boolean {
  const tour = session.tour;
  return tour.mode === 'lost' && !session.scene && !tour.chair && dailyDateOf(tour.wellId) === null;
}

/**
 * Try a lost well again: the same well on the same seed, so the same rock,
 * from the plan screen with the plan it was drilled on, the same kit and
 * crew. A career well comes back as a practice run: nothing is paid into
 * the career and nothing counts towards it: the loss is already paid in.
 */
export function retryWell(session: Session): void {
  const careerWell = session.career !== null && !WELL_CHOICES.includes(session.tour.wellId as WellChoice);
  sameWellAgain(session, session.tour.practice || careerWell);
}

/**
 * A well in progress can be started over (Kelbo, 24 Dec 2026: "a hard reset /
 * start over per well"), a career well included. Not on its plan screen
 * (nothing is drilled), once it's handed over or lost (it's paid in by then;
 * canRetry), or on the daily tour (one go each, for the leaderboard).
 */
export function canStartOver(session: Session): boolean {
  const { mode, wellId } = session.tour;
  return !session.planning && mode !== 'done' && mode !== 'lost' && dailyDateOf(wellId) === null;
}

/**
 * Starts the well in progress over, from the plan screen: the same rock, kit
 * and crew, and still the paid career well if it was one. The career isn't
 * touched: a well only reaches it once it ends (payCareerWell), so nothing
 * from this try counts, and the pad and any rent paid stay as they were when
 * the job was taken. A call-out starts again from the moment it came in.
 */
export function startOver(session: Session): void {
  if (!canStartOver(session)) return;
  if (session.tour.chair) {
    forgetTry(session);
    takeChairFor(session);
  } else sameWellAgain(session, session.tour.practice);
}

/** Drops what the session remembers about the try on screen (none of it is saved). */
function forgetTry(session: Session): void {
  delete session.sheetChecked;
  delete session.beforeShutIn;
  delete session.skipStopped;
}

/** The tour's well again from the top: same seed, plan, kit and crew. */
function sameWellAgain(session: Session, practice: boolean): void {
  const { wellId, seed, plan, kit, assists, crew } = session.tour;
  const tour = createTour(wellId, seed, plan, kit, crew.stars, crew.traits);
  tour.practice = practice;
  forgetTry(session);
  setAssists(tour, assists);
  const guide = createGuide(tour);
  session.tour = tour;
  session.guide = guide;
  session.faders = startingFaders(tour);
  session.tips = createTips(tour);
  session.planning = needsPlan(tour, guide);
}

/** The tour being played, from this browser's last autosave, or null if there's none that loads. */
export function loadWorkingSave(): SaveData | null {
  const saved = read<unknown>(TOUR_KEY);
  if (saved === null) return null;
  try {
    // 0.2.0.0 kept { tour, faders, guide } with no version or well of its own.
    const raw = typeof saved === 'object' && 'version' in saved ? saved : fromLocalRecord(saved);
    return migrate(raw);
  } catch (err) {
    console.warn('Flare Stack: the saved tour could not be read; starting a new one', err);
    setWorkingAside();
    return null;
  }
}

/** Puts the stored tour aside, so a new one never lands on top of it. True if there was one to move. */
export function setWorkingAside(): boolean {
  try {
    const text = localStorage.getItem(TOUR_KEY);
    if (text === null || !putAside('tour', text)) return false;
    localStorage.removeItem(TOUR_KEY);
    return true;
  } catch {
    return false;
  }
}

/** A tour put aside earlier that this version can read (an update came), or null. */
export function comeBack(): SaveData | null {
  try {
    const text = readAside('tour');
    return text === null ? null : migrate(JSON.parse(text));
  } catch {
    return null;
  }
}

/** The saved session if there is one that still fits this version, or a new one. */
export function loadSession(): Session {
  const settings = loadSettings();
  const save = loadWorkingSave();
  return save ? sessionFromSave(save, settings) : newTour(settings);
}

/** The slot the tour being played belongs to (slot 1 for a save from before slots). */
export function activeSlot(): SlotNo {
  const active = read<{ active?: unknown }>(ACTIVE_SLOT_KEY)?.active;
  return isSlotNo(active) ? active : 1;
}

export function setActiveSlot(slot: SlotNo): void {
  write(ACTIVE_SLOT_KEY, { active: slot });
}

// Set when another tab has saved a newer copy of the tour: this tab stops
// writing, so its older copy never lands on top (main.ts offers to load it).
let held = false;

/** Stops (or restarts) every save from this tab. */
export function holdSaves(on: boolean): void {
  held = on;
}

/** What a save keeps of a session: the tour, faders, guide and the well itself. */
export function toSave(session: Session): SaveData {
  return {
    version: CURRENT_VERSION,
    tour: session.tour,
    faders: session.faders,
    guide: session.guide,
    well: getWell(session.tour.wellId),
    career: session.career,
  };
}

/** A session from a loaded save: the tour runs on the save's own copy of its well. */
export function sessionFromSave(save: SaveData, settings: Settings): Session {
  useSavedWell(save.well);
  const guide = save.guide ?? createGuide(save.tour);
  // The settings are where the assists live: a loaded tour takes them.
  setAssists(save.tour, settings.assists);
  return { tour: save.tour, career: save.career, faders: save.faders, settings, guide, tips: createTips(save.tour), planning: needsPlan(save.tour, guide) };
}

export function saveSession(session: Session): void {
  if (session.scene || held) return; // a test scene never touches the player's save
  write(TOUR_KEY, toSave(session));
  write(SETTINGS_KEY, session.settings);
}

export function loadSettings(): Settings {
  const saved = read<Partial<Settings>>(SETTINGS_KEY) ?? {};
  // Settings saved before a slider existed take its default; junk becomes the default too.
  const sound = { ...DEFAULT_VOLUMES };
  for (const bus of Object.keys(sound) as (keyof Volumes)[]) {
    const v = saved.sound?.[bus];
    if (typeof v === 'number' && v >= 0 && v <= 1) sound[bus] = v;
  }
  // Graphics the same way, field by field (src/render/tiers.ts).
  const graphics = cleanGraphics(saved.graphics);
  // A well that no longer exists (or junk) falls back to the guided tour.
  const well = WELL_CHOICES.includes(saved.well as WellChoice) ? (saved.well as WellChoice) : DEFAULT_SETTINGS.well;
  // Assists the same way: an unknown or missing one is off.
  const assists = { ...NO_ASSISTS };
  for (const id of ASSISTS) assists[id] = saved.assists?.[id] === true;
  const weight: WeightControl = saved.weight === 'fader' ? 'fader' : 'brake';
  // On unless switched off (settings saved before the switch buzz too).
  const haptics = saved.haptics !== false;
  // Fast comes back on load; Skip never does (it stops at the next sign, and
  // a reload is the player's moment to look around).
  const speed: Speed = saved.speed === 'fast' ? 'fast' : 'normal';
  // Own gauge colours unless switched to plain; the screen kept awake unless switched off.
  const plainGauges = saved.plainGauges === true;
  const awake = saved.awake !== false;
  const textSize: TextSize = saved.textSize && saved.textSize in TEXT_SCALE ? saved.textSize : 'normal';
  const gloves = saved.gloves === true;
  const autoSlow = saved.autoSlow === true;
  const shake = saved.shake !== false;
  // Steady unless the player picked another pace (junk is Steady too).
  const pace: Pace = PACES.includes(saved.pace as Pace) ? (saved.pace as Pace) : 'steady';
  const rigMoves = saved.rigMoves !== false;
  const muted = saved.muted === true;
  const silentToo = saved.silentToo === true;
  const keys = cleanKeys(saved.keys);
  const twoTaps = saved.twoTaps === true;
  return { ...DEFAULT_SETTINGS, ...saved, silentToo, keys, twoTaps, sound, graphics, well, assists, weight, haptics, speed, plainGauges, awake, textSize, gloves, autoSlow, shake, rigMoves, muted, pace };
}

// localStorage can be full, blocked (private mode) or hold junk. The game
// carries on without saving rather than crash.
function read<T>(key: string): T | null {
  try {
    const text = localStorage.getItem(key);
    return text ? (JSON.parse(text) as T) : null;
  } catch {
    return null;
  }
}

function write(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Not saved this time; the next autosave tries again.
  }
}

function toPosition(value: number, [lo, hi]: [number, number]): number {
  return (value - lo) / (hi - lo);
}

function fromPosition(position: number, [lo, hi]: [number, number]): number {
  return lo + (hi - lo) * Math.min(1, Math.max(0, position));
}
