// The closing unit and the choke manifold (src/render/gear/closing.ts).

import { describe, expect, it } from 'vitest';
import gear from '../../src/data/tuning/gear.json';
import { bottlePsi, createClosing, needleTurn, type ClosingInput } from '../../src/render/gear/closing';
import { createMachineKit } from '../../src/render/machine';

const T = gear.closing;
const at = (over: Partial<ClosingInput>): ClosingInput => ({ rams: 0, annular: 0, choke: 0, flowBblMin: 0, casingPsi: 0, dt: 1 / 30, still: false, ...over });

describe('the closing unit', () => {
  it('spends pressure closing the rams, then charges back up and stops', () => {
    expect(bottlePsi(T.fullPsi, 1, 0)).toBe(T.fullPsi - T.closePsi);
    expect(bottlePsi(T.leastPsi, 1, 0)).toBe(T.leastPsi);
    const unit = createClosing(createMachineKit(true));
    unit.update(at({}));
    expect(unit.psi).toBe(T.fullPsi);
    unit.update(at({ rams: 1, annular: 1 }));
    expect(unit.psi).toBeLessThan(T.fullPsi - T.closePsi * 0.9);
    for (let k = 0; k < 30 * 60; k++) unit.update(at({ rams: 1, annular: 1 }));
    expect(unit.psi).toBe(T.fullPsi);
  });

  it("follows the driller's choke smoothly, and at once with reduced motion", () => {
    const unit = createClosing(createMachineKit(true));
    unit.update(at({}));
    unit.update(at({ choke: 0.6 }));
    expect(unit.choke).toBeGreaterThan(0);
    expect(unit.choke).toBeLessThan(0.2);
    unit.update(at({ choke: 0.6, still: true }));
    expect(unit.choke).toBeCloseTo(0.6);
  });

  it('keeps its needles on the dial', () => {
    expect(needleTurn(-1)).toBe(0);
    expect(needleTurn(5)).toBeCloseTo(Math.PI * 1.5);
  });
});
