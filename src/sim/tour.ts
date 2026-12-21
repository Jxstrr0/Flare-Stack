// One tour on one well: the sim the cab screen drives.
//
// The whole tour lives in one plain object (TourState) that can be saved as
// JSON and loaded again: no classes, no functions, the random streams kept as
// numbers. `step` moves it forward by some game seconds using the driller's
// fader settings; `act` presses a button. Screens read `state.live` and never
// change the state themselves.
//
// What is in the hole is plan v2's fluid column (column.ts): mud, kill mud
// and kick fluid moving down the string and up the annulus. Pressures,
// kicks, losses, the pit and the shut-in all come from it. Shut in, the well
// is closed and fluid only leaves through the choke.
//
// The well file is the forecast; the sim drills the truth (truth.ts), drawn
// from the seed when the tour starts. The screens show the forecast window,
// and the truth shows through as kicks, gas and drilling breaks. Casing is
// run at the plan's casing points, and a leak-off test after drilling out
// measures what the new shoe really holds. Once a shut-in settles, the
// kill sheet is filled in and the kill is coached (kill.ts).
//
// Pure: no DOM, no clock, no Math.random.

import alarmTuning from '../data/tuning/alarms.json';
import casingTuning from '../data/tuning/casing.json';
import drill from '../data/tuning/drilling.json';
import reportTuning from '../data/tuning/report.json';
import seaTuning from '../data/tuning/sea.json';
import wellTuning from '../data/tuning/well.json';
import {
  canFlow,
  REGIONS,
  RIGS,
  wellById,
  layerAt,
  tempGradientOf,
  toPressureLayer,
  type BitType,
  type FormationFluid,
  type RegionSpec,
  type RigSpec,
  type RockType,
  type WellSpec,
} from './data';
import {
  addAtBottom,
  addAtDepth,
  annulusLayout,
  cutAtBottom,
  annulusPsiAt,
  averagePpg,
  annulusCapacityBbl,
  createColumn,
  annulusBblBetween,
  deepen,
  expandGas,
  fluidLevelFt,
  gasBbl,
  influx as influxSlug,
  kickFluidBbl,
  loseAt,
  migrate,
  overflowTop,
  pump,
  solveClosedWell,
  stringCapacityBbl,
  stringHydrostaticPsi,
  takeTop,
  type Column,
  type Geometry,
  type Slug,
} from './column';
import { chokeLineFrictionPsi, killRateShare, mudlineFt, riserAnnulusBblPerFt } from './offshore';
import {
  chillFriction,
  chokeWithPlug,
  injectGlycol,
  newArcticTour,
  setChill,
  strand,
  thawCleaningFactor,
  updateArctic,
  updateChoke,
  updateGel,
  updateGround,
  type ArcticTour,
} from './arctictour';
import { thawCementFactor } from './arctic';
import { beginDisconnect, disconnected, disconnectOffered, divert, isolateRiser, newRiser, reconnectRiser, riserShape, updateRiser, type RiserState } from './riser';
import {
  annularVelocityFtMin,
  annulusBbl,
  bitEdge,
  type BitEdge,
  bitWearPct,
  clamp,
  isBitBouncing,
  formationRate,
  ropFtPerHr,
  type HoleGeometry,
} from './drilling';
import { lamps } from './alarms';
import { callThresholds, influxScale, killCoaching } from './assists';
import type { Assists } from './assists';
import { NO_ASSISTS } from './assists';
import { bounceFactor, casingRunFactor, hasKit, kitUpkeepPerDay, livePit, mpdHoldPsi, mudDriftPpgPer1000Ft, rigWithKit, tripFactor, type KitItem } from './kit';
import { callFactor, connectionFactor, feelBitFactor, keenConnectionFactor, sharpReadFactor, steadyCallFactor, wageDollarsPerDay } from './crewskill';
import {
  airTempF,
  crewTroubles,
  crewWork,
  jobDone,
  drawWeather,
  linesFrozen,
  newCrew,
  newFreeze,
  PACES,
  startSteaming,
  stoppedWork,
  updateFreeze,
  updateWeather,
  type CrewState,
  type CrewTrait,
  type FreezeState,
  type Pace,
  type WeatherState,
} from './crew';
import { firstSourFt, h2sStopped, newH2s, startTreating, updateH2s, type H2sState } from './h2s';
import { fishSeconds, jarChance, newStuck, rollSticking, sidetrackSeconds, type StuckState } from './stuck';
import tripTuning from '../data/tuning/trip.json';
import stuckTuning from '../data/tuning/stuck.json';
import { newSalt, saltDragPct, tightOnConnection, updateSalt, washoutCementFactor, washoutFlowFactor, type SaltState } from './salt';
import { hotGelScale, mwdLimitF, newHeat, stepBottomF, updateCrewHeat, updateMwd, type HeatState } from './heat';
import heatTuning from '../data/tuning/heat.json';
import upgrades from '../data/upgrades.json';
import {
  advanceKill,
  checkSheet,
  kickGrade,
  makeKillSheet,
  scheduleTargetPsi,
  slowRateDue,
  slowRateGpm,
  startKill,
  takeSlowRate,
  SHEET_LINES,
  type Kill,
  type KillEvent,
  type KillSheet,
  type KickRecord,
  type SheetEntries,
  type SheetMarks,
  type SlowRate,
} from './kill';
import { bitFor, defaultChoices, holeInFor, makePlan, rigHourDollars, startMudOf, type TourPlan } from './plan';
import { createRadio, say, type RadioLog } from './radio';
import {
  blockKlb,
  brakeStep,
  connectionMotion,
  bhaFt,
  buoyancyFactor,
  collarLbPerFt,
  freeWeightKlb,
  tubeLbPerFt,
  hookLoadKlb,
  overloaded,
  overloadWearPct,
  pickedUp,
  stretchKlbPerFt,
  type StringMotion,
  type StringState,
} from './hookload';
import { drawEerie, updateEerie, type Eerie } from './eerie';
import { createStreams, loadStreams, saveStreams, type Rng, type RngStreams, type RngStreamsState } from './rng';
import { casingMayStart, craneLift, drillingOnHold, heaveNowFt, mudAboard, newSeaTour, type SeaTour, updateSea, wellTempF } from './seatour';
import { swabPpg, tripSwingPsi, type PullConditions } from './trip';
import { heaveWearFactor, surgeAmplitudePsi, surgeAt, wobSwingKlb } from './sea';
import {
  bitLayerTvd,
  bitRpm,
  createPath,
  curveSlideFt,
  lateralCall,
  sensorOffsetFt,
  landingMdFt,
  drillPath,
  frictionKlb,
  mdAtTvd,
  minAnnularVelocity,
  needsRotationToClean,
  openFtBetween,
  pathTuning,
  profileOf,
  setSliding,
  stringLoads,
  torqueKftLb,
  tvdAt,
  wobLossKlb,
  type PathState,
  type Profile,
  type Toolface,
  type Zone,
} from './path';
import { drawTruth, trueLayerAt, withShoe, type TrueLayer, type Truth } from './truth';
import {
  annularLossPsi,
  annulusCapacityBblPerFt,
  bitLossPsi,
  chokeGpm,
  differentialStickingRisk,
  killMudPpg,
  maaspPsi,
  pipeCapacityBblPerFt,
  readOpenHole,
  stringLossPsi,
  strokesFor,
  type Layer,
  type OpenHoleReading,
} from './well';

/**
 * A margin reading when there's nothing to measure against (no open
 * permeable rock, say). A plain big number rather than Infinity, because
 * Infinity doesn't survive a JSON save.
 */
export const NO_MARGIN = 99;

/** Bump when the shape of TourState changes, and add a migration. */
export const TOUR_STATE_VERSION = 29; // 3: the fluid column (plan v2). 4: forecast and truth, casing points, shoe tests. 5: kill sheet and kills. 6: the well plan (contract, bit, casing points, par, rate, budget). 7: the depth log for the report's drilling curve. 8: the rig's kit, the assists, gas readings and auto flow checks. 9: the crew (incidents, stop-work), freeze-ups, the weather, shallow water flows. 10: the string under the brake (bit off bottom, weight on bit) and the hook load. 11: sour gas (H2S: the reading, scavenger, breathing air, the stop). 12: directional wells (the path as drilled, sliding, the top drive stall, the steer stream). 13: the crew's stars (tour.crew.stars), and the career's pad and crew. 14: salt (tour.salt), heat and the MWD (tour.heat), and the plan's mud system (plan.mud). 15: the sea offshore (tour.sea, the sea stream, the well's water depth). 16: stuck pipe (tour.stuck, the stuck stream). 17: the semi's riser and subsea BOP (tour.riser). 18: the Arctic winter rig (tour.arctic: the season clock, the cold, permafrost, the chiller, hydrate plugs, gelled mud). 19: the Rig manager's fleet (career.rigUid, nextRigUid, fleet, callout) and call-outs (tour.chair). 20: rig names and paint (career.looks; the tour itself is unchanged). 21: the legend wells, the finale, the named hands and spring breakup (career.legends, finaleSeen, hands, waitedBreakup), and the hands' traits on the tour (tour.crew.traits). 22: practice runs of a lost career well (tour.practice). 23: the company, training yard and sponsorships (career.company; the tour itself is unchanged). 24: the plan's mud weight per section (plan.mudPpg; left out means the plan's own). 25: the crew's pace (tour.crew.pace, replacing crew.fast), and the career's clean-well streak and the reputation it can win back (career.safety.cleanStreak, repToWin). 26: super-deep wells' hot-gelled mud (tour.heat.offSeconds, heat.gel). 27: kicks nobody shut in (kicks[].ignored). 28: the job a shut-in stopped (shutIn.job) and the pit count's low and flow back (pit.lowBbl, lowAt, flowingHardSeconds). 29: the plan's bit for each section (plan.bits; left out means one kind all the way)

/** What the rig is doing. */
export type Mode =
  | 'drilling' // faders in charge (on or off bottom)
  | 'connection' // adding a stand: pumps and rotary off
  | 'flowCheck' // pumps off, watching the well for flow
  | 'shutIn' // BOP closed
  | 'trip' // pulling out for a new bit and running back in
  | 'casingPoint' // at a planned casing point, waiting to run casing
  | 'casing' // the crew is running and cementing casing
  | 'leakOff' // testing the new shoe
  | 'td' // at total depth, waiting to run casing
  | 'done' // casing run, well handed over
  | 'lost'; // a blowout: the crew is off the rig and the well is gone

/** How a well was lost. */
export type LostReason = 'bop' | 'openFlow' | 'underground';

/** The driller's fader settings, in real units. */
export interface Inputs {
  wobKlb: number;
  rpm: number;
  gpm: number;
  mudTargetPpg: number;
  /** Choke opening, 0 (closed) to 1 (open). Only matters when shut in. */
  chokeOpen: number;
  /**
   * The brake handle, 0 (set) to 1 (fully off), when the brake is in charge
   * of weight on bit (the landscape cab). Left out, wobKlb sets the weight
   * straight, as the portrait fader does (src/sim/hookload.ts).
   */
  brakeRelease?: number;
  /**
   * The driller fills in the kill sheet (Senior driller and up, without the
   * Kill coach assist; src/game/session.ts decides). The toolpush hands the
   * sheet over instead of reading out the kill mud. Left out, the toolpush
   * fills it in, as at Relief driller and Driller.
   */
  sheetYours?: boolean;
  /**
   * The Toolface switch on a directional well: which way a slide steers
   * (high side builds angle, low side drops it). Left out, it stays as it was.
   */
  toolface?: Toolface;
  /**
   * The crew's pace (pause card): careful, steady or push (safety.json pace).
   * Left out, it stays as it was.
   */
  pace?: Pace;
}

/** The deepest casing shoe. */
export interface Shoe {
  ft: number;
  /** What the shoe really holds, as a mud weight, ppg (hidden until the leak-off test). */
  strengthPpg: number;
  /** What the leak-off test measured, ppg, or null before the test. */
  testedPpg: number | null;
  /** The forecast fracture pressure at the shoe, ppg (MAASP uses it until the test). */
  forecastPpg: number;
  poorCement: boolean;
  /** Pushed past what it holds: it now holds less and takes mud more easily. */
  broken: boolean;
  /** How much a shallow water flow has washed out the cement, ppg (rules page, section 3). */
  washedPpg?: number;
}

/** A button on the action bar. */
export type Action = 'flowCheck' | 'shutIn' | 'openUp' | 'bitTrip' | 'runCasing' | 'steamLines' | 'treatMud' | 'toolface' | 'slide' | 'jar' | 'fish' | 'divert' | 'disconnect' | 'chill' | 'glycol';

/** Gas on its way up to the shakers. */
interface GasParcel {
  units: number;
  outAtBbl: number;
}

/** Readings worked out on the last step, for the screens. */
export interface Live {
  /** Fader values after the rig state overrides them (pumps off on a connection...). */
  wobKlb: number;
  rpm: number;
  gpm: number;
  ropFtHr: number;
  ecdPpg: number;
  /** Pressure in the hole as a ppg equivalent, including choke back-pressure. */
  wellborePpg: number;
  /** The drillpipe gauge, psi (pump pressure, or SIDPP shut in). Lags choke moves a little. */
  sppPsi: number;
  /** Bottomhole pressure, psi. */
  bhpPsi: number;
  influxBblMin: number;
  lossBblMin: number;
  /** What is coming out of the well at the surface, bbl/min (flowline, or the choke shut in). */
  flowOutBblMin: number;
  /** Returns compared with pump rate, percent (100 = even). */
  returnsPct: number;
  /** Kick fluid (gas, oil, water) in the annulus, bbl. */
  kickInHoleBbl: number;
  /** Gas in the annulus at its present size, bbl. */
  gasInHoleBbl: number;
  /** Depth of the mud level in the annulus, ft (0 when full). */
  fluidLevelFt: number;
  /** Average mud weight in the annulus, ppg (the mud out, as against the pit's mud in). */
  annulusPpg: number;
  /** Gap between the hole pressure and the weakest fracture pressure, ppg. */
  fracMarginPpg: number;
  /** Gap between the hole pressure and the highest open pore pressure, ppg. */
  poreMarginPpg: number;
  /** Annulus mud weight minus the highest open pore pressure, ppg (the pumps-off margin). */
  staticMarginPpg: number;
  temperatureF: number;
  /** Air temperature on the rig floor, °F (what freezes the lines). */
  airTempF: number;
  dragPct: number;
  rock: RockType;
  bitBouncing: boolean;
  stickingRisk: boolean;
  /** Shut-in pressures, psi (0 when not shut in). */
  sidppPsi: number;
  sicpPsi: number;
  /** Shut-in pressures have settled and can be read. */
  shutInSettled: boolean;
  killMudPpg: number;
  /** Pressure on the casing at surface, psi (the shut-in casing pressure; 0 when open). */
  casingPsi: number;
  /** The most casing pressure the shoe can take with this mud, psi (from the leak-off test once run). */
  maaspPsi: number;
  /** Depth of the deepest casing shoe, ft. */
  shoeFt: number;
  /**
   * The forecast mud window for the open hole, ppg: the highest forecast pore
   * pressure of the open sands, and the weakest forecast fracture pressure
   * (the shoe's leak-off result once tested). null where there's nothing to
   * read. This is what the player was told, not the truth.
   */
  windowPorePpg: number | null;
  windowFracPpg: number | null;
  /** Pump strokes a minute. */
  spm: number;
  /** The weight indicator: everything hanging from the block, klb (src/sim/hookload.ts). */
  hookLoadKlb: number;
  /** The block plus the string's weight in mud, klb: what the indicator reads off bottom and turning. */
  offBottomKlb: number;
  /** Height of the bit above the bottom of the hole, ft. */
  bitOffBottomFt: number;
  /** The drillpipe pressure the kill schedule wants now, psi (null when no kill is on). */
  killTargetPsi: number | null;
  /** Strokes pumped in this kill circulation. */
  killStrokes: number;
  /** The bit's true vertical depth, ft (the measured depth on a vertical well). */
  tvdFt: number;
  /** The bit's inclination, degrees from vertical (0 on a vertical well). */
  incDeg: number;
  /** Weight reaching the bit, klb: the weight set less what drag holds back (docs/rules/FIREWEED.md section 5). */
  bitWobKlb: number;
  /** Friction holding the string back along the hole, klb (0 on a vertical well). */
  frictionKlb: number;
  /** Surface torque while rotating, kft-lb. */
  torqueKftLb: number;
  /** Sliding: the rotary at zero while the motor drills (directional wells). */
  sliding: boolean;
}

