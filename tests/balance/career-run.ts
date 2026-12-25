// The whole-career run (milestone 12, docs/BALANCE-CAREER.md): one careful
// player from a new Sundog through every rank, the rigs, the fleet, spring
// breakup and the six legend wells, played well by well with the balance
// bot's careful driver. It answers the questions a single region's run
// can't: how many wells a career year holds, when each rank and rig comes,
// whether the rigs pay for themselves, and whether a Rig manager can
// actually reach every legend and the finale.
//
// The player it plays is a steady one, not a perfect one:
// - takes the hardest well on the board its own rig can drill (the next
//   region is the goal), on whichever contract pays best at par (the same
//   pick a fleet toolpush makes, fleetContract);
// - buys kit in the careful driver's order and the next rig its rank allows,
//   each only while keeping a reserve;
// - as Rig manager, sends every idle fleet rig a board well, buys the rig the
//   next legend needs into the fleet and sits in it, and takes a legend
//   whenever its own rig can drill one;
// - waits out spring breakup when the board is empty, and leaves call-outs
//   to the crew (the call-out tour is its own test).

import { kickReport } from '../../src/sim/killtour';
import { templateById } from '../../src/sim/templates';
import { forgetSavedWells, RIGS, type RigId } from '../../src/sim/data';
import {
  buyKit,
  buyRig,
  crewStarsFor,
  finishWell,
  jobBoard,
  legendBoard,
  payRent,
  newCareer,
  kitForOffer,
  playerCanDrill,
  rigCost,
  rigsFor,
  takePad,
  waitForIceRoad,
  waitOutBreakup,
  wellForOffer,
  type Career,
  type Offer,
  type UpgradeId,
} from '../../src/game/career';
import { buyFleetRig, fleetContract, fleetSlots, idleRigsFor, leaveCallout, outfitFleetRig, sellFleetRig, sendOffer, sitIn } from '../../src/game/fleet';
import { buildYard, companyPerDay, sponsor, SPONSORS } from '../../src/game/company';
import careerTuning from '../../src/data/tuning/career.json';
import { KIT_DATA } from '../../src/sim/kit';
import { trustWord, workingTraits } from '../../src/game/hands';
import { careerDate } from '../../src/game/calendar';
import { playWell, type WellRun } from './bot';

/** What the careful player buys, in order, one item between wells. */
const SHOPPING: UpgradeId[] = ['pvt', 'gasDetector', 'heatedFloor', 'shakers', 'ironRoughneck', 'autodriller', 'flowSensor', 'extraPump', 'hiTempMwd', 'mpd'];
/** The rig ladder a land career climbs, cheapest first. */
const LAND_LADDER: RigId[] = ['single', 'double', 'triple', 'heavy'];
/** Money kept back after any purchase, dollars: one bad well's worth on the rig the player sits in. */
function reserve(career: Career): number {
  return Math.max(50_000, RIGS[career.rig].dayRate * 10);
}

/** One step of a career: a well, or a wait. */
export interface CareerRunStep {
  n: number;
  /** Career day the step started on, and its calendar year (1 is the first). */
  day: number;
  year: number;
  kind: 'well' | 'legend' | 'breakup' | 'stuck';
  templateId: string;
  contract: string;
  rig: RigId;
  outcome: WellRun['outcome'] | null;
  /** The player's own well's profit (the fleet's comes in `fleetProfit`). */
  profit: number;
  fleetProfit: number;
  money: number;
  reputation: number;
  rank: string;
  /** Purchases and moves made before this step, in words for the report. */
  notes: string[];
  realMinutes: number;
  handsQuit: number;
}

export interface CareerRun {
  seed: string;
  steps: CareerRunStep[];
  /** The career day each legend was handed over, by template id. */
  legends: Record<string, number>;
  finaleDay: number | null;
  /** The last career, for the report's end-of-run lines. */
  end: Career;
  /** Day each named hand first read "Trusts you" (hands.json trusts), by name. */
  trustedDay: Record<string, number>;
  /** Where the late money went, dollars by what it bought (the report's Late money table). */
  spent: Spent;
}

/** Late-career spending, dollars. */
export interface Spent {
  /** Money on hand the day the player made Rig manager (null before). */
  atManager: number | null;
  fleetRigs: number;
  fleetKit: number;
  topKit: number;
  yard: number;
  upkeep: number;
}

