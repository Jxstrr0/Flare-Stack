// The drillship's watch circle, over the cab window (docs/rules/GREYBANKS.md,
// section 12): the amber ring, the red ring and the riser's limit, the ship as
// a dot, how far off the well it is and the engines' power. It only shows on
// the drillship. The rings and the number say the same as the colour does.

import { el, setAttr, setData, setText, svg } from './dom';
import { t } from '../data/strings';
import { WATCH_RINGS } from '../sim/station';
import type { StationView } from './view';

/** Half the drawing's width; the limit ring sits just inside it. */
const HALF = 20;
const LIMIT_R = 18;

export interface WatchCircle {
  root: HTMLElement;
  /** Null on every rig but the drillship: nothing shows. */
  update(view: StationView | null): void;
}

export function createWatchCircle(): WatchCircle {
  const ring = (name: string, share: number): SVGElement => svg('circle', { class: `watch__ring watch__ring--${name}`, cx: 0, cy: 0, r: share * LIMIT_R });
  const ship = svg('circle', { class: 'watch__ship', cx: 0, cy: 0, r: 2.6 });
  const chart = svg('svg', { class: 'watch__chart', viewBox: `${-HALF} ${-HALF} ${2 * HALF} ${2 * HALF}`, 'aria-hidden': 'true' }, [
    ring('limit', 1),
    ring('red', WATCH_RINGS.red),
    ring('yellow', WATCH_RINGS.yellow),
    svg('path', { class: 'watch__well', d: 'M-2 0H2M0 -2V2' }),
    ship,
  ]);
  const offset = el('span', { class: 'watch__offset' });
  const power = el('span', { class: 'watch__power' });
  const root = el('div', { class: 'watch', role: 'img', hidden: true }, [chart, el('span', { class: 'watch__text' }, [offset, power])]);
  return {
    root,
    update(view) {
      if (root.hidden !== (view === null)) root.hidden = view === null;
      if (!view) return;
      setData(root, 'watch', view.watch);
      setData(root, 'trouble', view.trouble ? 'true' : 'false');
      // Drawn heading up and to the right: the reading is how far, not which way.
      const r = Math.min(1, view.share) * LIMIT_R * Math.SQRT1_2;
      setAttr(ship, 'cx', r.toFixed(1));
      setAttr(ship, 'cy', (-r).toFixed(1));
      setText(offset, view.offset);
      setText(power, view.power);
      setAttr(root, 'aria-label', `${t('station.watch')}: ${view.spoken}`);
    },
  };
}
