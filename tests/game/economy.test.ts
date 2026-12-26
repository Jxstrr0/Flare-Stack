// What a well pays: daywork, footage and turnkey settled for a well handed
// over, a well lost and a well over budget, and the reputation that goes
// with them (src/game/economy.ts).

import { describe, expect, it } from 'vitest';
import economy from '../../src/data/tuning/economy.json';
import { settle } from '../../src/game/economy';
import { forgetSavedWells, useSavedWell, WELLS } from '../../src/sim/data';
import legendTuning from '../../src/data/tuning/legends.json';
import { dayworkPay, defaultChoices, makePlan, parFor, parProfit, rigHourDollars, type ContractType } from '../../src/sim/plan';
import { createPath } from '../../src/sim/path';
import { generateWell, templateById } from '../../src/sim/templates';
import { createTour, type TourState } from '../../src/sim/tour';
import { RIGS } from '../../src/sim/data';
import type { KickRecord } from '../../src/sim/kill';

const practice = WELLS.practice!;

/** A tour finished exactly at par, with par's costs. */
function atPar(contract: ContractType, how: 'done' | 'lost' = 'done'): TourState {
  const plan = makePlan(practice, { ...defaultChoices(practice), contract });
  const tour = createTour('practice', 'econ', plan);
  tour.seconds = plan.parHours * 3600;
  tour.money.rig = plan.parHours * rigHourDollars(RIGS.single);
  tour.money.bits = plan.parCost - tour.money.rig; // the rest of par cost as consumables
  tour.money.mud = 0;
  tour.money.casing = 0;
  tour.holeDepthFt = practice.tdFt;
  if (how === 'done') tour.mode = 'done';
  else {
    tour.mode = 'lost';
    tour.lost = { reason: 'bop', atSeconds: tour.seconds };
  }
  return tour;
}

const kick = (sizeBbl: number, good: boolean): KickRecord => ({
  shutInAt: 0,
  sizeBbl,
  sidppPsi: 100,
  sicpPsi: 150,
  maxCasingPsi: 200,
  maaspPsi: good ? 500 : 100,
  method: 'waitWeight',
  deadAt: 10,
  openedAt: 20,
  openedLive: false,
});

describe('settling a well', () => {
  it('pays what the plan screen estimated for a par well, on every contract', () => {
    for (const c of ['daywork', 'footage', 'turnkey'] as const) {
      const tour = atPar(c);
      expect(settle(tour).profit).toBeCloseTo(parProfit(practice, tour.plan), -1);
    }
  });

  it('pays daywork’s rig hours even on a lost well, without the bonus', () => {
    const s = settle(atPar('daywork', 'lost'));
    expect(s.outcome).toBe('lost');
    expect(s.fee).toBeGreaterThan(0);
    expect(s.bonus).toBe(0);
    expect(s.consumablesPaidBy).toBe('operator');
  });

  it('charges the rig repairs after a blowout, so a lost daywork well costs money (balance bot, 17 Dec 2026)', () => {
    const s = settle(atPar('daywork', 'lost'));
    expect(s.costs.repairs).toBe(RIGS.single.price * economy.blowout.repairShare);
    expect(s.profit).toBeLessThan(0);
    expect(settle(atPar('daywork')).costs.repairs).toBe(0);
  });

  it('pays daywork hours past par at rig cost, so a slow well never beats a clean one', () => {
    const clean = atPar('daywork');
    const slow = atPar('daywork');
    // Twice par: the rig ran twice as long, with the same consumables.
    slow.seconds *= 2;
    slow.money.rig *= 2;
    const cost = clean.plan.rate / (1 + economy.contracts.dayworkMarkup);
    expect(settle(slow).fee).toBeCloseTo(clean.plan.parHours * (clean.plan.rate + cost), 3);
    expect(settle(slow).profit).toBeLessThan(settle(clean).profit);
  });

  it('pays an early bonus on daywork for each hour under par, so a quick clean well beats a par one', () => {
    /** A clean well on this contract that took this share of par's hours. */
    const at = (share: number, contract: 'daywork' | 'footage' = 'daywork') => {
      const tour = atPar(contract);
      tour.seconds *= share;
      tour.money.rig *= share;
      return settle(tour);
    };
    const quick = at(0.7);
    const hourly = atPar('daywork').plan.rate * economy.contracts.earlyShare;
    expect(quick.early).toBeCloseTo(0.3 * quick.parHours * hourly, 3);
    expect(at(1).early).toBe(0);
    expect(at(1.1).early).toBe(0);
    expect(at(0.7, 'footage').early).toBe(0);
    // Every hour saved pays, and an hour past par earns nothing.
    const profits = [0.5, 0.7, 0.9, 1].map((share) => at(share).profit);
    expect(profits).toEqual([...profits].sort((a, b) => b - a));
    expect(at(1.1).profit).toBeLessThanOrEqual(at(1).profit + 0.01);
    // Speed pays most on footage, which carries more of the risk.
    expect(at(0.7, 'footage').profit - at(1, 'footage').profit).toBeGreaterThan(quick.profit - at(1).profit);
  });

  it('loses the daywork bonuses over budget', () => {
    const tour = atPar('daywork');
    expect(settle(tour).bonus).toBeGreaterThan(0);
    tour.seconds *= 0.8;
    expect(settle(tour).early).toBeGreaterThan(0);
    tour.money.mud = tour.plan.budget; // way over
    expect(settle(tour).bonus).toBe(0);
    expect(settle(tour).early).toBe(0);
  });

  it('pays nothing for a lost footage or turnkey well, and Sundog still pays the costs', () => {
    for (const c of ['footage', 'turnkey'] as const) {
      const s = settle(atPar(c, 'lost'));
      expect(s.fee).toBe(0);
      expect(s.profit).toBeLessThan(0);
      expect(s.consumablesPaidBy).toBe('sundog');
    }
  });

  it('pays turnkey only at handover; footage by the foot as it goes', () => {
    const t = atPar('turnkey');
    t.mode = 'drilling';
    expect(settle(t).fee).toBe(0);
    const f = atPar('footage');
    f.mode = 'drilling';
    f.holeDepthFt = practice.startDepthFt + 1000;
    expect(settle(f).fee).toBeCloseTo(1000 * f.plan.rate);
  });
});

