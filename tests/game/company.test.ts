// Sundog's company legacy (late-career update, src/game/company.ts): the
// training yard and the community sponsorships, what they cost a day and
// what they do to crews, hands and reputation.

import { describe, expect, it } from 'vitest';
import careerTuning from '../../src/data/tuning/career.json';
import crewTuning from '../../src/data/tuning/crew.json';
import fleetTuning from '../../src/data/tuning/fleet.json';
import handsTuning from '../../src/data/tuning/hands.json';
import { crewAfterWell, crewHires, finishWell, newCareer, taperedGain, type Career, type WellResult } from '../../src/game/career';
import { buildYard, companyPerDay, cushioned, dropSponsor, newCompany, sponsor, SPONSORS } from '../../src/game/company';
import type { Settlement } from '../../src/game/economy';
import { buyFleetRig } from '../../src/game/fleet';
import { afterWell, firstHands } from '../../src/game/hands';
import { RIGS } from '../../src/sim/data';
import { careerView } from '../../src/ui/careerview';
import { formatter } from '../../src/ui/format';

const c = careerTuning.company;

function manager(over: Partial<Career> = {}): Career {
  return { ...newCareer('company'), money: 5_000_000, reputation: 60, rank: 'manager', rig: 'heavy', rigSpent: RIGS.heavy.price, ...over };
}

function well(change: number, outcome: Settlement['outcome'] = 'handedOver'): WellResult {
  const settlement: Settlement = {
    contract: 'daywork',
    outcome,
    parHours: 48,
    hours: 48,
    fee: 0,
    bonus: 0, early: 0,
    standby: 0,
    costs: { rig: 0, repairs: 0, bits: 0, mud: 0, casing: 0, other: 0, steering: 0 },
    consumablesPaidBy: 'operator',
    profit: 0,
    reputation: { change, reasons: [] },
  };
  return { wellId: 'esker-02~a', settlement, kicksKilledCleanly: 0, nearMisses: 0, recordables: 0, lostTime: 0, assisted: false };
}

describe('the company', () => {
  it('a healed record wins back what the incident really cost, not what the cushion had already saved', () => {
    const hurt = { ...well(-15), lostTime: 1 };
    hurt.settlement.reputation.reasons = [{ id: 'lostTime', change: -15 }];
    const kept = manager({ reputation: 80, company: { ...newCompany(), sponsors: [...SPONSORS] } });
    const cost = -cushioned(kept.company, -15);
    expect(cost).toBeLessThan(15);
    expect(finishWell(kept, hurt).career.safety.repToWin).toBe(cost);
    expect(finishWell(manager({ reputation: 80 }), hurt).career.safety.repToWin).toBe(15);
  });

  it('opens at Rig manager: the yard is built once for its price', () => {
    expect(buildYard({ ...manager(), rank: 'toolpush' })).toBe('rank');
    expect(buildYard(manager({ money: c.yard.price - 1 }))).toBe('money');
    const built = buildYard(manager()) as Career;
    expect(built.money).toBe(5_000_000 - c.yard.price);
    expect(built.company.yard).toBe(true);
    expect(buildYard(built)).toBe('owned');
    expect(careerView({ ...manager(), rank: 'toolpush' }, formatter('oilfield')).company).toBeNull();
    const card = careerView(built, formatter('oilfield')).company!;
    expect(card.yard.build).toBeNull();
    expect(card.sponsors.map((s) => s.id)).toEqual(SPONSORS);
  });

  it('signs a sponsorship for nothing up front if a month of it is on hand, and stops it for nothing', () => {
    const id = SPONSORS[0]!;
    expect(sponsor(manager({ money: c.sponsors[id].perDay * 30 - 1 }), id)).toBe('money');
    const signed = sponsor(manager(), id) as Career;
    expect(signed.money).toBe(5_000_000);
    expect(signed.reputation).toBe(60);
    expect(sponsor(signed, id)).toBe('owned');
    expect(dropSponsor(signed, id).company.sponsors).toEqual([]);
  });

  it('costs its day rate for every day that passes, wells or waits', () => {
    const company = { yard: true, sponsors: [...SPONSORS] };
    const perDay = c.yard.perDay + SPONSORS.reduce((sum, id) => sum + c.sponsors[id].perDay, 0);
    expect(companyPerDay(company)).toBe(perDay);
    expect(companyPerDay(newCompany())).toBe(0);
    const bare = finishWell(manager(), well(0));
    const kept = finishWell(manager({ company }), well(0));
    const days = bare.career.day - manager().day;
    expect(bare.career.money - kept.career.money).toBeCloseTo(perDay * days, -1);
  });
});

