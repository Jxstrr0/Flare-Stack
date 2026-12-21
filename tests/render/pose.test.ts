import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import {
  createCabShake,
  createFloorWork,
  ease,
  followQuill,
  makeUpPose,
  makeUpTimes,
  rigPose,
  shownPose,
  tripCycleSeconds,
  tripSlipsShare,
  type FloorWork,
  type FloorWorkInput,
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
    t.crew.work = { mode: 'connection', rolls: 1, done: 1, seconds: total };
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

// The floor crew's steps at a connection and on a trip stand, as the 3D
// window plays them: break out, up the derrick, latch, make up; the top
// drive and slips held while the crew works; the right sounds at the right
// moments; nothing moving with reduced motion.

const F = tuning.floorTools;

describe('the slips on a trip stand', () => {
  it('stay set for the share of the cycle the eased top drive is in the bottom 8% of its travel', () => {
    expect(ease(tripSlipsShare)).toBeCloseTo(0.08, 6);
    expect(tripSlipsShare).toBeCloseTo(0.174, 3);
  });
});

const base: FloorWorkInput = {
  connection: false,
  drilling: true,
  tripping: false,
  slips: false,
  atTable: true,
  caughtUp: true,
  cycleS: 3 / tripSlipsShare,
  roughneck: false,
};

/** Runs `seconds` of frames at 60 fps, collecting every sound and the last frame. */
function run(w: ReturnType<typeof createFloorWork>, input: FloorWorkInput, seconds: number): { last: FloorWork; sounds: string[]; steps: Set<string> } {
  const sounds: string[] = [];
  const steps = new Set<string>();
  let last = w.step(input, 0, false);
  sounds.push(...last.sounds);
  for (let t = 0; t < seconds; t += 1 / 60) {
    last = w.step(input, 1 / 60, false);
    sounds.push(...last.sounds);
    steps.add(last.step);
  }
  return { last, sounds, steps };
}

describe('the make-up at the table', () => {
  it('swings in, spins, torques and swings back out', () => {
    const m = makeUpTimes(false);
    expect(m.total).toBeCloseTo(2 * F.swingS + F.spinS + F.torqueS);
    expect(makeUpPose(0, false).reach).toBe(0);
    expect(makeUpPose(m.swing + 0.1, false)).toMatchObject({ reach: 1, spinning: true });
    expect(makeUpPose(m.swing + m.spin + m.torque - 0.01, false).torque).toBeGreaterThan(0.9);
    expect(makeUpPose(m.total, false).reach).toBe(0);
  });

  it('squeezes into a shorter time on a trip stand', () => {
    const m = makeUpTimes(false);
    expect(makeUpPose(m.total * 0.5, false, 0.5).reach).toBe(0);
  });
});

describe('a connection on screen', () => {
  it('breaks out, climbs, latches and makes up, holding the top drive and slips', () => {
    const w = createFloorWork();
    // The slips go in with the top drive at the table.
    let r = run(w, { ...base, connection: true, slips: true, caughtUp: false }, F.breakOutS / 2);
    expect(r.last.step).toBe('breakOut');
    expect(r.last).toMatchObject({ holdQuill: true, holdSlips: true, rpm: F.breakOutRpm });
    // Then it climbs: nothing held but the slips.
    r = run(w, { ...base, connection: true, slips: true, caughtUp: false, atTable: false }, F.breakOutS);
    expect(r.last).toMatchObject({ step: 'up', holdQuill: false, holdSlips: true });
    // At the top the elevators latch the stand, then the tongs make it up,
    // while the sim is already drilling.
    r = run(w, { ...base, slips: true, atTable: false }, F.latchS + 1);
    expect(r.sounds).toEqual(['elevatorLatch', 'spinner']);
    expect(r.last).toMatchObject({ step: 'makeUp', holdQuill: true, holdSlips: true });
    expect(r.last.elevator).toBeGreaterThan(0.95);
    r = run(w, { ...base, slips: true, atTable: false }, makeUpTimes(false).total);
    expect(r.sounds).toEqual(['tongBreak']);
    expect(r.last).toMatchObject({ step: 'idle', holdQuill: false, holdSlips: false });
  });

  it('sends the iron roughneck in with its own sound where the rig has one', () => {
    const w = createFloorWork();
    run(w, { ...base, connection: true, slips: true, caughtUp: false, roughneck: true }, F.breakOutS + 0.1);
    const r = run(w, { ...base, slips: true, atTable: false, roughneck: true }, F.latchS + makeUpTimes(true).total + 0.2);
    expect(r.sounds).toEqual(['elevatorLatch', 'roughneck']);
  });

  it('parks the tools if the well is shut in mid-connection', () => {
    const w = createFloorWork();
    run(w, { ...base, connection: true, slips: true, caughtUp: false }, 0.5);
    const r = run(w, { ...base, drilling: false, slips: true }, 0.1);
    expect(r.last).toMatchObject({ step: 'idle', holdQuill: false, holdSlips: false });
  });
});

describe('a trip stand', () => {
  it('brings the tongs in each time the slips set, inside the time they are set', () => {
    const w = createFloorWork();
    run(w, { ...base, drilling: false, tripping: true }, 0.2);
    const r = run(w, { ...base, drilling: false, tripping: true, slips: true }, 3);
    expect(r.sounds).toEqual(['spinner', 'tongBreak']);
    expect(r.steps.has('trip')).toBe(true);
    expect(r.last.step).toBe('idle');
    // Never holds the trip up.
    expect(r.last.holdQuill || r.last.holdSlips).toBe(false);
  });
});

describe('reduced motion', () => {
  it('keeps the tools parked and holds nothing', () => {
    const w = createFloorWork();
    const f = w.step({ ...base, connection: true, slips: true }, 1, true);
    expect(f).toMatchObject({ step: 'idle', holdQuill: false, holdSlips: false, reach: 0, sounds: [] });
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
