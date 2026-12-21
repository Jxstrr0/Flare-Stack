// Rig names and paint (Kelbo's visual push, 19 Dec 2026): name each of
// Sundog's rigs and pick its colours. Looks only: a rig's look never changes
// the well, the money or the rig's limits.
//
// A career keeps one look per rig, keyed by the rig's number in the fleet
// (rigUid, which never changes and is never reused), so two rigs of the same
// kind can carry different names. A rig with no look saved shows Sundog's
// stock paint and a default name ("Sundog 11" for rig 1, and so on).
//
// This file is pure (no DOM, no three.js): the paint screen
// (src/ui/rigLook.ts) edits looks with it, the 3D window
// (src/render/paint.ts) shows the look of the rig being drilled, and the
// save check uses isRigLook. The colours and which materials they tint are
// in src/data/rig/paint.json.

import paint from '../data/rig/paint.json';
import { t } from '../data/strings';

export type PaintPart = keyof typeof paint.parts;
export type SwatchId = keyof typeof paint.swatches;

export const PAINT_PARTS = Object.keys(paint.parts) as PaintPart[];
export const SWATCHES = Object.keys(paint.swatches) as SwatchId[];
export const NAME_MAX = paint.nameMax;

export interface RigLook {
  /** The name on the rig's banner, the report and the share card; empty means the default name. */
  name: string;
  /** The swatch each part is painted. */
  paint: Record<PaintPart, SwatchId>;
  /**
   * Wells drilled since the rig was bought or last had kit fitted: the 3D
   * window shows it as grime and rust (render.json `wear`). Left out when
   * clean; looks only, like the rest.
   */
  wells?: number;
}

/** A career's looks, by rig number (rigUid). Rigs with none show the stock look. */
export type RigLooks = Record<string, RigLook>;

/** Sundog's stock paint. */
export function stockPaint(): Record<PaintPart, SwatchId> {
  const out = {} as Record<PaintPart, SwatchId>;
  for (const part of PAINT_PARTS) out[part] = paint.parts[part].default as SwatchId;
  return out;
}

/** A fresh look: the stock paint and the default name. */
export function stockLook(): RigLook {
  return { name: '', paint: stockPaint() };
}

/** The default name for rig number `uid`: Sundog's rigs are numbered from 11. */
export function defaultRigName(uid: number): string {
  return t('rig.defaultName', { n: 10 + Math.max(1, Math.round(uid)) });
}

/** The look saved for rig `uid`, or the stock look. */
export function lookOf(looks: RigLooks | undefined, uid: number): RigLook {
  const saved = looks?.[String(uid)];
  return saved ? { name: saved.name, paint: { ...stockPaint(), ...saved.paint }, ...(saved.wells ? { wells: saved.wells } : {}) } : stockLook();
}

/** The name the player sees for rig `uid`. */
export function rigName(looks: RigLooks | undefined, uid: number): string {
  return lookOf(looks, uid).name || defaultRigName(uid);
}

/**
 * Tidies a typed name: spaces squeezed and trimmed, control characters and
 * symbols that would break the banner dropped, cut to NAME_MAX characters
 * (counted as the player sees them, so an accented letter counts once).
 * Returns '' for a blank name, which shows the default.
 */
