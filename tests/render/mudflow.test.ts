// Mud returns over the shale shaker (src/render/mudflow.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import lease from '../../src/data/tuning/lease.json';
import gear from '../../src/data/tuning/gear.json';
import { replacedIn } from '../../src/render/gear/replaces';
import { createMachineKit } from '../../src/render/machine';
import { basketThrow, createMudFlow, shakerReach, type MudFlow, type ShakerInput } from '../../src/render/mudflow';
import { kitSizes } from '../../src/render/rigkit/style';

const S = lease.shaker;
const G = gear.shaker;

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

  const kit = createMachineKit(true);
  const start = (): { mud: MudFlow; go: (over?: Partial<ShakerInput>, seconds?: number) => void } => {
    const mud = createMudFlow(kit, 4.2, 5);
    const go = (over: Partial<ShakerInput> = {}, seconds = 1 / 30): void => {
      for (let i = 0; i < Math.round(seconds * 30); i++)
        mud.update({ flowOutBblMin: S.fullBblMin, returnsPct: 100, gasUnits: 0, ropFtHr: 60, holeFt: 350, oilMud: false, lit: new THREE.Color(1, 1, 1), floods: new THREE.Color(0, 0, 0), dt: 1 / 30, still: false, ...over });
    };
    return { mud, go };
  };

  it('eases toward its reach and drains when the returns stop', () => {
    const { mud, go } = start();
    go();
    expect(mud.reach).toBeCloseTo(S.reachFull);
    // A kick: one frame later the pool has only begun to surge.
    go({ returnsPct: 150 });
    expect(mud.reach).toBeGreaterThan(S.reachFull);
    expect(mud.reach).toBeLessThan(shakerReach(S.fullBblMin, 150));
    // Pumps off for a long while: nothing on the screens.
    go({ flowOutBblMin: 0, returnsPct: 0 }, 20);
    expect(mud.reach).toBeLessThan(0.005);
    mud.dispose();
  });

  it('runs its motors up with the mud, and on for a while after it', () => {
    const { mud, go } = start();
    const off = { flowOutBblMin: 0, returnsPct: 0 };
    go(off);
    expect(mud.running).toBe(0);
    go({}, G.runUpS / 2);
    expect(mud.running).toBeCloseTo(0.5, 1);
    go({}, G.runUpS);
    expect(mud.running).toBe(1);
    // A connection doesn't stop the shaker.
    go(off, G.idleS - 2);
    expect(mud.running).toBe(1);
    go(off, G.runUpS + 4);
    expect(mud.running).toBe(0);
    mud.dispose();
  });

  it('throws the basket steadily, lurching on its springs only on the way up', () => {
    expect(basketThrow(0)).toBe(0);
    expect(basketThrow(1)).toBeCloseTo(G.throwM, 3);
    expect(basketThrow(0.32)).toBeGreaterThan(G.throwM * 2);
    expect(basketThrow(0.02)).toBeLessThan(G.throwM);
  });
});

describe('the baked shaker the moving one replaces', () => {
  const [x, up, z] = G.at as [number, number, number];

  it('goes on every style, and what stands round it stays', () => {
    for (const style of ['single', 'double', 'triple', 'heavy', 'offshore'] as const) {
      const gone = replacedIn(style);
      const floor = kitSizes(style).floorHeight;
      expect(gone('blue', x, up - floor + 0.6, z)).toBe(true);
      expect(gone('rail', x, up - floor + 0.6, z)).toBe(false);
      expect(gone('blue', x, up - floor + 0.6, z - 4)).toBe(false);
      // The floor's own steel is never taken for the flowline.
      expect(gone('steel', 0, G.flowline.fromY, G.flowline.fromZ)).toBe(false);
    }
  });
});