describe('sponsorships and reputation', () => {
  it('add their points to a well handed over, before the taper near the top', () => {
    const two = { yard: false, sponsors: SPONSORS.slice(0, 2) };
    const gain = c.sponsors[SPONSORS[0]!].perWell + c.sponsors[SPONSORS[1]!].perWell;
    expect(finishWell(manager({ company: two }), well(4)).reputationChange).toBe(taperedGain(60, 4 + gain));
    // Not for a lost well.
    expect(finishWell(manager({ company: two }), well(-10, 'lost')).reputationChange).toBe(cushioned(two, -10));
  });

  it('cushion a reputation hit by their shares, and say so', () => {
    const two = { yard: false, sponsors: SPONSORS.slice(0, 2) };
    const share = c.sponsors[SPONSORS[0]!].cushion + c.sponsors[SPONSORS[1]!].cushion;
    expect(cushioned(two, -15)).toBe(Math.round(-15 * (1 - share)));
    expect(cushioned(two, 5)).toBe(5);
    expect(cushioned(newCompany(), -15)).toBe(-15);
    const change = finishWell(manager({ reputation: 100, company: two }), well(-15, 'lost'));
    expect(change.reputationChange).toBe(Math.round(-15 * (1 - share)));
    expect(change.reputationCushioned).toBe(15 + change.reputationChange);
    expect(change.career.reputation).toBe(100 + change.reputationChange);
  });
});

describe('the training yard', () => {
  const yard = { yard: true, sponsors: [] };

  it('turns out crews a star better, up to 5', () => {
    const before = crewHires(manager());
    const after = crewHires(manager({ company: yard }));
    after.forEach((h, i) => expect(h.stars).toBe(Math.min(5, before[i]!.stars + c.yard.starBonus)));
    const fleet = buyFleetRig(manager({ company: yard }), 'heavy') as Career;
    expect(fleet.fleet[0]!.crew.stars).toBe(Math.min(5, fleetTuning.newCrewStars + c.yard.starBonus));
  });

  it('has crews earn a star after fewer clean wells together', () => {
    const clean = { handedOver: true, recordables: 0, lostTime: 0 };
    const need = c.yard.starAfterWells;
    expect(need).toBeLessThan(crewTuning.starAfterWells);
    expect(crewAfterWell({ stars: 3, cleanWells: need - 1 }, clean, yard).star).toBe(1);
    expect(crewAfterWell({ stars: 3, cleanWells: need - 1 }, clean, newCompany()).star).toBe(0);
  });

  it('starts a hand who joins with more trust', () => {
    const lost = { handedOver: false, lost: true, kicksKilledCleanly: 0, nearMisses: 0, recordables: [], lostTime: [null], h2sExposures: 0 };
    // A crew that doesn't trust the driller yet, after a lost-time well: someone may quit.
    const shaky = { ...firstHands(), crew: firstHands().crew.map((h) => ({ ...h, trust: 0 })) };
    for (let n = 0; n < 40; n++) {
      const out = afterWell(shaky, lost, 'yard', n, 10, handsTuning.newStart + c.yard.trustBonus);
      const joined = out.hands.crew.find((h) => h.joined === 10);
      if (!joined) continue;
      expect(joined.trust).toBe(handsTuning.newStart + c.yard.trustBonus);
      return;
    }
    throw new Error('no hand quit in 40 tries');
  });
});
