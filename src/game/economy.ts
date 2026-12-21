// What a well pays (plan v2, "Contracts" and "Money and reputation"): the
// settlement at the end of a well, read by the well report and its share
// card. It works for a well handed over, a well lost, and a well still
// being drilled (what it would pay if it stopped now).
//
// Pure: it reads the tour and the economy sheet (src/data/tuning/economy.json)
// and changes nothing.

import arcticTuning from '../data/tuning/arctic.json';
import economy from '../data/tuning/economy.json';
import legendTuning from '../data/tuning/legends.json';
import { kickGrade } from '../sim/kill';
import { RIGS, type WellSpec } from '../sim/data';
import { markupScale, rigHourDollars, weatherShare, type ContractType, type TourPlan } from '../sim/plan';
import { getWell, inZonePct, rigOf, type TourState } from '../sim/tour';

/** Why reputation moved, for the report to name each line. */
export type ReputationReason =
  | 'cleanWell'
  | 'underPar'
  | 'kickKilledCleanly'
  | 'bigKick'
  | 'kickIgnored'
  | 'blowout'
  | 'recordable'
  | 'lostTime'
  | 'h2sExposure'
  | 'inZone'
  | 'outOfZone'
  | 'riserDamage'
  | 'seasonMissed'
  | 'legend';

export interface Settlement {
  contract: ContractType;
  /**
   * suspended: a Frostbank well the ice road left unfinished (docs/rules/FROSTBANK.md section 3).
   * handedBack: a call-out's kick killed and the well given back to its fleet rig's crew
   * (docs/rules/GREYBANKS.md, section 9): no turnkey price or daywork bonus, which belong to the whole well.
   */
  outcome: 'handedOver' | 'handedBack' | 'lost' | 'suspended' | 'drilling';
  parHours: number;
  hours: number;
  /** What Sundog is paid for the work, dollars. */
  fee: number;
  /** Daywork's safety and quality bonus, dollars (0 on other contracts). */
  bonus: number;
  /** Daywork's rush bonus for every hour under par, dollars (0 on other contracts). */
  rush: number;
  /** Footage and turnkey offshore: the weather standby the operator paid under the weather clause, dollars (weatherStandby). */
  standby: number;
  /** What the well cost, dollars. Rig time is Sundog's own cost of running the rig. */
  /** repairs: a blowout's fire damage to the rig, or a stranded Arctic rig's summer barge, paid by Sundog on any contract. */
  costs: { rig: number; repairs: number; bits: number; mud: number; casing: number; other: number };
  /** Who paid the bits, mud and casing: the operator on daywork, Sundog otherwise. */
  consumablesPaidBy: 'operator' | 'sundog';
  /** Fee and bonus less what Sundog paid, dollars. */
  profit: number;
  reputation: { change: number; reasons: { id: ReputationReason; change: number }[] };
}

/** Sundog's own cost of a daywork rig hour: plan.rate with the (region-scaled) markup taken back off. */
function dayworkCostRate(well: WellSpec, plan: TourPlan): number {
  return plan.rate / (1 + economy.contracts.dayworkMarkup * markupScale(well));
}

/**
 * What daywork pays, for a played well (settle) and an off-screen one
 * (fleet.ts). Every hour worked is paid, even on a lost well: at the rig rate
 * up to par, then at Sundog's own cost, so a slow hour never earns anything.
 * A clean well (at TD inside the operator's budget, no lost-time incident)
 * adds the bonus, and the rush bonus for each hour under par.
 */
