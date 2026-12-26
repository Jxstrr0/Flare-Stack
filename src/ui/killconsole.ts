// The kill console: what a driller watches while a kick is circulated out
// (Kelbo, 21 Dec 2026). Under the Kill tab it shows
//
//   readings  the drillpipe against its target, the casing against its
//             limit, and where the top of the gas is
//   chart     pressure against strokes: the drillpipe schedule with the band
//             to hold it in, the trace of both gauges so far, and the shoe's
//             limit once the casing pressure is near enough to matter
//   well      the hole from surface to bit, with the gas climbing it
//
// It only draws: the numbers come from view.ts (KillChart). The traces are
// kept here, on the screen side, and not saved: after a reload they start
// again from where the kill stands.

import { t } from '../data/strings';
import { el, setAttr, setData, setText, svg } from './dom';
import { axisTicks } from './format';

export interface KillChart {
  /** Changes with each new kill sheet and each circulation: the traces start again. */
  id: string;
  icp: number;
  fcp: number;
  toBit: number;
  /** The way down to the bit, strokes and psi: two points, or more on a well whose hole bends (KillSheet.schedule). */
  down: readonly { strokes: number; psi: number }[];
  total: number;
  /** How far the kill has pumped (null before it starts). */
  strokes: number | null;
  /** The drillpipe gauge while pumping, psi (null with the pumps off). */
  dp: number | null;
  casing: number;
  /** The most casing pressure the shoe holds, psi. */
  limit: number;
  /** How far either side of the schedule still counts as on it, psi. */
  band: number;
  /** True for the driller's first circulation, which holds ICP all the way round. */
  flat: boolean;
  /** Kick fluid in the hole, each piece as shares of the way down (0 surface, 1 bit). */
  gas: [number, number][];
  /** The shoe, as a share of the way down. */
  shoe: number;
  /** The readings, in words: the drillpipe, the casing and the gas. */
  readings: { dp: string; casing: string; gas: string };
  /** Whether each gauge is where it should be: the words say it too (view.ts). */
  dpOff: boolean;
  casingHigh: boolean;
  /** Pressure in the player's units, for the scale. */
  scale: number;
  unit: string;
}

/**
 * The line to hold on the chart, strokes and psi. Wait and weight (and the
 * driller's second circulation): ICP down to FCP while kill mud goes to the
 * bit, then FCP. The driller's first circulation holds ICP all the way round.
 */
export function killLine(c: Pick<KillChart, 'flat' | 'icp' | 'fcp' | 'down' | 'total'>): [number, number][] {
  if (c.flat) return [[0, c.icp], [c.total, c.icp]];
  return [...c.down.map((p): [number, number] => [p.strokes, p.psi]), [c.total, c.fcp]];
}

/** A pressure trace against strokes: at most this many points across the chart. */
const POINTS = 160;

interface Sample {
  strokes: number;
  dp: number;
  casing: number;
}

/** Keeps the traces for one circulation at a time. */
export class KillTrace {
  samples: Sample[] = [];
  private id = '';

  record(c: KillChart): void {
    const last = this.samples.at(-1);
    if (c.id !== this.id || (last && c.strokes !== null && c.strokes < last.strokes)) {
      this.id = c.id;
      this.samples = [];
    }
    if (c.strokes === null || c.dp === null) return;
    const before = this.samples.at(-1);
    if (before && c.strokes - before.strokes < c.total / POINTS) return;
    this.samples.push({ strokes: c.strokes, dp: c.dp, casing: c.casing });
  }
}

const W = 200;
const H = 100;

export interface KillConsole {
  readings: HTMLElement;
  plot: HTMLElement;
  update(c: KillChart | null): void;
}

