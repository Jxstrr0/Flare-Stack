// The plan screen's words and numbers (plan v2, Plan screen), worked out
// from the well file and the player's choices. No page here: src/ui/plan.ts
// draws it. Everything is in the player's units.
//
// Par, prices and kick tolerance all come from src/sim/plan.ts, so the plan
// screen and the tour agree to the dollar.

import { t, tDynamic } from '../data/strings';
import economy from '../data/tuning/economy.json';
import drilling from '../data/tuning/drilling.json';
import { BIT_TYPES, REGIONS, RIGS, deepestTvd, isSuperDeep, wellKind, type BitType, type RegionSpec, type WellSpec } from '../sim/data';
import careerTuning from '../data/tuning/career.json';
import { daysSinceLostTime, healBack, type Career } from '../game/career';
import { lineFor } from '../game/hands';
import seaTuning from '../data/tuning/sea.json';
import { casingLimitFt, expectedJackHours, limitFt } from '../sim/sea';
import { hasRiserMargin, mudlineFt } from '../sim/offshore';
import { seaNowFt, seaOutlook, wellTempF } from '../sim/seatour';
import { watchCircle } from '../sim/station';
import arcticTuning from '../data/tuning/arctic.json';
import { deadlineDay, forecastSeason, monthDay } from '../sim/arctic';
import { forecastDaysLeft } from '../sim/arctictour';
import type { TourState } from '../sim/tour';
import {
  bitFor,
  casingRange,
  defaultChoices,
  makePlan,
  mudChoices,
  offeredContracts,
  parFor,
  steeringChoices,
  steeringDollars,
  parProfit,
  earlyRate,
  mudRange,
  sectionsOf,
  startMudOf,
  tidyCasingPoints,
  kickHelp,
  type PlanChoices,
  type Section,
} from '../sim/plan';
import { pathTuning } from '../sim/path';
import { swabPpg } from '../sim/trip';
import { formatter, num, type Formatter, type Units } from './format';
import { paceFactors, type Pace } from '../sim/crew';
import { wellName } from '../game/wellname';

/** A bit or contract card: a name, a one-line trade-off and a number to compare. */
export interface PlanCard {
  id: string;
  title: string;
  note: string;
  figure: string;
  picked: boolean;
}

export interface PlanSectionView {
  text: string;
  level: 'ok' | 'warn' | 'danger';
  /** A warning under the line, if the planned mud breaks the rock. */
  note: string | null;
  /** The bit this section is drilled with (the casing job before it runs in a new one). */
  bit: BitType;
  /** What to do about a low kick tolerance, or null when it's fine. */
  advice: string | null;
  /** The section's mud stepper: the weight now, and whether it can go a step lighter or heavier. */
  mud: {
    ppg: number;
    /** The weight, in the player's units. */
    text: string;
    /** Said by a screen reader: which section, and the weight. */
    label: string;
    /** True when the player set it; false while it's the plan's own pick. */
    set: boolean;
    /** What the plan's own pick is, for the Auto button. */
    autoText: string;
    lighter: boolean;
    heavier: boolean;
  };
}

export interface PlanView {
  well: string;
  facts: string;
  /** The job's special term, if it has one. */
  twist: string | null;
  /** The surface shoe's label on the chart. */
  shoe: string;
  /** Which preset the plan is on. noCasing is null when the default plan has no casing already: the button would do nothing new. */
  presets: { default: boolean; noCasing: boolean | null };
  /** The casing marker: where it is (null with no casing), and how far it may go. */
  marker: {
    ft: number | null;
    restFt: number;
    minFt: number;
    maxFt: number;
    stepFt: number;
    /** Said by a screen reader. */
    text: string;
    /** On the handle itself: the depth, or Add casing. */
    short: string;
  };
  casingLine: string;
  sections: PlanSectionView[];
  bits: PlanCard[];
  /** Water-based or oil-based mud: empty where the region offers only water-based. */
  /** The steering tools: only a horizontal well has a choice. */
  steerings: PlanCard[];
  muds: PlanCard[];
  contracts: PlanCard[];
  rows: [string, string][];
  /** True when the plan loses money even at par. */
  profitLow: boolean;
  budgetNote: string;
}

function hours(h: number): string {
  return t('plan.hours', { hours: num(h, 1) });
}

function same(a: readonly number[], b: readonly number[]): boolean {
  return a.length === b.length && a.every((x, i) => x === b[i]);
}

