// The Rig manager's fleet (docs/rules/GREYBANKS.md, section 9): Sundog owns
// up to three rigs. The player sits in one and drills its wells; each of
// the others can be sent a well off the job board, which its toolpush
// drills off screen. Those results come in when the player's well ends, one
// off-screen well per played well, and an idle rig costs a share of its day
// rate while it waits.
//
// Pure: it reads the tuning files (src/data/tuning/fleet.json) and returns
// new values. career.ts calls resolveFleet from finishWell; the screens call
// the rest through src/game/session.ts.

import careerTuning from '../data/tuning/career.json';
import economy from '../data/tuning/economy.json';
import fleetTuning from '../data/tuning/fleet.json';
import safetyTuning from '../data/tuning/safety.json';
import { incidentFactor, wageDollarsPerDay } from '../sim/crewskill';
import { isArctic, isOffshore, RIGS, type RigId, type WellSpec } from '../sim/data';
import { KIT_DATA, kitUpkeepPerDay, type KitId, type KitItem } from '../sim/kit';
import { dayworkPay, defaultChoices, makePlan, parProfit, rigHourDollars, weatherShare, type ContractType, type TourPlan } from '../sim/plan';
import { Rng } from '../sim/rng';
import { generateWell, templateById, type WellTemplate } from '../sim/templates';
import { afterMoveDay, crewAfterWell, crewVoiceSet, fitKit, fleetVoiceSet, hiredVoiceSet, openTemplates, rankOf, reputationOf, taperedGain, workable, type Career, type CareerWell, type CrewSkill, type Hire, type Offer, type ShopRefusal, type UpgradeId } from './career';
import { weatherStandby } from './economy';
import { cushioned, yardStars, type Company } from './company';
import { cleanedUp, wornAfterWell } from './rigLook';

/** A well sent to a fleet rig: what its toolpush is drilling, and on which contract. */
export interface FleetJob {
  templateId: string;
  wellSeed: string;
  contract: ContractType;
}

/** One of Sundog's rigs the player isn't sitting in (save version 19). */
export interface FleetRig {
  /** The rig's own number: never changes, never reused (rig names and paint key on it). */
  uid: number;
  rig: RigId;
  /** What was spent on it (the trade-in counts from this). */
  rigSpent: number;
  /** Its rig kit (kit that travels goes with the player). */
  upgrades: KitItem[];
  crew: CrewSkill;
  /** The well it is drilling off screen, or null while it is stacked (idle). */
  job: FleetJob | null;
}

/**
 * A call-out waiting between wells: an off-screen well rolled a kick, and
 * its toolpush asks the player to take the chair for the kill (rules page,
 * section 9). The rig keeps its job until the player plays the kill or
 * leaves it to the crew.
 */
export interface Callout {
  /** The fleet rig's uid. */
  uid: number;
  job: FleetJob;
  /** Where the kick came in, ft, and the seed for its tour. */
  depthFt: number;
  seed: string;
}

/** What one fleet rig did while the player drilled their well, for the fleet report. */
export interface FleetResult {
  uid: number;
  rig: RigId;
  /** The off-screen well, or null for a rig that sat stacked. */
  well: CareerWell | null;
  /** Stacked: what the idle rig cost, dollars (0 for a working rig). */
  stackedDollars: number;
  hours: number;
  kicks: number;
  writeUps: number;
  /** The well rolled a kick and its toolpush is calling the player out (no result yet). */
  callout: boolean;
  /** The rig's crew after its well: +1 a star earned, -1 a star lost (career.ts crewAfterWell); 0 or absent otherwise. */
  crewStar?: number;
}

// ------------------------------------------------------------------ rigs

/**
 * True when a rig can drill a template's well: at least as big as the
 * template's (a double can drill a single's well) and reaching its deepest
 * TD. An offshore rig drills only its own kind of offshore well, and the
 * Arctic rig only Frostbank's.
 */
export function rigCanDrill(rig: RigId, t: WellTemplate): boolean {
  const reaches = t.tdFt * (1 + t.vary.depthPct) <= RIGS[rig].maxDepthFt;
  if (isOffshore(rig) || isOffshore(t.rig) || isArctic(rig) || isArctic(t.rig)) return rig === t.rig && reaches;
  return rigRank(rig) >= rigRank(t.rig) && reaches;
}

