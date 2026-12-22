import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import {
  createCabShake,
  rigPose,
  shownPose,
} from '../../src/render/pose';
import { RIGS } from '../../src/sim/data';
import { createTour, getWell } from '../../src/sim/tour';

const FT = 0.3048;

describe('rig floor pose', () => {
  const tour = createTour('practice', 'pose-test');
  const rig = RIGS[getWell(tour.wellId).rig];
  const low = tuning.rig.stickUp;
  const high = low + rig.standFt * FT;

  it('hangs the top drive a stand up at the start and brings it down as the stand is drilled', () => {
    const t = structuredClone(tour);
    expect(rigPose(t).quillM).toBeCloseTo(high, 5);
    t.holeDepthFt = t.nextConnectionFt - rig.standFt / 2;
    expect(rigPose(t).quillM).toBeCloseTo((low + high) / 2, 5);
    t.holeDepthFt = t.nextConnectionFt;
    expect(rigPose(t).quillM).toBeCloseTo(low, 5);
  });

  it('runs a connection: slips in, top drive up, slips out', () => {
    const t = structuredClone(tour);
    t.mode = 'connection';
    const total = rig.connectionMinutes * 60;
    t.crew.work = { mode: 'connection', rolls: 1, done: 1, seconds: total };
    const at = (p: number) => {
      t.modeSecondsLeft = total * (1 - p);
      return rigPose(t);
    };
    expect(at(0).slips).toBe(true);
    expect(at(0).quillM).toBeCloseTo(low, 5);
    expect(at(0.5).quillM).toBeGreaterThan(low);
    expect(at(0.7).quillM).toBeCloseTo(high, 5);
    expect(at(0.99).slips).toBe(false);
    expect(at(0.3).rpm).toBe(0);
  });

  it('turns the pipe at the rotary speed while drilling', () => {
    const t = structuredClone(tour);
    t.live.rpm = 120;
    expect(rigPose(t).rpm).toBe(120);
  });

  it('keeps the pipe still while the drawn top drive climbs', () => {
    const t = structuredClone(tour);
    const sim = rigPose(t); // a fresh stand: the sim's top drive is at the top
    const climbing = shownPose(sim, low + 1);
    expect(climbing.rpm).toBe(0);
    expect(climbing.quillM).toBe(low + 1);
    const there = shownPose(sim, sim.quillM);
    expect(there.rpm).toBe(sim.rpm);
  });

  it('never changes the tour', () => {
    const t = structuredClone(tour);
    const before = JSON.stringify(t);
    for (const mode of ['drilling', 'connection', 'trip', 'casing', 'shutIn', 'lost'] as const) {
      t.mode = mode;
      rigPose(t);
    }
    t.mode = tour.mode;
    expect(JSON.stringify(t)).toBe(before);
  });
});

describe('cab shake', () => {
  const calm = { share: 0.3, stalled: false, slipsSet: false };
  const run = (shake: ReturnType<typeof createCabShake>, input: typeof calm, frames: number, on = true) => {
    let biggest = 0;
    for (let i = 0; i < frames; i++) {
      const v = shake.step(input, 1 / 60, on);
      biggest = Math.max(biggest, Math.abs(v.pitchDeg), Math.abs(v.yawDeg));
    }
    return biggest;
  };

  it('holds still on light torque and rattles near the limit', () => {
    expect(run(createCabShake(), calm, 60)).toBe(0);
    const near = run(createCabShake(), { ...calm, share: 0.98 }, 60);
    expect(near).toBeGreaterThan(0);
    expect(near).toBeLessThan(1);
  });

  it('jolts once on a stall or a torque spike, then settles', () => {
    const shake = createCabShake();
    shake.step(calm, 1 / 60, true);
    expect(shake.step({ ...calm, share: 0.95 }, 1 / 60, true).jolt).toBe('torque');
    expect(shake.step({ ...calm, share: 0.95 }, 1 / 60, true).jolt).toBeNull();
    expect(shake.step({ ...calm, share: 1.1, stalled: true }, 1 / 60, true).jolt).toBe('stall');
    expect(shake.step({ ...calm, share: 1.1, stalled: true }, 1 / 60, true).jolt).toBeNull();
    // Two seconds on, the light torque leaves nothing but a whisper.
    run(shake, calm, 120);
    expect(run(shake, calm, 10)).toBeLessThan(0.01);
  });

  it('thumps down as the slips go in', () => {
    const shake = createCabShake();
    const first = shake.step({ ...calm, slipsSet: true }, 1 / 60, true);
    expect(first.jolt).toBe('slips');
    expect(shake.step(calm, 1 / 30, true).pitchDeg).toBeLessThan(0);
    run(shake, calm, 30);
    expect(run(shake, calm, 10)).toBe(0);
  });

  it('keeps the view still when off but still reports the jolt', () => {
    const shake = createCabShake();
    const v = shake.step({ share: 1.2, stalled: true, slipsSet: false }, 1 / 60, false);
    expect(v).toEqual({ pitchDeg: 0, yawDeg: 0, jolt: 'stall' });
  });
});

describe('cab shake torque spikes', () => {
  it('jolts once while the torque hovers near the limit, again after it eases off', () => {
    const shake = createCabShake();
    const jolts = [0.5, 0.95, 0.88, 0.93, 0.89, 0.95, 0.6, 0.95].map((share) => shake.step({ share, stalled: false, slipsSet: false }, 1 / 60, true).jolt);
    expect(jolts.filter((j) => j === 'torque')).toHaveLength(2);
    expect(jolts[7]).toBe('torque');
  });
});

describe('cab shake on a kick', () => {
  const calm = { share: 0.3, stalled: false, slipsSet: false };
  it('rumbles as the kick grows', () => {
    const shake = createCabShake();
    let small = 0;
    let big = 0;
    for (let i = 0; i < 60; i++) small = Math.max(small, Math.abs(shake.step({ ...calm, kick: 0.2 }, 1 / 60, true).pitchDeg));
    for (let i = 0; i < 60; i++) big = Math.max(big, Math.abs(shake.step({ ...calm, kick: 1 }, 1 / 60, true).pitchDeg));
    expect(small).toBeGreaterThan(0);
    expect(big).toBeGreaterThan(small);
  });

  it('jolts once and pushes the view down when the well is shut in', () => {
    const shake = createCabShake();
    expect(shake.step({ ...calm, shutIn: true }, 1 / 60, true).jolt).toBe('bop');
    let lowest = 0;
    for (let i = 0; i < 30; i++) {
      const v = shake.step(calm, 1 / 60, true);
      expect(v.jolt).toBeNull();
      lowest = Math.min(lowest, v.pitchDeg);
    }
    expect(lowest).toBeLessThan(-0.3);
  });
});