/** Where the marker sits when there is no casing: the well's own point, or halfway down. */
function restingFt(well: WellSpec): number {
  const own = tidyCasingPoints(well, well.casingPoints)[0];
  if (own !== undefined) return own;
  const { minFt, maxFt, stepFt } = casingRange(well);
  return Math.round((minFt + maxFt) / 2 / stepFt) * stepFt;
}

/**
 * True on the semi when a section's planned mud wouldn't hold its rock with
 * the riser off (docs/rules/GREYBANKS.md, section 6): normal offshore for
 * deep sections, and only matters in a disconnect.
 */
function noRiserMargin(well: WellSpec, shoeFt: number, baseFt: number, mudPpg: number): boolean {
  const off = RIGS[well.rig]?.offshore;
  if (!off || off.bop !== 'subsea' || well.waterDepthFt === undefined) return false;
  const mudline = mudlineFt(off.airGapFt, well.waterDepthFt);
  return well.layers.some(
    (l) => l.baseFt > shoeFt && l.topFt < baseFt && !hasRiserMargin(mudPpg, l.porePpg, Math.min(l.baseFt, baseFt), well.waterDepthFt!, mudline),
  );
}

/** True when pulling pipe at the crew's pace takes more off the mud than it has to spare here (trip.ts). */
function thinForTrips(well: WellSpec, s: Section, pace: Pace): boolean {
  const pull = { mudPpg: s.mudPpg, holeIn: s.holeIn, pipeOdIn: RIGS[well.rig].pipeOdIn, pace, holePct: 100, kit: [] };
  const swab = swabPpg(pull);
  return !s.underPore && swab > s.overPorePpg;
}

/** One line on what to change when a kick would be hard to handle here. */
function kickAdvice(f: Formatter, well: WellSpec, choices: PlanChoices, index: number): string {
  const help = kickHelp(well, choices, index);
  if (!help) return t('plan.advice.none');
  const kick = f.full(f.volume, help.kickBbl);
  if (help.kind === 'mud') return t('plan.advice.mud', { mud: f.full(f.density, help.ppg), kick });
  return t(help.kind === 'addCasing' ? 'plan.advice.addCasing' : 'plan.advice.moveCasing', { depth: f.full(f.depth, help.ft), kick });
}

function sectionText(f: Formatter, well: WellSpec, choices: PlanChoices, pace: Pace): PlanSectionView[] {
  const range = mudRange(well);
  return sectionsOf(well, choices.casingPoints, choices.mudPpg).map((s, i) => {
    const from = f.full(f.depth, s.shoeFt);
    const to = f.full(f.depth, s.baseFt);
    const mud = f.full(f.density, s.mudPpg);
    // The first stepper sets the mud in the hole at spud; its section's own mud is where it ends up.
    const ppg = i === 0 ? startMudOf(well, choices) : s.mudPpg;
    const weightUp = ppg < s.mudPpg - 1e-9;
    const kick = Number.isFinite(s.kickBbl)
      ? `${f.full(f.volume, s.kickBbl)}${s.level === 'ok' ? '' : `, ${tDynamic(`plan.section.${s.level}`)}`}`
      : t('plan.section.anyKick');
    return {
      text: weightUp
        ? t('plan.section.weightUp', { from, to, start: f.full(f.density, ppg), mud, kick })
        : t('plan.section', { from, to, mud, kick }),
      level: Number.isFinite(s.kickBbl) ? s.level : 'ok',
      note:
        [
          s.mudOverFrac ? t('plan.section.overFrac') : null,
          s.underPore ? t('plan.section.underPore') : null,
          noRiserMargin(well, s.shoeFt, s.baseFt, s.mudPpg) ? t('plan.section.noRiserMargin') : null,
          thinForTrips(well, s, pace) ? t('plan.section.tripThin', { pace: tDynamic(`pause.pace.${pace}`) }) : null,
        ]
          .filter((x): x is string => x !== null)
          .join(' ') || null,
      bit: bitFor(choices, i),
      advice: s.level === 'ok' ? null : kickAdvice(f, well, choices, i),
      mud: {
        ppg,
        text: f.full(f.density, ppg),
        label: t(i === 0 ? 'plan.mudSet.startLabel' : 'plan.mudSet.label', { from, to }),
        set: s.set,
        autoText: t('plan.mudSet.auto', { mud: f.full(f.density, i === 0 ? well.startMudPpg : s.autoMudPpg) }),
        lighter: ppg > range.minPpg + 1e-9,
        heavier: ppg < range.maxPpg - 1e-9,
      },
    };
  });
}

