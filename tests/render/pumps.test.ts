// The mud pumps' strokes (src/render/gear/pumps.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import gear from '../../src/data/tuning/gear.json';
import { createPumps, crossheadAt } from '../../src/render/gear/pumps';
import { createMachineKit } from '../../src/render/machine';

const P = gear.pumps;
const kit = createMachineKit(true);

describe('the mud pumps', () => {
  it('moves each rod one stroke for a turn of the crank', () => {
    const at = Array.from({ length: 360 }, (_, d) => crossheadAt((d * Math.PI) / 180));
    expect(Math.max(...at) - Math.min(...at)).toBeCloseTo(P.strokeM, 2);
    // It never pulls out of the liner, nor its clamp into the fluid end.
    expect(Math.max(...at)).toBeLessThan((P.power[0]! - P.fluid[1]!) / 2);
  });

  it('strokes at the tour’s rate, eases to a new one and never jumps', () => {
    const pumps = createPumps(kit, 'triple');
    const rod = (pumps.mesh as THREE.SkinnedMesh).skeleton.bones[1]!.matrix;
    pumps.update(120, 1 / 30, false);
    let was = rod.elements[12]!;
    let tops = 0;
    let rising = false;
    // A minute at 120 strokes is 120 turns of the crank.
    for (let i = 0; i < 1800; i++) {
      pumps.update(120, 1 / 30, false);
      const x = rod.elements[12]!;
      if (rising && x < was) tops++;
      rising = x > was;
      expect(Math.abs(x - was)).toBeLessThan(0.07);
      was = x;
    }
    expect(tops).toBeGreaterThan(117);
    expect(tops).toBeLessThan(123);
    // Pumps off: it runs down over a second or two, then holds still.
    pumps.update(0, 1 / 30, false);
    expect(pumps.rate).toBeGreaterThan(100);
    for (let i = 0; i < 600; i++) pumps.update(0, 1 / 30, false);
    expect(pumps.rate).toBe(0);
  });
});
