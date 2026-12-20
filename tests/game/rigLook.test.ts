// Rig names and paint (src/game/rigLook.ts): looks only, kept per rig number.

import { describe, expect, it } from 'vitest';
import { newTour, setRigLookFor, startCareer } from '../../src/game/session';
import paint from '../../src/data/rig/paint.json';
import { existsSync, readFileSync } from 'node:fs';
import bakedMaterials from '../../src/data/rig/materials.json';
import { hasString } from '../../src/data/strings';
import {
  NAME_MAX,
  cleanedUp,
  wornAfterWell,
  PAINT_PARTS,
  SWATCHES,
  cleanName,
  defaultRigName,
  isRigLook,
  isRigLooks,
  lookOf,
  onShownLook,
  paintShown,
  supporterOnly,
  rigName,
  showLook,
  shownRigName,
  stockLook,
  stockPaint,
  withLook,
  type RigLook,
} from '../../src/game/rigLook';

describe('rig names', () => {
  it('gives each rig number a default Sundog name', () => {
    expect(defaultRigName(1)).toBe('Sundog 11');
    expect(defaultRigName(3)).toBe('Sundog 13');
    expect(rigName(undefined, 2)).toBe('Sundog 12');
  });

  it('tidies a typed name', () => {
    expect(cleanName('  Night   Hawk  ')).toBe('Night Hawk');
    expect(cleanName('Rig <b>7</b>')).toBe('Rig b7/b');
    expect(cleanName('Coulée Queen')).toBe('Coulée Queen');
    expect(cleanName('\u0000\u0007   ')).toBe('');
    expect(cleanName('🔥 Hot Rig')).toBe('Hot Rig');
  });

  it('cuts a long name to NAME_MAX letters, counting an accent once', () => {
    const long = 'é'.repeat(NAME_MAX + 5);
    expect(Array.from(cleanName(long))).toHaveLength(NAME_MAX);
    expect(cleanName('A'.repeat(40))).toHaveLength(NAME_MAX);
  });
});

describe('looks per rig', () => {
  const red: RigLook = { name: 'Night Hawk', paint: { ...stockPaint(), mast: 'fireRed' } };

  it('keeps a look per rig number and shows stock for the rest', () => {
    const looks = withLook(undefined, 2, red);
    expect(lookOf(looks, 2)).toEqual(red);
    expect(lookOf(looks, 1)).toEqual(stockLook());
    expect(rigName(looks, 2)).toBe('Night Hawk');
    expect(rigName(looks, 1)).toBe('Sundog 11');
  });

  it('leaves out a look that is all stock with no name', () => {
    const looks = withLook({ '2': red }, 2, stockLook());
    expect(looks).toEqual({});
  });

  it('cleans the name as it saves', () => {
    const looks = withLook(undefined, 1, { ...red, name: '   Big   Red  ' });
    expect(looks['1']!.name).toBe('Big Red');
  });

  it('fills in a part missing from an older look with its stock colour', () => {
    const looks = { '1': { name: '', paint: { mast: 'charcoal' } } } as never;
    expect(lookOf(looks, 1).paint).toEqual({ ...stockPaint(), mast: 'charcoal' });
  });
});

describe('the save check', () => {
  it('accepts good looks', () => {
    expect(isRigLook(stockLook())).toBe(true);
    expect(isRigLooks({})).toBe(true);
    expect(isRigLooks({ '1': stockLook(), '12': { name: 'X', paint: { mast: 'fireRed' } } })).toBe(true);
  });

  it('turns away broken ones', () => {
    expect(isRigLook(null)).toBe(false);
    expect(isRigLook({ name: 3, paint: {} })).toBe(false);
    expect(isRigLook({ name: 'A'.repeat(NAME_MAX + 1), paint: {} })).toBe(false);
    expect(isRigLook({ name: '', paint: { mast: 'hotPink' } })).toBe(false);
    expect(isRigLook({ name: '', paint: { roof: 'fireRed' } })).toBe(false);
    expect(isRigLooks([])).toBe(false);
    expect(isRigLooks({ rig: stockLook() })).toBe(false);
  });
});