export function createKillConsole(): KillConsole {
  const dpText = el('span', { class: 'kill__reading', 'data-line': 'dp' });
  const casingText = el('span', { class: 'kill__reading', 'data-line': 'casing' });
  const gasText = el('span', { class: 'kill__reading', 'data-line': 'gas' });
  const readings = el('span', { class: 'kill__readings' }, [dpText, casingText, gasText]);

  const grid = svg('g');
  const band = svg('polygon', { class: 'kill__band' });
  const limitLine = svg('line', { class: 'kill__limit', x1: 0, x2: W });
  const schedule = svg('polyline', { class: 'kill__schedule' });
  const casingTrace = svg('polyline', { class: 'kill__trace kill__trace--casing' });
  const dpTrace = svg('polyline', { class: 'kill__trace' });
  const strokeMark = svg('line', { class: 'kill__strokes', y1: 0, y2: H });
  // Zero-length lines with round caps: dots that stay round although the chart stretches.
  const casingMark = svg('line', { class: 'kill__dp kill__dp--casing' });
  const dpMark = svg('line', { class: 'kill__dp' });
  const chart = svg('svg', { class: 'kill__chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none' }, [
    grid,
    band,
    limitLine,
    schedule,
    strokeMark,
    casingTrace,
    dpTrace,
    casingMark,
    dpMark,
  ]);
  const limitLabel = el('span', { class: 'kill__limitlabel' }, [t('kill.chart.limit')]);
  const psiScale = el('span', { class: 'kill__psi' });
  const strokeScale = el('span', { class: 'kill__strokescale' });

  // The well: the open hole as a tube, the drillpipe down its middle.
  const gasGroup = svg('g');
  const shoeTick = svg('path', { class: 'kill__shoe' });
  const wellTube = svg('svg', { class: 'kill__well', viewBox: '0 0 20 100', preserveAspectRatio: 'none' }, [
    gasGroup,
    svg('rect', { class: 'kill__pipe', x: 8, y: 0, width: 4, height: 100 }),
    shoeTick,
  ]);
  // The words beside it say what matters; the drawing is for the eye.
  const plot = el('span', { class: 'kill__plot', 'aria-hidden': 'true' }, [
    el('span', { class: 'kill__box' }, [psiScale, el('span', { class: 'kill__area' }, [chart, limitLabel]), wellTube, strokeScale]),
  ]);

  const trace = new KillTrace();
  let drawn = '';
  const gasRects: SVGElement[] = [];

  const dot = (mark: SVGElement, x: number, y: number): void => {
    for (const a of ['x1', 'x2']) setAttr(mark, a, x.toFixed(1));
    for (const a of ['y1', 'y2']) setAttr(mark, a, y.toFixed(1));
  };

  return {
    readings,
    plot,
    update(c) {
      readings.hidden = plot.hidden = c === null;
      if (!c) return;
      trace.record(c);
      setText(dpText, c.readings.dp);
      setData(dpText, 'off', c.dpOff ? 'true' : 'false');
      setText(casingText, c.readings.casing);
      setData(casingText, 'off', c.casingHigh ? 'true' : 'false');
      setText(gasText, c.readings.gas);

      // 0 psi at the bottom to a little over the highest thing drawn. The
      // shoe's limit joins in once the casing is past half of it; the scale
      // moves in round steps, so it doesn't creep.
      const peak = Math.max(c.icp + c.band, c.dp ?? 0, c.casing, ...trace.samples.map((s) => Math.max(s.dp, s.casing)));
      const near = peak > c.limit / 2;
      const want = Math.max(peak, near ? c.limit : 0) * 1.08;
      const step = 10 ** Math.floor(Math.log10(want)) / 4;
      const top = Math.ceil(want / step) * step;
      const total = Math.max(1, c.total);
      const x = (strokes: number): number => (Math.min(strokes, total) / total) * W;
      const y = (psi: number): number => H - (Math.max(0, psi) / top) * H;

      const key = [c.id, c.flat, c.icp, c.fcp, c.toBit, total, top, near, c.unit].join('|');
      if (key !== drawn) {
        drawn = key;
        const line = killLine({ ...c, total });
        const points = (off: number, list = line): string => list.map(([s, psi]) => `${x(s).toFixed(1)},${y(psi + off).toFixed(1)}`).join(' ');
        setAttr(schedule, 'points', points(0));
        setAttr(band, 'points', `${points(c.band)} ${points(-c.band, [...line].reverse())}`);
        limitLine.style.display = near ? '' : 'none';
        limitLabel.hidden = !near;
        for (const a of ['y1', 'y2']) setAttr(limitLine, a, y(c.limit).toFixed(1));
        limitLabel.style.top = `${y(c.limit).toFixed(1)}%`;

        const psi = axisTicks(0, top * 0.93, c.scale, 4);
        const strokes = axisTicks(0, total, 1, 5);
        grid.replaceChildren(
          ...psi.map((k) => svg('line', { class: 'kill__grid', x1: 0, x2: W, y1: y(k.at), y2: y(k.at) })),
          ...strokes.map((k) => svg('line', { class: 'kill__grid', x1: x(k.at), x2: x(k.at), y1: 0, y2: H })),
        );
        psiScale.replaceChildren(
          ...psi.map((k) => {
            const mark = el('span', { class: 'kill__tick' }, [k.text]);
            mark.style.top = `${y(k.at).toFixed(1)}%`;
            return mark;
          }),
        );
        strokeScale.replaceChildren(
          ...strokes
            .filter((k) => k.at / total < 0.9)
            .map((k) => {
              const mark = el('span', { class: 'kill__tick' }, [k.at === 0 ? c.unit : k.text]);
              mark.style.left = `${((k.at / total) * 100).toFixed(1)}%`;
              return mark;
            }),
          el('span', { class: 'kill__tick kill__tick--end' }, [t('kill.chart.strokes')]),
        );
      }

      const now = c.strokes !== null && c.dp !== null ? { strokes: c.strokes, dp: c.dp, casing: c.casing } : null;
      const path = now ? [...trace.samples, now] : trace.samples;
      setAttr(dpTrace, 'points', path.map((s) => `${x(s.strokes).toFixed(1)},${y(s.dp).toFixed(1)}`).join(' '));
      setAttr(casingTrace, 'points', path.map((s) => `${x(s.strokes).toFixed(1)},${y(s.casing).toFixed(1)}`).join(' '));
      strokeMark.style.display = c.strokes === null ? 'none' : '';
      const at = x(c.strokes ?? 0);
      for (const a of ['x1', 'x2']) setAttr(strokeMark, a, at.toFixed(1));
      dpMark.style.display = c.dp === null ? 'none' : '';
      if (c.dp !== null) dot(dpMark, at, y(c.dp));
      dot(casingMark, at, y(c.casing));

      while (gasRects.length < c.gas.length) {
        const rect = svg('rect', { class: 'kill__gas', x: 0, width: 20 });
        gasRects.push(rect);
        gasGroup.append(rect);
      }
      gasRects.forEach((rect, i) => {
        const piece = c.gas[i];
        rect.style.display = piece ? '' : 'none';
        if (!piece) return;
        // A small bubble deep down still shows: at least 1.5% of the hole.
        const height = Math.max(1.5, (piece[1] - piece[0]) * 100);
        setAttr(rect, 'y', Math.min(100 - height, piece[0] * 100).toFixed(1));
        setAttr(rect, 'height', height.toFixed(1));
      });
      const shoeY = (c.shoe * 100).toFixed(1);
      setAttr(shoeTick, 'd', `M0 ${shoeY} H6 M14 ${shoeY} H20`);
    },
  };
}
