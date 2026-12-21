// Weather for the 3D cab window: cloud, falling snow and snow on the ground,
// and (Kelbo, 21 Dec 2026) rain and sleet, fog, blowing snow and summer
// thunderstorms.
//
// Presentation only (plan v2, milestone 4): the weather never changes the
// well. It comes from a hash of the tour's seed and the date, so the same
// tour always has the same weather, and a day's snow starts and stops at the
// same hours every time it is played. Freeze-ups and weather that matters to
// the sim come later, in the sim, with their own seeded stream.
//
// Pure: no DOM and no three. Numbers live in src/data/tuning/render.json.

import tuning from '../data/tuning/render.json';

export interface Weather {
  /** 0 clear to 1 overcast. */
  cloud: number;
  /** 0 to 1: how hard the snow is falling now. */
  snowfall: number;
  /** 0 to 1: how white the ground and upward faces are. */
  cover: number;
  /** 0 to 1: how hard it is raining (sleet or snow in cold air: frozenShare). */
  rain: number;
  /** 0 to 1: a thunderstorm's strength (lightning when dark), 0 on other days. */
  storm: number;
  /** 0 to 1: how thick the fog is. */
  fog: number;
  /** 0 to 1: how hard the wind is blowing the fallen snow about. */
  blow: number;
}

const W = tuning.weather;
type Range = [number, number];
const SNOW_HOURS = W.snowHours as Range;
const SNOW_STRENGTH = W.snowStrength as Range;
const CLOUDY = W.cloudy as Range;
const WET = W.wet;
const range = (r: number[], x: number): number => r[0]! + x * (r[1]! - r[0]!);

/**
 * How much of the rain falls frozen at this air temperature: 0 rain, 1 all
 * sleet (below sleetF[0] it is snow, which the caller draws as flakes). Pure.
 */
export function frozenShare(airTempF: number): number {
  const [cold, warm] = WET.sleetF as Range;
  return Math.min(1, Math.max(0, (warm - airTempF) / (warm - cold)));
}

/** FNV-1a: a small, stable 32-bit hash of a string, as a number from 0 to 1. */
export function hash01(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0) / 4294967296;
}

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/**
 * The weather on a tour at a date and clock hour (0 to 24, minutes as a
 * fraction). `pin` forces a look for testing ('clear', 'cloud' or 'snow').
 */
