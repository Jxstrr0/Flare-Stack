// The mud hose between the standpipe and the top drive (src/render/gear/mudhose.ts).

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import render from '../../src/data/tuning/render.json';
import { createMudHose, hoseAt } from '../../src/render/gear/mudhose';
import { createMachineKit } from '../../src/render/machine';
import { kitSizes, type KitStyle } from '../../src/render/rigkit/style';

const [ex, ey, ez] = render.rig.mudHoseAt as [number, number, number];
const kit = createMachineKit(true);
const styles: KitStyle[] = ['single', 'double', 'triple', 'heavy'];

describe('the mud hose', () => {
  it('stays bolted to both ends and off the floor, wherever the top drive is', () => {
    for (const style of styles) {
      const low = new THREE.Vector3(ex, render.rig.stickUp + ey, ez);
      const hose = createMudHose(kit, style, low);
      const top = hose.from;
      // From right down to well past the gooseneck.
      for (let y = low.y; y < kitSizes(style).standpipeTop + 4; y += 0.5) {
        const end = new THREE.Vector3(ex, y, ez);
        expect(hoseAt(top, end, hose.longM, 0).distanceTo(top)).toBeLessThan(1e-6);
        expect(hoseAt(top, end, hose.longM, hose.longM).distanceTo(end)).toBeLessThan(1e-6);
        for (let k = 0; k <= 60; k++) expect(hoseAt(top, end, hose.longM, (k / 60) * hose.longM).y).toBeGreaterThan(1.9);
      }
    }
  });

  it('keeps its length and has no kink as the loop opens and closes', () => {
    const low = new THREE.Vector3(ex, render.rig.stickUp + ey, ez);
    const top = new THREE.Vector3(1.6, 13.85, 1.3);
    const hose = createMudHose(kit, 'single', low);
    for (const y of [low.y, 7, 12]) {
      const end = new THREE.Vector3(ex, y, ez);
      const at = Array.from({ length: 101 }, (_, k) => hoseAt(top, end, hose.longM, (k / 100) * hose.longM));
      const long = at.slice(1).reduce((sum, p, k) => sum + p.distanceTo(at[k]!), 0);
      expect(long / hose.longM).toBeGreaterThan(0.95);
      expect(long / hose.longM).toBeLessThan(1.08);
      for (let k = 1; k < 100; k++) {
        const a = at[k]!.clone().sub(at[k - 1]!).angleTo(at[k + 1]!.clone().sub(at[k]!));
        expect(a).toBeLessThan(0.45);
      }
    }
  });

  it('settles after the top drive stops, and never flies off at Skip', () => {
    const low = new THREE.Vector3(ex, render.rig.stickUp + ey, ez);
    const hose = createMudHose(kit, 'single', low);
    const middle = (): THREE.Vector3 => {
      const bones = (hose.mesh as THREE.SkinnedMesh).skeleton.bones;
      const n = Math.floor(bones.length / 2);
      return new THREE.Vector3(0, (-n * hose.longM) / (bones.length - 1), 0).applyMatrix4(bones[n]!.matrix);
    };
    const go = (y: number, dt: number): THREE.Vector3 => {
      hose.update({ end: new THREE.Vector3(ex, y, ez), spm: 0, psi: 0, wind: 0, dt, still: false });
      return middle();
    };
    go(low.y, 1 / 30);
    // A jump from one end of the mast to the other between two frames.
    go(14, 1 / 30);
    for (let i = 0; i < 90; i++) {
      const p = go(14, 1 / 30);
      expect(Math.abs(p.x)).toBeLessThan(2.6);
      expect(Math.abs(p.z)).toBeLessThan(2.6);
    }
    for (let i = 0; i < 400; i++) go(14, 1 / 30);
    const rest = go(14, 1 / 30);
    expect(rest.distanceTo(go(14, 1 / 30))).toBeLessThan(1e-3);
  });
});
