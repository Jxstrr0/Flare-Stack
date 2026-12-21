// Skip to the next warning: the speed button's third press (Kelbo, 20 Dec
// 2026: "add all QOL you think is ideal"). Quiet drilling runs at skip
// speed, and the skip stops at the first sign of anything.

import { describe, expect, it } from 'vitest';
import { skipEnds, skipMark, speedUp, timeScale } from '../../src/sim/clock';
import { say } from '../../src/sim/radio';
import { createTour } from '../../src/sim/tour';
import time from '../../src/data/tuning/time.json';
import render from '../../src/data/tuning/render.json';

const quietDrilling = () => {
  const s = createTour('practice', 'skip');
  s.mode = 'drilling';
  return s;
};

describe('the Skip speed', () => {
  it('runs quiet drilling at skip speed, faster than Fast', () => {
    const s = quietDrilling();
    expect(timeScale(s, 'skip')).toBe(time.skip);
    expect(time.skip).toBeGreaterThan(timeScale(s, 'fast'));
  });

  it('is Fast on the crew work', () => {
    for (const mode of ['trip', 'connection', 'casing'] as const) {
      const s = createTour('practice', 'skip');
      s.mode = mode;
      expect(timeScale(s, 'skip'), mode).toBe(timeScale(s, 'fast'));
    }
  });

  it('drops to the played clock on a warning sign', () => {
    const s = quietDrilling();
    s.pit.shownBbl = 50;
    expect(timeScale(s, 'skip')).toBe(time.played);
    expect(skipEnds(s, skipMark(quietDrilling()))).toBe(true);
  });

  it('stops on a warning call or any call from the directional driller, not on routine chatter', () => {
    const s = quietDrilling();
    const mark = skipMark(s);
    say(s.radio, s.seconds, 'floorhand', 'test.info', 'info');
    expect(skipEnds(s, mark)).toBe(false);
    say(s.radio, s.seconds, 'directional', 'test.slide', 'info');
    expect(skipEnds(s, mark)).toBe(true);
    const t = quietDrilling();
    const at = skipMark(t);
    say(t.radio, t.seconds, 'mudLogger', 'test.gas', 'warn');
    expect(skipEnds(t, at)).toBe(true);
  });

  it('carries on through connections but stops for a trip or TD', () => {
    const s = quietDrilling();
    const mark = skipMark(s);
    s.mode = 'connection';
    expect(skipEnds(s, mark)).toBe(false);
    s.mode = 'trip';
    expect(skipEnds(s, mark)).toBe(true);
    s.mode = 'done';
    expect(skipEnds(s, mark)).toBe(true);
  });

  it('can be pressed during a trip, and stops when the trip ends in something other than drilling', () => {
    const s = createTour('practice', 'skip');
    s.mode = 'trip';
    const mark = skipMark(s);
    expect(skipEnds(s, mark)).toBe(false);
    s.mode = 'drilling';
    expect(skipEnds(s, mark)).toBe(false);
    s.mode = 'casingPoint';
    expect(skipEnds(s, mark)).toBe(true);
  });
});

describe('the 3D view keeps up with Fast', () => {
  // A fast stretch of hole: 200 ft an hour. The drawn top drive has to climb
  // a whole stand before the sim drills that stand down, or each connection
  // on screen is cut off half-way (Kelbo, 19 Dec 2026: Fast looked broken
  // with the pipe handler). Skip is left out: its hurry is capped
  // (rig.hurryMax) so nothing on the floor flies about, and the crew stands
  // by until it ends.
  const FT = 0.3048;
  const topDriveMps = render.rig.topDriveMps;
  for (const speed of ['normal', 'fast'] as const) {
    for (const standFt of [31, 62, 93]) {
      it(`${speed}, ${standFt} ft stands`, () => {
        const clock = speed === 'fast' ? time.fast : time.played;
        const standRealS = ((standFt / 200) * 3600) / clock;
        const climbRealS = (standFt * FT) / (topDriveMps * Math.min(speedUp(speed), render.rig.hurryMax));
        expect(climbRealS).toBeLessThan(standRealS);
      });
    }
  }
});