export function planView(well: WellSpec, choices: PlanChoices, units: Units, pace: Pace = 'steady'): PlanView {
  const f = formatter(units);
  const plan = makePlan(well, choices);
  const par = parFor(well, plan);
  const defaults = defaultChoices(well);
  // The hours and the money at the crew's pace: Sundog pays the slower hours
  // on footage and turnkey, so the player sees that before signing.
  const paceHours = (p: { hours: number; crewHours: number }): number => p.hours + p.crewHours * (paceFactors(pace).time - 1);
  const wellHours = paceHours(par);
  const paced = pace !== 'steady';
  const paceName = tDynamic(`pause.pace.${pace}`);
  // What casing past the operator's plan costs Sundog (economy.json extraCasingShare).
  const extraCasing = plan.casingPoints.length > tidyCasingPoints(well, well.casingPoints).length;
  const ownPlan = extraCasing ? makePlan(well, { ...plan, casingPoints: well.casingPoints }) : plan;
  const extraCost = extraCasing ? parProfit(well, ownPlan, paceHours(parFor(well, ownPlan))) - parProfit(well, plan, wellHours) : 0;
  const range = casingRange(well);
  const markerFt = plan.casingPoints[0] ?? null;

  const bits: PlanCard[] = BIT_TYPES.map((bit) => {
    const p = parFor(well, { ...plan, bit, bits: [] });
    return {
      id: bit,
      title: `${tDynamic(`plan.bit.${bit}`)} \u00b7 ${t('plan.bit.price', { price: f.money(drilling.bit.price[bit]) })}`,
      note: tDynamic(`plan.bit.note.${bit}`),
      figure: t('plan.bit.par', {
        hours: hours(p.hours),
        bits: p.bits === 1 ? t('plan.bits.one') : t('plan.bits.many', { n: p.bits }),
      }),
      picked: bit === plan.bit && !plan.bits,
    };
  });
  // The mud system (Kelbo, 18 Dec 2026): oil-based costs more but slides
  // easier in a long lateral and leaves shale and salt alone.
  const offered = mudChoices(well);
  const muds: PlanCard[] =
    offered.length < 2
      ? []
      : offered.map((mud) => ({
          id: mud,
          title: tDynamic(`plan.mud.${mud}`),
          note: tDynamic(`plan.mud.note.${mud}`),
          figure: t('plan.mud.cost', { dollars: f.money(parFor(well, { ...plan, mud }).mudDollars) }),
          picked: mud === (plan.mud ?? 'water'),
        }));
  // The steering tool (Kelbo, 25 Dec 2026): the rig's own motor, or a rotary steerable Sundog rents.
  const steerings: PlanCard[] = steeringChoices(well).map((steering) => ({
    id: steering,
    title: tDynamic(`plan.steering.${steering}`),
    note: tDynamic(`plan.steering.note.${steering}`),
    figure:
      steering === 'motor'
        ? t('plan.steering.free')
        : t('plan.steering.cost', { rental: f.money(steeringDollars(well, { steering })), lost: f.money(pathTuning.steerable.lostDollars) }),
    picked: steering === (plan.steering ?? 'motor'),
  }));
  const contracts: PlanCard[] = offeredContracts(well).map((contract) => ({
    id: contract,
    title: tDynamic(`contract.${contract}`),
    note: tDynamic(`contract.note.${contract}`),
    figure: t(paced ? 'plan.contract.profitPace' : 'plan.contract.profit', { profit: f.money(parProfit(well, makePlan(well, { ...plan, contract }), wellHours)), pace: paceName }),
    picked: contract === plan.contract,
  }));

  const consumables = par.bitDollars + par.mudDollars + par.casingDollars;
  const rental = steeringDollars(well, plan);
  const operatorPays = plan.contract === 'daywork';
  let fee: string;
  switch (plan.contract) {
    case 'daywork':
      fee = t('plan.fee.daywork', { rate: f.money(plan.rate), fee: f.money(plan.rate * plan.parHours) });
      break;
    case 'footage':
      fee = t('plan.fee.footage', { rate: f.moneyPerDepth(plan.rate), fee: f.money(plan.budget) });
      break;
    case 'turnkey':
      fee = t('plan.fee.turnkey', { fee: f.money(plan.rate) });
      break;
  }
  const profit = parProfit(well, plan, wellHours);
  const superDeep = isSuperDeep(well);

  return {
    // A legend well says so up front (docs/rules/LEGENDS.md).
    // A super-deep or helium well too (OSSARA.md section 11, ESKER.md section 8).
    well: t(well.legend ? 'plan.wellLegend' : `plan.well${wellKind(well)}`, { well: wellName(well), region: tDynamic(`region.${well.region}`) }),
    facts: well.path
      ? t('plan.factsHorizontal', {
          kop: f.full(f.depth, well.path.kopFt),
          lateral: f.full(f.depth, well.path.lateralFt),
          td: f.full(f.depth, well.tdFt),
          shoe: f.full(f.depth, well.shoeFt),
          mud: f.full(f.density, startMudOf(well, plan)),
        })
      : t(superDeep ? 'plan.factsDeep' : well.helium ? 'plan.factsHelium' : 'plan.facts', {
          td: f.full(f.depth, well.tdFt),
          ...(superDeep ? { temp: f.full(f.temperature, wellTempF(well, REGIONS[well.region] as RegionSpec, deepestTvd(well))) } : {}),
          shoe: f.full(f.depth, well.shoeFt),
          mud: f.full(f.density, startMudOf(well, plan)),
        }),
    twist: twistLine(well, f),
    shoe: t('plan.shoe', { depth: f.full(f.depth, well.shoeFt) }),
    presets: {
      default:
        plan.contract === defaults.contract &&
        plan.bit === defaults.bit &&
        plan.bits === undefined &&
        plan.mudPpg === undefined &&
        plan.steering === undefined &&
        same(plan.casingPoints, tidyCasingPoints(well, defaults.casingPoints)),
      noCasing: defaults.casingPoints.length === 0 ? null : plan.casingPoints.length === 0,
    },
    marker: {
      ft: markerFt,
      restFt: restingFt(well),
      ...range,
      text: markerFt === null ? t('plan.marker.none') : t('plan.marker.at', { depth: f.full(f.depth, markerFt) }),
      short: markerFt === null ? t('plan.marker.add') : f.full(f.depth, markerFt),
    },
    casingLine:
      plan.casingPoints.length === 0
        ? t('plan.casing.none')
        : t('plan.casing.at', { depth: plan.casingPoints.map((ft) => f.full(f.depth, ft)).join(', ') }) +
          (extraCost > 0 ? ` ${t('plan.casing.extra', { cost: f.money(extraCost) })}` : ''),
    sections: sectionText(f, well, plan, pace),
    bits,
    steerings,
    muds,
    contracts,
    rows: [
      [t('plan.row.par'), paced ? t('plan.row.parPace', { par: hours(plan.parHours), hours: hours(wellHours), pace: paceName }) : hours(plan.parHours)],
      [t('plan.row.budget'), f.money(plan.budget)],
      [
        t('plan.row.consumables'),
        t(operatorPays ? 'plan.paidBy.operator' : 'plan.paidBy.sundog', { dollars: f.money(consumables) }),
      ],
      ...(rental > 0 ? [[t('plan.row.steering'), t('plan.paidBy.sundog', { dollars: f.money(rental) })] as [string, string]] : []),
      [t('plan.row.fee'), fee],
      [t('plan.row.profit'), f.money(profit)],
    ],
    profitLow: profit < 0,
    budgetNote: tDynamic(`plan.budgetNote.${plan.contract}`, {
      bonus: `${num(economy.contracts.bonusShare * 100)}%`,
      early: f.money(earlyRate(well, plan)),
    }),
  };
}

