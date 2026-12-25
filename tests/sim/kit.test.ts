// Rig kit and assists in the well model (save version 8): what each upgrade
// and each assist changes, and that a tour without them plays as before.

import { describe, expect, it } from 'vitest';
import { lamps } from '../../src/sim/alarms';
import { NO_ASSISTS, setAssists } from '../../src/sim/assists';
import { steadyFastDrops, timeScale } from '../../src/sim/clock';
import { createColumn } from '../../src/sim/column';
import { layerAt } from '../../src/sim/data';
import { casingRunFactor, tripFactor, type KitItem } from '../../src/sim/kit';
import { forecastTruth, trueLayerAt } from '../../src/sim/truth';
import { act, createTour, FREE_PLAY_KIT, geometryOf, getWell, rigOf, shownGasUnits, step, type Inputs, type TourState } from '../../src/sim/tour';

const GOOD: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 11.5, chokeOpen: 0 };

function run(state: TourState, inputs: Inputs, seconds: number): void {
  for (let i = 0; i < seconds; i++) step(state, inputs, 1);
}

/** The bit at a depth with the truth set to the forecast (as in tour.test.ts). */
function placeAt(state: TourState, depthFt: number, mudPpg: number): void {
  const well = getWell(state.wellId);
  state.truth = forecastTruth(well);
  state.holeDepthFt = depthFt;
  state.nextConnectionFt = depthFt + 31;
  state.mud.ppg = mudPpg;
  state.mud.targetPpg = mudPpg;
  state.column = createColumn(geometryOf(state), mudPpg);
  const passed = well.casingPoints.filter((ft) => ft < depthFt);
  const shoeFt = passed.at(-1) ?? well.shoeFt;
  const frac = trueLayerAt(state.truth.layers, shoeFt).fracPpg;
  state.casing = { next: passed.length, paid: false };
  state.shoe = { ft: shoeFt, strengthPpg: frac, testedPpg: frac, forecastPpg: layerAt(well, shoeFt).fracPpg, poorCement: false, broken: false };
}

const kit = (...ids: KitItem['id'][]): KitItem[] => ids.map((id) => ({ id, secondHand: false }));

describe('free play', () => {
  it('runs on the free-play rig with no assists', () => {
    const s = createTour('practice', 'free');
    expect(s.kit).toEqual(FREE_PLAY_KIT);
    expect(s.assists).toEqual(NO_ASSISTS);
    expect(s.assistedEver).toBe(false);
  });
});

describe('the pit sensors', () => {
  it('without them, the derrickhand calls the pit every 15 minutes, rounded to 5 bbl', () => {
    const s = createTour('practice', 'pvt', undefined, []);
    run(s, GOOD, 30); // the first reading, half a minute in
    expect(s.pit.nextReadAt).toBe(30 + 15 * 60);
    s.pit.gainBbl = 7.4;
    run(s, GOOD, 60);
    expect(s.pit.shownBbl).toBe(0);
    s.pit.nextReadAt = s.seconds;
    run(s, GOOD, 1);
    expect(s.pit.shownBbl).toBe(5);
    expect(s.radio.calls.some((c) => c.key === 'radio.pitCallUp')).toBe(true);
  });

  it('with them, the gauge reads the gain every 30 s, unrounded', () => {
    const s = createTour('practice', 'pvt', undefined, kit('pvt'));
    placeAt(s, 4650, 10.9);
    run(s, { ...GOOD, mudTargetPpg: 10.9 }, 61);
    expect(s.pit.shownBbl).toBeGreaterThan(0);
    expect(s.pit.shownBbl % 5).not.toBe(0);
  });
});

describe('the gas detector', () => {
  it('shows gas live; without it, the readout and the GAS lamp follow the mud hand every 15 minutes', () => {
    const live = createTour('practice', 'gas', undefined, kit('gasDetector'));
    const read = createTour('practice', 'gas', undefined, []);
    for (const s of [live, read]) {
      run(s, GOOD, 1);
      s.gas.arrivedUnits = 400;
      run(s, GOOD, 1);
    }
    expect(shownGasUnits(live)).toBeGreaterThan(300);
    expect(lamps(live).gas).not.toBe('off');
    // The mud hand read it at the start, before the gas came.
    expect(shownGasUnits(read)).toBeLessThan(100);
    expect(lamps(read).gas).toBe('off');
    read.gas.nextReadAt = read.seconds;
    run(read, GOOD, 1);
    expect(shownGasUnits(read)).toBeGreaterThan(300);
    expect(lamps(read).gas).not.toBe('off');
  });
});

