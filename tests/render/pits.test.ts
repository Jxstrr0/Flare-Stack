// The mud pits' level (src/render/gear/pits.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import gear from '../../src/data/tuning/gear.json';
import { createPits, mudUnderDeck, type PitsInput } from '../../src/render/gear/pits';
import { createMachineKit } from '../../src/render/machine';

const T = gear.pits;

describe('the mud pits', () => {
  it('stands higher on a gain and lower on losses, never over the deck or dry', () => {
    expect(mudUnderDeck(0)).toBeCloseTo(T.underM);
    expect(mudUnderDeck(10)).toBeLessThan(mudUnderDeck(0));
    expect(mudUnderDeck(-10)).toBeGreaterThan(mudUnderDeck(0));
    expect(mudUnderDeck(5000)).toBe(T.underLeast);
    expect(mudUnderDeck(-5000)).toBe(T.underMost);
  });

  it('eases to a new level, and goes straight there with reduced motion', () => {
    const pits = createPits(createMachineKit(true), 4.2);
    const c = new THREE.Color(1, 1, 1);
    const at = (over: Partial<PitsInput>): PitsInput => ({ gainBbl: 0, gasUnits: 0, mud: c, lit: c, floods: c, dt: 1 / 30, still: false, ...over });
    pits.update(at({}));
    pits.update(at({ gainBbl: 20 }));
    expect(pits.under).toBeLessThan(T.underM);
    expect(pits.under).toBeGreaterThan(mudUnderDeck(20) + 0.1);
    pits.update(at({ gainBbl: 20, still: true }));
    expect(pits.under).toBeCloseTo(mudUnderDeck(20));
    pits.dispose();
  });
});
