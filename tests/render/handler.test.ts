// The pipe handler in 3D (src/render/rigkit/handler.ts): the catwalk
// machine's trough has to stay on rig v2's catwalk and ramp, and the crew
// keeps clear of the table only while the handler is fitted and working.

import { describe, expect, it } from 'vitest';
import { createHandler, crossed, rackPhase, rampY, troughAt } from '../../src/render/rigkit/handler';
import type { KitStyle } from '../../src/render/rigkit/style';
import { HANDLER_SOUNDS, handlerFile, takeHandlerSounds } from '../../src/audio/handlersounds';
import kit from '../../src/data/rig/kit.json';
import tuning from '../../src/data/tuning/handler.json';
import { rigPose, type RigPose } from '../../src/render/pose';
import { existsSync } from 'node:fs';
import render from '../../src/data/tuning/render.json';
import { RIGS } from '../../src/sim/data';
import { createTour } from '../../src/sim/tour';

const S = kit.rigs.single;
const pose = (slips: boolean, newJoint = false): RigPose => ({ quillM: 2, slips, newJoint, rpm: 0, gpm: 0, topM: 10, cycleS: 9 });

describe('pipe handler in 3D', () => {
  it('follows the V-door ramp from the floor down to the catwalk', () => {
    expect(rampY(-S.floorHalf)).toBeCloseTo(-0.05, 6);
    expect(rampY(-S.floorHalf - 11)).toBeCloseTo(-S.floorHeight + 1.1, 6);
    expect(rampY(-S.floorHalf - 30)).toBeCloseTo(-S.floorHeight + 1.1, 6);
  });

  it('lifts the trough from the catwalk to the V-door, always above the ramp, on every rig', () => {
    for (const style of Object.keys(kit.rigs) as KitStyle[]) {
      const down = troughAt(0, style);
      const up = troughAt(1, style);
      expect(up.frontZ).toBeGreaterThan(down.frontZ);
      expect(up.frontY).toBeGreaterThan(down.frontY);
      expect(up.frontY).toBeGreaterThan(0); // level with the floor at the V-door
      for (let t = 0; t <= 1; t += 0.05) {
        const at = troughAt(t, style);
        expect(at.frontY).toBeGreaterThan(rampY(at.frontZ, style));
        expect(at.tilt).toBeGreaterThanOrEqual(0);
        expect(at.tilt).toBeLessThan(0.8);
      }
    }
  });

  it('keeps the crew clear only while fitted and moving pipe', () => {
    const h = createHandler();
    h.update({ fitted: false, mode: 'connection' }, pose(true), 0.1, 0, false);
    expect(h.handsOff()).toBe(false);
    expect(h.group.visible).toBe(false);
    h.update({ fitted: true, mode: 'connection' }, pose(true), 0.1, 0, false);
    expect(h.handsOff()).toBe(true);
    h.update({ fitted: true, mode: 'trip' }, pose(true), 0.1, 0, false);
    expect(h.handsOff()).toBe(true);
    h.update({ fitted: true, mode: 'drilling' }, pose(false), 0.1, 0, false);
    expect(h.handsOff()).toBe(false);
    h.dispose();
  });

  it('meets each stand at the top of the derrick on a trip', () => {
    // The trip pose (src/render/pose.ts) has the slips set at the bottom at
    // the start of each cycle and the stand at the top halfway through.
    const tour = { ...createTour('practice', 'handler-test'), mode: 'trip' as const };
    const c = rigPose(tour, 0).cycleS;
    expect(rigPose(tour, 0).slips).toBe(true);
    expect(rigPose(tour, c).slips).toBe(true);
    expect(rigPose(tour, c / 2).slips).toBe(false);
    expect(rigPose(tour, c / 2).quillM).toBeCloseTo(rigPose(tour, c / 2).topM, 3);
    expect(rackPhase(c / 2, c)).toBeCloseTo(tuning.rack.gripAt, 6);
    expect(rackPhase(c * 3.25, c)).toBeCloseTo(0.25, 6);
  });

  it('gets the trough up before the drawn top drive reaches the top of a stand', () => {
    // The 3D top drive climbs a stand at render.json topDriveMps (pose.ts followQuill).
    const shortestStandM = Math.min(...Object.values(RIGS).map((r) => r.standFt).filter((n) => Number.isFinite(n))) * 0.3048;
    expect(tuning.liftSeconds).toBeLessThan(shortestStandM / render.rig.topDriveMps);
  });

  it('spots a mark passed in the cycle, also across the wrap', () => {
    expect(crossed(0.4, 0.6, 0.5)).toBe(true);
    expect(crossed(0.5, 0.6, 0.5)).toBe(false);
    expect(crossed(0.95, 0.05, 0.02)).toBe(true);
    expect(crossed(0.95, 0.05, 0.97)).toBe(true);
    expect(crossed(0.95, 0.05, 0.5)).toBe(false);
  });

  it('posts its sounds as each machine starts to move', () => {
    takeHandlerSounds();
    const h = createHandler();
    const fit = (mode: string) => ({ fitted: true, mode });
    // A connection: up the ramp (lift, then the joint slides up), then down.
    h.update(fit('connection'), pose(true), 0.1, 0, false);
    expect(takeHandlerSounds()).toEqual(['troughLift']);
    h.update(fit('connection'), pose(true), tuning.liftSeconds, 0, false);
    expect(takeHandlerSounds()).toEqual(['pipeSlide']);
    h.update(fit('connection'), pose(true, true), 0.1, 0, false);
    expect(takeHandlerSounds()).toEqual(['troughLower']);
    // A trip: one full stand cycle sounds the motor twice, a clamp and a release.
    const c = pose(true).cycleS;
    h.update(fit('trip'), pose(true), 0.1, 0.01, false);
    expect(takeHandlerSounds()).toEqual([]);
    const heard: string[] = [];
    for (let s = 0.01; s <= c + 0.011; s += 0.05) {
      h.update(fit('trip'), pose(true), 0.05, s, false);
      heard.push(...takeHandlerSounds());
    }
    expect(heard.filter((x) => x === 'rackerMotor')).toHaveLength(2);
    expect(heard.filter((x) => x === 'clamp')).toHaveLength(1);
    expect(heard.filter((x) => x === 'release')).toHaveLength(1);
    // Not fitted, or reduced motion on a trip: silent.
    h.update({ fitted: false, mode: 'trip' }, pose(true), 0.05, 5, false);
    h.update(fit('trip'), pose(true), 0.05, 7, true);
    expect(takeHandlerSounds()).toEqual([]);
    h.dispose();
  });

  it('has every sound file in public/packs/handler/', () => {
    for (const s of HANDLER_SOUNDS) expect(existsSync(`public/${handlerFile(s)}`)).toBe(true);
  });
});
