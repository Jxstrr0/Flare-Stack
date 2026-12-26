// The well plan (plan v2, "Plan screen" and "Money and reputation"): the
// choices made before spudding (contract, bit, casing points) and what they
// work out to: par time, the par well's cost, what Sundog is paid, the
// budget, the mud each section wants and its kick tolerance.
//
// Everything here reads the forecast (the well file), never the truth: it is
// what the operator and the plan screen know before the bit turns.
//
// Pure: no DOM, no clock, no Math.random. Every number is in
// src/data/tuning/economy.json or the other tuning files.

import casingTuning from '../data/tuning/casing.json';
import drill from '../data/tuning/drilling.json';
import economy from '../data/tuning/economy.json';
import legendTuning from '../data/tuning/legends.json';
import { REGIONS, RIGS, ROCKS, canFlow, layerAt, tvdOfMd, type BitType, type RigSpec, type RockType, type WellLayer, type WellSpec } from './data';
import { pathTuning } from './path';
import { bitEdge, bitWearPct, ropFtPerHr } from './drilling';
import { expectedWeatherShare } from './sea';
import { annulusCapacityBblPerFt, hydrostaticPsi, maaspPsi } from './well';

export const CONTRACTS = ['daywork', 'footage', 'turnkey'] as const;
export type ContractType = (typeof CONTRACTS)[number];

/** What the player picks on the plan screen. */
/** The mud system: water-based, or oil-based where the region offers it (regions.json oilMud). */
export type MudSystem = 'water' | 'oil';

/** What turns the bit round the curve: a bent motor that slides, or a rented rotary steerable (path.json steerable). */
export const STEERINGS = ['motor', 'steerable'] as const;
export type Steering = (typeof STEERINGS)[number];

export interface PlanChoices {
  contract: ContractType;
  bit: BitType;
  /** Intermediate casing points, ft, shallowest first (production casing at TD isn't one). */
  casingPoints: number[];
  /** Oil-based or water-based mud (absent: water-based, as every plan before save version 14). */
  mud?: MudSystem;
  /**
   * The mud weight the player set for each section, ppg, in section order
   * (null or left out: the plan's own pick, plannedMudPpg). The first is the
   * mud in the hole at spud (Kelbo, 20 Dec 2026). Left out of every plan
   * before save version 24.
   */
  mudPpg?: (number | null)[];
  /**
   * The bit the player set for each section, in section order (null or left
   * out: `bit`). Every casing job runs back in with a new bit (sim audit
   * finding 10, 21 Dec 2026). Left out of every plan before save version 29.
   */
  bits?: (BitType | null)[];
  /** A directional well's steering tool (left out: the motor, as every plan before save version 30). */
  steering?: Steering;
}

/** A plan as the tour carries it: the choices and what they were priced at. */
export interface TourPlan extends PlanChoices {
  /** Rig time an expert crew would need for this plan, game hours. */
  parHours: number;
  /** A par well's cost: rig time at Sundog's rig cost plus bits, mud and casing, dollars. */
  parCost: number;
  /**
   * What Sundog is paid: daywork, dollars per game hour of rig time; footage,
   * dollars per foot drilled; turnkey, dollars for the finished well.
   */
  rate: number;
  /**
   * The budget in the top strip, dollars. Daywork: the operator's budget for
   * the well (over it, the bonus goes). Footage and turnkey: the fee at TD,
   * so spending past it loses money.
   */
  budget: number;
}

/** A point on the par drilling curve: where an expert crew would be, and when. */
export interface ParPoint {
  hours: number;
  depthFt: number;
}

export interface Par {
  hours: number;
  /** The part of hours that is crew work (connections, trips, casing): what the crew's pace speeds up or slows down. */
  crewHours: number;
  /** Bits used, the first included. */
  bits: number;
  bitDollars: number;
  mudDollars: number;
  casingDollars: number;
  rigDollars: number;
  /** Depth against time for the report's drilling curve (actual against par). */
  curve: ParPoint[];
}