describe('extra casing and the early bonus', () => {
  it('measures it from the operator\u2019s own plan, so an extra string never earns one', () => {
    const own = makePlan(practice, { ...defaultChoices(practice), contract: 'daywork' });
    const more = makePlan(practice, { ...own, casingPoints: [2000, ...practice.casingPoints] });
    const ownHours = parFor(practice, own).hours;
    expect(more.parHours).toBeGreaterThan(ownHours);
    const pay = (plan: typeof own, worked: number) => dayworkPay(practice, plan, { worked, weatherHours: 0, clean: true });
    expect(pay(more, ownHours).early).toBe(0);
    for (const worked of [ownHours * 0.7, ownHours, more.parHours]) expect(pay(more, worked)).toEqual(pay(own, worked));
  });
});

describe('reputation', () => {
  const r = economy.reputation;
  it('gives a clean well under par its +4 and +2', () => {
    const s = settle(atPar('daywork'));
    expect(s.reputation.reasons.map((x) => x.id)).toEqual(['cleanWell', 'underPar']);
    expect(s.reputation.change).toBe(r.cleanWell + r.underPar);
  });

  it('counts kicks: +3 for a clean kill, -5 for one over 25 bbl, and a write-up spoils the clean well', () => {
    const tour = atPar('footage');
    tour.seconds += 3600 * 100; // well over par
    tour.kicks = [kick(4, true), kick(30, false)];
    const s = settle(tour);
    expect(s.reputation.reasons.map((x) => x.id)).toEqual(['kickKilledCleanly', 'bigKick']);
    expect(s.reputation.change).toBe(r.kickKilledCleanly + r.bigKick);
  });

  it('pays the clean-kill bonus once a well, and takes 3 for a kick never shut in', () => {
    const killed = atPar('daywork');
    killed.kicks = [kick(4, true), kick(5, true), kick(6, true)];
    expect(settle(killed).reputation.change).toBe(r.cleanWell + r.underPar + r.kickKilledCleanly);
    const ignored = atPar('daywork');
    ignored.kicks = [{ ...kick(21, true), ignored: true }];
    const s = settle(ignored);
    expect(s.reputation.reasons.map((x) => x.id)).toEqual(['underPar', 'kickIgnored']);
    expect(s.reputation.change).toBe(r.underPar + r.kickIgnored);
  });

  it('adds +2 for a lateral kept 90% in zone and takes 3 under 70% (Fireweed)', () => {
    const tour = atPar('daywork');
    tour.path = { ...createPath(0), lateralFt: 1000, inZoneFt: 950 };
    expect(settle(tour).reputation.reasons.map((x) => x.id)).toEqual(['cleanWell', 'underPar', 'inZone']);
    tour.path.inZoneFt = 800; // between the bars: nothing either way
    expect(settle(tour).reputation.reasons.map((x) => x.id)).toEqual(['cleanWell', 'underPar']);
    tour.path.inZoneFt = 600;
    const s = settle(tour);
    expect(s.reputation.reasons.map((x) => x.id)).toEqual(['cleanWell', 'underPar', 'outOfZone']);
    expect(s.reputation.change).toBe(r.cleanWell + r.underPar + r.outOfZone);
  });

  it('adds the legend reputation for a legend well handed over, and only the usual for a lost one', () => {
    useSavedWell({ ...practice, legend: true });
    try {
      expect(settle(atPar('turnkey')).reputation.reasons).toContainEqual({ id: 'legend', change: legendTuning.handOverReputation });
      expect(settle(atPar('turnkey', 'lost')).reputation.reasons.map((x) => x.id)).not.toContain('legend');
    } finally {
      forgetSavedWells();
    }
  });

  it('takes 30 for a lost well', () => {
    const s = settle(atPar('turnkey', 'lost'));
    expect(s.reputation.reasons.map((x) => x.id)).toEqual(['blowout']);
    expect(s.reputation.change).toBe(r.blowout);
  });
});

