// Mud returns over the shale shaker (src/render/mudflow.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import lease from '../../src/data/tuning/lease.json';
import { createMudFlow, shakerReach, type ShakerInput } from '../../src/render/mudflow';

const S = lease.shaker;

describe('the mud pool on the shaker screens', () => {
  it('is gone with nothing coming back', () => {
    expect(shakerReach(0, 0)).toBe(0);
  });

  it('reaches further down the screens the more comes back', () => {
    const trickle = shakerReach(1, 100);
    const full = shakerReach(S.fullBblMin, 100);
    expect(trickle).toBeGreaterThan(S.reachIdle - 0.01);
    expect(full).toBeCloseTo(S.reachFull);
    expect(full).toBeGreaterThan(trickle);
    expect(full).toBeLessThan(1);
  });

  it('surges off the end of the screens when the well gives back more than the pumps put in', () => {
    expect(shakerReach(S.fullBblMin, 140)).toBeGreaterThan(1);
    expect(shakerReach(S.fullBblMin, 400)).toBeLessThanOrEqual(1.3);
  });

  it('eases toward its reach and hides when the returns stop', () => {
    const mud = createMudFlow(4.2);
    const input = (over: Partial<ShakerInput>): ShakerInput => ({
      flowOutBblMin: S.fullBblMin,
      returnsPct: 100,
      gasUnits: 0,
      ropFtHr: 60,
      oilMud: false,
      lit: new THREE.Color(1, 1, 1),
      time: 0,
      dt: 1 / 30,
      ...over,
    });
    mud.update(input({}));
    expect(mud.reach).toBeCloseTo(S.reachFull);
    expect(mud.mesh.visible).toBe(true);
    // A kick: one frame later the pool has only begun to surge.
    mud.update(input({ returnsPct: 150 }));
    expect(mud.reach).toBeGreaterThan(S.reachFull);
    expect(mud.reach).toBeLessThan(shakerReach(S.fullBblMin, 150));
    // Pumps off for a long while: nothing on the screens.
    for (let i = 0; i < 600; i++) mud.update(input({ flowOutBblMin: 0, returnsPct: 0 }));
    expect(mud.mesh.visible).toBe(false);
    mud.dispose();
  });
});
