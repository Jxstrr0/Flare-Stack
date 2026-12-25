// Which rig kit style (src/data/rig/kit.json) draws each of the game's rigs
// (src/data/rigs.json) under rig v2. The land rigs have their own; the
// jackup and the semi share one, the heavy's floor and mast on a rig's deck
// (tools/blender/rigkit/afloat.py) with the hull under it (src/render/site.ts),
// the drillship has its own (ship.py), and the Arctic rig uses the double's,
// as its rules page says (docs/rules/FROSTBANK.md).
//
// A style shows only once its pack is on the assets host (kit-packs.json
// names it); until then the rig draws as the single, as before.

import kit from '../../data/rig/kit.json';
import packs from '../../data/rig/kit-packs.json';

export type KitStyle = keyof typeof kit.rigs;
export type KitSizes = (typeof kit.rigs)[KitStyle] & { rampRun?: number };

const STYLE_OF: Record<string, KitStyle> = {
  single: 'single',
  double: 'double',
  triple: 'triple',
  heavy: 'heavy',
  jackup: 'offshore',
  semi: 'offshore',
  drillship: 'drillship',
  arctic: 'double',
};

/** The kit style for a rig id, falling back to the single while its pack isn't out yet. */
export function kitStyle(rig: string): KitStyle {
  const style = STYLE_OF[rig] ?? 'single';
  return style in packs.packs ? style : 'single';
}

/** A style's sizes, in metres in the game's frame (kit.json). */
export function kitSizes(style: KitStyle): KitSizes {
  return kit.rigs[style];
}

/** How far the V-door ramp runs out to the catwalk (tools/blender/rigkit/land.py catwalk). */
export function rampRun(style: KitStyle): number {
  return kitSizes(style).rampRun ?? 11;
}

/** How far a mast leg stands from the middle, `y` metres up: the mast tapers. */
export function mastHalfAt(style: KitStyle, y: number): number {
  const k = kitSizes(style);
  return k.mastBaseHalf + (k.mastTopHalf - k.mastBaseHalf) * (y / k.mastHeight);
}
