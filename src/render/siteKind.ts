// What a rig stands on, in words: the lease, Frostbank's walls, or the sea on
// legs, on columns or as a ship. Apart from src/render/site.ts, which builds
// it, because the sound of a rig move asks too, and that loads with the start
// screen: nothing here may import three.js (about 80 kB more to download
// before the game opens; npm run size checks).

import { RIGS, isArctic, type RigId } from '../sim/data';

/** The rigs that stand in the sea: on legs, on columns, or a ship. */
export type SeaSite = 'jackup' | 'semi' | 'ship';
export type SiteKind = 'land' | 'arctic' | SeaSite;

/** Whether a rig stands in the sea. */
export const atSea = (kind: SiteKind): kind is SeaSite => kind !== 'land' && kind !== 'arctic';

/** What a rig stands on: a ship's hull on thrusters, afloat on anchors with its BOP on the seabed, on legs with it on deck, Frostbank's walls, or the lease. */
export function siteOf(rig: RigId): SiteKind {
  const { offshore } = RIGS[rig];
  if (offshore) return offshore.thrusters ? 'ship' : offshore.bop === 'subsea' ? 'semi' : 'jackup';
  return isArctic(rig) ? 'arctic' : 'land';
}
