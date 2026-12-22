import { describe, expect, it } from 'vitest';
import tuning from '../../src/data/tuning/render.json';
import { HoistMotion, crownTurn, drumTurn, lineIn, lineLay, travellingTurn, type HoistInput } from '../../src/render/hoistmotion';

const H = tuning.hoist;

describe('the drilling line', () => {
  it('takes in a metre a fall, and the fast line runs at the drum and the front crown sheave alike', () => {
    expect(lineIn(3)).toBeCloseTo(3 * H.lines, 9);
    expect(drumTurn(lineIn(3)) * H.drumRadius).toBeCloseTo(crownTurn(H.lines / 2, 3) * H.sheaveRadius, 9);
  });

  it('turns each sheave faster the nearer the fast line, and the dead one not at all', () => {
    expect(crownTurn(0, 5)).toBe(0);
    for (let k = 0; k < H.lines / 2; k++) {
      expect(travellingTurn(k, 5)).toBeGreaterThan(crownTurn(k, 5));
      expect(crownTurn(k + 1, 5)).toBeGreaterThan(travellingTurn(k, 5));
    }
  });

  it('lays the line across the drum and back without a jump', () => {
    let last = lineLay(0);
    expect(last).toBe(-1);
    for (let m = 0; m < 400; m += 0.25) {
      const at = lineLay(m);
      expect(Math.abs(at)).toBeLessThanOrEqual(1 + 1e-9);
      expect(Math.abs(at - last)).toBeLessThan(0.02);
      last = at;
    }
  });
});

describe('turning and strain', () => {
  const easy: HoistInput = { blockMps: 0, rpm: 120, strain: 0.3, stalled: false, load: 0.4, onSlips: false };
  const run = (m: HoistMotion, input: HoistInput, seconds: number, fps = 30) => {
    const looks = [];
    for (let i = 0; i < seconds * fps; i++) looks.push(m.step(input, 1 / fps, false));
    return looks;
  };

  it('turns the pipe clockwise at its rpm once it is up to speed', () => {
    const m = new HoistMotion();
    run(m, easy, 3);
    const a = m.step(easy, 1 / 30, false);
    const b = run(m, easy, 1).at(-1)!;
    expect(b.rpm).toBeCloseTo(120, 0);
    expect((b.turn - a.turn) / (Math.PI * 2)).toBeCloseTo(2, 1);
  });

  it('drags and surges near the torque limit, and shakes; an easy hole does neither', () => {
    const spread = (strain: number) => {
      const m = new HoistMotion();
      run(m, { ...easy, strain }, 3);
      const looks = run(m, { ...easy, strain }, 5);
      const rpm = looks.map((l) => l.rpm);
      return { rpm: Math.max(...rpm) - Math.min(...rpm), shake: Math.max(...looks.map((l) => Math.abs(l.shakeX))) };
    };
    expect(spread(0.3).rpm).toBeLessThan(1);
    expect(spread(0.97).rpm).toBeGreaterThan(60);
    expect(spread(0.97).shake).toBeGreaterThan(spread(0.3).shake * 3);
  });

  it('winds the pipe up in a stall, and stops it', () => {
    const m = new HoistMotion();
    run(m, easy, 2);
    const stalled = { ...easy, stalled: true, strain: 1 };
    run(m, stalled, 6);
    const a = m.step(stalled, 1 / 30, false).turn;
    expect(run(m, stalled, 1).at(-1)!.turn - a).toBeLessThan(0.05);
  });

  it('dips as the hook takes the weight, a few centimetres, and comes back', () => {
    const m = new HoistMotion();
    run(m, { ...easy, onSlips: true, load: 1 }, 2);
    const looks = run(m, { ...easy, load: 1 }, 8);
    const dips = looks.map((l) => l.dipM);
    expect(Math.max(...dips)).toBeGreaterThan(0.02);
    expect(Math.max(...dips)).toBeLessThan(0.15);
    expect(Math.abs(dips.at(-1)!)).toBeLessThan(0.005);
  });

  it('holds everything still with reduced motion', () => {
    const look = new HoistMotion().step({ ...easy, strain: 1 }, 1 / 30, true);
    expect({ ...look, turn: 0 }).toEqual({ turn: 0, rpm: 0, dipM: 0, shakeX: 0, shakeZ: 0, twist: 0, linkSwing: 0, loopSwing: 0, loopHeave: 0 });
  });
});
