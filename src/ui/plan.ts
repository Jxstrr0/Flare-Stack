// The plan screen (plan v2, Plan screen): before spud the player picks the
// contract, the bit and where to set casing, and sees what that does to the
// mud window, kick tolerance, par time and profit.
//
//   presets      Default plan, No casing (on their own row, labelled)
//   mud window   the forecast from surface to TD: each layer's pore and
//                fracture pressure, pale edges for the forecast's possible
//                error, any possible transition zone, the surface shoe, the
//                planned mud for each section and a draggable casing marker
//   sections     each section's mud and kick tolerance, with a stepper to
//                set its mud in 0.1 ppg steps (the first is the mud at spud)
//   bit          PDC or tricone cards, price, trade-off and par
//   contract     the contracts this well offers, with profit at par
//   at par       par time, budget, consumables, fee and estimated profit
//   Spud         starts the tour on this plan
//
// The choices are the screen's own until Spud; nothing here changes the
// tour. The words and numbers come from planview.ts.

import { t, tDynamic } from '../data/strings';
import { BIT_TYPES, REGIONS, chartDepthFt, tvdOfMd, type BitType, type WellSpec } from '../sim/data';
import { defaultChoices, mudRange, sectionsOf, type ContractType, type MudSystem, type PlanChoices, STEERINGS, type Steering } from '../sim/plan';
import { getWell } from '../sim/tour';
import { loadRecord } from '../game/daily';
import { canPutBack, type Session } from '../game/session';
import { dailyPlan } from './daily';
import { el, setAttr, setData, setText, svg } from './dom';
import { axisTicks, formatter } from './format';
import { stopMagnifier } from './gestures';
import { iceRoadLines, handHello, planView, safetyLine, seaLines, type PlanCard, type PlanView } from './planview';

export interface PlanScreen {
  root: HTMLElement;
  /** Shows the plan for the session's well (open), or hides it. Cheap to call every frame. */
  show(session: Session, open: boolean): void;
}

const W = 200; // chart width in view-box units; height is the well's TD in feet
const COLUMN = 30; // the rock column on the left

