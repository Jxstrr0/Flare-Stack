// The career's shared names and a new career's starting point.

import { describe, expect, it } from 'vitest';
import { newCareer, RANKS, UPGRADES } from '../../src/game/career';
import { anyAssist, ASSISTS, NO_ASSISTS } from '../../src/sim/assists';
import { CREW_TASKS, INCIDENT_CAUSES, INCIDENT_KINDS, INCIDENT_WHATS } from '../../src/sim/incidents';
import { hasString } from '../../src/data/strings';

describe('a new career', () => {
  it('starts with $15k, reputation 20, a relief driller on the single (Kelbo, 18 Dec 2026)', () => {
    const c = newCareer();
    expect(c).toMatchObject({ money: 15000, reputation: 20, rank: 'relief', rig: 'single', wellsDrilled: 0 });
    expect(c.safety).toEqual({ nearMisses: 0, recordables: 0, lostTime: 0, lastLostTimeDay: null, cleanStreak: 0, repToWin: 0 });
    expect(newCareer()).not.toBe(c);
  });

  it('names five ranks, the Esker upgrades, six assists and the incident unions', () => {
    expect(RANKS).toHaveLength(5);
    expect(UPGRADES).toContain('heatedFloor');
    expect(ASSISTS).toHaveLength(6);
    expect(anyAssist(NO_ASSISTS)).toBe(false);
    expect(anyAssist({ ...NO_ASSISTS, killCoach: true })).toBe(true);
    expect(INCIDENT_KINDS).toEqual(['nearMiss', 'recordable', 'lostTime']);
    expect(INCIDENT_CAUSES).toContain('ignoredFreezeUp');
    expect(CREW_TASKS).toContain('connection');
  });
});

describe('the shared names', () => {
  it('each have a line in the string table', () => {
    const keys = [
      ...RANKS.map((r) => `career.rank.${r}`),
      ...UPGRADES.flatMap((u) => [`upgrade.${u}.name`, `upgrade.${u}.effect`]),
      ...INCIDENT_KINDS.map((k) => `incident.kind.${k}`),
      ...CREW_TASKS.map((k) => `incident.task.${k}`),
      ...INCIDENT_WHATS.map((k) => `incident.what.${k}`),
      ...INCIDENT_CAUSES.map((k) => `incident.cause.${k}`),
    ];
    for (const key of keys) expect(hasString(key), key).toBe(true);
  });
});

// ------------------------------------------------------------ the rules

import {
  buyKit,
  buyRig,
  canTradeDown,
  rigsFor,
  playerCanDrill,
  daysSinceLostTime,
  finishWell,
  healBack,
  jobBoard,
  kitForOffer,
  workable,
  taperedGain,
  kitPrice,
  lockedTemplates,
  openTemplates,
  pastBankLine,
  promotionProgress,
  rigCost,
  tradeIn,
  wellForOffer,
  type Career,
  contractsFor,
  crewHires,
  hireCrew,
  quitPad,
  takePad,
  type WellResult,
} from '../../src/game/career';
import type { Settlement } from '../../src/game/economy';
import { generateWell, templateById, TEMPLATES } from '../../src/sim/templates';
import { defaultChoices, makePlan, parProfit } from '../../src/sim/plan';
import { checkWell } from '../../src/sim/wellcheck';
import { lullDays } from '../../src/game/calendar';
import { rigWithKit, mudDriftPpgPer1000Ft, bounceFactor, freezeFactor } from '../../src/sim/kit';
import { RIGS } from '../../src/sim/data';
import { careerView } from '../../src/ui/careerview';
import { formatter } from '../../src/ui/format';

function settlement(over: Partial<Settlement> = {}): Settlement {
  return {
    contract: 'daywork',
    outcome: 'handedOver',
    parHours: 10,
    hours: 12,
    standby: 0,
    fee: 60000,
    bonus: 6000, early: 0,
    costs: { rig: 45000, repairs: 0, bits: 0, mud: 0, casing: 0, other: 0, steering: 0 },
    consumablesPaidBy: 'operator',
    profit: 21000,
    reputation: { change: 4, reasons: [{ id: 'cleanWell', change: 4 }] },
    ...over,
  };
}

function result(over: Partial<WellResult> = {}, s: Partial<Settlement> = {}): WellResult {
  return { wellId: 'esker-02~a', settlement: settlement(s), kicksKilledCleanly: 0, nearMisses: 0, recordables: 0, lostTime: 0, assisted: false, ...over };
}