/** A land rig's size: its place in rigs.json, smallest first. */
export function rigRank(rig: RigId): number {
  return Object.keys(RIGS).indexOf(rig);
}

/** Every rig Sundog owns: the one the player sits in, then the fleet. */
export function ownedRigs(career: Career): RigId[] {
  return [career.rig, ...career.fleet.map((r) => r.rig)];
}

/** How many rigs Sundog may own: one until Rig manager, then two, then three (fleet.json). */
export function fleetSlots(career: Career): number {
  if (rankOf(career) !== 'manager') return 1;
  const f = fleetTuning;
  const handedOver = career.log.filter((w) => w.outcome === 'handedOver').length;
  return handedOver >= f.moreAtWells && reputationOf(career) >= f.moreAtReputation ? f.moreSlots : f.slots;
}

/** Why a fleet move can't go ahead. */
export type FleetRefusal = 'rank' | 'money' | 'slots' | 'busy' | 'pad' | 'rig' | 'none';

/** A new rig into the fleet, bought outright (no trade-in): its built-in kit and a new crew. */
export function buyFleetRig(career: Career, rig: RigId): Career | FleetRefusal {
  if (!careerTuning.rigs.manager.includes(rig) || rankOf(career) !== 'manager') return 'rank';
  if (1 + career.fleet.length >= fleetSlots(career)) return 'slots';
  const price = RIGS[rig].price;
  if (career.money < price) return 'money';
  const built = (RIGS[rig].comesWith ?? []) as KitId[];
  const added: FleetRig = {
    uid: career.nextRigUid,
    rig,
    rigSpent: price,
    upgrades: built.map((id) => ({ id, secondHand: false })),
    crew: { stars: yardStars(career.company, fleetTuning.newCrewStars), cleanWells: 0, voices: fleetVoiceSet(career.nextRigUid) },
    job: null,
  };
  return { ...career, money: career.money - price, nextRigUid: career.nextRigUid + 1, fleet: [...career.fleet, added] };
}

/** Fleet rig `uid` if it is stacked (idle): 'none' if Sundog has no such rig, 'busy' while it drills. */
function stackedRig(career: Career, uid: number): FleetRig | 'none' | 'busy' {
  const rig = career.fleet.find((r) => r.uid === uid);
  if (!rig) return 'none';
  return rig.job ? 'busy' : rig;
}

/** The career with fleet rig `uid` changed. */
function withFleetRig(career: Career, uid: number, change: (rig: FleetRig) => FleetRig): FleetRig[] {
  return career.fleet.map((r) => (r.uid === uid ? change(r) : r));
}

/** Sells a stacked fleet rig for its trade-in. */
export function sellFleetRig(career: Career, uid: number): Career | FleetRefusal {
  const rig = stackedRig(career, uid);
  if (typeof rig === 'string') return rig;
  return {
    ...career,
    money: career.money + Math.round(rig.rigSpent * careerTuning.tradeInShare),
    fleet: career.fleet.filter((r) => r.uid !== uid),
  };
}

/**
 * The player moves to a stacked fleet rig between wells: the rigs swap
 * places, each keeping its rig kit and crew; kit that travels goes with the
 * player. Takes the rig move day, billed like any other (afterMoveDay).
 */
export function sitIn(career: Career, uid: number): Career | FleetRefusal {
  const there = stackedRig(career, uid);
  if (typeof there === 'string') return there;
  if (career.pad) return 'pad';
  const travels = career.upgrades.filter((u) => KIT_DATA[u.id].kind === 'travels');
  // Kit that travels goes with the player, unless the rig they move to has its
  // own (bought for it in the fleet): then the player's copy stays behind on
  // the rig they leave, so no kit is lost in the swap.
  const kept = travels.filter((u) => !there.upgrades.some((k) => k.id === u.id));
  const rigKit = career.upgrades.filter((u) => !kept.includes(u));
  // Each crew keeps its voices through the swap (crewVoiceSet fills them in for an older save's crews).
  const left: FleetRig = { uid: career.rigUid, rig: career.rig, rigSpent: career.rigSpent, upgrades: rigKit, crew: { ...career.crew, voices: crewVoiceSet(career.crew) }, job: null };
  return afterMoveDay({
    ...career,
    rig: there.rig,
    rigUid: there.uid,
    rigSpent: there.rigSpent,
    upgrades: [...kept, ...there.upgrades],
    crew: { ...there.crew, voices: crewVoiceSet(there.crew, there.uid) },
    fleet: career.fleet.map((r) => (r.uid === uid ? left : r)),
  });
}

