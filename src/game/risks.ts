// What an offered well may throw at the driller, for the job board (Kelbo,
// 21 Dec 2026: pay and risk before you take the well). Worked out from the
// well's forecast, the same one the plan screen shows, so it never gives
// away what the true rock hides. Words: career.risk.<id> in the string
// table. Pure.

import tuning from '../data/tuning/career.json';
import heat from '../data/tuning/heat.json';
import { REGIONS, RIGS, canFlow, deepestTvd, type WellSpec } from '../sim/data';
import { sectionsOf } from '../sim/plan';
import { wellTempF } from '../sim/seatour';

/** Every risk the board can name, the ones that change how you drill first. */
export const RISKS = ['iceRoad', 'station', 'riser', 'helium', 'sour', 'transition', 'narrowWindow', 'thinZone', 'heat', 'hydrate', 'highPressure', 'shallowWater', 'seas', 'salt', 'hardRock', 'gas'] as const;
export type Risk = (typeof RISKS)[number];

/** The gap between the plan's own mud and the weakest rock it touches, ppg, at the well's narrowest section. */
function narrowestWindowPpg(well: WellSpec): number {
  return Math.min(
    ...sectionsOf(well, well.casingPoints).map((s) => {
      const open = well.layers.filter((l) => l.baseFt > s.shoeFt && l.topFt < s.baseFt);
      return Math.min(s.shoeFracPpg, ...open.map((l) => l.fracPpg)) - s.autoMudPpg;
    }),
  );
}

/** The well's risks, in RISKS order (empty for a quiet well). */
export function risksOf(well: WellSpec): Risk[] {
  const line = tuning.board.risks;
  const region = REGIONS[well.region];
  const rig = RIGS[well.rig];
  const kickers = well.layers.filter(canFlow);
  const target = well.layers.find((l) => l.target);
  const is: Record<Risk, boolean> = {
    iceRoad: region?.iceRoad === true,
    station: rig.offshore?.thrusters === true,
    riser: rig.offshore?.bop === 'subsea',
    helium: well.helium === true,
    sour: well.layers.some((l) => (l.sour ?? 0) > 0),
    transition: well.possibleTransition !== undefined,
    narrowWindow: narrowestWindowPpg(well) < line.narrowWindowPpg,
    thinZone: well.path !== undefined && target !== undefined && target.baseFt - target.topFt <= line.thinZoneFt,
    heat: region !== undefined && wellTempF(well, region, deepestTvd(well)) >= heat.mwdLimitF,
    hydrate: well.layers.some((l) => l.hydrate),
    highPressure: kickers.some((l) => l.porePpg >= line.highPressurePpg),
    shallowWater: well.layers.some((l) => l.hazard === 'shallowWater'),
    seas: rig.offshore?.bop === 'surface',
    salt: well.layers.some((l) => l.rock === 'salt'),
    hardRock: well.layers.some((l) => (l.hard ?? 1) > 1 || l.rock === 'dolomite'),
    // Every gas well can kick: said only when there's nothing more particular to say.
    gas: false,
  };
  const found = RISKS.filter((id) => is[id]);
  return found.length === 0 && kickers.some((l) => l.fluid === 'gas') ? ['gas'] : found;
}