describe('a finished well', () => {
  it('pays a reputation gain in full low down, less near the top, and a loss in full', () => {
    expect(taperedGain(20, 6)).toBe(6);
    expect(taperedGain(60, 6)).toBe(3);
    expect(taperedGain(95, 6)).toBe(2);
    expect(taperedGain(99, 1)).toBe(1);
    expect(taperedGain(90, -15)).toBe(-15);
    const known = { ...newCareer(), reputation: 80 };
    const change = finishWell(known, result({}, { reputation: { change: 6, reasons: [{ id: 'cleanWell', change: 6 }] } }));
    expect(change.reputationChange).toBe(2);
    expect(change.reputationTapered).toBe(4);
    expect(change.career.reputation).toBe(82);
    expect(finishWell(newCareer(), result()).reputationTapered).toBeUndefined();
  });

  it('pays its profit and reputation into the career and logs it', () => {
    const { career, reputationChange, promotedTo, interest } = finishWell(newCareer(), result());
    expect(career.money).toBe(15000 + 21000);
    expect(career.reputation).toBe(24);
    expect(reputationChange).toBe(4);
    expect(interest).toBe(0);
    expect(promotedTo).toBeNull();
    expect(career.wellsDrilled).toBe(1);
    expect(career.wellsTowardPromotion).toBe(1);
    // The well and the rig move, then the lull between jobs (docs/rules/SEASONS.md).
    expect(career.log[0]!.day).toBeCloseTo(12 / 24 + 1);
    expect(career.day).toBeCloseTo(12 / 24 + 1 + lullDays('career', 0));
    expect(career.log).toEqual([
      expect.objectContaining({ wellId: 'esker-02~a', contract: 'daywork', outcome: 'handedOver', profit: 21000, reputationChange: 4 }),
    ]);
  });

  it("records the well's incidents, takes the settlement's reputation, and keeps reputation in 0 to 100", () => {
    const rep = { change: 4 - 3 - 15, reasons: [] };
    const c = finishWell(newCareer(), result({ recordables: 1, lostTime: 1 }, { reputation: rep })).career;
    expect(c.reputation).toBe(20 + 4 - 3 - 15);
    expect(c.safety).toMatchObject({ recordables: 1, lostTime: 1 });
    // Counted from the day the well finished: the lull's days are safe days.
    expect(daysSinceLostTime(c)).toBe(Math.floor(lullDays('career', 0)));
    expect(finishWell({ ...newCareer(), reputation: 5 }, result({}, { reputation: { change: -30, reasons: [] } })).career.reputation).toBe(0);
    expect(finishWell({ ...newCareer(), reputation: 99 }, result()).career.reputation).toBe(100);
  });

  it('records heal: three clean wells in a row win back half of what incidents cost and clear the near misses', () => {
    const hurt = { change: -15 - 3, reasons: [{ id: 'lostTime' as const, change: -15 }, { id: 'recordable' as const, change: -3 }] };
    let c: Career = { ...newCareer(), reputation: 50 };
    c = finishWell(c, result({ recordables: 1, lostTime: 1, nearMisses: 2 }, { reputation: hurt })).career;
    expect(c.safety).toMatchObject({ cleanStreak: 0, repToWin: 18, nearMisses: 2 });
    expect(c.reputation).toBe(32);
    // A lost well with no incident neither counts nor breaks the streak.
    const lost = { outcome: 'lost' as const, reputation: { change: 0, reasons: [] } };
    c = finishWell(c, result()).career;
    c = finishWell(c, result({}, lost)).career;
    const two = finishWell(c, result({ nearMisses: 1 }));
    expect(two.healed).toBeUndefined();
    expect(two.career.safety).toMatchObject({ cleanStreak: 2, nearMisses: 3 });
    const three = finishWell(two.career, result());
    expect(three.healed).toEqual({ reputation: 9, nearMisses: 3 });
    expect(three.career.safety).toMatchObject({ cleanStreak: 0, repToWin: 9, nearMisses: 0, recordables: 1, lostTime: 1 });
    // The well's own +4 (tapered at 40) and the 9 won back.
    expect(three.career.reputation).toBe(two.career.reputation + three.reputationChange + 9);
    // A recordable starts the streak again.
    const again = finishWell(finishWell(three.career, result()).career, result({ recordables: 1 }, { reputation: { change: -3, reasons: [{ id: 'recordable', change: -3 }] } }));
    expect(again.career.safety).toMatchObject({ cleanStreak: 0, repToWin: 12 });
    expect(healBack(again.career.safety)).toBe(6);
  });

  it('promotes a relief driller to driller after 3 wells to TD; a lost-time incident starts the count again', () => {
    let c: Career = newCareer();
    c = finishWell(c, result()).career;
    c = finishWell(c, result({ lostTime: 1 })).career;
    expect(c.wellsTowardPromotion).toBe(0);
    expect(c.rank).toBe('relief');
    c = finishWell(c, result()).career;
    c = finishWell(c, result()).career;
    const last = finishWell(c, result());
    expect(last.promotedTo).toBe('driller');
    expect(last.career.rank).toBe('driller');
    expect(last.career.wellsTowardPromotion).toBe(0);
  });

  it("doesn't count a lost well toward promotion", () => {
    const c = finishWell(newCareer(), result({}, { outcome: 'lost', profit: -50000 })).career;
    expect(c.wellsDrilled).toBe(0);
    expect(c.wellsTowardPromotion).toBe(0);
    expect(c.log[0]?.outcome).toBe('lost');
  });

  it('promotes a driller to Senior driller at 5 wells and reputation 40 (Coldspring Foothills)', () => {
    const c: Career = { ...newCareer(), rank: 'driller', reputation: 50, wellsTowardPromotion: 4 };
    expect(promotionProgress(c)?.rank).toBe('senior');
    const { career, promotedTo } = finishWell(c, result());
    expect(promotedTo).toBe('senior');
    expect(career.rank).toBe('senior');
    expect(career.wellsTowardPromotion).toBe(0);
    // Under the reputation line, the wells alone don't do it.
    expect(finishWell({ ...c, reputation: 30 }, result()).promotedTo).toBeNull();
  });

  it('promotes a Senior driller to Toolpush on 7 wells, reputation 70 and a clean kill, then to Rig manager, the top', () => {
    const c: Career = { ...newCareer(), rank: 'senior', reputation: 70, wellsTowardPromotion: 6, kicksKilledCleanly: 1 };
    expect(finishWell({ ...c, reputation: 60 }, result()).promotedTo).toBeNull();
    expect(finishWell({ ...c, kicksKilledCleanly: 0 }, result()).promotedTo).toBeNull();
    expect(finishWell(c, result()).promotedTo).toBe('toolpush');
    // Rig manager came with milestone 11, and nothing is above it.
    const push: Career = { ...c, rank: 'toolpush', reputation: 95, wellsTowardPromotion: 20 };
    expect(finishWell(push, result()).promotedTo).toBe('manager');
    const top: Career = { ...push, rank: 'manager' };
    expect(promotionProgress(top)).toBeNull();
    expect(finishWell(top, result()).promotedTo).toBeNull();
  });

  it('keeps a Toolpush on daywork and footage: turnkey waits for Rig manager', () => {
    expect(contractsFor('toolpush')).toEqual(['daywork', 'footage']);
  });

  it('charges bank line interest on what Sundog owed going in', () => {
    const { interest, career } = finishWell({ ...newCareer(), money: -100000 }, result());
    // 1.5 days at 0.05% a day on $100k.
    expect(interest).toBe(75);
    expect(career.money).toBe(-100000 + 21000 - 75);
  });
});

