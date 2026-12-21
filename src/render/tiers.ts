// Adapted from Lombard src/render/perf.ts (17 Dec 2026)
//
// Quality tiers for the 3D cab window (plan v2, "Speed on phones").
//
//   full  the screen's sharpness up to 2x, smoothed edges (antialiasing)
//   lite  up to 1.5x, no antialiasing: roughly half the pixels of full
//   flat  no 3D at all: the flat cab drawing, for weak phones and as the
//         fallback when the phone has no WebGL or keeps losing it
//
// The player picks one on the pause card, or leaves it on Auto. Auto starts
// at full (or where it ended up last visit) and steps down a tier whenever
// the median frame rate over a few seconds is too low for the frame cap the
// player chose: under 45 fps at 60, under 26 fps at 30. From lite it only
// drops to flat when the phone can't even hold 20 fps, because the 3D window
// is worth a little judder. It never steps back up during a visit (a phone
// with headroom still reads 60 fps with vsync, so there is nothing to
// measure), but a visit a day or more later tries full again.
//
// A steady 30 is a limit, not a struggling phone: iPhones hold every page to
// 30 a second in Low Power Mode, and Safari may slow a page inside another
// one until its first tap. Lite wouldn't make those any faster, so Auto stays
// on full. A phone that is really struggling swings between short and long
// frames instead.
//
// Pure: no DOM and no three, so the tests can run it.

export type Tier = 'full' | 'lite' | 'flat';
export type GraphicsChoice = 'auto' | Tier;
/** Frames per second the window may draw: 60, or 30 to save battery and heat. */
export type FrameCap = 60 | 30;

export interface Graphics {
  choice: GraphicsChoice;
  fps: FrameCap;
  /** Where Auto ended up last time, so the next visit starts there. */
  autoTier: Tier;
  /** When Auto last stepped down (ms since 1970), so a later visit can try full again; 0 if unknown. */
  autoAt: number;
}

export const DEFAULT_GRAPHICS: Graphics = { choice: 'auto', fps: 60, autoTier: 'full', autoAt: 0 };

export interface TierSettings {
  /** Cap on the screen's pixel ratio for the 3D picture. */
  pixelRatioCap: number;
  antialias: boolean;
}

export const TIER_SETTINGS: Record<Exclude<Tier, 'flat'>, TierSettings> = {
  full: { pixelRatioCap: 2, antialias: true },
  lite: { pixelRatioCap: 1.5, antialias: false },
};

export const TIERS: readonly Tier[] = ['flat', 'lite', 'full'];

export function isTier(v: unknown): v is Tier {
  return v === 'full' || v === 'lite' || v === 'flat';
}

export function isChoice(v: unknown): v is GraphicsChoice {
  return v === 'auto' || isTier(v);
}

export function isFrameCap(v: unknown): v is FrameCap {
  return v === 60 || v === 30;
}

/** Saved graphics settings, field by field: anything unknown takes the default. */
export function cleanGraphics(saved: unknown): Graphics {
  const g = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<keyof Graphics, unknown>>;
  return {
    choice: isChoice(g.choice) ? g.choice : DEFAULT_GRAPHICS.choice,
    fps: isFrameCap(g.fps) ? g.fps : DEFAULT_GRAPHICS.fps,
    autoTier: isTier(g.autoTier) ? g.autoTier : DEFAULT_GRAPHICS.autoTier,
    autoAt: typeof g.autoAt === 'number' && Number.isFinite(g.autoAt) ? g.autoAt : DEFAULT_GRAPHICS.autoAt,
  };
}

/** How long after a step down Auto tries full again, ms: a day, so a weak phone isn't made to judder on every visit. */
export const RETRY_MS = 24 * 60 * 60 * 1000;