export interface TourState {
  version: number;
  seed: string;
  wellId: string;
  /** The plan the well was spudded on (plan.ts): contract, bit, casing points, par and pay. */
  plan: TourPlan;
  /** The kit on the rig for this well (src/sim/kit.ts): what the career owns, or the free-play rig's. */
  kit: KitItem[];
  /** The assists that are on now (src/sim/assists.ts). */
  assists: Assists;
  /** Any assist was on at some point: the well carries the "Assisted" mark. */
  assistedEver: boolean;
  /**
   * A practice run of a lost career well (src/game/session.ts retryWell): the
   * same well and rock, but nothing is paid into the career. Save version 22.
   */
  practice: boolean;
  /** The crew: incidents this tour, a crew member down, a lost-time stop (src/sim/crew.ts). */
  crew: CrewState;
  /** Ice in the lines and steaming (freeze-ups). */
  freeze: FreezeState;
  /** Sour gas (docs/rules/COLDSPRING.md, section 3): src/sim/h2s.ts. */
  h2s: H2sState;
  /** Today's weather offset (the air the sim feels). */
  weather: WeatherState;
  /** Formation water on its way up in the mud, to cut the pits when it gets there (shallow water flows). */
  water: { parcels: { bbl: number; outAtBbl: number }[] };
  /** The sea and any weather wait, offshore (docs/rules/GREYBANKS.md, sections 3 and 4; src/sim/seatour.ts). Null on land. */
  sea: SeaTour | null;
  /** The semi-submersible's riser and subsea BOP (docs/rules/GREYBANKS.md, section 6; src/sim/riser.ts). Null on every other rig. */
  riser: RiserState | null;
  /** The Arctic winter rig on Frostbank (docs/rules/FROSTBANK.md; src/sim/arctictour.ts). Null on every other rig. */
  arctic: ArcticTour | null;
  /**
   * A Rig manager's call-out (docs/rules/GREYBANKS.md, section 9): the player
   * took the chair on fleet rig `uid` for a kick. The well goes back to that
   * rig's crew once the kick is killed. Null on every other tour.
   */
  chair: { uid: number } | null;
  rng: RngStreamsState;
  /** Game seconds since the tour started. */
  seconds: number;
  /**
   * Depth against time for the well report's drilling curve: a point every
   * report.json logMinutes and one when the well ends. Whole seconds and ft.
   */
  log: { seconds: number[]; depthFt: number[] };
  mode: Mode;
  /** Seconds left in a timed mode (connection, flow check, trip). */
  modeSecondsLeft: number;

  holeDepthFt: number;
  nextConnectionFt: number;
  /** Index of the layer the bit last drilled, for "into the sand" calls. */
  layerIndex: number;
  /** Highest layer index the mud logger has already warned about. */
  warnedLayer: number;

  bit: { type: BitType; lifePct: number; ftDrilled: number; count: number };
  /** The mud in the pits (what the pumps take) and what the hopper is mixing it toward. */
  mud: { ppg: number; targetPpg: number };
  hole: { cuttingsPct: number; swellPct: number };
  /** Open salt closing in and washing out (docs/rules/OSSARA.md, section 3). */
  salt: SaltState;
  /** Stuck pipe: the string held in the hole, jarring, fishing, a sidetrack (docs/SIM.md, Stuck pipe). */
  stuck: StuckState;
  /** The bottom of the hole's temperature, the MWD tool and the crew's heat rule (section 4). */
  heat: HeatState;
  /**
   * A directional well's path as drilled (docs/rules/FIREWEED.md): the bit's
   * inclination and TVD, the surveys, sliding, the in-zone footage. Null on a
   * vertical well, where TVD is the measured depth.
   */
  path: PathState | null;
  /** The top drive stalled on too much torque: the rotary is stopped until the weight comes off. */
  stalled: boolean;

  /** The well as it really is: the forecast plus the seed's offsets, drawn once at the start. */
  truth: Truth;
  /** An eerie moment this well may bring (src/sim/eerie.ts); left out when it has none. */
  eerie?: Eerie;
  /** The deepest casing shoe. */
  shoe: Shoe;
  /** Where the bit sits and the weight on it (the brake's state; the fader sets it straight). */
  string: StringState;
  /** The next planned casing point (index into the well file's list), and whether its job is paid for. */
  casing: { next: number; paid: boolean };

  /** What is in the hole: the string and the annulus, slug by slug. */
  column: Column;
  /** Pressure held at the surface with the BOP shut (the casing gauge), psi. */
  surfacePsi: number;
  /** The drillpipe gauge as it reads, psi (follows the true pressure a little late). */
  dpPsi: number;

  /**
   * The pit, bbl. gainBbl is the true gain (+) or loss (-) since the tour
   * started; shownBbl is what the gauge last read. The rest are totals.
   */
  pit: {
    gainBbl: number;
    shownBbl: number;
    nextReadAt: number;
    influxBbl: number;
    lossBbl: number;
    ventedBbl: number;
    /** influxBbl when the well was last opened up (or the tour began): the kick size counts from here. */
    kickBaseBbl: number;
    /** The lowest gainBbl since the count was last zeroed, and when it last fell (or the pumps last stopped): cured losses are zeroed from here. */
    lowBbl: number;
    lowAt: number;
    /** Seconds in a row that the well has given back well over what the pumps put in. */
    flowingHardSeconds: number;
  };
  /**
   * Gas at the shakers, units. Background wanders; creep is background gas
   * from rock the mud only just holds; arrived is kick and connection gas.
   */
  gas: {
    backgroundUnits: number;
    creepUnits: number;
    arrivedUnits: number;
    parcels: GasParcel[];
    nextWanderAt: number;
    /** What the gas readout shows: live with a gas detector, else the mud hand's last reading. */
    shownUnits: number;
    nextReadAt: number;
  };
  /** Total mud pumped this tour, bbl (times connection gas). */
  circulatedBbl: number;

  /**
   * The present shut-in: when it started, the kick size at that moment, and
   * whether the pressures have settled and been read out.
   */
  shutIn: {
    startedAt: number;
    sizeBbl: number;
    announced: boolean;
    settledSeconds: number;
    lastDpPsi: number;
    stillSeconds: number;
    /** The connection or bit trip the shut-in stopped, which the crew finishes once the well is open again. */
    job: null | { mode: 'connection' | 'trip'; secondsLeft: number };
  };
  /** The last slow circulating rate the crew took. */
  scr: SlowRate;
  /** The kill sheet for the latest kick (kept after the kill for the report). */
  killSheet: KillSheet | null;
  /** The kill under way, if any. */
  kill: Kill | null;
  /** Every kick this tour, for the kick report and scoring. */
  kicks: KickRecord[];
  /** Mud gone into broken-down rock while the well kicks, bbl (an underground blowout builds). */
  undergroundBbl: number;
  lost: null | { reason: LostReason; atSeconds: number };
  /** thenConnection: an automatic flow check (the Auto flow check assist) before a connection. */
  flowCheck: { sawFlow: boolean; thenConnection: boolean };
  /** Seconds the pipe has sat without turning. */
  stillSeconds: number;
  /** Rolling average drilling rate (ft/hr) for spotting a drilling break. */
  ropAvgFtHr: number;

  money: { rig: number; bits: number; mud: number; casing: number };
  stats: { maxGainBbl: number; shutIns: number; tdAtSeconds: number | null; maxCasingPsi: number };

  radio: RadioLog;
  live: Live;
}

/**
 * The free-play rig (the guided first well, the practice well and the
 * tutorials): pit sensors and a gas detector, so readings are live as they
 * always were. A career rig carries what Sundog has bought.
 */
export const FREE_PLAY_KIT: readonly KitItem[] = Object.freeze([
  { id: 'pvt', secondHand: false },
  { id: 'gasDetector', secondHand: false },
]);

/** The tour's rig with its kit (connection time, pump range). */
export function rigOf(state: TourState): RigSpec {
  const rig = rigWithKit(getWell(state.wellId).rig, state.kit);
  const stars = state.crew.stars;
  // The heat rule: water breaks make connections longer (docs/rules/OSSARA.md, section 4).
  const hot = state.heat.crewHot ? heatTuning.crewConnectionFactor : 1;
  // Mitch's keen hands (docs/rules/CREW.md, section 1).
  const keen = keenConnectionFactor(state.crew.traits);
  if (stars === 3 && hot === 1 && keen === 1) return rig;
  // The crew's skill: quicker (or slower) connections, and its wages on the day rate.
  return { ...rig, connectionMinutes: rig.connectionMinutes * connectionFactor(stars) * hot * keen, dayRate: rig.dayRate + wageDollarsPerDay(stars) };
}

/**
 * Starts a tour on a well. The seed makes every random choice repeatable.
 * The plan (from the plan screen) sets the bit, the casing points and the
 * contract; without one the tour takes the well file's own plan.
 */
export function createTour(wellId: string, seed: string, plan?: TourPlan, kit: readonly KitItem[] = FREE_PLAY_KIT, crewStars = 3, traits: readonly CrewTrait[] = []): TourState {
  const well = getWell(wellId);
  const planned = plan ?? makePlan(well, defaultChoices(well));
  // The mud in the hole at spud: the plan's pick for the first section, or
  // the well's own; weighting it up past the well's mud is paid for at spud.
  const startMud = startMudOf(well, planned);
  const streams = createStreams(`${wellId}:${seed}`);
  const g = drill.gas;
  const rig = rigWithKit(well.rig, kit);
  // The truth is drawn first, from its own stream, so it never depends on play.
  const truth = drawTruth(well, regionOf(well), streams.rock);
  const weather = drawWeather(well, regionOf(well), 0, streams.weather);
  // The surface casing was set and tested before the tour.
  const surface = trueLayerAt(truth.layers, well.shoeFt).fracPpg;
  const shoe: Shoe = {
    ft: well.shoeFt,
    strengthPpg: surface,
    testedPpg: surface,
    forecastPpg: layerAt(well, well.shoeFt).fracPpg,
    poorCement: false,
    broken: false,
    washedPpg: 0,
  };
  const eerie = drawEerie(well, `${wellId}:${seed}`);
  const state: TourState = {
    version: TOUR_STATE_VERSION,
    seed,
    wellId,
    plan: planned,
    kit: kit.map((k) => ({ ...k })),
    assists: { ...NO_ASSISTS },
    assistedEver: false,
    practice: false,
    crew: newCrew(crewStars, traits),
    freeze: newFreeze(),
    h2s: newH2s(),
    weather,
    water: { parcels: [] },
    // Offshore: the sea from its own stream, so the weather never depends on play.
    sea: newSeaTour(well, regionOf(well), streams.sea),
    riser: newRiser(well, rig),
    arctic: newArcticTour(well),
    chair: null,
    rng: saveStreams(streams),
    seconds: 0,
    log: { seconds: [0], depthFt: [Math.round(well.startDepthFt)] },
    mode: 'drilling',
    modeSecondsLeft: 0,
    holeDepthFt: well.startDepthFt,
    nextConnectionFt: well.startDepthFt + rig.standFt,
    layerIndex: layerIndexAt(well, well.startDepthFt),
    warnedLayer: layerIndexAt(well, well.startDepthFt),
    // A lesson well may start on a part-worn bit or a dirty hole (WellSpec.tutorial).
    bit: { type: bitFor(planned, 0), lifePct: well.tutorial?.startBitPct ?? 100, ftDrilled: 0, count: 1 },
    mud: { ppg: startMud, targetPpg: startMud },
    hole: { cuttingsPct: well.tutorial?.startCuttingsPct ?? 0, swellPct: 0 },
    salt: newSalt(),
    stuck: newStuck(),
    heat: newHeat(wellTempF(well, regionOf(well), well.startDepthFt)),
    // The true dip comes from its own stream, so steering never shifts the kicks.
    path: well.path
      ? createPath(well.startDepthFt, well.truthIsForecast ? 0 : streams.steer.range(-pathTuning.dipMaxDeg, pathTuning.dipMaxDeg))
      : null,
    stalled: false,
    truth,
    ...(eerie ? { eerie } : {}),
    shoe,
    string: { offBottomFt: 0, wobKlb: 0 },
    casing: { next: 0, paid: false },
    column: createColumn(geometry(rig, well.startDepthFt, holeInFor(rig, 0, planned.casingPoints), null, riserOf(well, rig)), startMud),
    surfacePsi: 0,
    dpPsi: 0,
    pit: { gainBbl: 0, shownBbl: 0, nextReadAt: drill.pit.readEverySeconds, influxBbl: 0, lossBbl: 0, ventedBbl: 0, kickBaseBbl: 0, lowBbl: 0, lowAt: 0, flowingHardSeconds: 0 },
    gas: {
      backgroundUnits: streams.gas.range(g.backgroundMin, g.backgroundMax),
      creepUnits: 0,
      arrivedUnits: 0,
      parcels: [],
      nextWanderAt: 60,
      shownUnits: 0,
      nextReadAt: 0,
    },
    circulatedBbl: 0,
    shutIn: newShutIn(0, 0, 0),
    scr: takeSlowRate(startMud, well.startDepthFt),
    killSheet: null,
    kill: null,
    kicks: [],
    undergroundBbl: 0,
    lost: null,
    flowCheck: { sawFlow: false, thenConnection: false },
    stillSeconds: 0,
    ropAvgFtHr: 0,
    // An oil-based system is built whole at spud (drilling.json mud.oil).
    money: {
      rig: 0,
      bits: drill.bit.price[planned.bit],
      mud:
        (planned.mud === 'oil' ? drill.mud.activeSystemBbl * drill.mud.oil.systemDollarsPerBbl : 0) +
        Math.max(0, startMud - well.startMudPpg) * drill.mud.activeSystemBbl * drill.mud.weightUpDollarsPerPpgBbl * (planned.mud === 'oil' ? drill.mud.oil.weightUpFactor : 1),
      casing: 0,
    },
    stats: { maxGainBbl: 0, shutIns: 0, tdAtSeconds: null, maxCasingPsi: 0 },
    radio: createRadio(),
    live: emptyLive(well, shoe, startMud),
  };
  state.rng = saveStreams(streams);
  // The toolpush's briefing: where the pay sand is and what it wants. On the
  // guided first tour the lesson needs that sand to kick, so the toolpush
  // asks for the mud to stay as it is instead of weighting up for it.
  const pay = deepestPermeable(well);
  if (pay) {
    say(state.radio, 0, 'toolpush', well.guide ? 'radio.briefingGuided' : 'radio.briefing', 'info', {
      depthFt: pay.topFt,
      ppg: round1(pay.porePpg + 0.2),
    });
  }
  const flagged = well.possibleTransition;
  if (flagged) {
    say(state.radio, 0, 'toolpush', 'radio.transitionFlag', 'info', { topFt: flagged.topFt, baseFt: flagged.baseFt }, 0);
  }
  // A sour well: the toolpush says where the H2S zone is and to treat early.
  const sourFt = firstSourFt(well);
  if (sourFt !== null) say(state.radio, 0, 'toolpush', 'radio.h2sBriefing', 'info', { depthFt: Math.round(sourFt / 100) * 100 }, 0);
  // A helium well: the gas detector won't see it coming (ESKER.md, section 8).
  if (well.helium) say(state.radio, 0, 'toolpush', 'radio.heliumBriefing', 'info', {}, 0);
  // The job's special term, said once at the start.
  const twist = well.twist;
  if (twist) {
    const { id, hours = 0, depthFt = 0 } = twist;
    say(state.radio, 0, id === 'tight' ? 'mudLogger' : 'toolpush', `radio.twist.${id}`, 'info', { hours, depthFt }, 0);
  }
  return state;
}

/** A rush job: the toolpush calls the clock once near the end and once when it runs out. */
function rushClock(state: TourState, well: WellSpec, dt: number): void {
  const hours = well.twist?.hours;
  if (hours === undefined) return;
  const passed = (atHours: number): boolean => state.seconds >= atHours * 3600 && state.seconds - dt < atHours * 3600;
  const left = hours * drill.calls.rushLeftShare;
  if (passed(hours - left)) say(state.radio, state.seconds, 'toolpush', 'radio.twist.rushSoon', 'info', { hours: round1(left) }, 3600);
  if (passed(hours)) say(state.radio, state.seconds, 'toolpush', 'radio.twist.rushLate', 'info', {}, 3600);
}

/**
 * Moves the tour forward by `dtSeconds` of game time (1 or less per call).
 * `jobRate`: how much faster than the well the job in hand runs, on a slowed
 * clock (clock.ts advance).
 */
