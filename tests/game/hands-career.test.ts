// The named hands in the career (docs/rules/CREW.md): trust moves after every
// well, a wary hand may quit after a bad one, the traits that are working go
// on the tour, and the career and plan screens say who the hands are.

import { describe, expect, it } from 'vitest';
import hands from '../../src/data/tuning/hands.json';
import crewTuning from '../../src/data/tuning/crew.json';
import { finishWell, jobBoard, newCareer, type Career, type WellResult } from '../../src/game/career';
import type { Settlement } from '../../src/game/economy';
import { firstHands, wellForHands, workingTraits, type Hands } from '../../src/game/hands';
import { startCareer, newTour, takeOffer, spud } from '../../src/game/session';
import { defaultChoices } from '../../src/sim/plan';
import { feelBitFactor, keenConnectionFactor, keenNearMissFactor, sharpReadFactor, steadyCallFactor } from '../../src/sim/crewskill';
import { createTour, getWell, rigOf } from '../../src/sim/tour';
import { careerView } from '../../src/ui/careerview';
import { handHello } from '../../src/ui/planview';
import { formatter } from '../../src/ui/format';
import type { Incident } from '../../src/sim/incidents';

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

const incident = (kind: Incident['kind'], task: Incident['task'], what: Incident['what'] = 'pinchedHand'): Pick<Incident, 'kind' | 'task' | 'what'> => ({ kind, task, what });

/** Every hand at the same trust. */
function allAt(trust: number): Hands {
  const h = firstHands();
  return { ...h, crew: h.crew.map((x) => ({ ...x, trust })) };
}

const trustOf = (career: Career, role: string): number => career.hands.crew.find((h) => h.role === role)!.trust;

describe('trust after a career well', () => {
  it('goes up for a clean well and each kick killed cleanly', () => {
    const { career } = finishWell(newCareer('hands'), result({ kicksKilledCleanly: 1 }));
    for (const h of career.hands.crew) expect(h.trust, h.name).toBe(hands.start + hands.trust.cleanWell + hands.trust.kickKilled);
  });

  it('costs the hand whose task it was more, from the tour\u2019s incidents', () => {
    const { career } = finishWell(newCareer('hands'), result({ recordables: 1, incidents: [incident('recordable', 'tripStand')] }));
    expect(trustOf(career, 'derrickhand')).toBe(hands.start + hands.trust.recordable + hands.trust.recordableOwn);
    expect(trustOf(career, 'floorhand')).toBe(hands.start + hands.trust.recordable);
  });

  it('counts an H2S exposure once, as an exposure', () => {
    const seen = wellForHands(true, false, 0, [incident('recordable', 'sourGas', 'gasExposure'), incident('nearMiss', 'connection')]);
    expect(seen).toMatchObject({ recordables: [], h2sExposures: 1, nearMisses: 1 });
    const { career } = finishWell(newCareer('hands'), result({ recordables: 1, incidents: [incident('recordable', 'sourGas', 'gasExposure')] }));
    expect(trustOf(career, 'mudLogger')).toBe(hands.start + hands.trust.h2sExposure);
  });

  it('sees only the counts when the incidents aren\u2019t given', () => {
    const { career } = finishWell(newCareer('hands'), result({ lostTime: 1 }));
    for (const h of career.hands.crew) expect(h.trust, h.name).toBe(hands.start + hands.trust.lostTime);
  });

  it('costs a lost well, but not a suspended Frostbank well', () => {
    const lost = finishWell(newCareer('hands'), result({}, { outcome: 'lost' })).career;
    expect(trustOf(lost, 'toolpush')).toBe(hands.start + hands.trust.wellLost);
    const suspended = finishWell(newCareer('hands'), result({}, { outcome: 'suspended' })).career;
    expect(trustOf(suspended, 'toolpush')).toBe(hands.start);
  });
});

describe('quitting', () => {
  it('only after a bad well, only under the line, never the toolpush, and the same for the same career', () => {
    const wary: Career = { ...newCareer('quits'), hands: allAt(10) };
    const clean = finishWell(wary, result());
    expect(clean.quit).toEqual([]);
    // Some careers lose a hand at a lost well, and the roll is the career's own.
    let seen = 0;
    for (let n = 0; n < 12; n++) {
      const start: Career = { ...newCareer(`quits-${n}`), hands: allAt(10) };
      const a = finishWell(start, result({}, { outcome: 'lost' }));
      const b = finishWell(start, result({}, { outcome: 'lost' }));
      expect(a.quit).toEqual(b.quit);
      for (const q of a.quit ?? []) {
        seen++;
        expect(q.role).not.toBe('toolpush');
        const now = a.career.hands.crew.find((h) => h.role === q.role)!;
        expect(now).toMatchObject({ name: q.replacedBy, trait: null, trust: hands.newStart });
        expect(a.career.hands.movedOn.map((m) => m.name)).toContain(q.name);
      }
    }
    expect(seen).toBeGreaterThan(0);
    // Trust moves first: a hand still at the line after the lost well stays.
    const trusted: Career = { ...newCareer('quits-0'), hands: allAt(hands.quitUnder - hands.trust.wellLost) };
    expect(finishWell(trusted, result({}, { outcome: 'lost' })).quit).toEqual([]);
  });
});

