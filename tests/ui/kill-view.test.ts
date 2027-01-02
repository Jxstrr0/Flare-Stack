// The Kill tab, the SPP target band and the kick report, as the screen
// reads them: from a real kick in the practice well's pay sand.

import { describe, expect, it } from 'vitest';
import { createColumn } from '../../src/sim/column';
import { layerAt } from '../../src/sim/data';
import { horizontalSchedule, scheduleTargetPsi, slowRateGpm, takeSlowRate, type Kill, type KickRecord } from '../../src/sim/kill';
import { act, createTour, geometryOf, getWell, step, type Inputs, type TourState } from '../../src/sim/tour';
import { forecastTruth, trueLayerAt } from '../../src/sim/truth';
import { axisTicks, formatter } from '../../src/ui/format';
import { killLine, KillTrace } from '../../src/ui/killconsole';
import { cabView, type CabView } from '../../src/ui/view';
import { kickLine } from '../../src/ui/report';

const GOOD: Inputs = { wobKlb: 35, rpm: 170, gpm: 850, mudTargetPpg: 11.5, chokeOpen: 0 };
const STILL: Inputs = { ...GOOD, wobKlb: 0, rpm: 0, gpm: 0, mudTargetPpg: 10.9 };

function strings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) strings(v, out);
  else if (value && typeof value === 'object') for (const v of Object.values(value)) strings(v, out);
  return out;
}

function checkWords(view: CabView): void {
  for (const text of strings(view)) expect(text).not.toMatch(/\{\w+\}|NaN|undefined|Infinity/);
}

/** A kick taken in the pay sand with light mud, shut in and settled. */
function shutInOnAKick(): TourState {
  const s = createTour('practice', 'kill-view');
  const well = getWell(s.wellId);
  s.truth = forecastTruth(well);
  s.holeDepthFt = 4650;
  s.nextConnectionFt = 4681;
  s.mud.ppg = 10.9;
  s.mud.targetPpg = 10.9;
  s.column = createColumn(geometryOf(s), 10.9);
  const shoeFt = well.casingPoints[0] as number;
  const frac = trueLayerAt(s.truth.layers, shoeFt).fracPpg;
  s.casing = { next: 1, paid: false };
  s.shoe = { ft: shoeFt, strengthPpg: frac, testedPpg: frac, forecastPpg: layerAt(well, shoeFt).fracPpg, poorCement: false, broken: false };
  s.scr = takeSlowRate(10.9, 4650);
  s.mode = 'td';
  for (let i = 0; i < 3600 && s.pit.influxBbl < 5; i++) step(s, STILL, 1);
  s.mode = 'drilling';
  act(s, 'shutIn');
  for (let i = 0; i < 900 && !s.killSheet; i++) step(s, STILL, 1);
  return s;
}

/** Pumps at the kill rate for a while, the choke where it's put. */
function pump(s: TourState, chokeOpen: number, seconds: number): Inputs {
  const inputs: Inputs = { ...STILL, gpm: slowRateGpm(), chokeOpen };
  for (let i = 0; i < seconds; i++) step(s, inputs, 1);
  return inputs;
}

describe('the line on the kill chart', () => {
  /** The chart's line at a stroke count: straight between its points. */
  function lineAt(line: [number, number][], strokes: number): number {
    const i = Math.max(1, line.findIndex(([s]) => s >= strokes));
    const [[s0, p0], [s1, p1]] = [line[i - 1]!, line[i]!];
    return p0 + ((p1 - p0) * (strokes - s0)) / Math.max(1, s1 - s0);
  }

  it.each([false, true])('is the pressure the kill asks for, all the way round (bent hole: %s)', (bent) => {
    const s = shutInOnAKick();
    const sheet = s.killSheet!;
    if (bent) {
      const p = { depthFt: 9000, tvdFt: 5000, sidppPsi: sheet.sidppPsi, scr: s.scr!, bends: [{ md: 4500, tvd: 4500 }, { md: 5500, tvd: 5000 }] };
      sheet.schedule = horizontalSchedule(p, sheet.icpPsi, sheet.fcpPsi, sheet.strokesToBit);
      expect(sheet.schedule.length).toBe(4);
    }
    for (const [method, circulation] of [['waitWeight', 1], ['drillers', 1], ['drillers', 2]] as const) {
      const kill: Kill = { method, circulation, phase: 'circulating', strokes: 0, startedAt: 0, coachedAt: 0 };
      s.kill = kill;
      const { chart } = cabView(s, 'oilfield', STILL, 'spp').killSheet;
      const line = killLine(chart!);
      for (let share = 0; share < 1; share += 0.05) {
        kill.strokes = share * chart!.total;
        expect(lineAt(line, kill.strokes), `${method} ${circulation} at ${share}`).toBeCloseTo(scheduleTargetPsi(sheet, kill)!, 3);
      }
    }
  });
});

