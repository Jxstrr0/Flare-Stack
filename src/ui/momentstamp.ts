// The stamp over the cab window for a good moment (src/game/moments.ts): a
// kick caught or killed, casing set, TD. It lands, stays a few seconds and
// fades, and never takes a tap. Screen readers skip it: the radio has said it.

import { t } from '../data/strings';
import type { Moment } from '../game/moments';
import { el, setText } from './dom';
import type { Formatter } from './format';
import { num } from './format';

/** How long a stamp stays up, ms (the fade out is the last part of the CSS animation). */
const SHOWN_MS = 3200;

export interface MomentStamp {
  root: HTMLElement;
  show(moment: Moment, f: Formatter): void;
}

/** The stamp's two lines. Pure. */
export function stampWords(m: Moment, f: Formatter): [string, string] {
  switch (m.kind) {
    case 'caught':
      return [t('moment.caught'), t('moment.caught.note', { gain: f.full(f.volume, m.bbl) })];
    case 'killed':
      return [t('moment.killed'), t(m.clean ? 'moment.killed.clean' : 'moment.killed.note', { gain: f.full(f.volume, m.bbl), hours: num(m.hours, 1) })];
    case 'casing':
      return [t('moment.casing'), t('moment.casing.note', { depth: f.full(f.depth, m.shoeFt) })];
    case 'td':
      return [t('moment.td'), f.full(f.depth, m.depthFt)];
  }
}

export function createMomentStamp(): MomentStamp {
  const title = el('strong', { class: 'moment__title' });
  const note = el('span', { class: 'moment__note' });
  const root = el('div', { class: 'moment', 'aria-hidden': 'true', hidden: true }, [title, note]);
  let timer = 0;
  return {
    root,
    show(moment, f) {
      const [a, b] = stampWords(moment, f);
      setText(title, a);
      setText(note, b);
      // Hidden and shown again, so a second moment lands afresh.
      root.hidden = true;
      void root.offsetWidth;
      root.hidden = false;
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        root.hidden = true;
      }, SHOWN_MS);
    },
  };
}
