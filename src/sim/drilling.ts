// Drilling rate, bit wear, standpipe pressure and the other readings that
// come from how hard the driller pushes the bit.
// Pure: no DOM, no clock, no Math.random.

import tuning from '../data/tuning/drilling.json';
import { ROCKS, type BitType, type RockType } from './data';
import { annulusCapacityBblPerFt } from './well';

/**
 * Drilling rate in ft/hr (the plan's simplified model, tuned so Kick's
 * numbers come back):
 *   ROP = R_rock x (WOB/40)^1.0 x (RPM/180)^0.6 x f_bit x f_wear
 *         x e^(-0.0003 x overbalance psi) x f_clean / hard
 */
export function ropFtPerHr(p: {
  rock: RockType;
  bit: BitType;
  wobKlb: number;
  rpm: number;
  /** Bit life, 0 to 100. */
  bitLifePct: number;
  /** Wellbore pressure over the rock's pore pressure, psi (0 if under). */
  overbalancePsi: number;
  /** Hole condition, 0 to 100. */
  holePct: number;
  /** The layer's hardness factor (Coldspring's deep dolomite), 1 if not hard. */
  hard?: number | undefined;
}): number {
  const t = tuning.rop;
  if (p.wobKlb <= 0 || p.rpm <= 0) return 0;
  const rock = ROCKS[p.rock];
  const fBit = p.bit === 'pdc' ? 1 : p.bit === 'hybrid' ? rock.hybridFactor : rock.triconeFactor;
  const life = clamp(p.bitLifePct, 0, 100) / 100;
  const fWear = t.wornBitFactor + (1 - t.wornBitFactor) * life;
  const fOver = Math.exp(-t.overbalanceDecay * Math.max(0, p.overbalancePsi));
  const fClean = cleanFactor(p.holePct);
  return (
    rock.rPdc *
    Math.pow(p.wobKlb / t.refWobKlb, t.wobExponent) *
    Math.pow(p.rpm / t.refRpm, t.rpmExponent) *
    fBit *
    fWear *
    fOver *
    fClean /
    Math.max(1, p.hard ?? 1)
  );
}

/**
 * How fast a rock drills for its own part (the rock, the bit type and the
 * overbalance), ft/hr: the rate at the reference weight and rpm with a new
 * bit in a clean hole. Comparing two of these leaves the driller out.
 */
export function formationRate(rock: RockType, bit: BitType, overbalancePsi: number, hard?: number): number {
  const t = tuning.rop;
  return ropFtPerHr({ rock, bit, wobKlb: t.refWobKlb, rpm: t.refRpm, bitLifePct: 100, overbalancePsi, holePct: 100, hard });
}

/** The top weight and rpm the edges are shares of (rigs.json: each control's top). */
export interface RigTops {
  wobKlb: readonly [number, number];
  rpm: readonly [number, number];
}

export interface BitEdge {
  /** Weight and rotary against this rock's edges: 1 is right on it, over 1 is past it. */
  wob: number;
  rpm: number;
  /** How far past the edges the bit is, both together: 0 is smooth. */
  over: number;
  /** The rate as a share of the best this rock gives right on both edges, 0 to 1. */
  share: number;
  /** The rate against what the rock's plain formula gives at these faders. */
  rate: number;
  /** How many times as fast the bit wears. */
  wear: number;
}

/** True once the chatter can be felt in the doghouse. */
export function chattering(edge: BitEdge | null): boolean {
  return edge !== null && edge.over >= tuning.edge.callOver;
}

/** The fader furthest past this rock's edge while the bit chatters, or null when it's smooth. */
export function pastEdge(edge: BitEdge | null): 'wob' | 'rpm' | null {
  if (!edge || !chattering(edge)) return null;
  return edge.wob >= edge.rpm ? 'wob' : 'rpm';
}

/**
 * The sweet spot. Each rock has a best weight and a best rotary speed on
 * each rig. Coming up to both, the bit bites better and better; past either,
 * the extra only makes it chatter: slower, and hard on the bit. `rpm` is the
 * rotary's (a mud motor's own turns don't count; sliding has no groove to find).
 */
