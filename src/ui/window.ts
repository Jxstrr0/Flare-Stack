// The cab window, drawn flat until the 3D cab arrives (milestone 3).
//
// Three views: Rig (the derrick under floodlights through the glass), Hole
// (the rock column with the casing shoe and the bit, plus the mud window:
// each layer's pore-to-fracture band and the pressure in the hole) and Kill
// (the kill sheet: the drillpipe schedule against strokes, and its numbers).
// The wall clock and the rig state sit on top.

import { t } from '../data/strings';
import { RIGS, layerAt } from '../sim/data';
import type { PathState } from '../sim/path';
import { bitTvd, getWell, type TourState } from '../sim/tour';
import { el, setAttr, setData, setText, svg } from './dom';
import type { KillSheetView } from './view';
import { createKillConsole } from './killconsole';
import { createKillForm, type FormMarks } from './killform';

export type CabWindowView = 'rig' | 'hole' | 'kill';

/** The words the window shows, already in the player's units. */
export interface CabWindowLabels {
  clock: string;
  mode: string;
  /** True when the mode chip says what holds Fast or Skip back (amber). */
  held?: boolean;
  crewClock: boolean;
  hole: { bit: string; ecd: string; shoe: string; casingPoint: string | null; pore: string; frac: string };
  killSheet: KillSheetView;
}

export interface CabWindow {
  root: HTMLElement;
  /** The full kill sheet, which opens from the Kill tab over the panel below. */
  sheet: HTMLElement;
  /** The view tabs, so the guided tour can point at one. */
  tabs: Record<CabWindowView, HTMLElement>;
  /** The kill console's drillpipe, casing and gas readings, for the same. */
  killReadings: HTMLElement;
  /** The corner slots for the pause button and the speed switch. */
  corners: { left: HTMLElement; right: HTMLElement };
  update(state: TourState, view: CabWindowView, labels: CabWindowLabels): void;
}

// Hole view chart. x runs from 8 to 15 ppg; y is depth in feet, and the
// view box slides down with the bit, showing HOLE_SPAN_FT of hole: a little
// above the bit and more below it, so the rock ahead is always in sight.
//
// On a directional well the rock column is wider and draws the hole from the
// side: it bends through the curve, then runs off to the left as the bit
// drills on, because along a lateral the depth hardly changes.
const PPG_MIN = 8;
const PPG_MAX = 15; // the least the Hole view's scale reaches; a well with stronger rock widens it
const W = 200;
const H = 100;
const COLUMN = 36; // width of the rock column on the left
const SECTION = 70; // its width on a directional well
const SECTION_BIT_X = 50; // where the bit sits across it: more room behind the bit than ahead
const SECTION_X_PER_FT = SECTION / 1500; // about the same scale across as down, on a phone
const HOLE_SPAN_FT = 1500;
const HOLE_ABOVE_FT = 650; // keeps the bit row clear of the clock chips
const TICK_FT = 30; // half the length of a survey tick on the section
const BIT_FT = 55; // length, and half the width, of the bit on the section

/**
 * Where the Hole view's window starts, in feet, for a bit at `depthFt` (TVD).
 * It never stops at TD: the bit would sink behind the tab strip, and a hole
 * steered too deep would leave the chart altogether.
 */
export function holeViewTopFt(depthFt: number): number {
  return Math.max(0, depthFt - HOLE_ABOVE_FT);
}

/** The hole of a directional well as the section draws it. */
export interface HoleSection {
  /** The hole drilled so far, "x,y" points down to the bit. */
  line: string;
  /** A tick across the hole at each survey: they pass by as the lateral is drilled. */
  ticks: string;
  /** The bit, pointing the way it is drilling. */
  bit: string;
}

