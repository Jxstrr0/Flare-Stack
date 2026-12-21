// The rig floor's recorded sounds and the ambience (DOG-SFX-FLR-0001 to
// 0013, ElevenLabs sound effects, 19 Dec 2026; credits in CREDITS.md).
//
// Two ways in, both from the 3D scene, because the sound has to land on
// what you see:
//   - one-shots (slips, tongs, spinner, iron roughneck, elevators): posted
//     the moment the scene shows them, like the pipe handler's sounds;
//   - the scene's weather and flare, set every frame it draws.
// src/audio/ambience.ts plays them, with the shaker, flowline and the top
// drive's groan worked out from the sim here (ambientLevels).
//
// Pure: no Web Audio, no fetch.

import t from '../data/tuning/floorsound.json';
import pathTuning from '../data/tuning/path.json';
import { RIGS } from '../sim/data';
import { chattering } from '../sim/drilling';
import { edgeNow, getWell, type TourState } from '../sim/tour';

export const FLOOR_SOUNDS = ['slipsSet', 'slipsPull', 'tongBreak', 'spinner', 'roughneck', 'elevatorLatch', 'groan'] as const;
export type FloorSound = (typeof FLOOR_SOUNDS)[number];
export const AMBIENT_LOOPS = ['wind', 'rain', 'sleet', 'shaker', 'flowline', 'flare'] as const;
export type AmbientLoop = (typeof AMBIENT_LOOPS)[number];

/** What the 3D scene shows of the weather and the flare this frame. */
export interface SceneAmbient {
  /** 0 clear to 1 overcast (render weather.ts). */
  cloud: number;
  /** 0 to 1: how hard it is snowing. */
  snowfall: number;
  /** Offshore: the sea's height over the rig's drilling weather limit (1 = at the limit); 0 on land. */
  seaShare: number;
  /** 0 to 1: rain, and sleet, falling (render weather.ts). Left out: none. */
  rain?: number;
  sleet?: number;
  /** 0 to 1: the wind blowing the snow about. */
  blow?: number;
  /** 0 to 1: a thunderstorm's strength. */
  storm?: number;
  /** A lost well as the window shows it (render blowout.ts blowoutLook), 0 to 1 each. Left out: none. */
  blowout?: { spray: number; fire: number };
}

/** A thunderclap the scene asked for: `delayS` after now, `strength` 0 to 1. */
export interface Thunder {
  delayS: number;
  strength: number;
}

const thunder: Thunder[] = [];

/** The 3D scene: lightning just flashed, so thunder follows after `delayS` seconds. */
export function postThunder(delayS: number, strength: number): void {
  if (thunder.length < 4) thunder.push({ delayS, strength });
}

/** The sound engine, once a frame: thunder asked for since last time. */
export function takeThunder(): Thunder[] {
  return thunder.splice(0);
}

const queue: FloorSound[] = [];
let scene: { at: number; ambient: SceneAmbient } | null = null;

/** The 3D scene: a floor tool or the slips just moved. */
export function postFloorSound(sound: FloorSound): void {
  if (queue.length >= t.maxQueued) queue.shift();
  queue.push(sound);
}

/** The sound engine, once a frame: everything posted since last time, oldest first. */
export function takeFloorSounds(): FloorSound[] {
  return queue.splice(0);
}

/** The 3D scene, each frame it draws: the weather and flare it shows. `at` is seconds on any steady clock. */
export function setSceneAmbient(ambient: SceneAmbient, at: number): void {
  scene = { at, ambient };
}

/** The scene's last ambient, or null when it stopped drawing (Flat, or the window shut) more than staleSeconds ago. */
export function sceneAmbient(at: number): SceneAmbient | null {
  return scene && at - scene.at <= t.staleSeconds ? scene.ambient : null;
}

/** Where a sound's file is, relative to the page (public/packs/floor/). */
export function floorFile(sound: FloorSound | AmbientLoop): string {
  return `${t.pack}${t.files[sound]}.mp3`;
}