describe('the return flow sensor', () => {
  /** Drills into the practice well's pay sand on light mud until KICK lights or 40 minutes pass: the gain by then, bbl. */
  function gainAtLamp(items: KitItem[], seed: string, ppg = 10.9): { gain: number; heard: string[] } {
    const s = createTour('practice', seed, undefined, items);
    placeAt(s, 4650, ppg);
    for (let i = 0; i < 2400 && lamps(s).kick === 'off'; i++) step(s, { ...GOOD, mudTargetPpg: ppg }, 1);
    step(s, { ...GOOD, mudTargetPpg: ppg }, 1);
    return { gain: s.pit.gainBbl, heard: s.radio.calls.map((c) => c.key).filter((k) => k.startsWith('radio.flowSensor')) };
  }

  it('lights KICK and calls it at a smaller gain than the pits, its own or managed pressure drilling\u2019s', () => {
    const pits = gainAtLamp(kit('pvt', 'gasDetector'), 'flow');
    const sensor = gainAtLamp(kit('pvt', 'gasDetector', 'flowSensor'), 'flow');
    expect(pits.gain).toBeGreaterThanOrEqual(5);
    expect(pits.heard).toEqual([]);
    expect(sensor.gain).toBeLessThan(pits.gain / 2);
    // The sand first flows on the connection, with the pumps off.
    expect(sensor.heard).toEqual(['radio.flowSensorOff']);
    // Managed pressure drilling holds that sand to a seep, so it takes lighter mud to make it flow.
    expect(gainAtLamp(kit('mpd'), 'flow', 10.3).heard).toEqual(['radio.flowSensor']);
  });

  it('never calls a quiet well, through connections and pumps going on and off', () => {
    const s = createTour('practice', 'flow-quiet', undefined, kit('flowSensor'));
    let connections = 0;
    let was = s.mode;
    for (let i = 0; i < 3 * 3600; i++) {
      const pumpsOff = i % 1800 > 1500;
      step(s, { ...GOOD, wobKlb: pumpsOff ? 0 : 20, gpm: pumpsOff ? 0 : 850, mudTargetPpg: 9.5 }, 1);
      if (s.mode === 'connection' && was !== 'connection') connections += 1;
      was = s.mode;
      expect(s.radio.calls.some((c) => c.key.startsWith('radio.flowSensor')), `at ${i} s`).toBe(false);
    }
    expect(connections).toBeGreaterThan(5);
  });
});

describe('rig kit', () => {
  it('the iron roughneck halves the connection, the extra pump raises the pump range', () => {
    const s = createTour('practice', 'rn', undefined, kit('ironRoughneck', 'extraPump'));
    expect(rigOf(s).connectionMinutes).toBe(2);
    expect(rigOf(s).gpm[1]).toBe(1650);
    s.nextConnectionFt = s.holeDepthFt + 1;
    for (let i = 0; i < 600 && s.mode !== 'connection'; i++) step(s, GOOD, 1);
    expect(s.mode).toBe('connection');
    expect(s.modeSecondsLeft).toBeLessThanOrEqual(120);
  });

  it('the pipe handler speeds trips, casing runs and connections', () => {
    const plain = createTour('practice', 'ph', undefined, []);
    const handler = createTour('practice', 'ph', undefined, kit('pipeHandler'));
    const both = createTour('practice', 'ph', undefined, kit('pipeHandler', 'ironRoughneck'));
    expect(rigOf(handler).connectionMinutes).toBeCloseTo(rigOf(plain).connectionMinutes * 0.85, 6);
    // On top of the iron roughneck: 4 min x 0.5 x 0.85.
    expect(rigOf(both).connectionMinutes).toBeCloseTo(1.7, 6);
    expect(tripFactor(handler.kit)).toBe(0.75);
    expect(casingRunFactor(handler.kit)).toBe(0.75);
    expect(tripFactor(plain.kit)).toBe(1);
    // A bit trip from the same depth takes three quarters of the time.
    for (const s of [plain, handler]) {
      s.mode = 'drilling';
      act(s, 'bitTrip');
    }
    expect(plain.mode).toBe('trip');
    expect(handler.modeSecondsLeft / plain.modeSecondsLeft).toBeCloseTo(0.75, 6);
  });

  it('better shakers slow the mud creep', () => {
    const plain = createTour('practice', 'sh', undefined, []);
    const shakers = createTour('practice', 'sh', undefined, kit('shakers'));
    run(plain, { ...GOOD, mudTargetPpg: plain.mud.ppg }, 1200);
    run(shakers, { ...GOOD, mudTargetPpg: shakers.mud.ppg }, 1200);
    const drilled = plain.holeDepthFt - getWell('practice').startDepthFt;
    expect(drilled).toBeGreaterThan(100);
    expect(shakers.mud.ppg).toBeLessThan(plain.mud.ppg);
  });
});

