// Night shift lighting (src/render/night.ts): the sodium floods' warm-up,
// the flare's size, the beams' haze and the frost on the glass.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import tuning from '../../src/data/tuning/night.json';
import { beamOpacity, createNightFx, flareHeight, frostTarget, frostTexture, sodiumLevel, stepFrost, type NightInput } from '../../src/render/night';

describe('sodium floods', () => {
  it('are dark when off and strike dim', () => {
    expect(sodiumLevel(null).level).toBe(0);
    expect(sodiumLevel(0).level).toBeCloseTo(tuning.sodium.startLevel);
    expect(sodiumLevel(0).warm).toBe(0);
  });

  it('warm up steadily to full over warmMinutes', () => {
    let last = -1;
    for (let m = 0; m <= tuning.sodium.warmMinutes; m += 0.25) {
      const { level } = sodiumLevel(m);
      expect(level).toBeGreaterThanOrEqual(last);
      last = level;
    }
    expect(sodiumLevel(tuning.sodium.warmMinutes).level).toBeCloseTo(1);
    expect(sodiumLevel(tuning.sodium.warmMinutes * 3).level).toBeCloseTo(1);
  });
});

describe('the flare', () => {
  it('keeps its pilot lit with no gas', () => {
    expect(flareHeight(0, 0)).toBeCloseTo(tuning.flare.pilotM);
  });

  it('grows with gas sent to the flare and caps at full size', () => {
    expect(flareHeight(tuning.flare.ventBblMin / 2, 0)).toBeGreaterThan(tuning.flare.pilotM);
    expect(flareHeight(tuning.flare.ventBblMin, 0)).toBeCloseTo(tuning.flare.maxM);
    expect(flareHeight(99, 99999)).toBeCloseTo(tuning.flare.maxM);
  });

  it('grows only a little from background gas at the shakers', () => {
    const h = flareHeight(0, 99999);
    expect(h).toBeGreaterThan(tuning.flare.pilotM);
    expect(h).toBeLessThan(tuning.flare.pilotM + (tuning.flare.maxM - tuning.flare.pilotM) * 0.5);
  });

  it('ignores a negative rate (a new tour resetting its count)', () => {
    expect(flareHeight(-5, -5)).toBeCloseTo(tuning.flare.pilotM);
  });
});

describe('beams in the air', () => {
  it('are faint on a clear mild night and stronger in snow and frost', () => {
    const clear = beamOpacity(0, 40);
    expect(clear).toBeCloseTo(tuning.beams.clearHaze);
    expect(beamOpacity(1, 40)).toBeGreaterThan(clear);
    expect(beamOpacity(0, -20)).toBeGreaterThan(clear);
    expect(beamOpacity(1, -20)).toBeLessThanOrEqual(tuning.beams.maxOpacity);
  });
});

describe('frost on the glass', () => {
  it('forms only on a cold, dark pane', () => {
    expect(frostTarget(tuning.frost.startF + 1, 1)).toBe(0);
    expect(frostTarget(-30, 0)).toBe(0);
    expect(frostTarget(tuning.frost.fullF, 1)).toBeCloseTo(1);
    expect(frostTarget((tuning.frost.startF + tuning.frost.fullF) / 2, 1)).toBeCloseTo(0.5);
  });

  it('grows slowly and clears faster', () => {
    const up = stepFrost(0, 1, tuning.frost.growMinutes / 2);
    expect(up).toBeCloseTo(0.5);
    const down = stepFrost(1, 0, tuning.frost.clearMinutes / 2);
    expect(down).toBeCloseTo(0.5);
    expect(stepFrost(0.3, 1, 0)).toBe(0.3);
    expect(stepFrost(0.9, 1, 9999)).toBe(1);
    expect(stepFrost(0.2, 0, 9999)).toBe(0);
  });

  it('keeps the heater patch in the middle clear even when fully frosted', () => {
    const tex = frostTexture(64, 32);
    const data = tex.image.data as Uint8Array;
    const reachAt = (u: number, v: number): number => {
      const x = Math.floor(u * 63);
      const y = Math.floor(v * 31);
      return data[(y * 64 + x) * 4 + 1]! / 255;
    };
    const front = 1 - tuning.frost.clearCentre;
    // The middle reaches beyond the frost's furthest front; the corners don't.
    expect(reachAt(0.5, 0.45)).toBeGreaterThan(front);
    expect(reachAt(0.02, 0.02)).toBeLessThan(0.3);
    expect(reachAt(0.98, 0.98)).toBeLessThan(0.3);
  });
});

