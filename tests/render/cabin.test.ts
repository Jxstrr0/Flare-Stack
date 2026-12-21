// The 3D console's levers and lamps (src/render/cabin.ts).

import { describe, expect, it } from 'vitest';
import render from '../../src/data/tuning/render.json';
import { feedHz, leverAt, nudgeAt } from '../../src/render/cabin';
import { consoleView } from '../../src/ui/view';
import { formatter } from '../../src/ui/format';
import { createTour, step, type Inputs } from '../../src/sim/tour';

const D = render.cabin.desk;

describe('the brake lever', () => {
  it('is on the control without an autodriller', () => {
    expect(leverAt('none', 0.4, 90, 1)).toBe(0.4);
    expect(leverAt('none', 1.7, 0, 0)).toBe(1);
  });

  it('is set while the autodriller waits, and opens with the drilling rate while it holds', () => {
    expect(leverAt('ready', 0.8, 90, 1)).toBe(0);
    const slow = leverAt('holding', 0, 10, 0);
    const fast = leverAt('holding', 0, D.fullFtHr, 0);
    expect(slow).toBeGreaterThan(0);
    expect(fast).toBeGreaterThan(slow);
    expect(leverAt('holding', 0, 10_000, 1)).toBeLessThan(1);
  });

  it('nudges without a jump from one feed to the next, more often the faster it drills', () => {
    expect(nudgeAt(0)).toBe(0);
    expect(nudgeAt(1)).toBeCloseTo(0);
    let most = 0;
    for (let i = 0; i < 100; i++) most = Math.max(most, nudgeAt(i / 100));
    expect(most).toBeGreaterThan(0.5);
    expect(feedHz(D.fullFtHr)).toBeGreaterThan(feedHz(0));
    // Slow enough to follow at 30 frames a second.
    expect(feedHz(10_000)).toBeLessThan(3);
  });
});

describe('the monitors', () => {
  const drill: Inputs = { wobKlb: 30, rpm: 140, gpm: 800, mudTargetPpg: 9.5, chokeOpen: 0 };
  const faders = { ...drill } as Parameters<typeof consoleView>[2];
  const oil = formatter('oilfield');
  const drilled = (kit: Parameters<typeof createTour>[3]) => {
    const tour = createTour('bitTrip', 'console', undefined, kit);
    for (let i = 0; i < 400 && !(tour.mode === 'drilling' && tour.live.wobKlb > 0 && tour.live.ropFtHr > 0); i++) step(tour, drill, 1);
    return tour;
  };

  it('say the autodriller holds the weight only when the rig has one and the bit is on bottom', () => {
    const auto = drilled([{ id: 'autodriller', secondHand: false }]);
    expect(consoleView(auto, oil, faders, false).auto).toBe('holding');
    expect(consoleView(drilled([]), oil, faders, false).auto).toBe('none');
    const fresh = createTour('bitTrip', 'console', undefined, [{ id: 'autodriller', secondHand: false }]);
    expect(consoleView(fresh, oil, faders, false).auto).toBe('ready');
  });

  it('show the tour\'s own numbers in the player\'s units, and no set point under the brake', () => {
    const tour = drilled([]);
    const panel = consoleView(tour, oil, faders, false);
    expect(panel.weight.value).toBe(oil.weight.value(tour.live.wobKlb));
    expect(panel.set?.share).toBeCloseTo(panel.weight.share);
    expect(consoleView(tour, formatter('metric'), faders, true).weight.unit).toBe('kdaN');
    expect(consoleView(tour, oil, faders, true).set).toBeNull();
  });
});
