// The ground through the year (src/render/season.ts).

import { describe, expect, it } from 'vitest';
import { groundTint, seasonAt } from '../../src/render/season';

describe('the ground through the year', () => {
  it('is muddy in spring breakup, green in summer, gold in autumn', () => {
    expect(seasonAt(4, 10, 'esker').wet).toBe(1);
    expect(seasonAt(7, 10, 'esker').green).toBe(1);
    expect(seasonAt(10, 5, 'coldspring').autumn).toBe(1);
    expect(seasonAt(1, 10, 'esker')).toEqual({ wet: 0, green: 0, autumn: 0, desert: false });
  });

  it('eases from one season to the next instead of jumping', () => {
    const late = seasonAt(5, 25, 'esker');
    expect(late.wet).toBeGreaterThan(0);
    expect(late.wet).toBeLessThan(1);
  });

  it('leaves the dormant prairie as the sky painted it, and tints the rest', () => {
    for (const c of groundTint(seasonAt(1, 10, 'esker'))) expect(c).toBeCloseTo(1);
    const summer = groundTint(seasonAt(7, 10, 'esker'));
    expect(summer[1]).toBeGreaterThan(summer[0]); // greener
    const breakup = groundTint(seasonAt(4, 10, 'esker'));
    expect(breakup.every((c) => c < 1)).toBe(true); // darker mud
  });

  it('keeps Ossara a desert all year', () => {
    for (const m of [1, 4, 7, 10]) expect(seasonAt(m, 10, 'ossara').desert).toBe(true);
    const sand = groundTint(seasonAt(4, 10, 'ossara'));
    expect(sand[0]).toBeGreaterThan(1); // lighter than the prairie
  });
});