describe('weather days offshore (docs/rules/GREYBANKS.md, section 4)', () => {
  /** A par well plus a day waiting on weather (a fake sea: settle only reads the wait). */
  function withWeather(contract: ContractType, hours = 24): TourState {
    const tour = atPar(contract);
    const rigHour = rigHourDollars(RIGS.single);
    tour.seconds += hours * 3600;
    tour.money.rig += hours * rigHour;
    tour.sea = { sea: { block: 0, prevX: 0, x: [0], fc: [0] }, waitingFor: null, waitSeconds: hours * 3600, craneBbl: 0 };
    return tour;
  }

  it('pays daywork weather hours at cost, outside the budget, par and bonus', () => {
    const clean = settle(atPar('daywork'));
    const wet = settle(withWeather('daywork'));
    const dayAtCost = 24 * rigHourDollars(RIGS.single);
    expect(wet.fee - clean.fee).toBeCloseTo(dayAtCost, 0);
    // The day's rig cost is paid back exactly: profit unchanged, bonus kept, still under par.
    expect(wet.profit).toBeCloseTo(clean.profit, 0);
    expect(wet.bonus).toBeCloseTo(clean.bonus, 0);
    expect(wet.reputation.reasons.some((r) => r.id === 'underPar')).toBe(true);
  });

  it('leaves footage weather on Sundog', () => {
    const clean = settle(atPar('footage'));
    const wet = settle(withWeather('footage'));
    expect(wet.fee).toBe(clean.fee);
    expect(wet.profit).toBeCloseTo(clean.profit - 24 * rigHourDollars(RIGS.single), 0);
    expect(wet.standby).toBe(0);
  });

  it('has the operator pay the standby past the allowance and a day (the weather clause, late-career update)', () => {
    const rigHour = rigHourDollars(RIGS.single);
    const carry = economy.weather.carryHours;
    for (const contract of ['footage', 'turnkey'] as const) {
      const clean = settle(atPar(contract));
      // Three days of storm on a well whose price allowed none (the fake sea's well is on land: share 0).
      const wet = settle(withWeather(contract, 72));
      expect(wet.fee).toBe(clean.fee);
      expect(wet.standby).toBeCloseTo((72 - carry) * rigHour * economy.weather.standbyShare, 0);
      expect(wet.profit).toBeCloseTo(clean.profit - carry * rigHour, 0);
    }
    // Daywork already pays every weather hour, so no clause there.
    expect(settle(withWeather('daywork', 72)).standby).toBe(0);
  });
});

describe('daywork on a heavier mud pick', () => {
  it('is paid to the hours of the operator\u2019s own mud, so a pick nobody mixes earns nothing', () => {
    const well = generateWell(templateById('ossara-03')!, 'mud');
    const choices = { ...defaultChoices(well), contract: 'daywork' as const };
    const plain = makePlan(well, choices);
    const heavy = makePlan(well, { ...choices, mudPpg: [null, ...well.casingPoints.map(() => 16)] });
    expect(heavy.parHours).toBeGreaterThan(plain.parHours * 1.05);
    for (const worked of [plain.parHours * 0.9, plain.parHours * 1.1]) {
      const pay = (plan: typeof plain) => dayworkPay(well, plan, { worked, weatherHours: 0, clean: true });
      expect(pay(heavy)).toEqual(pay(plain));
    }
  });
});
