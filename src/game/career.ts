// The career (plan v2.1, Career): Sundog Drilling's money, reputation and
// rig, the player's rank, and the safety record. One save slot holds one
// career and the well it is on.
//
// The rules: what a finished well does to the career (finishWell), the job
// board (jobBoard), the upgrade shop (buyKit), moving to a new rig (buyRig)
// and promotion. Pure: it reads the tuning files and returns new values,
// never touching the screen or storage. Numbers live in
// src/data/tuning/career.json and economy.json, prices in rigs.json and
// upgrades.json.

import { cleanedUp, wornAfterWell, type RigLooks } from './rigLook';
import careerTuning from '../data/tuning/career.json';
import crewTuning from '../data/tuning/crew.json';
import economy from '../data/tuning/economy.json';
import legendTuning from '../data/tuning/legends.json';
import { isArctic, REGIONS, RIGS, wellById, type RigId, type WellSpec } from '../sim/data';
import { jackWaitHours } from '../sim/sea';
import seaTuning from '../data/tuning/sea.json';
import { wageDollarsPerDay } from '../sim/crewskill';
import { KIT, KIT_DATA, kitFits, SECOND_HAND_SHARE, type KitId, type KitItem } from '../sim/kit';
import { defaultChoices, parFor, type ContractType } from '../sim/plan';
import arcticTuning from '../data/tuning/arctic.json';
import { dayOfYear, deadlineDay, forecastSeason } from '../sim/arctic';
import { Rng } from '../sim/rng';
import { TEMPLATES, generateWell, templateById, type WellTemplate } from '../sim/templates';
import type { Settlement } from './economy';
import { withTwist } from './twists';
import { offerSent, ownedRigs, resolveFleet, rigCanDrill, rigRank, stackedShare, type Callout, type FleetResult, type FleetRig } from './fleet';
import { companyPerDay, cushioned, joiningTrust, newCompany, sponsorsGain, starAfterWells, yardStars, type Company } from './company';
import { afterWell, firstHands, wellForHands, type Hands, type HandsChange, type WellForHands } from './hands';
import handsTuning from '../data/tuning/hands.json';
import type { Incident } from '../sim/incidents';
import { breakupOn, careerDate, careerDayOf, lullDays, regionClosed, waitOutCost, boardMonths } from './calendar';
import seasonsTuning from '../data/tuning/seasons.json';

/** The five ranks, in order. Milestone 6 plays the first two. */
export const RANKS = ['relief', 'driller', 'senior', 'toolpush', 'manager'] as const;
export type RankId = (typeof RANKS)[number];

/** Rig upgrades on sale on Esker Plains: the sim's kit list (src/sim/kit.ts). */
export const UPGRADES = KIT;
export type UpgradeId = KitId;
/** An upgrade Sundog owns: on the rig it was bought for, or travelling with the player. */
export type OwnedUpgrade = KitItem;

/** The safety record: a career stat the player protects like the budget. */
export interface SafetyRecord {
  nearMisses: number;
  recordables: number;
  lostTime: number;
  /** Career day of the last lost-time incident, or null if there has never been one. */
  lastLostTimeDay: number | null;
  /** Wells in a row handed over with no recordable or worse, toward the next heal (save version 25). */
  cleanStreak: number;
  /** Reputation lost to incidents that a clean streak can still win back (save version 25). */
  repToWin: number;
}

/** One finished well in the career log. */
export interface CareerWell {
  wellId: string;
  contract: ContractType;
  /** suspended: the ice road went soft first (Frostbank). */
  outcome: 'handedOver' | 'lost' | 'suspended';
  profit: number;
  reputationChange: number;
  recordables: number;
  lostTime: number;
  /** Any assist was on at some point: the well carries the "Assisted" mark. */
  assisted: boolean;
  /** Career day the well finished. */
  day: number;
  /** Kicks killed cleanly on it, for the hands to talk about (left out when none, and on older wells). */
  kicksKilled?: number;
  /** Which well of a pad it was ("2 of 3"), if it was a pad well. */
  pad?: { well: number; wells: number };
  /** Drilled off screen by a fleet rig (save version 19): which rig. */
  offScreen?: { uid: number; rig: RigId };
  /** The player took the chair for its kick (a call-out). */
  chair?: true;
}

/** A pad in progress (docs/rules/FIREWEED.md, section 7): wells from one template off one surface spot. */
export interface Pad {
  templateId: string;
  /** Pad well n is drilled from seed `${seed}-${n}`. */
  seed: string;
  /** Wells on the pad, 2 to 4. */
  wells: number;
  /** Pad wells finished so far. */
  done: number;
}

/** Sundog's crew (docs/rules/OSSARA.md, section 7). */
export interface CrewSkill {
  /** 1 to 5; 3 changes nothing. */
  stars: number;
  /** Wells together since the last star with no recordable or worse. */
  cleanWells: number;
  /**
   * Which recorded cast the crew speaks with (docs/VOICES.md, crews): 0 is
   * Sundog's first crew, 1 and 2 are crews B and C. Left out (older saves),
   * see crewVoiceSet.
   */
  voices?: number;
}

/**
 * A crew's cast: its own, or for a crew from before casts (no `voices`)
 * the first cast on the player's rig and B or C by rig number in the fleet.
 */
export function crewVoiceSet(crew: CrewSkill, fleetUid?: number): number {
  return crew.voices ?? (fleetUid === undefined ? 0 : fleetVoiceSet(fleetUid));
}

/** A fleet rig's crew speaks with crew B's or C's voices, by rig number, so it sounds like other people. */
export function fleetVoiceSet(uid: number): number {
  return 1 + (uid % 2);
}

/** A newly hired crew's cast: B or C, never the voices of the crew it replaces. */
export function hiredVoiceSet(before: number): number {
  return before === 1 ? 2 : 1;
}

export interface Career {
  /** Seeds the job board, so a career's wells come out the same after a reload. */
  seed: string;
  /** Sundog's money, dollars. Below zero is the bank line. */
  money: number;
  /** 0 to 100. */
  reputation: number;
  rank: RankId;
  /** Wells handed over at TD. */
  wellsDrilled: number;
  /** Wells counted toward the next promotion: a lost-time incident starts it again. */
  wellsTowardPromotion: number;
  /** Kicks killed cleanly over the career (Senior driller needs one). */
  kicksKilledCleanly: number;
  /** Career days, game time: what "days since the last lost-time incident" counts. */
  day: number;
  rig: RigId;
  /** What was spent on the rig Sundog has now (its price and the rig kit bolted to it): sets its trade-in. */
  rigSpent: number;
  upgrades: OwnedUpgrade[];
  safety: SafetyRecord;
  log: CareerWell[];
  /** The pad being drilled, or null between pads (save version 13). */
  pad: Pad | null;
  /** The crew's skill (save version 13). */
  crew: CrewSkill;
  /** The number of the rig the player sits in (save version 19): never changes, never reused. */
  rigUid: number;
  /** The number the next rig bought gets. */
  nextRigUid: number;
  /** Sundog's other rigs, a Rig manager's fleet (docs/rules/GREYBANKS.md section 9; save version 19). */
  fleet: FleetRig[];
  /** A call-out waiting between wells, or null. */
  callout: Callout | null;
  /** Each rig's name and paint, by rig number (src/game/rigLook.ts; save version 20). Looks only. */
  looks: RigLooks;
  /** The legend wells handed over, in the order they were (docs/rules/LEGENDS.md; save version 21). */
  legends: LegendDone[];
  /** The finale has played once (it plays again only from its button). */
  finaleSeen: boolean;
  /** Sundog's named hands and who has moved on (docs/rules/CREW.md; save version 21). */
  hands: Hands;
  /** The last career year the player waited out spring breakup, or null (docs/rules/SEASONS.md; save version 21). */
  waitedBreakup: number | null;
  /** The training yard and community sponsorships (src/game/company.ts; save version 23). */
  company: Company;
  /**
   * Dev mode was used on this career (Kelbo, 20 Dec 2026, for playtesting):
   * left out until a dev boost or Unlock all, then kept for good, so the
   * reports say so and the Passport gets no stamp. Optional, so no new save
   * version: an older game just ignores it.
   */
  dev?: { unlockAll: boolean };
}

