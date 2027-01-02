// The end-of-well report card (plan v2.1, milestone 5).
//
// Two halves: reportView() turns the report from src/game/report.ts into the
// words and numbers the card shows, in the player's units (pure, so it can be
// tested without a page), and createReport() builds the card itself. The
// share card (src/ui/shareCard.ts) draws from the same view.

import { t, tDynamic } from '../data/strings';
import economy from '../data/tuning/economy.json';
import type { Settlement } from '../game/economy';
import type { IncidentKind } from '../sim/incidents';
import type { KickGrade, KickRecord } from '../sim/kill';
import { shareFileName, type WellReport, type WellRun } from '../game/report';
import { board } from '../game/board';
import { dailyDateOf, dailyScore, hoursOf, lineToBeat, resultFor, type DailyDate, type DailyRecord } from '../game/daily';
import { placeLine } from './board';
import { dayLabel, streakLine } from './daily';
import type { ExplainerId } from '../game/explainers';
import { wellName } from '../game/wellname';
import { getWell } from '../sim/tour';
import { countTo } from './motion';
import { el, setData, setText, svg } from './dom';
import { num, type Formatter } from './format';

/** White normal, amber warning, red danger: the one accent per meaning. */
export type ReportLevel = 'ok' | 'warn' | 'danger';

export interface ReportView {
  /** For the share card's file name. */
  wellId: string;
  /** Well · region · rig. */
  kicker: string;
  title: string;
  /** The title's accent: clean and handed-over wells are normal, a write-up amber, a lost well red. */
  level: ReportLevel;
  /** The small "Assisted" mark, or null for a well drilled with no assist. */
  assisted: string | null;
  /** A horizontal well's in-zone share for the share card's chip (amber under the operator's bar), or null. */
  inZone: { chip: string; level: ReportLevel } | null;
  /** How the well was lost and why, or what earned the write-up, or null. */
  note: string | null;
  /** The stamp on the profit box for a well that went well ("Clean well"), or null. */
  stamp: string | null;
  /** The big number: the profit (or loss) on the well. */
  hero: { label: string; value: string; level: ReportLevel };
  /** Hours on the well, and against par when there is one. */
  heroNote: string;
  rows: [string, string][];
  /**
   * The drilling curve, you against par: points scaled 0 to 1 (x is time
   * across, y is depth down from where the tour started to TD), with labels.
   * Null when the tour has no log yet (a save from before the log).
   */
  curve: {
    title: string;
    you: [number, number][];
    par: [number, number][];
    /** A daily tour's line to beat: the player's fastest earlier run on this well type. */
    best: { points: [number, number][]; label: string } | null;
    youLabel: string;
    parLabel: string;
    topLabel: string;
    bottomLabel: string;
    hoursLabel: string;
  } | null;
  /** Four short numbers for the share card's tiles: depth, rig time, kicks, biggest gain. */
  tiles: [string, string][];
  /** The money settled under the contract: what Sundog was paid, what it paid, the profit. */
  money: { title: string; rows: [string, string][]; total: [string, string] };
  /** Reputation gained or lost, with the reasons. */
  reputation: { title: string; reasons: string[] };
  /**
   * The crew's safety this tour: a summary line, a line for each recordable
   * or lost-time incident, and a short chip for the share card. Amber for a
   * recordable, red for a lost-time incident.
   */
  safety: { title: string; summary: string; lines: string[]; chip: string; level: ReportLevel };
  kicks: { text: string; grade: string; level: ReportLevel }[];
  /** On a daily tour (docs/DAILY.md): the day's score, part by part. Null on any other well. */
  daily: { date: DailyDate; title: string; rows: [string, string][]; total: [string, string]; streak: string | null } | null;
}