export function step(state: TourState, inputs: Inputs, dtSeconds: number, jobRate = 1): void {
  if (dtSeconds <= 0 || state.mode === 'done' || state.mode === 'lost') return;
  const well = getWell(state.wellId);
  const rig = rigOf(state);
  const streams = loadStreams(state.rng);
  const dt = Math.min(dtSeconds, 1);
  const minutes = dt / 60;
  state.seconds += dt;
  rushClock(state, well, dt);
  const region = regionOf(well);
  updateWeather(state, well, region, streams.weather);
  // Offshore: the sea moves on; a casing job waiting on weather starts once it drops.
  if (updateSea(state, well, region, streams.sea, dt) && !casingRefused(state)) startCasingJob(state, well, region, streams);
  // The semi's riser: gas past the stack, the storm call, the disconnect.
  if (updateRiser(state, well, region, streams.incident, dt) === 'disconnectNow' && state.mode !== 'shutIn') act(state, 'shutIn');

  // 1. What the rig is actually doing, after the rig state has its say.
  const target = clamp(inputs.mudTargetPpg, rig.mudPpg[0], rig.mudPpg[1]);
  state.mud.targetPpg = target;
  let wob = clamp(inputs.wobKlb, rig.wobKlb[0], rig.wobKlb[1]);
  let rpm = clamp(inputs.rpm, rig.rpm[0], rig.rpm[1]);
  let gpm = clamp(inputs.gpm, rig.gpm[0], rig.gpm[1]);
  if (state.path && inputs.toolface) state.path.toolface = inputs.toolface;
  if (inputs.pace && PACES.includes(inputs.pace)) state.crew.pace = inputs.pace;
  // The crew takes the slide the DD called (the rotary to zero, the toolface
  // he wants) and hands the rotary back after it: the Slide button for one
  // slide, or the "DD slides for you" assist for all of them.
  if (state.path?.call && crewSliding(state)) {
    rpm = 0;
    state.path.toolface = state.path.call.toolface;
  }
  const shut = state.mode === 'shutIn';
  if (shut) {
    // Off bottom, not turning; the pumps may still circulate through the choke.
    wob = 0;
    rpm = 0;
  } else if (state.mode !== 'drilling') {
    wob = 0;
    rpm = 0;
    gpm = 0;
  }
  // A lost-time incident stops the work: off bottom, the pumps as the driller left them.
  if (stoppedWork(state)) {
    wob = 0;
    rpm = 0;
  }
  // A stalled top drive: the rotary stays stopped until the torque comes down.
  if (state.stalled) rpm = 0;
  // Stuck pipe: the string won't turn or go down; the pumps still run.
  if (state.stuck.pipe) {
    wob = 0;
    rpm = 0;
  }
  // Frozen lines: the pumps can't move mud until the crew steams them.
  if (linesFrozen(state)) gpm = 0;
  // The semi waiting on weather: off bottom, the pumps circulating.
  if (drillingOnHold(state)) wob = 0;
  // The riser off in a storm: the string hung off on the rams, no pumps.
  if (disconnected(state)) gpm = 0;
  // The semi's heave (docs/rules/GREYBANKS.md, section 5).
  const heave = heaveNowFt(state, well, region);
  const airF = airTempF(state, well, region);
  updateFreeze(state, well, airF, gpm, minutes);
  // Frostbank: the cold rule, and the ice road going soft (docs/rules/FROSTBANK.md, sections 3 and 6).
  if (updateArctic(state, well, region, airF) === 'stranded') {
    strand(state);
    state.mode = 'done';
    logDepth(state);
    state.rng = saveStreams(streams);
    return;
  }

  // 2. The hopper mixes the pits toward the mud fader's weight.
  mixMud(state, target, rig.pumps, minutes);

  // 3. The pumps push pit mud down the string; the same comes out of the bit.
  // `depth` is measured depth along the hole; `tvd` how far down that is.
  const depth = state.holeDepthFt;
  const tvd = bitTvd(state);
  const geo = geometryNow(state, rig);
  const profile = geo.profile ?? null;
  const col = state.column;
  const pumpedBbl = (gpm / 42) * minutes;
  pump(col, pumpedBbl, state.mud.ppg);
  state.circulatedBbl += pumpedBbl;
  waterArrives(state, region);
  if (shut) runKill(state, pumpedBbl);

  // 4. With the pumps off, gas slips up through the mud by itself.
  if (gpm <= 0) migrate(col, geo, (wellTuning.column.gasMigrationFtPerHour * dt) / 3600);

  // 5. The surface: shut in, fluid only leaves through the choke and the
  // closed well squeezes up; open, whatever no longer fits flows out.
  // On the semi, the string in the slips rides the heave: every swell surges
  // and swabs the bottom of the hole (section 5).
  const surge =
    heave > 0 && state.mode === 'connection'
      ? surgeAt(surgeAmplitudePsi(state.mud.ppg, heave, depth, holeNow(state).holeIn, rig.pipeOdIn), state.seconds)
      : pipeSwingPsi(state, tvd);
  // Frostbank: chilled mud is thicker, and cold-gelled mud pushes on the
  // hole on the first strokes after the pumps were off (FROSTBANK.md, sections 4 and 6).
  // A super-deep well's hot mud gels the same way (OSSARA.md, section 11).
  const hotScale = hotGelScale(wellTempF(well, region, tvd), oilMud(state));
  const gel = updateGel(state, { gpm, maxGpm: rig.gpm[1], pumpedBbl, stringBbl: stringCapacityBbl(geo), depthFt: depth, airF, hotScale, dt });
  const friction = annularLossPsi(averagePpg(col.annulus), gpm, depth) * chillFriction(state) + surge + gel;
  // On the semi, shut in and pumping, the kill comes up the choke line: its
  // friction is on everything below the seabed (rules page, section 6).
  const line = shut && state.riser?.isolated ? geo.riser ?? null : null;
  const clf = line ? chokeLineFrictionPsi(col.annulus[col.annulus.length - 1]?.ppg ?? state.mud.ppg, gpm, line.bottomFt) : 0;
  let out: Slug[];
  let surfacePsi = 0;
  if (shut) {
    // The riser off in a storm: the choke is out of reach, shut.
    // Frostbank: a hydrate plug in the choke closes it down (FROSTBANK.md, section 5).
    const choke = chokeWithPlug(state, disconnected(state) ? 0 : clamp(inputs.chokeOpen, 0, 1));
    const r = solveClosedWell(col, geo, friction + clf, (psi, ppg) => (chokeGpm(psi, ppg, choke) / 42) * minutes);
    surfacePsi = r.surfacePsi;
    out = takeTop(col, r.outBbl);
    expandGas(col, geo, surfacePsi, friction + clf);
  } else {
    // Managed pressure drilling: on a connection or a trip the choke holds
    // back the friction the pumps were giving at the fader's rate, so the
    // bottom of the hole keeps its drilling pressure (upgrades.json mpd).
    const holding = state.mode === 'connection' || state.mode === 'trip';
    const fader = clamp(inputs.gpm, rig.gpm[0], rig.gpm[1]);
    surfacePsi = holding ? mpdHoldPsi(state.kit, annularLossPsi(averagePpg(col.annulus), fader, depth)) : 0;
    expandGas(col, geo, surfacePsi, friction);
    out = overflowTop(col, geo);
  }
  updateChoke(state, shut && out.some((sl) => sl.fluid === 'gas' && sl.bbl > 0), airF, dt);
  state.surfacePsi = surfacePsi;
  const outBbl = takeReturns(state, well, out, pumpedBbl, region);
  const flowingHard = !shut && outBbl - pumpedBbl > drill.calls.flowingHardBblPerMin * minutes;
  state.pit.flowingHardSeconds = flowingHard ? state.pit.flowingHardSeconds + dt : 0;

  // 6. Pressure down the hole, and how each open layer takes it.
  const layout = annulusLayout(col, geo);
  // Choke line friction counts in full from the seabed down (a share of it up the line itself).
  const clfAt = (ft: number): number => (line ? clf * Math.min(1, ft / line.bottomFt) : 0);
  const psiAt = (ft: number): number => annulusPsiAt(layout, ft, surfacePsi + clfAt(ft), friction, depth, profile);
  const bhp = psiAt(depth);
  const layers = shoeLayers(state);
  // The layers are read by TVD; on a directional well each depth meets the
  // hole nearest the bit, and the open feet are counted along the hole.
  const openTvd = deepestOpenTvd(state, profile);
  const psiAtTvd = profile ? (ft: number): number => psiAt(mdAtTvd(profile, ft, depth)) : psiAt;
  const hole = readOpenHole(
    layers,
    state.shoe.ft,
    openTvd,
    psiAtTvd,
    profile ? (top, base) => openFtBetween(profile, top, base, state.shoe.ft, depth) : undefined,
  );

  // 7. Kicks come in at the bottom, as one slug of whichever fluid most of
  // it is (so two zones kicking at once don't make a stack of thin slugs);
  // losses leave at the weak point.
  const kickScale = influxScale(state.assists);
  const influxBbl = hole.influxBblPerMin * kickScale * minutes;
  if (influxBbl > 0) {
    const byFluid: Record<FormationFluid, number> = { gas: 0, oil: 0, water: 0 };
    for (const r of hole.layers) byFluid[(r.layer as TrueLayer).fluid] += r.influxBblPerMin;
    const main = (Object.keys(byFluid) as FormationFluid[]).reduce((a, b) => (byFluid[b] > byFluid[a] ? b : a));
    // Oil or water coming in while pumping mixes into the mud going past
    // (cut mud); gas, or anything with the pumps off, rides as its own slug.
    if (gpm > 0) cutAtBottom(col, influxSlug(main, influxBbl, bhp));
    else addAtBottom(col, influxSlug(main, influxBbl, bhp));
    state.pit.influxBbl += influxBbl;
    // Water mixed into the mud going past rides up with it and cuts the pits
    // when it gets there; with the pumps off it rides up as its own slug.
    const total = byFluid.gas + byFluid.oil + byFluid.water;
    if (gpm > 0 && byFluid.water > 0 && total > 0) {
      // Water that comes up within waterParcelBbl of pumping of the last lot joins it,
      // so a long flow doesn't fill the save with an entry for every second.
      const water = (influxBbl * byFluid.water) / total;
      const outAtBbl = state.circulatedBbl + annulusBbl(depth, holeNow(state));
      const last = state.water.parcels[state.water.parcels.length - 1];
      if (last && outAtBbl - last.outAtBbl < drill.mud.waterParcelBbl) last.bbl += water;
      else state.water.parcels.push({ bbl: water, outAtBbl });
    }
    washOut(state, well, region, hole.layers, kickScale * minutes);
  }
  for (const r of hole.layers) {
    if (r.lossBblPerMin > 0) {
      const lost = loseAt(col, geo, mdAtTvd(profile, r.lossDepthFt, depth), r.lossBblPerMin * minutes);
      state.pit.lossBbl += lost;
      state.money.mud += lost * mudDollarsPerBbl(state);
      // Offshore, the new mud comes aboard from the supply boat.
      mudAboard(state, well, region, lost, streams.incident);
    }
  }
  // Mud pouring into broken rock while the well kicks below it: an
  // underground blowout building.
  if (hole.lossBblPerMin > 0 && hole.influxBblPerMin > 0) state.undergroundBbl += hole.lossBblPerMin * minutes;
  // Mud going into the rock just under the shoe breaks the shoe down.
  const weakBase = state.shoe.ft + wellTuning.losses.weakZoneFt;
  if (!state.shoe.broken && hole.layers.some((r) => r.lossBblPerMin > 0 && r.lossDepthFt <= weakBase)) breakShoe(state, stringPpgOf(col));

  // 8. Drilling. Past the rig's top weight on bit the bit founders: more
  // weight drills no faster (and wears it, in drillAhead).
  // On a directional well a mud motor turns the bit from the flow, so the bit
  // drills with the rotary at zero: that is sliding (docs/rules/FIREWEED.md
  // section 3). Drag holds back some of the weight set: all of it sliding,
  // a little rotating.
  const layerTvd = bitLayerTvd(state.path, depth);
  const here = layerAt(well, layerTvd);
  const rock = here.rock;
  const founder = rig.wobKlb[1];
  const cutting = state.mode === 'drilling' && gpm >= drill.rop.minGpmToDrill;
  const motor = state.path !== null;
  const turning = bitRpm(rpm, gpm, motor);
  const sliding = motor && cutting && rpm <= 0 && !state.stalled && !stoppedWork(state) && !h2sStopped(state);
  if (state.path) setSliding(state.path, sliding, streams.steer.range(-1, 1));
  // The bit feels the true pore pressure: drilling breaks come from the truth.
  const overPsi = bhp - trueLayerAt(state.truth.layers, layerTvd).porePpg * wellTuning.psiPerFtPerPpg * tvd;
  const weights = stringWeights(state, rig, averagePpg(col.annulus), profile);
  const loss = wobLossKlb(weights.frictionKlb, rpm > 0);
  // The heave compensator holds the bit nearly still: what it misses swings
  // the weight on bit either way on the swell's cycle.
  const swing = heave > 0 ? wobSwingKlb(heave) * Math.sin((2 * Math.PI * state.seconds) / seaTuning.heavePeriodS) : 0;
  const atBit = (w: number): number => (w > 0 ? Math.max(0, w - loss + swing) : 0);
  const edgeAt = (w: number): BitEdge => bitEdge(rock, Math.min(atBit(w), founder), rpm, rig);
  const ropAt = (w: number): number =>
    cutting
      ? ropFtPerHr({
          rock,
          bit: state.bit.type,
          wobKlb: Math.min(atBit(w), founder),
          rpm: turning,
          bitLifePct: state.bit.lifePct,
          overbalancePsi: overPsi,
          holePct: holePct(state),
          hard: here.hard,
        })
      : 0;
  const freeKlb = weights.freeKlb;
  // The brake feels the rock's plain rate: with the edges in it, weight past
  // one would run away from a steady handle.
  wob = moveString(state, inputs, wob, { rig, depth, dt, freeKlb, founder, ropAt });
  const bitWob = atBit(wob);
  let rop = 0;
  const depthBefore = state.holeDepthFt;
  if (cutting) {
    const edge = edgeAt(wob);
    rop = ropAt(wob) * edge.rate;
    // Chatter past the rock's edges chips the bit; an autodriller's steady weight takes some of it out.
    const chatter = 1 + (edge.wear - 1) * bounceFactor(state.kit);
    if (rop > 0) drillAhead(state, well, rop, { wob: bitWob, rpm: turning, gpm, founder, sliding, wear: heaveWearFactor(heave) * chatter }, dt);
  }
  const saltDrilledFt = rock === 'salt' ? state.holeDepthFt - depthBefore : 0;
  // Frostbank: the mud thaws open permafrost, and hydrate layers let out gas
  // (FROSTBANK.md, sections 4 and 5). Each lot goes in where it comes out,
  // squeezed to the pressure there.
  const hydrateDrilledFt = here.hydrate ? state.holeDepthFt - depthBefore : 0;
  for (const g of updateGround(state, well, { gpm, minutes, hydrateDrilledFt, psiAt, rng: streams.incident })) {
    const atm = wellTuning.fluids.atmosphericPsi;
    const at = g.atFt === null ? depth : Math.min(g.atFt, depth);
    const psi = psiAt(at);
    const slug = influxSlug('gas', (g.surfaceBbl * atm) / (psi + atm), psi);
    if (g.atFt === null) addAtBottom(col, slug);
    else addAtDepth(col, geometryNow(state, rig), at, slug);
    state.pit.influxBbl += slug.bbl;
  }
  directionalDriller(state, well, { sliding, setKlb: wob, bitKlb: bitWob });
  // Torque while rotating; past the top drive's limit it stalls, and starts
  // again once the torque at the rotary's setting is back under the limit.
  const torque = rpm > 0 || state.stalled ? torqueKftLb({ frictionKlb: weights.frictionKlb, pipeOdIn: rig.pipeOdIn, wobKlb: bitWob, bitIn: holeNow(state).holeIn }) : 0;
  updateStall(state, torque, inputs.rpm > 0 && state.mode === 'drilling', rig);
  // How much faster the rock at the bit drills than the rock drillingBreakLookbackFt
  // above it, with this mud, the same bit and the same weight and rpm.
  const aboveTvd = Math.max(0, layerTvd - drill.drillingBreakLookbackFt);
  const above = layerAt(well, aboveTvd);
  const overAbove = bhp - trueLayerAt(state.truth.layers, aboveTvd).porePpg * wellTuning.psiPerFtPerPpg * tvd;
  const formationJump = formationRate(rock, state.bit.type, overPsi, here.hard) / Math.max(1e-9, formationRate(above.rock, state.bit.type, overAbove, above.hard));
  updateRopAverage(state, rop, dt, formationJump);
  if (state.mode === 'drilling') arrivals(state, well);

  // 9. Hole condition: shale swells in water-based mud; good flow cleans.
  updateHole(state, well, gpm, rpm, minutes);
  // Salt creeps and washes out; the bottom of the hole heats and cools; the crew feels the air.
  updateSaltAndHeat(state, well, { gpm, rpm, minutes, airF, saltDrilledFt });
  // Sliding moves the pipe along the hole, so it isn't sitting still.
  state.stillSeconds = rpm > 0 || (sliding && rop > 0) ? 0 : state.stillSeconds + dt;
  // Stuck pipe: the string can stick; a jar hit, fishing or a sidetrack runs on.
  updateStuck(state, well, hole, gpm, dt, streams.stuck);

  // 10. Gas at the shakers.
  updateGas(state, well, streams, bitMarginPpg(state), dt);
  updateEerie(state, well, dt);

  // 11. The pit gauge and gas readout: live with the kit, else the crew's readings.
  state.stats.maxGainBbl = Math.max(state.stats.maxGainBbl, state.pit.gainBbl);
  zeroCuredLosses(state, gpm);
  readPit(state);
  readGas(state);
  updateH2s(state, well, { gpm, dt });

  // 12. Money: the rig's day rate runs every second, and so does the
  // upkeep of any top-tier kit on it (upgrades.json upkeepPerDay).
  state.money.rig += ((rigHourDollars(rig) + kitUpkeepPerDay(state.kit) / 24) / 3600) * dt;

  // 13. The drillpipe gauge: pump pressure while pumping (friction in the
  // string and across the bit, plus whatever the annulus side holds), the
  // shut-in drillpipe pressure with the pumps off. A choke move reaches it
  // about a second per 1,000 ft late.
  const stringPpg = stringPpgOf(col);
  const bitPpg = col.string[col.string.length - 1]?.ppg ?? stringPpg;
  const dpTrue = Math.max(
    0,
    bhp - stringHydrostaticPsi(col, geo) + stringLossPsi(stringPpg, gpm, depth) + bitLossPsi(bitPpg, gpm),
  );
  const lag = Math.max(1e-6, (depth / 1000) * wellTuning.standpipe.lagSecondsPer1000Ft);
  state.dpPsi += (dpTrue - state.dpPsi) * Math.min(1, dt / lag);
  const settled = updateSettling(state, gpm, dt);

  // 14. Readings for the screens.
  const flowInBblMin = gpm / 42;
  const flowOutBblMin = outBbl / minutes;
  const openPermeable = layers.filter((l) => l.permeable && l.topFt < openTvd && l.baseFt > state.shoe.ft);
  const maxPore = openPermeable.reduce((m, l) => Math.max(m, l.porePpg), 0);
  const annulusPpg = averagePpg(col.annulus);
  const toPpg = wellTuning.psiPerFtPerPpg * tvd;
  const sidpp = shut ? state.dpPsi : 0;
  const casingPsi = shut ? surfacePsi : 0;
  state.stats.maxCasingPsi = Math.max(state.stats.maxCasingPsi, casingPsi);
  const maasp = shoeMaaspPsi(state.shoe, stringPpg);
  const kick = shut ? openKick(state) : undefined;
  if (kick) {
    kick.maxCasingPsi = Math.max(kick.maxCasingPsi, casingPsi);
    kick.maaspPsi = Math.min(kick.maaspPsi, maasp);
  }
  state.live = {
    wobKlb: wob,
    rpm,
    gpm,
    ropFtHr: rop,
    ecdPpg: (bhp - surfacePsi) / toPpg,
    wellborePpg: bhp / toPpg,
    sppPsi: state.dpPsi,
    bhpPsi: bhp,
    influxBblMin: hole.influxBblPerMin * kickScale,
    lossBblMin: hole.lossBblPerMin,
    flowOutBblMin,
    returnsPct: flowInBblMin > 0 ? (100 * flowOutBblMin) / flowInBblMin : 0,
    kickInHoleBbl: kickFluidBbl(col),
    gasInHoleBbl: gasBbl(col),
    fluidLevelFt: fluidLevelFt(col, geo),
    annulusPpg,
    fracMarginPpg: margin(hole.fracMarginPpg),
    poreMarginPpg: openPermeable.length ? margin(hole.poreMarginPpg) : NO_MARGIN,
    staticMarginPpg: openPermeable.length ? annulusPpg - maxPore : NO_MARGIN,
    temperatureF: wellTempF(well, regionOf(well), tvd),
    airTempF: airF,
    dragPct: dragPct(state),
    rock,
    bitBouncing: rop > 0 && isBitBouncing({ rock, bit: state.bit.type, wobKlb: wob, rpm }),
    // The driller's own stillness only: the crew's connections and flow checks keep it moving enough.
    stickingRisk: state.mode === 'drilling' && differentialStickingRisk(hole, state.stillSeconds / 60),
    sidppPsi: sidpp,
    sicpPsi: casingPsi,
    shutInSettled: settled,
    killMudPpg: settled ? killMudPpg(stringPpg, sidpp, tvd) : state.mud.ppg,
    casingPsi,
    maaspPsi: maasp,
    shoeFt: state.shoe.ft,
    ...forecastWindow(well, state.shoe, openTvd),
    spm: strokesFor(gpm / 42),
    hookLoadKlb: hookLoadKlb({
      blockKlb: blockKlb(well.rig),
      freeKlb: stringHangingKlb(state, freeKlb),
      wobKlb: wob,
      dragPct: dragPct(state),
      motion: stringMotion(state, rpm, inputs),
      frictionKlb: state.mode === 'trip' || state.mode === 'connection' ? weights.frictionKlb : 0,
    }),
    offBottomKlb: blockKlb(well.rig) + freeKlb,
    bitOffBottomFt: state.string.offBottomFt,
    killTargetPsi: state.kill && state.killSheet ? scheduleTargetPsi(state.killSheet, state.kill) : null,
    killStrokes: state.kill?.strokes ?? 0,
    tvdFt: tvd,
    incDeg: state.path?.incDeg ?? 0,
    bitWobKlb: bitWob,
    frictionKlb: weights.frictionKlb,
    torqueKftLb: torque,
    sliding,
  };

  // 15. The crew's tasks roll as they go; timed modes run out; a blowout ends the well.
  crewWork(state, well, streams.incident, target, rig.standFt);
  tickMode(state, well, streams, dt * jobRate);
  checkBlowout(state, rig.bopPsi);

  // 16. The crew speaks up when something changes.
  crewCalls(state, inputs.sheetYours === true, inputs.chokeOpen);

  // 17. The report's depth log.
  logDepth(state);

  state.rng = saveStreams(streams);
}