/** One open-hole section: from a shoe down to the next casing point or TD. */
export interface Section {
  shoeFt: number;
  baseFt: number;
  /** The mud the plan carries here: the player's pick, or else autoMudPpg, ppg. */
  mudPpg: number;
  /** The plan's own pick here: the section's highest forecast pore plus the margin, ppg. */
  autoMudPpg: number;
  /** True when the player set this section's mud themselves. */
  set: boolean;
  /** The mud is lighter than the highest forecast pore of rock that can flow here: kicks are likely. */
  underPore: boolean;
  /** How far the mud is over that highest forecast pore, ppg (Infinity: nothing here can flow). */
  overPorePpg: number;
  /** The size of the hole drilled here, in. */
  holeIn: number;
  /** The forecast fracture pressure at the shoe, ppg (what MAASP is worked from). */
  shoeFracPpg: number;
  /** Kick tolerance, bbl (0: can't take a kick at all; Infinity: no permeable rock here). */
  kickBbl: number;
  level: 'ok' | 'warn' | 'danger';
  /** The planned mud is heavier than the weakest rock below the shoe: losses are certain. */
  mudOverFrac: boolean;
}

/** Rig time, dollars per game hour (Sundog's own cost of running the rig). */
export function rigHourDollars(rig: RigSpec): number {
  return (rig.dayRate / 24) * economy.rigTime.scale;
}

/** The mud systems the plan screen offers on a well: oil-based only where its region has it. */
export function mudChoices(well: WellSpec): MudSystem[] {
  return REGIONS[well.region]?.oilMud ? ['water', 'oil'] : ['water'];
}

/** The steering tools the plan screen offers: only a directional well has a choice. */
export function steeringChoices(well: WellSpec): readonly Steering[] {
  return well.path ? STEERINGS : [];
}

/** The rotary steerable's rental for a whole well, dollars (0 on a motor). Sundog pays it on any contract. */
export function steeringDollars(well: WellSpec, plan: Pick<PlanChoices, 'steering'>): number {
  if (!well.path || plan.steering !== 'steerable') return 0;
  const { mobDollars, dollarsPerFt } = pathTuning.steerable;
  return mobDollars + (well.tdFt - well.path.kopFt) * dollarsPerFt;
}

/** The mud weights the plan screen's stepper may pick, ppg: the rig's mud range, in tenths. */
export function mudRange(well: WellSpec): { minPpg: number; maxPpg: number; stepPpg: number } {
  const [minPpg, maxPpg] = RIGS[well.rig].mudPpg;
  return { minPpg, maxPpg, stepPpg: 0.1 };
}

/**
 * The player's mud picks tidied: inside the rig's range, in tenths, no picks
 * past the last section, trailing autos dropped; undefined when none is left
 * (so a plan with no picks keeps the shape it always had).
 */
export function tidyMudPicks(well: WellSpec, picks: readonly (number | null)[] | undefined, sections: number): (number | null)[] | undefined {
  if (!picks) return undefined;
  const { minPpg, maxPpg } = mudRange(well);
  const tidy = picks
    .slice(0, sections)
    .map((p) => (typeof p === 'number' && Number.isFinite(p) ? Math.round(Math.min(maxPpg, Math.max(minPpg, p)) * 10) / 10 : null));
  while (tidy.length > 0 && tidy[tidy.length - 1] === null) tidy.pop();
  return tidy.length > 0 ? tidy : undefined;
}

/** The bit a section is drilled with: the player's pick for it, or the plan's bit. */
export function bitFor(plan: Pick<PlanChoices, 'bit' | 'bits'>, section: number): BitType {
  return plan.bits?.[section] ?? plan.bit;
}

/** The bit picks for this many sections, with the ones that change nothing left out. */
function tidyBits(plan: PlanChoices, sections: number): BitType[] | undefined {
  const bits = Array.from({ length: sections }, (_, i) => bitFor(plan, i));
  return bits.some((b) => b !== plan.bit) ? bits : undefined;
}

/** The mud in the hole at spud, ppg: the player's pick for the first section, or the well's own starting mud. */
export function startMudOf(well: WellSpec, plan: PlanChoices): number {
  return tidyMudPicks(well, plan.mudPpg, 1)?.[0] ?? well.startMudPpg;
}

