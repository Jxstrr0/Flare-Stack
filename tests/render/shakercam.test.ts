// The shaker camera's monitor in the corner of the 3D window (src/render/shakercam.ts).

import { describe, expect, it } from 'vitest';
import lease from '../../src/data/tuning/lease.json';
import * as THREE from 'three';
import { CAMERAS, autoCamera, createShakerCam, monitorBox, nextCamera, pictureDue } from '../../src/render/shakercam';

const S = lease.shakerCam;
const whole = { bottom: -1, top: 1 };

describe('where the monitor sits', () => {
  it('goes top right of the clear part, at the camera picture shape', () => {
    // A landscape cab window, 450 x 210, with chips on top and tabs below.
    const clear = { bottom: -0.55, top: 0.6 };
    const box = monitorBox(450, 210, clear)!;
    expect(box).not.toBeNull();
    expect(box.x + box.w).toBe(450 - S.marginCss);
    const top = 210 - box.y - box.h;
    expect(top).toBeCloseTo(((1 - clear.top) / 2) * 210 + S.marginCss, 0);
    // Inside the clear part.
    expect(top + box.h).toBeLessThanOrEqual(((1 - clear.bottom) / 2) * 210 - S.marginCss + 1);
    expect(box.w / box.h).toBeCloseTo(S.widthPx / S.heightPx, 1);
  });

  it('is at most maxCss wide on a big screen', () => {
    expect(monitorBox(1280, 720, whole)!.w).toBe(S.maxCss);
  });

  it('stays small, in the same corner, while nothing is happening', () => {
    const quiet = monitorBox(1280, 720, whole, 0)!;
    const full = monitorBox(1280, 720, whole, 1)!;
    expect(quiet.w).toBe(Math.round(S.maxCss * S.quietShare));
    expect(quiet.x + quiet.w).toBe(full.x + full.w);
    expect(quiet.y + quiet.h).toBe(full.y + full.h);
  });

  it('shrinks to fit a short clear part', () => {
    const box = monitorBox(800, 200, { bottom: -0.2, top: 0.8 })!;
    // The clear part is 100 px tall: the monitor fits inside its margins.
    expect(box.h).toBeLessThanOrEqual(100 - 2 * S.marginCss);
  });

  it('hides when there is no room (a small phone held upright)', () => {
    expect(monitorBox(360, 80, whole)).toBeNull();
    expect(monitorBox(360, 400, { bottom: 0.3, top: 0.5 })).toBeNull();
    expect(monitorBox(S.minWidthCss - 1, 400, whole)).toBeNull();
  });
});

describe('pictures a second', () => {
  it('takes the first picture at once, then fps a second', () => {
    expect(pictureDue(null, S.fps)).toBe(true);
    expect(pictureDue(0.5 / S.fps, S.fps)).toBe(false);
    expect(pictureDue(1 / S.fps, S.fps)).toBe(true);
  });
});

describe('the camera', () => {
  it('stands over the shakers and looks down at their screens', () => {
    const cam = createShakerCam(5.5);
    expect(cam.camera.position.y).toBeCloseTo(-5.5 + S.at[1]!);
    const ahead = cam.camera.getWorldDirection(cam.camera.position.clone());
    expect(ahead.y).toBeLessThan(0);
    // Back up the screens (x about -10.6, z about 7) from past the end the cuttings fall off.
    expect(ahead.x).toBeGreaterThan(0);
    expect(ahead.z).toBeLessThan(0);
    cam.resize(450, 210, whole);
    expect(cam.box).not.toBeNull();
    cam.resize(360, 60, whole);
    expect(cam.box).toBeNull();
    cam.dispose();
  });

  it('turns to another view for a while and back to the shakers', () => {
    const cam = createShakerCam(4.2);
    const home = cam.camera.position.clone();
    const cellar = { at: new THREE.Vector3(2.7, -1, 2.9), look: new THREE.Vector3(0, -3, 0) };
    cam.look('bop', cellar);
    expect(cam.camera.position.distanceTo(cellar.at)).toBeCloseTo(0);
    cam.look('shakers', cellar);
    expect(cam.camera.position.distanceTo(home)).toBeCloseTo(0);
    cam.dispose();
  });
});

describe('which machine the camera shows', () => {
  it('turns by itself, and never before the lamps', () => {
    expect(autoCamera({ closing: false, shutIn: false, lamp: false })).toBe('shakers');
    expect(autoCamera({ closing: false, shutIn: false, lamp: true })).toBe('pits');
    expect(autoCamera({ closing: true, shutIn: true, lamp: true })).toBe('bop');
    expect(autoCamera({ closing: false, shutIn: true, lamp: true })).toBe('choke');
  });

  it('goes round every machine by hand, but for the BOP offshore', () => {
    const round = (bop: boolean): string[] => {
      const seen = [CAMERAS[0] as (typeof CAMERAS)[number]];
      while (seen.length < 9) {
        const next = nextCamera(seen[seen.length - 1]!, bop);
        if (next === seen[0]) break;
        seen.push(next);
      }
      return seen;
    };
    expect(round(true)).toEqual([...CAMERAS]);
    expect(round(false)).toEqual(CAMERAS.filter((c) => c !== 'bop'));
  });
});
