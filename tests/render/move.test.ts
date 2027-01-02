import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import tuning from '../../src/data/tuning/move.json';
import { en } from '../../src/data/strings/en';
import { fadeAt, mastDeg, moveSeconds, moveWay, seaRun, shotAt, walkAt, type MoveKind, type MoveWay, type ShotName } from '../../src/render/move/plan';
import { PARTS, partOf, sortCorners } from '../../src/render/move/parts';
import render from '../../src/data/tuning/render.json';
import { shipOutline } from '../../src/render/site';
import { siteOf } from '../../src/render/siteKind';
import { kitSizes, type KitStyle } from '../../src/render/rigkit/style';

const WAYS = Object.keys(tuning.runs) as MoveWay[];
const KINDS: MoveKind[] = ['full', 'short'];

describe('the running order of a rig move', () => {
  it('sends each rig its own way', () => {
    expect(moveWay(siteOf('jackup'), false)).toBe('jackup');
    expect(moveWay(siteOf('semi'), false)).toBe('semi');
    expect(moveWay(siteOf('drillship'), false)).toBe('ship');
    expect(moveWay(siteOf('triple'), true)).toBe('pad');
    expect(moveWay(siteOf('arctic'), false)).toBe('road');
  });

  it('keeps the whole move under 45 seconds and the short one under 12', () => {
    for (const way of WAYS) {
      expect(moveSeconds(way, 'full'), way).toBeLessThanOrEqual(45);
      expect(moveSeconds(way, 'short'), way).toBeLessThanOrEqual(12);
      expect(moveSeconds(way, 'short'), way).toBeLessThan(moveSeconds(way, 'full'));
    }
  });

  it('plays every shot, each with a line under it, and holds the last', () => {
    for (const way of WAYS) {
      for (const kind of KINDS) {
        const seen = new Set<ShotName>();
        const long = moveSeconds(way, kind);
        for (let t = 0; t < long; t += 0.25) seen.add(shotAt(way, kind, t).name);
        expect([...seen]).toEqual(tuning.runs[way][kind]);
        expect(shotAt(way, kind, long + 5)).toMatchObject({ f: 1, left: 0 });
        for (const name of seen) expect(Object.keys(en)).toContain(`move.${name}`);
      }
    }
  });

  it('opens from black, goes out in black and is clear in between', () => {
    expect(fadeAt('road', 'full', 0)).toBe(1);
    expect(fadeAt('road', 'full', 3)).toBe(0);
    expect(fadeAt('road', 'full', moveSeconds('road', 'full'))).toBe(1);
  });
});

describe('how the heavy things move', () => {
  /** The biggest step a number takes between frames, 60 a second. */
  function biggestStep(seconds: number, at: (s: number) => number): number {
    let most = 0;
    for (let s = 1 / 60; s <= seconds; s += 1 / 60) most = Math.max(most, Math.abs(at(s) - at(s - 1 / 60)));
    return most;
  }

  it('lowers and raises the mast without a jerk, all the way down and all the way up', () => {
    for (const name of ['lower', 'land', 'lift', 'stand'] as const) expect(biggestStep(tuning.shots[name].seconds, (s) => mastDeg(name, s)), name).toBeLessThan(0.35);
    expect(mastDeg('lower', 0)).toBeCloseTo(0, 5);
    expect(mastDeg('land', tuning.shots.land.seconds)).toBeCloseTo(90, 0);
    expect(mastDeg('lift', 0)).toBeCloseTo(90, 0);
    expect(mastDeg('stand', tuning.shots.stand.seconds)).toBeCloseTo(0, 0);
    expect(mastDeg('road', 2)).toBe(90);
  });

  it('walks one stride at a time, and the rig only slides while its feet carry it', () => {
    for (let n = 0; n < 3; n++) expect(walkAt(n).gone).toBeCloseTo(n, 5);
    for (let s = 0.01; s < 3; s += 0.01) {
      const [was, now] = [walkAt(s - 0.01), walkAt(s)];
      if (now.gone - was.gone > 1e-4) expect(Math.min(was.rigUp, now.rigUp)).toBeGreaterThan(0.99);
      // Feet planted stay where they are on the ground; they only swing once off it.
      if (now.feetUp === 0 && was.feetUp === 0) expect(now.gone + now.reach).toBeCloseTo(was.gone + was.reach, 2);
      // Something always holds it up.
      expect(now.rigUp > 0 && now.feetUp > 0).toBe(false);
    }
  });

  it('floats the jackup on its hull with its legs down, and tows it with them up', () => {
    const S = tuning.sea as { upM: Record<string, number[]>; legsM: Record<string, number[]> };
    // While the hull comes down the legs stand still on the seabed: both change as one.
    for (const name of ['jackDown', 'jackUp'] as const) {
      for (let s = 0; s < tuning.shots[name].seconds; s += 0.5) expect(seaRun(name, S.legsM, s)).toBeCloseTo(seaRun(name, S.upM, s), 5);
    }
    // At work again at the end of the last shot.
    expect(seaRun('jackUp', S.upM, tuning.shots.jackUp.seconds)).toBeCloseTo(0, 5);
    expect(seaRun('ballast', S.upM, tuning.shots.ballast.seconds)).toBeCloseTo(0, 5);
    expect(Math.min(...S.legsM.jackupTow!)).toBeGreaterThan(Math.max(...S.legsM.legsUp!));
  });
});