export function dayworkPay(
  well: WellSpec,
  plan: TourPlan,
  w: { worked: number; weatherHours: number; clean: boolean },
): { fee: number; bonus: number; rush: number } {
  const c = economy.contracts;
  const m = markupScale(well);
  const costRate = dayworkCostRate(well, plan);
  const workFee = Math.min(w.worked, plan.parHours) * plan.rate + Math.max(0, w.worked - plan.parHours) * costRate;
  return {
    fee: workFee + w.weatherHours * costRate * economy.weather.standbyShare,
    bonus: w.clean ? Math.min(w.worked, plan.parHours) * plan.rate * c.bonusShare * m : 0,
    rush: w.clean ? Math.max(0, plan.parHours - w.worked) * rushRate(well, plan) : 0,
  };
}

/** The rush bonus for an hour under par on daywork, dollars. */
export function rushRate(well: WellSpec, plan: TourPlan): number {
  return plan.rate * economy.contracts.rushShare * markupScale(well);
}

/** The settlement for a tour: final once it's handed over or lost, an estimate while drilling. */
export function settle(tour: TourState): Settlement {
  const well = getWell(tour.wellId);
  const plan = tour.plan;
  const outcome = tour.lost ? 'lost' : tour.arctic?.stranded ? 'suspended' : tour.mode === 'done' ? (tour.chair ? 'handedBack' : 'handedOver') : 'drilling';
  const hours = tour.seconds / 3600;
  const weatherHours = (tour.sea?.waitSeconds ?? 0) / 3600;
  // A blowout's fire damages the rig: Sundog pays the repairs on any contract.
  // A Frostbank rig the ice road stranded comes out by summer barge, on
  // Sundog too (docs/rules/FROSTBANK.md section 3).
  // A helium well's blowout doesn't burn: cleaning up, not rebuilding (ESKER.md, section 8).
  const repairShare = well.helium ? economy.blowout.ventRepairShare : economy.blowout.repairShare;
  const repairs = outcome === 'lost' ? rigOf(tour).price * repairShare : outcome === 'suspended' ? arcticTuning.strandedDollars : 0;
  // Other: fishing tools, string left in the hole and whipstocks after stuck
  // pipe; mud lost off the semi's riser; the Arctic rig's chiller, glycol and
  // a rig stranded by the ice road.
  const costs = { rig: tour.money.rig, repairs, bits: tour.money.bits, mud: tour.money.mud, casing: tour.money.casing, other: tour.stuck.dollars + (tour.riser?.dollars ?? 0) + (tour.arctic?.dollars ?? 0) };
  const consumables = costs.bits + costs.mud + costs.casing + costs.other;
  const wellCost = costs.rig + consumables;

  let fee = 0;
  let bonus = 0;
  let rush = 0;
  switch (plan.contract) {
    case 'daywork':
      // Offshore, hours waiting on weather are paid at the rig's cost with no
      // markup, and don't count against par (docs/rules/GREYBANKS.md, section 4).
      ({ fee, bonus, rush } = dayworkPay(well, plan, {
        worked: hours - weatherHours,
        weatherHours,
        clean: outcome === 'handedOver' && wellCost - weatherHours * dayworkCostRate(well, plan) <= plan.budget && !incidentsOf(tour, 'lostTime'),
      }));
      break;
    case 'footage':
      // Paid by the foot drilled; a lost hole isn't paid for.
      if (outcome !== 'lost') fee = Math.max(0, tour.holeDepthFt - well.startDepthFt) * plan.rate;
      break;
    case 'turnkey':
      // Paid once, for the finished well.
      if (outcome === 'handedOver') fee = plan.rate;
      break;
  }
  const standby = weatherStandby(well, plan, weatherHours);
  const consumablesPaidBy = plan.contract === 'daywork' ? 'operator' : 'sundog';
  const paid = costs.rig + costs.repairs + (consumablesPaidBy === 'sundog' ? consumables : 0);
  return {
    contract: plan.contract,
    outcome,
    parHours: plan.parHours,
    hours,
    fee,
    bonus,
    rush,
    standby,
    costs,
    consumablesPaidBy,
    profit: fee + bonus + rush + standby - paid,
    reputation: reputationFor(tour, outcome),
  };
}

