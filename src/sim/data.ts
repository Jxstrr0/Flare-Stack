// Typed access to the sim's data files (src/data/). The JSON stays the single
// place for every number; these types just say what shape it has.

import regionsJson from '../data/regions.json';
import rigsJson from '../data/rigs.json';
import firstWell from '../data/wells/first.json';
import practiceWell from '../data/wells/practice.json';
import cleanHoleWell from '../data/wells/cleanHole.json';
import bitTripWell from '../data/wells/bitTrip.json';
import lossesWell from '../data/wells/losses.json';
import rockJson from '../data/tuning/rock.json';
import wellsTuning from '../data/tuning/wells.json';
import type { Layer } from './well';
import type { ContractType } from './plan';
import { plannedTvdAt, type PathPlan } from './path';
import type { SeaClimate } from './sea';

export type RockType = 'shale' | 'sandstone' | 'limestone' | 'dolomite' | 'salt' | 'anhydrite' | 'coal';
/** Every bit the plan screen offers. The hybrid has PDC blades and rolling cones: dear, and hard to wear out. */
export const BIT_TYPES = ['pdc', 'tricone', 'hybrid'] as const;
export type BitType = (typeof BIT_TYPES)[number];
export type RigId = 'single' | 'double' | 'triple' | 'heavy' | 'jackup' | 'semi' | 'drillship' | 'arctic';

/** The operators that hire Sundog's rigs (docs/NAMES.md). */
export const OPERATORS = ['gullwing', 'redCoulee', 'copperline', 'skarholt', 'ossara'] as const;
export type OperatorId = (typeof OPERATORS)[number];

/** A layer's special trouble, beyond kicks and losses (docs/rules/ESKER.md). */
export const HAZARDS = ['shallowWater'] as const;
export type Hazard = (typeof HAZARDS)[number];

export interface RockSpec {
  /** ft/hr for a new PDC at 40 klb and 180 rpm. */
  rPdc: number;
  triconeFactor: number;
  /** The hybrid bit's rate against a PDC's in this rock. */
  hybridFactor: number;
  /** Bit life lost per 100 ft, in percent. */
  wearPer100Ft: number;
  permeable: boolean;
  /** How easily it takes mud once fractured (plan v2's c_loss). */
  cLoss: number;
  /** The sweet spot, as shares of the rig's top weight and top rpm: past either one the bit chatters. */
  edgeWob: number;
  edgeRpm: number;
}

export const ROCKS = rockJson.types as Record<RockType, RockSpec>;

export interface RigSpec {
  maxDepthFt: number;
  hookLoadKlb: number;
  pumps: number;
  /** Blowout preventer rating, psi. */
  bopPsi: number;
  wobKlb: [number, number];
  rpm: [number, number];
  gpm: [number, number];
  mudPpg: [number, number];
  dayRate: number;
  /** What the rig costs to buy, dollars (the career's rig shop). */
  price: number;
  /** Feet added per connection: one joint on a single, two on a double, three on a triple. */
  standFt: number;
  connectionMinutes: number;
  /** Surface hole diameter, in. */
  surfaceHoleIn: number;
  /**
   * The middle hole size, in, on a rig that drills three: from the surface
   * shoe down to the first casing point (the triple's 12.25 in). Rigs without
   * it drill the main hole all the way from the surface shoe.
   */
  intermediateHoleIn?: number;
  /** Main hole diameter (below the surface casing, or the intermediate casing on a triple), in. */
  holeIn: number;
  /** Drill pipe outside and inside diameters, in. */
  pipeOdIn: number;
  pipeIdIn: number;
  /** Upgrades built into this rig (the triple's autodriller): Sundog gets them new when it moves to it. */
  comesWith?: string[];
  /** The top drive's torque limit, kft-lb (path.json's default if not set; docs/rules/FIREWEED.md section 5). */
  torqueLimitKftLb?: number;
  /**
   * A scale on the contract markups for wells on this rig, on top of the
   * region's (docs/ECONOMY.md). The semi's day rate is so big that full
   * markup paid it back in four wells; 1 if not set.
   */
  markupScale?: number;
  /** An offshore rig (docs/rules/GREYBANKS.md section 2): it drills only offshore wells, land rigs only land wells. */
  offshore?: RigOffshore;
  /**
   * The Arctic winter rig (docs/rules/FROSTBANK.md section 2): enclosed and
   * heated. It drills only Frostbank's wells, and only it drills them.
   */
  arctic?: boolean;
}

