// Offshore well control (docs/rules/GREYBANKS.md, sections 1 and 6 to 8):
// the seabed and its temperature, the semi-submersible's riser and choke
// line, choke line friction on a kill, riser margin, and a shallow gas sand
// draining. These are the formulas; tour.ts and the column use them once the
// offshore rigs are in. Numbers in src/data/tuning/offshore.json.
//
// Depths are ft from the rotary table (RKB). The seabed (mudline) is the air
// gap plus the water depth below it.
//
// Pure: no DOM, no clock, no Math.random.

import tuning from '../data/tuning/offshore.json';
import well from '../data/tuning/well.json';

const PSI_PER_FT_PER_PPG = well.psiPerFtPerPpg;
const CAPACITY = well.geometry.capacityConstant;

/** RKB to the seabed, ft: the air gap plus the water depth. */
export function mudlineFt(airGapFt: number, waterDepthFt: number): number {
  return airGapFt + waterDepthFt;
}

/**
 * Temperature offshore, °F: the seabed's at and above the mudline, then the
 * region's gradient below it (rules page, section 1):
 *   T(TVD) = seabedF + gradient × (TVD − mudline) / 100
 */
export function offshoreTempF(tvdFt: number, mudline: number, seabedF: number, gradientPer100Ft: number): number {
  return seabedF + (gradientPer100Ft * Math.max(0, tvdFt - mudline)) / 100;
}

/** The riser's annulus around the pipe, bbl per ft: (ID² − pipe OD²) / 1029.4. */
export function riserAnnulusBblPerFt(pipeOdIn: number): number {
  return (tuning.riserIdIn ** 2 - pipeOdIn ** 2) / CAPACITY;
}

/** The choke line's capacity, bbl per ft. */
export function chokeLineBblPerFt(idIn: number = tuning.chokeLineIdIn): number {
  return idIn ** 2 / CAPACITY;
}

/**
 * Choke line friction, psi, while circulating up the choke line with the BOP
 * shut (rules page, section 6):
 *   CLF = kChokeLine × MW × (Q / 1000)^1.8 × mudline / 1000 × (3 in / ID)^4.8
 * kChokeLine is for the semi's 3 in line; turbulent friction goes as ID^-4.8,
 * so the drillship's 4.5 in line has a seventh of it a foot.
 */
export function chokeLineFrictionPsi(mudPpg: number, flowGpm: number, mudline: number, idIn: number = tuning.chokeLineIdIn): number {
  if (flowGpm <= 0 || mudline <= 0) return 0;
  const { flowExponent, referenceFlowGpm } = well.annularFriction;
  return tuning.kChokeLine * mudPpg * Math.pow(flowGpm / referenceFlowGpm, flowExponent) * (mudline / 1000) * Math.pow(tuning.chokeLineIdIn / idIn, tuning.lineExponent);
}

/**
 * What the casing gauge is held at while the pumps come up to the kill rate:
 * SICP − CLF, never below 0 (the choke wide open).
 */
export function killStartCasingPsi(sicpPsi: number, clfPsi: number): number {
  return Math.max(0, sicpPsi - clfPsi);
}

/**
 * How far the bottom is over-pressured with the choke wide open when choke
 * line friction is bigger than SICP, psi (0 when it isn't). A slower kill
 * rate is the only fix.
 */
export function clfExcessPsi(sicpPsi: number, clfPsi: number): number {
  return Math.max(0, clfPsi - sicpPsi);
}

/**
 * Bottomhole pressure with the riser off, psi: seawater from the sea surface
 * to the seabed, mud below it (rules page, section 6).
 */
export function riserOffBhpPsi(mudPpg: number, tvdFt: number, waterDepthFt: number, mudline: number): number {
  return PSI_PER_FT_PER_PPG * (tuning.seawaterPpg * waterDepthFt + mudPpg * Math.max(0, tvdFt - mudline));
}

/**
 * The mud weight that still holds a pore pressure with the riser off, ppg:
 *   (pore × TVD − seawater × water depth) / (TVD − mudline)
 */
export function riserMarginPpg(porePpg: number, tvdFt: number, waterDepthFt: number, mudline: number): number {
  const below = tvdFt - mudline;
  if (below <= 0) return 0;
  return (porePpg * tvdFt - tuning.seawaterPpg * waterDepthFt) / below;
}

/** True when the mud keeps the well overbalanced with the riser off. */
export function hasRiserMargin(mudPpg: number, porePpg: number, tvdFt: number, waterDepthFt: number, mudline: number): boolean {
  return mudPpg >= riserMarginPpg(porePpg, tvdFt, waterDepthFt, mudline);
}

/** A shallow gas sand's pressure over its starting overbalance after flowing a while, psi (half-life drainHalfLifeMin). */
export function drainedPsi(startPsi: number, flowingMinutes: number): number {
  return startPsi * Math.pow(0.5, Math.max(0, flowingMinutes) / tuning.drainHalfLifeMin);
}

/** True once gas in the riser near surface is enough to unload it (rules page, section 6). */
export function riserUnloads(gasBblNearSurface: number): boolean {
  return gasBblNearSurface > tuning.unloadBbl;
}

/**
 * The share of the slow rate to kill at on the semi (rules page, section 6):
 * 1 while choke line friction is no more than the shut-in casing pressure,
 * else the rate whose friction matches it (CLF goes as rate^1.8), never
 * below minKillRateShare.
 */
export function killRateShare(sicpPsi: number, clfPsi: number): number {
  if (clfPsi <= sicpPsi || clfPsi <= 0) return 1;
  const { flowExponent } = well.annularFriction;
  return Math.max(tuning.minKillRateShare, Math.pow(Math.max(0, sicpPsi) / clfPsi, 1 / flowExponent));
}

/**
 * Gas in the open riser, bbl at a depth: its pressure times volume stays the
 * same (Boyle), at the riser's own pressure, the air plus the mud above it:
 *   V = PV / (14.7 + 0.052 × MW × depth)
 */
export function riserGasBbl(pv: number, mudPpg: number, depthFt: number): number {
  return pv / (well.fluids.atmosphericPsi + PSI_PER_FT_PER_PPG * mudPpg * Math.max(0, depthFt));
}