/** One kick in words: size, method, casing against MAASP and how it ended (the grade is its own chip). */
export function kickLine(kick: KickRecord, n: number, f: Formatter): string {
  if (kick.ignored) return t('report.kickIgnored', { n: num(n), size: f.full(f.volume, kick.sizeBbl) });
  const ending =
    kick.deadAt !== null
      ? t('done.kick.dead', { hours: num((kick.deadAt - kick.shutInAt) / 3600, 1) })
      : kick.openedLive
        ? t('done.kick.openedLive')
        : t('done.kick.notKilled');
  const method =
    kick.method === null
      ? t('kill.method.none')
      : t(kick.method === 'waitWeight' ? 'kill.method.waitWeight' : 'kill.method.drillers');
  return t('report.kick', {
    n: num(n),
    size: f.full(f.volume, kick.sizeBbl),
    method,
    casing: f.full(f.pressure, kick.maxCasingPsi),
    maasp: f.full(f.pressure, kick.maaspPsi),
    ending,
  });
}

/**
 * What went wrong with the kick that marked the well, and what to do next
 * time, in plain words: the last write-up, or null. A kick left flowing by
 * opening up live is told as the opening up, which is where it started.
 */
export function whyLine(kicks: WellReport['kicks'], f: Formatter): string | null {
  const bad = kicks.filter((k) => k.grade === 'writeUp').map((k) => k.kick);
  const last = bad.at(-1);
  if (!last) return null;
  const before = bad.at(-2);
  if (last.openedLive || (last.ignored && before?.openedLive)) return t('report.why.openedLive');
  if (last.ignored) return t('report.why.ignored', { size: f.full(f.volume, last.sizeBbl) });
  if (last.maxCasingPsi > last.maaspPsi) return t('report.why.overShoe', { casing: f.full(f.pressure, last.maxCasingPsi), limit: f.full(f.pressure, last.maaspPsi) });
  return t('report.why.big', { size: f.full(f.volume, last.sizeBbl) });
}

/** The outcomes that get a stamp on the report (not a write-up, a wait or a loss). */
const STAMPED: readonly string[] = ['clean', 'handedOver', 'handedBack'];

const GRADE_LEVEL: Record<KickGrade, ReportLevel> = { good: 'ok', fair: 'warn', writeUp: 'danger' };

/**
 * The report in words, in the player's units. `rigName` is the career rig's
 * name (src/game/rigLook.ts), for the line at the top and the share card;
 * null off the career. `record` is the phone's daily results, on a daily well.
 */
export function reportView(report: WellReport, f: Formatter, rigName: string | null = null, record: DailyRecord | null = null): ReportView {
  const lost = report.verdict === 'lost';
  const s = report.settlement;
  return {
    wellId: report.wellId,
    kicker: t(getWell(report.wellId).legend ? 'report.kickerLegend' : 'report.kicker', {
      well: wellName(getWell(report.wellId)),
      region: tDynamic(`region.${report.region}`),
      rig: rigName ? t('report.rigNamed', { name: rigName, rig: tDynamic(`report.rig.${report.rig}`).toLowerCase() }) : tDynamic(`report.rig.${report.rig}`),
    }),
    title: tDynamic(`report.title.${report.verdict}`),
    level: lost ? 'danger' : report.verdict === 'writeUp' || report.verdict === 'suspended' ? 'warn' : 'ok',
    stamp: STAMPED.includes(report.verdict) ? tDynamic(`report.stamp.${report.verdict}`) : null,
    // The small mark: Assisted, Practice run, or both.
    assisted: [report.assisted ? t('report.assisted') : '', report.practice ? t('report.practice') : ''].filter(Boolean).join(' · ') || null,
    inZone:
      report.inZonePct === null || report.inZonePct === undefined
        ? null
        : { chip: t('report.inZoneChip', { pct: num(report.inZonePct) }), level: report.inZonePct < economy.reputation.outOfZoneUnderPct ? 'warn' : 'ok' },
    note: [outcomeNote(report), lost || report.verdict === 'writeUp' ? whyLine(report.kicks, f) : null].filter(Boolean).join(' ') || null,
    hero: hero(report, f),
    heroNote: heroNote(report),
    rows: rows(report, f),
    curve: curveView(report, f, record),
    tiles: [
      [t('report.depth'), f.full(f.depth, report.depthFt)],
      [t('done.time'), t('done.hours', { hours: num(report.hours, 1) })],
      [t('report.kicks'), num(report.kicks.length)],
      [t('done.maxGain'), f.full(f.volume, report.maxGainBbl)],
    ],
    money: { ...moneyView(s, f), ...(report.practice ? { title: t('report.moneyPractice') } : {}) },
    // A practice run counts for nothing on the career.
    reputation: report.practice
      ? { title: t('report.repPractice'), reasons: [] }
      : { title: t('report.reputation', { change: signedNum(s.reputation.change) }), reasons: repReasons(s) },
    safety: safetyView(report),
    kicks: report.kicks.map((k) => ({
      text: kickLine(k.kick, k.n, f),
      grade: tDynamic(`kill.grade.${k.grade}`),
      level: GRADE_LEVEL[k.grade],
    })),
    daily: dailyView(report, record),
  };
}

