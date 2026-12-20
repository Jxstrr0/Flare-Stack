// Life round an offshore rig (src/render/sealife.ts) and the sea it floats on.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import render from '../../src/data/tuning/render.json';
import { boatOnStation, createSeaLife, heliTarget, sprayAmount, type SeaLifeInput } from '../../src/render/sealife';
import { createSea, waveHeight } from '../../src/render/sea';

const L = render.seaLife;

describe('spray on the legs', () => {
  it('needs some sea, and grows to full in a big one', () => {
    expect(sprayAmount(0)).toBe(0);
    expect(sprayAmount(L.spray.minHsM)).toBe(0);
    expect(sprayAmount((L.spray.minHsM + L.spray.fullHsM) / 2)).toBeCloseTo(0.5);
    expect(sprayAmount(12)).toBe(1);
  });
});

describe('the supply boat', () => {
  it('stands off through the working day in a sea it can work in', () => {
    expect(boatOnStation(10, 1)).toBe(true);
    expect(boatOnStation(3, 1)).toBe(false);
    expect(boatOnStation(10, L.boat.maxHsM + 0.1)).toBe(false);
  });
});

describe('the crew change helicopter', () => {
  it('is on the deck around each crew change and away between', () => {
    expect(heliTarget(5.7)).toBe(true);
    expect(heliTarget(6.1)).toBe(true);
    expect(heliTarget(17.6)).toBe(true);
    expect(heliTarget(12)).toBe(false);
    expect(heliTarget(2)).toBe(false);
  });

  it('flies in over flyS real seconds rather than jumping', () => {
    const life = createSeaLife('jackup', -9, -30);
    const sea = { heightAt: () => -30 };
    const input = (hour: number, dt = 1): SeaLifeInput => ({ hourOfDay: hour, hsM: 1, sea, dark: 0, lit: new THREE.Color(1, 1, 1), time: 0, dt, still: false });
    life.update(input(12));
    expect(life.heliIn).toBe(0);
    life.update(input(5.8, L.heli.flyS / 2));
    expect(life.heliIn).toBeCloseTo(0.5);
    life.update(input(5.8, L.heli.flyS));
    expect(life.heliIn).toBe(1);
    expect(life.boatShowing).toBe(false); // 05:48, before the boat's day
    life.update(input(10));
    expect(life.boatShowing).toBe(true);
    life.dispose();
  });
});

describe('the sea the boat floats on', () => {
  it('matches the water drawn: flat with no waves, within the wave height with them', () => {
    expect(waveHeight(10, -20, 5, 0)).toBe(0);
    for (let x = -50; x <= 50; x += 7) expect(Math.abs(waveHeight(x, x * 0.5, 3, 1))).toBeLessThanOrEqual(1.0001);
    const sea = createSea(-25, true);
    sea.update(2, 0, 4, new THREE.Color(0.5, 0.6, 0.7));
    expect(sea.heightAt(-62, -70)).toBeCloseTo(-25 + waveHeight(-62, -70, 4, 1 * render.sea.heightScale));
    sea.dispose();
  });
});
