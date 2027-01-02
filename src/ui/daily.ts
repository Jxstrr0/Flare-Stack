// The Daily tour group on the pause card (milestone 12, docs/DAILY.md): today's
// well, your score and streak, and the button to play it or go back to your
// own tour. The rules are in src/game/daily.ts; main.ts swaps the tours.

import { t, tDynamic } from '../data/strings';
import { board } from '../game/board';
import {
  best,
  dailyDate,
  dailyDateOf,
  dailyTemplate,
  dailySeed,
  hoursOf,
  isWeekend,
  lineToBeat,
  loadKept,
  loadRecord,
  longestStreak,
  resultFor,
  RUN_KEY,
  streak,
  type DailyDate,
  type DailyRecord,
  type DailyResult,
} from '../game/daily';
import { nextStreakPaint, streakDays, SWATCHES } from '../game/rigLook';
import type { Session } from '../game/session';
import { wellName } from '../game/wellname';
import { generateWell } from '../sim/templates';
import { createBoardControls } from './board';
import { el, setText } from './dom';
import { num } from './format';

export interface DailyHooks {
  /** Play today's tour (or carry on with it). */
  onPlay(): void;
  /** Back to the tour the player left for the daily. */
  onLeave(): void;
}

/** "19 Dec" for a daily date. */
export function dayLabel(date: DailyDate): string {
  const [, m, d] = date.split('-').map(Number);
  return t('daily.day', { day: String(d), month: tDynamic(`month.${m}`) });
}

/** The line a friend sees: the day, the score and how it went. No player details. */
export function shareLine(result: DailyResult): string {
  return t('daily.shareText', { day: dayLabel(result.date), score: num(result.score), verdict: tDynamic(`daily.verdict.${result.verdict}`) });
}

/**
 * The streak and what it earns: the colour won today, or the next one to aim
 * for. Null before the first day.
 */
export function streakLine(record: DailyRecord, date: DailyDate): string | null {
  const days = streak(record, date);
  if (days === 0) return null;
  const won = SWATCHES.find((id) => streakDays(id) === days);
  if (won) return t('daily.streakWon', { days: num(days), paint: tDynamic(`paint.swatch.${won}`) });
  const next = nextStreakPaint(longestStreak(record));
  const line = days === 1 ? t('daily.streakOne') : t('daily.streak', { days: num(days) });
  return next ? `${line} ${t('daily.streakNext', { days: num(streakDays(next)), paint: tDynamic(`paint.swatch.${next}`) })}` : line;
}

/** What the plan screen says about a daily well: its title, and the time to beat. Null on any other well. */
export function dailyPlan(wellId: string, template: string, record: DailyRecord): { title: string; note: string } | null {
  const date = dailyDateOf(wellId);
  if (!date) return null;
  const mine = resultFor(record, date);
  const beat = lineToBeat(record, template);
  return {
    title: t('daily.report', { day: dayLabel(date) }),
    note: [
      mine ? t('daily.planPractice', { score: num(mine.score) }) : t('daily.planCounts'),
      beat ? t('daily.planBeat', { hours: num(hoursOf(beat.line), 1), day: dayLabel(beat.date) }) : t('daily.planFirst'),
    ].join(' '),
  };
}

/** True when a daily run for today is kept, part-way through, while the player is on their own tour. */
export function runWaiting(today: DailyDate): boolean {
  const run = loadKept(RUN_KEY) as { tour?: { wellId?: unknown } } | null;
  const id = run?.tour?.wellId;
  return typeof id === 'string' && dailyDateOf(id) === today;
}

/** The line under Daily tour on the start screen: today's score and streak, a run waiting, or what the daily is. */
export function dailyLine(record: DailyRecord, today: DailyDate, waiting: boolean): string {
  const mine = resultFor(record, today);
  // Only the first finish counts, so a score says more than a practice run part-way.
  if (!mine) return t(waiting ? 'title.dailyWaiting' : 'title.dailyDetail');
  const days = streak(record, today);
  return days > 1 ? t('title.dailyStreak', { score: num(mine.score), days: num(days) }) : t('title.dailyScore', { score: num(mine.score) });
}

export interface DailyControls {
  root: HTMLElement;
  /** Redraws the page if the day, today's result or the tour being played has changed since it was drawn. */
  sync(): void;
}

export function createDailyControls(getSession: () => Session, hooks: DailyHooks): DailyControls {
  const root = el('div', { class: 'choices', role: 'group', 'aria-label': t('daily.title') });
  let drawn = '';
  const sync = (): void => {
    const today = dailyDate(new Date());
    const mine = resultFor(loadRecord(), today);
    const key = [today, mine?.score, getSession().tour.wellId, runWaiting(today)].join('|');
    if (key === drawn) return;
    drawn = key;
    root.replaceChildren(...dailyPage(today, getSession, hooks));
  };
  sync();
  return { root, sync };
}

/** The page's groups for one day. */
function dailyPage(today: DailyDate, getSession: () => Session, hooks: DailyHooks): HTMLElement[] {
  const well = generateWell(dailyTemplate(today), dailySeed(today));
  const record = loadRecord();
  const mine = resultFor(record, today);
  const inDaily = dailyDateOf(getSession().tour.wellId) !== null;

  const what = el('p', { class: 'overlay__fine' }, [
    t(isWeekend(today) ? 'daily.wellWeekend' : 'daily.well', { day: dayLabel(today), well: wellName(well), region: tDynamic(`region.${well.region}`) }),
  ]);
  const status = el('p', { class: 'overlay__fine' }, [
    mine ? t('daily.score', { score: num(mine.score), verdict: tDynamic(`daily.verdict.${mine.verdict}`) }) : t('daily.notYet'),
  ]);
  const days = streakLine(record, today);
  const top = best(record);
  const stats = el('p', { class: 'overlay__fine', hidden: !days && !top }, [
    [days, top ? t('daily.best', { best: num(top.score) }) : null].filter(Boolean).join(' '),
  ]);

  // Today's run is the page's main button until it's done; then it's only practice.
  const play = el('button', { class: !inDaily && !mine ? 'big-button' : 'choice', type: 'button' }, [
    inDaily ? t('daily.leave') : runWaiting(today) ? t('daily.carryOn') : mine ? t('daily.practice') : t('daily.play'),
  ]);
  play.addEventListener('click', () => (inDaily ? hooks.onLeave() : hooks.onPlay()));

  const children: HTMLElement[] = [el('span', { class: 'choices__label' }, [t('daily.title')]), what, status, stats, play];

  // Share a finished day's score as a line of text (the share sheet, or the clipboard).
  if (mine) {
    const share = el('button', { class: 'choice', type: 'button' }, [t('daily.share')]);
    const note = el('p', { class: 'savecode__status', role: 'status', 'aria-live': 'polite' });
    share.addEventListener('click', async () => {
      const text = shareLine(mine);
      try {
        if (navigator.share) await navigator.share({ text });
        else {
          await navigator.clipboard.writeText(text);
          setText(note, t('daily.copied'));
        }
      } catch {
        // Closing the share sheet lands here too: nothing to say.
      }
    });
    children.push(share, note);
  }
  children.push(el('p', { class: 'overlay__fine' }, [t('daily.rules')]));
  if (board.available) children.push(createBoardControls());
  return children;
}