describe('the job board', () => {
  it('offers a relief driller daywork on single-rig wells their reputation opens, the same after a reload', () => {
    const c = newCareer('test');
    const board = jobBoard(c);
    expect(board).toHaveLength(3);
    expect(new Set(board.map((o) => o.templateId)).size).toBe(3);
    for (const o of board) expect(o.contracts).toEqual(['daywork']);
    expect(openTemplates(c).map((t) => t.id).sort()).toEqual(['esker-01', 'esker-02', 'esker-08']);
    expect(jobBoard(newCareer('test'))).toEqual(board);
    expect(lockedTemplates(c).find((l) => l.templateId === 'esker-06')?.needs).toEqual({ rig: 'double', reputation: 36 });
  });

  it('offers a driller footage too, and the double opens the deep and helium wells and the shallow pads', () => {
    const c: Career = { ...newCareer('d'), rank: 'driller', reputation: 50, rig: 'double', rigSpent: RIGS.double.price };
    expect(openTemplates(c, 'esker')).toHaveLength(11);
    for (const o of jobBoard(c)) expect(o.contracts).toEqual(['daywork', 'footage']);
    // Fireweed's shallow pads are the double's; the long laterals still wait for the triple.
    expect(openTemplates({ ...c, reputation: 60 }, 'fireweed').map((t) => t.id)).toEqual(['fireweed-09', 'fireweed-10', 'fireweed-11']);
    expect(openTemplates({ ...c, reputation: 60, rig: 'single' }, 'fireweed')).toEqual([]);
    // A double in Fireweed doesn't stop the operators lending a triple for Coldspring.
    expect(jobBoard({ ...c, wellsDrilled: 7 }).some((o) => o.loan === 'triple')).toBe(true);
  });

  it("pays the double's own wells well over the single's best (what the double is for)", () => {
    const parPay = (id: string, rig: 'single' | 'double'): number => {
      const profits = [0, 1, 2, 3, 4, 5].map((i) => {
        const well = { ...generateWell(templateById(id)!, `pay${i}`), rig };
        return parProfit(well, makePlan(well, { ...defaultChoices(well), contract: 'footage' }));
      });
      return profits.reduce((a, b) => a + b, 0) / profits.length;
    };
    const best = Math.max(parPay('esker-04', 'single'), parPay('esker-05', 'single'));
    for (const id of ['fireweed-10', 'fireweed-11']) expect(parPay(id, 'double'), id).toBeGreaterThan(1.5 * best);
  });

  it('offers only cheap daywork past the bank line', () => {
    const c: Career = { ...newCareer('b'), rank: 'driller', reputation: 60, money: -600000 };
    expect(pastBankLine(c)).toBe(true);
    for (const o of jobBoard(c)) {
      expect(['esker-01', 'esker-02', 'esker-08']).toContain(o.templateId);
      expect(o.contracts).toEqual(['daywork']);
    }
  });

  it("makes a checked well on Sundog's own rig, offered on the offer's contracts", () => {
    const double: Career = { ...newCareer('w'), rank: 'driller', reputation: 60, rig: 'double', rigSpent: RIGS.double.price };
    for (const t of TEMPLATES.esker ?? []) {
      for (let i = 0; i < 10; i++) {
        const well = wellForOffer(double, { templateId: t.id, wellSeed: `s${i}`, contracts: ['daywork'] });
        expect(well.rig).toBe('double');
        expect(well.contracts).toEqual(['daywork']);
        expect(checkWell(well)).toEqual([]);
      }
    }
  });
});