describe('assists', () => {
  it('latch the Assisted mark once any is on', () => {
    const s = createTour('practice', 'a');
    setAssists(s, { ...NO_ASSISTS, killCoach: true });
    setAssists(s, NO_ASSISTS);
    expect(s.assists.killCoach).toBe(false);
    expect(s.assistedEver).toBe(true);
  });

  it('Slower kicks halves the influx', () => {
    const a = createTour('practice', 'slow');
    const b = createTour('practice', 'slow');
    setAssists(b, { ...NO_ASSISTS, slowerKicks: true });
    for (const s of [a, b]) {
      placeAt(s, 4650, 10.9);
      run(s, { ...GOOD, mudTargetPpg: 10.9 }, 10);
    }
    expect(a.live.influxBblMin).toBeGreaterThan(0);
    expect(b.pit.influxBbl / a.pit.influxBbl).toBeCloseTo(0.5, 1);
  });

  it('Auto flow check watches the well before every connection, at the crew pace', () => {
    const s = createTour('practice', 'afc');
    setAssists(s, { ...NO_ASSISTS, autoFlowCheck: true });
    s.nextConnectionFt = s.holeDepthFt + 1;
    for (let i = 0; i < 600 && s.mode === 'drilling'; i++) step(s, GOOD, 1);
    expect(s.mode).toBe('flowCheck');
    expect(s.flowCheck.thenConnection).toBe(true);
    expect(timeScale(s, 'normal')).toBe(240);
    for (let i = 0; i < 600 && s.mode === 'flowCheck'; i++) step(s, GOOD, 1);
    expect(s.mode).toBe('connection');
    expect(s.radio.calls.some((c) => c.key === 'radio.flowCheckStatic')).toBe(true);
  });

  it('Early calls speaks up at a smaller pit gain', () => {
    const s = createTour('practice', 'early');
    setAssists(s, { ...NO_ASSISTS, earlyCalls: true });
    s.pit.shownBbl = 3.5;
    s.pit.nextReadAt = Infinity;
    step(s, { ...GOOD, wobKlb: 0 }, 1);
    expect(s.radio.calls.some((c) => c.key === 'radio.pitGain')).toBe(true);
  });

  it('Steady fast mode turns fast off on a warning sign', () => {
    const s = createTour('practice', 'steady');
    s.pit.shownBbl = 6;
    expect(steadyFastDrops(s, 'fast')).toBe(false);
    setAssists(s, { ...NO_ASSISTS, steadyFast: true });
    expect(steadyFastDrops(s, 'fast')).toBe(true);
    expect(steadyFastDrops(s, 'normal')).toBe(false);
  });
});

describe('managed pressure drilling (late-career update)', () => {
  /** The bottom-hole pressure drilling, then on the next connection. */
  function connectionBhp(k: KitItem[]): { drilling: number; connection: number } {
    const s = createTour('practice', 'mpd', undefined, k);
    placeAt(s, 3000, 10);
    run(s, GOOD, 60);
    const drilling = s.live.bhpPsi;
    s.nextConnectionFt = s.holeDepthFt + 1;
    for (let i = 0; i < 600 && s.mode !== 'connection'; i++) step(s, GOOD, 1);
    expect(s.mode).toBe('connection');
    run(s, GOOD, 5);
    return { drilling, connection: s.live.bhpPsi };
  }

  it('holds the bottom of the hole at its drilling pressure through a connection', () => {
    const bare = connectionBhp([]);
    const mpd = connectionBhp(kit('mpd'));
    // Without it the hole loses its friction with the pumps off...
    expect(bare.drilling - bare.connection).toBeGreaterThan(20);
    // ...with it the choke holds it back.
    expect(Math.abs(mpd.drilling - mpd.connection)).toBeLessThan(10);
  });

  it('reads the pit live and lights KICK amber at 2 bbl', () => {
    const s = createTour('practice', 'mpdpit', undefined, kit('mpd'));
    run(s, GOOD, 1);
    s.pit.gainBbl = 2.5;
    s.pit.nextReadAt = s.seconds;
    run(s, GOOD, 1);
    expect(s.pit.shownBbl).toBeCloseTo(2.5, 0);
    expect(lamps(s).kick).toBe('warn');
    const pvt = createTour('practice', 'mpdpit', undefined, kit('pvt'));
    run(pvt, GOOD, 1);
    pvt.pit.gainBbl = 2.5;
    pvt.pit.nextReadAt = pvt.seconds;
    run(pvt, GOOD, 1);
    expect(lamps(pvt).kick).toBe('off');
  });

  it('charges its upkeep with the rig time', () => {
    const bare = createTour('practice', 'up', undefined, []);
    const mpd = createTour('practice', 'up', undefined, kit('mpd'));
    run(bare, GOOD, 3600);
    run(mpd, GOOD, 3600);
    expect(mpd.money.rig - bare.money.rig).toBeCloseTo(12000 / 24, 0);
  });
});
