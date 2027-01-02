// The guided first tour: a player who does what the toolpush says sees each
// moment once, in order, and the well's numbers stay as the lesson needs.

import { describe, expect, it } from 'vitest';
import { advance } from '../../src/sim/clock';
import { slowRateGpm } from '../../src/sim/kill';
import { act, createTour, getWell, type Inputs, type TourState } from '../../src/sim/tour';
import { forecastTruth } from '../../src/sim/truth';
import { tDynamic } from '../../src/data/strings';
import { cabView } from '../../src/ui/view';
import { clearDone, createGuide, dueGuide, GUIDE_ORDER, guideStops, guideWaits, guideWords, showGuide, type GuideId, type GuideState } from '../../src/game/guide';

const DRILL: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 9.5, chokeOpen: 0 };
const STILL: Inputs = { ...DRILL, wobKlb: 0, rpm: 0, gpm: 0 };

/** Runs the clock as main.ts does, stopping when a moment comes due. */
function runUntilGuide(s: TourState, g: GuideState, inputs: () => Inputs, maxRealS: number): GuideId | null {
  for (let real = 0; real < maxRealS; real += 0.1) {
    advance(s, inputs(), 0.1, 'normal');
    clearDone(s, g, inputs().chokeOpen);
    const id = dueGuide(s, g, inputs().chokeOpen);
    if (id) {
      showGuide(g, id);
      return id;
    }
  }
  return null;
}

describe('the guided well', () => {
  it('is exactly as forecast, every seed', () => {
    const well = getWell('first');
    for (const seed of ['a', 'b', 'c']) expect(createTour('first', seed).truth).toEqual(forecastTruth(well));
  });

  it('is not guided on the practice well', () => {
    expect(createGuide(createTour('practice', 'x'))).toBeNull();
  });
});