describe('a job board that moves on', () => {
  /** A career that has drilled these templates, in order. */
  const drilled = (over: Partial<Career>, ids: string[]): Career => {
    const base = finishWell({ ...newCareer('v') }, result({ wellId: 'esker-01~x' })).career;
    const one = base.log[0]!;
    return { ...newCareer('v'), rank: 'senior', reputation: 70, ...over, wellsDrilled: ids.length, log: ids.map((id, i) => ({ ...one, wellId: `${id}~${i}` })) };
  };
  const triple = { rig: 'triple' as const, rigSpent: RIGS.triple.price };
  const ids = (c: Career): string[] => jobBoard(c).map((o) => o.templateId);

  it('never offers the same type three times running, on any date', () => {
    for (let day = 0; day < 360; day += 10) {
      const c = drilled({ day }, ['esker-02', 'esker-04', 'esker-04']);
      const board = ids(c).filter((id) => id !== 'coldspring-01');
      if (board.length > 1) expect(board, `day ${day}`).not.toContain('esker-04');
    }
  });

  it('always has a well for the rig, even if every type it could drill was just drilled', () => {
    // Past the bank line only three cheap types are left, and breakup is the only empty board.
    for (const money of [100_000, -600_000]) {
      for (const reputation of [0, 20, 40, 70]) {
        for (const rig of ['single', 'double', 'triple', 'heavy'] as const) {
          for (let day = 0; day < 360; day += 15) {
            const c = drilled({ money, reputation, rig, day }, ['esker-01', 'esker-01']);
            if (openTemplates(c).some((t) => workable(c, t))) expect(jobBoard(c).some((o) => playerCanDrill(c, o)), `${rig} ${reputation} ${day}`).toBe(true);
          }
        }
      }
    }
  });

  it('drops single-rig wells for a triple, and always has a well of its own kind', () => {
    for (let day = 0; day < 360; day += 10) {
      for (const reputation of [40, 50, 70]) {
        const c = drilled({ ...triple, reputation, day }, ['esker-06', 'esker-06']);
        const own = openTemplates(c).filter((t) => t.rig === 'triple' && workable(c, t));
        const board = ids(c).map((id) => templateById(id)!);
        if (own.length > 0) expect(board.some((t) => t.rig === 'triple')).toBe(true);
        if (openTemplates(c).filter((t) => t.rig !== 'single' && workable(c, t)).length > 3) expect(board.some((t) => t.rig === 'single')).toBe(false);
      }
    }
  });

  it('lends a triple for one Coldspring well after seven wells, and again every third well', () => {
    const seven = ['esker-01', 'esker-02', 'esker-03', 'esker-04', 'esker-05', 'esker-08', 'esker-09'];
    const loanOn = (c: Career) => jobBoard(c).find((o) => o.loan);
    const c = drilled({ reputation: 45 }, seven);
    const offer = loanOn(c)!;
    expect(offer.templateId).toMatch(/^coldspring-0[12]$/);
    expect(offer).toMatchObject({ contracts: ['daywork'], loan: 'triple' });
    expect(playerCanDrill(c, offer)).toBe(true);
    const well = wellForOffer(c, offer);
    expect(well).toMatchObject({ rig: 'triple', loan: true });
    expect(checkWell(well)).toEqual([]);
    // The loaned rig brings its own kit; only kit that travels comes from Sundog's rig.
    const kit = kitForOffer({ ...c, upgrades: [{ id: 'ironRoughneck', secondHand: false }] }, offer).map((u) => u.id);
    expect(kit).toContain('autodriller');
    expect(kit).not.toContain('ironRoughneck');
    // Not before, not for a relief driller, not owing past the bank line, and not on a triple.
    expect(loanOn(drilled({ reputation: 45 }, seven.slice(1)))).toBeUndefined();
    expect(loanOn({ ...c, rank: 'relief' })).toBeUndefined();
    expect(loanOn({ ...c, money: -600_000 })).toBeUndefined();
    expect(loanOn({ ...c, ...triple })).toBeUndefined();
    // After one, two wells on Sundog's own rig, then another type; it waits there until it's taken.
    const after = (more: string[]) => loanOn(drilled({ reputation: 45 }, [...seven, 'coldspring-01', ...more]));
    expect(after([])).toBeUndefined();
    expect(after(['esker-04'])).toBeUndefined();
    expect(after(['esker-04', 'esker-02'])?.templateId).toBe('coldspring-02');
    expect(after(['esker-04', 'esker-02', 'esker-05'])?.loan).toBe('triple');
  });
});