/** The plan the well file suggests: its first contract, its bit and its casing points. */
export function defaultChoices(well: WellSpec): PlanChoices {
  return { contract: offeredContracts(well)[0] ?? 'daywork', bit: well.bit, casingPoints: [...well.casingPoints] };
}

/** The contracts this well is offered on. */
export function offeredContracts(well: WellSpec): ContractType[] {
  return well.contracts && well.contracts.length > 0 ? [...well.contracts] : ['daywork'];
}

/**
 * Where the casing-point marker may go, ft: clear of the shoe and TD. On a
 * directional well casing goes in the straight hole above the kickoff point
 * (the curve and the lateral are one open-hole section).
 */
export function casingRange(well: WellSpec): { minFt: number; maxFt: number; stepFt: number } {
  const m = economy.casingMarker;
  const bottom = well.path ? well.path.kopFt : well.tdFt;
  return { minFt: well.shoeFt + m.clearFt, maxFt: bottom - m.clearFt, stepFt: m.stepFt };
}

/** Casing points tidied: inside the marker's range, on its steps, in order, no repeats. */
export function tidyCasingPoints(well: WellSpec, points: readonly number[]): number[] {
  const { minFt, maxFt, stepFt } = casingRange(well);
  const tidy = points
    .filter((ft) => Number.isFinite(ft))
    .map((ft) => Math.min(maxFt, Math.max(minFt, Math.round(ft / stepFt) * stepFt)));
  return [...new Set(tidy)].sort((a, b) => a - b);
}

/** The layers that reach into an interval of hole. */
function layersIn(well: WellSpec, topFt: number, baseFt: number): WellLayer[] {
  return well.layers.filter((l) => l.baseFt > topFt && l.topFt < baseFt);
}

/**
 * The mud the plan carries between two depths: the highest forecast pore of
 * any permeable rock there plus the overbalance margin, and never lighter
 * than the well's starting mud.
 */
export function plannedMudPpg(well: WellSpec, topFt: number, baseFt: number): number {
  const pores = layersIn(well, topFt, baseFt).filter(canFlow).map((l) => l.porePpg);
  const need = pores.length > 0 ? Math.max(...pores) + economy.par.mudOverbalancePpg : 0;
  return Math.round(Math.max(well.startMudPpg, need) * 10) / 10;
}

/**
 * The size of the hole the bit is in, in. A rig that drills three sizes (the
 * triple: docs/rules/COLDSPRING.md, section 2) drills its intermediate hole
 * from the surface shoe until the first planned casing is set, then the main
 * hole. The annulus is worked out at that one size all the way up: each
 * casing's inside is close to the next hole size down (13 3/8 in casing is
 * about 12.4 in inside, 9 5/8 in about 8.8), so the open hole and the cased
 * hole above it hold about the same per foot.
 */
export function holeInFor(rig: RigSpec, casingSet: number, casingPoints: readonly number[]): number {
  return rig.intermediateHoleIn !== undefined && casingSet === 0 && casingPoints.length > 0 ? rig.intermediateHoleIn : rig.holeIn;
}

/**
 * The open-hole sections for a set of casing points: surface shoe to the
 * first point, and so on to TD. The mud picks (PlanChoices.mudPpg) replace
 * the plan's own mud section by section.
 */