/**
 * Adds a point to the depth log every report.json logMinutes of game time,
 * and always when the well has just ended (handed over or lost), so the
 * report's curve runs to the last foot.
 */
function logDepth(state: TourState): void {
  const log = state.log;
  const last = log.seconds[log.seconds.length - 1];
  const ended = state.mode === 'done' || state.mode === 'lost';
  if (last === undefined || ended || state.seconds - last >= reportTuning.logMinutes * 60) {
    const at = Math.round(state.seconds);
    if (last === at) {
      log.depthFt[log.depthFt.length - 1] = Math.round(state.holeDepthFt);
    } else {
      log.seconds.push(at);
      log.depthFt.push(Math.round(state.holeDepthFt));
    }
  }
}

/** Presses a button on the action bar. Returns false if it can't be done now. */
export function act(state: TourState, action: Action): boolean {
  const well = getWell(state.wellId);
  const t = state.seconds;
  switch (action) {
    case 'toolface':
      // The Toolface switch on a directional well: high side builds, low side drops.
      if (!state.path) return false;
      state.path.toolface = state.path.toolface === 'high' ? 'low' : 'high';
      return true;

    case 'slide':
      // The Slide button: the crew takes the called slide; a second tap takes the rotary back.
      if (!slideDue(state) || !state.path?.call) return false;
      state.path.call.crew = !state.path.call.crew;
      return true;

    case 'flowCheck':
      if (state.mode !== 'drilling') return false;
      state.mode = 'flowCheck';
      state.modeSecondsLeft = drill.flowCheck.minutes * 60;
      state.flowCheck = { sawFlow: false, thenConnection: false };
      say(state.radio, t, 'toolpush', 'radio.flowCheckStart', 'info', {}, 0);
      return true;

    case 'shutIn':
      if (state.mode === 'shutIn' || state.mode === 'done' || state.mode === 'lost') return false;
      // Kick size: what has come in since the well was last opened up.
      state.shutIn = { ...newShutIn(t, state.pit.influxBbl - state.pit.kickBaseBbl, state.dpPsi), job: jobUnderWay(state) };
      state.mode = 'shutIn';
      state.modeSecondsLeft = 0;
      state.kill = null;
      state.stats.shutIns += 1;
      say(state.radio, t, 'floorhand', 'radio.shutIn', 'warn', {}, 0);
      // On the semi the BOP closes at the seabed: the riser is cut off from the hole.
      riserOffHole(state, well, 'isolate');
      return true;

    case 'openUp': {
      if (state.mode !== 'shutIn') return false;
      // The riser is off the stack: nothing to open into until it's back.
      if (disconnected(state)) return false;
      riserOffHole(state, well, 'reconnect');
      const stillLive = !gaugesDead(state);
      const job = state.shutIn.job;
      state.mode = job?.mode ?? restingMode(state, well);
      if (job) state.modeSecondsLeft = job.secondsLeft;
      else state.crew.work = null;
      const kick = openKick(state);
      if (kick) {
        kick.openedAt = t;
        kick.openedLive = stillLive;
      }
      state.kill = null;
      state.pit.kickBaseBbl = state.pit.influxBbl;
      // Opened up dead with the kick out of the hole: the derrickhand zeroes
      // the pit totals, so what the kick left in the pits (water or oil that
      // came up with it) no longer reads as a gain and keeps KICK lit.
      if (!stillLive && state.live.kickInHoleBbl < drill.shutIn.kickInHoleBbl) {
        zeroPit(state, state.pit.gainBbl);
      }
      state.shutIn = newShutIn(t, 0, state.dpPsi);
      say(state.radio, t, 'toolpush', stillLive ? 'radio.openUpLive' : 'radio.openUpDead', stillLive ? 'danger' : 'info', {}, 0);
      // A call-out: the kick is dead and out, so the well goes back to its own crew.
      if (state.chair && !stillLive && state.live.kickInHoleBbl < drill.shutIn.kickInHoleBbl) handBackChair(state);
      return true;
    }

    case 'bitTrip':
      if (state.mode !== 'drilling' && state.mode !== 'td' && state.mode !== 'casingPoint') return false;
      state.mode = 'trip';
      state.modeSecondsLeft = (state.holeDepthFt / 1000) * drill.bit.tripHoursPer1000Ft * tripFactor(state.kit) * 3600;
      pullCall(state, getWell(state.wellId));
      say(state.radio, t, 'toolpush', 'radio.tripStart', 'info', { hours: round1(state.modeSecondsLeft / 3600) }, 0);
      return true;

    case 'steamLines': {
      const streams = loadStreams(state.rng);
      const started = startSteaming(state, well, streams.incident);
      state.rng = saveStreams(streams);
      return started;
    }

    case 'treatMud': {
      // Scavenger for the pits and everything in the hole (string and annulus).
      const geo = geometryNow(state);
      const holeBbl = geo.depthFt * geo.stringBblPerFt + annulusCapacityBbl(geo);
      const streams = loadStreams(state.rng);
      const started = startTreating(state, well, holeBbl, streams.incident);
      state.rng = saveStreams(streams);
      return started;
    }

    case 'jar': {
      // One hit with the jars: it takes a while, then it frees the pipe or it doesn't.
      const pipe = state.stuck.pipe;
      if (!pipe || pipe.jarLeft > 0 || pipe.fishLeft > 0 || state.mode === 'shutIn') return false;
      pipe.jarLeft = stuckTuning.jar.minutes * 60;
      return true;
    }

    case 'fish': {
      // Call it: back off above the stuck point and send for the fishing tools.
      const pipe = state.stuck.pipe;
      if (!pipe || pipe.jarLeft > 0 || pipe.fishLeft > 0 || state.mode === 'shutIn') return false;
      pipe.fishLeft = fishSeconds(pipe.depthFt);
      state.stuck.dollars += stuckTuning.fish.dollars;
      say(state.radio, t, 'toolpush', 'radio.fishStart', 'warn', { hours: Math.round(pipe.fishLeft / 3600) }, 0);
      return true;
    }

    case 'divert':
      return divert(state);

    case 'chill':
      // Frostbank: the Chill switch, on or off (FROSTBANK.md, section 4).
      return setChill(state, well, !state.arctic?.chill);

    case 'glycol': {
      // Frostbank: glycol at the plugged choke (section 5).
      const streams = loadStreams(state.rng);
      const done = injectGlycol(state, well, streams.incident);
      state.rng = saveStreams(streams);
      return done;
    }

    case 'disconnect':
      // The storm call: hang off, shut the BOP and unlatch (it can't be undone).
      if (!disconnectOffered(state)) return false;
      if (state.mode !== 'shutIn') act(state, 'shutIn');
      beginDisconnect(state);
      return true;

    case 'runCasing': {
      if ((state.mode === 'td' || state.mode === 'casingPoint') && casingRefused(state)) return false;
      if (state.mode === 'td') {
        // A call-out drilled through the sand without a kick: back to its crew.
        if (state.chair) {
          handBackChair(state);
          return true;
        }
        // Production casing at TD: the completions crew takes it from here.
        state.mode = 'done';
        logDepth(state);
        say(state.radio, t, 'toolpush', 'radio.handover', 'info', {}, 0);
        return true;
      }
      if (state.mode !== 'casingPoint') return false;
      // Offshore, the casing comes aboard by crane: in too big a sea the crew
      // waits on weather here, and the job starts by itself once it drops.
      if (!casingMayStart(state, well, regionOf(well))) return true;
      const streams = loadStreams(state.rng);
      startCasingJob(state, well, regionOf(well), streams);
      state.rng = saveStreams(streams);
      return true;
    }
  }
}

/**
 * No casing, and no handover, while the well flows: more coming out than the
 * pumps put in (at TD or a casing point they are off), or KICK lit. The
 * toolpush says to shut in first. Returns true if the job is refused.
 */
function casingRefused(state: TourState): boolean {
  const { flowOutBblMin, gpm } = state.live;
  const flowing = flowOutBblMin - gpm / 42 > drill.flowCheck.flowingBblPerMin || lamps(state).kick !== 'off';
  if (flowing) say(state.radio, state.seconds, 'toolpush', 'radio.casingFlowing', 'danger', {}, 0);
  return flowing;
}

/** What the tour has cost so far, dollars. */
export function spent(state: TourState): number {
  return state.money.rig + state.money.bits + state.money.mud + state.money.casing + state.stuck.dollars + (state.riser?.dollars ?? 0) + (state.arctic?.dollars ?? 0);
}

/** The plan's budget minus what's spent, dollars. */
export function budgetLeft(state: TourState): number {
  return state.plan.budget - spent(state);
}

/** The gas readout: live with a gas detector, else the mud hand's last reading. */
export function shownGasUnits(state: TourState): number {
  return hasKit(state.kit, 'gasDetector') ? gasUnits(state) : state.gas.shownUnits;
}

/** Gas at the shakers, units: background, creep and anything arriving. */
export function gasUnits(state: TourState): number {
  return state.gas.backgroundUnits + state.gas.creepUnits + state.gas.arrivedUnits;
}

/** Pit gain (+) or loss (-) right now, bbl, before the gauge's delay. */
export function pitGain(state: TourState): number {
  return state.pit.gainBbl;
}

/** The hole's shape at the bit's depth, from the rig's pipe and hole sizes. */
export function geometryOf(state: TourState): Geometry {
  return geometryNow(state);
}

/** Hole condition, 0 to 100. */
export function holePct(state: TourState): number {
  return clamp(100 - state.hole.cuttingsPct - state.hole.swellPct - state.salt.tightPct, 0, 100);
}

/** Drag, percent over the string's free weight. */
export function dragPct(state: TourState): number {
  const h = drill.hole;
  return h.baseDragPct + h.cuttingsDragPctPer100Ft * state.hole.cuttingsPct + h.dragPerSwellPct * state.hole.swellPct + saltDragPct(state.salt);
}

/**
 * Where the bit is against the rock's sweet spot (drilling.ts bitEdge), or
 * null when it isn't drilling with the rotary turning. For the screens, the
 * sound and the cab shake.
 */
export function edgeNow(state: TourState): BitEdge | null {
  const { ropFtHr, bitWobKlb, rpm, rock } = state.live;
  if (state.mode !== 'drilling' || ropFtHr <= 0 || rpm <= 0) return null;
  const rig = rigOf(state);
  return bitEdge(rock, Math.min(bitWobKlb, rig.wobKlb[1]), rpm, rig);
}

/**
 * Weight on bit for this step. With the brake in charge (inputs.brakeRelease
 * set) the block comes down at the handle's feed and the weight follows the
 * string's stretch (hookload.ts); otherwise the fader sets it straight. Off
 * drilling, or stopped, the crew has picked the bit up off bottom.
 */
function moveString(
  state: TourState,
  inputs: Inputs,
  faderWob: number,
  p: { rig: RigSpec; depth: number; dt: number; freeKlb: number; founder: number; ropAt: (w: number) => number },
): number {
  // Off bottom while drilling is stopped: a lost-time stop, or H2S over the stop line.
  if (state.mode !== 'drilling' || stoppedWork(state) || h2sStopped(state)) {
    state.string = pickedUp();
    return 0;
  }
  if (inputs.brakeRelease === undefined) {
    // The fader: weight on means on bottom; no weight leaves the bit where it was.
    state.string = { offBottomFt: faderWob > 0 ? 0 : state.string.offBottomFt, wobKlb: faderWob };
    return faderWob;
  }
  state.string = brakeStep(state.string, {
    release: inputs.brakeRelease,
    dt: p.dt,
    stiffKlbPerFt: stretchKlbPerFt(p.depth, p.rig),
    freeKlb: p.freeKlb,
    ropFtPerSec: (w) => p.ropAt(w) / 3600,
    founderKlb: p.founder,
  });
  return state.string.wobKlb;
}

/**
 * The string weight hanging from the hook, klb in mud. On a trip it shortens
 * on the way out and grows on the way back in; while casing is run and
 * cemented the bit is out of the hole.
 */
function stringHangingKlb(state: TourState, freeKlb: number): number {
  if (state.mode === 'casing' || state.mode === 'done') return 0;
  if (state.mode !== 'trip') return freeKlb;
  const done = jobDone(state);
  return freeKlb * (done < 0.5 ? 1 - 2 * done : 2 * done - 1);
}

/** What the crew would be pulling the pipe through right now (trip.ts). */
function pullConditions(state: TourState): PullConditions {
  return { ...holeNow(state), mudPpg: averagePpg(state.column.annulus), pace: state.crew.pace, holePct: holePct(state), kit: state.kit };
}

/** Pulling the pipe swabs the hole and running it in surges it (trip.ts), psi on bottom; 0 when it isn't moving. */
function pipeSwingPsi(state: TourState, tvdFt: number): number {
  if (state.stuck.pipe || pumpingOut(state)) return 0;
  if (state.mode === 'trip') return tripSwingPsi(jobDone(state), tvdFt, pullConditions(state));
  // A casing job starts by pulling the string; by the time casing goes in, slowly, it hardly moves the pressure.
  if (state.mode !== 'casing') return 0;
  const out = casingPullShare(state);
  const done = jobDone(state);
  return done < out ? tripSwingPsi((done / out) * 0.5, tvdFt, pullConditions(state)) : 0;
}

/**
 * True for a while after a kick is killed: the crew pumps the pipe out of the
 * hole, so it doesn't swab. Kill mud only just balances the rock, and without
 * this the same trip would swab in kick after kick.
 */
function pumpingOut(state: TourState): boolean {
  const kick = state.kicks.at(-1);
  if (!kick || kick.openedAt === null || kick.openedLive || kick.ignored) return false;
  return state.seconds - kick.openedAt < tripTuning.pumpOutHours * 3600;
}

/** The toolpush's word before the pipe moves: too thin to pull at this pace and what would help, or pumping it out after a kill. */
function pullCall(state: TourState, well: WellSpec): void {
  if (pumpingOut(state)) say(state.radio, state.seconds, 'toolpush', 'radio.tripPumpOut', 'info', {}, 0);
  else if (tripTooThin(state, well)) say(state.radio, state.seconds, 'toolpush', 'radio.tripThin', 'warn', {}, 0);
}

/** The share of a casing job that is pulling the string out first: half of its trip. */
function casingPullShare(state: TourState): number {
  const pull = ((state.holeDepthFt / 1000) * drill.bit.tripHoursPer1000Ft * tripFactor(state.kit)) / 2;
  return pull / casingJobHours(state);
}