// ------------------------------------------------------------- sending

/** The stacked fleet rigs that could drill an offer, by uid. Never a pad (pads are the player's). */
export function idleRigsFor(career: Career, offer: Offer): FleetRig[] {
  const t = templateById(offer.templateId);
  if (!t || offer.pad) return [];
  return career.fleet.filter((r) => r.job === null && rigCanDrill(r.rig, t));
}

/** True when an offer has already gone to a fleet rig. */
export function offerSent(career: Career, offer: Offer): boolean {
  return career.fleet.some((r) => r.job?.wellSeed === offer.wellSeed);
}

/** The offer's well on a fleet rig. */
function fleetWell(job: FleetJob, rig: RigId): WellSpec {
  const t = templateById(job.templateId);
  if (!t) throw new Error(`No well template ${job.templateId}`);
  return { ...generateWell(t, job.wellSeed), rig };
}

/** The contract a fleet rig's toolpush takes an offer on: whichever pays best at par. */
export function fleetContract(offer: Offer, rig: RigId): ContractType {
  const t = templateById(offer.templateId);
  if (!t) return offer.contracts[0] ?? 'daywork';
  const well = { ...generateWell(t, offer.wellSeed), rig };
  let best: ContractType = offer.contracts[0] ?? 'daywork';
  let most = -Infinity;
  for (const contract of offer.contracts) {
    const profit = parProfit(well, makePlan(well, { ...defaultChoices(well), contract }));
    if (profit > most) {
      most = profit;
      best = contract;
    }
  }
  return best;
}

/**
 * The share of its day rate a stacked rig costs: stackedShare while there is
 * work open it could drill (its crew kept on, ready to go), coldStackedShare
 * while there is none (an Arctic rig out of the ice-road season, a land rig
 * in breakup, a semi below the reputation for any Grey Banks well): the crew
 * goes home and the rig is laid up (late-career update).
 */
export function stackedShare(career: Career, rig: RigId): number {
  const work = openTemplates(career).some((t) => workable(career, t) && rigCanDrill(rig, t));
  return work ? fleetTuning.stackedShare : fleetTuning.coldStackedShare;
}

/** Sends an offer to a stacked fleet rig: its toolpush drills it off screen while the player drills theirs. */
export function sendOffer(career: Career, offer: Offer, uid: number): Career | FleetRefusal {
  const rig = idleRigsFor(career, offer).find((r) => r.uid === uid);
  if (!rig) return career.fleet.some((r) => r.uid === uid) ? 'rig' : 'none';
  if (offerSent(career, offer)) return 'busy';
  const job: FleetJob = { templateId: offer.templateId, wellSeed: offer.wellSeed, contract: fleetContract(offer, rig.rig) };
  return { ...career, fleet: career.fleet.map((r) => (r.uid === uid ? { ...r, job } : r)) };
}

// ------------------------------------------------------- kit and crews

/**
 * Buys kit for a stacked fleet rig, new or second-hand, with money on hand:
 * the same shop rules as the player's own rig (career.ts buyKit), on that
 * rig's kit. It stays on that rig and works on its off-screen wells
 * (fleet.json kitHours, kitIncidents, kitWriteUps). Never while it drills.
 */
export function outfitFleetRig(career: Career, uid: number, id: UpgradeId, secondHand: boolean): Career | ShopRefusal | 'none' | 'busy' {
  const rig = stackedRig(career, uid);
  if (typeof rig === 'string') return rig;
  const out = fitKit(rig, career.money, id, secondHand);
  if (typeof out === 'string') return out;
  return {
    ...career,
    money: out.money,
    fleet: withFleetRig(career, uid, (r) => ({ ...r, upgrades: out.upgrades, rigSpent: out.rigSpent })),
    looks: cleanedUp(career.looks, uid), // new kit goes in with the rig cleaned up
  };
}

