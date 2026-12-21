// The rotary table and slips (src/render/rotary.ts): the slips stand on the
// table beside the pipe while drilling, drop into the bowl at a connection,
// and never pass through the table on the way.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { armAngle, createRotary, slipsPlace } from '../../src/render/rotary';

const T = tuning.rotary;

describe('rotary table and slips', () => {
  it('stands the slips on the table beside the pipe, then seats them in the bowl', () => {
    const parked = slipsPlace(0);
    const seated = slipsPlace(1);
    expect(parked.x).toBeCloseTo(T.parkX, 6);
    expect(seated.x).toBeCloseTo(0, 6);
    expect(seated.tilt).toBeCloseTo(0, 6);
    expect(seated.y).toBeCloseTo(T.tableTop + T.bushingHeight, 6);
    // Parked clear of the pipe and inside the table's edge.
    expect(T.parkX - T.slipsRadius).toBeGreaterThan(T.pipeGrip);
    expect(T.parkX + T.slipsRadius).toBeLessThan(T.tableRadius);
  });

  it('lifts them clear of the table on the way, never below it', () => {
    for (let t = 0; t <= 1.0001; t += 0.05) {
      expect(slipsPlace(t).y).toBeGreaterThanOrEqual(T.tableTop + T.bushingHeight - 1e-9);
    }
    expect(slipsPlace(0.5).y).toBeGreaterThan(slipsPlace(0).y + T.liftM * 0.9);
  });

  it('moves the slips over moveSeconds, or at once with reduced motion', () => {
    const r = createRotary({ steel: '#59626c', toolJoint: '#c8ccd1', derrick: '#f2c230' });
    const slips = r.group.children[r.group.children.length - 1]!;
    r.update(false, 0.016, false);
    expect(slips.position.x).toBeCloseTo(T.parkX, 6);
    r.update(true, T.moveSeconds / 2, false);
    expect(slips.position.x).toBeGreaterThan(0.01);
    expect(slips.position.x).toBeLessThan(T.parkX - 0.01);
    r.update(true, T.moveSeconds, false);
    expect(slips.position.x).toBeCloseTo(0, 6);
    r.update(false, 0.016, true);
    expect(slips.position.x).toBeCloseTo(T.parkX, 6);
    r.dispose();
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
    const { workSpot, NO_JOB } = await import('../../src/render/crew');
    const { CREW } = await import('../../src/render/blowout');
    const hand = CREW.find((m) => m.id === 'floorhand1')!;
    const other = CREW.find((m) => m.id === 'floorhand2')!;
    const motorhand = CREW.find((m) => m.id === 'motorhand')!;
    const slips = { ...NO_JOB, table: true, slips: true };
    const tongs = { ...slips, tongs: true };
    expect(workSpot(hand, NO_JOB)).toBeNull();
    expect(workSpot(hand, slips)).toBe(hand.slipsAt);
    expect(workSpot(hand, tongs)).toBe(hand.workAt);
    expect(workSpot(motorhand, tongs)).toBeNull();
    // Once on the tongs for this job, they stay at the handles.
    expect(workSpot(hand, slips, true)).toBe(hand.workAt);
    // The iron roughneck: the hand on its side stays clear, the other works the slips.
    const machine = { ...slips, roughneck: true };
    expect(workSpot(hand, machine)).toBeNull();
    expect(workSpot(other, machine)).toBe(other.slipsAt);
    expect(workSpot(other, { ...machine, tongs: true }, true)).toBe(other.slipsAt);
  });

  it('keep the hand on the roughneck side clear of its head as it swings in', async () => {
    const { CREW } = await import('../../src/render/blowout');
    const [rx, rz] = tuning.floorTools.roughneckPark as [number, number];
    const ux = rx / Math.hypot(rx, rz);
    const uz = rz / Math.hypot(rx, rz);
    // Near the head's way in: on the park's side of the well, and within
    // 0.9 m of its line of travel (half the head, a hand's width and room).
    const inTheWay = (x: number, z: number): boolean => x * ux + z * uz > 0 && Math.abs(x * uz - z * ux) < 0.9;
    for (const m of CREW.filter((c) => c.slipsAt)) {
      const near = inTheWay(m.slipsAt![0], m.slipsAt![2]);
      expect(!!m.clearOfRoughneck).toBe(near);
    }
  });

  it('stand at the tong handles clear of the tongs as they swing in', () => {
    // Each tong's arm runs 1.4 m from the pipe toward its park spot; the
    // hand on that side stands past the arm's end.
    const [px, pz] = tuning.floorTools.tongPark as [number, number];
    for (const id of ['floorhand1', 'floorhand2']) {
      const m = tuning.crew.members.find((c) => c.id === id)!;
      const [x, , z] = m.workAt as [number, number, number];
      expect(Math.sign(x)).toBe(Math.sign(id === 'floorhand1' ? -px : px));
      expect(Math.hypot(x, z)).toBeGreaterThan(1.4);
      expect(Math.hypot(x, z)).toBeLessThan(Math.hypot(px, pz) + 0.6);
    }
  });
});