/**
 * True when a trip now would pull harder than the mud in the hole can spare,
 * by the forecast (all the toolpush knows): some open rock that can flow has
 * less than the swab in hand.
 */
function tripTooThin(state: TourState, well: WellSpec): boolean {
  if (pumpingOut(state)) return false;
  const pull = pullConditions(state);
  const bit = bitTvd(state);
  const pores = well.layers.filter((l) => canFlow(l) && l.topFt < bit && l.baseFt > state.shoe.ft).map((l) => l.porePpg);
  return pores.length > 0 && pull.mudPpg - swabPpg(pull) < Math.max(...pores);
}

/** What the string is doing, for the weight indicator. */
function stringMotion(state: TourState, rpm: number, inputs: Inputs): StringMotion {
  switch (state.mode) {
    case 'connection':
      return connectionMotion(jobDone(state));
    case 'trip':
      return jobDone(state) < 0.5 ? 'pickUp' : 'slackOff';
    case 'casing':
    case 'done':
    case 'lost':
      return 'slips';
    case 'drilling':
      if (rpm > 0) return 'rotating';
      // Sliding down without turning: the brake letting the block down.
      if (inputs.brakeRelease !== undefined && inputs.brakeRelease > 0) return 'slackOff';
      return 'still';
    default:
      return 'still';
  }
}

/**
 * Puts the player in the chair on a fleet rig's call-out (a tour just made
 * on the call-out's well): its toolpush says what's coming. `kickFt` is the
 * top of the sand the crew is drilling into.
 */
export function takeChair(state: TourState, uid: number, kickFt: number): void {
  state.chair = { uid };
  say(state.radio, state.seconds, 'toolpush', 'radio.chairStart', 'warn', { rig: uid, ft: Math.round(kickFt) }, 0);
}

/** The call-out is over: the kick is killed (or never came) and the rig's own crew drills on. */
function handBackChair(state: TourState): void {
  state.mode = 'done';
  logDepth(state);
  say(state.radio, state.seconds, 'toolpush', 'radio.chairBack', 'info', { rig: state.chair?.uid ?? 0 }, 0);
}

/** Whether the well's gas burns: everywhere but a helium well (ESKER.md, section 8), whose blowout and flare don't light. */
export function burnsGas(state: TourState): boolean {
  return getWell(state.wellId).helium !== true;
}

export function getWell(id: string): WellSpec {
  const well = wellById(id);
  if (!well) throw new Error(`Unknown well ${id}`);
  return well;
}

// ---------------------------------------------------------------------------
// The pieces of a step.

/** The hopper: the pits move toward the target weight, about 0.1 ppg per 10 minutes per pump. */
function mixMud(state: TourState, target: number, pumps: number, minutes: number): void {
  const rate = (drill.mud.mixPpgPer10Min * pumps * minutes) / 10;
  const before = state.mud.ppg;
  const gap = target - before;
  state.mud.ppg = before + clamp(gap, -rate, rate);
  const added = state.mud.ppg - before;
  if (added > 0) state.money.mud += added * drill.mud.activeSystemBbl * drill.mud.weightUpDollarsPerPpgBbl * (oilMud(state) ? drill.mud.oil.weightUpFactor : 1);
}

/** The tour runs oil-based mud (the plan screen's pick). */
export function oilMud(state: TourState): boolean {
  return state.plan.mud === 'oil';
}

/** What a barrel of lost mud costs: oil-based is dearer. */
function mudDollarsPerBbl(state: TourState): number {
  return oilMud(state) ? drill.mud.oil.dollarsPerBbl : drill.mud.dollarsPerBbl;
}

/**
 * What came out at the surface this step: liquid goes back to the pits
 * (the gain is what came out less what was pumped), gas leaves through the
 * shakers or the flare and shows as gas units. Returns the bbl that came out.
 */
function takeReturns(state: TourState, well: WellSpec, out: Slug[], pumpedBbl: number, region: RegionSpec): number {
  const g = drill.gas;
  let total = 0;
  let liquid = 0;
  for (const slug of out) {
    total += slug.bbl;
    if (slug.fluid === 'gas') {
      // Helium and nitrogen don't burn at the flare or show on the gas
      // detector (ESKER.md, section 8).
      if (!well.helium) {
        state.pit.ventedBbl += slug.bbl;
        state.gas.arrivedUnits += (slug.pv / g.kickGasRefPsi) * g.unitsPerKickBbl;
      }
    } else {
      liquid += slug.bbl;
      if (slug.fluid === 'oil') state.gas.arrivedUnits += slug.bbl * g.unitsPerOilBbl;
      if (slug.fluid === 'water') cutPits(state, region, slug.bbl);
    }
  }
  state.pit.gainBbl += liquid - pumpedBbl;
  return total;
}

/**
 * Shut in with the pumps off, the pressures count as settled once the
 * drillpipe gauge has nearly stopped moving for a while. Returns whether
 * they have.
 */
function updateSettling(state: TourState, gpm: number, dt: number): boolean {
  if (state.mode !== 'shutIn' || gpm > 0) {
    state.shutIn.settledSeconds = 0;
    state.shutIn.stillSeconds = 0;
    state.shutIn.lastDpPsi = state.dpPsi;
    return false;
  }
  const s = drill.shutIn;
  const ratePerMin = (Math.abs(state.dpPsi - state.shutIn.lastDpPsi) / dt) * 60;
  state.shutIn.lastDpPsi = state.dpPsi;
  state.shutIn.stillSeconds += dt;
  // With gas in the hole the pressures never stop: migrating gas carries
  // them up by about a mud column's weight per 1,000 ft an hour. The build-up
  // is over once they only climb at about that pace (plan v2: read them once
  // they settle over 2 to 5 game minutes).
  const migratingPsiPerMin =
    state.live.gasInHoleBbl > s.gasInHoleBbl
      ? (wellTuning.psiPerFtPerPpg * state.live.annulusPpg * wellTuning.column.gasMigrationFtPerHour) / 60
      : 0;
  const limit = s.settledPsiPerMin + migratingPsiPerMin * s.migrationAllowance;
  state.shutIn.settledSeconds = ratePerMin < limit ? state.shutIn.settledSeconds + dt : 0;
  return state.shutIn.settledSeconds >= s.settledSeconds || state.shutIn.stillSeconds >= s.maxSettleMinutes * 60;
}

/** A blowout ends the well: too much pressure for the BOP, an open well flowing hard, or an underground blowout. */
function checkBlowout(state: TourState, bopPsi: number): void {
  if (state.mode === 'lost' || state.mode === 'done') return;
  const b = drill.blowout;
  let reason: LostReason | null = null;
  if (state.surfacePsi > bopPsi) reason = 'bop';
  else if (state.mode !== 'shutIn' && state.pit.gainBbl > b.openGainBbl) reason = 'openFlow';
  else if (state.undergroundBbl > b.undergroundLossBbl) reason = 'underground';
  if (!reason) return;
  state.mode = 'lost';
  state.modeSecondsLeft = 0;
  state.lost = { reason, atSeconds: state.seconds };
  say(state.radio, state.seconds, 'toolpush', `radio.lost.${reason}`, 'danger', {}, 0);
}

function drillAhead(
  state: TourState,
  well: WellSpec,
  rop: number,
  c: { wob: number; rpm: number; gpm: number; founder: number; sliding?: boolean; wear?: number },
  dt: number,
): void {
  let stop = Math.min(state.nextConnectionFt, well.tdFt, nextCasingFt(state, well));
  if (state.shoe.testedPpg === null) stop = Math.min(stop, leakOffFt(state));
  const ft = Math.min((rop * dt) / 3600, stop - state.holeDepthFt);
  if (ft <= 0) return;
  const { rock, hard } = layerAt(well, bitLayerTvd(state.path, state.holeDepthFt));
  // A directional well's path moves on with the bit (inclination, TVD, surveys).
  if (state.path) {
    countLateral(state, well, ft);
    slideProgress(state, ft);
    drillPath(state.path, state.holeDepthFt, ft);
  }
  state.holeDepthFt += ft;
  // The new hole and the new pipe fill with mud (the mud hand tops up the pits).
  deepen(state.column, geometryNow(state, RIGS[well.rig]), ft, state.mud.ppg);
  state.bit.ftDrilled += ft;
  state.bit.lifePct = Math.max(
    0,
    state.bit.lifePct -
      bitWearPct({ rock, bit: state.bit.type, wobKlb: c.wob, rpm: c.rpm, feet: ft, bounceScale: bounceFactor(state.kit), hard }) * (c.wear ?? 1) -
      overloadWearPct(c.wob, c.founder, ft),
  );
  // Drilled solids creep the mud weight up (less with better shakers).
  state.mud.ppg += (mudDriftPpgPer1000Ft(state.kit, drill.mud.driftPpgPer1000Ft) * ft) / 1000;
  // Too little flow leaves a cuttings bed behind; the steeper the hole, the
  // more flow it takes (docs/rules/FIREWEED.md section 6). Sliding a steep
  // hole leaves a bed whatever the flow: nothing stirs the low side.
  const inc = state.path?.incDeg ?? 0;
  if (annularVelocityFtMin(c.gpm, holeNow(state)) < cleaningVelocity(state)) {
    state.hole.cuttingsPct += (drill.hole.cuttingsDragPctPer100Ft * ft) / 100;
  }
  if (c.sliding && needsRotationToClean(inc)) {
    state.hole.cuttingsPct += (pathTuning.cleaning.slideBedPctPer100Ft * ft) / 100;
  }

  // A new rock layer.
  const index = layerIndexAt(well, bitLayerTvd(state.path, state.holeDepthFt));
  if (index !== state.layerIndex) {
    state.layerIndex = index;
    const layer = well.layers[index];
    if (layer) {
      say(state.radio, state.seconds, 'mudLogger', 'radio.newRock', 'info', { rock: layer.rock, depthFt: Math.round(layer.topFt) }, 0);
    }
  }

  lookAhead(state, well);
}

/**
 * Where drilling stops: TD, a casing point, the leak-off test after drilling
 * out a new shoe, or the next connection. Checked every drilling step, so a
 * stop that comes due while the well was shut in still happens.
 */
function arrivals(state: TourState, well: WellSpec): void {
  const t = state.seconds;
  const depth = state.holeDepthFt;
  const casingFt = nextCasingFt(state, well);
  if (depth >= well.tdFt - 1e-6) {
    state.holeDepthFt = well.tdFt;
    state.mode = 'td';
    state.stats.tdAtSeconds = t;
    say(state.radio, t, 'toolpush', 'radio.td', 'info', { depthFt: well.tdFt }, 0);
  } else if (depth >= casingFt - 1e-6) {
    state.holeDepthFt = casingFt;
    state.mode = 'casingPoint';
    say(state.radio, t, 'toolpush', 'radio.casingPoint', 'info', { depthFt: casingFt }, 0);
  } else if (state.shoe.testedPpg === null && depth >= leakOffFt(state) - 1e-6) {
    state.mode = 'leakOff';
    state.modeSecondsLeft = casingTuning.leakOffMinutes * 60;
    say(state.radio, t, 'toolpush', 'radio.leakOffStart', 'info', {}, 0);
  } else if (depth >= state.nextConnectionFt - 1e-6) {
    state.holeDepthFt = state.nextConnectionFt;
    const rig = rigOf(state);
    state.nextConnectionFt += rig.standFt;
    if (state.assists.autoFlowCheck) {
      // Auto flow check: the crew watches the well before every connection.
      state.mode = 'flowCheck';
      state.modeSecondsLeft = drill.flowCheck.minutes * 60;
      state.flowCheck = { sawFlow: false, thenConnection: true };
      say(state.radio, t, 'toolpush', 'radio.flowCheckStart', 'info', {}, drill.radio.connectionCallEverySeconds);
    } else {
      state.mode = 'connection';
      state.modeSecondsLeft = connectionSeconds(state);
      say(state.radio, t, 'floorhand', 'radio.connection', 'info', {}, drill.radio.connectionCallEverySeconds);
    }
    // Picking up in closing salt: overpull, and the floorhand says so.
    if (tightOnConnection(state.salt)) say(state.radio, t, 'floorhand', 'radio.saltTight', 'warn', {}, 0);
  }
}

/**
 * The mud logger reads the offset wells: when a permeable layer that the
 * current mud won't hold comfortably is coming up, say so before the bit
 * gets there.
 */
function lookAhead(state: TourState, well: WellSpec): void {
  // A tight hole: he has been told to keep it to himself.
  if (well.twist?.id === 'tight') return;
  const c = drill.calls;
  well.layers.forEach((layer, i) => {
    if (i <= state.warnedLayer) return;
    const ahead = layer.topFt - bitLayerTvd(state.path, state.holeDepthFt);
    if (ahead < 0 || ahead > c.lookaheadFt) return;
    state.warnedLayer = i;
    const pressure = toPressureLayer(layer);
    if (!pressure.permeable || layer.porePpg < state.mud.ppg - c.lookaheadMarginPpg) return;
    say(state.radio, state.seconds, 'mudLogger', 'radio.lookahead', 'warn', {
      rock: layer.rock,
      depthFt: layer.topFt,
      ppg: round1(layer.porePpg),
    }, 0);
  });
}

function updateRopAverage(state: TourState, rop: number, dt: number, formationJump: number): void {
  if (rop <= 0) return;
  const before = state.ropAvgFtHr;
  const k = Math.min(1, dt / (drill.ropAverageMinutes * 60));
  state.ropAvgFtHr = before <= 0 ? rop : before + (rop - before) * k;
  // A drilling break is the rock (or the pressure) changing, not the driller:
  // the rate has to jump and the formation at the bit has to drill faster
  // than the one just above at the same weight and rpm. Without that second
  // test every push on the brake was a break (Kelbo, 21 Dec 2026).
  // On a tight hole nobody calls it.
  if (getWell(state.wellId).twist?.id !== 'tight' && before > 50 && rop > before * drill.drillingBreakRatio && formationJump >= drill.drillingBreakFormationRatio) {
    if (state.heat.mwdDark) {
      // The MWD is dark: the mud logger sees the break in the cuttings a bottoms-up later.
      if (!state.heat.lateBreak) state.heat.lateBreak = { atSeconds: state.seconds + bottomsUpSeconds(state), ftHr: Math.round(rop) };
    } else {
      say(state.radio, state.seconds, 'mudLogger', 'radio.drillingBreak', 'warn', { ftHr: Math.round(rop) });
    }
  }
}

function updateHole(state: TourState, well: WellSpec, gpm: number, rpm: number, minutes: number): void {
  const h = drill.hole;
  // Water-based mud: open shale swells about 1% an hour (oil-based mud leaves it be).
  const shaleOpen = !oilMud(state) && well.layers.some(
    (l) => l.rock === 'shale' && l.baseFt > state.shoe.ft && l.topFt < deepestOpenTvd(state, profileNow(state)),
  );
  if (shaleOpen && state.mode !== 'done') state.hole.swellPct += (h.shaleSwellPctPerHour * minutes) / 60;
  // Circulating fast enough, with the pipe turning, lifts the cuttings bed
  // out; a steep hole needs the pipe turning fast to stir it (Fireweed section 6).
  const inc = state.path?.incDeg ?? 0;
  const turnsEnough = needsRotationToClean(inc) ? rpm >= pathTuning.cleaning.cleanRpm : rpm > 0;
  if (gpm > 0 && turnsEnough && annularVelocityFtMin(gpm, holeNow(state)) >= cleaningVelocity(state)) {
    state.hole.cuttingsPct = Math.max(0, state.hole.cuttingsPct - (h.cleanPctPerHour * minutes) / 60);
  }
}

/**
 * The annular velocity that keeps the hole at the bit clean, ft/min: 120
 * vertical, more in a steep hole. Washed-out salt is wider, so the mud
 * slows there (AV x (1 - washoutPct / 200)): the same as asking more of it.
 */
function cleaningVelocity(state: TourState): number {
  const base = state.path ? minAnnularVelocity(state.path.incDeg) : drill.hole.minAnnularVelocityFtMin;
  return (base / washoutFlowFactor(state.salt)) * thawCleaningFactor(state, getWell(state.wellId));
}

/** Bottoms-up at the current flow, game seconds (an hour if the pumps are off). */
function bottomsUpSeconds(state: TourState): number {
  const bblMin = state.live.gpm / 42;
  if (bblMin <= 0) return 3600;
  return (annulusBbl(state.holeDepthFt, holeNow(state)) / bblMin) * 60;
}

/**
 * Salt and heat for one step (docs/rules/OSSARA.md, sections 3 and 4): open
 * salt creeps in unless the mud holds it or the pipe reams it, and washes out
 * in water-based mud; the bottom of the hole cools while circulating and
 * heats back up with the pumps off, and over its rating the MWD goes dark;
 * a hot afternoon puts the crew on the heat rule.
 */