export function sectionsOf(well: WellSpec, casingPoints: readonly number[], mudPicks?: readonly (number | null)[]): Section[] {
  const points = tidyCasingPoints(well, casingPoints);
  const shoes = [well.shoeFt, ...points];
  const rig = RIGS[well.rig];
  const picks = tidyMudPicks(well, mudPicks, shoes.length) ?? [];
  return shoes.map((shoeFt, i) => {
    const baseFt = shoes[i + 1] ?? well.tdFt;
    // The rock and the pressures go by TVD (the section's base is MD: on a
    // directional well the last section ends at TD along the lateral).
    const baseTvd = tvdOfMd(well, baseFt);
    const autoMudPpg = plannedMudPpg(well, shoeFt, baseTvd);
    const pick = picks[i];
    const mudPpg = typeof pick !== 'number' ? autoMudPpg : i === 0 ? Math.max(pick, autoMudPpg) : pick;
    const pores = layersIn(well, shoeFt, baseTvd).filter(canFlow).map((l) => l.porePpg);
    const overPorePpg = mudPpg - Math.max(...pores);
    const shoeFracPpg = layerAt(well, shoeFt).fracPpg;
    const weakest = Math.min(shoeFracPpg, ...layersIn(well, shoeFt, baseTvd).map((l) => l.fracPpg));
    const holeIn = holeInFor(rig, i, points);
    const kickBbl = kickToleranceBbl(well, rig, { shoeFt, baseFt: baseTvd, mudPpg, shoeFracPpg, holeIn });
    const level = kickBbl <= 0 ? 'danger' : kickBbl < economy.kickTolerance.warnBbl ? 'warn' : 'ok';
    return {
      shoeFt,
      baseFt,
      mudPpg,
      autoMudPpg,
      set: typeof pick === 'number',
      // A light start only has to hold the first rock that can flow; a later pick has to hold them all.
      underPore: overPorePpg < 0 || (i === 0 && typeof pick === 'number' && pick < (pores[0] ?? 0)),
      overPorePpg,
      holeIn,
      shoeFracPpg,
      kickBbl,
      level,
      mudOverFrac: mudPpg >= weakest,
    };
  });
}

/**
 * Kick tolerance, bbl: the largest gas kick that can be shut in and
 * circulated out of a section without the casing pressure passing MAASP.
 * The standard well-control working:
 *
 *   MAASP = (FG_shoe - MW) x 0.052 x D_shoe
 *   P_kick = (MW + KI) x 0.052 x D_kick       (KI: kick intensity, ppg)
 *   h_max = (MAASP - KI x 0.052 x D_kick) / (0.052 x MW - G_gas)   ft of gas
 *   V = h_max x annular capacity x min(1, P_frac,shoe / P_kick)
 *
 * The last factor is Boyle's law: a bubble that just fits at the shoe was
 * smaller down at the kick's pressure. Kick intensity is the section's worst
 * pore pressure (forecast plus the region's offset) over the planned mud, or
 * the tuning's minimum if the mud already covers it. Only permeable rock can
 * kick; a section without any has no limit (Infinity). The annulus is the
 * sim's: drill pipe in the section's hole (holeInFor).
 */
export function kickToleranceBbl(
  well: WellSpec,
  rig: RigSpec,
  s: { shoeFt: number; baseFt: number; mudPpg: number; shoeFracPpg: number; holeIn?: number },
): number {
  const offset = REGIONS[well.region]?.offsetPpg ?? 0;
  const kickers = layersIn(well, s.shoeFt, s.baseFt).filter(canFlow);
  if (kickers.length === 0) return Infinity;
  const t = economy.kickTolerance;
  // The worst kick: the highest pore over the mud, taken at the bottom of its
  // layer in the section; at the minimum intensity, from the deepest permeable rock.
  let intensity = t.minIntensityPpg;
  let depthFt = Math.min(Math.max(...kickers.map((l) => l.baseFt)), s.baseFt);
  for (const l of kickers) {
    const ki = l.porePpg + offset - s.mudPpg;
    if (ki > intensity) {
      intensity = ki;
      depthFt = Math.min(l.baseFt, s.baseFt);
    }
  }
  const maasp = maaspPsi(s.shoeFracPpg, s.mudPpg, s.shoeFt);
  const underPsi = hydrostaticPsi(intensity, depthFt);
  const gradient = hydrostaticPsi(s.mudPpg, 1) - drill.gasGradientPsiPerFt;
  const heightFt = (maasp - underPsi) / gradient;
  if (heightFt <= 0) return 0;
  const kickPsi = hydrostaticPsi(s.mudPpg + intensity, depthFt);
  const shoeFracPsi = hydrostaticPsi(s.shoeFracPpg, s.shoeFt);
  return heightFt * annulusCapacityBblPerFt(s.holeIn ?? rig.holeIn, rig.pipeOdIn) * Math.min(1, shoeFracPsi / kickPsi);
}

/** One change that gives a section more kick tolerance: its mud, or the first casing point (added or moved). */
export type KickHelp = { kind: 'mud'; ppg: number; kickBbl: number } | { kind: 'addCasing' | 'moveCasing'; ft: number; kickBbl: number };