describe('pads', () => {
  const senior = (): Career => ({ ...newCareer('pad'), rank: 'senior', reputation: 60, rig: 'triple', rigSpent: RIGS.triple.price, money: 500000 });

  it('offers Fireweed wells as pads of 2 to 4, and the pad is the whole board until it is done', () => {
    const c = senior();
    const pads = [0, 1, 2, 3, 4, 5, 6, 7].flatMap((n) => jobBoard({ ...c, seed: `pad${n}` }, 'fireweed'));
    expect(pads.length).toBeGreaterThan(0);
    for (const o of pads) {
      expect(o.pad?.well).toBe(1);
      expect(o.pad!.wells).toBeGreaterThanOrEqual(2);
      expect(o.pad!.wells).toBeLessThanOrEqual(4);
      expect(o.wellSeed).toBe(`${o.pad!.seed}-1`);
    }
    // Esker and Coldspring wells stay single wells.
    for (const o of jobBoard(c, 'coldspring')) expect(o.pad).toBeUndefined();
    const offer = pads[0]!;
    const onPad = takePad(c, offer);
    expect(onPad.pad).toEqual({ templateId: offer.templateId, seed: offer.pad!.seed, wells: offer.pad!.wells, done: 0 });
    expect(jobBoard(onPad)).toEqual([{ ...offer }]);
    // Taking it again changes nothing; a single well never starts a pad.
    expect(takePad(onPad, offer)).toBe(onPad);
    expect(takePad(c, { templateId: 'esker-01', wellSeed: 'x', contracts: ['daywork'] }).pad).toBeNull();
  });

  it('walks between pad wells, pays the bonus from the second well, and ends with the last', () => {
    const start = takePad(senior(), { templateId: 'fireweed-01', wellSeed: 'p-1', contracts: ['daywork'], pad: { seed: 'p', wells: 2, well: 1 } });
    const first = finishWell(start, result({ wellId: 'fireweed-01~p-1' }));
    expect(first.walking).toBe(true);
    expect(first.padBonus).toBe(0);
    expect(first.career.pad?.done).toBe(1);
    // The walk over, then the crew's short days off between pad wells.
    expect(first.lull).toBe(lullDays(start.seed, start.log.length, true));
    expect(first.career.day - start.day).toBeCloseTo(12 / 24 + 3 / 24 + first.lull!);
    expect(first.career.log.at(-1)?.pad).toEqual({ well: 1, wells: 2 });
    const next = jobBoard(first.career);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ templateId: 'fireweed-01', wellSeed: 'p-2', pad: { seed: 'p', wells: 2, well: 2 } });
    const second = finishWell(first.career, result({ wellId: 'fireweed-01~p-2' }));
    expect(second.walking).toBe(false);
    expect(second.padBonus).toBe(30000);
    expect(second.career.money).toBe(first.career.money + 21000 + 30000);
    expect(second.career.pad).toBeNull();
    // The pad's last well: the rig moves off, then the full lull.
    expect(second.career.day - first.career.day).toBeCloseTo(12 / 24 + 1 + lullDays(first.career.seed, first.career.log.length));
  });

  it('ends the pad on a lost well, and walking away costs reputation', () => {
    const start = takePad(senior(), { templateId: 'fireweed-01', wellSeed: 'p-1', contracts: ['daywork'], pad: { seed: 'p', wells: 3, well: 1 } });
    const lost = finishWell(start, result({}, { outcome: 'lost' }));
    expect(lost.career.pad).toBeNull();
    expect(lost.walking).toBe(false);
    const quit = quitPad(start);
    expect(quit.pad).toBeNull();
    expect(quit.reputation).toBe(start.reputation - 5);
    expect(quitPad(quit)).toBe(quit);
  });
});