function updateSaltAndHeat(
  state: TourState,
  well: WellSpec,
  p: { gpm: number; rpm: number; minutes: number; airF: number; saltDrilledFt: number },
): void {
  const hours = p.minutes / 60;
  const t = state.seconds;
  const gradient = tempGradientOf(well);
  updateSalt(state.salt, well, {
    shoeFt: state.shoe.ft,
    deepestOpenFt: deepestOpenTvd(state, profileNow(state)),
    gradientPer100Ft: gradient,
    mudPpg: averagePpg(state.column.annulus),
    rpm: p.rpm,
    gpm: p.gpm,
    hours,
    saltDrilledFt: p.saltDrilledFt,
    oilMud: oilMud(state),
  });
  const heat = state.heat;
  stepBottomF(heat, wellTempF(well, regionOf(well), bitTvd(state)), p.gpm, hours);
  const mwd = updateMwd(heat, mwdLimitF(hasKit(state.kit, 'hiTempMwd')));
  if (mwd === 'dark') say(state.radio, t, 'directional', 'radio.mwdDark', 'warn', { tempF: Math.round(heat.bottomF) }, 0);
  if (mwd === 'back') say(state.radio, t, 'directional', 'radio.mwdBack', 'info', {}, 0);
  if (heat.lateBreak && t >= heat.lateBreak.atSeconds) {
    say(state.radio, t, 'mudLogger', 'radio.drillingBreakLate', 'warn', { ftHr: heat.lateBreak.ftHr }, 0);
    heat.lateBreak = null;
  }
  const crew = updateCrewHeat(heat, p.airF);
  if (crew === 'on') say(state.radio, t, 'toolpush', 'radio.heatOn', 'warn', { tempF: Math.round(p.airF) }, 0);
  if (crew === 'off') say(state.radio, t, 'toolpush', 'radio.heatOff', 'info', {}, 0);
}

/**
 * How far the mud in the annulus sits above the true pore pressure of the
 * rock at the bit, ppg, whatever the rock. A hidden transition zone thins
 * it even in shale, which can't kick but does give up gas.
 */
/** How far the mud in the drillpipe sits over the true pore pressure at the bit, ppg. */
function stringMarginPpg(state: TourState): number {
  return averagePpg(state.column.string) - trueLayerAt(state.truth.layers, bitLayerTvd(state.path, state.holeDepthFt)).porePpg;
}

function bitMarginPpg(state: TourState): number {
  return averagePpg(state.column.annulus) - trueLayerAt(state.truth.layers, bitLayerTvd(state.path, state.holeDepthFt)).porePpg;
}

function updateGas(state: TourState, well: WellSpec, streams: RngStreams, bitMargin: number, dt: number): void {
  const g = drill.gas;
  // Background creeps up while the overbalance at the bit is thin; a helium
  // well's gas doesn't show on the detector, so nothing creeps (ESKER.md, section 8).
  const thin = well.helium ? 0 : 1 - clamp(bitMargin / g.creepMarginPpg, 0, 1);
  state.gas.creepUnits += (g.creepUnits * thin - state.gas.creepUnits) * Math.min(1, dt / (g.creepMinutes * 60));
  if (state.seconds >= state.gas.nextWanderAt) {
    state.gas.backgroundUnits = clamp(
      state.gas.backgroundUnits + streams.gas.normal() * g.backgroundStep,
      g.backgroundMin,
      g.backgroundMax,
    );
    state.gas.nextWanderAt = state.seconds + 60;
  }
  state.gas.arrivedUnits *= Math.exp(-dt / (g.decayMinutes * 60));
}

/**
 * Stuck pipe, each step: a jar hit, fishing or a sidetrack under way runs
 * on; otherwise, with the string free, it may stick (stuck.ts). Never on the
 * guided well or the lesson wells (crewTroubles), and not while shut in or
 * once the string is out of the hole.
 */
function updateStuck(state: TourState, well: WellSpec, hole: OpenHoleReading, gpm: number, dt: number, rng: Rng): void {
  const stuck = state.stuck;
  const pipe = stuck.pipe;
  const t = state.seconds;
  if (pipe) {
    if (pipe.jarLeft > 0) {
      pipe.jarLeft = Math.max(0, pipe.jarLeft - dt);
      if (pipe.jarLeft > 0) return;
      pipe.hits += 1;
      if (rng.next() < jarChance(pipe, t)) {
        stuck.pipe = null;
        state.stillSeconds = 0;
        say(state.radio, t, 'toolpush', 'radio.jarFree', 'info', { hits: pipe.hits }, 0);
      } else {
        say(state.radio, t, 'floorhand', 'radio.jarNo', 'info', { hits: pipe.hits }, 0);
      }
      return;
    }
    if (pipe.fishLeft > 0) {
      pipe.fishLeft = Math.max(0, pipe.fishLeft - dt);
      if (pipe.fishLeft > 0) return;
      if (!pipe.sidetrack && rng.next() >= stuckTuning.fish.chance) {
        // The fish won't come: leave it, set a whipstock and drill round it
        // with a new bottom-hole assembly.
        pipe.sidetrack = true;
        pipe.fishLeft = sidetrackSeconds();
        stuck.dollars += stuckTuning.sidetrack.dollars;
        stuck.sidetracks += 1;
        say(state.radio, t, 'toolpush', 'radio.sidetrack', 'danger', { hours: Math.round(pipe.fishLeft / 3600) }, 0);
        return;
      }
      if (pipe.sidetrack) {
        newBit(state, state.bit.type);
      }
      say(state.radio, t, 'toolpush', pipe.sidetrack ? 'radio.sidetrackDone' : 'radio.fishDone', 'info', {}, 0);
      stuck.pipe = null;
      state.stillSeconds = 0;
    }
    return;
  }
  if (!crewTroubles(well) || state.mode === 'shutIn' || state.mode === 'casing' || state.mode === 'casingPoint' || state.mode === 'td' || state.mode === 'leakOff') return;
  const permeable = hole.layers.filter((r) => r.layer.permeable).map((r) => r.overbalancePsi);
  const kind = rollSticking(
    {
      stillMinutes: state.mode === 'drilling' ? state.stillSeconds / 60 : 0,
      permeableOverbalancePsi: Math.max(0, ...permeable),
      holePct: holePct(state),
      saltTightPct: state.salt.tightPct,
      moving: state.mode === 'connection' || state.mode === 'trip',
      pumpsOn: gpm > 0,
    },
    dt / 60,
    rng,
  );
  if (!kind) return;
  stuck.pipe = { kind, atSeconds: t, depthFt: Math.round(state.holeDepthFt), hits: 0, jarLeft: 0, fishLeft: 0, sidetrack: false };
  stuck.times += 1;
  const key = kind === 'differential' ? 'radio.stuckDifferential' : kind === 'packOff' ? 'radio.stuckPackOff' : 'radio.stuckSalt';
  say(state.radio, t, 'toolpush', key, 'danger', { depthFt: Math.round(state.holeDepthFt) }, 0);
}

function tickMode(state: TourState, well: WellSpec, streams: RngStreams, jobSeconds: number): void {
  const t = state.seconds;
  // Flow with the pumps off (the step that starts an automatic check still
  // has the pumps' returns in it).
  if (state.mode === 'flowCheck' && state.live.gpm <= 0 && state.live.flowOutBblMin > drill.flowCheck.flowingBblPerMin) {
    state.flowCheck.sawFlow = true;
  }
  if (state.modeSecondsLeft <= 0) return;
  // Stuck on a connection or a trip: nothing moves until the string is free.
  if (state.stuck.pipe && (state.mode === 'connection' || state.mode === 'trip')) return;
  state.modeSecondsLeft -= Math.min(state.modeSecondsLeft, jobSeconds);
  if (state.modeSecondsLeft > 0) return;

  switch (state.mode) {
    case 'connection': {
      state.mode = 'drilling';
      // The crew takes a fresh slow pump rate when the last one is stale.
      const stringPpg = stringPpgOf(state.column);
      if (slowRateDue(state.scr, stringPpg, state.holeDepthFt)) {
        state.scr = takeSlowRate(stringPpg, state.holeDepthFt);
        say(state.radio, t, 'derrickhand', 'radio.scr', 'info', { psi: Math.round(state.scr.psi), spm: wellTuning.kill.scrSpm }, 0);
      }
      // A thin overbalance shows up as a gas spike a bottoms-up later.
      const g = drill.gas;
      const margin = Math.min(state.live.staticMarginPpg, bitMarginPpg(state));
      if (margin < g.connectionGasMarginPpg) {
        const thin = 1 - clamp(margin / g.connectionGasMarginPpg, 0, 1);
        const units = g.connectionMin + (g.connectionMax - g.connectionMin) * thin * streams.gas.range(0.7, 1);
        state.gas.parcels.push({ units, outAtBbl: state.circulatedBbl + annulusBbl(state.holeDepthFt, holeNow(state)) });
      }
      break;
    }
    case 'flowCheck':
      say(state.radio, t, 'toolpush', state.flowCheck.sawFlow ? 'radio.flowCheckFlowing' : 'radio.flowCheckStatic', state.flowCheck.sawFlow ? 'danger' : 'info', {}, 0);
      if (state.flowCheck.thenConnection) {
        // An automatic flow check runs on into the connection it came before.
        state.flowCheck.thenConnection = false;
        state.mode = 'connection';
        state.modeSecondsLeft = connectionSeconds(state);
      } else {
        state.mode = 'drilling';
      }
      break;
    case 'trip':
      state.mode = restingMode(state, well);
      newBit(state, state.bit.type);
      say(state.radio, t, 'toolpush', 'radio.tripDone', 'info', {}, 0);
      break;
    case 'casing':
      setShoe(state, well, streams);
      state.mode = 'drilling';
      say(state.radio, t, 'toolpush', 'radio.casingDone', 'info', { depthFt: state.shoe.ft, newFt: casingTuning.newHoleFt }, 0);
      break;
    case 'leakOff': {
      const shoe = state.shoe;
      shoe.testedPpg = shoe.strengthPpg;
      state.mode = 'drilling';
      const maasp = Math.round(shoeMaaspPsi(shoe, stringPpgOf(state.column)));
      const params = { ppg: round1(shoe.strengthPpg), maasp };
      if (shoe.poorCement) say(state.radio, t, 'toolpush', 'radio.leakOffPoor', 'warn', { ...params, forecast: round1(shoe.forecastPpg) }, 0);
      else say(state.radio, t, 'toolpush', 'radio.leakOff', 'info', params, 0);
      break;
    }
    default:
      break;
  }
}

/** The crew's warnings, each with a cooldown so the radio doesn't nag. */
function crewCalls(state: TourState, sheetYours: boolean, chokeOpen: number): void {
  const t = state.seconds;
  const live = state.live;
  const shown = state.pit.shownBbl;
  const a = drill.calls;
  const at = callThresholds(state.assists);
  // A better crew calls the warning signs sooner (docs/rules/OSSARA.md, section 7).
  // Gord's steady crew calls them a little sooner again, and Shay feels a worn bit coming (docs/rules/CREW.md).
  const sooner = callFactor(state.crew.stars) * steadyCallFactor(state.crew.traits);
  at.pitGainBbl *= sooner;
  at.gasUnits *= sooner;
  at.bitPct *= feelBitFactor(state.crew.traits);
  if (shown >= at.pitGainBbl) say(state.radio, t, 'mudLogger', 'radio.pitGain', shown >= a.pitGainBbl * 2 ? 'danger' : 'warn', { bbl: round1(shown) });
  // On a trip the hand on the trip tank counts what the hole takes back, kit or no kit.
  if ((state.mode === 'trip' || state.mode === 'casing') && live.kickInHoleBbl >= tripTuning.warnGainBbl) say(state.radio, t, 'mudLogger', 'radio.tripFill', 'warn', {}, tripTuning.warnEverySeconds);
  trackOpenKick(state);
  if (-shown >= a.pitLossBbl) say(state.radio, t, 'mudLogger', 'radio.pitLoss', 'warn', { bbl: round1(-shown) });
  // The floorhand sees the flowline: his call when the well gives back far
  // more than the pumps put in, however late the pits are read.
  if (state.pit.flowingHardSeconds >= a.flowingHardSeconds) say(state.radio, t, 'floorhand', 'radio.flowingHard', 'danger');
  const gas = shownGasUnits(state);
  if (gas >= at.gasUnits) say(state.radio, t, 'mudLogger', 'radio.gas', 'warn', { units: Math.round(gas) });
  if (state.bit.lifePct <= at.bitPct && state.mode === 'drilling') say(state.radio, t, 'derrickhand', 'radio.bitWorn', 'warn', { pct: Math.round(state.bit.lifePct) });
  if (live.bitBouncing) say(state.radio, t, 'floorhand', 'radio.bitBounce', 'warn');
  const topWob = rigOf(state).wobKlb[1];
  if (state.mode === 'drilling' && overloaded(live.wobKlb, topWob)) say(state.radio, t, 'floorhand', 'radio.overload', 'warn', { klb: Math.round(live.wobKlb), maxKlb: topWob });
  // The toolpush only knows the forecast (and the shoe test), so the warning comes from that.
  const toldFracMargin = live.windowFracPpg === null ? NO_MARGIN : live.windowFracPpg - live.ecdPpg;
  if (live.gpm > 0 && toldFracMargin < a.fracMarginPpg && toldFracMargin > 0) say(state.radio, t, 'toolpush', 'radio.nearFrac', 'warn', { ppg: round2(live.ecdPpg) });
  if (live.lossBblMin > 0) say(state.radio, t, 'mudLogger', 'radio.losses', 'danger');
  if (live.stickingRisk) say(state.radio, t, 'toolpush', 'radio.sticking', 'warn');
  // Too slow to clean this hole: the rate that lifts cuttings here (the same
  // test that builds the cuttings bed), but never more than the pumps can
  // nearly give, so a big surface hole the pumps can't clean doesn't nag.
  // It was a flat 300 gpm, which called in small hole that was cleaning fine
  // (Kelbo, 21 Dec 2026: "absolutely spammed").
  const cleanGpm = Math.min(cleaningVelocity(state) / annularVelocityFtMin(1, holeNow(state)), rigOf(state).gpm[1] * a.lowFlowShareOfMaxPumps);
  if (live.gpm > 0 && live.gpm < cleanGpm && state.mode === 'drilling' && live.wobKlb > 0) say(state.radio, t, 'toolpush', 'radio.lowFlow', 'warn');
  // A kill sheet once the pressures settle: for pressure on the gauges, or
  // for kick fluid in the hole that barely shows on them (drilling.json).
  const kickToCirculate = live.kickInHoleBbl >= drill.shutIn.kickInHoleBbl;
  if (state.mode === 'shutIn' && live.shutInSettled && !state.shutIn.announced && (live.sidppPsi + live.casingPsi > drill.shutIn.deadWithinPsi || kickToCirculate)) {
    state.shutIn.announced = true;
    fillKillSheet(state, state.shutIn.sizeBbl);
    // Shut in after all: this record takes the place of the one for leaving it open.
    if (openIgnoredKick(state)) state.kicks.pop();
    state.kicks.push({
      shutInAt: state.shutIn.startedAt,
      sizeBbl: state.shutIn.sizeBbl,
      sidppPsi: live.sidppPsi,
      sicpPsi: live.sicpPsi,
      maxCasingPsi: live.casingPsi,
      maaspPsi: live.maaspPsi,
      method: null,
      deadAt: null,
      openedAt: null,
      openedLive: false,
    });
    if (sheetYours) say(state.radio, t, 'toolpush', 'radio.killSheetYours', 'warn', {}, 0);
    else say(state.radio, t, 'toolpush', 'radio.shutInRead', 'warn', { sidpp: Math.round(live.sidppPsi), sicp: Math.round(live.sicpPsi), kmw: state.killSheet?.mixPpg ?? round1(live.killMudPpg + 0.05) }, 0);
    // On the semi: the choke line's friction, and the casing to hold as the pumps come up.
    const sheet = state.killSheet as KillSheet | null;
    if (sheet?.clfPsi !== undefined && !sheetYours) {
      const params = { clf: Math.round(sheet.clfPsi), start: Math.round(sheet.startCasingPsi ?? 0), spm: sheet.scrSpm };
      say(state.radio, t, 'toolpush', sheet.scrSpm < wellTuning.kill.scrSpm ? 'radio.clfSlow' : 'radio.clfRead', 'warn', params, 0);
    }
  }
  const wellDead = gaugesDead(state) && live.kickInHoleBbl < drill.shutIn.kickInHoleBbl;
  if (state.mode === 'shutIn' && state.shutIn.announced && live.gpm <= 0 && wellDead) {
    say(state.radio, t, 'toolpush', 'radio.wellDead', 'info');
    const kick = openKick(state);
    if (kick && kick.deadAt === null) kick.deadAt = t;
    if (state.kill) state.kill.phase = 'dead';
  }
  coachKill(state, wellDead, chokeOpen > 0);
}

/**
 * Formation water reaching the surface mixes into the active pits and
 * lightens them (rules page, section 3):
 * MW = (MW x V_active + rho_water x V_water) / (V_active + V_water).
 */
function cutPits(state: TourState, region: RegionSpec, waterBbl: number): void {
  const swf = region.shallowWater;
  if (!swf || waterBbl <= 0) return;
  const v = drill.mud.activeSystemBbl;
  state.mud.ppg = (state.mud.ppg * v + swf.waterPpg * waterBbl) / (v + waterBbl);
  say(state.radio, state.seconds, 'mudLogger', 'radio.waterCut', 'warn');
}

/** Water parcels that the pumps have brought to the surface cut the pits. */
function waterArrives(state: TourState, region: RegionSpec): void {
  const parcels = state.water.parcels;
  if (parcels.length === 0) return;
  const kept: typeof parcels = [];
  for (const p of parcels) {
    if (p.outAtBbl <= state.circulatedBbl) cutPits(state, region, p.bbl);
    else kept.push(p);
  }
  state.water.parcels = kept;
}

/**
 * Water flowing from a shallow water sand past a shoe less than washoutFt
 * above it erodes the cement: the shoe holds washoutPpgPerBbl less for each
 * bbl, at most washoutMaxPpg (rules page, section 3). MAASP falls with it.
 */