/**
 * The weather clause on footage and turnkey offshore (docs/rules/GREYBANKS.md,
 * section 4): Sundog carries the weather the price allowed for (par hours x
 * the month's expected weather share) and carryHours more; past that,
 * the operator pays the standby at the rig's cost x standbyShare, dollars. 0 on
 * daywork (the operator pays every weather hour there) and on land.
 */
export function weatherStandby(well: WellSpec, plan: TourPlan, weatherHours: number): number {
  if (plan.contract === 'daywork') return 0;
  const w = economy.weather;
  const past = weatherHours - (plan.parHours * weatherShare(well) + w.carryHours);
  return past > 0 ? past * rigHourDollars(RIGS[well.rig]) * w.standbyShare : 0;
}

/** How many incidents of a kind the crew had on this tour. */
function incidentsOf(tour: TourState, kind: 'recordable' | 'lostTime'): number {
  return tour.crew.incidents.filter((i) => i.kind === kind).length;
}

/** Plan v2's reputation table: the well, its kicks and the crew's incidents. */
function reputationFor(tour: TourState, outcome: Settlement['outcome']): Settlement['reputation'] {
  const r = economy.reputation;
  const reasons: { id: ReputationReason; change: number }[] = [];
  const grades = tour.kicks.map((k) => kickGrade(k));
  if (outcome === 'handedOver') {
    if (!grades.includes('writeUp')) reasons.push({ id: 'cleanWell', change: r.cleanWell });
    // On daywork the weather's hours don't count against par (the operator's sea, not the crew's pace).
    const weather = tour.plan.contract === 'daywork' ? (tour.sea?.waitSeconds ?? 0) : 0;
    if ((tour.seconds - weather) / 3600 <= tour.plan.parHours) reasons.push({ id: 'underPar', change: r.underPar });
    // A horizontal well: how much of the lateral stayed in the target zone.
    const zone = inZonePct(tour);
    if (zone !== null && zone >= r.inZoneAtPct) reasons.push({ id: 'inZone', change: r.inZone });
    if (zone !== null && zone < r.outOfZoneUnderPct) reasons.push({ id: 'outOfZone', change: r.outOfZone });
    // A legend well handed over (docs/rules/LEGENDS.md); losing one costs the usual.
    if (getWell(tour.wellId).legend) reasons.push({ id: 'legend', change: legendTuning.handOverReputation });
  }
  // Once a well, however many were killed: causing kicks to kill them doesn't pay (Kelbo, 21 Dec 2026).
  if (grades.includes('good')) reasons.push({ id: 'kickKilledCleanly', change: r.kickKilledCleanly });
  for (const kick of tour.kicks) {
    if (kick.ignored) reasons.push({ id: 'kickIgnored', change: r.kickIgnored });
    if (kick.sizeBbl > r.bigKickBbl) reasons.push({ id: 'bigKick', change: r.bigKick });
  }
  if (outcome === 'lost') reasons.push({ id: 'blowout', change: r.blowout });
  // Each recordable and lost-time incident on the well (plan v2.1).
  // An H2S exposure is a recordable with its own, bigger cost (plan v2: -10).
  for (const i of tour.crew.incidents) {
    if (i.kind === 'recordable') reasons.push(i.what === 'gasExposure' ? { id: 'h2sExposure', change: r.h2sExposure } : { id: 'recordable', change: r.recordable });
  }
  for (let i = 0; i < incidentsOf(tour, 'lostTime'); i++) reasons.push({ id: 'lostTime', change: r.lostTime });
  // The semi stayed latched past the latch limit and bent its riser (Grey Banks).
  if (tour.riser?.bent) reasons.push({ id: 'riserDamage', change: r.riserDamage });
  if (outcome === 'suspended') reasons.push({ id: 'seasonMissed', change: r.seasonMissed });
  return { change: reasons.reduce((sum, x) => sum + x.change, 0), reasons };
}