/**
 * What to change when a section's kick tolerance is low, found by trying
 * each choice the plan screen offers: this section's mud a step at a time,
 * then the first casing point along its range. The smallest change that
 * clears the warning wins (mud first: it costs less); failing that, the one
 * that helps the most. Never one that breaks the weakest rock, drops the
 * mud under the pore pressure or leaves another section worse off than this
 * one was. Null when nothing helps enough to be worth saying.
 */
export function kickHelp(well: WellSpec, choices: PlanChoices, index: number): KickHelp | null {
  const { warnBbl, helpBbl } = economy.kickTolerance;
  const now = sectionsOf(well, choices.casingPoints, choices.mudPpg);
  const here = now[index];
  if (!here || here.level === 'ok') return null;
  const worth = here.kickBbl + helpBbl;
  const sound = (s: Section): boolean => !s.underPore && !s.mudOverFrac;
  const best = <T extends KickHelp>(tries: T[], change: (x: T) => number): T | null => {
    const good = tries.filter((x) => x.kickBbl >= worth);
    const clears = good.filter((x) => x.kickBbl >= warnBbl);
    if (clears.length > 0) return clears.reduce((a, b) => (change(b) < change(a) ? b : a));
    return good.length > 0 ? good.reduce((a, b) => (b.kickBbl > a.kickBbl ? b : a)) : null;
  };

  const { minPpg, maxPpg } = mudRange(well);
  const muds: Extract<KickHelp, { kind: 'mud' }>[] = [];
  for (let tenth = Math.round(minPpg * 10); tenth <= Math.round(maxPpg * 10); tenth++) {
    const ppg = tenth / 10;
    const picks = now.map((_, i) => (i === index ? ppg : (choices.mudPpg?.[i] ?? null)));
    const s = sectionsOf(well, choices.casingPoints, picks)[index];
    if (s && sound(s)) muds.push({ kind: 'mud', ppg, kickBbl: s.kickBbl });
  }
  const mud = best(muds, (x) => Math.abs(x.ppg - here.mudPpg));
  if (mud && mud.kickBbl >= warnBbl) return mud;

  // The first casing point is the only one the marker moves: it's the base of
  // the first section and the shoe of the second.
  const casings: Extract<KickHelp, { ft: number }>[] = [];
  if (index <= 1) {
    const had = choices.casingPoints[0];
    const { minFt, maxFt } = casingRange(well);
    for (let ft = minFt; ft <= maxFt; ft += 50) {
      const sections = sectionsOf(well, [ft, ...choices.casingPoints.slice(1)], choices.mudPpg);
      const kicks = sections.map((s) => s.kickBbl);
      if (!sections.every(sound)) continue;
      // A new string splits this section: what counts is the hole below it,
      // with the short one above no worse than now. A moved one has to help
      // the sections on both sides.
      if (had !== undefined) casings.push({ kind: 'moveCasing', ft, kickBbl: Math.min(...kicks) });
      else if ((kicks[0] as number) >= here.kickBbl) casings.push({ kind: 'addCasing', ft, kickBbl: kicks[1] as number });
    }
  }
  const casing = best(casings, (x) => Math.abs(x.ft - (choices.casingPoints[0] ?? casingRange(well).minFt)));
  if (!mud) return casing;
  return casing && casing.kickBbl > mud.kickBbl ? casing : mud;
}

/**
 * Par: the well drilled by an expert crew on this plan, with no trouble.
 * Walks the hole in small steps: drilling time from the sim's own ROP
 * formula at the expert's weight and speed, a connection every stand, a trip
 * whenever the bit is worn down, casing run and cemented at each point and
 * the leak-off test after it. Mud weight-ups are costed as the plan carries
 * heavier mud section by section.
 */