function washOut(state: TourState, well: WellSpec, region: RegionSpec, open: readonly { layer: Layer; influxBblPerMin: number }[], scaleMinutes: number): void {
  const swf = region.shallowWater;
  const shoe = state.shoe;
  if (!swf) return;
  for (const r of open) {
    const source = (r.layer as TrueLayer).source;
    const layer = well.layers[source];
    if (!layer || layer.hazard !== 'shallowWater' || r.influxBblPerMin <= 0) continue;
    if (layer.topFt < shoe.ft || layer.topFt - shoe.ft > swf.washoutFt) continue;
    const washed = shoe.washedPpg ?? 0;
    const more = Math.min(swf.washoutMaxPpg - washed, swf.washoutPpgPerBbl * r.influxBblPerMin * scaleMinutes);
    if (more <= 0) continue;
    shoe.washedPpg = washed + more;
    shoe.strengthPpg -= more;
    if (shoe.testedPpg !== null) shoe.testedPpg -= more;
    say(state.radio, state.seconds, 'toolpush', 'radio.washout', 'warn');
  }
}

/** The kill coach's timing, tightened by the Kill coach assist. */
function coachTuning(state: TourState): { coachEverySeconds: number; coachTolerancePsi: number } {
  const c = killCoaching(state.assists);
  return { coachEverySeconds: c.everySeconds, coachTolerancePsi: c.tolerancePsi };
}

/**
 * The pit gauge. With electronic pit sensors it reads every
 * readEverySeconds; without them the derrickhand calls the level on the
 * radio every callMinutes, rounded to roundBbl (plan v2.1, Rig upgrades).
 */
function readPit(state: TourState): void {
  if (state.seconds < state.pit.nextReadAt) return;
  if (livePit(state.kit)) {
    state.pit.shownBbl = state.pit.gainBbl;
    state.pit.nextReadAt = state.seconds + drill.pit.readEverySeconds;
    return;
  }
  const p = upgrades.items.pvt;
  const before = state.pit.shownBbl;
  state.pit.shownBbl = Math.round(state.pit.gainBbl / p.roundBbl) * p.roundBbl;
  state.pit.nextReadAt = state.seconds + p.callMinutes * 60;
  if (state.pit.shownBbl !== 0 || before !== 0) {
    const shown = state.pit.shownBbl;
    const key = shown === 0 ? 'radio.pitCallSteady' : shown > 0 ? 'radio.pitCallUp' : 'radio.pitCallDown';
    say(state.radio, state.seconds, 'derrickhand', key, 'info', { bbl: Math.abs(shown) }, 0);
  }
}

/** The pit count starts again, `bbl` taken off it, and the gauge shows it at once. */
function zeroPit(state: TourState, bbl: number): void {
  state.pit.gainBbl -= bbl;
  state.pit.shownBbl = Math.max(0, Math.round(state.pit.gainBbl));
  state.pit.lowBbl = 0;
  state.pit.lowAt = state.seconds;
}

/**
 * Losses that have healed: the derrickhand zeroes the count where it stopped
 * falling, or the next kick would have to fill the old loss before the pit
 * gauge and the KICK lamp saw it. Anything gained since still counts.
 */
function zeroCuredLosses(state: TourState, gpm: number): void {
  const { pit } = state;
  const falling = pit.gainBbl < pit.lowBbl - drill.pit.steadyWithinBbl;
  if (falling) pit.lowBbl = pit.gainBbl;
  if (falling || state.mode !== 'drilling' || gpm <= 0) pit.lowAt = state.seconds;
  if (-pit.lowBbl < drill.pit.rezeroLossBbl || state.seconds - pit.lowAt < drill.pit.rezeroMinutes * 60) return;
  say(state.radio, state.seconds, 'derrickhand', 'radio.pitRezero', 'info', { bbl: Math.round(-pit.lowBbl) }, 0);
  zeroPit(state, pit.lowBbl);
}

/** The gas readout without a detector: the mud hand reads it every callMinutes. */
function readGas(state: TourState): void {
  if (hasKit(state.kit, 'gasDetector')) {
    state.gas.shownUnits = gasUnits(state);
    return;
  }
  if (state.seconds < state.gas.nextReadAt) return;
  state.gas.shownUnits = Math.round(gasUnits(state));
  // Noor's sharp eyes read it a little more often (docs/rules/CREW.md).
  state.gas.nextReadAt = state.seconds + upgrades.items.gasDetector.callMinutes * 60 * sharpReadFactor(state.crew.traits);
}

// ---------------------------------------------------------------------------
// Helpers.

function regionOf(well: WellSpec): RegionSpec {
  const region = REGIONS[well.region];
  if (!region) throw new Error(`Well ${well.id} names unknown region ${well.region}`);
  return region;
}

function openLayers(well: WellSpec): Layer[] {
  return well.layers.map(toPressureLayer);
}

/** How long a connection takes on this rig, before the crew's pace and the conditions. */
function connectionSeconds(state: TourState): number {
  return rigOf(state).connectionMinutes * 60;
}

/** A fresh shut-in record. */
function newShutIn(atSeconds: number, sizeBbl: number, dpPsi: number): TourState['shutIn'] {
  return { startedAt: atSeconds, sizeBbl, announced: false, settledSeconds: 0, lastDpPsi: dpPsi, stillSeconds: 0, job: null };
}

/**
 * The connection or bit trip a shut-in is about to stop, to finish after it
 * (so a shut-in never skips one). An automatic flow check leads to its
 * connection. A casing job goes back to its casing point instead, already
 * paid for, and a leak-off test starts again by itself.
 */
function jobUnderWay(state: TourState): TourState['shutIn']['job'] {
  const { mode } = state;
  if (mode === 'connection' || mode === 'trip') return { mode, secondsLeft: state.modeSecondsLeft };
  if (mode === 'flowCheck' && state.flowCheck.thenConnection) return { mode: 'connection', secondsLeft: connectionSeconds(state) };
  return null;
}

/**
 * The driller hands their kill sheet to the toolpush to check (Senior
 * driller and up). The toolpush says whether it checks out; the marks say
 * which lines are off. Null when there's no kill sheet for this shut-in.
 * Nothing in the tour changes but the radio: the sim always kills on the
 * toolpush's own working, and a sheet that checks out matches it.
 */
export function checkKillSheet(state: TourState, entries: SheetEntries): SheetMarks | null {
  const sheet = state.killSheet;
  if (state.mode !== 'shutIn' || !sheet || sheet.atSeconds < state.shutIn.startedAt) return null;
  const marks = checkSheet(sheet, entries);
  const right = SHEET_LINES.every((line) => marks[line]);
  say(state.radio, state.seconds, 'toolpush', right ? 'radio.killSheetRight' : 'radio.killSheetWrong', 'info', {}, 0);
  return marks;
}

/** Both gauges read (next to) nothing. On its own that doesn't mean the well is dead: see gaugesDead. */
function gaugesNearZero(state: TourState): boolean {
  const near = drill.shutIn.deadWithinPsi;
  return state.live.sidppPsi <= near && state.live.casingPsi <= near;
}

/**
 * Both gauges read nothing and the mud is holding the well. An open choke
 * with the pumps off bleeds both gauges to zero while the well flows out
 * through it, so the open rock mustn't be pushing in by more than the
 * gauges could hide either (the first tour called that "Well's dead" with
 * the kick untreated; play audit, 21 Dec 2026).
 */
function gaugesDead(state: TourState): boolean {
  const { poreMarginPpg, tvdFt } = state.live;
  const pushingInPsi = -poreMarginPpg * wellTuning.psiPerFtPerPpg * tvdFt;
  return gaugesNearZero(state) && pushingInPsi <= drill.shutIn.deadWithinPsi;
}

/**
 * True once a kick has been killed and the well is still shut in, dead:
 * nothing is left to do but open up and drill on (the screen's Back to
 * drilling). A shut-in that found no kick doesn't count.
 */
export function killedAndDead(state: TourState): boolean {
  return state.mode === 'shutIn' && !!openKick(state)?.deadAt && state.live.kickInHoleBbl < drill.shutIn.kickInHoleBbl && gaugesDead(state);
}

/** The kick record for the present shut-in, if the shut-in found a kick. */
function openKick(state: TourState): KickRecord | undefined {
  const last = state.kicks[state.kicks.length - 1];
  return last && !last.ignored && last.shutInAt === state.shutIn.startedAt && last.openedAt === null ? last : undefined;
}

/** The kick being left open right now, if there is one (trackOpenKick). */
function openIgnoredKick(state: TourState): KickRecord | undefined {
  const last = state.kicks[state.kicks.length - 1];
  return last?.ignored && last.openedAt === null ? last : undefined;
}

/**
 * A kick nobody shuts in goes on the record too (Kelbo, 21 Dec 2026). It
 * starts when the pit gauge the driller sees reaches the red KICK lamp with
 * something new in the hole since the well was last opened up, keeps the
 * biggest gain, and closes when the gain is back under the amber lamp, so a
 * later kick is its own.
 */
function trackOpenKick(state: TourState): void {
  if (state.mode === 'shutIn') return;
  const lamp = alarmTuning.kick;
  const shown = state.pit.shownBbl;
  const open = openIgnoredKick(state);
  if (open) {
    open.sizeBbl = Math.max(open.sizeBbl, state.pit.gainBbl);
    if (shown < lamp.warnGainBbl) open.openedAt = state.seconds;
    return;
  }
  if (shown < lamp.dangerGainBbl || state.pit.influxBbl - state.pit.kickBaseBbl < drill.shutIn.kickInHoleBbl) return;
  state.kicks.push({
    shutInAt: state.seconds,
    sizeBbl: Math.max(shown, state.pit.gainBbl),
    sidppPsi: 0,
    sicpPsi: 0,
    maxCasingPsi: 0,
    maaspPsi: state.live.maaspPsi,
    method: null,
    deadAt: null,
    openedAt: null,
    openedLive: false,
    ignored: true,
  });
  say(state.radio, state.seconds, 'toolpush', 'radio.kickOpen', 'danger', {}, 0);
}

/** The toolpush fills in the kill sheet from the settled shut-in pressures. */
function fillKillSheet(state: TourState, sizeBbl: number): void {
  const geo = geometryOf(state);
  // On the semi with the BOP shut, the choke line's friction at the slow rate.
  const line = state.riser?.isolated ? geo.riser ?? null : null;
  const mudPpg = stringPpgOf(state.column);
  const clfPsi = line ? chokeLineFrictionPsi(mudPpg, slowRateGpm(), line.bottomFt) : 0;
  // A tight zone a hair over the mud builds pressure so slowly that the
  // drillpipe still reads nothing. With the mud already on a mixing step the
  // sheet asked for the same mud again, and the well flowed as soon as it was
  // opened (balance run, 21 Dec 2026: 90 small kicks in a row at one casing point).
  const { sidppPsi, staticMarginPpg, annulusPpg } = state.live;
  const hidden = sidppPsi <= drill.shutIn.deadWithinPsi && staticMarginPpg < NO_MARGIN;
  state.killSheet = makeKillSheet({
    ...(hidden ? { floorPpg: annulusPpg - staticMarginPpg } : {}),
    ...(line ? { clfPsi, rateShare: killRateShare(state.live.sicpPsi, clfPsi) } : {}),
    atSeconds: state.seconds,
    depthFt: state.holeDepthFt,
    sidppPsi: state.live.sidppPsi,
    sicpPsi: state.live.sicpPsi,
    gainBbl: sizeBbl,
    mudPpg: stringPpgOf(state.column),
    scr: state.scr,
    stringBbl: geo.stringBblPerFt * geo.depthFt,
    annulusBbl: annulusCapacityBbl(geo),
    shoeFt: state.shoe.ft,
    shoePpg: state.shoe.testedPpg ?? state.shoe.forecastPpg,
    ...(state.path ? { tvdFt: state.path.tvdFt, bends: bendsOf(state) } : {}),
  });
}

/** Where a directional well's hole bends, for the kill schedule: the KOP and the end of the curve, as drilled. */
function bendsOf(state: TourState): { md: number; tvd: number }[] {
  const plan = getWell(state.wellId).path;
  const profile = profileNow(state);
  if (!plan || !profile) return [];
  const md = [plan.kopFt, landingMdFt(plan)].filter((m) => m < state.holeDepthFt);
  return md.map((m) => ({ md: m, tvd: tvdAt(profile, m) }));
}

/**
 * Shut in with the pumps on: start a kill once there's a kill sheet for
 * this shut-in (the mud in the pits says which method), then count the
 * strokes and say when each stage comes round.
 */
function runKill(state: TourState, pumpedBbl: number): void {
  const sheet = state.killSheet;
  if (pumpedBbl <= 0 || !sheet || sheet.atSeconds < state.shutIn.startedAt) return;
  const t = state.seconds;
  const toBit = Math.round(sheet.strokesToBit);
  const round = Math.round(sheet.strokesToBit + sheet.strokesBitToSurface);
  if (!state.kill) {
    state.kill = startKill(sheet, state.mud.ppg, t);
    const kick = openKick(state);
    if (kick) kick.method = state.kill.method;
    if (state.kill.method === 'waitWeight') {
      say(state.radio, t, 'toolpush', 'radio.killStartWW', 'info', { icp: Math.round(sheet.icpPsi), fcp: Math.round(sheet.fcpPsi), strokes: toBit }, 0);
    } else {
      say(state.radio, t, 'toolpush', 'radio.killStartDrillers', 'info', { icp: Math.round(sheet.icpPsi), strokes: round }, 0);
    }
  }
  const events = advanceKill(state.kill, sheet, pumpedBbl, state.mud.ppg);
  const params: Record<KillEvent, Record<string, number>> = {
    killMudAtBit: { fcp: Math.round(sheet.fcpPsi) },
    kickOut: { kmw: sheet.mixPpg },
    secondCirculation: { kmw: sheet.mixPpg, icp: Math.round(sheet.icpPsi), fcp: Math.round(sheet.fcpPsi) },
    killMudAtSurface: {},
  };
  // Kill mud round wants the pumps stopped: coachKill repeats that one if they aren't.
  for (const e of events) say(state.radio, t, 'toolpush', `radio.${e}`, e === 'killMudAtSurface' ? 'warn' : 'info', params[e], e === 'killMudAtSurface' ? wellTuning.kill.coachRepeatSeconds : 0);
}

/** The toolpush's calls for a kill gone off its schedule. */
const DRIFT_CALLS = ['radio.killRate', 'radio.killHigh', 'radio.killLow'];

/**
 * The toolpush on the kill: the pump rate, then the drillpipe gauge against
 * the schedule. After kill mud is round and the gauges settle with pressure
 * still on, a new kill sheet goes up.
 */
function coachKill(state: TourState, wellDead: boolean, chokeOpen: boolean): void {
  const kill = state.kill;
  const sheet = state.killSheet;
  const k = { ...wellTuning.kill, ...coachTuning(state) };
  const live = state.live;
  const t = state.seconds;
  // Waiting on kill mud with gas in the hole: both gauges climb as it
  // migrates, and the shoe takes the strain. Bleed to hold the drillpipe.
  if (state.mode === 'shutIn' && sheet && sheet.atSeconds >= state.shutIn.startedAt && live.gpm <= 0 && kill?.phase !== 'check') {
    if (live.sidppPsi > sheet.sidppPsi + k.bleedAbovePsi) {
      say(state.radio, t, 'toolpush', 'radio.bleed', 'warn', { sidpp: Math.round(sheet.sidppPsi) }, k.coachRepeatSeconds);
    }
  }
  // The choke open with the pumps off: both gauges fall to zero, but only
  // because the well is flowing out through the choke and more is coming in.
  // He lets the moment before the pumps come on go by: it takes more kick to say so.
  const more = state.pit.gainBbl - state.shutIn.sizeBbl > drill.shutIn.kickInHoleBbl;
  if (state.mode === 'shutIn' && state.shutIn.announced && live.gpm <= 0 && chokeOpen && more && gaugesNearZero(state) && !gaugesDead(state)) {
    say(state.radio, t, 'toolpush', 'radio.chokeFlowing', 'warn', {}, k.coachRepeatSeconds);
    return;
  }
  if (state.mode !== 'shutIn' || !kill || !sheet) return;
  if (kill.phase === 'check' && live.gpm <= 0 && live.shutInSettled && !wellDead) {
    // Kill mud all round and the drillpipe heavy enough, yet both gauges
    // read: the choke was shut on the pumps' friction pressure. That's
    // trapped, not the formation: bleed it off, and it stays off.
    if (stringMarginPpg(state) >= -k.trappedMarginPpg && live.kickInHoleBbl < drill.shutIn.kickInHoleBbl) {
      say(state.radio, t, 'toolpush', 'radio.trapped', 'warn', { psi: Math.round(live.sidppPsi) }, k.coachEverySeconds);
      return;
    }
    fillKillSheet(state, 0);
    state.kill = null;
    const next = state.killSheet as KillSheet | null;
    say(state.radio, t, 'toolpush', 'radio.killNotDead', 'warn', {
      sidpp: Math.round(live.sidppPsi),
      sicp: Math.round(live.sicpPsi),
      kmw: next ? next.mixPpg : sheet.mixPpg,
    }, 0);
    return;
  }
  // Still pumping with kill mud round: say it again now and then.
  if (kill.phase === 'check' && live.gpm > 0) {
    say(state.radio, t, 'toolpush', 'radio.killMudAtSurface', 'warn', {}, k.coachRepeatSeconds);
    return;
  }
  if (live.gpm <= 0 || live.killTargetPsi === null) return;
  // Bringing the pumps up: the choke should hold the casing where it was.
  if (t - kill.startedAt < k.coachGraceSeconds) {
    // On the semi the casing is held at SICP less the choke line's friction.
    const hold = sheet.startCasingPsi ?? sheet.sicpPsi;
    if (live.casingPsi > hold + k.coachTolerancePsi) {
      say(state.radio, t, 'toolpush', 'radio.killStartHigh', 'warn', { sicp: Math.round(hold) }, k.coachEverySeconds);
    }
    return;
  }
  // One call for each drift: back on schedule clears it (coachedAt 0), and
  // a drift of another kind is a new one.
  const last = state.radio.calls.filter((c) => DRIFT_CALLS.includes(c.key)).at(-1)?.key;
  const callDrift = (key: string, params: Record<string, number>): void => {
    if (key === last && kill.coachedAt > 0 && t - kill.coachedAt < k.coachRepeatSeconds) return;
    if (say(state.radio, t, 'toolpush', key, 'warn', params, k.coachEverySeconds)) kill.coachedAt = t;
  };
  if (Math.abs(live.spm - sheet.scrSpm) > sheet.scrSpm * k.coachRateShare) {
    // The fader reads gpm, so the call gives both (to the fader's 10 gpm).
    const gpm = Math.round((sheet.scrSpm * wellTuning.geometry.pumpBblPerStroke * 42) / 10) * 10;
    callDrift('radio.killRate', { spm: sheet.scrSpm, gpm });
    return;
  }
  const off = live.sppPsi - live.killTargetPsi;
  if (Math.abs(off) <= k.coachTolerancePsi) {
    if (Math.abs(off) <= k.coachTolerancePsi * k.coachBackShare) kill.coachedAt = 0;
    return;
  }
  callDrift(off > 0 ? 'radio.killHigh' : 'radio.killLow', { psi: Math.round(live.sppPsi), target: Math.round(live.killTargetPsi) });
}