describe('the guided first tour, played by the book', () => {
  it('teaches the faders, then stops at each moment of the kick and the kill, once and in order', { timeout: 60_000 }, () => {
    const s = createTour('first', 'guide');
    const g = createGuide(s)!;
    const seen: GuideId[] = [];
    const carryOn = (): void => {
      g.showing = null;
    };

    // 0. Nothing running: pumps, rotary and weight, one card at a time. The
    // clock runs, and each card waits until its fader is up.
    const faders = { ...STILL };
    const bringUp = (id: GuideId, change: Partial<Inputs>): void => {
      seen.push(runUntilGuide(s, g, () => faders, 10)!);
      expect(g.showing).toBe(id);
      expect(guideStops(g)).toBe(false);
      expect(guideWaits(id)).toBe(true);
      Object.assign(faders, change);
    };
    bringUp('pumps', { gpm: 850 });
    bringUp('rotary', { rpm: 170 });
    bringUp('weight', { wobKlb: 35 });
    seen.push(runUntilGuide(s, g, () => faders, 30)!);
    expect(g.showing).toBe('rate');
    expect(guideStops(g)).toBe(true);
    carryOn();

    // 1. First connection, a few seconds in.
    seen.push(runUntilGuide(s, g, () => DRILL, 30)!);
    expect(s.mode).toBe('connection');
    carryOn();

    // 2. The drilling break: the toolpush asks for a flow check.
    seen.push(runUntilGuide(s, g, () => DRILL, 300)!);
    expect(s.holeDepthFt).toBeGreaterThanOrEqual(1812);
    act(s, 'flowCheck');
    carryOn();

    // 3. The flow check sees flow: hold Shut in.
    seen.push(runUntilGuide(s, g, () => STILL, 300)!);
    expect(s.flowCheck.sawFlow).toBe(true);
    act(s, 'shutIn');
    carryOn();

    // 4. The kill sheet is up.
    seen.push(runUntilGuide(s, g, () => STILL, 600)!);
    const sheet = s.killSheet!;
    expect(sheet.mixPpg).toBeCloseTo(10.0, 9);
    expect(sheet.sidppPsi).toBeGreaterThan(20);
    expect(sheet.sidppPsi).toBeLessThan(120);
    carryOn();

    // Wait and weight: weight up, then pump kill mud with a driller who
    // moves the choke to hold the schedule.
    let choke = 0.5;
    const mix = sheet.mixPpg;
    for (let i = 0; i < 20_000 && s.mud.ppg < mix - 0.001; i++) {
      const bleed = s.live.sidppPsi > sheet.sidppPsi + 50 ? 0.03 : 0;
      advance(s, { ...STILL, mudTargetPpg: mix, chokeOpen: bleed }, 0.1, 'normal');
    }
    const pumping = (): Inputs => {
      const target = s.live.killTargetPsi;
      if (target !== null) choke = Math.min(1, Math.max(0, choke + 0.0001 * (s.live.sppPsi - target)));
      return { ...STILL, gpm: slowRateGpm(), mudTargetPpg: mix, chokeOpen: choke };
    };
    // The kill's steps: choke first, then the pumps, then hold the line, then 4×.
    const killStep = (id: GuideId, inputs: () => Inputs): void => {
      seen.push(runUntilGuide(s, g, inputs, 60)!);
      expect(g.showing).toBe(id);
    };
    killStep('killChoke', () => ({ ...STILL, mudTargetPpg: mix }));
    killStep('killPumps', () => ({ ...STILL, mudTargetPpg: mix, chokeOpen: choke }));
    killStep('killHold', pumping);
    carryOn();
    killStep('killFast', pumping);
    carryOn();
    for (let i = 0; i < 40_000 && s.kill?.phase !== 'check'; i++) advance(s, pumping(), 0.1, 'normal');
    expect(s.kill?.phase).toBe('check');

    // 5. Pumps off and the choke slammed shut, as the status line says: that
    // traps the pumps' friction pressure, and the toolpush says to bleed it
    // (not a new kill sheet). Bled off, the well reads dead.
    const shut = { ...STILL, mudTargetPpg: mix };
    let trapped = false;
    for (let i = 0; i < 3000 && !trapped; i++) {
      advance(s, shut, 0.1, 'normal');
      trapped = s.radio.calls.some((l) => l.key === 'radio.trapped');
      expect(s.radio.calls.some((l) => l.key === 'radio.killNotDead')).toBe(false);
    }
    expect(trapped).toBe(true);
    for (let i = 0; i < 100; i++) advance(s, { ...shut, chokeOpen: 0.1 }, 0.1, 'normal');
    seen.push(runUntilGuide(s, g, () => shut, 300)!);
    expect(s.kill?.phase).toBe('dead');
    carryOn();
    // One tap goes back to drilling (no hold: the kick's killed).
    expect(cabView(s, 'oilfield', shut, 'ecd').actions.shutIn).toEqual({ label: 'Back to drilling', enabled: true, hold: false });

    // 6. Open up, drill on to TD: tap Run casing.
    act(s, 'openUp');
    seen.push(runUntilGuide(s, g, () => ({ ...DRILL, mudTargetPpg: mix }), 600)!);
    expect(s.mode).toBe('td');

    expect(seen).toEqual([...GUIDE_ORDER]);
    expect(dueGuide(s, g)).toBeNull();
  });

  it('skips the gain moment for a driller who shuts in first', () => {
    const s = createTour('first', 'early');
    const g = createGuide(s)!;
    g.seen.push('connection', 'flowCheck');
    // Into the sand, then straight to shut-in without a flow check.
    for (let i = 0; i < 6000 && s.holeDepthFt < 1830; i++) advance(s, DRILL, 0.1, 'normal');
    act(s, 'shutIn');
    let id: GuideId | null = null;
    for (let i = 0; i < 6000 && !id; i++) {
      advance(s, STILL, 0.1, 'normal');
      id = dueGuide(s, g);
    }
    expect(id).toBe('killSheet');
    showGuide(g, id!);
    expect(g.seen).toContain('gain');
  });
});

