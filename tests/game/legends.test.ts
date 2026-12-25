// The Legend wells board, the legend fee and reputation, and the finale's
// trigger (docs/rules/LEGENDS.md; save version 21).

import { describe, expect, it } from 'vitest';
import legendTuning from '../../src/data/tuning/legends.json';
import {
  finaleDue,
  finishWell,
  legendBoard,
  legendsComplete,
  newCareer,
  kitForOffer,
  payRent,
  seeFinale,
  wellForOffer,
  type Career,
  type WellResult,
} from '../../src/game/career';
import type { Settlement } from '../../src/game/economy';
import { defaultChoices, makePlan, parFor } from '../../src/sim/plan';
import { dayOfYear, deadlineDay, forecastSeason } from '../../src/sim/arctic';
import arcticTuning from '../../src/data/tuning/arctic.json';
import { generateWell, templateById } from '../../src/sim/templates';

function manager(over: Partial<Career> = {}): Career {
  return { ...newCareer('legends'), rank: 'manager', rig: 'heavy', money: 5_000_000, reputation: 90, ...over };
}

function handedOver(wellId: string, outcome: Settlement['outcome'] = 'handedOver'): WellResult {
  const settlement: Settlement = {
    contract: 'turnkey',
    outcome,
    parHours: 100,
    hours: 110,
    fee: 3_000_000,
    bonus: 0, early: 0,
      standby: 0,
    costs: { rig: 1_000_000, repairs: 0, bits: 0, mud: 0, casing: 0, other: 0, steering: 0 },
    consumablesPaidBy: 'sundog',
    profit: 2_000_000,
    reputation: { change: 14, reasons: [] },
  };
  return { wellId, settlement, kicksKilledCleanly: 0, nearMisses: 0, recordables: 0, lostTime: 0, assisted: false };
}

describe('the Legend wells board', () => {
  it('is a Rig manager\u2019s only, and hides while a pad is on', () => {
    expect(legendBoard({ ...manager(), rank: 'toolpush' })).toEqual([]);
    expect(legendBoard(manager({ pad: { templateId: 'fireweed-01', seed: 'p', wells: 3, done: 1 } }))).toEqual([]);
    expect(legendBoard(manager()).map((s) => s.templateId)).toEqual(legendTuning.wells);
  });

  it('offers each legend turnkey on the rig the player sits in, and Old Nine on the bare single', () => {
    const board = legendBoard(manager());
    // The heavy desert rig takes the four land legends; Storm Gate wants the semi, Last Road the Arctic rig.
    for (const slot of board.filter((s) => !['legend-greybanks', 'legend-frostbank'].includes(s.templateId))) {
      expect(slot.offer?.contracts, slot.templateId).toEqual(['turnkey']);
      expect(slot.needs, slot.templateId).toBeNull();
    }
    expect(board.find((s) => s.templateId === 'legend-greybanks')!.needs).toEqual({ rig: 'semi' });
    expect(board.find((s) => s.templateId === 'legend-frostbank')!.needs).toEqual({ rig: 'arctic' });
    const oldNine = board.find((s) => s.templateId === 'legend-esker')!.offer!;
    const kitted = { ...manager(), upgrades: [{ id: 'pvt' as const, secondHand: false }] };
    expect(kitForOffer(kitted, oldNine)).toEqual([]);
    expect(wellForOffer(manager(), oldNine).rig).toBe('single');
    const deep = board.find((s) => s.templateId === 'legend-ossara')!.offer!;
    expect(kitForOffer(kitted, deep)).toEqual(kitted.upgrades);
    expect(wellForOffer(manager(), deep).rig).toBe('heavy');
  });

  it('leases a semi for Storm Gate to a manager with the money and no semi, paid up front', () => {
    const rent = legendTuning.lease.dollars;
    const storm = (c: Career) => legendBoard(c).find((s) => s.templateId === 'legend-greybanks')!;
    expect(storm(manager({ money: rent - 1 }))).toMatchObject({ offer: null, needs: { rig: 'semi' } });
    const c = manager({ money: rent, rig: 'jackup' });
    const offer = storm(c).offer!;
    expect(offer).toMatchObject({ loan: 'semi', rentDollars: rent, contracts: ['turnkey'] });
    expect(wellForOffer(c, offer)).toMatchObject({ rig: 'semi', loan: true });
    expect(payRent(c, offer).money).toBe(0);
    // With a semi of its own Sundog drills on that one, free.
    expect(storm(manager({ money: rent, rig: 'semi' })).offer?.rentDollars).toBeUndefined();
    // No other legend can be leased for: Last Road still wants the Arctic rig.
    expect(legendBoard(c).find((s) => s.templateId === 'legend-frostbank')!.needs).toEqual({ rig: 'arctic' });
  });

  it('says what a legend needs: a rig that can drill it, or the bank line paid down', () => {
    const onTriple = legendBoard(manager({ rig: 'triple' }));
    expect(onTriple.find((s) => s.templateId === 'legend-ossara')!.needs).toEqual({ rig: 'heavy' });
    expect(onTriple.find((s) => s.templateId === 'legend-esker')!.needs).toBeNull();
    const broke = legendBoard(manager({ money: -2_000_000 }));
    expect(broke.find((s) => s.templateId === 'legend-coldspring')!.needs).toEqual({ bankLine: true });
    expect(broke.every((s) => s.offer === null)).toBe(true);
  });

  it('draws a new true rock for each try from the career\u2019s well count; the forecast stays', () => {
    const a = legendBoard(manager())[1]!.offer!;
    const later = manager({ log: [{ wellId: 'x', contract: 'turnkey', outcome: 'lost', profit: 0, reputationChange: 0, recordables: 0, lostTime: 0, assisted: false, day: 5 }] });
    const b = legendBoard(later)[1]!.offer!;
    expect(a.wellSeed).not.toBe(b.wellSeed);
    expect(wellForOffer(manager(), a).layers).toEqual(wellForOffer(manager(), b).layers);
  });
});