/** The job's special term in one line, for the offer and the plan screen; null when it has none. */
export function twistLine(well: WellSpec, f: Formatter): string | null {
  const twist = well.twist;
  if (!twist) return null;
  return t('career.twist.line', {
    term: tDynamic(`career.twist.${twist.id}.name`),
    about: tDynamic(`career.twist.${twist.id}.about`, {
      bonus: f.money(twist.dollars),
      late: f.money(twist.lateDollars ?? 0),
      hours: num(twist.hours ?? 0),
      depth: f.full(f.depth, twist.depthFt ?? 0),
    }),
  });
}

/**
 * One of the named hands says what they think as the well is planned
 * (docs/rules/CREW.md, section 2): text only, no voice. Null in free play.
 */
export function handHello(career: Career | null): string | null {
  if (!career) return null;
  const crew = career.hands.crew;
  // Each hand in turn, well by well.
  const hand = crew[career.log.length % crew.length];
  if (!hand) return null;
  const line = tDynamic(lineFor(hand, career.log));
  return t('plan.hello', { name: tDynamic(`hand.${hand.name}`), role: tDynamic(`speaker.${hand.role}`).toLowerCase(), line });
}

/**
 * The safety record line on the plan screen (plan v2.1, Safety and
 * incidents): days since the last lost-time incident, and the career's
 * recordables and near misses. Null in free play.
 */
