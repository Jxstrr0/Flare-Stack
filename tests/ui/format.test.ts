// The units module: oilfield by default, metric for display only.

import { describe, expect, it } from 'vitest';
import type { RadioCall } from '../../src/sim/radio';
import { formatter, num, radioValue, signed } from '../../src/ui/format';
import { radioView } from '../../src/ui/view';

describe('numbers', () => {
  it('use Canadian English separators and never show -0', () => {
    expect(num(4500)).toBe('4,500');
    expect(num(11.564, 2)).toBe('11.56');
    expect(num(-0.001, 1)).toBe('0.0');
    expect(signed(2.5, 1)).toBe('+2.5');
    expect(signed(0.01, 1)).toBe('0.0');
    expect(signed(-3, 1)).toBe('-3.0');
  });

  it('show money with a sign in front of the dollar', () => {
    const f = formatter('oilfield');
    expect(f.money(41936)).toBe('$41,936');
    expect(f.money(-1200)).toBe('-$1,200');
    expect(f.moneyPerDepth(91.4)).toBe('$91/ft');
    expect(formatter('metric').moneyPerDepth(91.4)).toBe('$300/m');
  });

  it('shorten money over $10 million for small readouts', () => {
    const f = formatter('oilfield');
    expect(f.moneyShort(9_999_999)).toBe('$9,999,999');
    expect(f.moneyShort(23_882_425)).toBe('$23.88M');
    expect(f.moneyShort(-12_500_000)).toBe('-$12.50M');
  });
});

describe('oilfield units', () => {
  const f = formatter('oilfield');
  it('are ft, ppg, psi, bbl, gpm, klb and °F', () => {
    expect(f.full(f.depth, 4500)).toBe('4,500 ft');
    expect(f.full(f.density, 11.3)).toBe('11.30 ppg');
    expect(f.full(f.pressure, 2705)).toBe('2,705 psi');
    expect(f.full(f.volume, 12.34)).toBe('12.3 bbl');
    expect(f.full(f.gain, 5)).toBe('+5.0 bbl');
    expect(f.full(f.flow, 850)).toBe('850 gpm');
    expect(f.full(f.weight, 35)).toBe('35 klb');
    expect(f.full(f.temperature, 120)).toBe('120 °F');
  });
});

describe('the metric switch', () => {
  const f = formatter('metric');
  it('converts for display: m, kg/m³, kPa, m³, L/min, kdaN, °C', () => {
    expect(f.full(f.depth, 1000)).toBe('305 m');
    expect(f.full(f.density, 10)).toBe('1,198 kg/m³');
    expect(f.full(f.pressure, 1000)).toBe('6,895 kPa');
    expect(f.full(f.volume, 10)).toBe('1.59 m³');
    expect(f.full(f.flow, 850)).toBe('3,218 L/min');
    expect(f.full(f.weight, 35)).toBe('15.6 kdaN');
    expect(f.full(f.temperature, 212)).toBe('100 °C');
    expect(f.full(f.rate, 100)).toBe('30 m/hr');
  });

  it('reaches radio lines too, by the value names the sim uses', () => {
    expect(radioValue(f, 'depthFt', 4600)).toBe('1,402 m');
    expect(radioValue(f, 'ppg', 11.5)).toBe('1,378 kg/m³');
    expect(radioValue(formatter('oilfield'), 'pct', 25.4)).toBe('25%');
    expect(radioValue(f, 'name', 'shale')).toBe('shale');
  });

  it('gives a radio call\u2019s depth, pressure and volume their unit once, in the player\u2019s units', () => {
    const say = (key: string, params: Record<string, number | string>, units: 'metric' | 'oilfield') =>
      radioView({ id: 1, key, speaker: 'toolpush', urgency: 'warn', params, at: 0 } as unknown as RadioCall, formatter(units)).text;
    expect(say('radio.chairStart', { rig: 'Sundog 12', ft: 4550 }, 'oilfield')).toContain('a sand at 4,550 ft with');
    expect(say('radio.chairStart', { rig: 'Sundog 12', ft: 4550 }, 'metric')).toContain('a sand at 1,387 m with');
    expect(say('radio.roadGone', { ft: 480 }, 'metric')).toContain('the shoe at 146 m and');
    expect(say('radio.clfRead', { clf: 180, start: 640, spm: 30 }, 'oilfield')).toMatch(/is 180 psi\. .* casing at 640 psi, not/);
    expect(say('radio.clfRead', { clf: 180, start: 640, spm: 30 }, 'metric')).not.toMatch(/psi| 640/);
    expect(say('radio.clfSlow', { clf: 180, start: 640, spm: 20 }, 'metric')).toMatch(/casing at 4,4\d\d kPa\./);
    expect(say('radio.riserUnloadDiverted', { bbl: 120 }, 'oilfield')).toMatch(/About 120(\.0)? bbl of mud/);
    expect(say('radio.riserUnloadDiverted', { bbl: 120 }, 'metric')).not.toContain('bbl');
  });
});
