import { describe, expect, it } from 'vitest';
import { frozenShare, hash01, lightningAt, weatherAt } from '../../src/render/weather';
import { wipeAge, wiperDwell } from '../../src/render/rainglass';
import render from '../../src/data/tuning/render.json';

describe('3D window weather', () => {
  it('hashes to a stable number from 0 to 1', () => {
    expect(hash01('abc')).toBe(hash01('abc'));
    expect(hash01('abc')).not.toBe(hash01('abd'));
    for (let i = 0; i < 200; i++) {
      const v = hash01(`s${i}`);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('gives the same weather for the same tour, date and hour', () => {
    expect(weatherAt('seed-1', 11, 2, 9.5)).toEqual(weatherAt('seed-1', 11, 2, 9.5));
  });

  it('stays in range and never snows in July', () => {
    for (let d = 1; d <= 28; d++) {
      for (let h = 0; h < 24; h += 0.5) {
        for (const month of [1, 7, 11]) {
          const w = weatherAt(`tour-${d}`, month, d, h);
          for (const v of [w.cloud, w.snowfall, w.cover, w.rain, w.storm, w.fog, w.blow]) {
            expect(v).toBeGreaterThanOrEqual(0);
            expect(v).toBeLessThanOrEqual(1);
          }
          if (month === 7) expect(w.snowfall).toBe(0);
        }
      }
    }
  });

  it('snows on some winter days and the ground whitens while it falls', () => {
    let snowDays = 0;
    for (let d = 1; d <= 28; d++) {
      const hours = Array.from({ length: 48 }, (_, i) => weatherAt('winter', 12, d, i / 2));
      if (hours.some((w) => w.snowfall > 0)) {
        snowDays++;
        const peak = hours.findIndex((w) => w.snowfall > 0);
        expect(hours[47]!.cover).toBeGreaterThanOrEqual(hours[Math.max(0, peak - 1)]!.cover);
      }
    }
    expect(snowDays).toBeGreaterThan(3);
    expect(snowDays).toBeLessThan(25);
  });

  it('can be pinned for testing', () => {
    expect(weatherAt('x', 11, 2, 12, 'snow').snowfall).toBeGreaterThan(0);
    expect(weatherAt('x', 11, 2, 12, 'clear').cloud).toBe(0);
  });

  it('rains in summer, storms only in summer, and blows snow only with snow lying', () => {
    let rainDays = 0;
    for (let d = 1; d <= 28; d++) {
      const july = Array.from({ length: 48 }, (_, i) => weatherAt(`summer-${d}`, 7, d, i / 2));
      if (july.some((w) => w.rain > 0)) rainDays++;
      for (const w of july) {
        expect(w.storm).toBeLessThanOrEqual(w.rain);
        expect(w.blow).toBe(0);
      }
      for (let h = 0; h < 24; h += 2) expect(weatherAt(`winter-${d}`, 1, d, h).storm).toBe(0);
    }
    expect(rainDays).toBeGreaterThan(2);
    expect(rainDays).toBeLessThan(20);
  });

  it('turns rain to sleet as the air nears freezing', () => {
    const [cold, warm] = render.weather.wet.sleetF;
    expect(frozenShare(warm! + 5)).toBe(0);
    expect(frozenShare(cold! - 5)).toBe(1);
    expect(frozenShare((cold! + warm!) / 2)).toBeCloseTo(0.5);
  });

  it('pins rain, storms, fog and blowing snow for testing', () => {
    expect(weatherAt('x', 7, 2, 12, 'rain').rain).toBeGreaterThan(0);
    expect(weatherAt('x', 7, 2, 12, 'storm').storm).toBeGreaterThan(0);
    expect(weatherAt('x', 7, 2, 12, 'fog').fog).toBeGreaterThan(0);
    expect(weatherAt('x', 1, 2, 12, 'blow').blow).toBeGreaterThan(0);
  });

  it('flashes lightning only in a storm after dark, at most once a slot', () => {
    const L = render.sky.lightning;
    expect(lightningAt(100, 1, 0, 's').light).toBe(0); // broad day
    expect(lightningAt(100, 0, 1, 's').light).toBe(0); // no storm
    // Over ten minutes of a night storm: some flashes, each in its own slot.
    const lit = new Set<number>();
    for (let t = 0; t < 600; t += 0.05) {
      const f = lightningAt(t, 1, 1, 'storm');
      if (f.light > 0.5) lit.add(f.slot);
    }
    expect(lit.size).toBeGreaterThan(10);
    expect(lit.size).toBeLessThanOrEqual(Math.ceil(600 / L.slotS));
  });

  it("works out where the wiper has been", () => {
    const S = render.cabin.rainGlass;
    // Straight up the blade passes a quarter stroke out and three quarters back.
    expect(wipeAge(0, S.strokeS * 0.25 + 0.1, S.strokeS, 1)).toBeCloseTo(0.1);
    expect(wipeAge(0, S.strokeS * 0.75 + 0.2, S.strokeS, 1)).toBeCloseTo(0.2);
    // Outside the sweep it never passes.
    expect(wipeAge(Math.PI / 2, 1, S.strokeS, 1)).toBe(Infinity);
    // Harder rain, faster wiper.
    expect(wiperDwell(0.9)).toBeLessThan(wiperDwell(0.5));
    expect(wiperDwell(0.5)).toBeLessThan(wiperDwell(0.2));
  });
});