describe('paint data', () => {
  it('starts every part on a real swatch', () => {
    for (const part of PAINT_PARTS) expect(SWATCHES).toContain(paint.parts[part].default);
  });

  it('names every swatch and part in the string table', () => {
    for (const id of SWATCHES) expect(hasString(`paint.swatch.${id}`), id).toBe(true);
    for (const part of PAINT_PARTS) expect(hasString(`rigLook.part.${part}`), part).toBe(true);
  });

  it('tints materials that exist on both rigs', () => {
    // Rig v2's materials arrive with its pull request; check them once they're here.
    const kitPath = 'src/data/rig/kit-materials.json';
    const kitMaterials = existsSync(kitPath) ? (JSON.parse(readFileSync(kitPath, 'utf8')) as { materials: Record<string, unknown> }) : null;
    for (const part of PAINT_PARTS) {
      for (const m of paint.parts[part].baked) expect(Object.keys(bakedMaterials.materials), `${part}: ${m}`).toContain(m);
      if (kitMaterials) for (const m of paint.parts[part].kit) expect(Object.keys(kitMaterials.materials), `${part}: ${m}`).toContain(m);
    }
  });
});

describe('Supporter colours', () => {
  it('shows Longlight purple only for a Supporter, stock otherwise', () => {
    expect(supporterOnly('longlightPurple')).toBe(true);
    expect(supporterOnly('fireRed')).toBe(false);
    const p = { ...stockPaint(), mast: 'longlightPurple' as const, buildings: 'charcoal' as const };
    expect(paintShown(p, true)).toEqual(p);
    expect(paintShown(p, false)).toEqual({ ...p, mast: stockPaint().mast });
  });
});

describe('the look on show', () => {
  it('tells the 3D window when it changes', () => {
    const seen: (string | null)[] = [];
    const stop = onShownLook((look, uid) => seen.push(look ? `${uid}:${look.paint.mast}` : null));
    showLook({ name: '', paint: { ...stockPaint(), mast: 'fireRed' } }, 2);
    showLook(null);
    stop();
    showLook(stockLook());
    expect(seen).toEqual([null, '2:fireRed', null]);
  });
});

describe('a career keeping its rigs\u2019 looks', () => {
  it('saves a look on the rig it was made for, starts empty, and goes back to stock', () => {
    const session = newTour();
    startCareer(session, 'looks');
    expect(session.career!.looks).toEqual({});
    setRigLookFor(session, 1, { name: '  Northern   Lass ', paint: { ...stockPaint(), buildings: 'skyBlue' } });
    expect(session.career!.looks).toEqual({ '1': { name: 'Northern Lass', paint: { ...stockPaint(), buildings: 'skyBlue' } } });
    expect(rigName(session.career!.looks, 1)).toBe('Northern Lass');
    setRigLookFor(session, 1, stockLook());
    expect(session.career!.looks).toEqual({});
  });
});

describe('the name on show', () => {
  it('is the shown rig\u2019s name, its default name when unnamed, and none off the career', () => {
    showLook({ name: 'Northern Lass', paint: stockPaint() }, 2);
    expect(shownRigName()).toBe('Northern Lass');
    showLook(stockLook(), 3);
    expect(shownRigName()).toBe('Sundog 13');
    showLook(null);
    expect(shownRigName()).toBeNull();
  });
});

describe('rig wear (looks only)', () => {
  it('counts wells on each rig and keeps its name and paint', () => {
    let looks = withLook({}, 2, { name: 'Old Faithful', paint: stockPaint() });
    looks = wornAfterWell(wornAfterWell(looks, 2), 3);
    expect(lookOf(looks, 2)).toMatchObject({ name: 'Old Faithful', wells: 1 });
    expect(lookOf(looks, 3).wells).toBe(1);
    expect(lookOf(looks, 1).wells).toBeUndefined();
    expect(isRigLooks(looks)).toBe(true);
  });

  it('is cleaned off when kit is fitted, leaving a stock rig with no look saved', () => {
    const looks = cleanedUp(wornAfterWell({}, 4), 4);
    expect(looks).toEqual({});
  });

  it('survives the paint screen saving a new name', () => {
    const worn = wornAfterWell(wornAfterWell({}, 1), 1);
    const renamed = withLook(worn, 1, { ...lookOf(worn, 1), name: 'Prairie Rose' });
    expect(lookOf(renamed, 1).wells).toBe(2);
  });

  it('rejects a bad count in a save', () => {
    expect(isRigLook({ name: '', paint: {}, wells: -1 })).toBe(false);
    expect(isRigLook({ name: '', paint: {}, wells: 1.5 })).toBe(false);
    expect(isRigLook({ name: '', paint: {}, wells: 3 })).toBe(true);
  });
});