describe('traits on the tour', () => {
  it('go on the tour from the hands that trust the driller, and survive spud', () => {
    const session = newTour();
    startCareer(session, 'traits');
    const h = session.career!.hands;
    session.career!.hands = { ...h, crew: h.crew.map((x) => (x.role === 'mudLogger' ? { ...x, trust: hands.traitFrom } : x)) };
    expect(workingTraits(session.career!.hands)).toEqual(['sharp', 'keen']);
    takeOffer(session, jobBoard(session.career!)[0]!);
    expect(session.tour.crew.traits).toEqual(['sharp', 'keen']);
    spud(session, defaultChoices(getWell(session.tour.wellId)));
    expect(session.tour.crew.traits).toEqual(['sharp', 'keen']);
  });

  it('lean the work about 10% each way, and nothing without them', () => {
    expect([steadyCallFactor([]), sharpReadFactor([]), feelBitFactor([]), keenConnectionFactor([]), keenNearMissFactor([])]).toEqual([1, 1, 1, 1, 1]);
    expect(steadyCallFactor(['steady'])).toBe(hands.traits.steadyCall);
    expect(sharpReadFactor(['sharp'])).toBe(hands.traits.sharpRead);
    expect(feelBitFactor(['feel'])).toBe(hands.traits.feelBit);
    expect(keenNearMissFactor(['keen'])).toBe(hands.traits.keenNearMiss);
    const plain = createTour('first', 'traits');
    const keen = createTour('first', 'traits', undefined, undefined, 3, ['keen']);
    expect(rigOf(keen).connectionMinutes).toBeCloseTo(rigOf(plain).connectionMinutes * hands.traits.keenConnection);
    // Keen hands don't change the day rate: only the crew's stars do.
    expect(rigOf(keen).dayRate).toBe(rigOf(plain).dayRate);
    expect(crewTuning.connectionShare).toBeGreaterThan(0);
  });
});

describe('the screens', () => {
  it('lists the four hands with trust as a word, and who has moved on', () => {
    const career: Career = { ...newCareer('screens'), hands: { crew: firstHands().crew.map((h) => (h.role === 'derrickhand' ? { ...h, name: 'kurt', trait: null, trust: 20 } : h)), movedOn: [{ role: 'derrickhand', name: 'shay', day: 40 }] } };
    const v = careerView(career, formatter('oilfield'));
    expect(v.hands.list.map((h) => h.name)).toEqual(['Gord Brandvold, toolpush', 'Noor Haddad, mud logger', 'Kurt Brekke, derrickhand', 'Mitch Kowalczyk, floorhand']);
    expect(v.hands.list[2]).toMatchObject({ word: 'wary', trust: 'Wary' });
    expect(v.hands.list[2]!.trait).toMatch(/no knack/);
    expect(v.hands.list[0]!.trait).toMatch(/once they trust you/);
    expect(v.hands.list[3]!.trait).toMatch(/^Keen/);
    expect(v.hands.movedOn).toMatch(/Shay Lindqvist/);
  });

  it('says who has moved on in the last well\u2019s line', () => {
    let quit = null;
    for (let n = 0; n < 12 && !quit; n++) {
      const change = finishWell({ ...newCareer(`quits-${n}`), hands: allAt(10) }, result({}, { outcome: 'lost' }));
      if (change.quit?.length) quit = change;
    }
    expect(quit).not.toBeNull();
    expect(careerView(quit!.career, formatter('oilfield'), quit!).change).toMatch(/has moved on\. .* joins the crew\./);
  });

  it('has a hand say a word on the plan screen, in turn', () => {
    expect(handHello(null)).toBeNull();
    const career = newCareer('hello');
    expect(handHello(career)).toMatch(/^Gord Brandvold, toolpush: \u201c.+\u201d$/);
    // After one well, the next hand has their say.
    const afterOne = finishWell(career, result()).career;
    expect(handHello(afterOne)).toMatch(/^Noor Haddad, mud logger: /);
  });
});