/** A legend well handed over: its template id and the career day it was. */
export interface LegendDone {
  id: string;
  day: number;
}

/** A new career: plan v2's starting money, reputation 20, a relief driller on the starter single. */
export function newCareer(seed = 'career'): Career {
  return {
    seed,
    money: economy.money.startingDollars,
    reputation: economy.reputation.start,
    rank: 'relief',
    wellsDrilled: 0,
    wellsTowardPromotion: 0,
    kicksKilledCleanly: 0,
    day: 0,
    rig: 'single',
    rigSpent: RIGS.single.price,
    upgrades: [],
    safety: { nearMisses: 0, recordables: 0, lostTime: 0, lastLostTimeDay: null, cleanStreak: 0, repToWin: 0 },
    log: [],
    pad: null,
    crew: { stars: careerTuning.crew.startStars, cleanWells: 0 },
    rigUid: 1,
    nextRigUid: 2,
    fleet: [],
    callout: null,
    looks: {},
    legends: [],
    finaleSeen: false,
    hands: firstHands(),
    waitedBreakup: null,
    company: newCompany(),
  };
}

// ---------------------------------------------------------------- ranks

/**
 * The rank the gates go by: Rig manager while dev mode's Unlock all is on,
 * otherwise the real one. Promotion, the title and the Passport keep the
 * real rank, so turning Unlock all off puts everything back.
 */
export function rankOf(career: Career): RankId {
  return career.dev?.unlockAll ? 'manager' : career.rank;
}

/** The reputation the gates go by: the top while Unlock all is on, otherwise the real one. */
export function reputationOf(career: Career): number {
  return career.dev?.unlockAll ? economy.reputation.max : career.reputation;
}

/** The ranks this build plays (career.json playableRanks): a Senior driller who meets Toolpush's line waits for milestone 10. */
export const PLAYABLE_RANKS = careerTuning.playableRanks as readonly RankId[];

/** The rank above, or null at the top (or at the last rank this build plays). */
export function nextRank(rank: RankId): RankId | null {
  const next = RANKS[RANKS.indexOf(rank) + 1];
  return next && PLAYABLE_RANKS.includes(next) ? next : null;
}

/** What the next promotion needs and how far along the career is, for the career screen. */
export interface PromotionProgress {
  rank: RankId;
  wells: { have: number; need: number };
  reputation: { have: number; need: number };
  kicksKilledCleanly: { have: number; need: number };
}

/** Progress toward the next rank, or null when there is no next rank to play yet. */
export function promotionProgress(career: Career): PromotionProgress | null {
  const rank = nextRank(career.rank);
  if (!rank) return null;
  const need = careerTuning.promotion[rank as Exclude<RankId, 'relief'>];
  return {
    rank,
    wells: { have: career.wellsTowardPromotion, need: need.wells },
    reputation: { have: career.reputation, need: need.reputation },
    kicksKilledCleanly: { have: career.kicksKilledCleanly, need: need.kicksKilledCleanly },
  };
}

function meets(p: PromotionProgress): boolean {
  return p.wells.have >= p.wells.need && p.reputation.have >= p.reputation.need && p.kicksKilledCleanly.have >= p.kicksKilledCleanly.need;
}

/** The contracts this rank may take. */
export function contractsFor(rank: RankId): ContractType[] {
  return careerTuning.contracts[rank] as ContractType[];
}

/** The rigs this rank may own. */
export function rigsFor(rank: RankId): RigId[] {
  return careerTuning.rigs[rank] as RigId[];
}

/**
 * The crew's stars as the tour plays them: the career's crew from Toolpush,
 * who picks the crew; before that Sundog's own crew, 3 stars, changing nothing.
 */
export function crewStarsFor(career: Career): number {
  return RANKS.indexOf(rankOf(career)) >= RANKS.indexOf('toolpush') ? career.crew.stars : 3;
}

// ---------------------------------------------------------- a finished well

/** What a finished well brings to the career: the settlement plus what happened on it. */
export interface WellResult {
  wellId: string;
  settlement: Settlement;
  /** Kicks graded "good" on the report. */
  kicksKilledCleanly: number;
  nearMisses: number;
  recordables: number;
  lostTime: number;
  assisted: boolean;
  /**
   * The tour's incidents, for the named hands (docs/rules/CREW.md): whose
   * task each was, and which were H2S exposures. Left out, the hands see
   * only the counts above.
   */
  incidents?: Pick<Incident, 'kind' | 'task' | 'what'>[];
}

/** What finishWell did, for the career screen to say. */
export interface CareerChange {
  career: Career;
  /** The player's own well as the log has it (left out when none was: a wait, or a call-out, which goes in as the fleet's). */
  well?: CareerWell;
  /** Interest paid on the bank line for the well's days, dollars. */
  interest: number;
  reputationChange: number;
  /** The rank the player was promoted to, if they were. */
  promotedTo: RankId | null;
  /** The operator's pad bonus paid for this well (a pad well after the first), dollars. */
  padBonus: number;
  /** The pad goes on: the rig walks to its next well. */
  walking: boolean;
  /** The crew gained a star (+1), lost one at a lost-time incident (-1), or neither (0). Toolpush and up only. */
  crewStar: number;
  /** What each fleet rig did meanwhile: an off-screen well or a stacked rig's cost (empty without a fleet). */
  fleet: FleetResult[];
  /** The legend well this one was, handed over for the first time (its template id), or null. */
  legend: string | null;
  /** Set when this change was a wait, not a well: spring breakup or (iceRoad) the Arctic rig waiting for the ice road; the days and the standby paid. */
  breakup?: { days: number; dollars: number; iceRoad?: true };
  /** The days off between the rig move and the next licence (docs/rules/SEASONS.md); shorter on a pad's walk. */
  lull?: number;
  /** How much of the well's reputation gain the top end held back (economy.json reputation.topTaper). */
  reputationTapered?: number;
  /** How much of the well's reputation loss the sponsorships took off (src/game/company.ts). */
  reputationCushioned?: number;
  /** The named hands who quit after this well, and who took their places (docs/rules/CREW.md, section 3). */
  quit?: HandsChange['quit'];
  /** Records heal: a clean streak won back this much reputation and cleared this many near misses. */
  healed?: { reputation: number; nearMisses: number };
}

/** The reputation a well's incidents cost (recordables, H2S exposures, lost-time), as a positive number. */
function incidentReputation(s: Settlement): number {
  return -s.reputation.reasons.filter((x) => x.id === 'recordable' || x.id === 'lostTime' || x.id === 'h2sExposure').reduce((sum, x) => sum + x.change, 0);
}

