// The pipe handler's order of work (src/render/rigkit/pipework.ts): stands
// and joints move smoothly from one machine to the next, never pop, never
// pass through the steel beside them, and every job runs on by itself, with
// the pipe handler and by hand.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/handler.json';
import render from '../../src/data/tuning/render.json';
import { JOINT_M } from '../../src/render/pipe';
import { createPipeWork, elevatorAt, layoutOf, pinOnTrough, roundedPath, travel, troughAt, type PipeScene, type PipeWorkInput, type V3 } from '../../src/render/rigkit/pipework';
import type { PipeLength } from '../../src/render/pipe';
import type { FloorWork } from '../../src/render/pose';
import type { KitStyle } from '../../src/render/rigkit/style';

type Job = PipeWorkInput['job'];
const STYLES: KitStyle[] = ['single', 'double', 'triple', 'heavy', 'offshore'];
const STICK = 0.9;

const at = (p: PipeLength, m: number): V3 => [p.foot[0] + p.up[0] * m, p.foot[1] + p.up[1] * m, p.foot[2] + p.up[2] * m];
const apart = (a: V3, b: V3): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
/** Pipe between the machines: not the string in the well, not a stand at rest, not a joint down in the trough. */
const moving = (s: PipeScene, style: KitStyle): PipeLength[] =>
  s.pipe.slice(1).filter((p) => p.foot[1] > 0 && !layoutOf(style).slots.some((slot) => apart(slot.foot, p.foot) < 1e-6));

/** Runs a job, handing over each frame. */
function run(style: KitStyle, byHand: boolean, job: Job, seconds: number, each: (s: PipeScene, before: PipeScene | null, t: number, floor: FloorWork) => void, dt = 1 / 60, roughneck = true): void {
  const work = createPipeWork(style, byHand);
  const top = STICK + layoutOf(style).standM;
  let sim = top;
  let connecting = 0;
  let before: PipeScene | null = null;
  for (let t = 0; t < seconds; t += dt) {
    if (job === null) {
      sim -= 0.4 * dt;
      if (sim <= STICK) {
        sim = top;
        connecting = 0.5;
      }
      connecting -= dt;
    }
    const { scene, floor } = work.step({ simQuillM: connecting > 0 ? STICK : sim, connection: connecting > 0, drilling: job === null, job, rpm: 100, roughneck, holding: { slips: true, tongs: true, pipe: true } }, dt, false);
    each(scene, before, t, floor);
    // Every length is made fresh each frame, but its foot may be shared.
    before = { ...scene, pipe: scene.pipe.map((p) => ({ ...p, foot: [...p.foot] as V3, up: [...p.up] as V3 })) };
  }
}

describe('moves', () => {
  it('start and stop smoothly and arrive exactly', () => {
    const m = travel(10, 1.5, 1.5);
    expect(m.at(0)).toBe(0);
    expect(m.at(m.seconds)).toBe(10);
    let last = 0;
    let speed = 0;
    for (let t = 0; t <= m.seconds; t += 0.01) {
      const d = m.at(t);
      const v = (d - last) / 0.01;
      expect(v).toBeLessThan(1.51);
      expect(Math.abs(v - speed)).toBeLessThan(0.05);
      last = d;
      speed = v;
    }
  });
  it('rounds the corners of a path without missing its ends', () => {
    const p = roundedPath([[0, 0], [0, -1.2], [2, -1.2]], 0.4);
    expect(p.at(0)).toEqual([0, 0]);
    expect(p.at(p.length)).toEqual([2, -1.2]);
    expect(p.length).toBeLessThan(3.2);
  });
  it('keeps the pin end on the trough at the length of the pipe', () => {
    const lip: V3 = [0, 1, -2.8];
    const dir: V3 = [0, 0.4, Math.sqrt(1 - 0.16)];
    const held: V3 = [0, 6, -1.5];
    const s = pinOnTrough(held, lip, dir, 9);
    expect(apart(held, [0, lip[1] + dir[1] * s, lip[2] + dir[2] * s])).toBeCloseTo(9, 6);
  });
});

describe('the trough', () => {
  it.each(STYLES)('runs from the catwalk to over the rig floor (%s)', (style) => {
    const l = layoutOf(style);
    const down = troughAt(l, 0);
    expect(down.dir[1]).toBeCloseTo(0, 6);
    const up = troughAt(l, l.troughM);
    expect(up.front[1]).toBeGreaterThan(0.3);
    expect(up.front[2]).toBeGreaterThan(l.edgeZ + 1);
    expect(apart(up.front, up.back)).toBeCloseTo(tuning.catwalk.troughM, 2);
  });
});

