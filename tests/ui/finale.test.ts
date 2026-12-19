// The finale (docs/rules/LEGENDS.md, section 3): the career in numbers, the
// longest safe run, and credits that come from the same ledger as CREDITS.md.

import { describe, expect, it } from 'vitest';
import ledger from '../../credits/ledger.json';
import { finaleSample } from '../../src/game/scenes';
import { newCareer } from '../../src/game/career';
import { finaleCredits, finaleView, longestSafeDays } from '../../src/ui/finale';
import { formatter } from '../../src/ui/format';

describe('the finale', () => {
  it('counts the longest run with no lost-time incident, up to today', () => {
    const career = { ...newCareer('t'), day: 300 };
    expect(longestSafeDays(career)).toBe(300);
    const lti = (day: number) => ({ wellId: 'x', contract: 'daywork' as const, outcome: 'handedOver' as const, profit: 0, reputationChange: 0, recordables: 0, lostTime: 1, assisted: false, day });
    expect(longestSafeDays({ ...career, log: [lti(50), lti(250)] })).toBe(200);
    expect(longestSafeDays({ ...career, log: [lti(50), lti(100)] })).toBe(200);
  });

  it('names every legend well and totals the hole drilled', () => {
    const { career, legends } = finaleSample();
    const view = finaleView(career, legends, formatter('oilfield'));
    expect(view.legends.map(([name]) => name)).toEqual(['Old Nine', 'Thunderhead Deep', 'Long Reach', 'Black Dune Deep']);
    const feet = view.numbers.find(([k]) => k === 'Hole drilled')?.[1] ?? '';
    // Eight real wells, the deepest of them 20,000 ft: tens of thousands of feet.
    expect(Number(feet.replace(/[^0-9]/g, ''))).toBeGreaterThan(50_000);
    expect(view.story).toHaveLength(4);
    for (const line of view.story) expect(line).not.toMatch(/\{\w+\}/);
  });

  it('credits every outside file in the ledger', () => {
    const credits = finaleCredits(ledger.rows);
    const outside = ledger.rows.filter((r) => r.licence !== 'ElevenLabs');
    expect(credits[1]?.lines).toHaveLength(outside.length);
    const voices = credits[2]?.lines[0] ?? '';
    const lines = ledger.rows.filter((r) => /library voice/.test(r.author)).length;
    expect(voices.startsWith(`${lines} radio lines`)).toBe(true);
    const music = ledger.rows.filter((r) => r.licence === 'ElevenLabs' && !/library voice/.test(r.author)).length;
    expect(credits[2]?.lines[1]).toBe(`${music} pieces of music, made with ElevenLabs`);
  });
});