export function bitEdge(rock: RockType, wobKlb: number, rpm: number, rig: RigTops): BitEdge {
  const t = tuning.edge;
  const wob = wobKlb / (ROCKS[rock].edgeWob * rig.wobKlb[1]);
  const turn = rpm / (ROCKS[rock].edgeRpm * rig.rpm[1]);
  const over = Math.max(0, wob - 1) + Math.max(0, turn - 1);
  const near = (x: number): number => clamp((x - t.bandFrom) / (1 - t.bandFrom), 0, 1);
  // Past an edge the rate formula sees only the weight and rpm at the edge.
  const wasted = Math.pow(Math.max(1, wob), -tuning.rop.wobExponent) * Math.pow(Math.max(1, turn), -tuning.rop.rpmExponent);
  const rate = (1 + t.bonus * near(wob) * near(turn)) * wasted * Math.max(t.minRate, 1 - t.ratePerOver * over);
  return {
    wob,
    rpm: turn,
    over,
    share: (rate * Math.pow(wob, tuning.rop.wobExponent) * Math.pow(turn, tuning.rop.rpmExponent)) / (1 + t.bonus),
    rate,
    wear: 1 + t.wearPerOver * over,
  };
}

/** A clean hole drills at full speed; below 70% it slows down to 0.6 at 0%. */
export function cleanFactor(holePct: number): number {
  const { cleanHoleAbovePct, dirtyHoleFactor } = tuning.rop;
  if (holePct >= cleanHoleAbovePct) return 1;
  const x = clamp(holePct, 0, cleanHoleAbovePct) / cleanHoleAbovePct;
  return dirtyHoleFactor + (1 - dirtyHoleFactor) * x;
}

/**
 * Bit life lost (percent) drilling `feet` of a rock. A PDC in dolomite
 * spinning fast with light weight bounces and chips: an extra 1% per 10 ft.
 * A hybrid's cones carry part of the load: every foot wears it hybridWearShare
 * as much, and it never bounces.
 */
export function bitWearPct(p: {
  rock: RockType;
  bit: BitType;
  wobKlb: number;
  rpm: number;
  feet: number;
  /** Bounce damage scale: the autodriller holds the weight steady (src/sim/kit.ts). */
  bounceScale?: number;
  /** The layer's hardness factor, 1 if not hard. */
  hard?: number | undefined;
}): number {
  const b = tuning.bit;
  // Hard rock wears a PDC `hard` times as fast; a tricone's rolling cones
  // (and a hybrid's) take it better, feeling only hardTriconeWearShare of the extra wear.
  const hard = Math.max(1, p.hard ?? 1);
  const hardWear = p.bit === 'pdc' ? hard : 1 + (hard - 1) * b.hardTriconeWearShare;
  let wear = (ROCKS[p.rock].wearPer100Ft * p.feet * hardWear * (p.bit === 'hybrid' ? b.hybridWearShare : 1)) / 100;
  if (p.bit === 'pdc' && p.rock === b.bounceRock && p.rpm > b.bounceRpm && p.wobKlb < b.bounceWobKlb) {
    wear += ((p.bounceScale ?? 1) * b.bouncePctPer10Ft * p.feet) / 10;
  }
  return wear;
}

/** True when the PDC is bouncing on hard rock (for the radio and the BIT lamp). */
export function isBitBouncing(p: { rock: RockType; bit: BitType; wobKlb: number; rpm: number }): boolean {
  const b = tuning.bit;
  return p.bit === 'pdc' && p.rock === b.bounceRock && p.rpm > b.bounceRpm && p.wobKlb < b.bounceWobKlb;
}

/** The hole and pipe sizes a reading needs (from the rig). */
export interface HoleGeometry {
  holeIn: number;
  pipeOdIn: number;
  /** The semi's riser above the seabed (docs/rules/GREYBANKS.md, section 6), if there is one. */
  riser?: { bottomFt: number; bblPerFt: number } | null;
}

/**
 * Annular velocity, ft/min: how fast mud rises past the pipe.
 *   AV = 24.5 x Q / (Dhole^2 - Dpipe^2)
 */
export function annularVelocityFtMin(gpm: number, g: HoleGeometry): number {
  return (tuning.hole.annularVelocityFactor * gpm) / (g.holeIn ** 2 - g.pipeOdIn ** 2);
}

/** Mud volume in the annulus from bit to surface, bbl. */
export function annulusBbl(depthFt: number, g: HoleGeometry): number {
  const hole = annulusCapacityBblPerFt(g.holeIn, g.pipeOdIn);
  if (!g.riser) return hole * depthFt;
  const riserFt = Math.min(depthFt, g.riser.bottomFt);
  return riserFt * g.riser.bblPerFt + (depthFt - riserFt) * hole;
}

/** Bottom-hole temperature, °F, from the region's gradient (°F per 100 ft). */
export function temperatureF(depthFt: number, gradientPer100Ft: number): number {
  return tuning.temperature.surfaceF + (gradientPer100Ft * depthFt) / 100;
}

export function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}