/** The part of a directional well's hole that is on the chart, from the side, with the bit at SECTION_BIT_X. */
export function holeSection(path: PathState, bitMd: number): HoleSection {
  const deg = Math.PI / 180;
  const xOf = (backFt: number): number => SECTION_BIT_X - backFt * SECTION_X_PER_FT;
  // Walk back up the surveys from the bit, adding up how far each stretch ran
  // sideways (the same average-angle sum drillPath makes), until one is off the chart.
  const line = [`${SECTION_BIT_X},${path.tvdFt.toFixed(1)}`];
  let ticks = '';
  let back = 0;
  let below = { md: bitMd, inc: path.incDeg };
  for (let i = path.stations.length - 1; i >= 0; i--) {
    const st = path.stations[i]!;
    back += (below.md - st.md) * Math.sin(((below.inc + st.inc) / 2) * deg);
    below = st;
    const x = xOf(back);
    line.push(`${x.toFixed(2)},${st.tvd.toFixed(1)}`);
    if (x < 0 || st.tvd < path.tvdFt - HOLE_SPAN_FT) break;
    // Square to the hole, TICK_FT either side of it.
    const dx = Math.cos(st.inc * deg) * TICK_FT * SECTION_X_PER_FT;
    const dy = Math.sin(st.inc * deg) * TICK_FT;
    ticks += `M${(x - dx).toFixed(2)} ${(st.tvd + dy).toFixed(1)}L${(x + dx).toFixed(2)} ${(st.tvd - dy).toFixed(1)}`;
  }
  // A triangle BIT_FT long with its tip on the bottom of the hole.
  const sin = Math.sin(path.incDeg * deg);
  const cos = Math.cos(path.incDeg * deg);
  const corner = (side: number): string =>
    `L${xOf(BIT_FT * sin - side * cos).toFixed(2)} ${(path.tvdFt - BIT_FT * cos - side * sin).toFixed(1)}`;
  return { line: line.join(' '), ticks, bit: `M${SECTION_BIT_X} ${path.tvdFt.toFixed(1)}${corner(BIT_FT)}${corner(-BIT_FT)}Z` };
}

/**
 * The section's rock layers, tilted by the dip about the point under the rig:
 * a layer drawn at y sits at y + departure x tan(dip), as path.ts bitLayerTvd has it.
 */
export function sectionTilt(path: PathState): string {
  const slope = Math.tan((path.dipDeg * Math.PI) / 180) / SECTION_X_PER_FT; // ft down per unit across
  return `matrix(1 ${slope.toFixed(4)} 0 1 0 ${(path.departFt * slope * SECTION_X_PER_FT - SECTION_BIT_X * slope).toFixed(2)})`;
}

/** The top of the Hole view's ppg scale for a well: 15, or half a ppg past its strongest rock. */
export function holeViewMaxPpg(fracPpgs: readonly number[]): number {
  return Math.max(PPG_MAX, Math.ceil(Math.max(...fracPpgs) + 0.5));
}