/**
 * Hires a new crew for a stacked fleet rig, off its own draw (career.ts
 * crewHires with the rig's uid): it starts with no clean wells together.
 * The player stays where they are, so no day passes.
 */
export function hireFleetCrew(career: Career, uid: number, hire: Hire): Career | FleetRefusal {
  const rig = stackedRig(career, uid);
  if (typeof rig === 'string') return rig;
  return { ...career, fleet: withFleetRig(career, uid, (r) => ({ ...r, crew: { stars: hire.stars, cleanWells: 0, voices: hiredVoiceSet(crewVoiceSet(r.crew, r.uid)) } })) };
}

/**
 * What a fleet rig's kit does to an off-screen well: the hours, incident and
 * kick write-up factors from fleet.json. Second-hand kit's incident factor
 * is cancelled out by safety.json's second-hand multiplier.
 */
export function offScreenKit(kit: readonly KitItem[]): { hours: number; incidents: number; writeUps: number; blowouts: number } {
  const kitHours: Partial<Record<KitId, number>> = fleetTuning.kitHours;
  const kitIncidents: Partial<Record<KitId, number>> = fleetTuning.kitIncidents;
  const kitWriteUps: Partial<Record<KitId, number>> = fleetTuning.kitWriteUps;
  const kitBlowouts: Partial<Record<KitId, number>> = fleetTuning.kitBlowouts;
  let hours = 1;
  let blowouts = 1;
  let incidents = 1;
  let writeUps = 1;
  for (const k of kit) {
    hours *= kitHours[k.id] ?? 1;
    const safer = kitIncidents[k.id];
    if (safer !== undefined) incidents *= safer * (k.secondHand ? safetyTuning.multipliers.secondHand : 1);
    writeUps *= kitWriteUps[k.id] ?? 1;
    blowouts *= kitBlowouts[k.id] ?? 1;
  }
  return { hours, incidents, writeUps, blowouts };
}

// --------------------------------------------------------- off screen

/**
 * Every fleet rig's part while the player drilled a well of `days` days:
 * each working rig's off-screen well (rolled on the career's fleet stream,
 * so a reload gives the same results) and each stacked rig's cost. Returns
 * the money, reputation and safety to add, the wells for the log, and the
 * fleet with its jobs done.
 */
export function resolveFleet(
  career: Career,
  days: number,
  day: number,
): {
  fleet: FleetRig[];
  results: FleetResult[];
  money: number;
  reputation: number;
  recordables: number;
  lostTime: number;
  callout: Callout | null;
} {
  const results: FleetResult[] = [];
  let money = 0;
  let reputation = 0;
  let recordables = 0;
  let lostTime = 0;
  // One call-out at a time: a kick on a second rig is left to its crew.
  let callout: Callout | null = career.callout;
  const fleet = career.fleet.map((rig) => {
    if (!rig.job) {
      const stacked = Math.round(stackedShare(career, rig.rig) * RIGS[rig.rig].dayRate * days);
      money -= stacked;
      results.push({ uid: rig.uid, rig: rig.rig, well: null, stackedDollars: stacked, hours: 0, kicks: 0, writeUps: 0, callout: false });
      return rig;
    }
    // A rig whose call-out is still waiting keeps its well until the player decides.
    if (career.callout?.uid === rig.uid) return rig;
    const stream = `${career.seed}:${career.log.length}:fleet:${rig.uid}`;
    const r = offScreenWell(rig, rig.job, Rng.fromSeed(stream), day);
    // A kick on the way: the toolpush calls the player out to take the chair.
    if (r.kicks > 0 && r.well.outcome !== 'lost' && callout === null) {
      const kickRng = Rng.fromSeed(`${stream}:kick`);
      const depthFt = kickRng.chance(fleetTuning.calloutShare) ? kickDepthFt(rig.job, rig.rig, kickRng) : null;
      if (depthFt !== null) {
        callout = { uid: rig.uid, job: rig.job, depthFt, seed: `${stream}:chair` };
        results.push({ uid: rig.uid, rig: rig.rig, well: null, stackedDollars: 0, hours: 0, kicks: 1, writeUps: 0, callout: true });
        return rig;
      }
    }
    money += r.well.profit;
    reputation += r.well.reputationChange;
    recordables += r.well.recordables;
    lostTime += r.well.lostTime;
    const learnt = learn(rig.crew, r.well, career.company);
    results.push({ uid: rig.uid, rig: rig.rig, well: r.well, stackedDollars: 0, hours: r.hours, kicks: r.kicks, writeUps: r.writeUps, callout: false, crewStar: learnt.star });
    return { ...rig, job: null, crew: learnt.crew };
  });
  return { fleet, results, money: Math.round(money), reputation, recordables, lostTime, callout };
}

