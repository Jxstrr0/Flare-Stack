import { afterEach, describe, expect, it, vi } from 'vitest';
import tuning from '../../src/data/tuning/haptics.json';
import { buzzFor, createHaptics } from '../../src/audio/haptics';
import type { Cue } from '../../src/audio/cues';
import { act, createTour } from '../../src/sim/tour';

afterEach(() => vi.unstubAllGlobals());

describe('the phone buzz', () => {
  it('has a pattern for every cue it lists, and buzzes the strongest of a frame', () => {
    for (const kind of tuning.order) expect(tuning.patterns[kind as keyof typeof tuning.patterns], kind).toBeDefined();
    const cues: Cue[] = [{ kind: 'lampWarn', lamp: 'gas' }, { kind: 'lampDanger', lamp: 'kick' }];
    expect(buzzFor(cues)).toEqual(tuning.patterns.lampDanger);
    expect(buzzFor([{ kind: 'slipsIn' }])).toBeNull();
  });

  it('buzzes on shutting in, only when switched on, the clock running and the gap passed', () => {
    const vibrate = vi.fn(() => true);
    vi.stubGlobal('navigator', { vibrate });
    const tour = createTour('practice', 'buzz');
    const h = createHaptics();
    h.update(tour, true, false, 0); // first look: nothing to compare with
    act(tour, 'shutIn');
    h.update(tour, false, false, 100); // switched off
    expect(vibrate).not.toHaveBeenCalled();

    const on = createHaptics();
    const t2 = createTour('practice', 'buzz2');
    on.update(t2, true, false, 0);
    act(t2, 'shutIn');
    on.update(t2, true, false, 100);
    expect(vibrate).toHaveBeenCalledWith(tuning.patterns.bopClose);
    act(t2, 'openUp');
    act(t2, 'shutIn');
    on.update(t2, true, false, 200); // inside the gap
    expect(vibrate).toHaveBeenCalledTimes(1);
  });

  it('does nothing where the browser can\u2019t buzz (every iPhone browser)', () => {
    vi.stubGlobal('navigator', {});
    const tour = createTour('practice', 'ios');
    const h = createHaptics();
    h.update(tour, true, false, 0);
    act(tour, 'shutIn');
    expect(() => h.update(tour, true, false, 5000)).not.toThrow();
  });
});
