// The floor crew's steps at a connection and on a trip stand, as the 3D
// window plays them: break out, up the derrick, latch, make up; the top
// drive and slips held while the crew works; the right sounds at the right
// moments; nothing moving with reduced motion.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { createFloorWork, makeUpPose, makeUpTimes, type FloorWorkInput, type FloorWork } from '../../src/render/floorwork';
import { armAngle } from '../../src/render/floortools';

const T = tuning.floorTools;

const base: FloorWorkInput = {
  connection: false,
  drilling: true,
  tripping: false,
  slips: false,
  atTable: true,
  caughtUp: true,
  tripSlipsSeconds: 3,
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
    expect(m.total).toBeCloseTo(2 * T.swingS + T.spinS + T.torqueS);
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
    let r = run(w, { ...base, connection: true, slips: true, caughtUp: false }, T.breakOutS / 2);
    expect(r.last.step).toBe('breakOut');
    expect(r.last).toMatchObject({ holdQuill: true, holdSlips: true, rpm: T.breakOutRpm });
    // Then it climbs: nothing held but the slips.
    r = run(w, { ...base, connection: true, slips: true, caughtUp: false, atTable: false }, T.breakOutS);
    expect(r.last).toMatchObject({ step: 'up', holdQuill: false, holdSlips: true });
    // At the top the elevators latch the stand, then the tongs make it up,
    // while the sim is already drilling.
    r = run(w, { ...base, slips: true, atTable: false }, T.latchS + 1);
    expect(r.sounds).toEqual(['elevatorLatch', 'spinner']);
    expect(r.last).toMatchObject({ step: 'makeUp', holdQuill: true, holdSlips: true });
    expect(r.last.elevator).toBeGreaterThan(0.95);
    r = run(w, { ...base, slips: true, atTable: false }, makeUpTimes(false).total);
    expect(r.sounds).toEqual(['tongBreak']);
    expect(r.last).toMatchObject({ step: 'idle', holdQuill: false, holdSlips: false });
  });

  it('sends the iron roughneck in with its own sound where the rig has one', () => {
    const w = createFloorWork();
    run(w, { ...base, connection: true, slips: true, caughtUp: false, roughneck: true }, T.breakOutS + 0.1);
    const r = run(w, { ...base, slips: true, atTable: false, roughneck: true }, T.latchS + makeUpTimes(true).total + 0.2);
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
    const r = run(w, { ...base, drilling: false, tripping: true, slips: true }, base.tripSlipsSeconds);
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

describe('the tools face away from the pipe', () => {
  it('points an arm toward its park spot', () => {
    expect(armAngle(1, 0)).toBeCloseTo(0);
    expect(armAngle(0, -1)).toBeCloseTo(Math.PI / 2);
  });
});

describe('the floorhands', () => {
  it('work the slips at the table, the tongs at the handles, and stay put otherwise', async () => {
    const { spotFor } = await import('../../src/render/crew');
    const { CREW } = await import('../../src/render/blowout');
    const hand = CREW.find((m) => m.id === 'floorhand1')!;
    const motorhand = CREW.find((m) => m.id === 'motorhand')!;
    expect(spotFor(hand, 'none')).toBe(hand.at);
    expect(spotFor(hand, 'slips')).toBe(hand.slipsAt);
    expect(spotFor(hand, 'tongs')).toBe(hand.workAt);
    expect(spotFor(motorhand, 'tongs')).toBe(motorhand.at);
  });

  it('stand at the tong handles clear of the tongs as they swing in', () => {
    // Each tong's arm runs 1.4 m from the pipe toward its park spot; the
    // hand on that side stands past the arm's end.
    const [px, pz] = T.tongPark as [number, number];
    for (const id of ['floorhand1', 'floorhand2']) {
      const m = tuning.crew.members.find((c) => c.id === id)!;
      const [x, , z] = m.workAt as number[];
      expect(Math.sign(x)).toBe(Math.sign(id === 'floorhand1' ? -px : px));
      expect(Math.hypot(x, z)).toBeGreaterThan(1.4);
      expect(Math.hypot(x, z)).toBeLessThan(Math.hypot(px, pz) + 0.6);
    }
  });
});