/** What makes a rig an offshore one. */
export interface RigOffshore {
  /** Where the BOP sits: on the deck (jackup) or on the seabed (semi-submersible). */
  bop: 'surface' | 'subsea';
  /** The water depths it works in, ft. */
  waterDepthFt: [number, number];
  /** From the rig floor down to the sea, ft. */
  airGapFt: number;
  /** The choke and kill lines' inside diameter, in, where it isn't offshore.json's (the drillship's are wider). */
  chokeLineIdIn?: number;
  /** Held over the well by thrusters, not legs or anchors (section 12; src/sim/station.ts). */
  thrusters?: boolean;
}

/** True for an offshore rig. */
export function isOffshore(rig: RigId): boolean {
  return RIGS[rig]?.offshore !== undefined;
}

/** True for the Arctic winter rig. */
export function isArctic(rig: RigId): boolean {
  return RIGS[rig]?.arctic === true;
}

export const RIGS = rigsJson as unknown as Record<RigId, RigSpec>;

export interface RegionSpec {
  tempGradientPer100Ft: number;
  /** How far each layer's true pressures may sit from the forecast, ± ppg (plan v2). */
  offsetPpg: number;
  /**
   * Scales the contract markups and the daywork bonus (economy.json) for this
   * region's wells; left out, 1. Deep wells on a big rig run up a lot of rig
   * time, so Coldspring's operators pay a thinner margin on it (balance bot,
   * docs/rules/COLDSPRING.md section 8: a well pays two to four Esker wells).
   */
  markupScale?: number;
  /**
   * Quiet drilling runs this many times the played clock (time.json played)
   * while no warning sign shows and the crew has made no call; left out, 1.
   * A deep well's long hard-rock stretches would otherwise take most of an
   * hour to play (balance bot, docs/rules/COLDSPRING.md section 8). Any sign
   * drops the clock straight back to played time, like the fast button.
   */
  quietDrillingScale?: number;
  /**
   * One full kill circulation never takes more real minutes than this
   * (time.json killCirculationMaxRealMinutes when left out). Coldspring's
   * deep kills run a little quicker so a kick doesn't double the well.
   */
  killCirculationMaxRealMinutes?: number;
  /** Hold every casing section to the worst-seed check in src/sim/wellcheck.ts (Coldspring). */
  sectionCheck?: boolean;
  /** Chance that a well flagged with a possible transition zone really has one. */
  transitionChance: number;
  /** The range of well depths (TD) the region's templates may reach, ft TVD. */
  depthFt: [number, number];
  /** Directional regions (Fireweed): the range of lateral lengths, ft. */
  lateralFt?: [number, number];
  /** The plan screen offers oil-based mud on this region's wells (drilling.json mud.oil). */
  oilMud?: boolean;
  /** The air the sim feels (docs/rules/ESKER.md, section 1). */
  climate?: { monthMeanF: number[]; daySpreadF: number; swingF: number; warmestHour: number };
  /**
   * The sea, for an offshore region (Grey Banks, docs/rules/GREYBANKS.md
   * section 3): the monthly wave heights, how they spread and carry on, and
   * the seabed's temperature (the rock warms from there down).
   */
  sea?: SeaClimate & { seabedF: number };
  /** Latitude, for the 3D sky's day length (offshore and Arctic regions). */
  latitudeDeg?: number;
  /**
   * Frozen ground (Frostbank, docs/rules/FROSTBANK.md section 1): its
   * temperature near the surface, °F. Each well says how deep it goes
   * (WellSpec.permafrostBaseFt); the gradient applies only below that.
   */
  permafrost?: { groundF: number };
  /** The wells run on the ice-road season clock (Frostbank, section 3; arctic.json). */
  iceRoad?: boolean;
  /** How shallow water sands behave (section 3). */
  shallowWater?: {
    chance: number;
    ppg: [number, number];
    waterPpg: number;
    washoutFt: number;
    washoutPpgPerBbl: number;
    washoutMaxPpg: number;
  };
}

export const REGIONS = regionsJson as unknown as Record<string, RegionSpec>;

/** What flows in from a permeable layer when it kicks. */
export type FormationFluid = 'gas' | 'oil' | 'water';

/** A rock layer in a well file. Permeability comes from the rock type. */
export interface WellLayer {
  rock: RockType;
  topFt: number;
  baseFt: number;
  porePpg: number;
  fracPpg: number;
  cPerm: number;
  /** What it gives if it kicks (water if not set). */
  fluid?: FormationFluid;
  /** Its own c_loss, if not the rock type's. */
  cLoss?: number;
  /** A special trouble this layer may bring (docs/rules/ESKER.md). */
  hazard?: Hazard;
  /** Sour gas: ppm of H2S at the shakers for each gas unit, once the bit opens it (docs/rules/COLDSPRING.md, section 3). */
  sour?: number;
  /** Hard rock: drills this many times slower and wears a PDC this much faster (docs/rules/COLDSPRING.md, section 4). */
  hard?: number;
  /** The lateral's target zone on a directional well (docs/rules/FIREWEED.md, section 3). */
  target?: boolean;
  /** Gas hydrate: gas locked in ice, given off when drilled or warmed (docs/rules/FROSTBANK.md, section 5). */
  hydrate?: boolean;
}