describe('the words once the kill is being held', () => {
  // The first tour's kill with the choke left at one opening: where the drillpipe is when the card comes up, and what it says.
  const holdAt = (chokeOpen: number): { off: number; words: string } => {
    const s = createTour('first', 'guide');
    const g = createGuide(s)!;
    for (let i = 0; i < 6000 && s.holeDepthFt < 1812; i++) advance(s, DRILL, 0.1, 'normal');
    act(s, 'shutIn');
    for (let i = 0; i < 6000 && !s.killSheet; i++) advance(s, STILL, 0.1, 'normal');
    showGuide(g, 'killHold');
    g.showing = null;
    expect(runUntilGuide(s, g, () => ({ ...STILL, gpm: slowRateGpm(), mudTargetPpg: s.killSheet!.mixPpg, chokeOpen }), 60)).toBe('killFast');
    return { off: s.live.sppPsi - s.live.killTargetPsi!, words: tDynamic(guideWords('killFast', s)) };
  };

  it('says right on the line only when the drillpipe is', () => {
    const { off, words } = holdAt(0.5);
    expect(Math.abs(off)).toBeLessThan(15);
    expect(words).toMatch(/^Right on the line/);
  });

  it.each([1, 0.46])('says close enough for the rest of the allowance (choke at %s)', (choke) => {
    const { off, words } = holdAt(choke);
    expect(Math.abs(off)).toBeGreaterThan(15);
    expect(Math.abs(off)).toBeLessThanOrEqual(50);
    expect(words).toMatch(/^Close enough, keep it there/);
  });
});

describe('the weight-up moment (driller\u2019s method)', () => {
  it('shows when the kick is out and the pits still need weighting up, and never on a wait and weight kill', { timeout: 60_000 }, () => {
    const s = createTour('first', 'guide-drillers');
    const g = createGuide(s)!;
    g.seen.push('connection', 'flowCheck', 'gain');
    for (let i = 0; i < 6000 && s.holeDepthFt < 1812; i++) advance(s, DRILL, 0.1, 'normal');
    act(s, 'shutIn');
    for (let i = 0; i < 6000 && !s.killSheet; i++) advance(s, STILL, 0.1, 'normal');
    showGuide(g, 'killFast');
    g.showing = null;
    // Pumps on with the light mud still in the pits: the driller's method.
    let choke = 0.45;
    const pumping = (): Inputs => {
      const target = s.live.killTargetPsi;
      if (target !== null) choke = Math.min(1, Math.max(0, choke + 0.0001 * (s.live.sppPsi - target)));
      return { ...STILL, gpm: slowRateGpm(), chokeOpen: choke };
    };
    let id: GuideId | null = null;
    for (let i = 0; i < 40_000 && !id; i++) {
      advance(s, pumping(), 0.1, 'normal');
      expect(s.kill?.method ?? 'drillers').toBe('drillers');
      id = dueGuide(s, g);
    }
    expect(id).toBe('weightUp');
    expect(s.kill?.phase).toBe('weightUp');
    showGuide(g, 'weightUp');
    expect(g.seen).not.toContain('dead'); // outside the order: it marks nothing else seen
    // The card stays up, the clock running, until the mud is asked for at full kill weight.
    expect(guideStops(g)).toBe(false);
    const kmw = s.killSheet!.mixPpg;
    for (let i = 0; i < 3000; i++) advance(s, { ...pumping(), mudTargetPpg: kmw - 0.1 }, 0.1, 'normal');
    expect(clearDone(s, g, choke)).toBe(false);
    expect(s.kill?.phase).toBe('weightUp');
    // A tenth short: he says so, and the line under the gauges and the fader's dashed line give the weight.
    expect(s.radio.calls.some((c) => c.key === 'radio.killMudShort')).toBe(true);
    const view = cabView(s, 'oilfield', { ...pumping(), mudTargetPpg: kmw - 0.1 }, 'ecd');
    expect(view.helper).toContain('10.00 ppg');
    expect(view.faders.mud.planPpg).toBe(kmw);
    advance(s, { ...pumping(), mudTargetPpg: kmw }, 0.1, 'normal');
    expect(clearDone(s, g, choke)).toBe(true);
    expect(dueGuide(s, g)).toBeNull();
  });
});