/** The legend ids still to do, with the rig each needs (null for Old Nine, which brings its own). */
function legendsLeft(career: Career): { id: string; rig: RigId | null }[] {
  const done = new Set(career.legends.map((l) => l.id));
  return legendBoard(career)
    .filter((s) => !done.has(s.templateId))
    .map((s) => {
      const t = templateById(s.templateId);
      return { id: s.templateId, rig: t?.bare ? null : (t?.rig ?? null) };
    });
}

/** A legend the player's own rig can take now. */
function legendOffer(career: Career): Offer | null {
  // A leased rig only with the reserve still in hand after the rent.
  return legendBoard(career).find((s) => s.offer !== null && !s.done && career.money - (s.offer.rentDollars ?? 0) >= (s.offer.rentDollars ? reserve(career) : -Infinity))?.offer ?? null;
}

/** The board's wells the player's own rig can drill. */
function myOffers(career: Career): Offer[] {
  return jobBoard(career).filter((o) => playerCanDrill(career, o));
}

/** The template's reputation line and depth, to rank offers by how hard they are. */
function hardness(offer: Offer): number {
  const t = templateById(offer.templateId);
  return t ? t.needs.reputation * 100_000 + t.tdFt : 0;
}

/** Between wells: kit, rigs and the fleet. Returns the career and what was done, in words. */
function shop(career: Career, notes: string[], spent: Spent): Career {
  // Kit, one item at a time.
  for (const id of SHOPPING) {
    if (career.upgrades.some((u) => u.id === id)) continue;
    const bought = buyKit(career, id, false);
    // Kit that doesn't fit this rig (MWD on a semi) is skipped, not waited on.
    if (bought === 'rig') continue;
    if (typeof bought !== 'string' && bought.money >= reserve(career)) {
      if (KIT_DATA[id].upkeepPerDay) spent.topKit += career.money - bought.money;
      career = bought;
      notes.push(`bought ${id}`);
    }
    break;
  }
  // The next land rig, while the player isn't on an offshore or Arctic rig.
  const ladderAt = LAND_LADDER.indexOf(career.rig);
  if (ladderAt >= 0 && !career.pad) {
    const next = LAND_LADDER.slice(ladderAt + 1).filter((r) => rigsFor(career.rank).includes(r)).at(0);
    if (next && career.money - rigCost(career, next) >= reserve({ ...career, rig: next })) {
      const bought = buyRig(career, next);
      if (typeof bought !== 'string') {
        notes.push(`bought ${next} rig for $${Math.round(rigCost(career, next) / 1000)}k`);
        career = bought;
      }
    }
  }
  if (career.rank !== 'manager' || career.pad) return career;
  // Rig manager: the rig the next legend needs. Sit in it if the fleet has it,
  // buy it into the fleet if there's a slot and the money, or make room by
  // selling an idle rig no legend left needs.
  const left = legendsLeft(career);
  const slots = legendBoard(career);
  const takeable = slots.some((s) => s.offer !== null);
  const needsRig = slots.some((s) => s.done === null && s.needs !== null && 'rig' in s.needs);
  if (!takeable && needsRig) {
    const wanted = left.map((l) => l.rig).filter((r): r is RigId => r !== null);
    const there = career.fleet.find((r) => r.job === null && wanted.includes(r.rig));
    if (there) {
      const moved = sitIn(career, there.uid);
      if (typeof moved !== 'string') {
        notes.push(`sat in the fleet's ${there.rig}`);
        career = moved;
      }
    } else {
      const need = wanted.sort((a, b) => RIGS[a].price - RIGS[b].price)[0];
      if (need) {
        if (1 + career.fleet.length >= fleetSlots(career)) {
          const spare = career.fleet.find((r) => r.job === null && !wanted.includes(r.rig));
          if (spare && career.money + RIGS[spare.rig].price * 0.5 >= RIGS[need].price + reserve(career)) {
            const sold = sellFleetRig(career, spare.uid);
            if (typeof sold !== 'string') {
              notes.push(`sold the fleet's ${spare.rig}`);
              career = sold;
            }
          }
        }
        if (career.money >= RIGS[need].price + reserve(career)) {
          const bought = buyFleetRig(career, need);
          if (typeof bought !== 'string') {
            spent.fleetRigs += career.money - bought.money;
            notes.push(`bought a ${need} into the fleet`);
            career = bought;
            const uid = career.fleet.at(-1)!.uid;
            const moved = sitIn(career, uid);
            if (typeof moved !== 'string') {
              notes.push(`sat in the ${need}`);
              career = moved;
            }
          }
        }
      }
    }
  }
  // With a slot free and money to spare, a second rig to earn off screen:
  // the player's old land rig type, the cheapest that drills the board.
  if (1 + career.fleet.length < fleetSlots(career) && left.every((l) => l.rig === null || ownedRig(career, l.rig))) {
    const land: RigId = 'heavy';
    if (career.money >= RIGS[land].price + reserve(career) * 3) {
      const bought = buyFleetRig(career, land);
      if (typeof bought !== 'string') {
        spent.fleetRigs += career.money - bought.money;
        notes.push(`bought a ${land} into the fleet`);
        career = bought;
      }
    }
  }
  // Late money only once every legend left has its rig: saving for the next one comes first.
  return left.every((l) => l.rig === null || ownedRig(career, l.rig)) ? spendLateMoney(career, notes, spent) : career;
}