export function parFor(well: WellSpec, choices: PlanChoices): Par {
  const p = economy.par;
  const rig = RIGS[well.rig];
  const sections = sectionsOf(well, choices.casingPoints, choices.mudPpg);
  let hours = 0;
  let crewHours = 0;
  /** Hours of crew work: they go by the crew's pace (safety.json pace). */
  const crewWork = (h: number): void => {
    hours += h;
    crewHours += h;
  };
  let depth = well.startDepthFt;
  let life = 100;
  let bits = 0;
  let bitDollars = 0;
  const newBit = (bit: BitType): void => {
    life = 100;
    bits += 1;
    bitDollars += drill.bit.price[bit];
  };
  const oil = choices.mud === 'oil';
  const oilMud = drill.mud.oil;
  // An oil-based system is built whole at spud.
  let mudDollars = oil ? drill.mud.activeSystemBbl * oilMud.systemDollarsPerBbl : 0;
  let casingDollars = 0;
  let mud = well.startMudPpg;
  let sinceStand = 0;
  const curve: ParPoint[] = [{ hours: 0, depthFt: depth }];
  const mark = (): void => {
    curve.push({ hours: Math.round(hours * 1000) / 1000, depthFt: Math.round(depth) });
  };
  // Riding just inside the rock's edges, as the expert feels them: the same
  // all the way through a rock, so worked out once for each (this sum runs
  // hundreds of times over when the career plans wells off screen).
  const edges = new Map<RockType, { wobKlb: number; rpm: number; rate: number }>();
  const inside = (rock: RockType): { wobKlb: number; rpm: number; rate: number } => {
    let e = edges.get(rock);
    if (!e) {
      const wobKlb = Math.min(p.wobKlb, p.edgeShare * ROCKS[rock].edgeWob * rig.wobKlb[1]);
      const rpm = Math.min(p.rpm, p.edgeShare * ROCKS[rock].edgeRpm * rig.rpm[1]);
      e = { wobKlb, rpm, rate: bitEdge(rock, wobKlb, rpm, rig).rate };
      edges.set(rock, e);
    }
    return e;
  };
  for (const [i, s] of sections.entries()) {
    // A new bit for every section: the casing job had the string out of the hole.
    const bit = bitFor(choices, i);
    newBit(bit);
    if (i > 0) {
      // Casing at the top of this section: trip out, run it, cement, trip in; then the leak-off test.
      const c = casingTuning;
      crewWork((s.shoeFt / 1000) * (drill.bit.tripHoursPer1000Ft + c.runHoursPer1000Ft) + c.cementHours);
      hours += c.leakOffMinutes / 60;
      casingDollars += s.shoeFt * c.dollarsPerFt + c.cementJobDollars;
      mark();
    }
    if (s.mudPpg > mud) {
      mudDollars += (s.mudPpg - mud) * drill.mud.activeSystemBbl * drill.mud.weightUpDollarsPerPpgBbl * (oil ? oilMud.weightUpFactor : 1);
      mud = s.mudPpg;
    } else if (s.set) {
      // A lighter mud the player picked: drilled at that weight (diluting costs nothing here).
      mud = s.mudPpg;
    }
    while (depth < s.baseFt - 1e-6) {
      const ft = Math.min(p.stepFt, s.baseFt - depth);
      // Rock by TVD; a directional expert lands in the target, so the plan's path is par's.
      const layer = layerAt(well, tvdOfMd(well, depth + ft / 2));
      const overbalancePsi = Math.max(0, hydrostaticPsi(mud - layer.porePpg, tvdOfMd(well, depth + ft)));
      const { wobKlb, rpm, rate } = inside(layer.rock);
      const rop = rate * ropFtPerHr({
        rock: layer.rock,
        bit,
        wobKlb,
        rpm,
        bitLifePct: life,
        overbalancePsi,
        holePct: 100,
        hard: layer.hard,
      });
      hours += ft / rop;
      depth += ft;
      life -= bitWearPct({ rock: layer.rock, bit, wobKlb, rpm, feet: ft, hard: layer.hard });
      sinceStand += ft;
      if (sinceStand >= rig.standFt - 1e-6 && depth < well.tdFt - 1e-6) {
        sinceStand -= rig.standFt;
        crewWork(rig.connectionMinutes / 60);
      }
      if (life <= p.bitChangeAtPct && depth < well.tdFt - 1e-6) {
        crewWork((depth / 1000) * drill.bit.tripHoursPer1000Ft);
        newBit(bit);
        mark();
      }
      if (Math.round(depth) % 100 === 0) mark();
    }
  }
  mark();
  const rigDollars = hours * rigHourDollars(rig);
  return { hours, crewHours, bits, bitDollars, mudDollars, casingDollars, rigDollars, curve };
}