/** The reputation the next clean streak wins back (career.json safetyHeal share, at least 1, at most what is owed). */
export function healBack(safety: SafetyRecord): number {
  return safety.repToWin > 0 ? Math.min(safety.repToWin, Math.max(1, Math.round(safety.repToWin * careerTuning.safetyHeal.share))) : 0;
}

/**
 * Records heal (career.json safetyHeal): the safety record after a well. A
 * recordable or worse starts the clean streak again and adds what it cost to
 * the reputation that can be won back; every `wells` clean wells handed over
 * in a row win back `share` of it and clear the near misses.
 */
export function healRecord(safety: SafetyRecord, well: { handedOver: boolean; recordables: number; lostTime: number; incidentRep: number }): { safety: SafetyRecord; healed: { reputation: number; nearMisses: number } | null } {
  const h = careerTuning.safetyHeal;
  if (well.recordables > 0 || well.lostTime > 0) {
    return { safety: { ...safety, cleanStreak: 0, repToWin: safety.repToWin + Math.max(0, well.incidentRep) }, healed: null };
  }
  if (!well.handedOver) return { safety, healed: null };
  const streak = safety.cleanStreak + 1;
  if (streak < h.wells) return { safety: { ...safety, cleanStreak: streak }, healed: null };
  const back = healBack(safety);
  const healed = { reputation: back, nearMisses: safety.nearMisses };
  return { safety: { ...safety, cleanStreak: 0, repToWin: safety.repToWin - back, nearMisses: 0 }, healed: back > 0 || healed.nearMisses > 0 ? healed : null };
}

/**
 * A reputation gain in a career, harder to come by near the top: scaled by
 * (max - reputation) / topTaper, at least topTaperFloor of it and at least 1
 * (economy.json). Losses are never scaled.
 */
export function taperedGain(reputation: number, change: number): number {
  if (change <= 0) return change;
  const r = economy.reputation;
  const share = Math.min(1, Math.max(r.topTaperFloor, (r.max - reputation) / r.topTaper));
  return Math.max(1, Math.round(change * share));
}

/**
 * Pays a finished well into the career: money (and bank line interest),
 * reputation (the settlement's, incidents included), the counts toward
 * promotion, the safety record, the career day and the log. Then promotes
 * the player if the next rank's line is met. Returns a new career.
 */
export function finishWell(career: Career, result: WellResult): CareerChange {
  const s = result.settlement;
  const r = economy.reputation;
  const pads = careerTuning.pads;
  const handedOver = s.outcome === 'handedOver';
  // While a pad is on, the board offers only its next well, so this is it.
  // A lost well ends the pad; otherwise the rig walks to the next one.
  const padWell = career.pad ? career.pad.done + 1 : 0;
  const padLeft = career.pad && handedOver && padWell < career.pad.wells;
  const walking = padLeft === true;
  const nextPad: Pad | null = career.pad && walking ? { ...career.pad, done: padWell } : null;
  const padBonus = career.pad && handedOver && padWell >= 2 ? pads.bonusDollars : 0;
  // A jackup moves on and then waits for a calm sea to jack up (docs/rules/GREYBANKS.md, section 4);
  // not after a well on a lent rig, when Sundog's own stayed where it was.
  const lent = wellById(result.wellId)?.loan === true;
  const jack = walking || lent ? { hours: 0, dollars: 0 } : jackupMoveWait(career.rig, result.wellId);
  const moveDays = walking ? pads.walkHours / 24 : careerTuning.rigMoveDays + jack.hours / 24;
  const days = s.hours / 24 + moveDays;
  // Interest on what Sundog owed going into the well.
  const interest = career.money < 0 ? -career.money * economy.money.interestPerDay * days : 0;
  // The settlement's reputation already counts the incidents (settle()).
  // The sponsorships add a little to a well handed over; a gain comes harder
  // near the top (economy.json reputation.topTaper); the sponsorships soften
  // a loss (src/game/company.ts).
  const base = s.reputation.change + (handedOver ? sponsorsGain(career.company) : 0);
  const tapered = taperedGain(career.reputation, base);
  const reputationChange = cushioned(career.company, tapered);
  // The day the well was finished and the rig moved, then the lull between
  // jobs (docs/rules/SEASONS.md): the crew's days off and the next licence.
  // It costs nothing. A pad's walk to its next well gets a shorter one.
  const finished = career.day + days;
  const lull = lullDays(career.seed, career.log.length, walking);
  const day = finished + lull;
  const next: Career = {
    ...career,
    money: Math.round(career.money + s.profit + padBonus - interest - jack.dollars),
    reputation: Math.min(r.max, Math.max(r.min, career.reputation + reputationChange)),
    wellsDrilled: career.wellsDrilled + (handedOver ? 1 : 0),
    // Every well wears the rig a little (looks only; rigLook.ts).
    looks: lent ? career.looks : wornAfterWell(career.looks, career.rigUid),
    // A lost-time incident starts the count again; this well counts only without one.
    wellsTowardPromotion: result.lostTime > 0 ? 0 : career.wellsTowardPromotion + (handedOver ? 1 : 0),
    kicksKilledCleanly: career.kicksKilledCleanly + result.kicksKilledCleanly,
    day,
    safety: {
      ...career.safety,
      nearMisses: career.safety.nearMisses + result.nearMisses,
      recordables: career.safety.recordables + result.recordables,
      lostTime: career.safety.lostTime + result.lostTime,
      lastLostTimeDay: result.lostTime > 0 ? finished : career.safety.lastLostTimeDay,
    },
    log: [
      ...career.log,
      {
        wellId: result.wellId,
        contract: s.contract,
        outcome: handedOver ? 'handedOver' : s.outcome === 'suspended' ? 'suspended' : 'lost',
        profit: Math.round(s.profit + padBonus),
        reputationChange,
        recordables: result.recordables,
        lostTime: result.lostTime,
        assisted: result.assisted,
        day: finished,
        ...(result.kicksKilledCleanly > 0 ? { kicksKilled: result.kicksKilledCleanly } : {}),
        ...(career.pad ? { pad: { well: padWell, wells: career.pad.wells } } : {}),
      },
    ],
    pad: nextPad,
  };
  // Records heal: clean wells in a row win back some of what incidents cost
  // (not tapered: it is reputation the career already had) and clear the near misses.
  // Only what they really cost, after the sponsorships' cushion, so a healed record never leaves the career better off.
  const heal = healRecord(next.safety, { handedOver, recordables: result.recordables, lostTime: result.lostTime, incidentRep: -cushioned(career.company, -incidentReputation(s)) });
  next.safety = heal.safety;
  if (heal.healed) next.reputation = Math.min(r.max, next.reputation + heal.healed.reputation);
  // A legend well handed over for the first time goes on the legend board's ticks.
  const legend = handedOver ? newLegend(career, result.wellId) : null;
  if (legend) next.legends = [...career.legends, { id: legend, day: finished }];
  // A Toolpush's own crew learns: a star after clean wells together, one lost at a lost-time incident.
  let crewStar = 0;
  if (RANKS.indexOf(rankOf(career)) >= RANKS.indexOf('toolpush')) {
    const learnt = crewAfterWell(career.crew, { handedOver, recordables: result.recordables, lostTime: result.lostTime }, career.company);
    next.crew = learnt.crew;
    crewStar = learnt.star;
  }
  // The named hands remember the well: trust moves, and after a bad one a wary hand may quit.
  const hands = afterWell(career.hands, handsSee(result, handedOver, s.outcome === 'lost'), career.seed, career.log.length, finished, joiningTrust(career.company, handsTuning.newStart));
  next.hands = hands.hands;
  // The fleet's rigs worked (or sat stacked) while this well was drilled, and through the lull.
  const fleet = passDays(career, next, days + lull, day);
  const progress = promotionProgress(next);
  let promotedTo: RankId | null = null;
  if (progress && meets(progress)) {
    promotedTo = progress.rank;
    next.rank = progress.rank;
    next.wellsTowardPromotion = 0;
  }
  const reputationTapered = base - tapered;
  const reputationCushioned = reputationChange - tapered;
  return {
    career: next,
    // The fleet's wells go in the log after it.
    well: next.log[career.log.length]!,
    interest: Math.round(interest),
    reputationChange,
    promotedTo,
    padBonus,
    walking,
    crewStar,
    fleet,
    legend,
    quit: hands.quit,
    lull,
    ...(heal.healed ? { healed: heal.healed } : {}),
    ...(reputationTapered > 0 ? { reputationTapered } : {}),
    ...(reputationCushioned > 0 ? { reputationCushioned } : {}),
  };
}