/** The three lessons a Relief driller plays after the guided first tour. */
export const LESSONS = ['holeCleaning', 'bitWear', 'losses'] as const;
export type Lesson = (typeof LESSONS)[number];

export interface TutorialSpec {
  lesson: Lesson;
  startBitPct?: number;
  startCuttingsPct?: number;
}

/**
 * A job's one special term (src/game/twists.ts). rush: hand over within
 * `hours`. tight: a confidential well, so the mud logger doesn't call the rock
 * ahead or a drilling break. lostMud: the well next door lost its mud at
 * `depthFt`. quiet: no kicks.
 */
export interface WellTwist {
  id: 'rush' | 'tight' | 'lostMud' | 'quiet';
  /** Paid at handover if the term is met, dollars. */
  dollars: number;
  /** rush: the clock, game hours from the start of the tour, and what a late handover costs, dollars. */
  hours?: number;
  lateDollars?: number;
  depthFt?: number;
}

export interface WellSpec {
  id: string;
  region: string;
  /** The operator that hired the rig (career wells; the hand-made wells have none). */
  operator?: OperatorId;
  /** The lease and location, as on the sign at the lease road: "06-14". */
  lease?: string;
  /** The template a career well was generated from (src/sim/templates.ts). */
  template?: string;
  rig: RigId;
  bit: BitType;
  tdFt: number;
  /** Surface casing, already set and tested when the tour starts, ft. */
  shoeFt: number;
  /** Where the plan sets more casing on the way down, ft (TD's production casing not counted). */
  casingPoints: number[];
  /** Where the plan says a transition zone may hide (plan v2's "possible transition zone"). */
  possibleTransition?: { topFt: number; baseFt: number };
  /** This well's own temperature gradient, °F per 100 ft, if not the region's (an Ossara template may run hot). */
  tempGradientPer100Ft?: number;
  /** This well's own chance of a real transition zone, if not the region's. */
  transitionChance?: number;
  /** A legend well (docs/rules/LEGENDS.md): hand-made, a fixed forecast, turnkey at the legend fee, never on the regular job board. */
  legend?: boolean;
  /**
   * A helium well (docs/rules/ESKER.md, section 8): its gas layers hold helium
   * and nitrogen, which won't burn and which the gas detector can't see.
   */
  helium?: boolean;
  /** The rig is lent by the operator for this well (the career's loaned triple): a lost well costs Sundog only the insurance excess. */
  loan?: boolean;
  /** The job's special term, if it has one. */
  twist?: WellTwist;
  /** This well's own quiet drilling clock and kill circulation cap, if not the region's (a legend well, docs/rules/LEGENDS.md). */
  quietDrillingScale?: number;
  killCirculationMaxRealMinutes?: number;
  /** The rock is exactly as forecast: no offsets, no transition zone (the guided first tour). */
  truthIsForecast?: boolean;
  /** Where the guided tour's toolpush calls the drilling break and asks for a flow check, ft. */
  guide?: { flowCheckFt: number };
  /**
   * A Relief driller's lesson well (plan v2, Teaching and assists): the one
   * thing it teaches, and how the tour starts so that lesson bites on a short
   * well. startBitPct: the bit that drilled the surface hole goes back in part
   * worn (life left, %). startCuttingsPct: the last crew left a cuttings bed
   * (the hole condition starts that much under 100). Both 0 to 100.
   */
  tutorial?: TutorialSpec;
  startDepthFt: number;
  startMudPpg: number;
  /** The contracts the operator offers on this well, the plan screen's default first (daywork if not set). */
  contracts?: ContractType[];
  /** The operator's daywork budget over par cost, if not economy.json's dayworkBudgetSlack (a share: 0.2 is 20%). */
  budgetSlack?: number;
  start: { month: number; day: number; minute: number };
  /** An offshore well: the water depth, ft (the seabed is the rig's air gap plus this below the rig floor). */
  waterDepthFt?: number;
  /** A Frostbank well: the base of the permafrost, ft TVD (docs/rules/FROSTBANK.md, section 1). */
  permafrostBaseFt?: number;
  /**
   * A Frostbank well: this winter's true ice road, days of the year (section
   * 3). The plan screen shows only the forecast; the truth is drawn with the
   * well, so a save keeps it.
   */
  season?: { openDay: number; softDay: number };
  layers: WellLayer[];
  /**
   * A directional well's planned path (docs/rules/FIREWEED.md, section 2):
   * kickoff, build rate and lateral. Depths in the layers are TVD; tdFt is
   * measured depth. Casing points sit above the kickoff. None: a vertical well.
   */
  path?: PathPlan;
}