export function createPlanScreen(hooks: { onSpud: (choices: PlanChoices) => void; onMenu: () => void; onPutBack: () => void }): PlanScreen {
  let well: WellSpec | null = null;
  let choices: PlanChoices | null = null;
  let builtFor = '';
  let drawnKey = '';
  let units: Session['settings']['units'] = 'oilfield';
  let pace: Session['settings']['pace'] = 'steady';
  let lastView: PlanView | null = null;

  const change = (next: Partial<PlanChoices>): void => {
    if (!choices) return;
    choices = { ...choices, ...next };
  };

  // --- Header and presets ------------------------------------------------------------
  const title = el('h2', { id: 'plan-title', class: 'overlay__title', tabindex: -1 }, [t('plan.title')]);
  const menu = el('button', { class: 'choice plan__menu', type: 'button' }, [t('plan.menu')]);
  menu.addEventListener('click', () => hooks.onMenu());
  // A career job not spudded yet can go back on the board.
  const back = el('button', { class: 'choice plan__back', type: 'button', hidden: true }, [t('plan.putBack')]);
  back.addEventListener('click', () => hooks.onPutBack());
  const wellLine = el('p', { class: 'plan__well' });
  // On a daily tour: what counts, and the time to beat (docs/DAILY.md).
  const daily = el('p', { class: 'overlay__note plan__daily', hidden: true });
  const facts = el('p', { class: 'overlay__note' });
  const twist = el('p', { class: 'career__offer-twist', hidden: true });
  const safety = el('p', { class: 'plan__safety', hidden: true });
  // One of the named hands, in a word before the well (docs/rules/CREW.md).
  const hello = el('p', { class: 'overlay__note plan__hello', hidden: true });
  // Offshore only: the sea and its outlook, and the wait to jack up.
  const sea = el('p', { class: 'overlay__note plan__sea', hidden: true });
  const presetDefault = el('button', { class: 'choice', type: 'button' }, [t('plan.preset.default')]);
  const presetNoCasing = el('button', { class: 'choice', type: 'button' }, [t('plan.preset.noCasing')]);
  presetDefault.addEventListener('click', () => {
    if (well) choices = defaultChoices(well);
  });
  presetNoCasing.addEventListener('click', () => change({ casingPoints: [] }));
  const presets = el('div', { class: 'choices choices--grid', role: 'group', 'aria-label': t('plan.presets') }, [
    el('span', { class: 'choices__label' }, [t('plan.presets')]),
    presetDefault,
    presetNoCasing,
  ]);

  // --- Mud window chart --------------------------------------------------------------
  const chart = svg('svg', { class: 'plan__svg', preserveAspectRatio: 'none', 'aria-hidden': 'true' });
  const layersGroup = svg('g');
  const grid = svg('g');
  const mudLine = svg('polyline', { class: 'plan__mud' });
  const shoeLine = svg('line', { class: 'cab__shoe', x1: 0, x2: W });
  const markerLine = svg('line', { class: 'cab__shoe cab__shoe--plan', x1: 0, x2: W });
  chart.append(layersGroup, grid, shoeLine, mudLine, markerLine);
  const shoeLabel = el('span', { class: 'plan__label plan__label--shoe' });
  const transitionLabel = el('span', { class: 'plan__label plan__label--zone', hidden: true }, [t('plan.transition')]);
  // The scales: mud weights along the top, depths down the rock column, and
  // the planned mud's weight beside its line. Numbers, so kept as HTML: the
  // drawing stretches.
  const scales = el('div', { class: 'plan__scales', 'aria-hidden': 'true' });
  const mudLabels = el('div', { 'aria-hidden': 'true' });
  const handle = el('div', {
    class: 'plan__handle',
    role: 'slider',
    tabindex: 0,
    'aria-label': t('plan.marker'),
    'aria-orientation': 'vertical',
  });
  const plot = el('div', { class: 'plan__plot', role: 'img', 'aria-label': t('plan.chartAlt') }, [
    chart,
    shoeLabel,
    transitionLabel,
    mudLabels,
  ]);
  const chartBox = el('div', { class: 'plan__chart' }, [plot, scales, handle]);
  const legend = el('ul', { class: 'plan__legend' }, [
    el('li', { 'data-swatch': 'window' }, [t('plan.legend.window')]),
    el('li', { 'data-swatch': 'kick' }, [t('plan.legend.kick')]),
    el('li', { 'data-swatch': 'loss' }, [t('plan.legend.loss')]),
  ]);
  const casingLine = el('p', { class: 'plan__casing' });

  /** The depth (ft) under a point on the chart, snapped to the marker's steps and range. */
  function depthAt(clientY: number): number | null {
    if (!well || !lastView) return null;
    const box = plot.getBoundingClientRect();
    if (box.height <= 0) return null;
    const { minFt, maxFt, stepFt } = lastView.marker;
    const ft = ((clientY - box.top) / box.height) * chartDepthFt(well);
    return Math.min(maxFt, Math.max(minFt, Math.round(ft / stepFt) * stepFt));
  }
  function moveMarker(ft: number | null): void {
    if (ft === null || !choices) return;
    change({ casingPoints: [ft, ...choices.casingPoints.slice(1)] });
  }
  // Drag the handle; tap anywhere on the chart to put the marker there.
  let dragging = false;
  handle.addEventListener('pointerdown', (e) => {
    dragging = true;
    handle.setPointerCapture(e.pointerId);
    e.preventDefault();
  });
  handle.addEventListener('pointermove', (e) => {
    if (dragging) moveMarker(depthAt(e.clientY));
  });
  const endDrag = (e: PointerEvent): void => {
    if (!dragging) return;
    dragging = false;
    moveMarker(depthAt(e.clientY));
  };
  handle.addEventListener('pointerup', endDrag);
  handle.addEventListener('pointercancel', () => (dragging = false));
  plot.addEventListener('click', (e) => moveMarker(depthAt(e.clientY)));
  handle.addEventListener('keydown', (e) => {
    if (!lastView) return;
    const m = lastView.marker;
    const at = m.ft ?? m.restFt;
    const steps: Record<string, number> = {
      ArrowDown: 50,
      ArrowRight: 50,
      ArrowUp: -50,
      ArrowLeft: -50,
      PageDown: 500,
      PageUp: -500,
    };
    let next: number | null = null;
    if (e.key in steps) next = at + (steps[e.key] as number);
    else if (e.key === 'Home') next = m.minFt;
    else if (e.key === 'End') next = m.maxFt;
    else if ((e.key === 'Enter' || e.key === ' ') && m.ft === null) next = m.restFt;
    if (next === null) return;
    e.preventDefault();
    moveMarker(Math.min(m.maxFt, Math.max(m.minFt, next)));
  });

  // --- Sections, cards, numbers ----------------------------------------------------------
  const sectionList = el('ul', { class: 'plan__sections' });
  /** Sets section i's mud to ppg (null: back to the plan's own pick). */
  function setMud(i: number, ppg: number | null): void {
    if (!choices || !well) return;
    const picks = [...(choices.mudPpg ?? [])];
    while (picks.length <= i) picks.push(null);
    picks[i] = ppg === null ? null : Math.round(ppg * 10) / 10;
    change({ mudPpg: picks });
  }
  /** Sets section i's bit. */
  function setBit(i: number, bit: BitType): void {
    if (!choices) return;
    const picks = [...(choices.bits ?? [])];
    while (picks.length <= i) picks.push(null);
    picks[i] = bit;
    change({ bits: picks });
  }
  /** One section's row: its line, any warning, and the mud stepper. Built once per section count. */
  interface SectionRow {
    li: HTMLLIElement;
    text: HTMLElement;
    warn: HTMLElement;
    bitRow: HTMLElement;
    bits: HTMLButtonElement[];
    advice: HTMLElement;
    group: HTMLElement;
    name: HTMLElement;
    lighter: HTMLButtonElement;
    value: HTMLElement;
    heavier: HTMLButtonElement;
    auto: HTMLButtonElement;
  }
  let sectionRows: SectionRow[] = [];
  function sectionRow(i: number): SectionRow {
    const step = (dir: 1 | -1): void => {
      const s = lastView?.sections[i];
      if (!s || !well) return;
      const { minPpg, maxPpg, stepPpg } = mudRange(well);
      setMud(i, Math.min(maxPpg, Math.max(minPpg, s.mud.ppg + dir * stepPpg)));
    };
    const lighter = el('button', { class: 'choice plan__step', type: 'button', 'aria-label': t('plan.mudSet.lighter') }, ['\u2212']);
    const heavier = el('button', { class: 'choice plan__step', type: 'button', 'aria-label': t('plan.mudSet.heavier') }, ['+']);
    const auto = el('button', { class: 'choice plan__auto', type: 'button' });
    for (const b of [lighter, heavier]) stopMagnifier(b);
    lighter.addEventListener('click', () => step(-1));
    heavier.addEventListener('click', () => step(1));
    auto.addEventListener('click', () => setMud(i, null));
    const name = el('span', { class: 'plan__mudname' }, [t(i === 0 ? 'plan.mudSet.start' : 'plan.mudSet.mud')]);
    const value = el('output', { class: 'plan__mudvalue', 'aria-live': 'polite' });
    const group = el('div', { class: 'plan__mudset', role: 'group' }, [name, lighter, value, heavier, auto]);
    // The casing job before a section runs in a new bit: pick which.
    const bits = BIT_TYPES.map((b) => {
      const button = el('button', { class: 'choice', type: 'button' }, [tDynamic(`plan.bit.${b}`)]);
      button.addEventListener('click', () => setBit(i, b));
      return button;
    });
    const bitRow = el('div', { class: 'plan__mudset', role: 'group', 'aria-label': t('plan.bitSet.label', { section: i + 1 }) }, [
      el('span', { class: 'plan__mudname' }, [t(i === 0 ? 'plan.bitSet.first' : 'plan.bitSet.new')]),
      ...bits,
    ]);
    const text = el('span');
    const warn = el('span', { class: 'plan__warn' });
    const advice = el('span', { class: 'plan__advice' });
    const li = el('li', { class: 'plan__section' }, [text, warn, advice, group, bitRow]);
    return { li, text, warn, advice, bitRow, bits, group, name, lighter, value, heavier, auto };
  }
  const card = (kind: 'bit' | 'steering' | 'mud' | 'contract', id: string): HTMLButtonElement => {
    const button = el('button', { class: 'choice plan-card', type: 'button', 'data-id': id }, [
      el('span', { class: 'plan-card__title' }),
      el('span', { class: 'plan-card__note' }),
      el('span', { class: 'plan-card__figure' }),
    ]);
    button.addEventListener('click', () =>
      change(
        kind === 'bit'
          ? { bit: id as PlanChoices['bit'], bits: [] } // one bit for the whole well
          : kind === 'steering'
            ? { steering: id as Steering }
            : kind === 'mud'
              ? { mud: id as MudSystem }
              : { contract: id as ContractType },
      ),
    );
    return button;
  };
  const bitCards = BIT_TYPES.map((b) => card('bit', b));
  const bitGroup = el('div', { class: 'choices', role: 'group', 'aria-label': t('plan.bit') }, [
    el('span', { class: 'choices__label' }, [t('plan.bit')]),
    ...bitCards,
  ]);
  // Steering cards only on a horizontal well (Fireweed).
  const steeringCards = STEERINGS.map((s) => card('steering', s));
  const steeringGroup = el('div', { class: 'choices', role: 'group', 'aria-label': t('plan.steering'), hidden: true }, [
    el('span', { class: 'choices__label' }, [t('plan.steering')]),
    ...steeringCards,
  ]);
  // Mud cards only where the region offers oil-based mud (Fireweed, Ossara).
  let mudCards: HTMLButtonElement[] = [];
  const mudGroup = el('div', { class: 'choices', role: 'group', 'aria-label': t('plan.mud'), hidden: true });
  let contractCards: HTMLButtonElement[] = [];
  const contractGroup = el('div', { class: 'choices', role: 'group', 'aria-label': t('plan.contract') });
  const rows = el('dl', { class: 'summary' });
  const budgetNote = el('p', { class: 'overlay__fine' });
  const spud = el('button', { class: 'big-button', type: 'button' }, [t('plan.spud')]);
  spud.addEventListener('click', () => {
    if (choices) hooks.onSpud(choices);
  });

  const root = el(
    'div',
    { class: 'overlay overlay--cover plan', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'plan-title', hidden: true },
    [
      // Two columns on a wide screen (style.css, "Wide menus"): the well and
      // its chart on the left, the picks and the numbers on the right.
      // The card scrolls inside, so Spud stays in reach at its foot (Kelbo, 22 Dec 2026).
      el('div', { class: 'overlay__card overlay__card--wide plan__card' }, [
        el('div', { class: 'plan__scroll split' }, [
        el('div', { class: 'split__col split__col--full' }, [el('div', { class: 'plan__head' }, [title, menu])]),
        el('div', { class: 'split__col' }, [
          wellLine,
          daily,
          facts,
          twist,
          safety,
          hello,
          sea,
          presets,
          el('h3', { class: 'overlay__subtitle' }, [t('plan.chart')]),
          chartBox,
          legend,
          el('p', { class: 'overlay__fine' }, [t('plan.chartNote')]),
          casingLine,
          el('h3', { class: 'overlay__subtitle' }, [t('plan.sections')]),
          sectionList,
          el('p', { class: 'overlay__fine' }, [t('plan.sectionsNote')]),
        ]),
        el('div', { class: 'split__col split__col--right' }, [
          bitGroup,
          steeringGroup,
          mudGroup,
          contractGroup,
          el('h3', { class: 'overlay__subtitle' }, [t('plan.numbers')]),
          rows,
          budgetNote,
          back,
        ]),
        ]),
        el('div', { class: 'plan__foot' }, [spud]),
      ]),
    ],
  );

  /** The parts of the chart that only change with the well. */
  function buildChart(w: WellSpec): void {
    // The chart's depth is true vertical depth: on a horizontal well the
    // lateral runs along the target layer, so the chart ends just under it.
    const bottom = chartDepthFt(w);
    chart.setAttribute('viewBox', `0 0 ${W} ${bottom}`);
    const offset = w.truthIsForecast ? 0 : (REGIONS[w.region]?.offsetPpg ?? 0);
    const layers = w.layers.filter((l) => l.topFt < bottom);
    const lo = Math.floor(Math.min(...layers.map((l) => l.porePpg)) - offset - 0.5);
    const hi = Math.ceil(Math.max(...layers.map((l) => l.fracPpg)) + offset + 0.5);
    xOf = (ppg) => COLUMN + ((Math.min(hi, Math.max(lo, ppg)) - lo) / (hi - lo)) * (W - COLUMN);
    span = [lo, hi];
    layersGroup.replaceChildren();
    for (const layer of layers) {
      const y = layer.topFt;
      const height = Math.min(layer.baseFt, bottom) - y;
      const pore = xOf(layer.porePpg);
      const frac = xOf(layer.fracPpg);
      layersGroup.append(
        svg('rect', { class: `cab__rock cab__rock--${layer.rock}`, x: 0, y, width: COLUMN, height }),
        svg('rect', { class: 'cab__zone cab__zone--kick', x: COLUMN, y, width: pore - COLUMN, height }),
        svg('rect', { class: 'cab__band', x: pore, y, width: Math.max(0, frac - pore), height }),
        svg('rect', { class: 'cab__zone cab__zone--loss', x: frac, y, width: W - frac, height }),
      );
      if (offset > 0) {
        // The forecast's possible error either side of each line.
        for (const ppg of [layer.porePpg, layer.fracPpg]) {
          const x0 = xOf(ppg - offset);
          layersGroup.append(svg('rect', { class: 'plan__err', x: x0, y, width: xOf(ppg + offset) - x0, height }));
        }
      }
      layersGroup.append(svg('line', { class: 'cab__layerline', x1: 0, x2: W, y1: y, y2: y }));
    }
    const zone = w.possibleTransition;
    if (zone) {
      layersGroup.append(
        svg('rect', { class: 'plan__zone', x: COLUMN, y: zone.topFt, width: W - COLUMN, height: zone.baseFt - zone.topFt }),
      );
      placeAt(transitionLabel, zone.topFt, bottom);
    }
    transitionLabel.hidden = !zone;
    setAttr(shoeLine, 'y1', String(w.shoeFt));
    setAttr(shoeLine, 'y2', String(w.shoeFt));
    placeAt(shoeLabel, w.shoeFt, bottom);
  }
  let xOf = (ppg: number): number => ppg;
  /** The mud weights the chart runs between, ppg (buildChart sets it). */
  let span: [number, number] = [0, 0];

  /** True when a number centred at this depth misses the shoe and transition labels, which hang below theirs, even at 200% text. */
  function clearOfLabels(w: WellSpec, ft: number): boolean {
    const share = 1 / chartDepthFt(w);
    const taken = [w.shoeFt, ...(w.possibleTransition ? [w.possibleTransition.topFt] : [])];
    return taken.every((top) => (ft - top) * share < -0.07 || (ft - top) * share > 0.19);
  }

  /** The numbers on the chart's edges, in the player's units: drawn when the well or the units change. */
  function drawScales(w: WellSpec): void {
    const f = formatter(units);
    const bottom = chartDepthFt(w);
    const marks: HTMLElement[] = [];
    grid.replaceChildren();
    const ticks = axisTicks(span[0], span[1], f.scale.density, 6);
    // Metric weights run to four figures, too wide to number every line in large text.
    const every = ticks.some((t) => t.text.length > 4) ? 2 : 1;
    ticks.forEach((tick, i) => {
      const x = xOf(tick.at);
      grid.append(svg('line', { class: 'plan__grid', x1: x, x2: x, y1: 0, y2: bottom }));
      // The casing handle can sit over the right-hand end.
      if (x > W * 0.78 || i % every !== 0) return;
      const mark = el('span', { class: 'plan__tick plan__tick--mud' }, [tick.text]);
      mark.style.left = `${((x / W) * 100).toFixed(2)}%`;
      marks.push(mark);
    });
    marks.push(el('span', { class: 'plan__tick plan__tick--unit' }, [f.density.unit]));
    axisTicks(bottom * 0.04, bottom * 0.94, f.scale.depth, 4).forEach((d) => {
      if (!clearOfLabels(w, d.at)) return;
      const mark = el('span', { class: 'plan__tick plan__tick--depth' }, [`${d.text} ${f.depth.unit}`]);
      mark.style.top = `calc(24px + (100% - 48px) * ${(d.at / bottom).toFixed(4)})`;
      marks.push(mark);
    });
    scales.replaceChildren(...marks);
  }

  function placeAt(label: HTMLElement, ft: number, tdFt: number): void {
    label.style.top = `${((ft / tdFt) * 100).toFixed(2)}%`;
  }

  function fillCard(button: HTMLButtonElement, c: PlanCard): void {
    const [cardTitle, note, figure] = Array.from(button.children) as HTMLElement[];
    setText(cardTitle as HTMLElement, c.title);
    setText(note as HTMLElement, c.note);
    setText(figure as HTMLElement, c.figure);
    setAttr(button, 'aria-pressed', c.picked ? 'true' : 'false');
  }

  function draw(w: WellSpec, c: PlanChoices): void {
    const v = planView(w, c, units, pace);
    lastView = v;
    setText(wellLine, v.well);
    setText(facts, v.facts);
    twist.hidden = v.twist === null;
    setText(twist, v.twist ?? '');
    setText(shoeLabel, v.shoe);
    setAttr(presetDefault, 'aria-pressed', v.presets.default ? 'true' : 'false');
    setAttr(presetNoCasing, 'aria-pressed', v.presets.noCasing ? 'true' : 'false');
    presetNoCasing.hidden = v.presets.noCasing === null;

    // Planned mud, section by section, as a stepped line.
    const points: string[] = [];
    const f = formatter(units);
    const labels: HTMLElement[] = [];
    for (const s of sectionsOf(w, c.casingPoints, c.mudPpg)) {
      const x = xOf(s.mudPpg);
      const base = tvdOfMd(w, s.baseFt);
      points.push(`${x.toFixed(2)},${s.shoeFt}`, `${x.toFixed(2)},${base}`);
      // The weight about halfway down the section, on the left of a line far to the right.
      const down = [0.5, 0.35, 0.65, 0.2, 0.8].map((k) => s.shoeFt + (base - s.shoeFt) * k);
      const label = el('span', { class: 'plan__label plan__label--mud', 'data-side': x > W * 0.55 ? 'left' : 'right' }, [f.full(f.density, s.mudPpg)]);
      label.style.left = `${((x / W) * 100).toFixed(2)}%`;
      placeAt(label, down.find((ft) => clearOfLabels(w, ft)) ?? (s.shoeFt + base) / 2, chartDepthFt(w));
      labels.push(label);
    }
    mudLabels.replaceChildren(...labels);
    setAttr(mudLine, 'points', points.join(' '));

    const m = v.marker;
    const at = m.ft ?? m.restFt;
    markerLine.style.display = m.ft === null ? 'none' : '';
    setAttr(markerLine, 'y1', String(at));
    setAttr(markerLine, 'y2', String(at));
    // The handle sits beside the plot, which has 24 px of room above and below.
    handle.style.top = `calc(24px + (100% - 48px) * ${(at / chartDepthFt(w)).toFixed(4)})`;
    setData(handle, 'state', m.ft === null ? 'none' : 'set');
    setText(handle, m.short);
    setAttr(handle, 'aria-valuemin', String(m.minFt));
    setAttr(handle, 'aria-valuemax', String(m.maxFt));
    setAttr(handle, 'aria-valuenow', String(at));
    setAttr(handle, 'aria-valuetext', m.text);
    setText(casingLine, v.casingLine);

    // The rows stay put while their count does, so a stepper keeps its focus.
    if (sectionRows.length !== v.sections.length) {
      sectionRows = v.sections.map((_, i) => sectionRow(i));
      sectionList.replaceChildren(...sectionRows.map((r) => r.li));
    }
    v.sections.forEach((s, i) => {
      const r = sectionRows[i] as SectionRow;
      setData(r.li, 'level', s.level);
      setText(r.text, s.text);
      setText(r.warn, s.note ?? '');
      r.warn.hidden = s.note === null;
      setText(r.advice, s.advice ?? '');
      r.advice.hidden = s.advice === null;
      setAttr(r.group, 'aria-label', s.mud.label);
      setText(r.value, s.mud.text);
      r.lighter.disabled = !s.mud.lighter;
      r.heavier.disabled = !s.mud.heavier;
      setText(r.auto, s.mud.autoText);
      r.auto.hidden = !s.mud.set;
      // One section, one bit: the bit cards already say it.
      r.bitRow.hidden = v.sections.length < 2;
      r.bits.forEach((button, b) => setAttr(button, 'aria-pressed', BIT_TYPES[b] === s.bit ? 'true' : 'false'));
    });
    v.bits.forEach((b, i) => fillCard(bitCards[i] as HTMLButtonElement, b));
    steeringGroup.hidden = v.steerings.length === 0;
    v.steerings.forEach((s, i) => fillCard(steeringCards[i] as HTMLButtonElement, s));
    mudGroup.hidden = v.muds.length === 0;
    if (mudCards.length !== v.muds.length) {
      mudCards = v.muds.map((m2) => card('mud', m2.id));
      mudGroup.replaceChildren(el('span', { class: 'choices__label' }, [t('plan.mud')]), ...mudCards);
    }
    v.muds.forEach((m2, i) => fillCard(mudCards[i] as HTMLButtonElement, m2));
    if (contractCards.length !== v.contracts.length || contractCards.some((b, i) => b.dataset.id !== v.contracts[i]?.id)) {
      contractCards = v.contracts.map((c2) => card('contract', c2.id));
      contractGroup.replaceChildren(el('span', { class: 'choices__label' }, [t('plan.contract')]), ...contractCards);
    }
    v.contracts.forEach((c2, i) => fillCard(contractCards[i] as HTMLButtonElement, c2));
    rows.replaceChildren(
      ...v.rows.flatMap(([k, val], i) => [
        el('dt', {}, [k]),
        el('dd', i === v.rows.length - 1 ? { 'data-low': v.profitLow ? 'true' : 'false' } : {}, [val]),
      ]),
    );
    setText(budgetNote, v.budgetNote);
  }

  return {
    root,
    show(session, open) {
      root.hidden = !open;
      if (!open) return;
      const { tour } = session;
      back.hidden = !canPutBack(session);
      const key = `${tour.wellId}:${tour.seed}`;
      if (key !== builtFor) {
        builtFor = key;
        well = getWell(tour.wellId);
        // The tour already carries a plan (the default one, or the player's
        // own if the page closed just after spud): start from it.
        const { contract, bit, bits, casingPoints, mud, mudPpg, steering } = tour.plan;
        choices = { contract, bit, casingPoints: [...casingPoints], mud: mud ?? 'water', ...(bits ? { bits: [...bits] } : {}), ...(mudPpg ? { mudPpg: [...mudPpg] } : {}), ...(steering ? { steering } : {}) };
        const today = dailyPlan(tour.wellId, well.template ?? '', loadRecord());
        setText(title, today?.title ?? t('plan.title'));
        daily.hidden = !today;
        setText(daily, today?.note ?? '');
        buildChart(well);
        drawnKey = '';
        requestAnimationFrame(() => title.focus());
      }
      units = session.settings.units;
      pace = session.settings.pace;
      // The career's safety record, kept in view while planning (free play has none).
      const record = safetyLine(session.career);
      safety.hidden = record === null;
      setText(safety, record ?? '');
      const said = handHello(session.career);
      hello.hidden = said === null;
      setText(hello, said ?? '');
      // Offshore, the sea; on Frostbank, the ice road (the same line on the plan screen).
      const seaText = well ? (seaLines(session.tour, well, units) ?? iceRoadLines(session.tour, well)) : null;
      sea.hidden = seaText === null;
      setText(sea, seaText?.join(' ') ?? '');
      if (!well || !choices) return;
      const drawKey = `${units}|${pace}|${JSON.stringify(choices)}`;
      if (drawKey === drawnKey) return;
      // First draw of this well, or the units switched.
      if (!drawnKey.startsWith(`${units}|`)) drawScales(well);
      drawnKey = drawKey;
      draw(well, choices);
    },
  };
}