/**
 * A crew after a well (docs/rules/OSSARA.md, section 7): a star after
 * crew.json starAfterWells clean wells together (up to 5), one lost at a
 * lost-time incident (down to 1); a recordable or a well not handed over
 * starts the count again. The player's crew and every fleet rig's crew learn
 * the same way. `star` is the change: -1, 0 or 1.
 */
export function crewAfterWell(crew: CrewSkill, well: { handedOver: boolean; recordables: number; lostTime: number }, company: Company): { crew: CrewSkill; star: number } {
  const after = starAfterWells(company, crewTuning.starAfterWells);
  if (well.lostTime > 0) {
    const star = crew.stars > 1 ? -1 : 0;
    return { crew: { ...crew, stars: crew.stars + star, cleanWells: 0 }, star };
  }
  if (well.recordables > 0 || !well.handedOver) return { crew: { ...crew, cleanWells: 0 }, star: 0 };
  if (crew.cleanWells + 1 >= after && crew.stars < 5) return { crew: { ...crew, stars: crew.stars + 1, cleanWells: 0 }, star: 1 };
  return { crew: { ...crew, cleanWells: Math.min(after, crew.cleanWells + 1) }, star: 0 };
}

/** The well as the named hands see it: from the tour's incidents, or only the counts. */
function handsSee(result: WellResult, handedOver: boolean, lost: boolean): WellForHands {
  if (result.incidents) return wellForHands(handedOver, lost, result.kicksKilledCleanly, result.incidents);
  const unknown = (n: number): null[] => Array.from({ length: n }, () => null);
  return { handedOver, lost, kicksKilledCleanly: result.kicksKilledCleanly, nearMisses: result.nearMisses, recordables: unknown(result.recordables), lostTime: unknown(result.lostTime), h2sExposures: 0 };
}

/**
 * Days passing up to career day `day`, paid into `next` in place: the
 * company's day rate (training yard, sponsorships), and what the fleet's rigs
 * did (off-screen wells, a stacked rig's cost, a call-out). Returns each
 * fleet rig's result; empty without a fleet.
 */
function passDays(career: Career, next: Career, days: number, day: number): FleetResult[] {
  const r = economy.reputation;
  // The training yard and the sponsorships cost every day (src/game/company.ts).
  next.money = Math.round(next.money - companyPerDay(career.company) * days);
  const fleet = resolveFleet(career, days, day);
  if (fleet.results.length === 0) return [];
  next.money = Math.round(next.money + fleet.money);
  next.reputation = Math.min(r.max, Math.max(r.min, next.reputation + cushioned(career.company, taperedGain(next.reputation, fleet.reputation))));
  next.safety = {
    ...next.safety,
    recordables: next.safety.recordables + fleet.recordables,
    lostTime: next.safety.lostTime + fleet.lostTime,
    lastLostTimeDay: fleet.lostTime > 0 ? day : next.safety.lastLostTimeDay,
  };
  next.log = [...next.log, ...fleet.results.flatMap((x) => (x.well ? [x.well] : []))];
  next.fleet = fleet.fleet;
  next.callout = fleet.callout;
  return fleet.results;
}

/**
 * What `days` days cost Sundog besides the rig the player sits in, dollars:
 * the company's day rate, the fleet rigs with no work, and the interest on
 * the bank line. The working rigs' wells aren't in it: they pay when they
 * come in.
 */
function idleDayCosts(career: Career, days: number): number {
  const stacked = career.fleet.filter((r) => !r.job).reduce((sum, r) => sum + Math.round(stackedShare(career, r.rig) * RIGS[r.rig].dayRate * days), 0);
  const interest = career.money < 0 ? -career.money * economy.money.interestPerDay * days : 0;
  return Math.round(companyPerDay(career.company) * days + stacked + interest);
}

/** The rig move day a new crew or a move to another of Sundog's rigs takes, with what every day costs (idleDayCosts). */
export function afterMoveDay(career: Career): Career {
  const days = careerTuning.rigMoveDays;
  return { ...career, money: career.money - idleDayCosts(career, days), day: career.day + days };
}

/** Whole days since the last lost-time incident, or null if there has never been one. */
export function daysSinceLostTime(career: Career): number | null {
  const last = career.safety.lastLostTimeDay;
  return last === null ? null : Math.floor(career.day - last);
}

// ------------------------------------------------------------- job board

/** A well on the job board. */
export interface Offer {
  templateId: string;
  /** Seeds the generated well (generateWell) and then the tour. */
  wellSeed: string;
  contracts: ContractType[];
  /** A pad job: its seed, how many wells, and which one this offer drills. */
  pad?: { seed: string; wells: number; well: number };
  /** The operator lends this rig for the well (loanOffer). */
  loan?: RigId;
  /** What Sundog pays up front for that rig, dollars (a leased rig; an operator's loan is free). */
  rentDollars?: number;
}

/** The well an offer drills: its id (generateWell). */
export function offerWellId(offer: Offer): string {
  return `${offer.templateId}~${offer.wellSeed}`;
}

/** Why a template isn't on the board yet, for the career screen to show as a goal. */
export interface LockedTemplate {
  templateId: string;
  needs: { rig?: RigId; reputation?: number };
}

/**
 * True when one of Sundog's rigs can drill a template's well (rigCanDrill in
 * fleet.ts: a rig at least as big as the template's, reaching its deepest
 * TD; offshore and Arctic rigs only their own wells). Without a fleet, that
 * is the rig the player sits in.
 */
function canDrill(career: Career, t: WellTemplate): boolean {
  return ownedRigs(career).some((rig) => rigCanDrill(rig, t));
}

/** True when the rig the player sits in can drill an offer's well (the board may hold wells only a fleet rig can). */
export function playerCanDrill(career: Career, offer: Offer): boolean {
  const t = templateById(offer.templateId);
  return t !== undefined && rigCanDrill(offer.loan ?? career.rig, t);
}

/**
 * A jackup's wait to jack up on the next location: the hours until a day of
 * sea under the jacking limit, drawn for the month of the well just
 * finished, at moveShare of the day rate (paid by Sundog). Nothing for any
 * other rig. The draw comes from the finished well's own seed, so it is the
 * same on a replay.
 */