export function createCabWindow(
  onView: (view: CabWindowView) => void,
  onSheetCheck: (typed: Record<'kmw' | 'icp' | 'fcp' | 'toBit', string>) => FormMarks = () => null,
): CabWindow {
  // Rig view: a night sky, the derrick, floodlight glow, the rig floor.
  const rig = svg('svg', {
    class: 'cab__rig',
    viewBox: `0 0 ${W} ${H}`,
    preserveAspectRatio: 'xMidYMax slice',
    role: 'img',
    'aria-label': t('window.rigAlt'),
  });
  rig.append(
    svg('rect', { class: 'cab__sky', x: 0, y: 0, width: W, height: H }),
    svg('ellipse', { class: 'cab__glow', cx: 100, cy: 78, rx: 70, ry: 26 }),
    // Derrick legs and bracing.
    svg('path', {
      class: 'cab__derrick',
      d: 'M84 84 L96 10 L104 10 L116 84 M88 60 L112 60 M91 40 L109 40 M93 25 L107 25 M88 60 L109 40 M112 60 L91 40 M91 40 L107 25 M109 40 L93 25',
    }),
    svg('rect', { class: 'cab__crown', x: 94, y: 7, width: 12, height: 4 }),
    svg('line', { class: 'cab__line', x1: 100, y1: 11, x2: 100, y2: 66 }),
    svg('rect', { class: 'cab__block', x: 97, y: 50, width: 6, height: 7 }),
    svg('rect', { class: 'cab__floor', x: 60, y: 82, width: 80, height: 5 }),
    svg('rect', { class: 'cab__ground', x: 0, y: 87, width: W, height: H - 87 }),
  );
  const block = rig.querySelector('.cab__block') as SVGRectElement;

  // Hole view. Drawn once per well in feet; update() only slides the view box.
  const hole = svg('svg', {
    class: 'cab__hole',
    viewBox: `0 0 ${W} ${HOLE_SPAN_FT}`,
    preserveAspectRatio: 'none',
    'aria-hidden': 'true',
  });
  const layersGroup = svg('g');
  const rockColumn = svg('g');
  // A directional well's hole, drawn from the side.
  const sectionHole = svg('polyline', { class: 'cab__path' });
  const sectionTicks = svg('path', { class: 'cab__surveys' });
  const drilled = svg('rect', { class: 'cab__drilled', x: COLUMN / 2 - 3, y: 0, width: 6, height: 0 });
  const shoe = svg('line', { class: 'cab__shoe', x1: 0, x2: W });
  // The next planned casing point, dashed until the casing is set.
  const casingPlan = svg('line', { class: 'cab__shoe cab__shoe--plan', x1: 0, x2: W });
  const ecdAbove = svg('line', { class: 'cab__ecd' });
  const ecdAhead = svg('line', { class: 'cab__ecd cab__ecd--ahead' });
  const bitRow = svg('line', { class: 'cab__bitrow', x1: 0, x2: W });
  const bit = svg('path', { class: 'cab__bitmark' });
  hole.append(rockColumn, layersGroup, drilled, sectionHole, sectionTicks, shoe, casingPlan, bitRow, ecdAbove, ecdAhead, bit);

  // Labels are HTML on top of the chart, so text never stretches.
  const holeLabels = el('div', { class: 'cab__labels' });
  const bitLabel = el('span', { class: 'cab__label cab__label--bit' });
  const ecdLabel = el('span', { class: 'cab__label cab__label--ecd' });
  const shoeLabel = el('span', { class: 'cab__label cab__label--shoe' });
  const planLabel = el('span', { class: 'cab__label cab__label--shoe' });
  const poreLabel = el('span', { class: 'cab__label cab__label--pore' });
  const fracLabel = el('span', { class: 'cab__label cab__label--frac' });
  holeLabels.append(shoeLabel, planLabel, poreLabel, fracLabel, bitLabel, ecdLabel);
  const holeView = el('div', { class: 'cab__holeview', role: 'img', 'aria-label': t('window.holeAlt') }, [
    hole,
    holeLabels,
  ]);
  let builtFor = '';

  const clockChip = el('span', { class: 'chip chip--clock' });
  const modeChip = el('span', { class: 'chip chip--mode' });
  const crewChip = el('span', { class: 'chip chip--crew', hidden: true }, [t('clock.crew')]);
  const top = el('div', { class: 'cab__top' }, [clockChip, crewChip, modeChip]);

  const tabRig = el('button', { class: 'tab', type: 'button', 'aria-pressed': 'true' }, [t('window.rig')]);
  const tabHole = el('button', { class: 'tab', type: 'button', 'aria-pressed': 'false' }, [t('window.hole')]);
  const tabKill = el('button', { class: 'tab', type: 'button', 'aria-pressed': 'false' }, [t('window.kill')]);
  tabRig.addEventListener('click', () => onView('rig'));
  tabHole.addEventListener('click', () => onView('hole'));
  tabKill.addEventListener('click', () => onView('kill'));
  const left = el('div', { class: 'cab__corner' });
  const right = el('div', { class: 'cab__corner' });
  const tabs = el('div', { class: 'cab__tabs', role: 'group', 'aria-label': t('window.views') }, [tabRig, tabHole, tabKill]);
  const bottom = el('div', { class: 'cab__bottom' }, [left, tabs, right]);

  // Kill view: where the kill stands, the three numbers that matter while
  // pumping, and the kill console (src/ui/killconsole.ts). The window is
  // short on a small phone, so the whole view is a button that opens the
  // full sheet (every number the toolpush worked out) over the panel below.
  const killStatus = el('span', { class: 'kill__status' });
  const killSummary = el('span', { class: 'kill__summary' });
  const killConsole = createKillConsole();
  const killView = el(
    'button',
    { class: 'cab__killview', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'kill-sheet' },
    [killStatus, killSummary, killConsole.readings, killConsole.plot],
  );

  const killNote = el('p', { class: 'kill-sheet__note' });
  const killRows = el('dl', { class: 'kill-sheet__rows' });
  // From Senior driller the player works out four lines themselves (src/ui/killform.ts).
  const killForm = createKillForm(onSheetCheck);
  const closeSheet = el('button', { class: 'kill-sheet__close', type: 'button' }, [t('window.killClose')]);
  const sheet = el('section', { class: 'kill-sheet', id: 'kill-sheet', hidden: true, 'aria-label': t('window.killAlt') }, [
    // This part scrolls; Close stays under it, always in sight.
    el('div', { class: 'kill-sheet__body' }, [
      el('h2', { class: 'kill-sheet__title' }, [t('window.killSheet')]),
      killNote,
      killRows,
      killForm.root,
    ]),
    closeSheet,
  ]);
  let killRowsFor = '';
  let sheetOpen = false;
  const showSheet = (open: boolean): void => {
    sheetOpen = open;
    sheet.hidden = !open;
    setAttr(killView, 'aria-expanded', open ? 'true' : 'false');
  };
  killView.addEventListener('click', () => showSheet(!sheetOpen));
  closeSheet.addEventListener('click', () => {
    showSheet(false);
    killView.focus();
  });
  sheet.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      showSheet(false);
      killView.focus();
    }
  });

  const root = el('section', { class: 'cab', 'aria-label': t('window.views') }, [rig, holeView, killView, top, bottom]);

  // How far down the clock chips reach, in px, kept up to date as the window
  // or the text size changes. A label that sits above its line hides when it
  // would run under the chips (the line itself always shows).
  let chipsBottomPx = 0;
  // And where the tab strip starts: a label under its line hides before it
  // would run into the strip's buttons (a short window: a phone on its side).
  let stripTopPx = Infinity;
  let viewHeightPx = 0;
  let labelHeightPx = 0;
  if (typeof ResizeObserver !== 'undefined') {
    const measure = (): void => {
      const box = holeView.getBoundingClientRect();
      chipsBottomPx = top.getBoundingClientRect().bottom - box.top;
      stripTopPx = bottom.getBoundingClientRect().top - box.top;
      viewHeightPx = box.height;
      // One line of label text: font size times the 1.2 line height in style.css.
      labelHeightPx = parseFloat(getComputedStyle(bitLabel).fontSize) * 1.2;
    };
    const watcher = new ResizeObserver(measure);
    watcher.observe(holeView);
    watcher.observe(top);
    watcher.observe(bottom);
    // The kill view stops just above the tab strip, which grows to two rows
    // in big text, so its bottom edge follows the strip's real height.
    const fitKillView = (): void => {
      const strip = root.getBoundingClientRect().bottom - bottom.getBoundingClientRect().top;
      if (strip > 0) killView.style.bottom = `${Math.ceil(strip) + 4}px`;
    };
    const stripWatcher = new ResizeObserver(fitKillView);
    stripWatcher.observe(bottom);
    stripWatcher.observe(root);
  }
  /** Hides a label placed above its line if it would run under the chips. */
  function keepClearOfChips(label: HTMLElement): void {
    if (label.hidden || viewHeightPx <= 0) return;
    const linePx = (parseFloat(label.style.top) / 100) * viewHeightPx;
    // The label sits 115% of its own height above its line (see .cab__label--bit).
    if (linePx - labelHeightPx * 1.15 < chipsBottomPx) label.hidden = true;
  }

  /**
   * Hides a label placed under its line if it would run into the tab strip.
   * Pore and frac sit up to two label rows under the bit's line (the big-text
   * layout stacks them), so this allows for two.
   */
  function keepClearOfStrip(label: HTMLElement): void {
    if (label.hidden || viewHeightPx <= 0) return;
    const linePx = (parseFloat(label.style.top) / 100) * viewHeightPx;
    if (linePx + labelHeightPx * 2.3 > stripTopPx) label.hidden = true;
  }

  /** True when two labels' boxes cross (only measured while the Hole view shows). */
  function overlapping(a: HTMLElement, b: HTMLElement): boolean {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.left < rb.right && rb.left < ra.right && ra.top < rb.bottom && rb.top < ra.bottom;
  }

  /** True when two labels on one line would run into each other (only measured while the Hole view shows). */
  function sideBySide(a: HTMLElement, b: HTMLElement): boolean {
    const ra = a.getBoundingClientRect();
    const rb = b.getBoundingClientRect();
    return ra.left < rb.right + 4 && rb.left < ra.right + 4;
  }

  // The ppg scale across the Hole view, set for each well in buildHole.
  let ppgMax = PPG_MAX;
  /** The rock column's width on this well. */
  let column = COLUMN;
  const xOf = (ppg: number): number =>
    column + ((Math.min(ppgMax, Math.max(PPG_MIN, ppg)) - PPG_MIN) / (ppgMax - PPG_MIN)) * (W - column);

  function buildHole(state: TourState): void {
    const well = getWell(state.wellId);
    ppgMax = holeViewMaxPpg(well.layers.map((l) => l.fracPpg));
    column = well.path ? SECTION : COLUMN;
    layersGroup.replaceChildren();
    rockColumn.replaceChildren();
    rockColumn.removeAttribute('transform'); // only a directional well tilts it
    for (const layer of well.layers) {
      const y = layer.topFt;
      // The deepest rock carries on below TD, so the chart never runs out under the bit.
      const height = layer.baseFt - y + (layer === well.layers.at(-1) ? HOLE_SPAN_FT : 0);
      const pore = xOf(layer.porePpg);
      const frac = xOf(layer.fracPpg);
      rockColumn.append(svg('rect', { class: `cab__rock cab__rock--${layer.rock}`, x: 0, y, width: column, height }));
      if (layer.target) rockColumn.append(svg('rect', { class: 'cab__target', x: 0, y, width: column, height }));
      rockColumn.append(svg('line', { class: 'cab__layerline', x1: 0, x2: column, y1: y, y2: y }));
      layersGroup.append(
        // Lighter than pore pressure: the formation pushes in (kick side).
        svg('rect', { class: 'cab__zone cab__zone--kick', x: column, y, width: pore - column, height }),
        // Between pore and fracture pressure: the safe mud window.
        svg('rect', { class: 'cab__band', x: pore, y, width: Math.max(0, frac - pore), height }),
        // Heavier than fracture pressure: the rock breaks and takes mud (loss side).
        svg('rect', { class: 'cab__zone cab__zone--loss', x: frac, y, width: W - frac, height }),
        svg('line', { class: 'cab__layerline', x1: column, x2: W, y1: y, y2: y }),
      );
    }
    // The straight hole is a bar down the column; a directional one is a line that bends.
    drilled.style.display = well.path ? 'none' : '';
    for (const part of [sectionHole, sectionTicks]) part.style.display = well.path ? '' : 'none';
    builtFor = state.wellId;
  }

  /** Puts an HTML label at a depth (ft) and, optionally, a chart x. */
  function place(label: HTMLElement, topFt: number, ft: number, x?: number): void {
    const pct = ((ft - topFt) / HOLE_SPAN_FT) * 100;
    label.hidden = pct < 0 || pct > 100;
    label.style.top = `${pct.toFixed(2)}%`;
    if (x !== undefined) label.style.left = `${((x / W) * 100).toFixed(2)}%`;
  }

  return {
    root,
    sheet,
    tabs: { rig: tabRig, hole: tabHole, kill: tabKill },
    killReadings: killConsole.readings,
    corners: { left, right },
    update(state, view, labels) {
      setText(clockChip, labels.clock);
      setText(modeChip, labels.mode);
      setData(modeChip, 'held', labels.held ? 'true' : 'false');
      crewChip.hidden = !labels.crewClock;
      setData(root, 'view', view);
      setAttr(tabRig, 'aria-pressed', view === 'rig' ? 'true' : 'false');
      setAttr(tabHole, 'aria-pressed', view === 'hole' ? 'true' : 'false');
      setAttr(tabKill, 'aria-pressed', view === 'kill' ? 'true' : 'false');
      const well = getWell(state.wellId);

      if (view !== 'kill' && sheetOpen) showSheet(false);
      if (view === 'kill') {
        const k = labels.killSheet;
        setText(killStatus, k.status);
        killSummary.hidden = k.summary === null;
        setText(killSummary, k.summary ?? '');
        setData(killView, 'empty', k.chart ? 'false' : 'true');
        killView.disabled = k.rows.length === 0;
        if (killView.disabled && sheetOpen) showSheet(false);
        killNote.hidden = k.note === null;
        setText(killNote, k.note ?? '');
        killConsole.update(k.chart);
        killForm.update(k.form);
        // Rebuild the rows only when they change.
        const key = k.rows.map((r) => r.join('=')).join('|');
        if (key !== killRowsFor) {
          killRowsFor = key;
          killRows.replaceChildren(...k.rows.flatMap(([a, b]) => [el('dt', {}, [a]), el('dd', {}, [b])]));
        }
        return;
      }

      if (view === 'rig') {
        // The travelling block rides down as the stand is drilled down.
        const standFt = RIGS[well.rig].standFt;
        const done = ((state.holeDepthFt - well.startDepthFt) % standFt) / standFt;
        setAttr(block, 'y', (20 + done * 40).toFixed(1));
        return;
      }
      if (builtFor !== state.wellId) buildHole(state);
      // Depth here is true vertical depth: along a lateral the bit stays in
      // its layer while the measured depth keeps growing.
      const depth = bitTvd(state);
      const topFt = holeViewTopFt(depth);
      setAttr(hole, 'viewBox', `0 ${topFt.toFixed(1)} ${W} ${HOLE_SPAN_FT}`);
      if (state.path) {
        const section = holeSection(state.path, state.holeDepthFt);
        setAttr(rockColumn, 'transform', sectionTilt(state.path));
        setAttr(sectionHole, 'points', section.line);
        setAttr(sectionTicks, 'd', section.ticks);
        setAttr(bit, 'd', section.bit);
      } else {
        setAttr(drilled, 'height', depth.toFixed(1));
        const tip = HOLE_SPAN_FT * 0.04;
        setAttr(bit, 'd', `M${COLUMN / 2 - 7} ${depth - tip} L${COLUMN / 2 + 7} ${depth - tip} L${COLUMN / 2} ${depth} Z`);
      }
      setAttr(bitRow, 'y1', depth.toFixed(1));
      setAttr(bitRow, 'y2', depth.toFixed(1));
      // The pressure in the hole: solid down to the bit, dashed ahead of it
      // (what the rock ahead would see with the mud as it is now).
      const ex = xOf(state.live.wellborePpg).toFixed(2);
      for (const line of [ecdAbove, ecdAhead]) {
        setAttr(line, 'x1', ex);
        setAttr(line, 'x2', ex);
      }
      setAttr(ecdAbove, 'y1', topFt.toFixed(1));
      setAttr(ecdAbove, 'y2', depth.toFixed(1));
      setAttr(ecdAhead, 'y1', depth.toFixed(1));
      setAttr(ecdAhead, 'y2', (topFt + HOLE_SPAN_FT).toFixed(1));

      const layer = layerAt(well, depth);
      setText(bitLabel, labels.hole.bit);
      setText(ecdLabel, labels.hole.ecd);
      setText(shoeLabel, labels.hole.shoe);
      setText(poreLabel, labels.hole.pore);
      setText(fracLabel, labels.hole.frac);
      place(bitLabel, topFt, depth, column);
      place(ecdLabel, topFt, depth, xOf(state.live.wellborePpg));
      // The shoe moves down each time casing is set.
      const shoeFt = state.shoe.ft;
      setAttr(shoe, 'y1', String(shoeFt));
      setAttr(shoe, 'y2', String(shoeFt));
      place(shoeLabel, topFt, shoeFt, column);
      // Near the bit a label would sit on the bit label: the line stays.
      if (Math.abs(shoeFt - depth) < HOLE_SPAN_FT * 0.12) shoeLabel.hidden = true;
      const planFt = state.plan.casingPoints[state.casing.next];
      casingPlan.style.display = planFt === undefined ? 'none' : '';
      setText(planLabel, labels.hole.casingPoint ?? '');
      if (planFt === undefined) planLabel.hidden = true;
      else {
        setAttr(casingPlan, 'y1', String(planFt));
        setAttr(casingPlan, 'y2', String(planFt));
        place(planLabel, topFt, planFt, column);
        if (Math.abs(planFt - depth) < HOLE_SPAN_FT * 0.12) planLabel.hidden = true;
      }
      for (const label of [bitLabel, shoeLabel, planLabel]) keepClearOfChips(label);
      place(poreLabel, topFt, depth, xOf(layer.porePpg));
      place(fracLabel, topFt, depth, xOf(layer.fracPpg));
      // Near the right edge the frac label goes on the line's left, so it isn't cut off.
      setData(fracLabel, 'side', xOf(layer.fracPpg) > W * 0.8 ? 'left' : 'right');
      for (const label of [poreLabel, fracLabel]) {
        keepClearOfStrip(label);
        // At big text the chips can reach down to a shallow bit's line: the
        // label gives way, its line stays.
        if (!label.hidden && [clockChip, crewChip, modeChip].some((chip) => overlapping(label, chip))) label.hidden = true;
      }
      // The pressure label sits above its line too, but clear of the chips'
      // sides it may stay beside them (a shallow bit in big text runs into them).
      if (!ecdLabel.hidden && [clockChip, crewChip, modeChip].some((chip) => overlapping(ecdLabel, chip))) ecdLabel.hidden = true;
      // Where the pressure label would cover the bit's, it moves up a row. With
      // no room for that under the chips (a short window), the bit's label gives
      // way: the depth readout already says where the bit is.
      const crowded = !bitLabel.hidden && !ecdLabel.hidden && sideBySide(bitLabel, ecdLabel);
      // (Raised, its top is 235% of its height up, frame included: 2.7 text
      // lines. Any less room and it touches the chips, hides, and blinks.)
      const room = (parseFloat(ecdLabel.style.top) / 100) * viewHeightPx - labelHeightPx * 2.7 > chipsBottomPx;
      setData(ecdLabel, 'raised', crowded && room ? 'true' : 'false');
      if (crowded && !room) bitLabel.hidden = true;
    },
  };
}
