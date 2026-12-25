// Rig kit (plan v2.1, Rig upgrades): what each upgrade changes in the well
// model. The career (src/game/career.ts) buys kit; a tour carries the kit on
// its rig, and the sim reads it through the helpers here, so every effect
// lives in one place with its number in src/data/upgrades.json.
//
// Pure: no DOM, no clock, no Math.random.

import upgrades from '../data/upgrades.json';
import { RIGS, type RigId, type RigSpec } from './data';

/**
 * Upgrades on sale on Esker Plains. Camera package, cyber chair, remote
 * choke, BOP upgrades and managed pressure drilling come with the regions
 * and cab views that need them.
 */
export const KIT = ['pvt', 'gasDetector', 'flowSensor', 'ironRoughneck', 'pipeHandler', 'heatedFloor', 'extraPump', 'shakers', 'autodriller', 'hiTempMwd', 'mpd'] as const;
export type KitId = (typeof KIT)[number];

/** Travels: moves with the player to a new rig. Rig: stays bolted to the rig it was bought for. */
export type KitKind = 'travels' | 'rig';

/** One piece of kit on the rig. */
export interface KitItem {
  id: KitId;
  /** Bought second-hand at 60% of the price: raises the incident risk on the tasks it touches. */
  secondHand: boolean;
}

export const KIT_DATA = upgrades.items as unknown as Record<KitId, { price: number; kind: KitKind; rigs?: RigId[]; incidentFactor?: number; upkeepPerDay?: number }>;
export const SECOND_HAND_SHARE = upgrades.secondHandShare;

/** True when the kit fits the rig: most fits any rig, some only the big ones (upgrades.json `rigs`). */
export function kitFits(id: KitId, rig: RigId): boolean {
  const rigs = KIT_DATA[id].rigs;
  return !rigs || rigs.includes(rig);
}

/** True when the rig has this kit, new or second-hand. */
export function hasKit(kit: readonly KitItem[], id: KitId): boolean {
  return kit.some((k) => k.id === id);
}

/** True when the rig has this kit second-hand. */
export function secondHandKit(kit: readonly KitItem[], id: KitId): boolean {
  return kit.some((k) => k.id === id && k.secondHand);
}

/**
 * The rig as the kit leaves it: the iron roughneck and the pipe handler
 * shorten connections (each by its own factor) and an extra pump raises the
 * top of the pump range.
 */
export function rigWithKit(rigId: RigId, kit: readonly KitItem[]): RigSpec {
  const rig = RIGS[rigId];
  let out = rig;
  if (hasKit(kit, 'ironRoughneck')) {
    out = { ...out, connectionMinutes: out.connectionMinutes * upgrades.items.ironRoughneck.connectionFactor };
  }
  if (hasKit(kit, 'pipeHandler')) {
    out = { ...out, connectionMinutes: out.connectionMinutes * upgrades.items.pipeHandler.connectionFactor };
  }
  if (hasKit(kit, 'extraPump')) {
    out = { ...out, gpm: [out.gpm[0], Math.round(out.gpm[1] * upgrades.items.extraPump.gpmFactor)] };
  }
  return out;
}

/** Trip time scale: the pipe handler racks and fetches the stands. */
export function tripFactor(kit: readonly KitItem[]): number {
  return hasKit(kit, 'pipeHandler') ? upgrades.items.pipeHandler.tripFactor : 1;
}

/** Casing run time scale (the run, not the cement): the pipe handler brings each joint up. */
export function casingRunFactor(kit: readonly KitItem[]): number {
  return hasKit(kit, 'pipeHandler') ? upgrades.items.pipeHandler.casingFactor : 1;
}

/** How fast drilled solids creep the mud weight, ppg per 1,000 ft: better shakers slow it. */
export function mudDriftPpgPer1000Ft(kit: readonly KitItem[], base: number): number {
  return hasKit(kit, 'shakers') ? upgrades.items.shakers.driftPpgPer1000Ft : base;
}

/** Bit bounce wear scale: the autodriller holds the weight steady. */
export function bounceFactor(kit: readonly KitItem[]): number {
  return hasKit(kit, 'autodriller') ? upgrades.items.autodriller.bounceFactor : 1;
}

/** Freeze-up build-up scale: the heated floor halves it. */
export function freezeFactor(kit: readonly KitItem[]): number {
  return hasKit(kit, 'heatedFloor') ? upgrades.items.heatedFloor.freezeFactor : 1;
}

/** What the rig's top-tier kit costs to run, dollars a day (upgrades.json upkeepPerDay; 0 for ordinary kit). */
export function kitUpkeepPerDay(kit: readonly KitItem[]): number {
  return kit.reduce((sum, k) => sum + (KIT_DATA[k.id].upkeepPerDay ?? 0), 0);
}

/**
 * Managed pressure drilling's back-pressure, psi: on a connection or a trip
 * the choke holds back holdShare of the annular friction the pumps gave at
 * the fader's rate (`frictionPsi`), so the bottom of the hole keeps its
 * drilling pressure. 0 without the kit.
 */
export function mpdHoldPsi(kit: readonly KitItem[], frictionPsi: number): number {
  return hasKit(kit, 'mpd') ? frictionPsi * upgrades.items.mpd.holdShare : 0;
}

/** The pit gain that lights KICK amber, bbl: sooner with managed pressure drilling's flow sensor. */
export function kickWarnBbl(kit: readonly KitItem[], base: number): number {
  return hasKit(kit, 'mpd') ? Math.min(base, upgrades.items.mpd.warnGainBbl) : base;
}

/** True when a meter on the flowline compares the returns with the pumps: its own, or managed pressure drilling's. */
export function sensesReturns(kit: readonly KitItem[]): boolean {
  return hasKit(kit, 'flowSensor') || hasKit(kit, 'mpd');
}

/** True when the meter has read more coming out than going in for long enough to call it (upgrades.json flowSensor). */
export function sensorFlags(overSeconds: number): boolean {
  return overSeconds >= upgrades.items.flowSensor.overSeconds;
}

/** True when the pit gain reads live: electronic pit sensors, or managed pressure drilling's flow sensor. */
export function livePit(kit: readonly KitItem[]): boolean {
  return hasKit(kit, 'pvt') || hasKit(kit, 'mpd');
}