export function jackupMoveWait(rig: RigId, wellId: string): { hours: number; dollars: number } {
  const well = wellById(wellId);
  const climate = well ? REGIONS[well.region]?.sea : undefined;
  if (rig !== 'jackup' || !well || !climate) return { hours: 0, dollars: 0 };
  const hours = jackWaitHours(climate, well.start.month, Rng.fromSeed(`${wellId}:jack`));
  return { hours, dollars: Math.round((hours / 24) * RIGS[rig].dayRate * seaTuning.moveShare) };
}

/** True when Sundog is past the bank line: only cheap daywork until it is paid down. */
export function pastBankLine(career: Career): boolean {
  return career.money < economy.money.bankLineDollars;
}

function cheapest(region: readonly WellTemplate[]): Set<string> {
  const byDepth = [...region].sort((a, b) => a.tdFt - b.tdFt);
  return new Set(byDepth.slice(0, careerTuning.board.cheapTemplates).map((t) => t.id));
}

/** The regions a list covers: the one asked for, or every region with templates. */
function regionsOf(region?: string): string[] {
  return region ? [region] : Object.keys(TEMPLATES);
}

/**
 * The templates the career can take now, region by region in each region's
 * order (every region unless one is named). A Coldspring well needs the
 * triple, so the regions open with the rigs.
 */
export function openTemplates(career: Career, region?: string): WellTemplate[] {
  return regionsOf(region).flatMap((r) => {
    const list = TEMPLATES[r] ?? [];
    const cheap = cheapest(list);
    return list.filter(
      (t) => canDrill(career, t) && reputationOf(career) >= t.needs.reputation && (!pastBankLine(career) || cheap.has(t.id)),
    );
  });
}

/** Templates still out of reach, and what each needs. */
export function lockedTemplates(career: Career, region?: string): LockedTemplate[] {
  const open = new Set(openTemplates(career, region).map((t) => t.id));
  return regionsOf(region)
    .flatMap((r) => TEMPLATES[r] ?? [])
    .filter((t) => !open.has(t.id))
    .map((t) => {
      const needs: LockedTemplate['needs'] = {};
      if (!canDrill(career, t)) needs.rig = t.rig;
      if (reputationOf(career) < t.needs.reputation) needs.reputation = t.needs.reputation;
      return { templateId: t.id, needs };
    });
}

/** True when a logged well was drawn from this template (its id is the template's, a tilde and the seed). */
export function isOfType(wellId: string, t: WellTemplate): boolean {
  return wellId.startsWith(`${t.id}~`);
}

/**
 * How stale a template is on the board, 0 freshest (docs/CAREER.md, the job
 * board): 1 for a type drilled on one of the last two wells, 2 for a type
 * outgrown (every rig Sundog owns that could drill it is `outgrownBy` styles
 * bigger than it needs), 3 for a type drilled on both of the last two.
 */
function staleness(career: Career, t: WellTemplate): 0 | 1 | 2 | 3 {
  const last = career.log.filter((w) => !w.offScreen && !w.chair).slice(-2);
  const times = last.filter((w) => isOfType(w.wellId, t)).length;
  if (times === 2) return 3;
  if (outgrown(career, t)) return 2;
  return times === 1 ? 1 : 0;
}

function outgrown(career: Career, t: WellTemplate): boolean {
  return ownedRigs(career).every((rig) => !rigCanDrill(rig, t) || rigRank(rig) - rigRank(t.rig) >= careerTuning.board.outgrownBy);
}

/**
 * The job board after the career's last well: up to `offers` different wells
 * from the open templates, drawn from the career's seed and its well count,
 * so the same career shows the same board after a reload. The freshest types
 * come first (staleness), and one is always the kind the player's rig was
 * built for. Contracts are the template's, cut to what the rank may take
 * (daywork only past the bank line).
 */
export function jobBoard(career: Career, region?: string): Offer[] {
  const allowed = pastBankLine(career) ? (['daywork'] as ContractType[]) : contractsFor(rankOf(career));
  // On a pad, the board is the pad's next well and nothing else.
  if (career.pad) return [padOffer(career.pad, allowed)];
  const contractsOf = (t: WellTemplate) => (t.contracts ?? ['daywork']).filter((c) => allowed.includes(c));
  const everyOpen = openTemplates(career, region).filter((t) => workable(career, t) && contractsOf(t).length > 0);
  // A fleet sees one more offer for each of its other rigs.
  const wanted = careerTuning.board.offers + career.fleet.length;
  const current = everyOpen.filter((t) => !outgrown(career, t));
  const pool = [...seasonPool(career, current.length >= wanted ? current : everyOpen, wanted)];
  const board = career.log.length;
  const rng = Rng.fromSeed(`${career.seed}:${board}:board`);
  const offers: Offer[] = [];
  const pads = careerTuning.pads;
  const offer = (t: WellTemplate, seed: string): Offer =>
    // A pad's well count comes from its own stream, so boards without pads come out as they always did.
    pads.regions.includes(t.region)
      ? { templateId: t.id, wellSeed: `${seed}-1`, contracts: contractsOf(t), pad: { seed, wells: Rng.fromSeed(`${seed}:pad`).int(pads.wells[0] ?? 2, pads.wells[1] ?? 4), well: 1 } }
      : { templateId: t.id, wellSeed: seed, contracts: contractsOf(t) };
  /** Puts one of the freshest templates in `from` on the board. */
  const draw = (from: readonly WellTemplate[]): void => {
    const freshest = Math.min(...from.map((t) => staleness(career, t)));
    const fresh = from.filter((t) => staleness(career, t) === freshest);
    const t = fresh[rng.int(0, fresh.length - 1)] as WellTemplate;
    if (pool.includes(t)) pool.splice(pool.indexOf(t), 1);
    offers.push(offer(t, `${career.seed}-${board}-${offers.length}`));
  };
  const notThrice = (t: WellTemplate): boolean => staleness(career, t) < 3;
  // One well of the kind the player's rig was built for, in season if there is one.
  const ownKind = (t: WellTemplate): boolean => t.rig === career.rig && notThrice(t);
  const own = pool.some(ownKind) ? pool.filter(ownKind) : everyOpen.filter(ownKind);
  if (own.length > 0) draw(own);
  // The rest, never a type that was the last two wells running.
  while (offers.length < wanted && pool.some(notThrice)) draw(pool);
  // Each rig Sundog has free (the player's and every stacked fleet rig) sees at
  // least one well it can drill, when one is open: an offshore or Arctic rig
  // drills only its own few templates, so a random board often had nothing for
  // it, and a stacked semi cost about $70k a day waiting. The extra well comes
  // from the rig's own stream and seed, so sending another offer never changes it.
  const free = [{ uid: career.rigUid, rig: career.rig }, ...career.fleet.filter((r) => r.job === null)];
  for (const { uid, rig } of free) {
    // A pad is drilled from the chair, so it's no work for a fleet rig.
    const suits = (t: WellTemplate): boolean => rigCanDrill(rig, t) && (uid === career.rigUid || !pads.regions.includes(t.region));
    if (offers.some((o) => suits(templateById(o.templateId)!))) continue;
    const fits = everyOpen.filter(suits);
    if (fits.length === 0) continue;
    const t = fits[Rng.fromSeed(`${career.seed}:${board}:board:${uid}`).int(0, fits.length - 1)] as WellTemplate;
    offers.push(offer(t, `${career.seed}-${board}-rig${uid}`));
  }
  const loan = region === undefined ? loanOffer(career, board) : null;
  if (loan) offers.unshift(loan);
  // An offer already sent to a fleet rig is off the board.
  return offers.filter((o) => !offerSent(career, o));
}

