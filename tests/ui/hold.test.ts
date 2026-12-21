// Steady gauges through a connection (src/ui/hold.ts): rate, returns and pump
// pressure keep their last drilling reading while the crew adds a stand.

import { describe, expect, it } from 'vitest';
import { createTour, step, type Inputs } from '../../src/sim/tour';
import { GaugeHold, HELD_GAUGES } from '../../src/ui/hold';
import { cabView } from '../../src/ui/view';

const GOOD: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 11.5, chokeOpen: 0 };

describe('gauges through a connection', () => {
  it('keeps the drilling readings until the pressure is back, and never the pit', () => {
    const s = createTour('practice', 'hold');
    const hold = new GaugeHold();
    let last = cabView(s, 'oilfield', GOOD, 'spp').gauges;
    let heldLooks = 0;
    let before = last;
    let after = -1;
    for (let i = 0; i < 20000 && after < 0; i++) {
      step(s, GOOD, 1);
      const now = cabView(s, 'oilfield', GOOD, 'spp').gauges;
      const held = hold.update(s, now);
      if (s.mode === 'connection') {
        if (heldLooks++ === 0) before = last;
        expect(Object.keys(held ?? {}).sort()).toEqual([...HELD_GAUGES].sort());
        expect(held!.rate!.text).toBe(before.rate.text);
        expect(held!.returns!.value).toBeGreaterThan(50);
        expect(held!.spp!.level).toBe('off');
        // The live reading really has dropped (from the step after the pumps stop).
        if (heldLooks > 1) expect(now.returns.value).toBe(0);
      } else if (heldLooks > 0 && !held) {
        after = now.spp.value / before.spp.value;
      }
      last = now;
    }
    expect(heldLooks).toBeGreaterThan(0);
    expect(after).toBeGreaterThan(0.85);
  });

  it('lets go for anything that is not a connection', () => {
    const s = createTour('practice', 'hold');
    const hold = new GaugeHold();
    for (let i = 0; i < 60; i++) {
      step(s, GOOD, 1);
      hold.update(s, cabView(s, 'oilfield', GOOD, 'spp').gauges);
    }
    s.mode = 'shutIn';
    expect(hold.update(s, cabView(s, 'oilfield', GOOD, 'spp').gauges)).toBeNull();
    // Straight into a connection after that: nothing kept, so the live readings show.
    s.mode = 'connection';
    expect(hold.update(s, cabView(s, 'oilfield', GOOD, 'spp').gauges)).toBeNull();
  });
});
