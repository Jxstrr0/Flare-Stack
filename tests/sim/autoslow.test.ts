// Auto-slow (Kelbo, 21 Dec 2026): with the setting on, Fast and Skip drop
// to played speed as the crew starts a connection, trip or casing run.

import { describe, expect, it } from 'vitest';
import { autoSlowDrops } from '../../src/sim/clock';
import { createTour } from '../../src/sim/tour';

describe('auto-slow', () => {
  it('drops Fast and Skip as a crew job starts', () => {
    for (const mode of ['connection', 'trip', 'casing'] as const) {
      const s = createTour('practice', 'slow');
      s.mode = mode;
      expect(autoSlowDrops('drilling', s, 'fast'), mode).toBe(true);
      expect(autoSlowDrops('drilling', s, 'skip'), mode).toBe(true);
    }
  });

  it('leaves played speed, a job already under way and drilling alone', () => {
    const s = createTour('practice', 'slow');
    s.mode = 'connection';
    expect(autoSlowDrops('drilling', s, 'normal')).toBe(false);
    // Fast turned back on mid-connection stays on.
    expect(autoSlowDrops('connection', s, 'fast')).toBe(false);
    s.mode = 'drilling';
    expect(autoSlowDrops('connection', s, 'fast')).toBe(false);
  });
});