/**
 * The loaned triple (Kelbo, 21 Dec 2026: get out of Esker sooner): once a
 * driller has `firstAfterWells` wells behind them, an operator lends a triple
 * for one Coldspring well, on daywork. The offer waits on the board until
 * it's drilled, and another comes `everyWells` wells after the last one, until
 * Sundog has a triple of its own.
 */
function loanOffer(career: Career, board: number): Offer | null {
  const loan = careerTuning.board.loan;
  if (career.wellsDrilled < loan.firstAfterWells || rankOf(career) === 'relief' || pastBankLine(career)) return null;
  const list = TEMPLATES[loan.region] ?? [];
  if (list.some((t) => canDrill(career, t))) return null;
  const last = career.log.map((w) => list.some((t) => isOfType(w.wellId, t))).lastIndexOf(true);
  if (last >= 0 && career.log.length - last < loan.everyWells) return null;
  const open = list.filter((t) => reputationOf(career) >= t.needs.reputation && workable(career, t));
  // A type not lent last time, if there is one.
  const fresh = open.filter((t) => !isOfType(career.log[last]?.wellId ?? '', t));
  const from = fresh.length > 0 ? fresh : open;
  if (from.length === 0) return null;
  const seed = `${career.seed}-${board}-loan`;
  const t = from[Rng.fromSeed(seed).int(0, from.length - 1)] as WellTemplate;
  return { templateId: t.id, wellSeed: seed, contracts: ['daywork'], loan: t.rig };
}

/**
 * True when a template's region is working on the career's date: not a land
 * region under spring breakup's road bans, and for an ice-road well, a date
 * with the road open and enough of it left (docs/rules/SEASONS.md;
 * docs/rules/FROSTBANK.md).
 */
export function workable(career: Career, t: WellTemplate): boolean {
  if (regionClosed(career.seed, career.day, t.region)) return false;
  return REGIONS[t.region]?.iceRoad ? iceRoadFits(career, t) : true;
}

/**
 * An ice-road well starts on the career's date, so the date must be one an
 * offer could start on: after the forecast opening (plus the clamp, when the
 * road is open whatever the truth), and with at least slackMin times the
 * well's par days left before the forecast deadline (less the clamp), so a
 * well drilled near par always makes it out.
 */
function iceRoadFits(career: Career, t: WellTemplate): boolean {
  const { month, day } = careerDate(career.day);
  const doy = dayOfYear(month, day);
  const forecast = forecastSeason();
  const sample = generateWell(t, 'board');
  const parDays = parFor(sample, defaultChoices(sample)).hours / 24;
  return doy >= forecast.openDay + arcticTuning.seasonClampDays && deadlineDay(forecast) - arcticTuning.seasonClampDays - doy >= arcticTuning.slackMin * parDays;
}

/**
 * The templates the board draws from on the career's date: those whose
 * months take in the career's month, widening a month either side at a time
 * until there are enough for the board (docs/rules/SEASONS.md, section 2).
 * If even the widest set is short, every workable template.
 */
function seasonPool(career: Career, open: WellTemplate[], wanted: number): WellTemplate[] {
  for (const months of boardMonths(career.day)) {
    const fit = open.filter((t) => t.vary.months.some((m) => months.includes(m)));
    if (fit.length >= wanted) return fit;
  }
  return open;
}

/** The pad's next well as an offer. */
function padOffer(pad: Pad, allowed: readonly ContractType[]): Offer {
  const t = templateById(pad.templateId);
  const contracts = (t?.contracts ?? ['daywork']).filter((c) => allowed.includes(c));
  const well = pad.done + 1;
  return {
    templateId: pad.templateId,
    wellSeed: `${pad.seed}-${well}`,
    // Past the bank line a pad keeps its daywork well even if the template has none.
    contracts: contracts.length > 0 ? contracts : ['daywork'],
    pad: { seed: pad.seed, wells: pad.wells, well },
  };
}

/** Taking an offer: a pad's first well starts the pad (the career is otherwise unchanged). */
export function takePad(career: Career, offer: Offer): Career {
  if (!offer.pad || career.pad) return career;
  return { ...career, pad: { templateId: offer.templateId, seed: offer.pad.seed, wells: offer.pad.wells, done: 0 } };
}

/** Pays an offer's rent, if it has one: the leased rig's price, up front and gone whatever the well does. */
export function payRent(career: Career, offer: Offer): Career {
  return offer.rentDollars ? { ...career, money: career.money - offer.rentDollars } : career;
}

/**
 * A job put back before spud: what taking it changed is undone. A pad none of
 * whose wells is drilled is off again, and a leased rig's rent comes back
 * (only a legend's loan has one).
 */
export function putBackJob(career: Career, well: WellSpec): Career {
  const legend = templateById(well.template ?? '')?.legend ?? false;
  return {
    ...career,
    pad: career.pad?.done === 0 ? null : career.pad,
    money: career.money + (legend && well.loan ? legendTuning.lease.dollars : 0),
  };
}

/** Walks away from the pad part-way: the rest of its wells go, and so does some reputation. */
export function quitPad(career: Career): Career {
  if (!career.pad) return career;
  const r = economy.reputation;
  return {
    ...career,
    pad: null,
    reputation: Math.min(r.max, Math.max(r.min, career.reputation - careerTuning.pads.quitReputation)),
  };
}

/**
 * The well an offer is for, as the tour drills it: the template's well for
 * the offer's seed, on Sundog's own rig, offered on the contracts the rank
 * may take (the plan screen offers only those).
 */
export function wellForOffer(career: Career, offer: Offer): WellSpec {
  const template = templateById(offer.templateId);
  if (!template) throw new Error(`No well template ${offer.templateId}`);
  // Old Nine is drilled on the bare single as it came, whatever Sundog owns.
  const rig = offer.loan ?? (template.bare ? template.rig : career.rig);
  const well = { ...generateWell(template, offer.wellSeed), ...(offer.loan ? { loan: true } : {}) };
  // The well starts on the career's date, so its weather, sea and ice road
  // are the season's (docs/rules/SEASONS.md). A legend keeps its own month:
  // it's hand-made.
  if (template.legend) return { ...well, rig, contracts: [...offer.contracts] };
  const date = careerDate(career.day);
  const dated = { ...well, rig, contracts: [...offer.contracts], start: { ...well.start, month: date.month, day: Math.min(28, date.day) } };
  // From Driller, some jobs carry a special term; a pad or a loaned rig is twist enough.
  return offer.pad || offer.loan || rankOf(career) === 'relief' ? dated : withTwist(dated, offer.wellSeed);
}

/** The kit on the rig for an offer's well: none on Old Nine, the loaned rig's own and what travels on a loan, Sundog's otherwise. */
export function kitForOffer(career: Career, offer: Offer): OwnedUpgrade[] {
  if (templateById(offer.templateId)?.bare) return [];
  return offer.loan ? kitOnto(career, offer.loan) : career.upgrades;
}

