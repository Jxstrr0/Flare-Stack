// The daily tour (plan v2.1, milestone 12; docs/DAILY.md): one well a day on
// a shared seed, so every player drills the same rock that day.
//
// The well is a template from src/data/tuning/daily.json, picked from the
// date alone, generated with the seed `daily-YYYY-MM-DD`. Its id therefore
// ends `~daily-YYYY-MM-DD` (src/sim/templates.ts), which is how a save knows
// it holds a daily tour: no new field in the save.
//
// The day turns over at midnight Saskatoon time. Only the first finish of
// the day counts; the result stays on this phone (localStorage flarestack.daily.v1).
// Only a player who joins the leaderboard sends a score (src/game/board.ts).
//
// Pure except for the three small storage helpers at the bottom.

import tuning from '../data/tuning/daily.json';
import type { IncidentKind } from '../sim/incidents';
import type { KickGrade } from '../sim/kill';
import { templateById, type WellTemplate } from '../sim/templates';
import type { Verdict, WellReport } from './report';
import type { SaveData } from './save/migrations';

/** A daily date, `YYYY-MM-DD`, in Saskatoon time. */
export type DailyDate = string;

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const WELL = /~daily-(\d{4}-\d{2}-\d{2})$/;

/** Today's daily date for this moment: the calendar date in Saskatoon (UTC-6 all year). */
export function dailyDate(now: Date): DailyDate {
  const shifted = new Date(now.getTime() + tuning.utcOffsetHours * 3600_000);
  return shifted.toISOString().slice(0, 10);
}

/** The day of the week of a daily date, 0 Sunday to 6 Saturday. */
function weekday(date: DailyDate): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay();
}

/** Days since 1970-01-01 for a daily date (a whole number, the same everywhere). */
function dayNumber(date: DailyDate): number {
  return Math.round(Date.parse(`${date}T00:00:00Z`) / 86_400_000);
}

/** The day before a daily date. */
export function dayBefore(date: DailyDate): DailyDate {
  return new Date((dayNumber(date) - 1) * 86_400_000).toISOString().slice(0, 10);
}

/** True on Saturday and Sunday, when the daily well is a deeper weekend well. */
export function isWeekend(date: DailyDate): boolean {
  const d = weekday(date);
  return d === 0 || d === 6;
}

/**
 * The day's template: weekdays take the weekday pool's wells in turn and
 * weekends the weekend pool's, so every well comes round (eight weekday
 * wells in eight weekdays). It depends on the date alone.
 */
export function dailyTemplate(date: DailyDate): WellTemplate {
  const n = dayNumber(date);
  // 1970-01-01 was a Thursday: count weeks from the Monday before it.
  const week = Math.floor((n + 3) / 7);
  const day = (n + 3) % 7; // 0 Monday to 6 Sunday
  const pool = day >= 5 ? tuning.weekendPool : tuning.weekdayPool;
  const turn = day >= 5 ? week * 2 + (day - 5) : week * 5 + day;
  const id = pool[turn % pool.length] as string;
  const template = templateById(id);
  if (!template) throw new Error(`daily.json names a template that doesn't exist: ${id}`);
  return template;
}

/** The seed for a day's well and tour. */
export function dailySeed(date: DailyDate): string {
  return `daily-${date}`;
}

/** The daily date a well id belongs to, or null for any other well. */
export function dailyDateOf(wellId: string): DailyDate | null {
  const date = WELL.exec(wellId)?.[1];
  return isDate(date) ? date : null;
}

export function isDailyWell(wellId: string): boolean {
  return dailyDateOf(wellId) !== null;
}

// ------------------------------------------------------------------ score

export type ScorePart = 'handedOver' | 'par' | 'money' | 'kicks' | 'safety';

export interface DailyScore {
  total: number;
  /** Each part's points, in the order the card lists them (zero parts left out). */
  parts: { part: ScorePart; points: number }[];
}

const clamp = (x: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, x));

