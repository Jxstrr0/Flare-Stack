// Photo mode's free camera (src/render/photoCamera.ts).

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/photo.json';
import { clampOrbit, dolly, pan, poseOf, startOrbit, turn, zoomLens } from '../../src/render/photoCamera';

const P = tuning.camera;
const dist = (a: number[], b: number[]): number => Math.hypot(a[0]! - b[0]!, a[1]! - b[1]!, a[2]! - b[2]!);

describe('photo camera', () => {
  it('starts on the doghouse side, looking at the derrick, above the ground', () => {
    const pose = poseOf(startOrbit());
    expect(pose.position[2]).toBeGreaterThan(0);
    expect(pose.position[1]).toBeGreaterThan(P.groundY);
    expect(dist(pose.position, pose.target)).toBeCloseTo(P.start.distance);
  });

  it('turns round the target without changing the distance', () => {
    const o = startOrbit();
    const t = turn(o, 200, 0, 600);
    expect(t.yawDeg).not.toBeCloseTo(o.yawDeg);
    expect(dist(poseOf(t).position, t.target)).toBeCloseTo(o.distance);
  });

  it('never looks from under the prairie', () => {
    let o = { ...startOrbit(), distance: P.distanceMax };
    for (let i = 0; i < 50; i++) o = turn(o, 0, -400, 600);
    expect(poseOf(o).position[1]).toBeGreaterThanOrEqual(P.groundY + P.eyeAboveGround - 1e-6);
  });

  it('moves in and out within its limits', () => {
    expect(dolly(startOrbit(), 0.001).distance).toBe(P.distanceMin);
    expect(dolly(startOrbit(), 1000).distance).toBe(P.distanceMax);
  });

  it('slides the target across the view and keeps it on the lease', () => {
    const o = startOrbit();
    const right = pan(o, -100, 0, 600);
    expect(right.target[1]).toBeCloseTo(o.target[1]);
    expect(dist(right.target, o.target)).toBeGreaterThan(0);
    let far = o;
    for (let i = 0; i < 100; i++) far = pan(far, -5000, 0, 600);
    expect(Math.abs(far.target[0])).toBeLessThanOrEqual(P.leaseHalf);
    expect(Math.abs(far.target[2])).toBeLessThanOrEqual(P.leaseHalf);
  });

  it('keeps angles and the lens tidy', () => {
    const o = clampOrbit({ ...startOrbit(), yawDeg: -30, pitchDeg: 200, fovDeg: 500 });
    expect(o.yawDeg).toBeCloseTo(330);
    expect(o.pitchDeg).toBe(P.pitchMaxDeg);
    expect(o.fovDeg).toBe(P.fovMaxDeg);
    expect(zoomLens(startOrbit(), 0.01).fovDeg).toBe(P.fovMinDeg);
  });
});