export function weatherAt(seed: string, month: number, day: number, hour: number, pin?: string | null): Weather {
  const m = W.months[Math.min(12, Math.max(1, Math.round(month))) - 1]!;
  const dry = { rain: 0, storm: 0, fog: 0, blow: 0 };
  if (pin === 'clear') return { cloud: 0, snowfall: 0, cover: m.cover, ...dry };
  if (pin === 'cloud') return { cloud: 0.85, snowfall: 0, cover: m.cover, ...dry };
  if (pin === 'snow') return { cloud: 1, snowfall: 0.8, cover: Math.max(m.cover, 0.85), ...dry };
  if (pin === 'rain' || pin === 'sleet') return { cloud: 0.95, snowfall: 0, cover: 0, ...dry, rain: 0.8 };
  if (pin === 'storm') return { cloud: 1, snowfall: 0, cover: 0, ...dry, rain: 1, storm: 1 };
  if (pin === 'fog') return { cloud: 0.6, snowfall: 0, cover: m.cover, ...dry, fog: 0.9 };
  if (pin === 'blow') return { cloud: 0.5, snowfall: 0, cover: 1, ...dry, blow: 0.9 };

  const key = `${seed}:${month}:${day}`;
  const mi = Math.min(12, Math.max(1, Math.round(month))) - 1;
  /** One spell over the day: starts at `start`, lasts `length` hours, easing in and out over `ease`. */
  const spell = (start: number, length: number, ease: number): number => {
    const into = hour - start;
    return into < 0 || into > length ? 0 : smooth(0, ease, into) * (1 - smooth(length - ease, length, into));
  };
  // Fog: some mornings it forms in the small hours and burns off.
  const foggy = hash01(`${key}:fog`) < WET.fogChance[mi]!;
  const fog = foggy
    ? spell(range(WET.fogStart, hash01(`${key}:fogStart`)), range(WET.fogHours, hash01(`${key}:fogHours`)), 1) * range(WET.fogStrength, hash01(`${key}:fogStrength`))
    : 0;
  // Blowing snow: a windy day with snow lying, gusting through the day.
  const blowing = (cover: number): number => {
    if (cover < WET.blowCover || hash01(`${key}:blow`) >= WET.blowChance[mi]!) return 0;
    const gust = 0.75 + 0.25 * Math.sin(hour * 1.7 + hash01(`${key}:gust`) * 6.28);
    return range(WET.blowStrength, hash01(`${key}:blowStrength`)) * gust;
  };
  const snowDay = hash01(`${key}:snow`) < m.snowChance;
  if (snowDay) {
    // One spell of snow: it starts at some hour and lasts some hours, easing
    // in and out, and the ground whitens while it falls.
    const start = hash01(`${key}:start`) * 24;
    const length = SNOW_HOURS[0] + hash01(`${key}:length`) * (SNOW_HOURS[1] - SNOW_HOURS[0]);
    const into = hour - start;
    const ease = W.snowEaseHours;
    const falling = into < 0 || into > length ? 0 : smooth(0, ease, into) * (1 - smooth(length - ease, length, into));
    const strength = SNOW_STRENGTH[0] + hash01(`${key}:strength`) * (SNOW_STRENGTH[1] - SNOW_STRENGTH[0]);
    const fallen = into <= 0 ? 0 : Math.min(1, (Math.min(into, length) * W.coverPerHour) * strength);
    // Cloud gathers an hour or two before and clears after.
    const cloud = into < -2 || into > length + 2 ? W.snowDayCloud : Math.max(W.snowDayCloud, 1 - Math.max(0, -into, into - length) / 2);
    const cover = Math.min(1, m.cover + fallen);
    return { cloud, snowfall: falling * strength, cover, rain: 0, storm: 0, fog: 0, blow: blowing(cover) };
  }
  // A spell of rain, like the snow; some summer ones are thunderstorms.
  if (hash01(`${key}:rain`) < WET.rainChance[mi]!) {
    const start = hash01(`${key}:rainStart`) * 24;
    const length = range(WET.rainHours, hash01(`${key}:rainLength`));
    const stormy = hash01(`${key}:storm`) < WET.stormChance[mi]!;
    const strength = range(stormy ? WET.stormStrength : WET.rainStrength, hash01(`${key}:rainStrength`));
    const falling = spell(start, length, W.snowEaseHours) * strength;
    const into = hour - start;
    const cloud = into < -2 || into > length + 2 ? W.snowDayCloud : Math.max(W.snowDayCloud, 1 - Math.max(0, -into, into - length) / 2);
    return { cloud, snowfall: 0, cover: m.cover, rain: falling, storm: stormy ? falling : 0, fog: 0, blow: 0 };
  }
  const cloudy = hash01(`${key}:cloud`) < m.cloudChance;
  const cloud = cloudy ? CLOUDY[0] + hash01(`${key}:cloudAmount`) * (CLOUDY[1] - CLOUDY[0]) : 0;
  const blow = blowing(m.cover);
  return { cloud: Math.max(cloud, fog * 0.6), snowfall: 0, cover: m.cover, rain: 0, storm: 0, fog: blow > 0 ? 0 : fog, blow };
}

export interface Flash {
  /** 0 to 1: how bright the lightning is right now. */
  light: number;
  /** The storm slot this flash belongs to (-1: none due), so its thunder is sent once. */
  slot: number;
  /** Seconds since the flash struck (negative before it does). */
  sinceS: number;
  /** How long after the flash its thunder comes. */
  thunderDelayS: number;
}

/**
 * Lightning at `time` real seconds in a storm of strength `storm` (0 to 1)
 * under a sky `dark` (0 day to 1 night) (render.json sky.lightning). At most
 * one flash in each slot, as two quick pulses that fade, so flashes never
 * come faster than every few seconds. Pure: the same seed and time always
 * give the same flash.
 */
/** No flash this frame. */
export const NO_FLASH: Readonly<Flash> = { light: 0, slot: -1, sinceS: -1, thunderDelayS: 0 };

export function lightningAt(time: number, storm: number, dark: number, seed: string): Flash {
  const L = tuning.sky.lightning;
  const none = NO_FLASH;
  if (storm <= 0 || dark < L.minDark) return none;
  const slot = Math.floor(time / L.slotS);
  if (hash01(`${seed}:bolt:${slot}`) >= storm * L.chance) return none;
  const at = slot * L.slotS + hash01(`${seed}:boltAt:${slot}`) * L.slotS * 0.66;
  const since = time - at;
  const thunderDelayS = L.thunderS[0]! + hash01(`${seed}:thunder:${slot}`) * (L.thunderS[1]! - L.thunderS[0]!);
  if (since < 0) return { ...none, slot, sinceS: since, thunderDelayS };
  // Two pulses, the second a little weaker, each fading fast.
  const pulse = (t: number): number => (t < 0 ? 0 : Math.exp(-t / (L.fadeS / 3)));
  const light = Math.min(1, pulse(since) + 0.7 * pulse(since - L.pulseS)) * Math.min(1, (dark - L.minDark) / 0.3 + 0.4);
  return { light: light < 0.01 ? 0 : light, slot, sinceS: since, thunderDelayS };
}
