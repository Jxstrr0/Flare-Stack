// How the hoisting and rotating gear moves (Kelbo, 21 Dec 2026: it has to
// look real). hoist.ts draws what this works out; numbers are in render.json
// `hoist`.
//
//   - The block has weight: it gathers speed, and settles instead of stopping
//     dead. (It used to reach 1.5 m/s in a single frame.)
//   - The line, sheaves and drum are all worked out from where the block is,
//     so they can never drift apart: with `lines` falls between the blocks,
//     the drum takes in `lines` metres of line for each metre the block
//     climbs, and each sheave turns with the line that passes over it.
//   - The pipe has weight too: the top drive winds it up to speed and it runs
//     down. Near the torque limit the bit sticks and slips, so the turning
//     drags and surges, and a stall winds the pipe up until it lets go.
//   - Taking the string's weight off the slips stretches the lines: the block
//     dips and comes back.
//   - The links and the service loop hang, so they swing after every start
//     and stop.
//
// Pure: no DOM and no three, so the tests can run it. Every spring is worked
// out exactly or in short even steps, so 30 and 60 frames a second match.

import tuning from '../data/tuning/render.json';
import { spring, substeps } from './pose';

const H = tuning.hoist;
const TURN = Math.PI * 2;
/** The elevators' links: their length, and how far over the quill they hang from, m. */
export const LINK_M = 1.5;
export const EAR_Y = 0.5;
const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** The top drive's travel on screen: it follows a goal height as something heavy does. */
export class BlockTravel {
  /** Height, m, and speed, m/s (+ up). */
  x: number;
  v = 0;
  /** The point it is being drawn to, which itself never moves faster than the top speed. */
  private lead: number;
  constructor(x: number) {
    this.x = this.lead = x;
  }
  /** Moves toward `goal` for `dt` seconds, at up to `maxMps`. Null: come to rest from here. */
  step(goal: number | null, dt: number, maxMps: number): void {
    // Hurried by Fast or Skip, it also gathers speed faster, though not in step with it.
    const tight = H.blockEase * Math.sqrt(Math.max(1, maxMps / tuning.rig.topDriveMps));
    if (goal === null) this.lead = this.x + this.v / tight;
    substeps(dt, (h) => {
      if (goal !== null) this.lead += Math.max(-maxMps * h, Math.min(maxMps * h, goal - this.lead));
      [this.x, this.v] = spring(this.x, this.v, this.lead, tight, h);
    });
  }
  snap(x: number): void {
    this.x = this.lead = x;
    this.v = 0;
  }
}

/** Something hung or springy: `hz` swings a second, dying away by `damping` (0 for ever, 1 none). */
export class Swing {
  x = 0;
  v = 0;
  constructor(
    private readonly hz: number,
    private readonly damping: number,
  ) {}
  step(rest: number, dt: number, push = 0): number {
    const w = TURN * this.hz;
    substeps(dt, (h) => {
      this.v += (w * w * (rest - this.x) - 2 * this.damping * w * this.v + push) * h;
      this.x += this.v * h;
    });
    return this.x;
  }
  snap(x: number): void {
    this.x = x;
    this.v = 0;
  }
}

/** Metres of line on the drum for the block `blockM` above the bottom of its travel. */
export const lineIn = (blockM: number): number => blockM * H.lines;

/** The drum's turn, radians, with `line` metres wound on: the same block height always gives the same turn. */
export const drumTurn = (line: number): number => line / H.drumRadius;

/**
 * Where the line leaves the drum, from -1 (one flange) to 1 (the other). It
 * lays on wrap beside wrap, then turns back for the next layer.
 */
export function lineLay(line: number): number {
  const wraps = line / (TURN * H.drumRadius) / H.wrapsPerLayer;
  const there = ((wraps % 2) + 2) % 2;
  return there <= 1 ? there * 2 - 1 : 3 - there * 2;
}

/**
 * How far each sheave has turned, radians, for the block `blockM` up. Fall
 * number n from the dead end runs n times as fast as the block (none at the
 * dead line, `lines` at the fast line). Crown sheave k carries falls 2k, and
 * a travelling sheave, moving with the block, the two either side of it.
 */
export function crownTurn(k: number, blockM: number): number {
  return (2 * k * blockM) / H.sheaveRadius;
}
export function travellingTurn(k: number, blockM: number): number {
  return ((2 * k + 1) * blockM) / H.sheaveRadius;
}

/** What the gear is doing this frame. */
export interface HoistInput {
  /** The top drive's speed, m/s (+ up). */
  blockMps: number;
  /** What the top drive is asked to turn at, rpm (+ clockwise from above). */
  rpm: number;
  /** Its torque over its limit, 0 to 1 and over (floorsounds.ts torqueShare). */
  strain: number;
  /** The bit is stuck fast and the pipe is winding up. */
  stalled: boolean;
  /** Hook load over the rig's rating, 0 to 1. */
  load: number;
  /** The slips hold the string's weight, not the hook. */
  onSlips: boolean;
}