/** How the well was lost, suspended or handed back, or null for one that went to plan. */
function outcomeNote(report: WellReport): string | null {
  if (report.lostReason) return tDynamic(`done.lost.${report.lostReason}`);
  if (report.verdict === 'suspended') return t('done.suspended');
  return report.verdict === 'handedBack' ? t('done.handedBack') : null;
}

/** One line of the well history: a run on this well, with a chip for this run or the best one. */
export interface RunLine {
  text: string;
  chip: string | null;
}

/**
 * Your runs on this well, newest first, for the report (src/game/report.ts
 * runsOn): up to five, each with its date, result, rig hours and money.
 * Empty until there's an earlier run to set this one beside.
 */
export function runLines(runs: readonly WellRun[], currentId: string, f: Formatter): RunLine[] {
  if (runs.length < 2) return [];
  // The best: the most money on a well that was handed over (lost and suspended wells don't count).
  const finished = runs.filter((r) => r.verdict !== 'lost' && r.verdict !== 'suspended');
  const best = finished.length > 1 ? finished.reduce((a, b) => (b.profit > a.profit ? b : a)) : null;
  return runs.slice(0, 5).map((r) => ({
    text: t('history.line', {
      day: dayLabel(r.day),
      verdict: tDynamic(`report.title.${r.verdict}`),
      hours: num(r.hours, 1),
      money: f.money(r.profit),
    }),
    chip: r.id === currentId ? t('history.thisRun') : r === best ? t('history.best') : null,
  }));
}

/** The daily tour's score box, or null for any other well. */
export function dailyView(report: WellReport, record: DailyRecord | null = null): ReportView['daily'] {
  const date = dailyDateOf(report.wellId);
  if (!date) return null;
  const score = dailyScore(report);
  const rows: [string, string][] =
    report.verdict === 'lost' ? [[t('daily.lostScore'), '']] : score.parts.map((p) => [tDynamic(`daily.part.${p.part}`), signedNum(p.points)]);
  return { date, title: t('daily.report', { day: dayLabel(date) }), rows, total: [t('daily.total'), num(score.total)], streak: record && streakLine(record, date) };
}

/** The safety section: counts by kind, worst first, and the injuries in a line each. */
export function safetyView(report: WellReport): ReportView['safety'] {
  const count = (kind: IncidentKind): number => report.incidents.filter((i) => i.kind === kind).length;
  const parts = (['lostTime', 'recordable', 'nearMiss'] as const)
    .filter((kind) => count(kind) > 0)
    .map((kind) => tDynamic(`report.safety.${kind}.${count(kind) === 1 ? 'one' : 'many'}`, { n: num(count(kind)) }));
  const lines = report.incidents
    .filter((i) => i.kind !== 'nearMiss')
    .map((i) =>
      t('report.safety.incident', {
        kind: tDynamic(`incident.kind.${i.kind}`),
        hours: num(i.atSeconds / 3600, 1),
        what: tDynamic(`incident.what.${i.what}`),
        task: tDynamic(`incident.task.${i.task}`),
      }),
    );
  return {
    title: t('report.safety'),
    summary: parts.length === 0 ? t('report.safety.none') : t('report.safety.list', { counts: parts.join(', ') }),
    lines,
    chip: parts.length === 0 ? t('share.safety.none') : parts.join(' · '),
    level: count('lostTime') > 0 ? 'danger' : count('recordable') > 0 ? 'warn' : 'ok',
  };
}

