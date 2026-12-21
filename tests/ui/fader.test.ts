// Tactile faders (src/ui/fader.ts): a drag clicks into whole steps, and the
// screen ticks once for each step crossed.
import { describe, expect, it } from 'vitest';
import { snapToStep } from '../../src/ui/fader';

describe('fader detents', () => {
  it('snaps to the nearest whole step', () => {
    // Rotary on the starter rig: 5 rpm a step.
    expect(snapToStep(0.52, 10)).toBeCloseTo(0.5);
    expect(snapToStep(0.56, 10)).toBeCloseTo(0.6);
    expect(snapToStep(0.5, 200)).toBeCloseTo(0.5);
  });

  it('stays inside the travel', () => {
    expect(snapToStep(-0.2, 10)).toBe(0);
    expect(snapToStep(1.3, 10)).toBe(1);
  });

  it('leaves the position alone with no steps', () => {
    expect(snapToStep(0.37, 0)).toBeCloseTo(0.37);
  });
});