/** Sundog's kit on another rig: what travels comes along, and what is built into that rig is there, new. */
function kitOnto(career: Career, rig: RigId): OwnedUpgrade[] {
  const built = (RIGS[rig].comesWith ?? []) as UpgradeId[];
  const kept = career.upgrades.filter((u) => KIT_DATA[u.id].kind === 'travels' && !built.includes(u.id));
  return [...kept, ...built.map((id) => ({ id, secondHand: false }))];
}

// ------------------------------------------------------- the legend wells

/** One legend well on the Legend wells board (docs/rules/LEGENDS.md, section 1). */
export interface LegendSlot {
  templateId: string;
  /** When it was handed over, or null while it is still to do. */
  done: LegendDone | null;
  /** The offer to take it now, or null (done, or not drillable yet: see `needs`). */
  offer: Offer | null;
  /** Why it can't be taken now: the rig it needs, or the bank line (turnkey only). Null when it can. */
  needs: { rig: RigId } | { bankLine: true } | { breakup: true } | null;
}

/** The legend template id a finished well was, if it was one not handed over before. */
function newLegend(career: Career, wellId: string): string | null {
  const id = wellId.split('~')[0] ?? '';
  if (!legendTuning.wells.includes(id) || !templateById(id)?.legend) return null;
  return career.legends.some((l) => l.id === id) ? null : id;
}

/**
 * The Legend wells board, a Rig manager's (empty before, and while a pad is
 * on). Each legend needs the rig the player sits in to drill it (Old Nine
 * brings its own single); a fleet rig can't drill one off screen. A lost
 * legend stays on the board: only handing it over ticks it. Each try draws a
 * new true rock from the career's well count; the forecast stays the same.
 */
export function legendBoard(career: Career): LegendSlot[] {
  if (rankOf(career) !== 'manager' || career.pad) return [];
  return legendTuning.wells.flatMap((id) => {
    const template = templateById(id);
    if (!template) return [];
    const done = career.legends.find((l) => l.id === id) ?? null;
    let needs: LegendSlot['needs'] = null;
    // A rig Sundog doesn't own can be leased for the one well (Kelbo, 21 Dec
    // 2026: the last legend no longer waits on the semi's full price).
    const lease = legendTuning.lease;
    const leased = template.rig === lease.rig && !ownedRigs(career).includes(template.rig) && career.money >= lease.dollars;
    if (!template.bare && !leased && !rigCanDrill(career.rig, template)) needs = { rig: template.rig };
    else if (pastBankLine(career)) needs = { bankLine: true };
    else if (regionClosed(career.seed, career.day, template.region)) needs = { breakup: true };
    const offer: Offer | null =
      done || needs ? null : { templateId: id, wellSeed: `${career.seed}-legend-${career.log.length}`, contracts: ['turnkey'], ...(leased ? { loan: template.rig, rentDollars: lease.dollars } : {}) };
    return [{ templateId: id, done, offer, needs: done ? null : needs }];
  });
}

// --------------------------------------------------------- spring breakup

/** A wait's price: the days, the standby on the rig the player sits in, and what the days cost besides (idleDayCosts), dollars. */
export interface WaitCost {
  days: number;
  dollars: number;
  others: number;
}

/** Waiting out breakup: the days to the bans coming off and the standby bill, or null when there's nothing to wait out. */
export function breakupWait(career: Career): (WaitCost & { year: number }) | null {
  if (career.pad || !breakupOn(career.seed, career.day)) return null;
  const year = careerDate(career.day).year;
  if (career.waitedBreakup === year) return null;
  const cost = waitOutCost(career.seed, career.day, RIGS[career.rig].dayRate);
  return cost.days > 0 ? { ...cost, others: idleDayCosts(career, cost.days), year } : null;
}

/**
 * The Wait out breakup button (docs/rules/SEASONS.md, section 3): the
 * calendar moves to the day the road bans come off, Sundog pays standby on
 * the rig it sits in (and bank line interest, if it owes), and the fleet's
 * rigs work or sit stacked meanwhile. Null when there's nothing to wait out.
 */
export function waitOutBreakup(career: Career): CareerChange | null {
  const wait = breakupWait(career);
  if (!wait) return null;
  const interest = career.money < 0 ? -career.money * economy.money.interestPerDay * wait.days : 0;
  const day = career.day + wait.days;
  const next: Career = { ...career, money: Math.round(career.money - wait.dollars - interest), day, waitedBreakup: wait.year };
  const fleet = passDays(career, next, wait.days, day);
  return { career: next, interest: Math.round(interest), reputationChange: 0, promotedTo: null, padBonus: 0, walking: false, crewStar: 0, fleet, legend: null, breakup: { days: wait.days, dollars: wait.dollars } };
}

/**
 * Waiting for the ice road: the player sits in the Arctic winter rig and no
 * Frostbank well can start on the career's date (the road is shut, or too
 * little of it is left). The days to the next season's first offer day (the
 * forecast opening plus the clamp, docs/rules/FROSTBANK.md section 3) and
 * the standby bill, at breakup's standby share. Null otherwise, and when
 * Sundog's reputation is too low for any of them: waiting wouldn't help
 * (iceRoadReputation).
 */
export function iceRoadWait(career: Career): WaitCost | null {
  if (career.pad || !isArctic(career.rig)) return null;
  const wells = arcticWells(career).filter((t) => reputationOf(career) >= t.needs.reputation);
  if (wells.length === 0 || wells.some((t) => workable(career, t))) return null;
  const { year, month, day } = careerDate(career.day);
  const firstDay = forecastSeason().openDay + arcticTuning.seasonClampDays;
  // This year's opening if it's still ahead, else next year's.
  const thisYear = careerDayOfYearDay(year, firstDay);
  const target = dayOfYear(month, day) < firstDay ? thisYear : careerDayOfYearDay(year + 1, firstDay);
  const days = Math.max(1, Math.ceil(target - career.day));
  return { days, dollars: Math.round(days * RIGS[career.rig].dayRate * seasonsTuning.breakup.standbyShare), others: idleDayCosts(career, days) };
}

/** The wells on the board's list that the rig the player sits in can drill. */
function arcticWells(career: Career): WellTemplate[] {
  return Object.values(TEMPLATES)
    .flat()
    .filter((t) => rigCanDrill(career.rig, t));
}

/** In the Arctic rig with too little reputation for any of its wells: the lowest one of them needs. Null otherwise. */
export function iceRoadReputation(career: Career): number | null {
  if (career.pad || !isArctic(career.rig)) return null;
  const needs = Math.min(...arcticWells(career).map((t) => t.needs.reputation));
  return reputationOf(career) < needs ? needs : null;
}

/** The career day a day of the year (1 to 365) falls on in a calendar year. */
function careerDayOfYearDay(year: number, yearDay: number): number {
  return careerDayOf({ year, month: 1, day: 1 }) + yearDay - 1;
}

/**
 * The Wait for the ice road button: like waiting out breakup, the calendar
 * moves on to the road's next opening, Sundog pays standby on the Arctic
 * rig, and the fleet's rigs work or sit stacked meanwhile. Null when there's
 * nothing to wait for.
 */
export function waitForIceRoad(career: Career): CareerChange | null {
  const wait = iceRoadWait(career);
  if (!wait) return null;
  const interest = career.money < 0 ? -career.money * economy.money.interestPerDay * wait.days : 0;
  const day = career.day + wait.days;
  const next: Career = { ...career, money: Math.round(career.money - wait.dollars - interest), day };
  const fleet = passDays(career, next, wait.days, day);
  return { career: next, interest: Math.round(interest), reputationChange: 0, promotedTo: null, padBonus: 0, walking: false, crewStar: 0, fleet, legend: null, breakup: { days: wait.days, dollars: wait.dollars, iceRoad: true } };
}