describe('a flow check or a shut in while a fader card is up', () => {
  it.each(['pumps', 'rotary', 'weight'] as const)('the %s card comes back when the drilling does', (id) => {
    for (const action of ['flowCheck', 'shutIn'] as const) {
      const s = createTour('first', `guide-back-${id}`);
      const g = createGuide(s)!;
      const faders: Inputs = { ...STILL, gpm: id === 'pumps' ? 0 : 850, rpm: id === 'weight' ? 170 : 0 };
      let shown = runUntilGuide(s, g, () => faders, 10);
      // Up to the card, as the player does what each says.
      while (shown && shown !== id) shown = runUntilGuide(s, g, () => faders, 10);
      expect(g.showing).toBe(id);
      expect(act(s, action)).toBe(true);
      const back = { ...faders };
      if (action === 'shutIn') Object.assign(faders, STILL); // the faders go down with the BOP
      expect(runUntilGuide(s, g, () => faders, 1)).toBeNull();
      expect(g.showing).toBeNull();
      if (action === 'shutIn') {
        expect(act(s, 'openUp')).toBe(true);
        expect(runUntilGuide(s, g, () => faders, 10)).toBe('pumps');
        Object.assign(faders, back);
        if (id === 'pumps') g.showing = 'pumps';
        else {
          let next = runUntilGuide(s, g, () => faders, 10);
          while (next && next !== id) next = runUntilGuide(s, g, () => faders, 10);
        }
      } else expect(runUntilGuide(s, g, () => faders, 60)).toBe(id);
      expect(g.showing).toBe(id);
      // Done for real, it stays done.
      Object.assign(faders, DRILL);
      for (let i = 0; i < 20; i++) advance(s, faders, 0.1, 'normal');
      expect(clearDone(s, g, 0)).toBe(true);
      expect(g.seen).toContain(id);
    }
  });
});

describe('the brake moment (landscape cab, milestone 9)', () => {
  it('takes the weight step\u2019s place, once the pumps and rotary are up', () => {
    const s = createTour('first', 'guide-brake');
    const g = createGuide(s) as GuideState;
    for (let i = 0; i < 100; i++) advance(s, { ...DRILL, wobKlb: 0 }, 0.1, 'normal');
    expect(dueGuide(s, g)).toBe('weight'); // the fader holds the weight
    expect(dueGuide(s, g, 0, true)).toBe('brake');
    showGuide(g, 'brake');
    expect(g.seen).toEqual(['brake']); // it marks no other moment seen
    g.showing = null;
    expect(dueGuide(s, g, 0, true)).toBeNull();
  });

  it('asks for the pumps first, and swaps cards when the phone turns to the cab', () => {
    const s = createTour('first', 'guide-brake-turn');
    const g = createGuide(s) as GuideState;
    expect(dueGuide(s, g, 0, true)).toBe('pumps');
    for (let i = 0; i < 100; i++) advance(s, { ...DRILL, wobKlb: 0 }, 0.1, 'normal');
    showGuide(g, 'weight');
    expect(clearDone(s, g, 0)).toBe(false);
    expect(clearDone(s, g, 0, true)).toBe(true);
    expect(dueGuide(s, g, 0, true)).toBe('brake');
  });

  it('still comes after the other moments, for a player who turns the phone later', () => {
    const s = createTour('first', 'guide-brake-late');
    const g = createGuide(s) as GuideState;
    showGuide(g, 'connection');
    g.showing = null;
    expect(dueGuide(s, g, 0, true)).toBe('brake');
  });
});