/**
 * Late money (late-career update), with three reserves kept back: one kit
 * item a step for each stacked fleet rig, in the careful order; then the
 * training yard; then a sponsorship a step, while a year of it is on hand.
 */
function spendLateMoney(career: Career, notes: string[], spent: Spent): Career {
  const keep = (c: Career) => reserve(c) * 3;
  for (const uid of career.fleet.filter((r) => r.job === null).map((r) => r.uid)) {
    const rig = career.fleet.find((r) => r.uid === uid)!;
    for (const id of SHOPPING) {
      if (rig.upgrades.some((u) => u.id === id)) continue;
      const out = outfitFleetRig(career, uid, id, false);
      if (out === 'rig') continue;
      if (typeof out !== 'string' && out.money >= keep(career)) {
        spent[KIT_DATA[id].upkeepPerDay ? 'topKit' : 'fleetKit'] += career.money - out.money;
        notes.push(`fitted ${id} to the fleet's ${rig.rig}`);
        career = out;
      }
      break;
    }
  }
  const yardPrice = careerTuning.company.yard.price;
  if (!career.company.yard && career.money - yardPrice >= keep(career)) {
    const built = buildYard(career);
    if (typeof built !== 'string') {
      spent.yard += yardPrice;
      notes.push('built the training yard');
      career = built;
    }
  }
  const next = SPONSORS.find((id) => !career.company.sponsors.includes(id));
  if (next && career.money >= keep(career) + careerTuning.company.sponsors[next].perDay * 365) {
    const signed = sponsor(career, next);
    if (typeof signed !== 'string') {
      notes.push(`sponsored ${next}`);
      career = signed;
    }
  }
  return career;
}

function ownedRig(career: Career, rig: RigId): boolean {
  return career.rig === rig || career.fleet.some((r) => r.rig === rig);
}

/** Sends each idle fleet rig the best-paying board well it can drill. */
function sendFleet(career: Career, board: Offer[], notes: string[]): Career {
  for (const offer of board) {
    const rig = idleRigsFor(career, offer)[0];
    if (!rig) continue;
    const sent = sendOffer(career, offer, rig.uid);
    if (typeof sent !== 'string') {
      notes.push(`sent ${offer.templateId} to the ${rig.rig}`);
      career = sent;
    }
  }
  return career;
}

/**
 * Plays one whole career, up to `maxSteps` steps (wells and waits), or until
 * `afterFinale` wells past the finale.
 */