describe('the shop', () => {
  it('sells upgrades new or second-hand at 60%, with money on hand only', () => {
    expect(kitPrice('pvt', false)).toBe(40000);
    expect(kitPrice('pvt', true)).toBe(24000);
    const c = buyKit({ ...newCareer(), money: 250000 }, 'pvt', true) as Career;
    expect(c.money).toBe(250000 - 24000);
    expect(c.upgrades).toEqual([{ id: 'pvt', secondHand: true }]);
    expect(buyKit(c, 'pvt', true)).toBe('owned');
    const fresh = buyKit(c, 'pvt', false) as Career;
    expect(fresh.upgrades).toEqual([{ id: 'pvt', secondHand: false }]);
    expect(buyKit(fresh, 'pvt', false)).toBe('owned');
    expect(buyKit({ ...newCareer(), money: 100000 }, 'extraPump', false)).toBe('money');
    expect(buyKit({ ...newCareer(), money: -1 }, 'pvt', true)).toBe('money');
  });

  it('trades the rig in for half of what was spent on it; rig kit goes with it, the rest travels', () => {
    let c: Career = { ...newCareer(), money: 900000 };
    c = buyKit(c, 'pvt', false) as Career;
    c = buyKit(c, 'ironRoughneck', false) as Career;
    expect(c.rigSpent).toBe(RIGS.single.price + 120000);
    expect(buyRig(c, 'double')).toBe('rank');
    c = { ...c, rank: 'driller' };
    expect(tradeIn(c)).toBe(210000);
    expect(rigCost(c, 'double')).toBe(600000 - 210000);
    const moved = buyRig(c, 'double') as Career;
    expect(moved.rig).toBe('double');
    expect(moved.money).toBe(c.money - 390000);
    expect(moved.upgrades).toEqual([{ id: 'pvt', secondHand: false }]);
    expect(moved.rigSpent).toBe(600000);
    expect(buyRig(moved, 'double')).toBe('sameRig');
    expect(buyRig({ ...c, money: 0 }, 'double')).toBe('money');
  });

  it('trades down at any balance and pays out what is left of the trade-in', () => {
    const semi: Career = { ...newCareer(), rank: 'manager', rig: 'semi', rigSpent: RIGS.semi.price, money: -4000000 };
    expect(rigCost(semi, 'heavy')).toBe(3200000 - 9000000);
    const heavy = buyRig(semi, 'heavy') as Career;
    expect(heavy.money).toBe(1800000);
    expect(heavy.rigSpent).toBe(RIGS.heavy.price);
    // A move that costs something still needs the money on hand.
    expect(buyRig({ ...semi, rig: 'heavy', rigSpent: RIGS.heavy.price }, 'triple')).toMatchObject({ money: -3600000 });
    expect(buyRig({ ...semi, rig: 'triple', rigSpent: RIGS.triple.price }, 'heavy')).toBe('money');
    // The rig list says what Sundog is paid, and lets it go ahead in debt.
    const offer = careerView(semi, formatter('oilfield')).shop.rigs.find((r) => r.rig === 'heavy')!;
    expect(offer.facts).toContain('Sundog is paid $5,800,000');
    expect(offer.buy?.affordable).toBe(true);
    // Trading down and back up never makes money.
    const back = buyRig({ ...heavy, money: 20000000 }, 'semi') as Career;
    expect(back.money).toBeLessThan(20000000 - RIGS.heavy.price);
  });

  it('always leaves a way on: every rig, at every reputation and debt, has a well or a free trade down to one', () => {
    for (const rig of rigsFor('manager')) {
      for (const reputation of [0, 20, 40, 60, 95]) {
        for (const money of [-20000000, -4000000, -800000, -400000, -1]) {
          const c: Career = { ...newCareer(), rank: 'manager', rig, rigSpent: RIGS[rig].price, reputation, money };
          const at = `${rig}, reputation ${reputation}, ${money}`;
          if (jobBoard(c).some((o) => playerCanDrill(c, o))) continue;
          expect(canTradeDown(c), at).toBe(true);
          const ways = (rigsFor('manager')).map((r) => buyRig(c, r)).filter((x): x is Career => typeof x === 'object');
          expect(ways.some((x) => jobBoard(x).some((o) => playerCanDrill(x, o))), at).toBe(true);
        }
      }
    }
  });

  it('sells the triple from Senior driller, with its own autodriller', () => {
    const c: Career = {
      ...newCareer(),
      rank: 'driller',
      rig: 'double',
      rigSpent: 600000,
      money: 2000000,
      upgrades: [
        { id: 'pvt', secondHand: false },
        { id: 'autodriller', secondHand: true },
      ],
    };
    expect(buyRig(c, 'triple')).toBe('rank');
    const senior = { ...c, rank: 'senior' as const };
    expect(rigCost(senior, 'triple')).toBe(RIGS.triple.price - 300000);
    const moved = buyRig(senior, 'triple') as Career;
    expect(moved.rig).toBe('triple');
    // The second-hand autodriller stays with the double; the triple's own is new.
    expect(moved.upgrades).toEqual([
      { id: 'pvt', secondHand: false },
      { id: 'autodriller', secondHand: false },
    ]);
    expect(buyKit(moved, 'autodriller', false)).toBe('owned');
  });
});