describe.each(STYLES.flatMap((style) => [{ style, how: 'with the handler' }, { style, how: 'by hand' }]))('pipe on the $style $how', ({ style, how }) => {
  const byHand = how === 'by hand';
  const l = layoutOf(style);

  it.each(['out', 'in', 'casing', null] as Job[])('never jumps or vanishes in the air (%s)', (job) => {
    const jumps: string[] = [];
    run(style, byHand, job, 100, (s, before, t) => {
      if (!before) return;
      const was = before.pipe.flatMap((p) => Array.from({ length: p.joints }, (_, k) => at(p, (k + 1) * JOINT_M)));
      for (const p of moving(s, style)) {
        for (let k = 1; k <= p.joints; k++) {
          const now = at(p, k * JOINT_M);
          if (Math.min(...was.map((w) => apart(w, now))) > 3.4 / 60) jumps.push(`${t.toFixed(2)} s at ${now.map((n) => n.toFixed(2))}`);
        }
      }
    });
    expect(jumps).toEqual([]);
  });

  it.each(['out', 'in', 'casing', null] as Job[])('stays clear of the rails, the column and the other stands (%s)', (job) => {
    const [cx, cz] = tuning.racker.column as [number, number];
    const hits: string[] = [];
    run(style, byHand, job, 100, (s, _, t) => {
      for (const p of moving(s, style)) {
        for (let m = 0; m <= p.joints * JOINT_M; m += 0.7) {
          const [x, y, z] = at(p, m);
          const near = (what: string, gap: number, least: number): void => {
            if (gap < least) hits.push(`${what} ${gap.toFixed(3)} at ${t.toFixed(2)} s, ${[x, y, z].map((n) => n.toFixed(2))}`);
          };
          // The top drive's rails: 0.12 wide and 0.18 deep, from 2.2 m up.
          if (y > 2.1) near('rail', Math.hypot(Math.max(0, Math.abs(Math.abs(x) - 0.42) - 0.06), Math.max(0, Math.abs(z + 0.75) - 0.09)), 0.09);
          if (!byHand) near('column', Math.hypot(x - cx, z - cz), 0.3);
          for (const other of s.pipe.slice(1)) {
            if (other === p || other.foot[1] < 0) continue;
            near('stand', apart(at(other, (y - other.foot[1]) / other.up[1]), [x, y, z]), 0.16);
          }
        }
      }
    }, 1 / 15);
    expect(hits).toEqual([]);
  });

  it.runIf(!byHand)('holds pipe in closed jaws whenever nothing else has it', () => {
    const dropped: number[] = [];
    run(style, byHand, 'out', 60, (s, _, t) => {
      for (const p of moving(s, style)) {
        // Off the well's own line: only the racker can have it.
        if (Math.hypot(p.foot[0], p.foot[2]) < 0.02) continue;
        if ([s.upper, s.lower].some((g) => g.jaw < 1 || g.off > 0)) dropped.push(t);
      }
    });
    expect(dropped).toEqual([]);
  });

  it.runIf(byHand).each(['out', 'in'] as Job[])('always has a stand in the elevators, on the rope or in the fingers (%s)', (job) => {
    const dropped: string[] = [];
    let ropes = 0;
    run(style, byHand, job, 100, (s, _, t, floor) => {
      if (s.rope?.hold === 1) ropes++;
      for (const p of moving(s, style)) {
        if (Math.hypot(p.foot[0], p.foot[2]) < 0.02) continue;
        const inElevators = floor.elevator === 1 && apart(at(p, l.standM - tuning.catwalk.latchM), elevatorAt(s.quillM, s.linkTilt ?? 0)) < 0.02;
        if (!inElevators && s.rope?.hold !== 1 && apart(p.foot, l.slots.reduce((a, b) => (apart(a.foot, p.foot) < apart(b.foot, p.foot) ? a : b)).foot) > 0.01) dropped.push(t.toFixed(2));
      }
    });
    expect(dropped).toEqual([]);
    expect(ropes).toBeGreaterThan(10);
  });

  it.each([1 / 30, 4 / 30, 0.5])('works at any frame rate and hurried (%f s a frame)', (dt) => {
    const seen = new Set<string>();
    for (const job of ['out', 'casing', null] as Job[]) {
      run(style, byHand, job, 130, (s, _, _t, { step }) => {
        seen.add(step);
        if (![s.quillM, s.linkTilt ?? 0, ...s.upper.at, ...s.lower.at, ...s.pipe.flatMap((p) => p.foot)].every(Number.isFinite)) seen.add('lost its place');
      }, dt);
    }
    expect(seen).not.toContain('lost its place');
    for (const step of ['setSlips', 'breakOut', 'up', 'latch', 'makeUp', 'pullSlips']) expect(seen).toContain(step);
  });

  it('finishes what it started when the job changes under it', () => {
    const work = createPipeWork(style, byHand);
    const jobs: Job[] = ['out', null, 'in', 'casing', null, 'out', 'in', null];
    const seconds = 160;
    let last = '';
    let since = 0;
    let longest = 0;
    for (let t = 0; t < seconds; t += 1 / 30) {
      const job = jobs[Math.floor(t / 7.3) % jobs.length]!;
      const { floor, scene } = work.step({ simQuillM: STICK + 5, connection: job === null && t % 11 < 0.5, drilling: job === null, job, rpm: 90, roughneck: false, holding: null }, 1 / 30, false);
      since = floor.step === last ? since + 1 / 30 : 0;
      last = floor.step;
      longest = Math.max(longest, since);
      if (!(scene.quillM > 0)) longest = Infinity;
    }
    expect(longest).toBeLessThan(45);
  });

  it.runIf(byHand)('waits for hands on the slips, but never for good', () => {
    const work = createPipeWork(style, byHand);
    const nobody = { slips: false, tongs: false, pipe: false };
    let seated = Infinity;
    for (let t = 0; t < 12; t += 1 / 60) {
      const { floor } = work.step({ simQuillM: STICK, connection: true, drilling: true, job: null, rpm: 100, roughneck: false, holding: nobody }, 1 / 60, false);
      if (floor.slips === 0) expect(seated).toBe(Infinity);
      else seated = Math.min(seated, t);
    }
    expect(seated).toBeGreaterThan(render.floorTools.waitS);
    expect(seated).toBeLessThan(12);
  });

  it('stands still with reduced motion', () => {
    const work = createPipeWork(style, byHand);
    const { scene, floor } = work.step({ simQuillM: 4, connection: true, drilling: true, job: null, rpm: 100, roughneck: true, holding: null }, 1 / 60, true);
    expect(scene.quillM).toBe(4);
    expect(floor.reach).toBe(0);
    expect(l.slots.length).toBe(tuning.racker.columns * tuning.racker.rows.length);
  });
});
