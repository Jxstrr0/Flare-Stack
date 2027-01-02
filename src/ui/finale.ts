// The finale (milestone 12, docs/rules/LEGENDS.md, section 3): when the
// last legend well is handed over, Sundog's story gets its ending. Four
// steps, one tap each: the story in a few lines, the career in numbers, the
// credits, then Keep drilling, back to the job board.
//
// finaleView() turns the career into the words and numbers (pure, so it can
// be tested without a page); createFinale() builds the card. The credits come
// from credits/ledger.json, the same file CREDITS.md is written from, so they
// never fall behind. This file is loaded only when the finale opens.

import { t, tDynamic } from '../data/strings';
import ledger from '../../credits/ledger.json';
import type { Career } from '../game/career';
import { WELLS } from '../sim/data';
import { generateWell, templateById } from '../sim/templates';
import { el, setText } from './dom';
import { num, type Formatter } from './format';

/** A legend well handed over: its template id and the career day. */
export interface FinaleLegend {
  id: string;
  day: number;
}

export interface FinaleView {
  story: string[];
  numbers: [string, string][];
  legends: [string, string][];
  credits: { heading: string; lines: string[] }[];
}

/** The planned depth of a well in the career log, ft (0 when it can't be found). */
function wellFeet(wellId: string): number {
  const hand = WELLS[wellId];
  if (hand) return hand.tdFt - hand.startDepthFt;
  const [templateId, seed] = wellId.split('~');
  const template = templateById(templateId ?? '');
  if (!template || seed === undefined) return 0;
  const well = generateWell(template, seed);
  return well.tdFt - well.startDepthFt;
}

/** The longest stretch of career days with no lost-time incident. */
export function longestSafeDays(career: Career): number {
  const ltiDays = career.log.filter((w) => w.lostTime > 0).map((w) => w.day);
  let longest = 0;
  let from = 0;
  for (const day of ltiDays) {
    longest = Math.max(longest, day - from);
    from = day;
  }
  return Math.max(longest, career.day - from);
}

/** A maker with more files than this gets a count rather than every title. */
const MOST_TITLES = 8;

/** Credits from the ledger: the outside work by maker, ElevenLabs summed up. */
export function finaleCredits(rows: readonly { title: string; author: string; licence: string; file: string }[]): FinaleView['credits'] {
  const voices = new Set<string>();
  let lines = 0;
  let music = 0;
  let sounds = 0;
  const makers = new Map<string, { author: string; licence: string; titles: string[] }>();
  for (const r of rows) {
    if (r.licence === 'ElevenLabs') {
      const voice = /library voice (\w+)/.exec(r.author)?.[1];
      if (voice) {
        voices.add(voice);
        lines++;
      } else if (r.author.includes('sound effects')) sounds++;
      else music++;
    } else {
      const key = `${r.author} ${r.licence}`;
      const maker = makers.get(key) ?? { author: r.author, licence: r.licence, titles: [] };
      maker.titles.push(r.title.replace(/\.(mp3|wav|ogg)$/, ''));
      makers.set(key, maker);
    }
  }
  const others = [...makers.values()].map(({ author, licence, titles }) =>
    titles.length > MOST_TITLES
      ? t('finale.creditCount', { author, n: titles.length, licence })
      : t(titles.length > 1 ? 'finale.creditMany' : 'finale.credit', { title: titles[0] ?? '', titles: titles.join(', '), author, licence }),
  );
  return [
    { heading: t('finale.creditsMadeBy'), lines: [t('finale.creditsStudio')] },
    { heading: t('finale.creditsOutside'), lines: others },
    {
      heading: t('finale.creditsVoices'),
      lines: [
        t('finale.creditsVoiceLines', { lines, voices: [...voices].sort().join(', ') }),
        t('finale.creditsMusic', { pieces: music, sounds }),
      ],
    },
    { heading: t('finale.creditsThanks'), lines: [t('finale.creditsPlayer')] },
  ];
}

/** The game's credits from its own ledger (the start screen's Credits link). */
export function gameCredits(): FinaleView['credits'] {
  return finaleCredits(ledger.rows);
}

