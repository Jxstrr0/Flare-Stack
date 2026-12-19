import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { followQuill, rigPose, shownPose, tripCycleSeconds } from '../../src/render/pose';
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
    expect(rigPose(t, 0).quillM).toBeCloseTo(high, 5);
    t.holeDepthFt = t.nextConnectionFt - rig.standFt / 2;
    expect(rigPose(t, 0).quillM).toBeCloseTo((low + high) / 2, 5);
    t.holeDepthFt = t.nextConnectionFt;
    expect(rigPose(t, 0).quillM).toBeCloseTo(low, 5);
  });

  it('runs a connection: slips in, top drive up, new joint, slips out', () => {
    const t = structuredClone(tour);
    t.mode = 'connection';
    const total = rig.connectionMinutes * 60;
    const at = (p: number) => {
      t.modeSecondsLeft = total * (1 - p);
      return rigPose(t, 0);
    };
    expect(at(0).slips).toBe(true);
    expect(at(0).quillM).toBeCloseTo(low, 5);
    expect(at(0.5).quillM).toBeGreaterThan(low);
    expect(at(0.7).quillM).toBeCloseTo(high, 5);
    expect(at(0.7).newJoint).toBe(true);
    expect(at(0.99).slips).toBe(false);
    expect(at(0.3).rpm).toBe(0);
    expect(at(0.3).gpm).toBe(0);
  });

  it('turns the pipe at the rotary speed while drilling', () => {
    const t = structuredClone(tour);
    t.live.rpm = 120;
    expect(rigPose(t, 0).rpm).toBe(120);
  });

  it('takes longer over a trip stand the longer the stand, at the same top speed', () => {
    expect(tripCycleSeconds(93)).toBeCloseTo(3 * tripCycleSeconds(31), 6);
    // Eased up and down, the top speed is 3 x stand length / cycle.
    const topSpeed = (3 * 93 * FT) / tripCycleSeconds(93);
    expect(topSpeed).toBeLessThanOrEqual(tuning.rig.topDriveMps + 1e-9);
    const t = { ...structuredClone(tour), mode: 'trip' as const };
    expect(rigPose(t, 0).cycleS).toBeCloseTo(tripCycleSeconds(rig.standFt), 6);
  });

  it('eases the drawn top drive towards the sim, never faster than topDriveMps', () => {
    const v = tuning.rig.topDriveMps;
    expect(followQuill(1, 30, 1)).toBeCloseTo(1 + v, 6);
    expect(followQuill(30, 1, 1)).toBeCloseTo(30 - v, 6);
    expect(followQuill(10, 10.2, 1)).toBeCloseTo(10.2, 6);
    expect(followQuill(5, 20, 0)).toBe(5);
  });

  it('keeps the slips set and the joint back while the drawn top drive climbs', () => {
    const t = structuredClone(tour);
    const sim = rigPose(t, 0); // a fresh stand: the sim's top drive is at the top
    const climbing = shownPose(sim, low + 1);
    expect(climbing.catchingUp).toBe(true);
    expect(climbing.slips).toBe(true);
    expect(climbing.newJoint).toBe(false);
    expect(climbing.rpm).toBe(0);
    expect(climbing.quillM).toBe(low + 1);
    const there = shownPose(sim, sim.quillM);
    expect(there.catchingUp).toBe(false);
    expect(there.slips).toBe(sim.slips);
  });

  it('never changes the tour', () => {
    const t = structuredClone(tour);
    const before = JSON.stringify(t);
    for (const mode of ['drilling', 'connection', 'trip', 'casing', 'shutIn', 'lost'] as const) {
      t.mode = mode;
      rigPose(t, 12.3);
    }
    t.mode = tour.mode;
    expect(JSON.stringify(t)).toBe(before);
  });
});
