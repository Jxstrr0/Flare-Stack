// Jobs with a twist (Kelbo, 21 Dec 2026): some wells on the job board carry one
// special term, worth money at handover. The term is drawn from the well's own
// seed, so a board reads the same after a reload, and its dollars are a share
// of what the well should make, fixed when it is offered. Numbers: career.json
// `twists`. Words: career.twist.* and radio.twist.* in the string table. Pure.

import tuning from '../data/tuning/career.json';
import { tvdOfMd, type WellSpec, type WellTwist } from '../sim/data';
import { defaultChoices, makePlan, offeredContracts, parProfit, sectionsOf } from '../sim/plan';
import { Rng } from '../sim/rng';
import type { TourState } from '../sim/tour';

type TwistId = WellTwist['id'];

/** How a well's special term came out: what it paid (or cost), dollars. */
export interface TermResult {
  id: TwistId;
  met: boolean;
  dollars: number;
}

/**
 * The layers the well next door could have lost its mud into: whole layers
 * between the casing shoes, stronger than the weak rock would be. (Vertical
 * wells only: the layers go by true vertical depth.)
 */
function lossLayers(well: WellSpec): { index: number; fracPpg: number }[] {
  if (well.path) return [];
  return sectionsOf(well, well.casingPoints).flatMap((s) => {
    const fracPpg = Math.round((s.autoMudPpg + tuning.twists.lostMud.windowPpg) * 10) / 10;
    return well.layers.flatMap((l, index) =>
      l.topFt > s.shoeFt && l.baseFt < tvdOfMd(well, s.baseFt) && l.fracPpg > fracPpg && l.porePpg < fracPpg ? [{ index, fracPpg }] : [],
    );
  });
}

/** The well with its special term, or as it was when its seed draws none. */
export function withTwist(well: WellSpec, seed: string): WellSpec {
  const t = tuning.twists;
  const rng = Rng.fromSeed(`${seed}:twist`);
  if (rng.next() >= t.chance) return well;
  const weak = lossLayers(well);
  const ids: TwistId[] = ['tight', 'quiet'];
  // The sea and the ice road keep their own clocks: a rush there would be luck.
  if (well.waterDepthFt === undefined && well.permafrostBaseFt === undefined) ids.push('rush');
  if (weak.length > 0) ids.push('lostMud');
  const id = ids[rng.int(0, ids.length - 1)] as TwistId;

  const plans = offeredContracts(well).map((contract) => makePlan(well, { ...defaultChoices(well), contract }));
  const profit = Math.max(...plans.map((p) => parProfit(well, p)));
  const share = (x: number): number => Math.max(t.minDollars, Math.round((x * profit) / 1000) * 1000);
  const twist: WellTwist = { id, dollars: share(t[id].share) };
  if (id === 'rush') {
    twist.hours = Math.ceil((plans[0]?.parHours ?? 0) * t.rush.parScale);
    twist.lateDollars = share(t.rush.lateShare);
  }
  if (id !== 'lostMud') return { ...well, twist };
  // The offset well's losses are known, so the forecast itself shows the weak rock.
  const { index, fracPpg } = weak[rng.int(0, weak.length - 1)]!;
  twist.depthFt = well.layers[index]!.topFt;
  const layers = well.layers.map((l, i) => (i === index ? { ...l, fracPpg } : l));
  return { ...well, layers, twist };
}

/** What the special term pays on a finished well: nothing unless it was handed over. */
export function termResult(well: WellSpec, tour: TourState, handedOver: boolean): TermResult | null {
  const twist = well.twist;
  if (!twist) return null;
  const { id, dollars } = twist;
  if (!handedOver) return { id, met: false, dollars: 0 };
  if (id === 'rush' && tour.seconds / 3600 > (twist.hours ?? Infinity)) return { id, met: false, dollars: -(twist.lateDollars ?? 0) };
  if (id === 'quiet' && tour.kicks.length > 0) return { id, met: false, dollars: 0 };
  return { id, met: true, dollars };
}
