// What the doghouse's two monitors show (src/render/console.ts): the
// autodriller's page on the left (is it holding, the weight it is asked for
// and the weight it has, how fast the bit drills, and the weight's trace) and
// the machinery on the right (rotary, torque, pumps, pump pressure). Every
// number is the tour's own, already in the player's units and words
// (src/ui/screen.ts); this file only paints them.

import * as THREE from 'three';

/** One line of the machinery page: `share` is how far along its bar, 0 to 1. */
export interface PanelRow {
  label: string;
  value: string;
  unit: string;
  share: number;
}

/** What the monitors and the autodriller's lamps show this frame. */
export interface CabinPanel {
  /** The autodriller: 'none' on a rig without one, 'ready' waiting, 'holding' while it has the weight. */
  auto: 'none' | 'ready' | 'holding';
  title: string;
  status: string;
  /** Weight on bit now, and the weight asked for (null when the brake holds it by hand). */
  weight: PanelRow;
  set: { text: string; share: number } | null;
  rate: { label: string; value: string; unit: string };
  machines: { title: string; rows: readonly PanelRow[] };
}

export interface ConsoleScreens {
  texture: THREE.CanvasTexture;
  /** Takes this frame's reading into the trace, and repaints when due (`seen`: the monitors are in view). */
  update(panel: CabinPanel, dt: number, seen: boolean): void;
  dispose(): void;
}

/** One page's size in the picture, px; the two sit side by side. */
const W = 512;
const H = 288;
/** Seconds between repaints, and between points on the trace. */
const REPAINT_S = 0.2;
const TRACE_S = 0.25;
const POINTS = 80;

const INK = '#d9f1ff';
const DIM = '#6f93a8';
const LINE = '#1d3a4c';
const GREEN = '#54e08a';
const AMBER = '#f2b63c';

export function createConsoleScreens(): ConsoleScreens {
  const c = document.createElement('canvas');
  c.width = W * 2;
  c.height = H;
  const g = c.getContext('2d');
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const trace: number[] = [];
  let sinceTrace = TRACE_S;
  let sincePaint = REPAINT_S;

  const font = (px: number, weight = 600): string => `${weight} ${px}px 'IBM Plex Sans Condensed', sans-serif`;
  function text(s: string, x: number, y: number, px: number, colour = INK, align: CanvasTextAlign = 'left', most?: number): void {
    if (!g) return;
    g.font = font(px);
    g.fillStyle = colour;
    g.textAlign = align;
    g.fillText(s, x, y, most);
  }
  function page(x: number, title: string): void {
    if (!g) return;
    const back = g.createLinearGradient(0, 0, 0, H);
    back.addColorStop(0, '#0c1a24');
    back.addColorStop(1, '#071018');
    g.fillStyle = back;
    g.fillRect(x, 0, W, H);
    g.fillStyle = '#12303f';
    g.fillRect(x, 0, W, 46);
    text(title, x + 16, 33, 28, INK, 'left', 270);
  }
  function bar(x: number, y: number, w: number, h: number, share: number, colour: string): void {
    if (!g) return;
    g.fillStyle = LINE;
    g.fillRect(x, y, w, h);
    g.fillStyle = colour;
    g.fillRect(x, y, w * Math.min(1, Math.max(0, share)), h);
  }

  function paint(p: CabinPanel): void {
    if (!g) return;
    g.textBaseline = 'alphabetic';
    // --- The autodriller's page.
    page(0, p.title);
    const lit = p.auto === 'holding' ? GREEN : p.auto === 'ready' ? AMBER : DIM;
    g.fillStyle = lit;
    g.fillRect(300, 8, 200, 30);
    text(p.status, 400, 31, 23, '#06121a', 'center', 188);
    text(p.weight.label, 18, 82, 24, DIM, 'left', 200);
    text(p.weight.value, 18, 142, 64);
    const wide = g.measureText(p.weight.value).width;
    text(p.weight.unit, 28 + wide, 142, 26, DIM);
    text(p.rate.label, 494, 82, 24, DIM, 'right', 180);
    text(p.rate.value, 494, 124, 44, INK, 'right');
    text(p.rate.unit, 494, 150, 22, DIM, 'right');
    // The weight's bar with the set point's marker on it.
    bar(18, 162, 476, 16, p.weight.share, lit === DIM ? '#8fd0ff' : lit);
    if (p.set) {
      const at = 18 + 476 * Math.min(1, Math.max(0, p.set.share));
      g.fillStyle = INK;
      g.beginPath();
      g.moveTo(at, 160);
      g.lineTo(at - 9, 147);
      g.lineTo(at + 9, 147);
      g.fill();
      g.fillRect(at - 1.5, 158, 3, 24);
      text(p.set.text, 18, 204, 22, DIM, 'left', 300);
    }
    // The trace: the last twenty seconds of weight, against the set point.
    g.strokeStyle = LINE;
    g.lineWidth = 1;
    g.strokeRect(18, 214, 476, 62);
    const y = (share: number): number => 274 - 58 * Math.min(1, Math.max(0, share));
    if (p.set) {
      g.strokeStyle = DIM;
      g.setLineDash([8, 6]);
      g.beginPath();
      g.moveTo(18, y(p.set.share));
      g.lineTo(494, y(p.set.share));
      g.stroke();
      g.setLineDash([]);
    }
    g.strokeStyle = lit === DIM ? '#8fd0ff' : lit;
    g.lineWidth = 3;
    g.beginPath();
    trace.forEach((v, i) => {
      const px = 494 - ((trace.length - 1 - i) * 476) / (POINTS - 1);
      if (i) g.lineTo(px, y(v));
      else g.moveTo(px, y(v));
    });
    g.stroke();
    // --- The machinery's page.
    page(W, p.machines.title);
    p.machines.rows.forEach((r, i) => {
      const top = 62 + i * 56;
      text(r.label, W + 18, top + 24, 25, DIM, 'left', 170);
      text(r.unit, W + 494, top + 24, 22, DIM, 'right', 80);
      text(r.value, W + 410, top + 26, 36, INK, 'right');
      bar(W + 18, top + 35, 476, 9, r.share, r.share > 0.9 ? AMBER : '#8fd0ff');
    });
    texture.needsUpdate = true;
  }

  return {
    texture,
    update(panel, dt, seen) {
      sinceTrace += dt;
      sincePaint += dt;
      if (sinceTrace >= TRACE_S) {
        sinceTrace = 0;
        trace.push(panel.weight.share);
        if (trace.length > POINTS) trace.shift();
      }
      if (!seen || sincePaint < REPAINT_S) return;
      sincePaint = 0;
      paint(panel);
    },
    dispose() {
      texture.dispose();
    },
  };
}