describe('handing a legend over', () => {
  it('ticks it on the board, once, and a lost one stays to do', () => {
    const lost = finishWell(manager(), handedOver('legend-coldspring~s1', 'lost'));
    expect(lost.legend).toBeNull();
    expect(lost.career.legends).toEqual([]);
    const won = finishWell(lost.career, handedOver('legend-coldspring~s2'));
    expect(won.legend).toBe('legend-coldspring');
    expect(won.career.legends).toEqual([{ id: 'legend-coldspring', day: won.career.log.at(-1)!.day }]);
    const slot = legendBoard(won.career).find((s) => s.templateId === 'legend-coldspring')!;
    expect(slot.done).not.toBeNull();
    expect(slot.offer).toBeNull();
    // A regular well never counts.
    expect(finishWell(won.career, handedOver('coldspring-02~s3')).legend).toBeNull();
  });

  it('opens the finale once every legend is handed over, and only once', () => {
    let career = manager();
    for (const [i, id] of legendTuning.wells.entries()) {
      expect(finaleDue(career)).toBe(false);
      career = finishWell(career, handedOver(`${id}~try-${i}`)).career;
    }
    expect(legendsComplete(career)).toBe(true);
    expect(finaleDue(career)).toBe(true);
    career = seeFinale(career);
    expect(career.finaleSeen).toBe(true);
    expect(finaleDue(career)).toBe(false);
  });

  it('pays the legend fee on the turnkey price', () => {
    const template = templateById('legend-coldspring')!;
    const well = generateWell(template, 'fee');
    const plan = makePlan(well, { ...defaultChoices(well), contract: 'turnkey' });
    const plain = makePlan({ ...well, legend: false }, { ...defaultChoices(well), contract: 'turnkey' });
    expect(plan.rate / plain.rate).toBeCloseTo(legendTuning.feeScale, 6);
  });

  it('takes Storm Gate from the semi in January, and starts Last Road late in its season', () => {
    const semi = legendBoard(manager({ rig: 'semi' })).find((s) => s.templateId === 'legend-greybanks')!;
    expect(semi.needs).toBeNull();
    const storm = wellForOffer(manager({ rig: 'semi' }), semi.offer!);
    expect(storm.start.month).toBe(1);
    expect(storm.waterDepthFt).toBe(3000);
    const arctic = legendBoard(manager({ rig: 'arctic' })).find((s) => s.templateId === 'legend-frostbank')!;
    expect(arctic.needs).toBeNull();
    const road = wellForOffer(manager({ rig: 'arctic' }), arctic.offer!);
    const parDays = parFor(road, defaultChoices(road)).hours / 24;
    const left = deadlineDay(forecastSeason()) - dayOfYear(road.start.month, road.start.day);
    // The least road an offer ever has: slackMin times par, plus the clamp (days of the month stop at 28).
    expect(left).toBeLessThanOrEqual(arcticTuning.slackMin * parDays + arcticTuning.seasonClampDays + 4);
    expect(left).toBeGreaterThan(0);
  });
});
