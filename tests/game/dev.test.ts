// Dev mode (src/ui/dev.ts, src/game/career.ts): boosts add to the career and
// mark it; Unlock all opens every gate without changing the real progress.

import { describe, expect, it } from 'vitest';
import { buyRig, devBoost, devUnlockAll, legendBoard, lockedTemplates, newCareer, rankOf, reputationOf } from '../../src/game/career';
import { buyFleetRig } from '../../src/game/fleet';
import { careerStamp } from '../../src/game/passport';

describe('dev mode', () => {
  it('adds money and reputation, keeps reputation to 100, and marks the career', () => {
    const c = newCareer('dev');
    expect(c.dev).toBeUndefined();
    const boosted = devBoost(c, { money: 10_000, reputation: 10 });
    expect(boosted.money).toBe(c.money + 10_000);
    expect(boosted.reputation).toBe(c.reputation + 10);
    expect(boosted.dev).toEqual({ unlockAll: false });
    expect(devBoost(boosted, { reputation: 500 }).reputation).toBe(100);
  });

  it('Unlock all opens the gates and turning it off puts the real career back', () => {
    const c = newCareer('dev');
    expect(buyRig({ ...c, money: 1e9 }, 'semi')).toBe('rank');
    expect(legendBoard(c)).toEqual([]);
    const on = devUnlockAll({ ...c, money: 1e9 }, true);
    expect(rankOf(on)).toBe('manager');
    expect(reputationOf(on)).toBe(100);
    expect(on.rank).toBe('relief');
    expect(on.reputation).toBe(c.reputation);
    expect(typeof buyRig(on, 'semi')).toBe('object');
    expect(typeof buyFleetRig(on, 'double')).toBe('object');
    expect(legendBoard(on).length).toBeGreaterThan(0);
    expect(lockedTemplates(on).every((l) => l.needs.reputation === undefined)).toBe(true);
    const off = devUnlockAll(on, false);
    expect(rankOf(off)).toBe('relief');
    expect(reputationOf(off)).toBe(c.reputation);
    expect(off.dev).toEqual({ unlockAll: false });
  });

  it('a dev career sends no Passport stamp', () => {
    const c = { ...newCareer('dev'), wellsDrilled: 3 };
    expect(careerStamp(c, '1.0.0.0')).not.toBeNull();
    expect(careerStamp(devBoost(c, { money: 1 }), '1.0.0.0')).toBeNull();
  });
});
