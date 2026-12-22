// The Well plan page on the pause card (Kelbo, 22 Dec 2026): the plan the
// player spudded on, to look back at part-way down. Its own small file
// because the plan screen (plan.ts) is built around changing the plan; this
// only reads it. The words are the plan screen's own (planview.ts).

import { t } from '../data/strings';
import type { Session } from '../game/session';
import { getWell } from '../sim/tour';
import { el, setText } from './dom';
import { planView } from './planview';

export interface PlanPage {
  root: HTMLElement;
  /** Shows the tour's plan; cheap to call every frame (it redraws only on a change). */
  sync(session: Session): void;
}

export function createPlanPage(): PlanPage {
  const sections = el('ol', { class: 'plan__sections' });
  const casing = el('p', { class: 'plan__casing' });
  const rows = el('dl', { class: 'summary' });
  const root = el('div', { class: 'planpage' }, [
    sections,
    casing,
    el('p', { class: 'overlay__fine' }, [t('plan.fixed')]),
    el('h3', { class: 'overlay__subtitle' }, [t('plan.numbers')]),
    rows,
  ]);
  let plan: unknown = null;
  let drawn = '';
  return {
    root,
    sync({ tour, settings }) {
      const key = `${settings.units}|${settings.pace}|${tour.casing.next}`;
      if (plan === tour.plan && key === drawn) return;
      plan = tour.plan;
      drawn = key;
      const v = planView(getWell(tour.wellId), tour.plan, settings.units, settings.pace);
      sections.replaceChildren(
        ...v.sections.map((s, i) => {
          const now = i === tour.casing.next;
          return el('li', { class: 'plan__section', 'aria-current': now ? 'step' : undefined }, [
            ...(now ? [el('strong', { class: 'planpage__now' }, [t('plan.now')])] : []),
            s.text,
          ]);
        }),
      );
      setText(casing, v.casingLine);
      rows.replaceChildren(...v.rows.flatMap(([name, value]) => [el('dt', {}, [name]), el('dd', {}, [value])]));
    },
  };
}
