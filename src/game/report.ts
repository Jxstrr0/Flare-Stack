// The end-of-well report (plan v2.1, milestone 5): what the player gets when
// a well is handed over or lost, and what the share card draws.
//
// Pure: no DOM. It turns the finished tour and the money settled by
// src/game/economy.ts into plain numbers and string ids; src/ui/report.ts
// lays them out and src/ui/shareCard.ts draws them.

import { wallClock } from '../sim/clock';
import type { Incident } from '../sim/incidents';
import type { KickGrade, KickRecord } from '../sim/kill';
import { getWell, spent, type LostReason, type TourState } from '../sim/tour';
import { kickReport } from '../sim/killtour';
import { inZonePct } from '../sim/pathtour';
import { dayworkCostRate, parFor, type ParPoint } from '../sim/plan';
import type { Settlement } from './economy';

export type { Settlement };

/** How the well went, in one word: the report's chip and the share card's colour. */
export type Verdict = 'clean' | 'handedOver' | 'handedBack' | 'writeUp' | 'suspended' | 'lost';

export interface ReportKick {
  n: number;
  kick: KickRecord;
  grade: KickGrade;
}

export interface WellReport {
  wellId: string;
  region: string;
  rig: string;
  verdict: Verdict;
  lostReason: LostReason | null;
  /** Calendar of the tour: where it started and where it ended. */
  started: { month: number; day: number; hour: number; minute: number };
  ended: { month: number; day: number; hour: number; minute: number };
  /** Rig hours on the well, and par (the hours an expert crew would need for the plan). */
  hours: number;
  parHours: number;
  /** Hours over (+) or under (-) par, less the hours the operator's weather took on daywork, as the pay counts them. */
  vsPar: number;
  /** Daywork offshore: the hours waited on weather, left out of `vsPar` (absent when there were none). */
  weatherHours?: number;
  depthFt: number;
  tdFt: number;
  /** Casing strings set on the way down (the surface casing was already in). */
  casingSet: number;
  bits: number;
  /** The plan's budget (the operator's on daywork, the fee at TD otherwise) and the well's cost. */
  budget: number;
  spent: number;
  settlement: Settlement;
  kicks: ReportKick[];
  grades: Record<KickGrade, number>;
  maxGainBbl: number;
  maxCasingPsi: number;
  shutIns: number;
  /** Drilled with an assist on (milestone 6): a small mark on the report. */
  assisted: boolean;
  /** A practice run of a lost career well: nothing was paid (left out on other reports). */
  practice?: boolean;
  /** A horizontal well: the share of its lateral drilled in the target zone, % (null otherwise; left out on reports made before it). */
  inZonePct?: number | null;
  /** The crew's incidents this tour, in order (milestone 6, src/sim/crew.ts). */
  incidents: Incident[];
  /**
   * The drilling curve: depth against hours as the tour logged it (null with
   * fewer than two points, as on a tour saved before the log), and par's.
   */
  log: { hours: number[]; depthFt: number[] } | null;
  par: { hours: number[]; depthFt: number[] };
}

/** Builds the report from a finished (or lost) tour. */
export function buildReport(tour: TourState, settlement: Settlement): WellReport {
  const well = getWell(tour.wellId);
  const hours = tour.seconds / 3600;
  const parHours = settlement.parHours;
  const kicks = kickReport(tour).map((k, i) => ({ n: i + 1, ...k }));
  const grades: Record<KickGrade, number> = { good: 0, fair: 0, writeUp: 0 };
  for (const k of kicks) grades[k.grade] += 1;
  const weatherHours = operatorWeather(tour);
  const vsPar = hours - weatherHours - parHours;
  const start = well.start;
  const startClock = { month: start.month, day: start.day, hour: Math.floor(start.minute / 60), minute: start.minute % 60 };
  const log =
    tour.log.seconds.length > 1 ? { hours: tour.log.seconds.map((s) => s / 3600), depthFt: [...tour.log.depthFt] } : null;
  // Par's curve for the plan the well was drilled on (src/sim/plan.ts).
  const parCurve = parFor(well, tour.plan).curve;
  return {
    wellId: well.id,
    region: well.region,
    rig: well.rig,
    verdict: verdictOf(tour, grades, vsPar),
    lostReason: tour.lost?.reason ?? null,
    started: startClock,
    ended: wallClock(tour),
    hours,
    parHours,
    vsPar,
    ...(weatherHours > 0 ? { weatherHours } : {}),
    depthFt: tour.holeDepthFt,
    tdFt: well.tdFt,
    casingSet: tour.casing.next,
    bits: tour.bit.count,
    budget: tour.plan.budget,
    spent: spent(tour),
    settlement,
    kicks,
    grades,
    maxGainBbl: tour.stats.maxGainBbl,
    maxCasingPsi: tour.stats.maxCasingPsi,
    shutIns: tour.stats.shutIns,
    assisted: tour.assistedEver,
    ...(tour.practice ? { practice: true } : {}),
    inZonePct: inZonePct(tour),
    incidents: tour.crew.incidents.map((i) => ({ ...i })),
    log,
    par: { hours: parCurve.map((p) => p.hours), depthFt: parCurve.map((p) => p.depthFt) },
  };
}

/**
 * Lost beats everything; a write-up kick marks the well; a well at or under
 * par and inside the plan's budget with no write-up is clean.
 */