export interface HoistLook {
  /** The pipe's turn, radians clockwise from above, and how fast it is turning now, rpm. */
  turn: number;
  rpm: number;
  /** How far the block hangs below its place as the lines stretch, m. */
  dipM: number;
  /** The whole top drive's shudder, m sideways and toward the doghouse. */
  shakeX: number;
  shakeZ: number;
  /** The top drive twisting back against its rails, radians. */
  twist: number;
  /** How far the links have swung past where they are held, radians. */
  linkSwing: number;
  /** The service loop's swing, m (sideways, and up and down as it's dragged). */
  loopSwing: number;
  loopHeave: number;
}

/** The turning, the strain and the swinging, frame by frame. */
export class HoistMotion {
  private rpm = 0;
  private turn = 0;
  private wind = 0;
  private clock = 0;
  private lastMps = 0;
  /** The hook load the lines feel now, and what the driller has levelled up for. */
  private felt = 0;
  private levelled = 0;
  private readonly dip = new Swing(H.dipHz, H.dipDamping);
  private readonly link = new Swing(H.linkHz, H.linkDamping);
  private readonly loopX = new Swing(H.loopHz, H.loopDamping);
  private readonly loopY = new Swing(H.loopHz * 1.7, H.loopDamping * 1.6);
  private first = true;

  step(input: HoistInput, dt: number, still: boolean): HoistLook {
    if (still) {
      this.rpm = this.wind = 0;
      this.lastMps = 0;
      for (const s of [this.dip, this.link, this.loopX, this.loopY]) s.snap(0);
      this.first = true;
      return { turn: this.turn, rpm: 0, dipM: 0, shakeX: 0, shakeZ: 0, twist: 0, linkSwing: 0, loopSwing: 0, loopHeave: 0 };
    }
    dt = Math.max(0, dt);
    this.clock += dt;
    const strain = clamp01((input.strain - H.strainFrom) / (1 - H.strainFrom));

    // --- Turning
    const goal = input.stalled ? 0 : input.rpm;
    this.rpm += (goal - this.rpm) * (1 - Math.exp(-dt / (input.stalled ? H.stallS : H.spinUpS)));
    // Stick-slip: the bit grabs and lets go, so the turning drags, then surges.
    // The surges average out, so over time the pipe still turns at its rpm.
    const surge = input.stalled ? 0 : strain * H.stickSlip * Math.sin(this.clock * TURN * H.stickSlipHz);
    const now = this.rpm * (1 + surge);
    this.turn += (now / 60) * TURN * dt;
    // Stalled, the top drive still leans on the pipe: it winds on a little, and springs back when freed.
    const wound = input.stalled ? H.windUpRad : 0;
    this.wind += (wound - this.wind) * (1 - Math.exp(-dt / (input.stalled ? 1.2 : 0.18)));

    // --- The lines' stretch: the load coming on or off the hook, and a hard start or stop
    const load = input.onSlips ? 0 : clamp01(input.load);
    if (this.first) {
      this.felt = this.levelled = load;
      this.lastMps = input.blockMps;
      this.first = false;
    }
    const jerk = input.blockMps - this.lastMps;
    this.lastMps = input.blockMps;
    // Weight coming on stretches the lines and the block sinks and bounces;
    // the driller then takes up the slack, so it comes back to its place.
    this.felt += (load - this.felt) * (1 - Math.exp(-dt / H.loadS));
    this.levelled += (this.felt - this.levelled) * (1 - Math.exp(-dt / H.levelS));
    this.dip.v += jerk * H.dipStart;
    this.dip.step((this.felt - this.levelled) * H.stretchM, dt);

    // --- What hangs swings on when the block stops
    this.link.v += jerk * H.linkKick;
    this.link.step(0, dt, strain * H.linkRattle * Math.sin(this.clock * TURN * H.shakeHz[1]!));
    this.loopX.v += jerk * H.loopKick;
    this.loopX.step(0, dt, H.loopBreeze * Math.sin(this.clock * TURN * 0.11));
    this.loopY.v -= jerk * H.loopDrag;
    this.loopY.step(0, dt);

    // --- Torque: the top drive shudders and leans back against its rails
    const turning = Math.min(1, Math.abs(this.rpm) / 40);
    const rough = strain * turning * (1 + surge) + (input.stalled ? 0.6 : 0);
    const wave = (hz: number, phase: number): number => Math.sin(this.clock * TURN * hz + phase);
    return {
      turn: this.turn + this.wind,
      rpm: now,
      dipM: this.dip.x,
      shakeX: H.shakeM * (rough * wave(H.shakeHz[0]!, 0) * 0.7 + rough * wave(H.shakeHz[1]!, 1.1) * 0.3 + turning * H.hum * wave(H.shakeHz[1]!, 0.4)),
      shakeZ: H.shakeM * rough * 0.6 * wave(H.shakeHz[2]!, 2.3),
      twist: -Math.sign(this.rpm || (input.stalled ? 1 : 0)) * H.twistRad * (0.25 * turning * clamp01(input.strain) + 0.75 * strain * (1 + surge * 0.5)),
      linkSwing: this.link.x,
      loopSwing: this.loopX.x,
      loopHeave: this.loopY.x,
    };
  }
}