describe('what kit changes', () => {
  it('halves connections, raises the pumps, slows mud creep, bit bounce and freeze-ups', () => {
    const none = rigWithKit('single', []);
    expect(none).toBe(RIGS.single);
    const kit = rigWithKit('single', [
      { id: 'ironRoughneck', secondHand: true },
      { id: 'extraPump', secondHand: false },
    ]);
    expect(kit.connectionMinutes).toBe(2);
    expect(kit.gpm[1]).toBe(Math.round(RIGS.single.gpm[1] * 1.5));
    expect(mudDriftPpgPer1000Ft([], 0.08)).toBe(0.08);
    expect(mudDriftPpgPer1000Ft([{ id: 'shakers', secondHand: false }], 0.08)).toBe(0.03);
    expect(bounceFactor([{ id: 'autodriller', secondHand: false }])).toBe(0.5);
    expect(freezeFactor([{ id: 'heatedFloor', secondHand: false }])).toBe(0.5);
  });
});

describe("the crew's stars", () => {
  it('play as 3 until Toolpush, who picks the crew', async () => {
    const { crewStarsFor } = await import('../../src/game/career');
    const c: Career = { ...newCareer('stars'), crew: { stars: 5, cleanWells: 0 } };
    expect(crewStarsFor({ ...c, rank: 'senior' })).toBe(3);
    expect(crewStarsFor({ ...c, rank: 'toolpush' })).toBe(5);
  });
});

