// The stamps over the cab window, and what the cab does while a kick comes in.

import { describe, expect, it } from 'vitest';
import { markMoments, momentBetween } from '../../src/game/moments';
import { act, createTour, step, type Inputs } from '../../src/sim/tour';
import { say } from '../../src/sim/radio';
import { cabView } from '../../src/ui/view';

const GOOD: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 9.5, chokeOpen: 0 };
const KICK = { sidppPsi: 200, sicpPsi: 250, maxCasingPsi: 300, maaspPsi: 900, method: null, openedAt: null, openedLive: false } as const;

describe('moments', () => {
  it('stamps a kick caught small and killed, and nothing for a write-up', () => {
    const s = createTour('practice', 'moments');
    let mark = markMoments(s);
    expect(momentBetween(mark, s)).toBeNull();
    s.kicks.push({ ...KICK, shutInAt: 0, sizeBbl: 4, deadAt: null });
    expect(momentBetween(mark, s)).toEqual({ kind: 'caught', bbl: 4 });
    mark = markMoments(s);
    expect(momentBetween(mark, s)).toBeNull();
    s.kicks[0]!.deadAt = 7200;
    expect(momentBetween(mark, s)).toEqual({ kind: 'killed', bbl: 4, hours: 2, clean: true });
    mark = markMoments(s);
    s.kicks.push({ ...KICK, shutInAt: 0, sizeBbl: 60, deadAt: null });
    expect(momentBetween(mark, s)).toBeNull();
    mark = markMoments(s);
    s.kicks[1]!.deadAt = 7200;
    expect(momentBetween(mark, s)).toBeNull();
  });

  it('stamps TD once', () => {
    const s = createTour('practice', 'moments-td');
    const mark = markMoments(s);
    s.mode = 'td';
    expect(momentBetween(mark, s)).toMatchObject({ kind: 'td' });
    expect(momentBetween(markMoments(s), s)).toBeNull();
  });
});

describe('a kick coming in', () => {
  it('lights Shut in and keeps the danger call on the strip until the well is shut in', () => {
    const s = createTour('practice', 'alarm');
    for (let i = 0; i < 60; i++) step(s, GOOD, 1);
    const view = (): ReturnType<typeof cabView> => cabView(s, 'oilfield', GOOD, 'ecd');
    expect(view().actions.shutIn.alarm).toBeUndefined();
    s.pit.shownBbl = 15;
    say(s.radio, s.seconds, 'floorhand', 'radio.flowingHard', 'danger', {}, 0);
    say(s.radio, s.seconds + 1, 'mudLogger', 'radio.waterCut', 'warn', {}, 0);
    expect(view().actions.shutIn.alarm).toBe(true);
    expect(view().radio?.text).toContain('Shut her in');
    act(s, 'shutIn');
    expect(view().actions.shutIn.alarm).toBeUndefined();
    expect(view().radio?.text).not.toContain('Shut her in');
  });
});