/**
 * Where a fleet well's kick comes in, ft: the top of one of its fluid-bearing
 * sands (drawn), past the first 500 ft drilled. Null if it has none (then
 * there's nothing to call the player out to).
 */
export function kickDepthFt(job: FleetJob, rig: RigId, rng: Rng): number | null {
  const well = fleetWell(job, rig);
  const sands = well.layers.filter((l) => l.fluid && l.cPerm > 0 && l.topFt > well.startDepthFt + 500 && l.topFt < well.tdFt);
  if (sands.length === 0) return null;
  return (sands[rng.int(0, sands.length - 1)] as (typeof sands)[number]).topFt;
}

/**
 * The call-out's well, cut down to the kill: the fleet rig's well starting
 * chairAboveFt over the sand with mud chairMudUnderPpg under its pore
 * pressure, the casing above already set, TD chairPastFt past the sand's
 * top. The rock is as forecast, so the sand is where the toolpush says.
 * Null if the career has no call-out.
 */
export function chairWell(career: Career): WellSpec | null {
  const c = career.callout;
  const rig = c ? career.fleet.find((r) => r.uid === c.uid) : undefined;
  if (!c || !rig) return null;
  const f = fleetTuning;
  const well = fleetWell(c.job, rig.rig);
  const sand = well.layers.find((l) => l.topFt === c.depthFt);
  const startDepthFt = Math.max(well.shoeFt + 100, c.depthFt - f.chairAboveFt);
  // The deepest planned casing at least 100 ft above the start is set: the open hole is short.
  const shoeFt = Math.max(well.shoeFt, ...well.casingPoints.filter((ft) => ft <= startDepthFt - 100));
  return {
    ...well,
    id: `${well.id}~chair`,
    shoeFt,
    casingPoints: [],
    startDepthFt,
    tdFt: Math.min(well.tdFt, c.depthFt + f.chairPastFt),
    startMudPpg: Math.round(((sand?.porePpg ?? well.startMudPpg) - f.chairMudUnderPpg) * 10) / 10,
    contracts: [c.job.contract],
    truthIsForecast: true,
  };
}

/**
 * Leaves the call-out to the rig's crew: the well is rolled as any
 * off-screen well, with the kick it took (written up as often as a crew of
 * its stars would be). Returns the career and the report line's result.
 */
export function leaveCallout(career: Career): { career: Career; result: FleetResult } | null {
  const c = career.callout;
  const rig = c ? career.fleet.find((r) => r.uid === c.uid) : undefined;
  if (!c || !rig) return null;
  const r = offScreenWell(rig, c.job, Rng.fromSeed(`${c.seed}:left`), career.day, { kick: 'rolled' });
  const paid = payFleetWell({ ...career, callout: null }, rig, r.well);
  return {
    career: paid.career,
    result: { uid: rig.uid, rig: rig.rig, well: paid.well, stackedDollars: 0, hours: r.hours, kicks: r.kicks, writeUps: r.writeUps, callout: false, crewStar: paid.crewStar },
  };
}

/** What the player's kill on a call-out did: the tour's own settlement, its kick and what happened to the crew. */
export interface ChairResult {
  wellId: string;
  /** The kill as played, settled (outcome handedBack, or lost to a blowout). */
  profit: number;
  reputationChange: number;
  lost: boolean;
  /** The kick was written up. */
  writeUp: boolean;
  recordables: number;
  lostTime: number;
  hours: number;
}