export function finaleView(career: Career, legends: readonly FinaleLegend[], f: Formatter): FinaleView {
  const handed = career.log.filter((w) => w.outcome === 'handedOver');
  const feet = handed.reduce((sum, w) => sum + wellFeet(w.wellId), 0);
  const clean = handed.filter((w) => w.recordables === 0 && w.lostTime === 0).length;
  const years = career.day / 365;
  return {
    story: [
      t('finale.story1'),
      t('finale.story2', { wells: num(career.wellsDrilled), time: years >= 1 ? t('finale.years', { years: num(years, 1) }) : t('finale.days', { days: num(career.day) }) }),
      t('finale.story3', { rig: tDynamic(`career.rig.${career.rig}`) }),
      t('finale.story4'),
    ],
    numbers: [
      [t('finale.wells'), num(career.wellsDrilled)],
      [t('finale.feet'), f.full(f.depth, feet)],
      [t('finale.kicks'), num(career.kicksKilledCleanly)],
      [t('finale.clean'), num(clean)],
      [t('finale.safeDays'), t('finale.daysShort', { days: num(longestSafeDays(career)) })],
    ],
    legends: legends.map((l) => [tDynamic(`legend.${l.id}`), t('finale.onDay', { day: num(l.day) })]),
    credits: finaleCredits(ledger.rows),
  };
}

export interface FinaleCard {
  root: HTMLElement;
  /** Opens the finale at its first step; `onDone` runs on Keep drilling. */
  show(view: FinaleView, onDone: () => void): void;
  /** Opens only the credits (the start screen's Credits link), with a Close button. */
  showCredits(credits: FinaleView['credits'], onDone: () => void): void;
}

/** The finale card: four steps, a tap each, then back to the job board. */
export function createFinale(): FinaleCard {
  const kicker = el('p', { class: 'report__kicker' }, [t('finale.kicker')]);
  const title = el('h2', { id: 'finale-title', class: 'overlay__title', tabindex: '-1' });
  const body = el('div', { class: 'finale__body' });
  const step = el('p', { class: 'overlay__fine', 'aria-live': 'polite' });
  const next = el('button', { class: 'big-button', type: 'button' });
  const root = el('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'finale-title', hidden: true }, [
    el('div', { class: 'overlay__card finale' }, [kicker, title, body, step, next]),
  ]);

  let view: FinaleView | null = null;
  /** The steps being shown: all four, or just the credits (step 2). */
  let steps = [0, 1, 2, 3];
  let at = 0;
  let done: () => void = () => {};
  const pairs = (rows: [string, string][]): HTMLElement => el('dl', { class: 'summary' }, rows.flatMap(([k, v]) => [el('dt', {}, [k]), el('dd', {}, [v])]));

  function draw(): void {
    if (!view) return;
    const only = steps.length === 1;
    const last = at === steps.length - 1;
    step.hidden = only;
    setText(step, t('finale.step', { n: at + 1, of: steps.length }));
    setText(next, only ? t('finale.close') : last ? t('finale.keepDrilling') : t('finale.next'));
    const shown = steps[at] ?? 0;
    kicker.hidden = only;
    if (shown === 0) {
      setText(title, t('finale.titleStory'));
      body.replaceChildren(...view.story.map((line) => el('p', { class: 'finale__line' }, [line])));
    } else if (shown === 1) {
      setText(title, t('finale.titleNumbers'));
      body.replaceChildren(pairs(view.numbers), el('h3', { class: 'overlay__subtitle' }, [t('finale.legends')]), pairs(view.legends));
    } else if (shown === 2) {
      setText(title, t('finale.titleCredits'));
      body.replaceChildren(
        ...view.credits.flatMap((group) => [
          el('h3', { class: 'overlay__subtitle' }, [group.heading]),
          el('ul', { class: 'finale__credits' }, group.lines.map((line) => el('li', {}, [line]))),
        ]),
      );
    } else {
      setText(title, t('finale.titleOn'));
      body.replaceChildren(el('p', { class: 'finale__line' }, [t('finale.carryOn')]));
    }
    // Each step starts at its top, with the title read out.
    body.scrollTop = 0;
    title.focus();
  }

  next.addEventListener('click', () => {
    if (at < steps.length - 1) {
      at++;
      draw();
    } else {
      root.hidden = true;
      done();
    }
  });

  return {
    root,
    show(v, onDone) {
      view = v;
      steps = [0, 1, 2, 3];
      done = onDone;
      at = 0;
      root.hidden = false;
      draw();
    },
    showCredits(credits, onDone) {
      view = { story: [], numbers: [], legends: [], credits };
      steps = [2];
      done = onDone;
      at = 0;
      root.hidden = false;
      draw();
    },
  };
}