/**
 * The tier to start with. `?gfx=full|lite|flat` in the address pins one for
 * this visit (for testing). Auto that ended on flat last time tries lite
 * again, so one bad evening (a hot phone, a background download) doesn't
 * lose the 3D window for good. Auto that ended on lite tries full again a
 * day later, for the same reason. `now` is ms since 1970.
 */
export function startTier(g: Graphics, urlTier: string | null, now: number): { tier: Tier; pinned: boolean } {
  if (isTier(urlTier)) return { tier: urlTier, pinned: true };
  if (g.choice !== 'auto') return { tier: g.choice, pinned: true };
  if (g.autoTier === 'flat') return { tier: 'lite', pinned: false };
  // A clock set back since then counts as a day gone by, or full might never return.
  const since = now - g.autoAt;
  return { tier: since >= 0 && since < RETRY_MS ? g.autoTier : 'full', pinned: false };
}

/** Auto steps down when the median frame rate is under this, for the frame cap. */
export function minFps(cap: FrameCap): number {
  return cap === 30 ? 26 : 45;
}

/** Below this on lite, Auto gives up on 3D and shows the flat drawing. */
export const FLAT_FPS = 20;

/** Seconds to wait after the 3D window appears (shaders compiling, first uploads). */
const WARMUP_S = 3;
/** Length of one measuring window, s. */
const WINDOW_S = 4;
/** A frame longer than this is a stall or a tab switch, not the frame rate. */
const STALL_S = 0.5;

/** The share of frames that must land on 1/30 s, give or take STEADY_SLACK_S, to call it a limit. */
const STEADY_SHARE = 0.9;
const STEADY_SLACK_S = 0.005;

/** Whether these frame times look held to 30 a second by the phone or browser (see the top of the file). */
export function heldTo30(deltas: readonly number[]): boolean {
  const on = deltas.filter((d) => Math.abs(d - 1 / 30) <= STEADY_SLACK_S).length;
  return deltas.length > 0 && on / deltas.length >= STEADY_SHARE;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

/**
 * Auto's frame-rate watcher. Feed it the real time between drawn frames
 * while the 3D window is on screen; it answers with a lower tier when one
 * window's median frame rate is too low. The median ignores the odd hitch.
 */
export class TierGovernor {
  private wait = WARMUP_S;
  private elapsed = 0;
  private deltas: number[] = [];
  /** Median frame rate of the last finished window (for the ?perf=1 readout). */
  lastFps: number | null = null;

  constructor(
    private tier: Tier,
    public enabled = true,
  ) {}

  get current(): Tier {
    return this.tier;
  }

  /** Start measuring again at `tier` (after a choice, a step down or a pause). */
  reset(tier: Tier = this.tier): void {
    this.tier = tier;
    this.wait = WARMUP_S;
    this.elapsed = 0;
    this.deltas = [];
  }

  /** Returns the new tier when it steps down, else null. */
  sample(dt: number, cap: FrameCap): Tier | null {
    if (dt <= 0 || dt > STALL_S || this.tier === 'flat') return null;
    if (this.wait > 0) {
      this.wait -= dt;
      return null;
    }
    this.elapsed += dt;
    this.deltas.push(dt);
    if (this.elapsed < WINDOW_S) return null;
    const fps = 1 / median(this.deltas);
    const held = heldTo30(this.deltas);
    this.lastFps = fps;
    this.elapsed = 0;
    this.deltas = [];
    if (!this.enabled) return null;
    const floor = this.tier === 'lite' ? FLAT_FPS : minFps(cap);
    if (fps >= floor || held) return null;
    const down: Tier = this.tier === 'full' ? 'lite' : 'flat';
    this.reset(down);
    return down;
  }
}

/**
 * The frame cap: whether enough time has passed since the last drawn frame.
 * A little slack (`0.9`) keeps a 60 Hz screen from skipping every other
 * frame at a 60 cap, and lands a 30 cap on every second refresh.
 */
export function dueForFrame(sinceLastS: number, cap: number): boolean {
  return sinceLastS >= 0.9 / cap;
}