/** How loud a one-shot plays on the machinery bus. */
export function floorLevel(sound: FloorSound): number {
  return t.levels[sound];
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

export interface AmbientMix {
  /** Gain of each loop on the machinery bus. */
  loops: Record<AmbientLoop, number>;
  /** The hiss over the flowline while a kick pushes extra flow. */
  kickHiss: number;
  /** The low rumble under it, growing with the pit gain (kickFeel). */
  kickRumble: number;
  /** The low-pass over the whole machinery bus, Hz (heavy snow muffles it). */
  muffleHz: number;
}

/**
 * How loud each loop plays: the weather from the scene (nothing when there
 * is no 3D window), the shaker and flowline from the returns, the flare
 * from `flare` (0 the pilot to 1 roaring; render flareburn.ts's FlareMeter).
 */
export function ambientLevels(state: TourState, ambient: SceneAmbient | null, flare: number): AmbientMix {
  const L = t.levels;
  const a = ambient ?? { cloud: 0, snowfall: 0, seaShare: 0 };
  const on = ambient ? 1 : 0;
  const overLimit = clamp01(a.seaShare - 0.7) / 0.3; // 0 below 70% of the limit, 1 at it
  const wind = clamp01(t.wind.base + t.wind.cloud * a.cloud + t.wind.snow * Math.max(a.snowfall, a.blow ?? 0, a.storm ?? 0) + t.wind.seaOverLimit * overLimit);
  const roar = t.flarePilot + (1 - t.flarePilot) * clamp01(flare);
  // Returns over the shakers; a kick shows as returns over the pump rate.
  const live = state.live;
  // Lost: the crew is off the rig and nothing runs. Shut in: what comes out
  // goes through the choke and gas buster to the shakers, but no kick shows
  // as extra flow in the flowline.
  const lost = state.mode === 'lost';
  const returns = lost ? 0 : clamp01(live.flowOutBblMin / t.returns.fullBblMin);
  const over = live.returnsPct - 100;
  const kick = lost || state.mode === 'shutIn' || live.flowOutBblMin <= 0 ? 0 : clamp01((over - t.returns.kickPct) / (t.returns.kickFullPct - t.returns.kickPct));
  const muffle = clamp01(a.snowfall);
  return {
    loops: {
      wind: on * L.wind * wind,
      rain: on * L.rain * Math.max(overLimit, clamp01(a.rain ?? 0)),
      sleet: on * L.sleet * Math.max(clamp01(a.snowfall), clamp01(a.sleet ?? 0)),
      shaker: on * L.shaker * returns,
      flowline: on * L.flowline * Math.max(returns, kick),
      flare: on * L.flare * roar,
    },
    kickHiss: on * L.kickHiss * kick,
    kickRumble: on * L.kickRumble * kickFeel(state),
    muffleHz: t.muffle.openHz * Math.pow(t.muffle.snowHz / t.muffle.openHz, muffle),
  };
}

/**
 * How hard a kick is felt, 0 to 1: the larger of the extra returns and the
 * pit gain (over feelFullBbl), until the well is shut in. The rumble, the
 * cab shake and the phone buzz all follow it.
 */
export function kickFeel(state: TourState): number {
  if (state.mode === 'shutIn' || state.mode === 'lost') return 0;
  const over = state.live.flowOutBblMin > 0 ? state.live.returnsPct - 100 : 0;
  const flow = clamp01((over - t.returns.kickPct) / (t.returns.kickFullPct - t.returns.kickPct));
  return Math.max(flow, clamp01(state.pit.shownBbl / t.returns.feelFullBbl));
}

/** How hard the bit chatters past the rock's sweet spot, 0 to 1, for the sound and the cab shake. */
export function chatterFeel(state: TourState): number {
  const edge = edgeNow(state);
  if (!edge || !chattering(edge)) return 0;
  // Clear from the first chatter, so the edge can be found by ear.
  return Math.min(1, t.chatter.from + (1 - t.chatter.from) * (edge.over / t.chatter.fullOver));
}

/** The top drive's torque as a share of its limit (1 = at the limit). */
export function torqueShare(state: TourState): number {
  const rig = RIGS[getWell(state.wellId).rig];
  const limit = rig.torqueLimitKftLb ?? pathTuning.friction.defaultTorqueLimitKftLb;
  return limit > 0 ? state.live.torqueKftLb / limit : 0;
}

/**
 * Whether the top drive groans this frame: its torque has just climbed past
 * groanShare of its limit, or it has just stalled, and the last groan was
 * groanGapSeconds ago or more.
 */
export function groanNow(prevShare: number, share: number, wasStalled: boolean, stalled: boolean, sinceLastS: number): boolean {
  if (sinceLastS < t.groanGapSeconds) return false;
  return (prevShare < t.groanShare && share >= t.groanShare) || (!wasStalled && stalled);
}