export const WELLS: Record<string, WellSpec> = {
  first: firstWell as WellSpec,
  practice: practiceWell as WellSpec,
  // The Relief driller's three lesson wells (WellSpec.tutorial).
  cleanHole: cleanHoleWell as WellSpec,
  bitTrip: bitTripWell as WellSpec,
  losses: lossesWell as WellSpec,
};

// A loaded save brings its own copy of the well (plan v2: a later change to
// a well file never changes a well in progress). While that tour runs, its
// copy wins over the well file of the same id.
const savedWells = new Map<string, WellSpec>();

/** The well's temperature gradient, °F per 100 ft: its own, else its region's. */
export function tempGradientOf(well: WellSpec): number {
  return well.tempGradientPer100Ft ?? (REGIONS[well.region] as RegionSpec).tempGradientPer100Ft;
}

/** Plays a loaded save's tour on its own copy of the well. */
export function useSavedWell(well: WellSpec): void {
  savedWells.clear();
  savedWells.set(well.id, well);
}

/** Runs something that may load another save's well, then puts the well being played back. */
export function keepingWells<T>(run: () => T): T {
  const before = [...savedWells];
  try {
    return run();
  } finally {
    savedWells.clear();
    for (const [id, well] of before) savedWells.set(id, well);
  }
}

/** Back to the well files (a new tour starts). */
export function forgetSavedWells(): void {
  savedWells.clear();
}

/** The well a tour runs on: a loaded save's copy, else the well file. */
export function wellById(id: string): WellSpec | undefined {
  return savedWells.get(id) ?? WELLS[id];
}

/**
 * Whether fluid can flow from a layer into the hole. A lateral's target shale
 * is fractured (that is why it is the target), so it gives gas and can kick
 * like permeable rock (docs/rules/FIREWEED.md).
 */
export function canFlow(layer: WellLayer): boolean {
  return (ROCKS[layer.rock]?.permeable === true || layer.target === true) && layer.cPerm > 0;
}

/** A well layer as the pressure model reads it. */
export function toPressureLayer(layer: WellLayer): Layer {
  const permeable = canFlow(layer);
  return {
    topFt: layer.topFt,
    baseFt: layer.baseFt,
    porePpg: layer.porePpg,
    fracPpg: layer.fracPpg,
    permeable,
    cPerm: permeable ? layer.cPerm : 0,
    cLoss: layer.cLoss ?? ROCKS[layer.rock].cLoss,
  };
}

/**
 * The planned TVD at a measured depth, ft: the same on a vertical well, the
 * well path's on a directional one (layers, pressures and the plan screen
 * go by TVD; hole length, time and strokes by MD).
 */
export function tvdOfMd(well: WellSpec, md: number): number {
  return well.path ? plannedTvdAt(well.path, md) : md;
}

/** The deepest planned TVD of a well: TD's TVD (TD itself on a vertical well). */
export function deepestTvd(well: WellSpec): number {
  return tvdOfMd(well, well.tdFt);
}

/** A super-deep well (docs/rules/OSSARA.md, section 11): wells.json superDeepFt or more of rock over TD's TVD (deep water isn't rock). */
export function isSuperDeep(well: WellSpec): boolean {
  return deepestTvd(well) - (well.waterDepthFt ?? 0) >= wellsTuning.superDeepFt;
}

/**
 * What the job board and the plan screen call a well out of the ordinary, as
 * the ending of its string key: super-deep, in ultra-deep water
 * (wells.json ultraDeepWaterFt; docs/rules/GREYBANKS.md, section 12), or helium.
 */
export function wellKind(well: WellSpec): 'Deep' | 'UltraDeep' | 'Helium' | '' {
  if (isSuperDeep(well)) return 'Deep';
  if ((well.waterDepthFt ?? 0) >= wellsTuning.ultraDeepWaterFt) return 'UltraDeep';
  return well.helium ? 'Helium' : '';
}

/**
 * How deep a depth chart of the well draws, ft TVD: TD on a vertical well;
 * on a directional well the deeper of TD's TVD and the target layer's base,
 * so the whole target shows under the lateral.
 */
export function chartDepthFt(well: WellSpec): number {
  if (!well.path) return well.tdFt;
  const target = well.layers.find((l) => l.target);
  return Math.max(deepestTvd(well), target?.baseFt ?? 0);
}

/** The layer at a depth (the deepest one if the depth is past the last). */
export function layerAt(well: WellSpec, depthFt: number): WellLayer {
  for (const layer of well.layers) {
    if (depthFt < layer.baseFt) return layer;
  }
  const last = well.layers[well.layers.length - 1];
  if (!last) throw new Error(`Well ${well.id} has no layers`);
  return last;
}
