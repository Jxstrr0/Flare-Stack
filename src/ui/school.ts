// The Kill school card (src/game/school.ts), from the start screen: the kicks
// to pick from with your best medal and time on each, and after a run how it
// went, on top of the same list.

import { t, tDynamic } from '../data/strings';
import { SCHOOL, type SchoolId, type SchoolRecord, type SchoolResult } from '../game/school';
import { el, setData, setText } from './dom';
import { formatter, type Units } from './format';
import { backButton } from './menu';

export interface SchoolHooks {
  onPlay(id: SchoolId): void;
  onClose(): void;
}

export interface SchoolCard {
  root: HTMLElement;
  /** Shows the list, with the run just finished on top if there is one. */
  show(record: SchoolRecord, result: SchoolResult | null, units: Units): void;
  hide(): void;
}

/** Played time as a clock reads it: 1:05. */
export function clockTime(seconds: number): string {
  return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

/** What the card says about a run: its title and what to do better. */
export function resultWords(result: SchoolResult): { title: string; note: string } {
  const time = clockTime(result.seconds);
  if (!result.medal) return { title: tDynamic(`school.${result.fault}`), note: tDynamic(`school.note.${result.fault}`) };
  const gold = clockTime(SCHOOL.find((k) => k.id === result.id)?.goldSeconds ?? 0);
  return {
    title: t('school.result', { medal: tDynamic(`school.medal.${result.medal}`), time }),
    note: result.fault ? tDynamic(`school.note.${result.fault}`) : tDynamic(`school.note.${result.medal}`, { time: gold }),
  };
}

export function createSchoolCard(hooks: SchoolHooks): SchoolCard {
  const title = el('h2', { class: 'overlay__title menu-page__title', id: 'school-title', tabindex: '-1' });
  const note = el('p', { class: 'overlay__fine' });
  const again = el('button', { class: 'big-button', type: 'button' }, [t('school.again')]);
  const list = el('div', { class: 'choices' });
  const close = backButton(t('school.close'));
  close.addEventListener('click', () => hooks.onClose());
  let last: SchoolId | null = null;
  again.addEventListener('click', () => last && hooks.onPlay(last));

  const root = el(
    'div',
    { class: 'overlay overlay--cover overlay--backdrop school', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'school-title', hidden: true },
    [el('div', { class: 'overlay__card' }, [el('div', { class: 'menu-page__head' }, [close, title]), note, again, list])],
  );
  root.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation();
    hooks.onClose();
  });

  return {
    root,
    show(record, result, units) {
      const f = formatter(units);
      last = result?.id ?? null;
      const words = result ? resultWords(result) : { title: t('school.title'), note: t('school.about') };
      setText(title, words.title);
      setText(note, words.note);
      again.hidden = result === null;
      list.replaceChildren(
        ...SCHOOL.map(({ id, goldSeconds, well }) => {
          const best = record[id];
          const sand = well.layers.find((l) => l.cPerm > 0)?.topFt ?? 0;
          const standing = el('span', { class: 'school__best' }, [
            best
              ? t(best.assisted ? 'school.bestAssisted' : 'school.best', { medal: tDynamic(`school.medal.${best.medal}`), time: clockTime(best.seconds) })
              : t('school.goldTime', { time: clockTime(goldSeconds) }),
          ]);
          setData(standing, 'medal', best?.medal ?? 'none');
          const button = el('button', { class: 'choice school__kick', type: 'button' }, [
            el('span', { class: 'school__name' }, [tDynamic(`school.${id}`)]),
            standing,
            el('span', { class: 'school__about' }, [tDynamic(`school.${id}.about`, { depth: f.full(f.depth, sand) })]),
          ]);
          button.addEventListener('click', () => hooks.onPlay(id));
          return button;
        }),
      );
      root.hidden = false;
      title.focus({ preventScroll: true });
    },
    hide() {
      root.hidden = true;
    },
  };
}
