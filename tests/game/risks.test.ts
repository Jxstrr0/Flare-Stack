// The job board's risk line: read from the forecast, worded for every risk,
// and different enough between wells to choose by.

import { describe, expect, it } from 'vitest';
import { hasString } from '../../src/data/strings';
import { RISKS, risksOf } from '../../src/game/risks';
import { LEGENDS, TEMPLATES, generateWell, templateById } from '../../src/sim/templates';

const of = (id: string) => risksOf(generateWell(templateById(id)!, 'risk'));

describe('the job board risk line', () => {
  it('has words for every risk', () => {
    for (const id of RISKS) expect(hasString(`career.risk.${id}`), id).toBe(true);
  });

  it('names what each kind of well is about', () => {
    expect(of('esker-01')).toEqual(['shallowWater']);
    expect(of('esker-09')).toContain('helium');
    expect(of('coldspring-07').slice(0, 2)).toEqual(['sour', 'transition']);
    expect(of('coldspring-06')).not.toContain('sour');
    expect(of('fireweed-07')).toContain('thinZone');
    expect(of('ossara-12')).toContain('heat');
    expect(of('greybanks-08')[0]).toBe('riser');
    expect(of('frostbank-02')[0]).toBe('iceRoad');
  });

  it('uses every risk somewhere, always in the same order', () => {
    const all = [...Object.values(TEMPLATES).flat(), ...LEGENDS].map((x) => risksOf(generateWell(x, 'risk')));
    const seen = new Set(all.flat());
    for (const id of RISKS) if (id !== 'gas') expect(seen.has(id), id).toBe(true);
    for (const list of all) expect(list).toEqual(RISKS.filter((id) => list.includes(id)));
  });
});
