// The Supporter crew kit (Kelbo, 18 Dec 2026): looks only. A Supporter's crew
// wears Longlight-coloured hard hats; nothing else about the figures changes.

import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import handler from '../../src/data/tuning/handler.json';
import tuning from '../../src/data/tuning/render.json';
import { CREW } from '../../src/render/blowout';
import { createPipeWork, type PipeWorkInput, type V3 } from '../../src/render/rigkit/pipework';
import { createCrew, FLOOR, roundHoles, Runner } from '../../src/render/crew';
import { Gait, type GaitGoal } from '../../src/render/gait';
import type { FloorWork } from '../../src/render/pose';

/** Every vertex colour in the crew, as hex, figure by figure. */
function colours(group: THREE.Group): string[][] {
  const out: string[][] = [];
  for (const figure of group.children) {
    const seen = new Set<string>();
    figure.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const c = (o.geometry as THREE.BufferGeometry).getAttribute('color');
      const col = new THREE.Color();
      for (let i = 0; i < c.count; i++) seen.add(`#${col.setRGB(c.getX(i), c.getY(i), c.getZ(i)).getHexString()}`);
    });
    out.push([...seen].sort());
  }
  return out;
}

describe('the Supporter crew kit', () => {
  it('paints the hard hats Longlight colours and back, and nothing else', () => {
    const crew = createCrew();
    const everyday = colours(crew.group);
    crew.setSupporter(true);
    const kit = colours(crew.group);
    kit.forEach((figure, i) => {
      expect(figure).toContain(tuning.crew.colours.supporterHat[i]!.toLowerCase());
      // Only the hat colour changed: the coveralls, stripes, skin and boots stay.
      const lost = everyday[i]!.filter((c) => !figure.includes(c));
      expect(lost).toEqual([tuning.crew.colours.hat[i]!.toLowerCase()]);
    });
    crew.setSupporter(false);
    expect(colours(crew.group)).toEqual(everyday);
    crew.dispose();
  });

  it('keeps the Supporter colours to the studio palette', () => {
    // Longlight's own colours (the site's --ll-* variables).
    const LONGLIGHT = ['#7b3fc4', '#b48ce8', '#d97757', '#faf9f5', '#141413'];
    for (const hex of [...tuning.crew.colours.supporterHat, tuning.supporter.flag, tuning.supporter.stripe]) {
      expect(LONGLIGHT).toContain(hex.toLowerCase());
    }
  });
});

// Kelbo, 21 Dec 2026: the crew "to look correct and glassy smooth and not
// janky or jumpy". What janky was: feet that slid, bodies that jumped between
// frames, hands nowhere near the tools, tools that moved by themselves.

/** The biggest change of pace from one frame to the next, in metres: what the eye sees as a jolt. */
function jolt(path: [number, number, number][]): number {
  let most = 0;
  for (let k = 2; k < path.length; k++) {
    const [a, b, c] = [path[k - 2]!, path[k - 1]!, path[k]!];
    most = Math.max(most, Math.hypot(c[0] - 2 * b[0] + a[0], c[1] - 2 * b[1] + a[1], c[2] - 2 * b[2] + a[2]));
  }
  return most;
}