function signedNum(n: number): string {
  return n > 0 ? `+${num(n)}` : num(n);
}

function hero(report: WellReport, f: Formatter): ReportView['hero'] {
  const profit = report.settlement.profit;
  return {
    label: profit < 0 ? t('report.hero.loss') : t('report.hero.profit'),
    value: f.money(Math.abs(profit)),
    level: profit < 0 ? 'danger' : 'ok',
  };
}

/** Fee and bonus in, what Sundog paid out, and the profit. On daywork the operator pays the bits, mud and casing. */
function moneyView(s: Settlement, f: Formatter): ReportView['money'] {
  const rows: [string, string][] = [[tDynamic(`report.fee.${s.contract}`), f.money(s.fee)]];
  if (s.bonus !== 0) rows.push([t('report.bonus'), f.money(s.bonus)]);
  if (s.early !== 0) rows.push([t('report.early'), f.money(s.early)]);
  if (s.standby !== 0) rows.push([t('report.standby'), f.money(s.standby)]);
  if (s.term) rows.push([t(s.term.met ? 'report.term.met' : 'report.term.missed', { term: tDynamic(`career.twist.${s.term.id}.name`) }), f.money(s.term.dollars)]);
  rows.push([t('report.cost.rig'), f.money(-s.costs.rig)]);
  if (s.costs.repairs !== 0) rows.push([t(s.outcome === 'suspended' ? 'report.cost.stranded' : 'report.cost.repairs'), f.money(-s.costs.repairs)]);
  if (s.costs.steering !== 0) rows.push([t('report.cost.steering'), f.money(-s.costs.steering)]);
  if (s.consumablesPaidBy === 'operator') {
    rows.push([t('report.cost.consumables'), t('report.operatorPays')]);
  } else {
    for (const k of ['bits', 'mud', 'casing', 'other'] as const) {
      if (k !== 'other' || s.costs.other !== 0) rows.push([tDynamic(`report.cost.${k}`), f.money(-s.costs[k])]);
    }
  }
  return {
    title: t('report.money'),
    rows,
    total: [s.profit < 0 ? t('report.hero.loss') : t('report.hero.profit'), f.money(s.profit)],
  };
}

/** One line per kind of reason, so three clean kills read as one line with a count. */
function repReasons(s: Settlement): string[] {
  const byId = new Map<string, { count: number; change: number }>();
  for (const r of s.reputation.reasons) {
    const seen = byId.get(r.id) ?? { count: 0, change: 0 };
    byId.set(r.id, { count: seen.count + 1, change: seen.change + r.change });
  }
  return [...byId].map(([id, r]) =>
    t(r.count > 1 ? 'report.repReasonTimes' : 'report.repReason', {
      reason: tDynamic(`report.rep.${id}`),
      count: num(r.count),
      change: signedNum(r.change),
    }),
  );
}

/** On a daily tour: the player's fastest earlier run on this well type, to set beside this one. */
function bestLine(report: WellReport, record: DailyRecord | null): ReturnType<typeof lineToBeat> {
  const date = dailyDateOf(report.wellId);
  if (!date || !record) return null;
  // The day's own result is this very run, unless this is a practice replay.
  const mine = resultFor(record, date)?.line;
  const ended = report.log?.hours[report.log.hours.length - 1] ?? 0;
  const isThisRun = !!mine && Math.abs(hoursOf(mine) - ended) < 0.01;
  return lineToBeat(record, getWell(report.wellId).template ?? '', isThisRun ? date : null);
}

function curveView(report: WellReport, f: Formatter, record: DailyRecord | null): ReportView['curve'] {
  const log = report.log;
  if (!log) return null;
  const top = report.par.depthFt[0] ?? log.depthFt[0] ?? 0;
  const span = Math.max(1, report.tdFt - top);
  const best = bestLine(report, record);
  const maxHours = Math.max(best ? hoursOf(best.line) : 0, log.hours[log.hours.length - 1] ?? 0, report.par.hours[report.par.hours.length - 1] ?? 0, 0.1);
  const scale = (hours: number[], depth: number[]): [number, number][] =>
    hours.map((h, i) => [clamp01(h / maxHours), clamp01(((depth[i] ?? top) - top) / span)]);
  return {
    title: t('report.curve'),
    you: scale(log.hours, log.depthFt),
    par: scale(report.par.hours, report.par.depthFt),
    best: best ? { points: scale(best.line.hours, best.line.depthFt), label: t('report.curveBest', { day: dayLabel(best.date) }) } : null,
    youLabel: t('report.curveYou'),
    parLabel: t('report.curvePar'),
    topLabel: f.full(f.depth, top),
    bottomLabel: f.full(f.depth, report.tdFt),
    hoursLabel: t('done.hours', { hours: num(maxHours, 1) }),
  };
}