export function safetyLine(career: Career | null): string | null {
  if (!career) return null;
  const { recordables, nearMisses } = career.safety;
  const days = daysSinceLostTime(career);
  const lead =
    days === null ? t('plan.safety.noLostTime') : days === 1 ? t('plan.safety.oneDay') : t('plan.safety.days', { days: num(days) });
  const line = t('plan.safety.line', { lead, recordables: num(recordables), nearMisses: num(nearMisses) });
  return [line, safetyStreak(career)].filter(Boolean).join(' ');
}

/** Records heal: how far the clean streak has come, when it has something to win back; '' otherwise. */
export function safetyStreak(career: Career): string {
  const back = healBack(career.safety);
  const wells = num(careerTuning.safetyHeal.wells);
  const n = num(career.safety.cleanStreak);
  if (back > 0) return t('plan.safety.streak', { n, wells, back: num(back) });
  return career.safety.nearMisses > 0 ? t('plan.safety.streakMisses', { n, wells }) : '';
}

/**
 * The sea on the plan screen for a well offshore (docs/rules/GREYBANKS.md,
 * section 3): the water depth, the sea now and the three-day outlook's
 * range, and the wave height casing and mud wait for. On the jackup, the
 * wait to expect to jack up on this location in this month too (paid when
 * the well is done, at most jackMaxHours). Null on land.
 */
export function seaLines(tour: TourState, well: WellSpec, units: Units): string[] | null {
  const region = REGIONS[well.region];
  if (!tour.sea || !region?.sea || well.waterDepthFt === undefined) return null;
  const f = formatter(units);
  const ahead = seaOutlook(tour, well, region) ?? [];
  const low = Math.min(...ahead.map((b) => b.lowFt));
  const high = Math.max(...ahead.map((b) => b.highFt));
  const limit = casingLimitFt(well.rig);
  const lines = [
    t('plan.sea', {
      water: f.full(f.depth, well.waterDepthFt),
      now: f.full(f.depth, seaNowFt(tour, well, region)),
      low: f.full(f.depth, low),
      high: f.full(f.depth, high),
    }),
  ];
  if (limit !== null) lines.push(t('plan.seaLimit', { limit: f.full(f.depth, limit) }));
  const drill = limitFt(well.rig, 'drill');
  if (drill !== null) lines.push(t('plan.seaDrill', { limit: f.full(f.depth, drill) }));
  if (well.rig === 'jackup') {
    const jackHours = Math.round(expectedJackHours(region.sea, well.start.month));
    const perDay = RIGS[well.rig].dayRate * seaTuning.moveShare;
    lines.push(
      jackHours > 0
        ? t('plan.jack', {
            hours: num(jackHours),
            most: num(seaTuning.jackMaxHours),
            dollars: f.money(Math.round((jackHours / 24) * perDay)),
          })
        : t('plan.jackCalm'),
    );
  }
  // The drillship: how far she may drift, and what the thrusters share the engines with.
  if (RIGS[well.rig].offshore?.thrusters) {
    const { yellowFt, redFt } = watchCircle(well);
    lines.push(t('plan.station', { yellow: f.full(f.depth, yellowFt), red: f.full(f.depth, redFt) }));
  }
  lines.push(t('plan.weatherClause', { hours: num(economy.weather.carryHours) }));
  return lines;
}

/**
 * The ice road on the plan screen for a Frostbank well (docs/rules/FROSTBANK.md,
 * section 3): when the road is forecast to go soft, when the rig must be off
 * the island, and the days of road left from the start against par. A late
 * start (under slackMax times par plus the season's spread) says so. Null off
 * the ice road.
 */
export function iceRoadLines(tour: TourState, well: WellSpec): string[] | null {
  const left = forecastDaysLeft(well, 0);
  if (left === null || !tour.arctic) return null;
  const forecast = forecastSeason();
  const date = (day: number): string => {
    const d = monthDay(Math.floor(day));
    return t('plan.date', { month: tDynamic(`month.${d.month}`), day: String(d.day) });
  };
  const parDays = tour.plan.parHours / 24;
  const lines = [
    t('plan.iceRoad', { soft: date(forecast.softDay), out: date(deadlineDay(forecast)), days: num(Math.floor(left)), par: num(parDays, 1) }),
  ];
  if (left < arcticTuning.slackMax * parDays + arcticTuning.seasonClampDays) lines.push(t('plan.iceRoadLate'));
  return lines;
}