export function playWholeCareer(seed: string, maxSteps: number, afterFinale = 3): CareerRun {
  let career = newCareer(seed);
  const steps: CareerRunStep[] = [];
  const legends: Record<string, number> = {};
  const trustedDay: Record<string, number> = {};
  let finaleDay: number | null = null;
  let stuckInARow = 0;
  const spent: Spent = { atManager: null, fleetRigs: 0, fleetKit: 0, topKit: 0, yard: 0, upkeep: 0 };
  for (let n = 1; n <= maxSteps; n++) {
    const notes: string[] = [];
    if (spent.atManager === null && career.rank === 'manager') spent.atManager = career.money;
    if (career.callout) {
      const left = leaveCallout(career);
      if (left) {
        career = left.career;
        notes.push('left a call-out to the crew');
      }
    }
    if (!career.pad) career = shop(career, notes, spent);
    // Nothing the player's own rig can drill (an Arctic rig out of season, a
    // land rig in breakup): sit in an idle fleet rig that can drill the board.
    if (!legendOffer(career) && myOffers(career).length === 0 && !career.pad) {
      const idle = career.fleet.find((r) => jobBoard(career).some((o) => idleRigsFor(career, o).some((x) => x.uid === r.uid)));
      const moved = idle ? sitIn(career, idle.uid) : 'none';
      if (typeof moved !== 'string') {
        notes.push(`sat in the fleet's ${idle!.rig} (nothing for the ${career.rig})`);
        career = moved;
      }
    }
    const day = career.day;
    const year = careerDate(day).year;
    // The company's day rate, paid as the well's or the wait's days pass (passDays in career.ts).
    const perDay = companyPerDay(career.company);
    const legend = legendOffer(career);
    const mine = myOffers(career);
    let offer: Offer | null = legend;
    if (!offer && mine.length > 0) offer = [...mine].sort((a, b) => hardness(b) - hardness(a))[0]!;
    // The fleet's idle rigs take what's left on the board.
    career = sendFleet(
      career,
      jobBoard(career).filter((o) => o.wellSeed !== offer?.wellSeed),
      notes,
    );
    if (!offer) {
      const wait = waitOutBreakup(career) ?? waitForIceRoad(career);
      const base = { n, day, year, contract: '', rig: career.rig, outcome: null, profit: 0, realMinutes: 0, handsQuit: 0, notes };
      if (wait) {
        career = wait.career;
        spent.upkeep += perDay * (career.day - day);
        const fleetProfit = wait.fleet.reduce((sum, f) => sum + ((f.well?.profit ?? 0) - f.stackedDollars), 0);
        const what = wait.breakup?.iceRoad ? 'ice road' : 'breakup';
        steps.push({ ...base, kind: 'breakup', templateId: `${what}, ${wait.breakup?.days ?? 0} days`, fleetProfit, money: career.money, reputation: career.reputation, rank: career.rank });
        continue;
      }
      // Truly nothing to do: a week passes (the report counts these; there should be none).
      career = { ...career, day: career.day + 7 };
      notes.push('a week with nothing to drill');
      steps.push({ ...base, kind: 'stuck', templateId: '', fleetProfit: 0, money: career.money, reputation: career.reputation, rank: career.rank });
      if (++stuckInARow > 8) break;
      continue;
    }
    stuckInARow = 0;
    const isLegend = offer === legend;
    career = payRent(takePad(career, offer), offer);
    const well = wellForOffer(career, offer);
    const contract = isLegend ? 'turnkey' : fleetContract(offer, well.rig);
    const kit = kitForOffer(career, offer);
    const run = playWell(well, offer.wellSeed, 'careful', kit, contract, { stars: crewStarsFor(career), traits: workingTraits(career.hands) });
    const incidents = run.tour.crew.incidents;
    const change = finishWell(career, {
      wellId: well.id,
      settlement: run.settlement,
      kicksKilledCleanly: kickReport(run.tour).filter((k) => k.grade === 'good').length,
      nearMisses: run.nearMisses,
      recordables: run.recordables,
      lostTime: run.lostTime,
      assisted: false,
      incidents,
    });
    forgetSavedWells();
    career = change.career;
    spent.upkeep += perDay * (career.day - day);
    if (change.promotedTo) notes.push(`promoted to ${change.promotedTo}`);
    if (change.legend) legends[change.legend] = career.day;
    if (finaleDay === null && Object.keys(legends).length === 6) finaleDay = career.day;
    for (const h of career.hands.crew) if (trustWord(h.trust) === 'trusts' && trustedDay[h.name] === undefined) trustedDay[h.name] = career.day;
    steps.push({
      n,
      day,
      year,
      kind: isLegend ? 'legend' : 'well',
      templateId: offer.templateId,
      contract,
      rig: well.rig,
      outcome: run.outcome,
      profit: run.settlement.profit,
      fleetProfit: change.fleet.reduce((sum, f) => sum + ((f.well?.profit ?? 0) - f.stackedDollars), 0),
      money: career.money,
      reputation: career.reputation,
      rank: career.rank,
      notes,
      realMinutes: run.realMinutes,
      handsQuit: change.quit?.length ?? 0,
    });
    if (finaleDay !== null && steps.filter((s) => s.day >= finaleDay! && s.kind !== 'breakup').length >= afterFinale) break;
  }
  return { seed, steps, legends, finaleDay, end: career, trustedDay, spent };
}
