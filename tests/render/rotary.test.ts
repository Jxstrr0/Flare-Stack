// The rotary table and slips (src/render/rotary.ts): the slips stand on the
// table beside the pipe while drilling, drop into the bowl at a connection,
// and never pass through the table on the way.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { createRotary, slipsPlace } from '../../src/render/rotary';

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