/**
 * The player handed the call-out's well back after the kill (or lost it):
 * the kill pays as played, the rest of the well is rolled with the crew's
 * stars and no second kick, and both go in the log as one off-screen well.
 */
export function finishCallout(career: Career, chair: ChairResult): { career: Career; result: FleetResult } | null {
  const c = career.callout;
  const rig = c ? career.fleet.find((r) => r.uid === c.uid) : undefined;
  if (!c || !rig) return null;
  const rest = chair.lost ? null : offScreenWell(rig, c.job, Rng.fromSeed(`${c.seed}:rest`), career.day, { kick: 'played' });
  const well: CareerWell = {
    wellId: chair.wellId,
    contract: c.job.contract,
    outcome: chair.lost ? 'lost' : 'handedOver',
    profit: Math.round(chair.profit + (rest?.well.profit ?? 0)),
    reputationChange: chair.reputationChange + (rest?.well.reputationChange ?? 0),
    recordables: chair.recordables + (rest?.well.recordables ?? 0),
    lostTime: chair.lostTime + (rest?.well.lostTime ?? 0),
    assisted: false,
    day: career.day,
    offScreen: { uid: rig.uid, rig: rig.rig },
    chair: true,
  };
  const paid = payFleetWell({ ...career, callout: null }, rig, well);
  return {
    career: paid.career,
    result: { uid: rig.uid, rig: rig.rig, well: paid.well, stackedDollars: 0, hours: chair.hours + (rest?.hours ?? 0), kicks: 1, writeUps: chair.writeUp ? 1 : 0, callout: false, crewStar: paid.crewStar },
  };
}

/** Pays an off-screen well into the career and frees its rig; its crew learns from it. */
function payFleetWell(career: Career, rig: FleetRig, played: CareerWell): { career: Career; well: CareerWell; crewStar: number } {
  const r = economy.reputation;
  // As passDays: a gain comes harder near the top, and the sponsorships soften a loss.
  const well: CareerWell = { ...played, reputationChange: cushioned(career.company, taperedGain(career.reputation, played.reputationChange)) };
  const learnt = learn(rig.crew, well, career.company);
  const paid: Career = {
    ...career,
    money: Math.round(career.money + well.profit),
    reputation: Math.min(r.max, Math.max(r.min, career.reputation + well.reputationChange)),
    safety: {
      ...career.safety,
      recordables: career.safety.recordables + well.recordables,
      lostTime: career.safety.lostTime + well.lostTime,
      lastLostTimeDay: well.lostTime > 0 ? career.day : career.safety.lastLostTimeDay,
    },
    log: [...career.log, well],
    fleet: withFleetRig(career, rig.uid, (x) => ({ ...x, job: null, crew: learnt.crew })),
    looks: wornAfterWell(career.looks, rig.uid), // a little dirtier (looks only)
  };
  return { career: paid, well, crewStar: learnt.star };
}

/** A fleet rig's crew after its off-screen well: it learns as the player's crew does. */
function learn(crew: CrewSkill, well: CareerWell, company: Company): { crew: CrewSkill; star: number } {
  return crewAfterWell(crew, { handedOver: well.outcome === 'handedOver', recordables: well.recordables, lostTime: well.lostTime }, company);
}

/**
 * One off-screen well, rolled: its hours, trouble, incidents, money and
 * reputation (rules page, section 9). `kick`: 'rolled' when a kick is known
 * to have come (a call-out left to the crew), 'played' when the player
 * killed it in the chair (counted there, so none here).
 */