/** A par well's cost: rig time plus bits, mud and casing, dollars. */
export function parCost(par: Par): number {
  return par.rigDollars + par.bitDollars + par.mudDollars + par.casingDollars;
}

/**
 * The scale on the contract markups and the daywork bonus: the region's
 * (regions.json markupScale) times the rig's (rigs.json markupScale), each 1
 * if not set.
 */
export function markupScale(well: WellSpec): number {
  return (REGIONS[well.region]?.markupScale ?? 1) * (RIGS[well.rig]?.markupScale ?? 1);
}

/** The share of a well's time the weather should take offshore (0 on land). */
export function weatherShare(well: WellSpec): number {
  const sea = REGIONS[well.region]?.sea;
  return sea ? expectedWeatherShare(well.rig, sea, well.start.month) : 0;
}

/** The plan priced: par, what Sundog is paid and the budget. */
export function makePlan(well: WellSpec, choices: PlanChoices): TourPlan {
  const c = economy.contracts;
  const m = markupScale(well);
  const mud: MudSystem = choices.mud === 'oil' && mudChoices(well).includes('oil') ? 'oil' : 'water';
  const casingPoints = tidyCasingPoints(well, choices.casingPoints);
  const { mudPpg: picks, bits: bitPicks, steering, ...rest } = choices;
  const mudPpg = tidyMudPicks(well, picks, casingPoints.length + 1);
  const bits = bitPicks ? tidyBits(choices, casingPoints.length + 1) : undefined;
  const tidy: PlanChoices = { ...rest, casingPoints, mud, ...(mudPpg ? { mudPpg } : {}), ...(bits ? { bits } : {}), ...(steering === 'steerable' && well.path ? { steering } : {}) };
  const par = parFor(well, tidy);
  const cost = parCost(par);
  // The operator prices the well on its own plan: the well file's casing and
  // bit, water-based mud and its own mud weights. Oil-based mud and the
  // player's bits and mud picks are Sundog's choice and Sundog's cost, so
  // they never raise the price; casing past the operator's plan is paid back at cost, less
  // Sundog's share (economy.json extraCasing). A plan with less casing than
  // the operator's is still priced lower.
  // The rotary steerable's rental is Sundog's too: never in the price, the par cost or the budget.
  // Offshore, the operator's footage and turnkey prices also allow for the
  // weather the month should bring (docs/rules/GREYBANKS.md, section 4).
  const ownCasing = tidyCasingPoints(well, well.casingPoints);
  const asPlanned = parCost(parFor(well, { ...rest, bit: well.bit, casingPoints, mud: 'water' }));
  const standard = Math.min(asPlanned, parCost(parFor(well, { ...rest, bit: well.bit, casingPoints: ownCasing, mud: 'water' })));
  const priced = standard * (1 + weatherShare(well));
  const casingBack = (asPlanned - standard) * (1 - c.extraCasingShare);
  // On daywork the operator pays the mud too, so the budget follows the mud
  // as picked, but not casing past the operator's plan: an extra string uses
  // up the slack, and with it the bonus.
  // Nor does a slower bit than the operator's.
  const own = tidy.bit === well.bit && !bits && casingPoints.join() === ownCasing.join();
  const operators = own ? par : operatorsPar(well, tidy);
  const budgeted = Math.min(cost, parCost(operators));
  const slack = par.hours > operators.hours + 1e-9 ? 0 : (well.budgetSlack ?? c.dayworkBudgetSlack);
  const footageFt = Math.max(1, well.tdFt - well.startDepthFt);
  let rate: number;
  let budget: number;
  switch (tidy.contract) {
    case 'daywork':
      rate = rigHourDollars(RIGS[well.rig]) * (1 + c.dayworkMarkup * m);
      budget = budgeted * (1 + slack);
      break;
    case 'footage':
      budget = priced * (1 + c.footageMarkup * m) + casingBack;
      rate = budget / footageFt;
      break;
    case 'turnkey':
      // A legend well pays its legend fee over a normal turnkey price (docs/rules/LEGENDS.md).
      rate = priced * (1 + c.turnkeyMarkup * m) * (well.legend ? legendTuning.feeScale : 1) + casingBack;
      budget = rate;
      break;
  }
  return { ...tidy, parHours: par.hours, parCost: cost, rate, budget: Math.round(budget) };
}