function clamp01(x: number): number {
  return Math.min(1, Math.max(0, x));
}

function heroNote(report: WellReport): string {
  const hours = t('report.hours', { hours: num(report.hours, 1) });
  // A lost or suspended well never reached TD, so par says nothing about it.
  // A call-out handed back never went to TD either.
  if (report.verdict === 'lost' || report.verdict === 'suspended' || report.verdict === 'handedBack') return hours;
  const off = Math.abs(report.vsPar);
  const par =
    off < 0.05
      ? t('report.onPar')
      : report.vsPar < 0
        ? t('report.underPar', { hours: num(off, 1) })
        : t('report.overPar', { hours: num(off, 1) });
  const weather = report.weatherHours ?? 0;
  if (weather >= 0.05) return t('report.heroNoteWeather', { hours, weather: num(weather, 1), par });
  return t('report.heroNote', { hours, par });
}

function rows(report: WellReport, f: Formatter): [string, string][] {
  const out: [string, string][] = [
    [t('report.depth'), t('report.depthOf', { depth: f.depth.value(report.depthFt), td: f.depth.value(report.tdFt), unit: f.depth.unit })],
    [t('done.time'), t('done.hours', { hours: num(report.hours, 1) })],
  ];
  if (report.inZonePct !== null && report.inZonePct !== undefined) out.push([t('report.inZone'), `${num(report.inZonePct)}%`]);
  out.push(
    [t('report.casingSet'), num(report.casingSet)],
    [t('done.bits'), num(report.bits)],
    [t('done.shutIns'), num(report.shutIns)],
    [t('done.maxGain'), f.full(f.volume, report.maxGainBbl)],
    [t('done.maxCasing'), f.full(f.pressure, report.maxCasingPsi)],
  );
  return out;
}

/** Where "another tour" leads from here (main.ts nextTour): a fresh well, the player's own tour after a daily, the job board or Kill school. */
export type NextTour = 'again' | 'myTour' | 'jobs' | 'school';

export interface ReportCard {
  root: HTMLElement;
  /** Fills the card for a finished well. */
  show(view: ReportView): void;
}

/** Taps on the button to go on are ignored for this long after the report opens. */
const GO_ON_GUARD_MS = 700;

