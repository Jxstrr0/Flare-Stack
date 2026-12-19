// The Daily tour group on the pause card (milestone 12, docs/DAILY.md): today's
// well, your score and streak, and the button to play it or go back to your
// own tour. The rules are in src/game/daily.ts; main.ts swaps the tours.

import { t, tDynamic } from '../data/strings';
import { best, dailyDate, dailyDateOf, dailyTemplate, dailySeed, isWeekend, loadKept, loadRecord, resultFor, RUN_KEY, streak, type DailyDate, type DailyResult } from '../game/daily';
import type { Session } from '../game/session';
import { wellName } from '../game/wellname';
import { generateWell } from '../sim/templates';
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

/** True when a daily run for today is kept, part-way through, while the player is on their own tour. */
function runWaiting(today: DailyDate): boolean {
  const run = loadKept(RUN_KEY) as { tour?: { wellId?: unknown } } | null;
  const id = run?.tour?.wellId;
  return typeof id === 'string' && dailyDateOf(id) === today;
}

export function createDailyControls(getSession: () => Session, hooks: DailyHooks): HTMLElement {
  const today = dailyDate(new Date());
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
  const days = streak(record, today);
  const top = best(record);
  const stats = el('p', { class: 'overlay__fine', hidden: days === 0 && !top }, [
    t('daily.stats', { days: num(days), best: top ? num(top.score) : '0' }),
  ]);

  const play = el('button', { class: 'choice', type: 'button' }, [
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
  return el('div', { class: 'choices', role: 'group', 'aria-label': t('daily.title') }, children);
}
