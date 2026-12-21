// Which rig kit style draws each rig under rig v2 (src/render/rigkit/style.ts).

import { describe, expect, it } from 'vitest';
import { kitSizes, kitStyle, rampRun } from '../../src/render/rigkit/style';
import { rigSize, rigStyleFor } from '../../src/render/rig';
import render from '../../src/data/tuning/render.json';
import kit from '../../src/data/rig/kit.json';
import packs from '../../src/data/rig/kit-packs.json';
import rigs from '../../src/data/rigs.json';

const RIG_IDS = Object.keys(rigs).filter((k) => k !== 'about');
const FT = 0.3048;

describe('rig kit styles', () => {
  it('gives every rig a style with a pack, the single until its own is out', () => {
    for (const id of RIG_IDS) {
      const style = kitStyle(id);
      expect(Object.keys(packs.packs)).toContain(style);
    }
    expect(kitStyle('no-such-rig')).toBe('single');
  });

  it('has room in each style for its rigs\u2019 stands', () => {
    // The racking board sits a stand up, and the mast clears the top drive
    // and block above a stand (render.json: about 4.5 m of them).
    for (const id of RIG_IDS) {
      const standFt = (rigs as Record<string, { standFt?: number }>)[id]!.standFt;
      if (!standFt) continue;
      const style = (({ single: 'single', double: 'double', triple: 'triple', heavy: 'heavy', jackup: 'offshore', semi: 'offshore', arctic: 'double' }) as Record<string, keyof typeof kit.rigs>)[id]!;
      const k = kitSizes(style);
      const standM = standFt * FT;
      expect(k.rackingBoardY).toBeGreaterThan(standM * 0.95);
      expect(k.mastHeight).toBeGreaterThan(standM + 0.9 + 4.5);
    }
  });

  it('runs the V-door ramp out at least 11 m', () => {
    for (const style of Object.keys(kit.rigs) as (keyof typeof kit.rigs)[]) expect(rampRun(style)).toBeGreaterThanOrEqual(11);
  });

  it('keeps the single exactly as render.json has it, and draws everything as the single without rig v2', () => {
    expect(rigSize('single')).toEqual(render.rig);
    for (const k of ['floorHalf', 'floorHeight', 'mastHeight', 'mastBaseHalf', 'mastTopHalf', 'mastPanel'] as const) {
      expect(kit.rigs.single[k]).toBe(render.rig[k]);
    }
    expect(rigStyleFor({ wellId: 'practice' })).toBe('single');
  });

  it('sizes a bigger rig from the kit, keeping the top drive and block', () => {
    const t = rigSize('triple');
    expect(t.mastHeight).toBe(kit.rigs.triple.mastHeight);
    expect(t.floorHeight).toBe(kit.rigs.triple.floorHeight);
    expect(t.topDriveLength).toBe(render.rig.topDriveLength);
    expect(t.stickUp).toBe(render.rig.stickUp);
  });
});
