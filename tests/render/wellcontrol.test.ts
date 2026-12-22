// Well control in the 3D window (src/render/wellcontrol.ts): gas cut mud at
// the table and the BOP closing in the cellar.

import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import render from '../../src/data/tuning/render.json';
import { boreLevel, cellarShowing, createWellControl, type WellControlInput } from '../../src/render/wellcontrol';
import { stackTop } from '../../src/render/gear/bop';
import { createMachineKit } from '../../src/render/machine';

const W = render.wellControl;
const kit = createMachineKit(true);

const input = (over: Partial<WellControlInput>): WellControlInput => ({
  flowOutBblMin: 0,
  gpm: 0,
  gasUnits: 0,
  shutIn: false,
  oilMud: false,
  lit: new THREE.Color(1, 1, 1),
  time: 0,
  dt: 1 / 30,
  still: false,
  ...over,
});

describe('gas cut mud at the table', () => {
  it('shows nothing while the well gives back only what the pumps put in', () => {
    expect(boreLevel(0, 0)).toBe(0);
    expect(boreLevel(600 / 42, 600)).toBe(0);
  });

  it('comes up the bore on a flowing flow check and spills over on a strong flow', () => {
    const trickle = boreLevel(W.startBblMin + 0.5, 0);
    expect(trickle).toBeGreaterThan(0);
    expect(trickle).toBeLessThan(1);
    expect(boreLevel(W.fullBblMin, 0)).toBeCloseTo(1);
    expect(boreLevel(W.spillBblMin, 0)).toBeCloseTo(2);
    expect(boreLevel(100, 0)).toBe(2);
  });

  it('counts only the flow over the pumps while circulating', () => {
    expect(boreLevel(600 / 42 + W.fullBblMin, 600)).toBeCloseTo(1);
  });

  it('eases up, drains back when the well is shut in, and hides', () => {
    const wc = createWellControl(kit, 4.2);
    wc.update(input({})); // first frame
    for (let i = 0; i < 300; i++) wc.update(input({ flowOutBblMin: W.spillBblMin }));
    expect(wc.level).toBeGreaterThan(1.9);
    expect(wc.group.getObjectByName('gas-cut-mud')!.visible).toBe(true);
    for (let i = 0; i < 300; i++) wc.update(input({ flowOutBblMin: W.spillBblMin, shutIn: true }));
    expect(wc.level).toBeLessThan(0.02);
    expect(wc.group.getObjectByName('gas-cut-mud')!.visible).toBe(false);
    wc.dispose();
  });
});

describe('the BOP closing', () => {
  it('matches the rig kit stack: one ram body every 0.6 m, the annular on top', () => {
    const s = stackTop(2);
    expect(s.ramY).toHaveLength(2);
    expect(s.ramY[1]! - s.ramY[0]!).toBeCloseTo(0.6);
    expect(s.top).toBeGreaterThan(s.ramY[1]!);
  });

  it('closes the ram over ramSeconds after a shut-in and opens it again', () => {
    const wc = createWellControl(kit, 4.2);
    wc.setStack(2);
    wc.update(input({}));
    expect(wc.closed).toBe(0);
    const frames = Math.ceil((W.ramSeconds / 2) * 30);
    for (let i = 0; i < frames; i++) wc.update(input({ shutIn: true }));
    expect(wc.closed).toBeGreaterThan(0.3);
    expect(wc.closed).toBeLessThan(0.7);
    for (let i = 0; i < frames + 30; i++) wc.update(input({ shutIn: true }));
    expect(wc.closed).toBe(1);
    for (let i = 0; i < 2 * frames + 30; i++) wc.update(input({}));
    expect(wc.closed).toBe(0);
    wc.dispose();
  });

  it('starts closed on a tour loaded shut in, without the cellar camera', () => {
    const wc = createWellControl(kit, 4.2);
    wc.setStack(3);
    wc.update(input({ shutIn: true }));
    expect(wc.closed).toBe(1);
    expect(cellarShowing(wc.sinceShutIn)).toBe(false);
    wc.dispose();
  });

  it('turns the shaker camera to the cellar for a while after a shut-in', () => {
    const wc = createWellControl(kit, 4.2);
    wc.setStack(2);
    wc.update(input({}));
    expect(cellarShowing(wc.sinceShutIn)).toBe(false);
    wc.update(input({ shutIn: true }));
    expect(cellarShowing(wc.sinceShutIn)).toBe(true);
    for (let i = 0; i < W.cellarSeconds * 30 + 5; i++) wc.update(input({ shutIn: true }));
    expect(cellarShowing(wc.sinceShutIn)).toBe(false);
    wc.dispose();
  });

  it('keeps the cellar camera under the rig floor on every rig', () => {
    for (const [floor, rams] of [[4.2, 2], [5.5, 2], [7.6, 3], [9, 3]] as const) {
      const wc = createWellControl(kit, floor);
      wc.setStack(rams);
      expect(wc.cellarView.at.y).toBeLessThanOrEqual(-W.cellarCeiling);
      expect(wc.cellarView.look.y).toBeGreaterThan(-floor);
      wc.dispose();
    }
  });
});