/** The day's score from the finished well's report (daily.json `score`). */
export function dailyScore(report: WellReport): DailyScore {
  const s = tuning.score;
  if (report.verdict === 'lost') return { total: 0, parts: [] };
  const parPct = report.parHours > 0 ? (report.vsPar / report.parHours) * 100 : 0;
  const budgetShare = report.budget > 0 ? (report.budget - report.spent) / report.budget : 0;
  let kicks = 0;
  for (const k of report.kicks) kicks += s.kick[k.grade as KickGrade];
  let safety = 0;
  for (const i of report.incidents) safety += s.incident[i.kind as IncidentKind];
  const raw: { part: ScorePart; points: number }[] = [
    { part: 'handedOver', points: s.handedOver },
    // Under par (vsPar below 0) earns points; over par loses them.
    { part: 'par', points: Math.round(clamp(-parPct * s.perPctPar, -s.parCap, s.parCap)) },
    { part: 'money', points: Math.round(clamp(budgetShare * s.moneyPoints, -s.moneyCap, s.moneyCap)) },
    { part: 'kicks', points: kicks },
    { part: 'safety', points: safety },
  ];
  const parts = raw.filter((p) => p.points !== 0);
  const total = Math.max(0, parts.reduce((sum, p) => sum + p.points, 0));
  return { total, parts };
}

// ---------------------------------------------------------------- results

export interface DailyResult {
  date: DailyDate;
  template: string;
  score: number;
  verdict: Verdict;
  assisted: boolean;
  /** The run's depth against hours, thinned to a few points: the line to beat next time this well type comes round. */
  line?: DailyLine;
}

export interface DailyLine {
  hours: number[];
  depthFt: number[];
}

export interface DailyRecord {
  /** Each day's first finished run, oldest first, the last keepDays days. */
  results: DailyResult[];
  /** The longest streak so far, kept here because old days are trimmed (it earns rig paint, src/game/rigLook.ts). */
  longest?: number;
}

/** A real day, not only the shape of one: the streak counts back day by day. */
const isDate = (v: unknown): v is DailyDate => typeof v === 'string' && DATE.test(v) && !Number.isNaN(dayNumber(v));

/** Keeps a record sane: junk entries are dropped, old days trimmed. */
export function cleanRecord(raw: unknown): DailyRecord {
  if (!raw || typeof raw !== 'object') return { results: [] };
  const r = raw as Partial<DailyRecord>;
  const results = Array.isArray(r.results)
    ? r.results.filter(
        (x): x is DailyResult =>
          !!x && typeof x === 'object' && isDate(x.date) && Number.isFinite(x.score) && typeof x.template === 'string' && (x.verdict === undefined || typeof x.verdict === 'string'),
      )
    : [];
  for (const x of results) if (x.line && !isLine(x.line)) delete x.line;
  const longest = Number.isInteger(r.longest) && (r.longest as number) > 0 ? { longest: r.longest as number } : {};
  return { results: results.slice(-tuning.keepDays), ...longest };
}

function isLine(x: DailyLine): boolean {
  const numbers = (a: unknown): a is number[] => Array.isArray(a) && a.length > 1 && a.every((n) => Number.isFinite(n));
  return numbers(x.hours) && numbers(x.depthFt) && x.hours.length === x.depthFt.length;
}

/**
 * The record with a finished run added. Only the day's first finish counts:
 * a run part-way through is kept while the player is away (it can't be
 * started over), and a replay after the day has a score is practice.
 */
export function addResult(record: DailyRecord, result: DailyResult): DailyRecord {
  if (record.results.some((r) => r.date === result.date)) return record;
  const next = { ...record, results: [...record.results, result].slice(-tuning.keepDays) };
  return { ...next, longest: longestStreak(next) };
}

export function resultFor(record: DailyRecord, date: DailyDate): DailyResult | null {
  return record.results.find((r) => r.date === date) ?? null;
}