/** Par on the operator's own casing and bit, with the mud as the player planned it. */
function operatorsPar(well: WellSpec, plan: PlanChoices): Par {
  return parFor(well, { ...plan, bit: well.bit, bits: [], casingPoints: tidyCasingPoints(well, well.casingPoints) });
}

const operatorHoursOf = new WeakMap<TourPlan, number>();

/**
 * Par hours as the operator counts them on daywork: the hours paid with the
 * markup, at most, and the mark the early bonus is measured from. A plan
 * slower than the operator's own (more casing strings, a slower bit, heavier mud) gets the
 * operator's par hours, so it never earns marked-up hours or an early bonus.
 * Kept per plan, as the settlement asks for it often.
 */
export function dayworkParHours(well: WellSpec, plan: TourPlan): number {
  let hours = operatorHoursOf.get(plan);
  if (hours === undefined) {
    let operators = operatorsPar(well, plan).hours;
    if (plan.mudPpg) {
      // Mud picked heavier drills slower on paper, but the driller never has to mix it.
      const { mudPpg: _picked, ...ownMud } = plan;
      operators = Math.min(operators, operatorsPar(well, ownMud).hours);
    }
    // Par worked out afresh: a well under way may have been planned on an older version's par.
    hours = parFor(well, plan).hours > operators + 1e-9 ? Math.min(plan.parHours, operators) : plan.parHours;
    operatorHoursOf.set(plan, hours);
  }
  return hours;
}

/** Sundog's own cost of a daywork rig hour: plan.rate with the (region-scaled) markup taken back off. */
export function dayworkCostRate(well: WellSpec, plan: TourPlan): number {
  return plan.rate / (1 + economy.contracts.dayworkMarkup * markupScale(well));
}

/**
 * What daywork pays, for a played well (settle), an off-screen one (fleet.ts)
 * and the estimate on the plan (parProfit). Every hour worked is paid, even on a lost well: at the rig rate
 * up to par, then at Sundog's own cost, so a slow hour never earns anything.
 * A clean well (at TD inside the operator's budget, no lost-time incident)
 * adds the bonus, and the early bonus for each hour under par.
 */
export function dayworkPay(
  well: WellSpec,
  plan: TourPlan,
  w: { worked: number; weatherHours: number; clean: boolean },
): { fee: number; bonus: number; early: number } {
  const c = economy.contracts;
  const m = markupScale(well);
  const costRate = dayworkCostRate(well, plan);
  const par = dayworkParHours(well, plan);
  const paidAtRate = Math.min(w.worked, par) * plan.rate;
  return {
    fee: paidAtRate + Math.max(0, w.worked - par) * costRate + w.weatherHours * costRate * economy.weather.standbyShare,
    bonus: w.clean ? paidAtRate * c.bonusShare * m : 0,
    early: w.clean ? Math.max(0, par - w.worked) * earlyRate(well, plan) : 0,
  };
}

/** The early bonus for an hour under par on daywork, dollars. */
export function earlyRate(well: WellSpec, plan: TourPlan): number {
  return plan.rate * economy.contracts.earlyShare * markupScale(well);
}

/**
 * What Sundog would make on a par well with this plan, dollars: the
 * estimated profit on the plan screen. Daywork: the markup on par rig time
 * plus the bonuses. Footage and turnkey: the fee less the par cost. `hours`
 * past or under par (a crew's pace) move it by the rig time.
 */
export function parProfit(well: WellSpec, plan: TourPlan, hours = plan.parHours): number {
  const rigRate = rigHourDollars(RIGS[well.rig]);
  const cost = plan.parCost + (hours - plan.parHours) * rigRate;
  if (plan.contract === 'daywork') {
    const { fee, bonus, early } = dayworkPay(well, plan, { worked: hours, weatherHours: 0, clean: cost <= plan.budget });
    return fee + bonus + early - hours * rigRate - steeringDollars(well, plan);
  }
  return plan.budget - cost - steeringDollars(well, plan);
}
