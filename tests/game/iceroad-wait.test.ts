// The Arctic rig's wait for the ice road (docs/rules/SEASONS.md, section 4):
// out of season, an Arctic rig with nothing to drill waits, on standby, for
// the road's next opening, and the fleet works meanwhile.

import { describe, expect, it } from 'vitest';
import { iceRoadWait, jobBoard, newCareer, playerCanDrill, waitForIceRoad, type Career } from '../../src/game/career';
import { careerDate, careerDayOf } from '../../src/game/calendar';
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