/**
 * Days in a row with a finished daily, counting back from today (or from
 * yesterday, so a streak isn't broken before today's tour is played). A lost
 * well still counts as a day played.
 */
export function streak(record: DailyRecord, today: DailyDate): number {
  const days = new Set(record.results.map((r) => dayNumber(r.date)));
  let n = dayNumber(today);
  if (!days.has(n)) n -= 1;
  let count = 0;
  while (days.has(n)) {
    count += 1;
    n -= 1;
  }
  return count;
}

/** The most days in a row ever: the kept figure, or a longer run still in the results. */
export function longestStreak(record: DailyRecord): number {
  return Math.max(record.longest ?? 0, ...record.results.map((r) => streak(record, r.date)));
}

/** A finished run's drilling curve, thinned to daily.json `linePoints` so 60 days of them stay small. */
export function lineOf(report: WellReport): DailyLine | null {
  const log = report.log;
  if (!log) return null;
  const last = log.hours.length - 1;
  const points = Math.min(last + 1, tuning.linePoints);
  const at = Array.from({ length: points }, (_, i) => Math.round((i * last) / (points - 1)));
  return { hours: at.map((i) => Math.round((log.hours[i] as number) * 100) / 100), depthFt: at.map((i) => Math.round(log.depthFt[i] as number)) };
}

/** The verdicts of a well drilled to TD: only those runs set a time to beat. */
const REACHED_TD: readonly Verdict[] = ['clean', 'handedOver', 'writeUp'];

/**
 * The player's fastest daily on this well type, or null when there's none yet.
 * `except` leaves out one day: a run never has to beat itself.
 */
export function lineToBeat(record: DailyRecord, template: string, except: DailyDate | null = null): (DailyResult & { line: DailyLine }) | null {
  const runs = record.results.filter(
    (r): r is DailyResult & { line: DailyLine } => !!r.line && r.template === template && r.date !== except && REACHED_TD.includes(r.verdict),
  );
  return runs.length === 0 ? null : runs.reduce((a, b) => (hoursOf(b.line) < hoursOf(a.line) ? b : a));
}

/** How long a kept run took, in hours. */
export function hoursOf(line: DailyLine): number {
  return line.hours[line.hours.length - 1] as number;
}

export function best(record: DailyRecord): DailyResult | null {
  let top: DailyResult | null = null;
  for (const r of record.results) if (!top || r.score > top.score) top = r;
  return top;
}

// ---------------------------------------------------------------- storage

/** The daily results on this phone. */
export const DAILY_KEY = 'flarestack.daily.v1';
/** The tour the player left to play the daily, put back when they go back to it. */
export const HOME_KEY = 'flarestack.daily.home.v1';
/** A daily tour part-way through, kept while the player goes back to their own tour. */
export const RUN_KEY = 'flarestack.daily.run.v1';

function read(key: string): unknown {
  try {
    const text = localStorage.getItem(key);
    return text ? JSON.parse(text) : null;
  } catch {
    return null;
  }
}

/** False if it didn't go in: storage full or blocked. */
function write(key: string, value: unknown): boolean {
  try {
    if (value === null) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export function loadRecord(): DailyRecord {
  return cleanRecord(read(DAILY_KEY));
}

export function saveRecord(record: DailyRecord): void {
  write(DAILY_KEY, record);
}

/** Kept saves the storage had no room for: held here, so this visit at least has them. */
const unwritten = new Map<string, SaveData>();

/** A kept save (the home tour or a daily run), raw: the caller runs it through migrate(). */
export function loadKept(key: typeof HOME_KEY | typeof RUN_KEY): unknown {
  return unwritten.get(key) ?? read(key);
}

export function keep(key: typeof HOME_KEY | typeof RUN_KEY, save: SaveData | null): void {
  unwritten.delete(key);
  // An older one never stands in for one that didn't fit.
  write(key, null);
  if (!save) return;
  if (!write(key, save)) unwritten.set(key, save);
}