describe('a Toolpush\'s crew', () => {
  const toolpush = (stars = 3, cleanWells = 0): Career => ({ ...newCareer('tp'), rank: 'toolpush', reputation: 75, crew: { stars, cleanWells } });

  it('gains a star after 5 clean wells together, up to 5', () => {
    let c = toolpush(3, 0);
    for (let i = 0; i < 4; i++) {
      const ch = finishWell(c, result());
      expect(ch.crewStar).toBe(0);
      c = ch.career;
    }
    expect(c.crew).toEqual({ stars: 3, cleanWells: 4 });
    const up = finishWell(c, result());
    expect(up.crewStar).toBe(1);
    expect(up.career.crew).toEqual({ stars: 4, cleanWells: 0 });
    expect(finishWell(toolpush(5, 4), result()).career.crew).toEqual({ stars: 5, cleanWells: 5 });
  });

  it('starts the count again on a recordable or a lost well, and loses a star at a lost-time incident', () => {
    expect(finishWell(toolpush(3, 4), result({ recordables: 1 })).career.crew).toEqual({ stars: 3, cleanWells: 0 });
    expect(finishWell(toolpush(3, 4), result({}, { outcome: 'lost' })).career.crew).toEqual({ stars: 3, cleanWells: 0 });
    const down = finishWell(toolpush(4, 2), result({ lostTime: 1 }));
    expect(down.crewStar).toBe(-1);
    expect(down.career.crew).toEqual({ stars: 3, cleanWells: 0 });
    expect(finishWell(toolpush(1, 2), result({ lostTime: 1 })).career.crew.stars).toBe(1);
  });

  it("doesn't learn before Toolpush: Sundog's crew stays as it is", () => {
    const senior: Career = { ...toolpush(3, 4), rank: 'senior' };
    const ch = finishWell(senior, result());
    expect(ch.crewStar).toBe(0);
    expect(ch.career.crew).toEqual({ stars: 3, cleanWells: 4 });
  });

  it('offers 3 crews for hire from Toolpush, the same after a reload, new after a well; hiring takes the move day', () => {
    expect(crewHires({ ...toolpush(), rank: 'senior' })).toEqual([]);
    const hires = crewHires(toolpush());
    expect(hires).toHaveLength(3);
    for (const h of hires) {
      expect(h.stars).toBeGreaterThanOrEqual(1);
      expect(h.stars).toBeLessThanOrEqual(5);
      expect(h.wageDollarsPerDay).toBe(h.stars >= 3 ? (h.stars - 3) * 1500 : (h.stars - 3) * 1000);
    }
    expect(crewHires(toolpush())).toEqual(hires);
    const hired = hireCrew(toolpush(3, 4), { stars: 5, wageDollarsPerDay: 3000 });
    expect(hired.crew).toEqual({ stars: 5, cleanWells: 0, voices: 1 });
    expect(hired.day).toBe(1);
  });
});

describe('the jackup moves and waits to jack up (docs/rules/GREYBANKS.md, section 4)', () => {
  it('charges half the day rate for each day of the wait, the same on a replay, and nothing on land', async () => {
    const { jackupMoveWait } = await import('../../src/game/career');
    const { generateWell, templateById } = await import('../../src/sim/templates');
    const { useSavedWell, forgetSavedWells, RIGS } = await import('../../src/sim/data');
    const winter = { ...generateWell(templateById('greybanks-01')!, 'move'), start: { month: 1, day: 5, minute: 360 } };
    useSavedWell(winter);
    const a = jackupMoveWait('jackup', winter.id);
    expect(a).toEqual(jackupMoveWait('jackup', winter.id));
    expect(a.dollars).toBe(Math.round((a.hours / 24) * RIGS.jackup.dayRate * 0.5));
    expect(jackupMoveWait('triple', winter.id)).toEqual({ hours: 0, dollars: 0 });
    expect(jackupMoveWait('single', 'practice')).toEqual({ hours: 0, dollars: 0 });
    forgetSavedWells();
  });
});