describe('the steps', () => {
  /** Walks a gait to each goal in turn, `seconds` on each, checking every frame that a foot on the ground stays put. */
  function walk(goals: GaitGoal[], seconds: number, fps: number): { gait: Gait; body: [number, number, number][]; steps: number } {
    const gait = new Gait(0, 0, 0);
    const body: [number, number, number][] = [];
    let steps = 0;
    for (const goal of goals) {
      for (let k = 0; k < seconds * fps; k++) {
        const was = gait.feet.map((f) => ({ ...f }));
        gait.step(goal, 1 / fps);
        gait.feet.forEach((f, i) => {
          const w = was[i]!;
          if (f.swing === null && w.swing === null) expect([f.x, f.y, f.z, f.yaw]).toEqual([w.x, w.y, w.z, w.yaw]);
          if (f.swing !== null && w.swing === null) steps++;
        });
        // One foot is always on the ground, and never left far behind.
        expect(gait.feet.some((f) => f.swing === null)).toBe(true);
        for (const f of gait.feet) expect(Math.hypot(f.x - gait.x, f.z - gait.z)).toBeLessThan(0.65);
        body.push([gait.x, gait.heading, gait.z]);
      }
    }
    return { gait, body, steps };
  }
  const goals: GaitGoal[] = [
    { x: 2, z: 1, heading: 2 },
    { x: 1.6, z: 1, heading: 2 }, // a step back
    { x: 1.6, z: 1, heading: -1 }, // round on the spot
  ];

  it('never slides a foot that is on the ground, and gets there', () => {
    const { gait, body, steps } = walk(goals, 5, 60);
    expect(gait.x).toBeCloseTo(1.6, 2);
    expect(gait.z).toBeCloseTo(1, 2);
    expect(Math.cos(gait.heading + 1)).toBeCloseTo(1, 3);
    expect(steps).toBeGreaterThan(6);
    expect(steps).toBeLessThan(30);
    expect(jolt(body)).toBeLessThan(0.008);
  });

  it('stands still once there', () => {
    const { steps } = walk([{ x: 0, z: 0, heading: 0 }], 10, 60);
    expect(steps).toBe(0);
  });

  it('goes the same way at 30 frames a second as at 60', () => {
    const slow = walk(goals, 3, 30).body;
    const fast = walk(goals, 3, 60).body;
    slow.forEach((at, k) => at.forEach((v, a) => expect(v).toBeCloseTo(fast[2 * k + 1]![a]!, 2)));
  });

  it('can be sent somewhere else halfway without a jolt', () => {
    const { body } = walk([{ x: 3, z: 0, heading: 0 }, { x: 0, z: 2, heading: 0 }, { x: -1, z: -1, heading: 3 }], 0.7, 60);
    expect(jolt(body)).toBeLessThan(0.008);
  });

  it('never crosses its feet, whichever way it is sent', () => {
    const gait = new Gait(0, 0, 0);
    // Pushed about and turned, as behind a swinging tong.
    for (let k = 0; k < 60 * 20; k++) {
      const t = k / 60;
      const v = 0.6 * Math.cos(t * 1.7);
      gait.step({ x: 0.35 * Math.sin(t * 1.7), z: 0.2 * Math.sin(t * 0.9), heading: 0.4 * Math.sin(t * 0.6), brace: t % 6 < 3 ? 1 : 0, vx: v }, 1 / 60);
      const [l, r] = gait.feet;
      const across = (l.x - r.x) * Math.cos(gait.heading) - (l.z - r.z) * Math.sin(gait.heading);
      if (l.swing === null && r.swing === null) expect(across).toBeGreaterThan(0.08);
    }
  });

  it('sidesteps past the mousehole without crossing its feet, at the pace a pipe is walked', () => {
    const [hx, hz] = tuning.crew.holes.at[0] as [number, number, number];
    const mps = handler.byHand.walkMps;
    for (const back of [0.25, 0.45, 0.65]) {
      for (const way of [1, -1]) {
        const gait = new Gait(hx - way, hz + back, Math.PI, FLOOR);
        for (let k = 0; k < 60 * 6; k++) {
          const t = Math.min(1, (k * mps) / 120);
          gait.step({ x: hx - way + 2 * way * t, z: hz + back, heading: Math.PI, vx: t < 1 ? mps * way : 0 }, 1 / 60);
          const [l, r] = gait.feet;
          const across = (l.x - r.x) * Math.cos(gait.heading) - (l.z - r.z) * Math.sin(gait.heading);
          const along = Math.abs((l.x - r.x) * Math.sin(gait.heading) + (l.z - r.z) * Math.cos(gait.heading));
          if (l.swing === null && r.swing === null && along < 0.3) expect(across).toBeGreaterThan(0);
          for (const f of gait.feet) expect(Math.hypot(f.x - gait.x, f.z - gait.z)).toBeLessThan(0.8);
        }
        expect(gait.x).toBeCloseTo(hx + way, 2);
      }
    }
  });

  it('walks round the holes in the floor with empty hands, and gets there', () => {
    for (const [hx, hz, r] of tuning.crew.holes.at as [number, number, number][]) {
      for (let a = 0; a < 6; a++) {
        const [ux, uz] = [Math.cos(a), Math.sin(a)];
        const gait = new Gait(hx - ux, hz - uz + 0.05, 0);
        const goal = { x: hx + ux, z: hz + uz, heading: 0 };
        for (let k = 0; k < 60 * 8; k++) {
          gait.step(roundHoles(gait, goal), 1 / 60);
          // Never over the hole or its rim.
          expect(Math.hypot(gait.x - hx, gait.z - hz)).toBeGreaterThan(r);
        }
        expect(Math.hypot(gait.x - goal.x, gait.z - goal.z)).toBeLessThan(0.02);
      }
    }
  });

  it('steps up onto the table housing, and never stands half over its edge', () => {
    const half = tuning.rotary.housingHalf;
    expect(FLOOR(0, 0, 0).y).toBe(tuning.rotary.tableTop);
    expect(FLOOR(half + 0.5, 0, 0)).toEqual({ x: half + 0.5, y: 0, z: 0 });
    // Beside it facing it, the toes stay out of its side; on it, the heels stay on.
    expect(FLOOR(half + 0.02, 0.3, -Math.PI / 2).x).toBeGreaterThan(half + 0.2);
    expect(FLOOR(half - 0.02, 0.3, -Math.PI / 2).x).toBeLessThan(half - 0.03);
    expect(FLOOR(half - 0.02, 0.3, Math.PI / 2).x).toBeLessThan(half - 0.2);
    // And nobody stands in the rathole.
    for (const [x, z, r] of tuning.crew.holes.at as [number, number, number][]) {
      const at = FLOOR(x + 0.05, z, 0);
      expect(Math.hypot(at.x - x, at.z - z)).toBeGreaterThan(r);
    }
  });
});

