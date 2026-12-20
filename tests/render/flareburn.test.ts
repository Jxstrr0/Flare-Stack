// How hard the flare burns (src/render/flareburn.ts), its colours and smoke
// (src/render/night.ts), and the plumes and wind (src/render/plume.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import night from '../../src/data/tuning/night.json';
import lease from '../../src/data/tuning/lease.json';
import { FlareMeter, flareBurn } from '../../src/render/flareburn';
import { flameColours, flareSmoke } from '../../src/render/night';
import { createPlume, windOver } from '../../src/render/plume';

const F = night.flare;

describe('flare burn', () => {
  it('is the pilot with no gas and full with ventBblMin going to the flare', () => {
    expect(flareBurn(0, 0)).toBe(0);
    expect(flareBurn(F.ventBblMin, 0)).toBeCloseTo(1);
    expect(flareBurn(F.ventBblMin * 5, 99999)).toBe(1);
    expect(flareBurn(-3, -3)).toBe(0);
  });

  it('gets only part way on gas at the shakers alone', () => {
    expect(flareBurn(0, F.gasUnits * 10)).toBeCloseTo(F.gasShare);
  });

  it('reads the vent rate from the tour total, smoothed, and settles back when venting stops', () => {
    const m = new FlareMeter();
    let vented = 0;
    expect(m.read({ seconds: 0, ventedBbl: 0, gasUnits: 0 })).toBe(0);
    // A full-size vent rate for ten game minutes, read once a game second.
    for (let s = 1; s <= 600; s++) {
      vented += F.ventBblMin / 60;
      m.read({ seconds: s, ventedBbl: vented, gasUnits: 0 });
    }
    expect(m.ventBblMin).toBeCloseTo(F.ventBblMin, 1);
    expect(m.read({ seconds: 601, ventedBbl: vented, gasUnits: 0 })).toBeGreaterThan(0.9);
    for (let s = 602; s <= 1200; s++) m.read({ seconds: s, ventedBbl: vented, gasUnits: 0 });
    expect(m.read({ seconds: 1201, ventedBbl: vented, gasUnits: 0 })).toBeLessThan(0.01);
  });

  it('starts over on a new tour (the clock or the total going back)', () => {
    const m = new FlareMeter();
    m.read({ seconds: 0, ventedBbl: 0, gasUnits: 0 });
    m.read({ seconds: 60, ventedBbl: 3, gasUnits: 0 });
    expect(m.ventBblMin).toBeGreaterThan(0);
    m.read({ seconds: 5, ventedBbl: 0, gasUnits: 0 });
    expect(m.ventBblMin).toBe(0);
  });

  it('holds still while the game clock stands (paused)', () => {
    const m = new FlareMeter();
    m.read({ seconds: 0, ventedBbl: 0, gasUnits: 0 });
    const a = m.read({ seconds: 30, ventedBbl: 1, gasUnits: 0 });
    expect(m.read({ seconds: 30, ventedBbl: 1, gasUnits: 0 })).toBe(a);
  });
});

describe('flame colour and smoke', () => {
  const core = new THREE.Color();
  const body = new THREE.Color();

  it('burns blue at the root as a pilot and yellow-white as it grows', () => {
    flameColours(0, core, body);
    expect(core.getHexString()).toBe(new THREE.Color(F.pilotCore).getHexString());
    expect(core.b).toBeGreaterThan(core.r);
    flameColours(F.yellowAt, core, body);
    expect(core.getHexString()).toBe(new THREE.Color(F.coreColour).getHexString());
    expect(body.getHexString()).toBe(new THREE.Color(F.flameColour).getHexString());
  });

  it('turns deep orange burning hard', () => {
    flameColours(1, core, body);
    expect(body.getHexString()).toBe(new THREE.Color(F.sootColour).getHexString());
  });

  it('smokes only past sootFrom, thickest at full burn', () => {
    expect(flareSmoke(0)).toBe(0);
    expect(flareSmoke(F.sootFrom)).toBe(0);
    expect(flareSmoke((F.sootFrom + 1) / 2)).toBeCloseTo(0.5);
    expect(flareSmoke(1)).toBe(1);
  });
});

describe('plumes and wind', () => {
  it('blows the way the windsocks point, stronger under cloud and in snow', () => {
    const calm = windOver(0, 0);
    expect(Math.hypot(calm.x, calm.z)).toBeCloseTo(lease.wind.calmMps);
    expect(calm.x).toBeGreaterThan(0);
    const storm = windOver(1, 1);
    expect(Math.hypot(storm.x, storm.z)).toBeCloseTo(lease.wind.calmMps + lease.wind.cloudMps + lease.wind.snowMps);
  });

  it('is one instanced draw with a puff per source per puffs, hidden when nothing comes out', () => {
    const p = createPlume([{ x: 0, y: 0, z: 0 }, { x: 2, y: 0, z: 0 }], F.smoke);
    const g = p.mesh.geometry as THREE.InstancedBufferGeometry;
    expect(g.instanceCount).toBe(2 * F.smoke.puffs);
    const frame = { time: 1, wind: { x: 1, z: 0 }, lit: new THREE.Color(1, 1, 1) };
    p.update({ ...frame, strength: 0 });
    expect(p.mesh.visible).toBe(false);
    p.update({ ...frame, strength: 0.5 });
    expect(p.mesh.visible).toBe(true);
    p.dispose();
  });

  it('thins out over easeS when what feeds it stops, instead of switching off', () => {
    const p = createPlume([{ x: 0, y: 0, z: 0 }], F.smoke);
    const frame = { wind: { x: 1, z: 0 }, lit: new THREE.Color(1, 1, 1) };
    p.update({ ...frame, time: 10, strength: 1 });
    expect(p.strength).toBe(1);
    let t = 10;
    for (; t < 10 + lease.plume.easeS / 2 - 1e-9; t += 0.1) p.update({ ...frame, time: t + 0.1, strength: 0 });
    expect(p.strength).toBeGreaterThan(0.4);
    expect(p.strength).toBeLessThan(0.6);
    expect(p.mesh.visible).toBe(true);
    for (; t < 10 + lease.plume.easeS + 0.5; t += 0.1) p.update({ ...frame, time: t + 0.1, strength: 0 });
    expect(p.strength).toBe(0);
    expect(p.mesh.visible).toBe(false);
    p.dispose();
  });
});