/** Every legend well handed over (the ones built so far). */
export function legendsComplete(career: Career): boolean {
  return legendTuning.wells.every((id) => career.legends.some((l) => l.id === id));
}

/** The finale is due: every legend handed over, and it hasn't played yet. */
export function finaleDue(career: Career): boolean {
  return legendsComplete(career) && !career.finaleSeen;
}

/** The career after the finale has played. */
export function seeFinale(career: Career): Career {
  return career.finaleSeen ? career : { ...career, finaleSeen: true };
}

// ------------------------------------------------------------ the crew

/** A crew for hire on the Crew card. */
export interface Hire {
  stars: number;
  /** What it adds to the day rate (negative: it costs less), dollars a day. */
  wageDollarsPerDay: number;
}

/**
 * The crews a Toolpush can hire between wells: `hires` crews of 1 to 5
 * stars, drawn from the career's seed and well count (the same after a
 * reload, new after each well). None before Toolpush. A Rig manager's fleet
 * rig (`uid`, src/game/fleet.ts) draws its own crews from its own stream.
 */
export function crewHires(career: Career, uid = career.rigUid): Hire[] {
  if (RANKS.indexOf(rankOf(career)) < RANKS.indexOf('toolpush')) return [];
  const own = uid === career.rigUid ? '' : `:${uid}`;
  const rng = Rng.fromSeed(`${career.seed}:${career.log.length}:crew${own}`);
  return Array.from({ length: crewTuning.hires }, () => {
    // The training yard's crews come out better (src/game/company.ts).
    const stars = yardStars(career.company, rng.int(1, 5));
    return { stars, wageDollarsPerDay: wageDollarsPerDay(stars) };
  });
}

/** Hires a crew off the card: it starts with no clean wells together, and the change takes the rig move day. */
export function hireCrew(career: Career, hire: Hire): Career {
  return afterMoveDay({ ...career, crew: { stars: hire.stars, cleanWells: 0, voices: hiredVoiceSet(crewVoiceSet(career.crew)) } });
}

// ------------------------------------------------------------ the shop

/** Why a purchase can't go ahead. */
export type ShopRefusal = 'money' | 'owned' | 'rank' | 'sameRig' | 'rig';

/** The price of an upgrade, new or second-hand, dollars. */
export function kitPrice(id: UpgradeId, secondHand: boolean): number {
  const price = KIT_DATA[id].price;
  return secondHand ? Math.round(price * SECOND_HAND_SHARE) : price;
}

/**
 * Buys an upgrade with money on hand (never on the bank line). Kit already
 * owned can't be bought again, except to replace second-hand kit with new.
 */
export function buyKit(career: Career, id: UpgradeId, secondHand: boolean): Career | ShopRefusal {
  const out = fitKit(career, career.money, id, secondHand);
  // New kit goes in with the rig cleaned up (the wear the 3D window shows).
  return typeof out === 'string' ? out : { ...career, ...out, looks: cleanedUp(career.looks, career.rigUid) };
}

/** One of Sundog's rigs as the shop sees it: the player's (career.ts) or a fleet rig (fleet.ts). */
export interface KitRig {
  rig: RigId;
  upgrades: OwnedUpgrade[];
  rigSpent: number;
}

/**
 * The shop's rules for one rig, paid from `money`: the kit must fit, kit
 * owned can't be bought again (except new over second-hand), and rig kit
 * adds to what was spent on the rig. Returns the rig's new kit and spend and
 * the money left. buyKit uses it for the player's rig, outfitFleetRig for a
 * fleet rig.
 */
export function fitKit(rig: KitRig, money: number, id: UpgradeId, secondHand: boolean): { upgrades: OwnedUpgrade[]; rigSpent: number; money: number } | ShopRefusal {
  if (!kitFits(id, rig.rig)) return 'rig';
  const owned = rig.upgrades.find((u) => u.id === id);
  if (owned && (secondHand || !owned.secondHand)) return 'owned';
  const price = kitPrice(id, secondHand);
  if (money < price) return 'money';
  return {
    money: money - price,
    rigSpent: rig.rigSpent + (KIT_DATA[id].kind === 'rig' ? price : 0),
    upgrades: [...rig.upgrades.filter((u) => u.id !== id), { id, secondHand }],
  };
}

/** What the rig Sundog has now would fetch as a trade-in, dollars. */
export function tradeIn(career: Career): number {
  return Math.round(career.rigSpent * careerTuning.tradeInShare);
}

/**
 * What moving to another rig costs after the trade-in, dollars. Below zero
 * when the old rig is worth more than the new one: Sundog is paid the rest.
 */
export function rigCost(career: Career, rig: RigId): number {
  return RIGS[rig].price - tradeIn(career);
}

/**
 * True when Sundog can move to another rig now: money on hand for one that
 * costs something, and at any balance for a trade down that costs nothing.
 * That trade is the way out for a career in debt on a rig with no work.
 */
export function canPayForRig(career: Career, rig: RigId): boolean {
  const cost = rigCost(career, rig);
  return cost <= 0 || career.money >= cost;
}

/** True when a trade down that costs nothing (canPayForRig) is open to this rank. */
export function canTradeDown(career: Career): boolean {
  return rigsFor(rankOf(career)).some((rig) => rig !== career.rig && rigCost(career, rig) <= 0);
}

/**
 * Moves Sundog to another rig: the old one goes as a trade-in with its rig
 * kit; kit that travels comes along. A trade down pays out what the trade-in
 * is worth past the new rig's price.
 */
export function buyRig(career: Career, rig: RigId): Career | ShopRefusal {
  if (rig === career.rig) return 'sameRig';
  if (!rigsFor(rankOf(career)).includes(rig)) return 'rank';
  if (!canPayForRig(career, rig)) return 'money';
  return {
    ...career,
    money: career.money - rigCost(career, rig),
    rig,
    rigSpent: RIGS[rig].price,
    upgrades: kitOnto(career, rig),
    // A new rig: a new number (names and paint stay with the old one).
    rigUid: career.nextRigUid,
    nextRigUid: career.nextRigUid + 1,
  };
}

// ------------------------------------------------------------- dev mode

/**
 * A dev mode boost (Kelbo, 20 Dec 2026, for playtesting): money and
 * reputation added straight to the career, reputation kept to 0-100. Marks
 * the career as touched by dev mode.
 */
export function devBoost(career: Career, boost: { money?: number; reputation?: number }): Career {
  const r = economy.reputation;
  return {
    ...career,
    money: career.money + (boost.money ?? 0),
    reputation: Math.min(r.max, Math.max(r.min, career.reputation + (boost.reputation ?? 0))),
    dev: { unlockAll: career.dev?.unlockAll ?? false },
  };
}

/**
 * Dev mode's Unlock all: while on, every rank's contracts, rigs, crews,
 * fleet, company and legend wells, and every well whatever its reputation
 * line. Nothing real changes (rank and reputation stay as earned), so
 * turning it off brings the real progress back. Marks the career.
 */
export function devUnlockAll(career: Career, on: boolean): Career {
  return { ...career, dev: { unlockAll: on } };
}
