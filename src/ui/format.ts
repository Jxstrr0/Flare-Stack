// Every number the player reads goes through here, in their units.
//
// The sim works in oilfield units only. This module turns them into text,
// oilfield (ft, ppg, psi, bbl, gpm, klb, °F) or metric (m, kg/m³, kPa, m³,
// L/min, kdaN, °C), with Canadian number formatting. Switching units is a
// settings flag, never a change anywhere else (Kelbo, 17 Dec 2026).

export type Units = 'oilfield' | 'metric';

// Conversion factors from oilfield to metric.
const M_PER_FT = 0.3048;
const KGM3_PER_PPG = 119.826;
const KPA_PER_PSI = 6.894757;
const M3_PER_BBL = 0.1589873;
const LMIN_PER_GPM = 3.785412;
const KDAN_PER_KLB = 0.4448222;

const numberFormats = new Map<number, Intl.NumberFormat>();

/** A number with a fixed count of decimals and thousands separators (en-CA). */
export function num(value: number, decimals = 0): string {
  let f = numberFormats.get(decimals);
  if (!f) {
    f = new Intl.NumberFormat('en-CA', { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    numberFormats.set(decimals, f);
  }
  // Avoid showing "-0".
  const v = Math.abs(value) < 0.5 * 10 ** -decimals ? 0 : value;
  return f.format(v);
}

/** A number with an explicit + sign when positive. */
export function signed(value: number, decimals = 0): string {
  const text = num(value, decimals);
  return value > 0 && text !== num(0, decimals) ? `+${text}` : text;
}

/** One measure: how to show its value, and its unit label. */
export interface Measure {
  value: (x: number) => string;
  unit: string;
}

export interface Formatter {
  units: Units;
  depth: Measure;
  rate: Measure;
  density: Measure;
  pressure: Measure;
  volume: Measure;
  /** A pit gain or loss, with a sign. */
  gain: Measure;
  /** A pump's output a stroke: small, so it keeps more decimals than a volume. */
  pumpOutput: Measure;
  flow: Measure;
  weight: Measure;
  temperature: Measure;
  money: (dollars: number) => string;
  /** Money for a small readout: millions to two places from $10M up. */
  moneyShort: (dollars: number) => string;
  /** A price per length of hole: a footage rate, "$91/ft" or "$299/m". */
  moneyPerDepth: (dollarsPerFt: number) => string;
  /** Value and unit together, for helper and radio lines. */
  full: (m: Measure, x: number) => string;
  /** Shown units per oilfield unit, for a chart's scale (axisTicks). */
  scale: { depth: number; density: number; pressure: number };
  /**
   * What the player typed, read back into oilfield units for the sim
   * (their kill sheet). Null when it isn't a number.
   */
  read: { density: (text: string) => number | null; pressure: (text: string) => number | null };
}

/**
 * A number the player typed, or null. Spaces and en-CA thousands commas
 * are dropped ("1,250" is 1250); a lone comma before one or two digits is
 * read as a decimal point ("11,3" is 11.3), as a phone keypad may type it.
 */
export function readNumber(text: string): number | null {
  let s = text.trim().replace(/\s/g, '');
  if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.');
  else s = s.replace(/,/g, '');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

/** One mark on a chart's scale: where it goes (in oilfield units) and its number (in the player's). */
export interface Tick {
  at: number;
  text: string;
}

/**
 * Round numbers for a chart's scale between two values, at most `most` of
 * them, in steps of 1, 2 or 5. `scale` turns the values into the player's
 * units (Formatter.scale), so a metric chart gets round metric numbers.
 */
export function axisTicks(lo: number, hi: number, scale: number, most: number): Tick[] {
  const from = lo * scale;
  const to = hi * scale;
  if (!(to > from) || most < 1) return [];
  const rough = 10 ** Math.floor(Math.log10((to - from) / most));
  let step = rough;
  for (const k of [1, 2, 5, 10, 20]) {
    step = rough * k;
    if (Math.floor(to / step + 1e-9) - Math.ceil(from / step - 1e-9) + 1 <= most) break;
  }
  const out: Tick[] = [];
  for (let n = Math.ceil(from / step - 1e-9); n * step <= to * (1 + 1e-9); n++) {
    out.push({ at: (n * step) / scale, text: num(n * step, step < 1 ? 1 : 0) });
  }
  return out;
}

function money(dollars: number): string {
  const sign = dollars < 0 ? '-' : '';
  return `${sign}$${num(Math.abs(dollars))}`;
}

/**
 * Money for a small box: whole dollars up to $10 million, then millions to
 * two places ("$23.88M"), so a semi-submersible's budget fits the cab's
 * readout at the largest text size.
 */
function moneyShort(dollars: number): string {
  if (Math.abs(dollars) < 10_000_000) return money(dollars);
  const sign = dollars < 0 ? '-' : '';
  return `${sign}$${(Math.abs(dollars) / 1_000_000).toFixed(2)}M`;
}

export function formatter(units: Units): Formatter {
  const metric = units === 'metric';
  const full = (m: Measure, x: number): string => `${m.value(x)} ${m.unit}`;
  return {
    units,
    scale: metric ? { depth: M_PER_FT, density: KGM3_PER_PPG, pressure: KPA_PER_PSI } : { depth: 1, density: 1, pressure: 1 },
    depth: metric ? { value: (ft) => num(ft * M_PER_FT), unit: 'm' } : { value: (ft) => num(ft), unit: 'ft' },
    rate: metric
      ? { value: (fph) => num(fph * M_PER_FT), unit: 'm/hr' }
      : { value: (fph) => num(fph), unit: 'ft/hr' },
    density: metric
      ? { value: (ppg) => num(ppg * KGM3_PER_PPG), unit: 'kg/m³' }
      : { value: (ppg) => num(ppg, 2), unit: 'ppg' },
    pressure: metric
      ? { value: (psi) => num(psi * KPA_PER_PSI), unit: 'kPa' }
      : { value: (psi) => num(psi), unit: 'psi' },
    volume: metric
      ? { value: (bbl) => num(bbl * M3_PER_BBL, 2), unit: 'm³' }
      : { value: (bbl) => num(bbl, 1), unit: 'bbl' },
    gain: metric
      ? { value: (bbl) => signed(bbl * M3_PER_BBL, 2), unit: 'm³' }
      : { value: (bbl) => signed(bbl, 1), unit: 'bbl' },
    pumpOutput: metric
      ? { value: (bbl) => num(bbl * M3_PER_BBL, 4), unit: 'm³' }
      : { value: (bbl) => num(bbl, 3), unit: 'bbl' },
    flow: metric
      ? { value: (gpm) => num(gpm * LMIN_PER_GPM), unit: 'L/min' }
      : { value: (gpm) => num(gpm), unit: 'gpm' },
    weight: metric
      ? { value: (klb) => num(klb * KDAN_PER_KLB, 1), unit: 'kdaN' }
      : { value: (klb) => num(klb), unit: 'klb' },
    temperature: metric
      ? { value: (f) => num(((f - 32) * 5) / 9), unit: '°C' }
      : { value: (f) => num(f), unit: '°F' },
    money,
    moneyShort,
    moneyPerDepth: (perFt) => (metric ? `${money(perFt / M_PER_FT)}/m` : `${money(perFt)}/ft`),
    full,
    read: {
      density: (text) => {
        const n = readNumber(text);
        return n === null ? null : metric ? n / KGM3_PER_PPG : n;
      },
      pressure: (text) => {
        const n = readNumber(text);
        return n === null ? null : metric ? n / KPA_PER_PSI : n;
      },
    },
  };
}

/**
 * Formats a radio line's values by name. The sim names each value after
 * what it measures (depthFt, ppg, bbl...), so the radio can speak in the
 * player's units. Unknown names pass through as plain numbers.
 */
export function radioValue(f: Formatter, name: string, value: number | string): string {
  if (typeof value === 'string') return value;
  switch (name) {
    case 'depthFt':
    case 'topFt':
    case 'baseFt':
    case 'newFt':
    case 'slideFt':
    case 'hsFt': // wave height offshore
    case 'limitFt':
    case 'offsetFt': // the drillship off the well
    case 'ft':
      return f.full(f.depth, value);
    case 'ppg':
    case 'kmw':
    case 'forecast':
      return f.full(f.density, value);
    case 'bbl':
      return f.full(f.volume, value);
    case 'sidpp':
    case 'sicp':
    case 'maasp':
    case 'psi':
    case 'target':
    case 'icp':
    case 'fcp':
    case 'clf': // the choke line's friction, and the casing to start the kill at
    case 'start':
      return f.full(f.pressure, value);
    case 'ftHr':
      return f.full(f.rate, value);
    case 'gpm':
      return f.full(f.flow, value);
    case 'klb':
    case 'maxKlb':
      return f.full(f.weight, value);
    case 'tempF':
      return f.full(f.temperature, value);
    case 'pct':
      return `${num(value)}%`;
    case 'hours':
      return num(value, 1);
    default:
      return num(value);
  }
}