export function offScreenWell(
  rig: FleetRig,
  job: FleetJob,
  rng: Rng,
  day: number,
  known: { kick?: 'rolled' | 'played' } = {},
): { well: CareerWell; hours: number; kicks: number; writeUps: number } {
  const f = fleetTuning;
  const r = economy.reputation;
  const well = fleetWell(job, rig.rig);
  const plan = makePlan(well, { ...defaultChoices(well), contract: job.contract });
  const short = 3 - rig.crew.stars;
  const kit = offScreenKit(rig.upgrades);
  let hours = plan.parHours * kit.hours * Math.exp(f.timeMu + f.timeMuPerStar * short + f.timeSigma * rng.normal());
  const rolled = rng.chance(f.kickChance * (1 + f.kickPerStar * short)) ? 1 : 0;
  const kicks = known.kick === 'rolled' ? 1 : known.kick === 'played' ? 0 : rolled;
  const writeUps = kicks > 0 && rng.chance(f.kickWriteUp * kit.writeUps) ? 1 : 0;
  hours += kicks * f.kickHours;
  // The rest of a well handed back from the chair doesn't blow out on the kick already killed.
  const lost = rng.chance(f.blowoutChance * (1 + f.blowoutPerStar * short) * kit.blowouts) && known.kick !== 'played';
  if (lost) hours *= f.lostShare;
  // Offshore the sea takes its share too (paid as the played well's weather is).
  const weatherHours = hours * weatherShare(well);
  hours += weatherHours;
  const incidents = incidentFactor(rig.crew.stars) * kit.incidents;
  const recordables = rng.chance(f.recordableChance * incidents) ? 1 : 0;
  const lostTime = rng.chance(f.lostTimeChance * incidents) ? 1 : 0;
  const profit = offScreenProfit(well, plan, rig, { hours, weatherHours, lost, lostTime: lostTime > 0 });
  // Reputation: as plan v2's table for a played well, at reputationShare.
  let rep = 0;
  if (!lost) {
    if (writeUps === 0) rep += r.cleanWell;
    if (hours - (job.contract === 'daywork' ? weatherHours : 0) <= plan.parHours) rep += r.underPar;
  }
  if (kicks > 0 && writeUps === 0) rep += r.kickKilledCleanly;
  if (lost) rep += r.blowout;
  rep += recordables * r.recordable + lostTime * r.lostTime;
  const reputationChange = Math.round(rep * f.reputationShare);
  return {
    hours,
    kicks,
    writeUps,
    well: {
      wellId: well.id,
      contract: job.contract,
      outcome: lost ? 'lost' : 'handedOver',
      profit: Math.round(profit),
      reputationChange,
      recordables,
      lostTime,
      assisted: false,
      day,
      offScreen: { uid: rig.uid, rig: rig.rig },
    },
  };
}

/**
 * What an off-screen well pays Sundog, dollars: the fee for its contract at
 * those hours (as settle() works it for a played well) less the rig's time
 * at Sundog's cost, par's bits, mud and casing where Sundog pays them, and
 * a blowout's repairs.
 */
function offScreenProfit(
  well: WellSpec,
  plan: TourPlan,
  rig: FleetRig,
  p: { hours: number; weatherHours: number; lost: boolean; lostTime: boolean },
): number {
  const spec = { ...RIGS[rig.rig], dayRate: RIGS[rig.rig].dayRate + wageDollarsPerDay(rig.crew.stars) };
  // Top-tier kit's upkeep runs with the rig's time (upgrades.json upkeepPerDay).
  const rigCost = p.hours * (rigHourDollars(spec) + kitUpkeepPerDay(rig.upgrades) / 24);
  const parRig = plan.parHours * rigHourDollars(RIGS[well.rig]);
  const consumables = Math.max(0, plan.parCost - parRig);
  const repairs = p.lost ? RIGS[rig.rig].price * economy.blowout.repairShare : 0;
  let fee = 0;
  let bonus = 0;
  switch (plan.contract) {
    case 'daywork': {
      const worked = p.hours - p.weatherHours;
      const clean = !p.lost && !p.lostTime && worked <= plan.parHours * (1 + economy.contracts.dayworkBudgetSlack);
      const pay = dayworkPay(well, plan, { worked, weatherHours: p.weatherHours, clean });
      fee = pay.fee;
      bonus = pay.bonus + pay.early;
      break;
    }
    case 'footage':
      if (!p.lost) fee = Math.max(0, well.tdFt - well.startDepthFt) * plan.rate;
      break;
    case 'turnkey':
      if (!p.lost) fee = plan.rate;
      break;
  }
  const paid = rigCost + repairs + (plan.contract === 'daywork' ? 0 : consumables);
  return fee + bonus + weatherStandby(well, plan, p.weatherHours) - paid;
}