export function cleanName(text: string): string {
  const kept = Array.from(text.normalize('NFC'))
    // Letters (any language), digits, spaces and plain punctuation only.
    .filter((ch) => /[\p{L}\p{N} .,'&#\-!?()/]/u.test(ch))
    .join('')
    .replace(/\s+/g, ' ')
    .trim();
  return Array.from(kept).slice(0, NAME_MAX).join('').trim();
}

/** Puts a look into a career's looks; a stock look with no name is simply left out. */
export function withLook(looks: RigLooks | undefined, uid: number, look: RigLook): RigLooks {
  const out: RigLooks = { ...(looks ?? {}) };
  const name = cleanName(look.name);
  const stock = stockPaint();
  const isStock = !name && !look.wells && PAINT_PARTS.every((p) => look.paint[p] === stock[p]);
  if (isStock) delete out[String(uid)];
  else out[String(uid)] = { name, paint: { ...look.paint }, ...(look.wells ? { wells: look.wells } : {}) };
  return out;
}

/** Rig `uid` after one more well: a little dirtier (the count stops at 999). */
export function wornAfterWell(looks: RigLooks | undefined, uid: number): RigLooks {
  const look = lookOf(looks, uid);
  return withLook(looks, uid, { ...look, wells: Math.min(999, (look.wells ?? 0) + 1) });
}

/** Rig `uid` with new kit fitted: cleaned up and painted out again. */
export function cleanedUp(looks: RigLooks | undefined, uid: number): RigLooks {
  const { wells: _, ...look } = lookOf(looks, uid);
  return withLook(looks, uid, look);
}

/** True for a colour only Longlight Supporters can pick (paint.json supporterOnly). */
export function supporterOnly(id: SwatchId): boolean {
  return (paint.supporterOnly as string[]).includes(id);
}

/** The daily-tour streak that earns a colour, in days (paint.json streakDays), or 0 for a colour everyone has. */
export function streakDays(id: SwatchId): number {
  return (paint.streakDays as Partial<Record<SwatchId, number>>)[id] ?? 0;
}

/** The next colour a longer streak earns, or null once they're all earned. */
export function nextStreakPaint(longest: number): SwatchId | null {
  return SWATCHES.filter((id) => streakDays(id) > longest).sort((a, b) => streakDays(a) - streakDays(b))[0] ?? null;
}

/**
 * The paint as it shows: a Supporter-only colour shows only for a Supporter,
 * and falls back to the part's stock colour otherwise (the save keeps it, so
 * it comes back when the phone knows again).
 */
export function paintShown(p: Record<PaintPart, SwatchId>, supporter: boolean): Record<PaintPart, SwatchId> {
  if (supporter) return p;
  const stock = stockPaint();
  const out = { ...p };
  for (const part of PAINT_PARTS) if (supporterOnly(out[part])) out[part] = stock[part];
  return out;
}

/** The colour of a swatch, as hex. */
export function swatchHex(id: SwatchId): string {
  return paint.swatches[id];
}

/** True for a well-formed saved look (the save check). */
export function isRigLook(x: unknown): x is RigLook {
  if (typeof x !== 'object' || x === null) return false;
  const look = x as Record<string, unknown>;
  if (typeof look.name !== 'string' || Array.from(look.name).length > NAME_MAX) return false;
  if (look.wells !== undefined && !(Number.isInteger(look.wells) && (look.wells as number) >= 0 && (look.wells as number) <= 999)) return false;
  const p = look.paint;
  if (typeof p !== 'object' || p === null) return false;
  return Object.entries(p).every(([part, swatch]) => (PAINT_PARTS as string[]).includes(part) && (SWATCHES as string[]).includes(swatch as string));
}

/** True for a well-formed set of looks: rig numbers as keys, each a look. */
export function isRigLooks(x: unknown): x is RigLooks {
  if (typeof x !== 'object' || x === null || Array.isArray(x)) return false;
  return Object.entries(x).every(([uid, look]) => /^\d{1,4}$/.test(uid) && isRigLook(look));
}

// ------------------------------------------------- the look on show

/**
 * The look of the rig in the 3D window right now, kept here so the window
 * can follow it without the screens reaching into the render code: the
 * session sets it when a tour starts on a career rig (null for free play,
 * which shows the stock look), and the paint screen sets it as the player
 * tries colours.
 */
type Listener = (look: RigLook | null, uid: number) => void;
let shown: RigLook | null = null;
let shownUid = 1;
const listeners = new Set<Listener>();

/** Shows rig `uid`'s look in the 3D window (null: the stock look). */
export function showLook(look: RigLook | null, uid = 1): void {
  shown = look ? { ...look, paint: { ...look.paint } } : null;
  shownUid = uid;
  for (const fn of listeners) fn(shown, shownUid);
}

/** The name of the rig in the 3D window, or null off the career (the stock look). */
export function shownRigName(): string | null {
  return shown ? shown.name || defaultRigName(shownUid) : null;
}

/** Calls `fn` now and whenever the look on show changes; returns a function that stops it. */
export function onShownLook(fn: Listener): () => void {
  listeners.add(fn);
  fn(shown, shownUid);
  return () => listeners.delete(fn);
}