describe('the kill advice says one thing at a time', () => {
  it('gives the kill mud on the sheet, not a second weight', () => {
    const s = shutInOnAKick();
    const v = cabView(s, 'oilfield', STILL, 'spp');
    expect(v.helper).toContain(`Kill mud about ${formatter('oilfield').full(formatter('oilfield').density, s.killSheet!.mixPpg)}`);
  });

  it('asks for no choke move while the pumps come up and the casing holds', () => {
    const s = shutInOnAKick();
    const inputs = pump(s, 0.9, 5);
    expect(s.live.sppPsi).toBeLessThan(s.live.killTargetPsi! - 50);
    expect(cabView(s, 'oilfield', inputs, 'spp').helper).toContain('still settling');
    // Past the settling time the reading counts.
    pump(s, 0.9, 120);
    expect(cabView(s, 'oilfield', inputs, 'spp').helper).toContain('close the choke');
  });

  it('drops "open the choke" from the strip once the drillpipe is back on the line', () => {
    const s = shutInOnAKick();
    let inputs = pump(s, 0.2, 400);
    expect(s.radio.calls.some((c) => c.key === 'radio.killHigh')).toBe(true);
    // Off the shoe's limit for the check: only the drillpipe matters here.
    let choke = 0.2;
    for (let i = 0; i < 3000 && Math.abs(s.live.sppPsi - s.live.killTargetPsi!) > 15; i++) {
      choke += s.live.sppPsi > s.live.killTargetPsi! ? 0.0005 : -0.0005;
      inputs = pump(s, choke, 1);
    }
    s.live.maaspPsi = Math.max(s.live.maaspPsi, s.live.casingPsi + 1);
    const { radio } = cabView(s, 'oilfield', inputs, 'spp');
    expect(radio?.text ?? '').not.toMatch(/schedule says/);
  });
});

describe('the Kill tab', () => {
  it('says there is no sheet before a kick', () => {
    const v = cabView(createTour('practice', 'calm'), 'oilfield', GOOD, 'spp');
    expect(v.killSheet.chart).toBeNull();
    expect(v.killSheet.rows).toHaveLength(0);
    expect(v.killSheet.status).toContain('No kill sheet');
    expect(v.killSheet.summary).toContain('shut in');
    expect(v.sppBand).toEqual({ from: null, to: null });
  });

  it('shows the filled-in sheet and the schedule once the pressures settle', () => {
    const s = shutInOnAKick();
    expect(s.killSheet).not.toBeNull();
    const sheet = s.killSheet!;
    const v = cabView(s, 'oilfield', STILL, 'spp');
    checkWords(v);
    // One step at a time: the choke first (the button waits for it), then the kill rate.
    expect(v.killSheet.status).toContain('Open the choke');
    expect(v.actions.flowCheck).toEqual({ label: 'Kill rate', enabled: false, hold: false });
    const open = cabView(s, 'oilfield', { ...STILL, chokeOpen: 0.5 }, 'spp');
    expect(open.killSheet.status).toContain('Tap Kill rate');
    expect(open.actions.flowCheck).toEqual({ label: 'Kill rate', enabled: true, hold: false, lit: true });
    const at = cabView(s, 'oilfield', { ...STILL, chokeOpen: 0.5, gpm: 130 }, 'spp');
    expect(at.actions.flowCheck.enabled).toBe(false);
    expect(v.killSheet.note).toContain('driller\u2019s method');
    expect(v.killSheet.summary).toMatch(/^Drillpipe .+ psi down to .+ psi · mix .+ ppg$/);
    expect(v.killSheet.rows.map(([k]) => k)).toContain('Drillpipe at the start (ICP)');
    const chart = v.killSheet.chart!;
    expect(chart.icp).toBe(sheet.icpPsi);
    expect(chart.fcp).toBe(sheet.fcpPsi);
    expect(chart.total).toBeGreaterThan(chart.toBit);
    // Not circulating yet: no marker on the chart and no band on the gauge.
    expect(chart.strokes).toBeNull();
    expect(v.sppBand.from).toBeNull();
    // Metric reads cleanly too.
    checkWords(cabView(s, 'metric', STILL, 'spp'));
  });

  it('marks the schedule on the SPP gauge and coaches the choke while pumping', () => {
    const s = shutInOnAKick();
    const pumping: Inputs = { ...STILL, gpm: slowRateGpm(), chokeOpen: 0.45 };
    for (let i = 0; i < 120; i++) step(s, pumping, 1);
    expect(s.kill?.method).toBe('drillers');
    const v = cabView(s, 'oilfield', pumping, 'spp');
    checkWords(v);
    const target = s.live.killTargetPsi!;
    expect(v.sppBand.from).toBeCloseTo(target - 50, 6);
    expect(v.sppBand.to).toBeCloseTo(target + 50, 6);
    expect(v.killSheet.status).toContain('Driller\u2019s method, circulation 1');
    expect(v.killSheet.chart?.strokes).toBeGreaterThan(0);
    expect(v.killSheet.chart?.dp).toBe(s.live.sppPsi);
    // The driller's first circulation holds ICP all the way round.
    expect(v.killSheet.chart?.flat).toBe(true);
    // The console: both gauges against what to hold, and the gas in the hole.
    const chart = v.killSheet.chart!;
    expect(chart.readings.dp).toMatch(/^Drillpipe \d+, hold \d+ psi$/);
    expect(chart.readings.casing).toMatch(/^Casing \d+, max \d+ psi$/);
    expect(chart.readings.gas).toMatch(/^Gas top [\d,]+ ft$/);
    expect(chart.casing).toBe(s.live.casingPsi);
    const [top, base] = chart.gas.at(-1)!;
    expect(top).toBeGreaterThanOrEqual(0);
    expect(base).toBeGreaterThan(top);
    expect(chart.gas[0]![1]).toBeLessThanOrEqual(1);
    expect(v.killSheet.note).toBeNull();
    expect(v.helper).toMatch(/^Drillpipe .+ schedule .+ Strokes /);
  });
});