describe('the night effects', () => {
  const input = (over: Partial<NightInput> = {}): NightInput => ({
    seconds: 0,
    floods: true,
    dark: 1,
    airTempF: 40,
    snowfall: 0,
    ventedBbl: 0,
    gasUnits: 0,
    lit: new THREE.Color(0.2, 0.2, 0.2),
    camera: new THREE.PerspectiveCamera(50, 1, 0.1, 100),
    flicker: 0,
    dt: 1 / 30,
    ...over,
  });

  it('finds the floods already warm when a tour opens after dark', () => {
    const fx = createNightFx();
    expect(fx.update(input()).floodLevel).toBeCloseTo(1);
    fx.dispose();
  });

  it('warms the floods from dim when they come on at dusk', () => {
    const fx = createNightFx();
    fx.update(input({ floods: false, dark: 0.3 }));
    expect(fx.update(input({ seconds: 10, floods: true })).floodLevel).toBeLessThan(0.3);
    const later = fx.update(input({ seconds: 10 + tuning.sodium.warmMinutes * 60 }));
    expect(later.floodLevel).toBeCloseTo(1);
    fx.dispose();
  });

  it('shows the floods warm and the frost grown at once when the sky hour is pinned (photo mode)', () => {
    const fx = createNightFx();
    // Daytime with the tour's clock stopped (paused), then the Sky button picks a cold night.
    fx.update(input({ seconds: 100, floods: false, dark: 0, airTempF: -10 }));
    const night = fx.update(input({ seconds: 100, floods: true, dark: 1, airTempF: -10, settled: true }));
    expect(night.floodLevel).toBeCloseTo(1);
    expect(fx.state.frost).toBeCloseTo(frostTarget(-10, 1));
    fx.dispose();
  });

  it('grows the flame while gas is vented to the flare, then settles back to the pilot', () => {
    const fx = createNightFx();
    fx.update(input());
    let vented = 0;
    // Two bbl a minute going to the flare for ten game minutes, a frame a game second.
    for (let s = 1; s <= 600; s++) {
      vented += 2 / 60;
      fx.update(input({ seconds: s, ventedBbl: vented, dt: 0.1 }));
    }
    expect(fx.state.flameM).toBeGreaterThan(tuning.flare.maxM * 0.9);
    for (let s = 601; s <= 1800; s++) fx.update(input({ seconds: s, ventedBbl: vented, dt: 0.1 }));
    expect(fx.state.flameM).toBeLessThan(tuning.flare.pilotM + 0.2);
    fx.dispose();
  });

  it('frosts the glass on a cold night, and a tour loading on one starts frosted', () => {
    const fx = createNightFx();
    fx.update(input({ airTempF: -10 }));
    expect(fx.state.frost).toBeCloseTo(1);
    expect(fx.frostView.visible).toBe(true);
    // Sunrise: it clears over clearMinutes.
    fx.update(input({ seconds: 60, airTempF: -10, dark: 0 }));
    fx.update(input({ seconds: 60 + tuning.frost.clearMinutes * 60, airTempF: -10, dark: 0 }));
    expect(fx.state.frost).toBe(0);
    expect(fx.frostView.visible).toBe(false);
    fx.dispose();
  });
});
