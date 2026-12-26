// The Arctic rig's wait for the ice road (docs/rules/SEASONS.md, section 4):
// out of season, an Arctic rig with nothing to drill waits, on standby, for
// the road's next opening, and the fleet works meanwhile.

import { describe, expect, it } from 'vitest';
import { afterMoveDay, breakupWait, iceRoadReputation, iceRoadWait, jobBoard, newCareer, playerCanDrill, waitForIceRoad, waitOutBreakup, type Career } from '../../src/game/career';
import { breakupWindow, careerDate, careerDayOf } from '../../src/game/calendar';
import { companyPerDay } from '../../src/game/company';
import { buyFleetRig, sitIn, stackedShare } from '../../src/game/fleet';
import { hireCrew } from '../../src/game/career';
import { RIGS } from '../../src/sim/data';
import seasons from '../../src/data/tuning/seasons.json';
import arctic from '../../src/data/tuning/arctic.json';
import { careerView } from '../../src/ui/careerview';
import { formatter } from '../../src/ui/format';
import { t } from '../../src/data/strings';

function arcticCareer(year: number, month: number, day: number): Career {
  return { ...newCareer('ice'), rank: 'manager', reputation: 100, money: 1_000_000, rig: 'arctic', rigSpent: RIGS.arctic.price, day: careerDayOf({ year, month, day }) };
}

describe('waiting for the ice road', () => {
  it('in summer the Arctic rig has nothing to drill and waits until the road opens', () => {
    const summer = arcticCareer(2, 7, 20);
    expect(jobBoard(summer).filter((o) => playerCanDrill(summer, o))).toEqual([]);
    const wait = iceRoadWait(summer)!;
    expect(wait).not.toBeNull();
    // The next season's first offer day: the forecast opening plus the clamp, in January of year 3.
    const opens = careerDate(summer.day + wait.days);
    expect(opens.year).toBe(3);
    expect(opens.month).toBe(1);
    expect(opens.day).toBe(arctic.seasonOpenDay + arctic.seasonClampDays);
    expect(wait.dollars).toBe(Math.round(wait.days * RIGS.arctic.dayRate * seasons.breakup.standbyShare));
  });

  it('after the wait the board has Frostbank wells for it again, and the standby is paid', () => {
    const summer = arcticCareer(2, 7, 20);
    const change = waitForIceRoad(summer)!;
    expect(change.breakup?.iceRoad).toBe(true);
    expect(change.career.money).toBe(summer.money - change.breakup!.dollars);
    const board = jobBoard(change.career).filter((o) => playerCanDrill(change.career, o));
    expect(board.length).toBeGreaterThan(0);
    expect(iceRoadWait(change.career)).toBeNull();
  });

  it('early in the year, before the opening, it waits only until this year\u2019s opening', () => {
    const wait = iceRoadWait(arcticCareer(3, 1, 1))!;
    expect(wait.days).toBe(arctic.seasonOpenDay + arctic.seasonClampDays - 1);
  });

  it('is nothing with the road open, on any other rig, or on a pad', () => {
    expect(iceRoadWait(arcticCareer(3, 2, 1))).toBeNull();
    expect(iceRoadWait({ ...arcticCareer(2, 7, 20), rig: 'heavy' })).toBeNull();
    expect(iceRoadWait({ ...arcticCareer(2, 7, 20), pad: { templateId: 'x', seed: 's', wells: 2, done: 0 } })).toBeNull();
    expect(waitForIceRoad({ ...arcticCareer(2, 7, 20), rig: 'heavy' })).toBeNull();
  });

  it('is not offered when it is reputation that is too low: the screen names what the wells need instead', () => {
    const low = { ...arcticCareer(3, 2, 5), reputation: 54 };
    expect(iceRoadWait(low)).toBeNull();
    expect(waitForIceRoad(low)).toBeNull();
    const need = iceRoadReputation(low)!;
    expect(need).toBeGreaterThan(54);
    const v = careerView(low, formatter('oilfield'));
    expect(v.breakup?.wait).toBeNull();
    expect(v.breakup?.line).toBe(t('career.iceRoad.reputation', { need: String(need), have: '54' }));
    // One point short of the easiest well, and just enough for it.
    expect(iceRoadReputation({ ...low, reputation: need - 1 })).toBe(need);
    expect(iceRoadReputation({ ...low, reputation: need })).toBeNull();
    expect(iceRoadWait({ ...arcticCareer(2, 7, 20), reputation: need })).not.toBeNull();
  });

  it('the career screen says when the road opens and offers the wait; the change line says it opened', () => {
    const summer = arcticCareer(2, 7, 20);
    const v = careerView(summer, formatter('oilfield'));
    expect(v.breakup?.line).toMatch(/ice road is shut/);
    expect(v.breakup?.wait?.label).toMatch(/^Wait for the ice road/);
    expect(v.breakup?.waited).toBe(t('career.iceRoad.waited'));
    expect(v.empty ?? '').toBe(t('career.board.emptyIceRoad'));
    const change = waitForIceRoad(summer)!;
    expect(careerView(change.career, formatter('oilfield'), change).change).toMatch(/^The ice road is open again/);
  });
});

describe('what a day costs', () => {
  /** With a stacked heavy rig, the yard, a sponsorship, and money owed. */
  const busy = (c: Career): Career => ({ ...(buyFleetRig({ ...c, money: 50_000_000 }, 'heavy') as Career), money: -100_000, company: { ...c.company, yard: true, sponsors: ['rink'] } });

  it('a wait\u2019s button names everything the days cost: the bank goes down by that much', () => {
    const w = breakupWindow('ice', 2);
    const land: Career = { ...arcticCareer(2, 7, 20), rig: 'triple', rigSpent: RIGS.triple.price, day: w.from + 3 };
    for (const [c, wait, go] of [
      [busy(arcticCareer(2, 7, 20)), iceRoadWait, waitForIceRoad],
      [busy(land), breakupWait, waitOutBreakup],
    ] as const) {
      const cost = wait(c)!;
      expect(cost.others).toBeGreaterThan(cost.dollars);
      const button = careerView(c, formatter('oilfield')).breakup!;
      const after = go(c)!.career;
      expect(Math.abs(c.money - after.money - button.wait!.price)).toBeLessThanOrEqual(2);
      expect(button.wait!.label).toContain(formatter('oilfield').money(button.wait!.price));
      expect(button.line).toContain(formatter('oilfield').money(cost.others));
    }
    // With nothing else to pay for, the line says nothing about it.
    expect(iceRoadWait(arcticCareer(2, 7, 20))!.others).toBe(0);
  });

  it('a move to another rig and a new crew are billed for their day like any other', () => {
    const c = busy(arcticCareer(2, 7, 20));
    const [after, moved] = [hireCrew(c, { stars: 3, wageDollarsPerDay: 0 }), sitIn(c, c.fleet[0]!.uid) as Career];
    const share = (rig: 'heavy' | 'arctic', from: Career) => stackedShare(from, rig) * RIGS[rig].dayRate;
    expect(after.day).toBe(c.day + 1);
    expect(c.money - after.money).toBeGreaterThan(share('heavy', c) + companyPerDay(c.company) - 1);
    // Sitting in the heavy rig, it's the Arctic one that is stacked.
    expect(moved.day).toBe(c.day + 1);
    expect(c.money - moved.money).toBeGreaterThan(share('arctic', moved) + companyPerDay(c.company) - 1);
    // Sundog with one rig, no company and money in the bank: a day costs nothing more, as after a well.
    const plain = arcticCareer(2, 7, 20);
    expect(afterMoveDay(plain).money).toBe(plain.money);
  });
});