describe('the drillship', () => {
  it('sails to the new well and stops over it', () => {
    const { shipM } = tuning.sea as { shipM: Record<string, number[]> };
    expect(seaRun('shipArrive', shipM, tuning.shots.shipArrive.seconds)).toBeCloseTo(0, 5);
    expect(seaRun('shipAway', shipM, 0)).toBe(0);
  });

  it('has one hull from the deck to the water, drawn in and raked back at the bow', () => {
    const [deck, water] = [shipOutline(1), shipOutline(0)];
    const at = (o: [number, number][], pick: (...n: number[]) => number, k: 0 | 1): number => pick(...o.map((p) => p[k]));
    // The same on both sides, and as wide at the water amidships.
    for (const o of [deck, water]) expect(at(o, Math.min, 0)).toBe(-at(o, Math.max, 0));
    expect(at(water, Math.max, 0)).toBe(at(deck, Math.max, 0));
    expect(at(water, Math.min, 1)).toBeGreaterThan(at(deck, Math.min, 1));
    // The helideck stands inside the bow, ahead of the rig and its pad.
    const { heli } = render.site.ship;
    expect(heli.z).toBeGreaterThan(at(deck, Math.min, 1));
    expect(heli.z).toBeLessThan(-kitSizes('drillship').padHalf);
  });
});

describe('taking the baked rig apart', () => {
  const box = (cx: number, cy: number, cz: number, hx: number, hy: number, hz: number) => ({ min: [cx - hx, cy - hy, cz - hz] as const, max: [cx + hx, cy + hy, cz + hz] as const });

  it('knows a part by where it stands, on every land rig', () => {
    for (const style of ['single', 'double', 'triple', 'heavy'] as KitStyle[]) {
      const k = kitSizes(style);
      const ground = -k.floorHeight;
      expect(partOf(style, 'pad', box(0, ground, 0, k.padHalf, 0.1, k.padHalf))).toBe('ground');
      expect(partOf(style, 'yellow', box(0, k.mastHeight * 0.6, 0, 0.5, 0.1, 0.1))).toBe('mast');
      expect(partOf(style, 'steel', box(-k.floorHalf + 0.5, ground / 2 - 0.5, 0, 0.3, 1, 1))).toBe('baseLeft');
      expect(partOf(style, 'steel', box(k.floorHalf - 0.5, ground / 2 - 0.5, 0, 0.3, 1, 1))).toBe('baseRight');
      expect(partOf(style, 'steel', box(0, -0.2, 0, k.floorHalf, 0.2, k.floorHalf))).toBe('floor');
      expect(partOf(style, 'cream', box(17, ground + 1.5, 8, 1.5, 1.5, 5))).toBe('officeShack');
    }
  });

  it('gives every corner of a welded piece the same part', () => {
    const boxes = [new THREE.BoxGeometry(1, 1, 1), new THREE.BoxGeometry(1, 1, 1).translate(5, 0, 0)];
    const at = new THREE.BufferAttribute(new Float32Array(boxes.flatMap((b) => [...b.attributes.position!.array])), 3);
    const each = boxes[0]!.attributes.position!.count;
    const index = boxes.flatMap((b, i) => [...b.index!.array].map((n) => n + i * each));
    const parts = sortCorners(at, index, new THREE.Matrix4(), (b) => (b.max[0] > 3 ? PARTS.indexOf('rest') : PARTS.indexOf('mast')));
    expect(new Set(parts.slice(0, each))).toEqual(new Set([PARTS.indexOf('mast')]));
    expect(new Set(parts.slice(each))).toEqual(new Set([PARTS.indexOf('rest')]));
  });
});