describe('the end of a kill', () => {
  it('asks for the pumps, then the choke, on the button and in words', () => {
    const s = shutInOnAKick();
    step(s, { ...STILL, gpm: slowRateGpm(), chokeOpen: 0.45 }, 1);
    s.kill!.phase = 'check';
    s.live.killTargetPsi = null; // as the sim leaves it once the schedule is done
    s.live.shutInSettled = false;
    const at = (gpm: number, chokeOpen: number) => cabView(s, 'oilfield', { ...STILL, gpm, chokeOpen }, 'spp');
    expect(at(130, 0.4).actions.flowCheck).toMatchObject({ label: 'Stop pumps', enabled: true, lit: true });
    expect(at(130, 0.4).helper).toContain('Stop pumps');
    expect(at(0, 0.4).actions.flowCheck).toMatchObject({ label: 'Shut choke', enabled: true, lit: true });
    expect(at(0, 0.4).helper).toContain('Shut choke');
    expect(at(0, 0).actions.flowCheck).toEqual({ label: 'Flow check', enabled: false, hold: false });
    expect(at(0, 0).helper).toContain('Reading the gauges');
  });
});

describe('the kill traces', () => {
  it('keep one circulation, a point every so many strokes, and start again on the next', () => {
    const s = shutInOnAKick();
    const chart = cabView(s, 'oilfield', STILL, 'spp').killSheet.chart!;
    const trace = new KillTrace();
    trace.record(chart); // the pumps off: nothing to draw yet
    expect(trace.samples).toHaveLength(0);
    for (let strokes = 0; strokes <= 1000; strokes++) trace.record({ ...chart, id: 'a', total: 1000, strokes, dp: 700, casing: 300 });
    expect(trace.samples.length).toBeGreaterThan(100);
    expect(trace.samples.length).toBeLessThan(200);
    trace.record({ ...chart, id: 'b', total: 1000, strokes: 0, dp: 650, casing: 280 });
    expect(trace.samples).toEqual([{ strokes: 0, dp: 650, casing: 280 }]);
  });
});

describe('chart scales', () => {
  it('puts round numbers in the player\u2019s units, no more than asked for', () => {
    expect(axisTicks(0, 260, 1, 5).map((k) => k.text)).toEqual(['0', '100', '200']);
    const metric = axisTicks(8, 14, 119.826, 6);
    expect(metric.map((k) => k.text)).toEqual(['1,000', '1,200', '1,400', '1,600']);
    expect(metric[0]!.at).toBeCloseTo(1000 / 119.826, 6);
    expect(axisTicks(5, 5, 1, 4)).toEqual([]);
  });
});

describe('the kick report', () => {
  const kick: KickRecord = {
    shutInAt: 3600,
    sizeBbl: 8.4,
    sidppPsi: 260,
    sicpPsi: 410,
    maxCasingPsi: 520,
    maaspPsi: 640,
    method: 'waitWeight',
    deadAt: 3600 + 5.5 * 3600,
    openedAt: null,
    openedLive: false,
  };

  it('writes one line per kick (its grade is a chip beside it)', () => {
    const line = kickLine(kick, 1, formatter('oilfield'));
    expect(line).toBe('Kick 1: 8.4 bbl, Wait and weight, casing peaked at 520 psi, limit 640 psi, dead in 5.5 h.');
  });

  it('calls a live opening a write-up', () => {
    const line = kickLine({ ...kick, method: null, deadAt: null, openedAt: 4000, openedLive: true }, 2, formatter('metric'));
    expect(line).toContain('Kick 2:');
    expect(line).toContain('no kill');
    expect(line).toContain('opened up live');
    expect(line).not.toMatch(/\{\w+\}|NaN/);
  });

  it('lists the kicks on the end-of-well card', () => {
    const s = shutInOnAKick();
    s.mode = 'done';
    const v = cabView(s, 'oilfield', STILL, 'spp');
    expect(v.done?.kicks).toHaveLength(1);
    expect(v.done?.kicks[0]?.text).toMatch(/^Kick 1: /);
    expect(v.done?.kicks[0]?.grade).toMatch(/^(Good|Fair|Write-up)$/);
  });
});
