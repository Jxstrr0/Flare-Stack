// Lease lights and crew trucks (src/render/lease.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import lease from '../../src/data/tuning/lease.json';
import render from '../../src/data/tuning/render.json';
import safety from '../../src/data/tuning/safety.json';
import { createLease, crewTime, lightOn, strikeLevel, type LeaseInput } from '../../src/render/lease';

const L = lease.lights;
const T = lease.trucks;
const [dayStart, nightStart] = safety.crewChangeHours as [number, number];

describe('photocells', () => {
  it('turn each light on as the sun drops past its own offset', () => {
    const at = render.sun.floodsBelowDeg;
    expect(lightOn(at + 5, 0)).toBe(false);
    expect(lightOn(at - 0.1, 0)).toBe(true);
    // A light with a positive offset comes on earlier, while the sun is higher.
    expect(lightOn(at + 1, 1.5)).toBe(true);
    expect(lightOn(at + 1, -0.5)).toBe(false);
  });
});

describe('metal-halide strike', () => {
  it('is dark when off, dim when struck and full once warm', () => {
    expect(strikeLevel(0, 0)).toBe(0);
    const early = strikeLevel(L.flickerS + 0.01, 0);
    expect(early).toBeGreaterThan(0.2);
    expect(early).toBeLessThan(1);
    expect(strikeLevel(L.strikeS, 0)).toBeCloseTo(1);
    expect(strikeLevel(L.strikeS * 3, 0)).toBeCloseTo(1);
  });
  it('flickers while it strikes', () => {
    const levels = new Set<number>();
    for (let w = 0; w < 2; w += 0.05) levels.add(Math.round(strikeLevel(0.5, w) * 100));
    expect(levels.size).toBeGreaterThan(1);
  });
});

describe('crew change', () => {
  it('knows which crew is on tour', () => {
    expect(crewTime(dayStart + 3).crew).toBe('day');
    expect(crewTime(nightStart + 3).crew).toBe('night');
    expect(crewTime((dayStart + 23) % 24).crew).toBe('night');
  });
  it('brings the next crew in before the change and sends the last one out after', () => {
    expect(crewTime(nightStart - T.arriveH / 2)).toEqual({ crew: 'day', arriving: true, leaving: false });
    expect(crewTime(nightStart + T.leaveH / 2)).toEqual({ crew: 'night', arriving: false, leaving: true });
    expect(crewTime(dayStart - T.arriveH / 2 + 24)).toEqual({ crew: 'night', arriving: true, leaving: false });
    expect(crewTime(12)).toEqual({ crew: 'day', arriving: false, leaving: false });
  });
});

function input(over: Partial<LeaseInput>): LeaseInput {
  return { sunDeg: 30, hourOfDay: 12, dark: 0, time: 0, dt: 0.1, towerGone: false, settled: false, lit: new THREE.Color(1, 1, 1), ...over };
}

describe('the lease', () => {
  const days = T.dayBays.length;

  it('parks the crew on tour and keeps the lights off by day', () => {
    const l = createLease(5.5, 33);
    l.update(input({}));
    expect(l.state.lights.every((v) => v === 0)).toBe(true);
    expect(l.state.trucks.slice(0, days).every((s) => s === 'parked')).toBe(true);
    expect(l.state.trucks.slice(days).every((s) => s === 'away')).toBe(true);
    l.dispose();
  });

  it('shows the lights full at once on a new night tour', () => {
    const l = createLease(5.5, 33);
    l.update(input({ sunDeg: -10, hourOfDay: 22, dark: 1 }));
    expect(l.state.lights.every((v) => v > 0.99)).toBe(true);
    expect(l.state.trucks.slice(days).every((s) => s === 'parked')).toBe(true);
    l.dispose();
  });

  it('drives the next crew in, then the last crew out', () => {
    const l = createLease(5.5, 33);
    const before = nightStart - T.arriveH - 0.05;
    l.update(input({ hourOfDay: before }));
    // Half an hour before the change: the night crew's trucks start in.
    l.update(input({ hourOfDay: before + 0.1 }));
    l.update(input({ hourOfDay: before + 0.1, dt: 1 }));
    expect(l.state.trucks.slice(days)).toContain('moving');
    for (let i = 0; i < 40; i++) l.update(input({ hourOfDay: before + 0.1, dt: 1 }));
    expect(l.state.trucks.every((s) => s === 'parked')).toBe(true);
    // After the change: the day crew backs out and goes.
    l.update(input({ hourOfDay: nightStart + T.leaveH + 0.01, dt: 1 }));
    l.update(input({ hourOfDay: nightStart + T.leaveH + 0.01, dt: 1 }));
    expect(l.state.trucks.slice(0, days)).toContain('moving');
    for (let i = 0; i < 40; i++) l.update(input({ hourOfDay: nightStart + T.leaveH + 0.01, dt: 1 }));
    expect(l.state.trucks.slice(0, days).every((s) => s === 'away')).toBe(true);
    expect(l.state.trucks.slice(days).every((s) => s === 'parked')).toBe(true);
    l.dispose();
  });

  it('has no trucks offshore', () => {
    const l = createLease(9, 38);
    l.setTrucks(false);
    l.update(input({}));
    expect(l.state.trucks.every((s) => s === 'away')).toBe(true);
    l.dispose();
  });

  it('draws in three calls: glows, pools and trucks', () => {
    const l = createLease(5.5, 33);
    let meshes = 0;
    l.group.traverse((o) => {
      if ((o as THREE.Mesh).isMesh || (o as THREE.Points).isPoints) meshes++;
    });
    expect(meshes).toBe(3);
    l.dispose();
  });
});