export function verdictOf(tour: TourState, grades: Record<KickGrade, number>, vsPar: number): Verdict {
  if (tour.lost) return 'lost';
  // The ice road went soft first (Frostbank): the well waits for next winter.
  if (tour.arctic?.stranded) return 'suspended';
  if (grades.writeUp > 0) return 'writeUp';
  // A call-out: the kick killed, the well back with its own crew (par and budget are the whole well's).
  if (tour.chair) return 'handedBack';
  // A clean well is under par and budget with nobody hurt (a near miss is not an injury).
  const hurt = tour.crew.incidents.some((i) => i.kind !== 'nearMiss');
  // The operator pays for its weather on daywork, so it isn't in the budget either (settle in economy.ts).
  const weather = operatorWeather(tour);
  const cost = spent(tour) - (weather > 0 ? weather * dayworkCostRate(getWell(tour.wellId), tour.plan) : 0);
  if (!hurt && cost <= tour.plan.budget && vsPar <= 0) return 'clean';
  return 'handedOver';
}

/** Hours waited on weather that don't count against the crew: daywork's, the operator's sea (docs/ECONOMY.md). */
function operatorWeather(tour: TourState): number {
  return tour.plan.contract === 'daywork' ? (tour.sea?.waitSeconds ?? 0) / 3600 : 0;
}

/** Par's drilling curve for a plan, worked out once (the cab asks every frame). */
const parCurves = new WeakMap<TourState['plan'], readonly ParPoint[]>();

/**
 * How the well is going against par's drilling curve right now, hours: under
 * nothing is ahead, over is behind, 0 is level with it. Par sits at the same
 * depth for a while on a connection or a casing job, and anywhere in that
 * wait counts as level. Ends where the report's own "over par" does.
 */
export function paceHours(tour: TourState): number {
  const well = getWell(tour.wellId);
  let curve = parCurves.get(tour.plan);
  if (!curve) parCurves.set(tour.plan, (curve = parFor(well, tour.plan).curve));
  const hours = tour.seconds / 3600 - operatorWeather(tour);
  const { first, last } = hoursAtDepth(curve, tour.holeDepthFt);
  return hours < first ? hours - first : hours > last ? hours - last : 0;
}

/** When a drilling curve gets to a depth, and when it leaves it. Pure. */
export function hoursAtDepth(curve: readonly ParPoint[], depthFt: number): { first: number; last: number } {
  let first: number | null = null;
  let last = 0;
  let before: ParPoint | null = null;
  for (const p of curve) {
    if (first === null && p.depthFt >= depthFt) {
      const span = before ? p.depthFt - before.depthFt : 0;
      first = before && span > 0 ? before.hours + ((p.hours - before.hours) * (depthFt - before.depthFt)) / span : p.hours;
      last = first;
    }
    if (p.depthFt <= depthFt) last = Math.max(last, p.hours);
    before = p;
  }
  return { first: first ?? last, last };
}

/** The share card's file name: no player details, just the game, the well and the player's local date. */
export function shareFileName(wellId: string, today: Date): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const d = `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`;
  return `flarestack-${wellId.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}-${d}.png`;
}

// --- Well history: your runs on the same well (localStorage, not the save) ---
//
// Each finished or lost tour adds a line under its well, so the report can
// set this run beside earlier ones on the same well (the lesson wells, the
// practice well, a lost well tried again). Kept for the player like the
// explainers (flarestack.history.v1), not in the save: it carries over to a
// new career, and a save code never holds it.

export const HISTORY_KEY = 'flarestack.history.v1';
/** Runs kept per well, newest first, and wells kept in all (the oldest go first). */
const RUNS_PER_WELL = 10;
const WELLS_KEPT = 60;

export interface WellRun {
  /** Tells one tour from another: its seed and how long it ran. */
  id: string;
  /** The player's local date it ended, YYYY-MM-DD. */
  day: string;
  verdict: Verdict;
  hours: number;
  profit: number;
  depthFt: number;
}

type History = Record<string, WellRun[]>;

function readHistory(storage: Pick<Storage, 'getItem'> | null): History {
  try {
    const raw: unknown = JSON.parse(storage?.getItem(HISTORY_KEY) ?? '{}');
    return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? (raw as History) : {};
  } catch {
    return {};
  }
}

/** Tells one tour from another in the history: its seed and how long it ran. */
export function runId(tour: TourState): string {
  return `${tour.seed}:${Math.round(tour.seconds)}`;
}

/** A finished tour's line for the history. `today` is the player's date. */
export function runOf(tour: TourState, report: WellReport, today: Date): WellRun {
  const pad = (n: number): string => String(n).padStart(2, '0');
  return {
    id: runId(tour),
    day: `${today.getFullYear()}-${pad(today.getMonth() + 1)}-${pad(today.getDate())}`,
    verdict: report.verdict,
    hours: report.hours,
    profit: report.settlement.profit,
    depthFt: report.depthFt,
  };
}

/** Adds a run under its well, once (a reload of a finished tour doesn't add it again). */
export function recordRun(storage: Pick<Storage, 'getItem' | 'setItem'> | null, wellId: string, run: WellRun): void {
  const history = readHistory(storage);
  const runs = Array.isArray(history[wellId]) ? history[wellId]! : [];
  if (runs.some((r) => r.id === run.id)) return;
  delete history[wellId];
  // The well goes last, so the first keys are the wells played longest ago.
  history[wellId] = [run, ...runs].slice(0, RUNS_PER_WELL);
  const wells = Object.keys(history);
  for (const old of wells.slice(0, Math.max(0, wells.length - WELLS_KEPT))) delete history[old];
  try {
    storage?.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    // Full or blocked: the history just doesn't grow this time.
  }
}

/** This player's runs on a well, newest first (only well-formed lines). */
export function runsOn(storage: Pick<Storage, 'getItem'> | null, wellId: string): WellRun[] {
  const runs = readHistory(storage)[wellId];
  if (!Array.isArray(runs)) return [];
  return runs.filter((r): r is WellRun => r !== null && typeof r === 'object' && typeof r.id === 'string' && typeof r.verdict === 'string' && Number.isFinite(r.hours) && Number.isFinite(r.profit));
}
