// The country round the lease (src/render/landscape.ts): the lease's own
// ground stays flat, nothing grows on it or in front of the outside cameras,
// and the same region always looks the same.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/landscape.json';
import { countryOf, heightAt, plant, woodsAt } from '../../src/render/landscape';

const ids = Object.keys(tuning.regions);
const G = tuning.clearing;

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
      const off = Math.acos((t.x * G.toward[0]! + t.z * G.toward[1]!) / r) * (180 / Math.PI);
      if (r < G.toM) expect(off).toBeGreaterThan(G.halfDeg - 1);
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
