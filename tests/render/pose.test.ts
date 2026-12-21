import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import {
  createCabShake,
  createFloorWork,
  followQuill,
  rigPose,
  shownPose,
  tripCycleSeconds,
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

  it('keeps the pipe still while the drawn top drive climbs', () => {
    const t = structuredClone(tour);
    const sim = rigPose(t, 0); // a fresh stand: the sim's top drive is at the top
    const climbing = shownPose(sim, low + 1);
    expect(climbing.catchingUp).toBe(true);
    expect(climbing.rpm).toBe(0);
    expect(climbing.quillM).toBe(low + 1);
    const there = shownPose(sim, sim.quillM);
    expect(there.catchingUp).toBe(false);
    expect(there.rpm).toBe(sim.rpm);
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

const base: FloorWorkInput = {
  connection: false,
  drilling: true,
  tripping: false,
  atTable: true,
  caughtUp: true,
  leftM: 5,
  cycleS: 12,
  roughneck: false,
  handsOff: false, quillM: 2,
  hurry: false,
  holding: { slips: true, tongs: true },
};

/** Runs `seconds` of frames at 60 fps, collecting every sound, every step and the last frame. */
function run(w: ReturnType<typeof createFloorWork>, input: Partial<FloorWorkInput>, seconds: number): { last: FloorWork; sounds: string[]; steps: string[] } {
  const sounds: string[] = [];
  const steps: string[] = [];
  let last = w.step({ ...base, ...input }, 0, false);
  sounds.push(...last.sounds);
  for (let t = 0; t < seconds; t += 1 / 60) {
    last = w.step({ ...base, ...input }, 1 / 60, false);
    sounds.push(...last.sounds);
    if (steps[steps.length - 1] !== last.step) steps.push(last.step);
  }
  return { last, sounds, steps };
}

describe('a connection on screen', () => {
  it('sets the slips, breaks out, climbs, latches, makes up and pulls the slips, holding the top drive while the crew works', () => {
    const w = createFloorWork();
    let r = run(w, { connection: true }, 0.5);
    expect(r.last).toMatchObject({ step: 'setSlips', quill: 'hold', onSlips: false });
    r = run(w, { caughtUp: false }, 4);
    expect(r.steps).toEqual(['setSlips', 'breakOut', 'up']);
    // On its way up nothing is held but the pipe in the slips.
    expect(r.last).toMatchObject({ quill: 'follow', onSlips: true, slips: 1 });
    r = run(w, { atTable: false }, 20);
    expect(r.steps).toEqual(['latch', 'makeUp', 'pullSlips', 'idle']);
    expect(r.sounds).toEqual(['elevatorLatch', 'spinner', 'tongBreak', 'slipsPull']);
    expect(r.last).toMatchObject({ quill: 'follow', onSlips: false, slips: 0, reach: 0, torque: 0 });
  });

  it('finishes drilling the stand down first when the sim is already on to the connection', () => {
    const w = createFloorWork();
    expect(run(w, { connection: true, atTable: false }, 0.5).last).toMatchObject({ step: 'idle', quill: 'lower' });
    // The sim is through the connection; the window still owes it.
    expect(run(w, { atTable: false }, 0.5).last.quill).toBe('lower');
    expect(run(w, {}, 0.1).last.step).toBe('setSlips');
  });

  it('waits for hands on the slips and the tongs, but never for good', () => {
    const w = createFloorWork();
    const none = { holding: { slips: false, tongs: false } };
    expect(run(w, { connection: true, ...none }, F.waitS - 0.2).last.slips).toBe(0);
    expect(run(w, none, 2.5).last.slips).toBe(1);
    expect(run(w, none, 60).last).toMatchObject({ step: 'idle', slips: 0, reach: 0 });
  });

  it('sends the iron roughneck in with its own sound where the rig has one, and asks nobody onto the tongs', () => {
    const w = createFloorWork();
    const rig = { roughneck: true, holding: { slips: true, tongs: false } };
    run(w, { ...rig, connection: true, caughtUp: false }, 5);
    const r = run(w, rig, 20);
    expect(r.sounds).toEqual(['elevatorLatch', 'roughneck', 'slipsPull']);
    expect(r.last).toMatchObject({ step: 'idle', tongs: false });
    expect(r.last.crew.tongs).toBe(false);
  });

  it('puts the tools away, easily, if the well is shut in halfway', () => {
    const w = createFloorWork();
    run(w, { connection: true, caughtUp: false }, 5);
    const busy = run(w, {}, 2.2).last;
    expect(busy.step).toBe('makeUp');
    expect(busy.reach).toBeGreaterThan(0.3);
    const next = w.step({ ...base, drilling: false }, 1 / 60, false);
    expect(next).toMatchObject({ step: 'idle', quill: 'follow' });
    expect(Math.abs(next.reach - busy.reach)).toBeLessThan(0.03); // no snap back
    expect(run(w, { drilling: false }, 8).last).toMatchObject({ slips: 0, reach: 0, torque: 0 });
  });

  it('moves the tools without a jolt from start to finish', () => {
    const w = createFloorWork();
    const seen: FloorWork[] = [];
    for (let t = 0; t < 30; t += 1 / 60) seen.push(w.step({ ...base, connection: t < 0.5, atTable: t < 5 }, 1 / 60, false));
    for (const k of ['slips', 'reach', 'torque'] as const) {
      expect(Math.max(...seen.map((f) => f[k]))).toBe(1);
      for (let i = 2; i < seen.length; i++) expect(Math.abs(seen[i]![k] - 2 * seen[i - 1]![k] + seen[i - 2]![k]), `${k} at ${i}`).toBeLessThan(0.008);
    }
  });
});

describe('a trip stand', () => {
  it('stops at the table each stand for the crew, its clock waiting with it', () => {
    const w = createFloorWork();
    const trip = { drilling: false, tripping: true };
    const r = run(w, trip, 4);
    expect(r.steps).toEqual(['setSlips', 'makeUp']);
    expect(r.last.quill).toBe('hold');
    expect(w.tripS).toBe(0);
    run(w, trip, 10);
    expect(w.tripS).toBeGreaterThan(1);
    const two = run(w, trip, 40);
    expect(two.sounds.filter((s) => s === 'slipsSet').length).toBeGreaterThanOrEqual(2);
  });
});

describe('Fast and Skip', () => {
  it('runs the block and leaves the crew standing by', () => {
    const w = createFloorWork();
    const r = run(w, { connection: true, hurry: true, holding: { slips: false, tongs: false } }, 3);
    expect(r.last).toMatchObject({ slips: 0, reach: 0, crew: { slips: 'off', tongs: false } });
  });
});

describe('reduced motion', () => {
  it('keeps the tools parked and holds nothing', () => {
    const f = createFloorWork().step({ ...base, connection: true }, 1, true);
    expect(f).toMatchObject({ step: 'idle', quill: 'follow', reach: 0, sounds: [], crew: { slips: 'off', tongs: false } });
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