describe('the floor crew at work', () => {
  const dt = 1 / 60;
  /** Drilling along near the top of a stand, on a rig with no iron roughneck. */
  const base: PipeWorkInput = { simQuillM: 9, connection: false, drilling: true, job: null, rpm: 100, roughneck: false, holding: null };

  /** Plays the floor work and the crew together, as rig.ts does, and keeps every frame. */
  function play(input: (t: number) => Partial<PipeWorkInput>, seconds: number, hurry = false) {
    const crew = createCrew();
    const work = createPipeWork('single', true);
    const frames: { w: FloorWork; hands: { at: [number, number, number]; hold: number; reach: number; tool: [number, number, number]; free: string | null; up: number }[] }[] = [];
    for (let t = 0; t < seconds; t += dt) {
      const w = work.step({ ...base, ...input(t), holding: hurry ? null : crew.holding() }, dt, false).floor;
      crew.update(dt, t, w, null, false);
      frames.push({
        w: { ...w },
        hands: crew.hands().map(({ gait, hold, grips, gesture }) => {
          const g = grips[0].at.clone().add(grips[1].at).multiplyScalar(0.5);
          return { at: [gait.x, gait.heading, gait.z], hold, reach: Math.hypot(g.x - gait.x, g.z - gait.z), tool: [g.x, g.y, g.z], free: gesture!.left + gesture!.right > 0.004 ? gesture!.is : null, up: gesture!.left };
        }),
      });
    }
    return { crew, frames };
  }
  /** A stand drilled down by 4 s, then a connection (over in half a second in the sim) and a fresh stand. */
  const connection = (t: number): Partial<PipeWorkInput> => (t < 4 ? { simQuillM: tuning.rig.stickUp + 4 - t } : t < 4.5 ? { simQuillM: tuning.rig.stickUp, connection: true } : {});
  /** Long enough to see all of it, from the slips going in to everyone back at their spots. */
  const CONNECTION_S = 90;
  const jobs = CREW.map((m) => m.job!);
  const moved = (a: FloorWork, b: FloorWork, k: 'slips' | 'reach'): boolean => Math.abs(a[k] - b[k]) > 1e-5;

  it('moves the slips and the tongs only with hands on them', () => {
    const { crew, frames } = play(connection, CONNECTION_S);
    let [slipsMoved, tongsMoved] = [0, 0];
    for (let k = 1; k < frames.length; k++) {
      const [a, b] = [frames[k - 1]!, frames[k]!];
      if (moved(a.w, b.w, 'slips')) {
        slipsMoved++;
        expect(b.hands[jobs.indexOf('slips')]!.hold).toBeGreaterThan(0.95);
      }
      if (moved(a.w, b.w, 'reach')) {
        tongsMoved++;
        for (const job of ['leadTong', 'backupTong']) expect(b.hands[jobs.indexOf(job as never)]!.hold).toBeGreaterThan(0.95);
      }
    }
    // The whole connection was played, in and out.
    expect(slipsMoved).toBeGreaterThan(60);
    expect(tongsMoved).toBeGreaterThan(120);
    expect(frames[frames.length - 1]!.w).toMatchObject({ step: 'idle', slips: 0, reach: 0 });
    crew.dispose();
  });

  it('signals the driller once the slips are out, with nothing in their hands', () => {
    const { crew, frames } = play(connection, CONNECTION_S);
    const slips = jobs.indexOf('slips');
    const signals = frames.filter((f) => f.hands[slips]!.free === 'signal');
    expect(Math.max(...signals.map((f) => f.hands[slips]!.up))).toBeGreaterThan(0.95);
    for (const f of signals) expect(f.w.slips).toBe(0);
    // Nobody lets go of a tool to do anything else with that hand.
    for (const f of frames) for (const h of f.hands) if (h.free) expect(h.hold).toBeLessThan(0.02);
    // The tong hands wipe their brows after the pull.
    expect(frames.some((f) => f.hands[jobs.indexOf('leadTong')]!.free === 'brow')).toBe(true);
    crew.dispose();
  });

  it('keeps each hand by their tool while it moves, with no jolt in the body or the tool', () => {
    const { crew, frames } = play(connection, CONNECTION_S);
    jobs.forEach((_, i) => {
      for (const f of frames) if (f.hands[i]!.hold > 0.95) expect(f.hands[i]!.reach).toBeLessThan(0.95);
      expect(jolt(frames.map((f) => f.hands[i]!.at))).toBeLessThan(0.008);
      // Once they have let go (under 0.002, crew.ts), the next thing they are asked for can be anywhere.
      const held = frames.map((f) => f.hands[i]!).map((h) => (h.hold >= 0.002 ? h.tool : null));
      for (let k = 2; k < held.length; k++) {
        const three = held.slice(k - 2, k + 1);
        if (three.every((at) => at !== null)) expect(jolt(three as [number, number, number][])).toBeLessThan(0.005);
      }
    });
    crew.dispose();
  });

  it('stays at the table between the stands of a trip, and goes back to their spots a while after', () => {
    const { crew, frames } = play((t) => (t < 40 ? { drilling: false, job: 'out' } : {}), 40 + CONNECTION_S);
    const home = (k: number, i: number): number => Math.hypot(frames[k]!.hands[i]!.at[0] - CREW[i]!.at[0], frames[k]!.hands[i]!.at[2] - CREW[i]!.at[2]);
    for (let k = 10 * 60; k < 40 * 60; k++) expect(home(k, jobs.indexOf('slips'))).toBeGreaterThan(0.5);
    jobs.forEach((_, i) => expect(home(frames.length - 1, i)).toBeLessThan(0.02));
    crew.dispose();
  });

  it('stands back where the machines do the work, and with Fast or Skip on', () => {
    const still = (roughneck: boolean, hurry: boolean, who: number[]): void => {
      const { crew, frames } = play((t) => ({ ...connection(t), roughneck }), CONNECTION_S, hurry);
      for (const i of who) {
        const spot = CREW[i]!.at;
        for (const f of frames) expect(Math.hypot(f.hands[i]!.at[0] - spot[0], f.hands[i]!.at[2] - spot[2])).toBeLessThan(0.01);
      }
      crew.dispose();
    };
    still(true, false, [jobs.indexOf('leadTong'), jobs.indexOf('backupTong')]);
    still(false, true, [0, 1, 2]);
  });

  it('walks the pin of every stand with both hands on it on a trip by hand, with no jolt', () => {
    const crew = createCrew();
    const work = createPipeWork('double', true);
    const i = jobs.indexOf('slips');
    const at: [number, number, number][] = [];
    let walked = 0;
    let before: V3 | null = null;
    for (let t = 0; t < 130; t += dt) {
      const { floor, scene } = work.step({ simQuillM: 19, connection: false, drilling: false, job: 'out', rpm: 0, roughneck: false, holding: crew.holding() }, dt, false);
      const hand = crew.hands()[i]!;
      // The pin the crew has been called to: near the floor, off the well's own line.
      const pin = floor.crew.pipe?.hold ? scene.pipe[1]!.foot : null;
      if (pin && before && Math.hypot(pin[0] - before[0], pin[2] - before[2]) > 1e-3) {
        walked++;
        expect(hand.hold).toBeGreaterThan(0.9);
        const g = hand.grips[0].at.clone().add(hand.grips[1].at).multiplyScalar(0.5);
        expect(Math.hypot(g.x - hand.gait.x, g.z - hand.gait.z)).toBeLessThan(0.95);
      }
      before = pin && [...pin];
      crew.update(dt, t, floor, null, false);
      at.push([hand.gait.x, hand.gait.heading, hand.gait.z]);
    }
    expect(walked).toBeGreaterThan(300);
    expect(jolt(at)).toBeLessThan(0.008);
    crew.dispose();
  });

  it.each(['out', 'in', 'casing'] as const)('goes round the pipe standing in the slips, never through it (%s)', (job) => {
    const crew = createCrew();
    const work = createPipeWork('triple', true);
    const i = jobs.indexOf('slips');
    let nearest = Infinity;
    let carried = 0;
    for (let t = 0; t < 260; t += dt) {
      const { floor } = work.step({ simQuillM: 19, connection: false, drilling: false, job, rpm: 0, roughneck: false, holding: crew.holding() }, dt, false);
      crew.update(dt, t, floor, null, false);
      const { gait, hold } = crew.hands()[i]!;
      if (floor.crew.pipe && hold > 0.9) carried++;
      nearest = Math.min(nearest, Math.hypot(gait.x, gait.z), ...gait.feet.map((f) => Math.hypot(f.x, f.z) + 0.1));
    }
    expect(carried).toBeGreaterThan(300);
    // Half a pair of shoulders, the slips and room to spare.
    expect(nearest).toBeGreaterThan(0.5);
    crew.dispose();
  });
});

describe('running from a blowout', () => {
  it('sets off, turns and stops without a jolt', () => {
    const run = new Runner([0, 0, 0], 0);
    const body: [number, number, number][] = [];
    const turn: [number, number, number][] = [];
    for (let k = 0; k < 180; k++) {
      const d = (k / 60) * tuning.blowout.runMPerS;
      // Off the way they weren't facing, then round a square corner.
      run.step({ at: d < 5 ? [2, 0, -d] : [2 + d - 5, 0, -5], heading: d < 5 ? Math.PI : Math.PI / 2, running: true, off: false }, 1 / 60);
      if (k > 20) body.push([run.at.x, run.at.y, run.at.z]);
      turn.push([run.heading, 0, 0]);
    }
    expect(jolt(body)).toBeLessThan(0.015);
    expect(jolt(turn)).toBeLessThan(0.03);
    expect(Math.cos(run.heading - Math.PI / 2)).toBeCloseTo(1, 2);
  });
});