/**
 * True while a kill is being pumped the way it should be: the pumps near the
 * kill rate, the drillpipe on its schedule and the casing under the shoe's
 * limit. The clock may run Fast then (clock.ts); any drift hands it back.
 */
export function killOnSchedule(state: TourState): boolean {
  const { kill, killSheet: sheet, live } = state;
  const k = wellTuning.kill;
  return (
    state.mode === 'shutIn' &&
    !!kill &&
    !!sheet &&
    (kill.phase === 'circulating' || kill.phase === 'weightUp') &&
    live.killTargetPsi !== null &&
    state.seconds - kill.startedAt >= k.coachGraceSeconds &&
    Math.abs(live.spm - sheet.scrSpm) <= sheet.scrSpm * k.coachRateShare &&
    Math.abs(live.sppPsi - live.killTargetPsi) <= k.coachTolerancePsi &&
    live.casingPsi < live.maaspPsi
  );
}

/** How the tour's kicks were handled, for the report. */
export function kickReport(state: TourState): { kick: KickRecord; grade: ReturnType<typeof kickGrade> }[] {
  return state.kicks.map((kick) => ({ kick, grade: kickGrade(kick) }));
}

/** The true layers with the shoe's own strength in the first ft below it. */
function shoeLayers(state: TourState): TrueLayer[] {
  const shoe = state.shoe;
  return withShoe(state.truth.layers, {
    ft: shoe.ft,
    strengthPpg: shoe.strengthPpg,
    lossFactor: shoe.broken ? casingTuning.brokenLossFactor : 1,
  });
}

/** The mud weight in the string (what MAASP and kill mud are worked from), ppg. */
function stringPpgOf(col: Column): number {
  return averagePpg(col.string);
}

/** The next planned casing point, ft (Infinity once they're all set). */
function nextCasingFt(state: TourState, _well?: WellSpec): number {
  return state.plan.casingPoints[state.casing.next] ?? Infinity;
}

/** Where the leak-off test is run: newHoleFt below the shoe. */
function leakOffFt(state: TourState): number {
  return state.shoe.ft + casingTuning.newHoleFt;
}

/** What the rig goes back to after a shut-in or a trip: TD, a casing point, or drilling. */
function restingMode(state: TourState, well: WellSpec): Mode {
  if (state.holeDepthFt >= well.tdFt - 1e-6) return 'td';
  if (state.holeDepthFt >= nextCasingFt(state, well) - 1e-6) return 'casingPoint';
  return 'drilling';
}

/**
 * The cement has set: a new shoe at the casing point. What it really holds
 * is the true fracture pressure there, less a seeded chance of a poor
 * cement job. The open shale above is behind pipe now, so the hole starts
 * clean.
 */
/** A new bit on the string, paid for. */
function newBit(state: TourState, type: BitType): void {
  state.bit = { type, lifePct: 100, ftDrilled: 0, count: state.bit.count + 1 };
  state.money.bits += drill.bit.price[type];
}

function setShoe(state: TourState, well: WellSpec, streams: RngStreams): void {
  const c = casingTuning;
  const ft = nextCasingFt(state, well);
  // Cement over washed-out salt fills a wider, ragged hole: a poor job is likelier.
  // Frostbank: cement across thawed permafrost is likelier poor too (FROSTBANK.md, section 4).
  const acrossThaw = state.arctic && well.permafrostBaseFt !== undefined && state.shoe.ft < well.permafrostBaseFt && ft >= well.permafrostBaseFt;
  const thaw = acrossThaw ? thawCementFactor(state.arctic?.thawPct ?? 0) : 1;
  const poor = streams.rock.next() < c.poorCementChance * washoutCementFactor(state.salt) * thaw;
  const [minPpg, maxPpg] = c.poorCementPpg as [number, number];
  const weaker = poor ? streams.rock.range(minPpg, maxPpg) : 0;
  state.shoe = {
    ft,
    strengthPpg: trueLayerAt(state.truth.layers, ft).fracPpg - weaker,
    testedPpg: null,
    forecastPpg: layerAt(well, ft).fracPpg,
    poorCement: poor,
    broken: false,
  };
  const rig = RIGS[well.rig];
  const holeBefore = holeInFor(rig, state.casing.next, state.plan.casingPoints);
  state.casing = { next: state.casing.next + 1, paid: false };
  // The string was out of the hole anyway: a new bit goes back in, the plan's pick for this section.
  newBit(state, bitFor(state.plan, state.casing.next));
  state.hole = { cuttingsPct: 0, swellPct: 0 };
  // Into a smaller hole (the triple, after its intermediate casing): the
  // casing job circulated the hole, so it starts again full of the pit mud.
  if (holeInFor(rig, state.casing.next, state.plan.casingPoints) !== holeBefore) {
    state.column = createColumn(geometryNow(state, rig), state.mud.ppg);
  }
}

/** Mud forced into the rock under the shoe: it breaks down, holds less from now on, and the crew knows it. */
function breakShoe(state: TourState, stringPpg: number): void {
  const shoe = state.shoe;
  shoe.broken = true;
  shoe.strengthPpg -= casingTuning.brokenDropPpg;
  shoe.testedPpg = shoe.strengthPpg;
  say(state.radio, state.seconds, 'toolpush', 'radio.shoeBroken', 'danger', {
    ppg: round1(shoe.strengthPpg),
    maasp: Math.round(shoeMaaspPsi(shoe, stringPpg)),
  }, 0);
}

/**
 * The forecast mud window for the open hole: what the player was told. The
 * pore side is the highest forecast pore pressure of the open sands; the
 * fracture side is the weakest forecast fracture pressure below the shoe,
 * with the shoe's own leak-off result standing in for the rock at the shoe
 * once it has been tested.
 */
function forecastWindow(well: WellSpec, shoe: Shoe, depthFt: number): { windowPorePpg: number | null; windowFracPpg: number | null } {
  let pore: number | null = null;
  let frac = shoe.testedPpg ?? shoe.forecastPpg;
  for (const layer of well.layers) {
    if (layer.baseFt <= shoe.ft || layer.topFt >= depthFt) continue;
    const p = toPressureLayer(layer);
    if (p.permeable) pore = Math.max(pore ?? 0, layer.porePpg);
    if (layer.topFt > shoe.ft) frac = Math.min(frac, layer.fracPpg);
  }
  return { windowPorePpg: pore, windowFracPpg: frac };
}
function geometry(rig: RigSpec, depthFt: number, holeIn = rig.holeIn, profile: Profile | null = null, riser: Riser | null = null): Geometry {
  return {
    depthFt,
    stringBblPerFt: pipeCapacityBblPerFt(rig.pipeIdIn),
    annulusBblPerFt: annulusCapacityBblPerFt(holeIn, rig.pipeOdIn),
    profile,
    riser,
  };
}

type Riser = { bottomFt: number; bblPerFt: number };

/**
 * The semi's riser, from the rig floor down to the BOP on the seabed
 * (docs/rules/GREYBANKS.md, section 6); null on every other rig.
 */
export function riserOf(well: WellSpec, rig: RigSpec = RIGS[well.rig]): Riser | null {
  const off = rig.offshore;
  if (!off || off.bop !== 'subsea' || well.waterDepthFt === undefined) return null;
  return { bottomFt: mudlineFt(off.airGapFt, well.waterDepthFt), bblPerFt: riserAnnulusBblPerFt(rig.pipeOdIn) };
}

/** The hole and pipe sizes at the bit now, for annular velocity and bottoms-up. */
export function holeNow(state: TourState): HoleGeometry {
  const well = getWell(state.wellId);
  const rig = RIGS[well.rig];
  return { holeIn: holeInFor(rig, state.casing.next, state.plan.casingPoints), pipeOdIn: rig.pipeOdIn, riser: riserShape(state, well, rig) };
}

/** The hole's shape for the tour now: the bit's depth and the size of hole it is in. */
function geometryNow(state: TourState, rig: RigSpec = RIGS[getWell(state.wellId).rig]): Geometry {
  return geometry(rig, state.holeDepthFt, holeInFor(rig, state.casing.next, state.plan.casingPoints), profileNow(state), riserShape(state, getWell(state.wellId), rig));
}

/**
 * The semi's riser coming off the hole as the BOP shuts at the seabed, or
 * going back on as it opens (src/sim/riser.ts). Nothing on other rigs.
 */
function riserOffHole(state: TourState, well: WellSpec, how: 'isolate' | 'reconnect'): void {
  if (!state.riser) return;
  const rig = RIGS[well.rig];
  const geo = geometryNow(state, rig);
  if (!geo.riser) return;
  const belowBbl = annulusBblBetween(geo, geo.riser.bottomFt, geo.depthFt);
  if (how === 'isolate') isolateRiser(state, well, rig, state.column, belowBbl);
  else reconnectRiser(state, well, rig, state.column, belowBbl);
}

// ---------------------------------------------------------------------------
// Directional wells (docs/rules/FIREWEED.md). On a vertical well every one of
// these gives what the sim did before: TVD = MD, no friction, no stall.

/** The hole's path for the pressure and weight sums (null on a vertical well). */
function profileNow(state: TourState): Profile | null {
  return profileOf(state.path, state.holeDepthFt);
}

/** The bit's true vertical depth, ft. */
export function bitTvd(state: TourState): number {
  return state.path ? state.path.tvdFt : state.holeDepthFt;
}

/** The deepest TVD the open hole reaches, ft (a lateral can dip below the bit and come back up). */
function deepestOpenTvd(state: TourState, profile: Profile | null): number {
  if (!profile) return state.holeDepthFt;
  let deepest = profile.bitTvd;
  for (const st of profile.stations) if (st.md > state.shoe.ft && st.md <= profile.bitMd) deepest = Math.max(deepest, st.tvd);
  return deepest;
}

/**
 * The string's weight hanging from the hook, and the friction holding it back
 * along a slanted hole, klb in mud (docs/rules/FIREWEED.md section 5).
 */
function stringWeights(state: TourState, rig: RigSpec, mudPpg: number, profile: Profile | null): { freeKlb: number; frictionKlb: number } {
  const well = getWell(state.wellId);
  if (!profile) return { freeKlb: freeWeightKlb(state.holeDepthFt, mudPpg, well.rig, rig), frictionKlb: 0 };
  const depth = state.holeDepthFt;
  // A directional assembly is short: the weight comes from pipe higher up (path.json bhaFt).
  const collarFt = Math.min(bhaFt(well.rig), pathTuning.bhaFt);
  const collarLb = collarLbPerFt(well.rig);
  const pipeLb = tubeLbPerFt(rig.pipeOdIn, rig.pipeIdIn, true);
  // Collars at the bit, drill pipe above.
  const lbPerFtAt = (md: number): number => (md >= depth - collarFt ? collarLb : pipeLb);
  const loads = stringLoads(profile, depth, state.shoe.ft, lbPerFtAt);
  const bf = buoyancyFactor(mudPpg);
  return {
    freeKlb: loads.axialKlb * bf,
    frictionKlb: frictionKlb({ casedKlb: loads.casedKlb, openKlb: loads.openKlb, buoyancy: bf, oilMud: oilMud(state), cuttingsPct: state.hole.cuttingsPct }),
  };
}

/**
 * The top drive stalls past its torque limit; it starts again once the
 * torque has come back under unstallShare of the limit (the weight eased off).
 */
function updateStall(state: TourState, torque: number, wantsRotary: boolean, rig: RigSpec): void {
  const limit = rig.torqueLimitKftLb ?? pathTuning.friction.defaultTorqueLimitKftLb;
  if (!wantsRotary) {
    state.stalled = false;
    return;
  }
  if (!state.stalled && torque > limit) {
    state.stalled = true;
    say(state.radio, state.seconds, 'toolpush', 'radio.stall', 'danger', {}, 0);
  } else if (state.stalled && torque <= pathTuning.friction.unstallShare * limit) {
    state.stalled = false;
  }
}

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
function slideProgress(state: TourState, ft: number): void {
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
function directionalDriller(state: TourState, well: WellSpec, now: { sliding: boolean; setKlb: number; bitKlb: number }): void {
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
function countLateral(state: TourState, well: WellSpec, ft: number): void {
  const path = state.path;
  if (!path || path.incDeg < pathTuning.lateralFromDeg) return;
  path.lateralFt += ft;
  if (layerAt(well, bitLayerTvd(path, state.holeDepthFt)).target) path.inZoneFt += ft;
}

function layerIndexAt(well: WellSpec, depthFt: number): number {
  const i = well.layers.findIndex((l) => depthFt < l.baseFt);
  return i === -1 ? well.layers.length - 1 : i;
}

function deepestPermeable(well: WellSpec): Layer | undefined {
  const layers = openLayers(well).filter((l) => l.permeable);
  return layers.reduce<Layer | undefined>((best, l) => (!best || l.porePpg > best.porePpg ? l : best), undefined);
}

function emptyLive(well: WellSpec, shoe: Shoe, startMud: number): Live {
  return {
    wobKlb: 0,
    rpm: 0,
    gpm: 0,
    ropFtHr: 0,
    ecdPpg: startMud,
    wellborePpg: startMud,
    sppPsi: 0,
    bhpPsi: 0,
    influxBblMin: 0,
    lossBblMin: 0,
    flowOutBblMin: 0,
    returnsPct: 0,
    kickInHoleBbl: 0,
    gasInHoleBbl: 0,
    fluidLevelFt: 0,
    annulusPpg: startMud,
    fracMarginPpg: NO_MARGIN,
    poreMarginPpg: NO_MARGIN,
    staticMarginPpg: NO_MARGIN,
    temperatureF: wellTempF(well, regionOf(well), well.startDepthFt),
    airTempF: 50,
    dragPct: drill.hole.baseDragPct,
    rock: layerAt(well, well.startDepthFt).rock,
    bitBouncing: false,
    stickingRisk: false,
    sidppPsi: 0,
    sicpPsi: 0,
    shutInSettled: false,
    killMudPpg: startMud,
    casingPsi: 0,
    maaspPsi: shoeMaaspPsi(shoe, startMud),
    shoeFt: shoe.ft,
    ...forecastWindow(well, shoe, well.startDepthFt),
    spm: 0,
    killTargetPsi: null,
    killStrokes: 0,
    hookLoadKlb: 0,
    offBottomKlb: 0,
    bitOffBottomFt: 0,
    tvdFt: well.startDepthFt,
    incDeg: 0,
    bitWobKlb: 0,
    frictionKlb: 0,
    torqueKftLb: 0,
    sliding: false,
  };
}

/**
 * MAASP at the casing shoe (plan v2): from the leak-off test's result, or
 * the forecast fracture pressure at the shoe until the test has been run.
 */
function shoeMaaspPsi(shoe: Shoe, mudPpg: number): number {
  return maaspPsi(shoe.testedPpg ?? shoe.forecastPpg, mudPpg, shoe.ft);
}

function margin(x: number): number {
  return Number.isFinite(x) ? x : NO_MARGIN;
}

function round1(x: number): number {
  return Math.round(x * 10) / 10;
}

function round2(x: number): number {
  return Math.round(x * 100) / 100;
}

/** A casing job's hours: the pipe handler speeds the trips and the run; the cement sets in its own time. */
function casingJobHours(state: TourState): number {
  const c = casingTuning;
  return (state.holeDepthFt / 1000) * (drill.bit.tripHoursPer1000Ft * tripFactor(state.kit) + c.runHoursPer1000Ft * casingRunFactor(state.kit)) + c.cementHours;
}

/**
 * Starts the casing job at a casing point: paid once (even if a shut-in
 * interrupts it and it starts again), then the bit trips out, the casing is
 * run and cemented, and the bit trips back in. Offshore the casing comes
 * aboard by crane first.
 */
function startCasingJob(state: TourState, well: WellSpec, region: RegionSpec, streams: RngStreams): void {
  const c = casingTuning;
  const ft = state.holeDepthFt;
  if (!state.casing.paid) {
    state.money.casing += ft * c.dollarsPerFt + c.cementJobDollars;
    state.casing.paid = true;
  }
  craneLift(state, well, region, streams.incident);
  const hours = casingJobHours(state);
  state.mode = 'casing';
  state.modeSecondsLeft = hours * 3600;
  pullCall(state, well);
  say(state.radio, state.seconds, 'toolpush', 'radio.casingStart', 'info', { hours: round1(hours) }, 0);
}
