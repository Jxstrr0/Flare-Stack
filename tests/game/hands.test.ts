// Crew personalities (docs/rules/CREW.md): trust moves with the record,
// reads as a word, and low trust after a bad well can lose a hand.

import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/hands.json';
import type { CareerWell } from '../../src/game/career';
import { afterWell, cleanHands, firstHands, handVoices, HAND_LINES, lastWellFor, lineFor, ROLES, type LastWell, traitWorks, trustChange, trustWord, type WellForHands } from '../../src/game/hands';
import { hasString } from '../../src/data/strings';

const clean: WellForHands = { handedOver: true, kicksKilledCleanly: 1, nearMisses: 1, recordables: [], lostTime: [], h2sExposures: 0 };
const lost: WellForHands = { ...clean, handedOver: false, kicksKilledCleanly: 0 };

describe('crew personalities', () => {
  it('starts with the four named hands, each with a name and a trait line', () => {
    const h = firstHands();
    expect(h.crew.map((x) => x.name)).toEqual(['gord', 'noor', 'shay', 'mitch']);
    for (const x of h.crew) {
      expect(hasString(`hand.${x.name}`)).toBe(true);
      expect(hasString(`hand.trait.${x.trait}`)).toBe(true);
      expect(x.trust).toBe(tuning.start);
    }
  });

  it('takes about a season of quiet clean wells to earn a hand\u2019s trust', () => {
    const quiet: WellForHands = { ...clean, kicksKilledCleanly: 0, nearMisses: 0 };
    let h = firstHands();
    let wells = 0;
    while (trustWord(h.crew[0]!.trust) !== 'trusts') {
      h = afterWell(h, quiet, 'trust', wells, wells * 12).hands;
      wells += 1;
    }
    expect(wells).toBeGreaterThanOrEqual(10);
    expect(wells).toBeLessThanOrEqual(16);
  });

  it('builds trust on clean wells and loses it on incidents, more for the hand hurt', () => {
    const [gord, , shay, mitch] = firstHands().crew;
    expect(trustChange(mitch!, clean)).toBe(tuning.trust.cleanWell + tuning.trust.kickKilled);
    const hurt: WellForHands = { ...clean, kicksKilledCleanly: 0, recordables: ['connection'] };
    expect(trustChange(mitch!, hurt)).toBe(tuning.trust.recordable + tuning.trust.recordableOwn);
    expect(trustChange(gord!, hurt)).toBe(tuning.trust.recordable);
    expect(trustChange(shay!, { ...lost, lostTime: ['tripStand'] })).toBe(tuning.trust.wellLost + tuning.trust.lostTime + tuning.trust.lostTimeOwn);
  });

  it('reads trust as a word and turns traits on at 60 (keen always)', () => {
    expect(trustWord(10)).toBe('wary');
    expect(trustWord(50)).toBe('steady');
    expect(trustWord(80)).toBe('trusts');
    const [gord, , , mitch] = firstHands().crew;
    expect(traitWorks(gord!)).toBe(false);
    expect(traitWorks({ ...gord!, trust: 60 })).toBe(true);
    expect(traitWorks(mitch!)).toBe(true);
  });

  it('says something about the last well, in each role\u2019s own words', () => {
    const kinds = (Object.keys(HAND_LINES) as LastWell[]).flatMap((k) => (k === 'clean' ? ['clean.wary', 'clean.steady', 'clean.trusts'] : [k]).map((key) => [key, HAND_LINES[k]] as const));
    for (const role of ROLES) for (const [key, n] of kinds) for (let i = 1; i <= n; i++) expect(hasString(`hand.say.${role}.${key}.${i}`), `${role} ${key} ${i}`).toBe(true);

    const well = (over: Partial<CareerWell>): CareerWell => ({ wellId: 'esker-01~a', contract: 'daywork', outcome: 'handedOver', profit: 1000, reputationChange: 4, recordables: 0, lostTime: 0, assisted: false, day: 5, ...over });
    expect(lastWellFor([])).toBe('first');
    expect(lastWellFor([well({})])).toBe('clean');
    expect(lastWellFor([well({ kicksKilled: 1 })])).toBe('kick');
    expect(lastWellFor([well({ kicksKilled: 1, recordables: 1 })])).toBe('hurt');
    expect(lastWellFor([well({ profit: -5 })])).toBe('broke');
    expect(lastWellFor([well({ wellId: 'legend-esker~a' })])).toBe('legend');
    // A fleet rig's lost well isn't this crew's.
    expect(lastWellFor([well({}), well({ outcome: 'lost', offScreen: { uid: 2, rig: 'double' } })])).toBe('clean');

    // The whole crew has a different thing to say, and a hand's line moves on well by well.
    const crew = firstHands().crew;
    expect(new Set(crew.map((h) => lineFor(h, [well({})]))).size).toBe(4);
    expect(lineFor(crew[0]!, [well({})])).not.toBe(lineFor(crew[0]!, [well({}), well({})]));
  });

  it('never loses a hand on a good well, and never the toolpush', () => {
    let hands = firstHands();
    hands = { ...hands, crew: hands.crew.map((h) => ({ ...h, trust: 0 })) };
    expect(afterWell(hands, clean, 's', 1, 10).quit).toEqual([]);
    for (let i = 0; i < 40; i++) {
      const out = afterWell(hands, lost, 's', i, 10);
      expect(out.quit.some((q) => q.role === 'toolpush')).toBe(false);
    }
  });

  it('lets a wary hand quit after a lost well about half the time, with a new hand in their place', () => {
    const low = { ...firstHands(), crew: firstHands().crew.map((h) => ({ ...h, trust: 0 })) };
    let quits = 0;
    for (let i = 0; i < 100; i++) {
      const out = afterWell(low, lost, 'q', i, 30);
      for (const q of out.quit) {
        quits++;
        const fresh = out.hands.crew.find((h) => h.role === q.role)!;
        expect(fresh.name).toBe(q.replacedBy);
        expect(fresh.trait).toBeNull();
        expect(fresh.trust).toBe(tuning.newStart);
        expect(hasString(`hand.${fresh.name}`)).toBe(true);
        expect(out.hands.movedOn).toContainEqual({ role: q.role, name: q.name, day: 30 });
      }
    }
    // Three hands can quit, each at 50%: about 150 in 100 wells.
    expect(quits).toBeGreaterThan(110);
    expect(quits).toBeLessThan(190);
    expect(afterWell(low, lost, 'q', 7, 30)).toEqual(afterWell(low, lost, 'q', 7, 30));
  });

  it('reads junk in a save as the four named hands', () => {
    expect(cleanHands(null)).toEqual(firstHands());
    expect(cleanHands({ crew: [1, 2] })).toEqual(firstHands());
    const h = firstHands();
    expect(cleanHands(JSON.parse(JSON.stringify(h)))).toEqual(h);
  });
});

describe("the hands' voices (docs/VOICES.md, crews)", () => {
  it("speaks with the crew's voices, and a new hand never sounds like the one they replaced", () => {
    const hands = firstHands();
    expect(handVoices(0, hands)).toEqual({ toolpush: 0, mudLogger: 0, derrickhand: 0, floorhand: 0 });
    expect(handVoices(2, hands)).toEqual({ toolpush: 2, mudLogger: 2, derrickhand: 2, floorhand: 2 });
    const one = { ...hands, movedOn: [{ role: 'mudLogger' as const, name: 'noor', day: 9 }] };
    expect(handVoices(0, one).mudLogger).toBe(1);
    expect(handVoices(2, one).mudLogger).toBe(0);
    const two = { ...one, movedOn: [...one.movedOn, { role: 'mudLogger' as const, name: 'priya', day: 20 }] };
    expect(handVoices(0, two).mudLogger).toBe(2);
    expect(handVoices(0, two).floorhand).toBe(0);
  });
});

