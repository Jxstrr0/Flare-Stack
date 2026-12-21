// The country round the lease (src/render/landscape.ts): the lease's own
// ground stays flat, nothing grows on it or in front of the outside cameras,
// and the same region always looks the same.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/landscape.json';
import render from '../../src/data/tuning/render.json';
import title from '../../src/data/tuning/title.json';
import { countryOf, heightAt, plant, woodsAt } from '../../src/render/landscape';

const ids = Object.keys(tuning.regions);
const CLEARINGS = tuning.clearings;
/** Degrees between a spot and the way a clearing faces. */
const degOff = (x: number, z: number, [ux, uz]: number[]): number => Math.acos((x * ux! + z * uz!) / Math.hypot(x, z)) * (180 / Math.PI);

describe('landscape', () => {
  it('has a country for every region on land, and the plain or the sea for the rest', () => {
    expect(ids.sort()).toEqual(['coldspring', 'esker', 'fireweed', 'frostbank', 'ossara']);
    expect(countryOf('greybanks')).toBeNull();
    expect(countryOf(null)).toBeNull();
  });

  it.each(ids)('%s: flat under the lease, and never below the plain past its edge', (id) => {
    const c = countryOf(id)!;
    for (let a = 0; a < 360; a += 5) {
      const [ux, uz] = [Math.cos((a * Math.PI) / 180), Math.sin((a * Math.PI) / 180)];
      for (const r of [0, 30, tuning.flatM]) expect(heightAt(c, ux * r, uz * r)).toBeCloseTo(0);
      for (let r = tuning.flatM; r <= tuning.edgeM; r += 10) expect(heightAt(c, ux * r, uz * r)).toBeGreaterThan(-c.dropM);
    }
  });

  it.each(ids)('%s: plants the same trees every time, off the lease and out of the cameras\u2019 way', (id) => {
    const c = countryOf(id)!;
    const trees = plant(c, 800);
    expect(plant(c, 800)).toEqual(trees);
    expect(trees.length > 0).toBe(!!c.trees);
    for (const t of trees) {
      const r = Math.hypot(t.x, t.z);
      expect(r).toBeGreaterThan(tuning.flatM);
      expect(t.y).toBe(heightAt(c, t.x, t.z));
      for (const k of CLEARINGS) if (r < k.toM) expect(degOff(t.x, t.z, k.toward)).toBeGreaterThan(k.halfDeg - 1);
    }
  });

  it('keeps the start screen\u2019s and the blowout\u2019s cameras inside a clearing', () => {
    const spots = [[title.portrait.position[0]!, title.portrait.position[2]!], [title.wide.position[0]!, title.wide.position[2]!], [render.blowout.wide.to[0]!, render.blowout.wide.to[2]!]];
    for (const [x, z] of spots) {
      // On the bare lease, or in the middle half of a clearing.
      const clear = CLEARINGS.some((k) => Math.hypot(x!, z!) < k.toM && degOff(x!, z!, k.toward) < k.halfDeg / 2);
      expect(clear || Math.hypot(x!, z!) < tuning.flatM).toBe(true);
    }
  });

  it('thins the trees out toward the snow line', () => {
    const c = countryOf('coldspring')!;
    const { toward, snowM } = c.mountains!;
    let seen = 0;
    for (let r = 100; r < 380; r += 3) {
      const [x, z] = [toward[0]! * r, toward[1]! * r];
      if (heightAt(c, x, z) < snowM) continue;
      seen++;
      expect(woodsAt(c, x, z)).toBe(0);
    }
    expect(seen).toBeGreaterThan(0);
  });
});