/** The end-of-well card: it covers the cab once the well is handed over or lost. */
export function createReport(hooks: {
  onAgain: () => void;
  /** Where onAgain goes, for the button to say. */
  next?: () => NextTour;
  /** The daily tour's leaderboard (a daily well only, where there is a board). */
  onBoard?: (() => void) | undefined;
  /** Start the career. Offered ahead of another lesson when offerCareer says so (a lesson well handed over, no career yet). */
  onCareer?: () => void;
  offerCareer?: () => boolean;
  /** Try the lost well again (session.ts retryWell); the button shows only when canRetry says so. */
  onRetry?: () => void;
  canRetry?: () => boolean;
  /** Something to beat and something to reach, on a career well (careerview.ts aheadLines). */
  ahead?: () => RunLine[];
  /** Your runs on this well (runLines), read when the card shows. */
  runs?: () => RunLine[];
  /** The "How it really works" cards new to this player on the finished well (src/game/explainers.ts). */
  explainers?: () => ExplainerId[];
}): ReportCard {
  const kicker = el('p', { class: 'report__kicker' });
  const assisted = el('span', { class: 'report__assisted', hidden: true });
  const title = el('h2', { id: 'done-title', class: 'overlay__title report__title' });
  const note = el('p', { class: 'overlay__note', hidden: true });
  const heroLabel = el('span', { class: 'report__hero-label' });
  const heroValue = el('span', { class: 'report__hero-value' });
  const heroNoteEl = el('span', { class: 'report__hero-note' });
  // A stamp on a well handed over with nothing held against it (Kelbo's "flair" pass).
  const stamp = el('span', { class: 'report__stamp', 'aria-hidden': 'true', hidden: true });
  const heroBox = el('p', { class: 'report__hero' }, [heroLabel, heroValue, heroNoteEl, stamp]);
  // What to beat and what's next, right under the money: the reason to drill one more.
  const aheadList = el('ul', { class: 'report__kicks report__ahead', hidden: true });
  // The drilling curve: you (solid) against par (dashed), depth growing downward.
  const parLine = svg('polyline', { class: 'report__par', points: '', 'vector-effect': 'non-scaling-stroke' });
  const bestLineEl = svg('polyline', { class: 'report__best', points: '', 'vector-effect': 'non-scaling-stroke' });
  const youLine = svg('polyline', { class: 'report__you', points: '', 'vector-effect': 'non-scaling-stroke' });
  const curveTitle = el('figcaption', { class: 'overlay__subtitle' });
  const youKey = el('span', { class: 'report__key report__key--you' });
  const bestKey = el('span', { class: 'report__key report__key--best' });
  const parKey = el('span', { class: 'report__key report__key--par' });
  const topLabel = el('span');
  const bottomLabel = el('span');
  const hoursLabel = el('span');
  const curve = el('figure', { class: 'report__curve', hidden: true }, [
    curveTitle,
    el('div', { class: 'report__keys' }, [youKey, bestKey, parKey]),
    el('div', { class: 'report__plot' }, [
      el('span', { class: 'report__axis report__axis--top' }, [topLabel]),
      svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, [parLine, bestLineEl, youLine]),
      el('span', { class: 'report__axis report__axis--bottom' }, [bottomLabel, hoursLabel]),
    ]),
  ]);
  const list = el('dl', { class: 'summary' });
  // The daily tour's score, above the money (hidden on other wells).
  const dailyTitle = el('h3', { class: 'overlay__subtitle' });
  const dailyList = el('dl', { class: 'summary report__money' });
  const dailyStreak = el('p', { class: 'overlay__fine' });
  // Where the score stands on the leaderboard: it arrives after the report has opened, so it redraws by itself.
  const dailyPlace = el('p', { class: 'overlay__fine', role: 'status', hidden: !board.available });
  const syncPlace = (): void => {
    if (shown?.daily) setText(dailyPlace, placeLine(shown.daily.date));
  };
  board.listen('report', syncPlace);
  const dailyBox = el('div', { class: 'report__daily', hidden: true }, [dailyTitle, dailyList, dailyPlace, dailyStreak]);
  const moneyTitle = el('h3', { class: 'overlay__subtitle' });
  const moneyList = el('dl', { class: 'summary report__money' });
  const repTitle = el('h3', { class: 'overlay__subtitle' });
  const repList = el('ul', { class: 'overlay__kicks', hidden: true });
  const safetyTitle = el('h3', { class: 'overlay__subtitle' });
  const safetySummary = el('p', { class: 'report__safety' });
  const safetyList = el('ul', { class: 'overlay__kicks', hidden: true });
  // One line per kick, with its grade as a chip (the word says it; the colour only backs it up).
  const kicksTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('done.kicks')]);
  const kicks = el('ul', { class: 'report__kicks', hidden: true });
  // Your runs on this well: this one beside the earlier ones.
  const runsTitle = el('h3', { class: 'overlay__subtitle', hidden: true }, [t('history.title')]);
  const runsList = el('ul', { class: 'report__kicks', hidden: true });
  // "How it really works": a short card for each hazard met for the first
  // time, the first one open, the rest a tap away.
  const explainTitle = el('h3', { class: 'overlay__subtitle' }, [t('explain.title')]);
  const explainNote = el('p', { class: 'overlay__fine' }, [t('explain.note')]);
  const explainList = el('div', { class: 'report__explain' });
  const explainBox = el('section', { class: 'report__explain-box', hidden: true }, [explainTitle, explainNote, explainList]);
  const again = el('button', { class: 'big-button', type: 'button' }, [t('done.next.again')]);
  // The button to go on stands still at the foot of the card, near where the
  // cab's own buttons were, so a tap meant for the cab doesn't close a report
  // that has only just opened.
  let openedAt = 0;
  const goOn = (go?: () => void) => (): void => {
    if (performance.now() - openedAt >= GO_ON_GUARD_MS) go?.();
  };
  again.addEventListener('click', goOn(hooks.onAgain));
  const toBoard = el('button', { class: 'choice report__retry', type: 'button', hidden: true }, [t('board.title')]);
  toBoard.addEventListener('click', () => hooks.onBoard?.());
  // Try again: the same well and rock, for a lost well (a practice run on the career).
  const retry = el('button', { class: 'choice report__retry', type: 'button', hidden: true }, [t('report.retry')]);
  retry.addEventListener('click', () => hooks.onRetry?.());
  // The first tour and the lessons lead into the career (play audit, 21 Dec 2026).
  const careerNote = el('p', { class: 'overlay__note' }, [t('done.careerNote')]);
  const career = el('button', { class: 'big-button', type: 'button' }, [t('done.career')]);
  career.addEventListener('click', goOn(hooks.onCareer));
  // The foot of the card holds the one button to go on, so it is in reach without scrolling the report.
  const foot = el('div', { class: 'report__foot' });
  // Share: the report as a picture (src/ui/shareCard.ts), loaded only when asked for.
  const share = el('button', { class: 'choice report__share', type: 'button' }, [t('share.button')]);
  const shareNote = el('p', { class: 'overlay__fine', 'aria-live': 'polite' });
  let shown: ReportView | null = null;
  share.addEventListener('click', async () => {
    if (!shown || share.disabled) return;
    share.disabled = true;
    setText(shareNote, t('share.making'));
    try {
      const { shareReport } = await import('./shareCard');
      const result = await shareReport(shown, shareFileName(shown.wellId, new Date()));
      setText(shareNote, result === 'failed' ? t('share.failed') : result === 'downloaded' ? t('share.saved') : '');
    } catch {
      setText(shareNote, t('share.failed'));
    } finally {
      share.disabled = false;
    }
  });

  const actions = el('div', { class: 'report__actions' }, [share, toBoard, retry]);

  const root = el(
    'div',
    { class: 'overlay overlay--backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'done-title', hidden: true },
    [
      // Two columns on a wide screen (style.css, "Wide menus"): the well on
      // the left, the money, reputation and safety on the right.
      el('div', { class: 'overlay__card overlay__card--wide report' }, [
        el('div', { class: 'report__body split' }, [
          el('div', { class: 'split__col split__col--full' }, [el('div', { class: 'report__head' }, [kicker, assisted]), title, note]),
          el('div', { class: 'split__col' }, [heroBox, aheadList, curve, list]),
          el('div', { class: 'split__col split__col--right' }, [
            dailyBox,
            moneyTitle,
            moneyList,
            repTitle,
            repList,
            safetyTitle,
            safetySummary,
            safetyList,
            kicksTitle,
            kicks,
            runsTitle,
            runsList,
            explainBox,
            careerNote,
            actions,
            shareNote,
          ]),
        ]),
        foot,
      ]),
    ],
  );

  const runItem = (r: RunLine): Node => el('li', {}, [...(r.chip ? [el('span', { class: 'report__grade', 'data-level': 'ok' }, [r.chip])] : []), el('span', {}, [r.text])]);
  const pairs = (rows: [string, string][]): Node[] => rows.flatMap(([k, v]) => [el('dt', {}, [k]), el('dd', {}, [v])]);

  return {
    root,
    show(view) {
      shown = view;
      openedAt = performance.now();
      retry.hidden = !(hooks.canRetry?.() ?? false);
      // With the career on offer, another lesson steps down to a plain button.
      const offer = hooks.offerCareer?.() ?? false;
      careerNote.hidden = !offer;
      foot.replaceChildren(offer ? career : again);
      if (offer) actions.append(again);
      again.className = offer ? 'choice report__retry' : 'big-button';
      setText(again, offer ? t('done.lesson') : tDynamic(`done.next.${hooks.next?.() ?? 'again'}`));
      toBoard.hidden = !view.daily || !board.available || !hooks.onBoard;
      setText(shareNote, '');
      setText(kicker, view.kicker);
      assisted.hidden = !view.assisted;
      setText(assisted, view.assisted ?? '');
      setText(title, view.title);
      setData(title, 'level', view.level);
      note.hidden = !view.note;
      setText(note, view.note ?? '');
      setText(heroLabel, view.hero.label);
      // The profit counts up from nothing as the report opens.
      countTo(heroValue, view.hero.value, 0);
      setData(heroValue, 'level', view.hero.level);
      stamp.hidden = view.stamp === null;
      setText(stamp, view.stamp ?? '');
      setText(heroNoteEl, view.heroNote);
      const ahead = hooks.ahead?.() ?? [];
      aheadList.hidden = ahead.length === 0;
      aheadList.replaceChildren(...ahead.map(runItem));
      list.replaceChildren(...pairs(view.rows));

      curve.hidden = !view.curve;
      if (view.curve) {
        const pts = (p: [number, number][]): string => p.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ');
        youLine.setAttribute('points', pts(view.curve.you));
        parLine.setAttribute('points', pts(view.curve.par));
        setText(curveTitle, view.curve.title);
        setText(youKey, view.curve.youLabel);
        setText(parKey, view.curve.parLabel);
        bestLineEl.setAttribute('points', view.curve.best ? pts(view.curve.best.points) : '');
        bestKey.hidden = !view.curve.best;
        setText(bestKey, view.curve.best?.label ?? '');
        setText(topLabel, view.curve.topLabel);
        setText(bottomLabel, view.curve.bottomLabel);
        setText(hoursLabel, view.curve.hoursLabel);
      }

      dailyBox.hidden = !view.daily;
      syncPlace();
      if (view.daily) {
        setText(dailyTitle, view.daily.title);
        dailyStreak.hidden = !view.daily.streak;
        setText(dailyStreak, view.daily.streak ?? '');
        const [dk, dv] = view.daily.total;
        dailyList.replaceChildren(...pairs(view.daily.rows), el('dt', { class: 'report__total' }, [dk]), el('dd', { class: 'report__total' }, [dv]));
      }

      setText(moneyTitle, view.money.title);
      const [k, v] = view.money.total;
      moneyList.replaceChildren(
        ...pairs(view.money.rows),
        el('dt', { class: 'report__total' }, [k]),
        el('dd', { class: 'report__total' }, [v]),
      );

      setText(repTitle, view.reputation.title);
      repList.hidden = view.reputation.reasons.length === 0;
      repList.replaceChildren(...view.reputation.reasons.map((r) => el('li', {}, [r])));

      setText(safetyTitle, view.safety.title);
      setText(safetySummary, view.safety.summary);
      setData(safetySummary, 'level', view.safety.level);
      safetyList.hidden = view.safety.lines.length === 0;
      safetyList.replaceChildren(...view.safety.lines.map((line) => el('li', {}, [line])));

      kicksTitle.hidden = kicks.hidden = view.kicks.length === 0;
      const runs = hooks.runs?.() ?? [];
      runsTitle.hidden = runsList.hidden = runs.length === 0;
      runsList.replaceChildren(
        ...runs.map(runItem),
      );
      kicks.replaceChildren(
        ...view.kicks.map((k) =>
          el('li', {}, [
            el('span', { class: 'report__grade', 'data-level': k.level }, [k.grade]),
            el('span', {}, [k.text]),
          ]),
        ),
      );

      const cards = hooks.explainers?.() ?? [];
      explainBox.hidden = cards.length === 0;
      explainList.replaceChildren(
        ...cards.map((id, i) =>
          el('details', { class: 'report__explainer', open: i === 0 }, [
            el('summary', {}, [tDynamic(`explain.${id}.title`)]),
            el('p', {}, [tDynamic(`explain.${id}.body`)]),
          ]),
        ),
      );
    },
  };
}
