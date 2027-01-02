// What the cab screen shows, worked out from the tour state as plain text and
// levels. No DOM here, so tests can check every line the player can read.
// screen.ts puts these values on the page.

import { isDailyWell, loadRecord } from '../game/daily';
import { shownRigName } from '../game/rigLook';
import { t, tDynamic, type StringKey } from '../data/strings';
import alarmTuning from '../data/tuning/alarms.json';
import { LAMPS, MORE_LAMPS, lampAcked, lamps, type LampId, type LampLevel } from '../sim/alarms';
import { ackFor, quietCall } from '../game/alarmack';
import { crewClock, wallClock } from '../sim/clock';
import type { RadioCall, Urgency } from '../sim/radio';
import { freezeWarning } from '../sim/crew';
import { treatDue } from '../sim/h2s';
import { chattering, pastEdge } from '../sim/drilling';
import { NO_MARGIN, bitTvd, budgetLeft, edgeNow, geometryOf, getWell, holePct, rigOf, shownGasUnits, type TourState } from '../sim/tour';
import { atKillWeight } from '../sim/kill';
import { driftOver, killedAndDead, killSettling } from '../sim/killtour';
import { pathTuning } from '../sim/path';
import { crewSliding, slideDue, sectionReading, steersItself, type SectionReading } from '../sim/pathtour';
import render from '../data/tuning/render.json';
import wellTuning from '../data/tuning/well.json';
import { layerAt, REGIONS } from '../sim/data';
import { sectionsOf } from '../sim/plan';
import { annulusLayout } from '../sim/column';
import type { KillChart } from './killconsole';
import { seaNowFt } from '../sim/seatour';
import { disconnectOffered } from '../sim/riser';
import { minutesLeft, nextRing, powerHelps, powerShare, stationTrouble, watchCircle, watchOf, type Watch } from '../sim/station';
import { chillUseful, glycolOffered } from '../sim/arctictour';
import { formatter, num, radioValue, type Formatter, type Measure, type Units } from './format';
import { buildReport, paceHours } from '../game/report';
import { settle } from '../game/economy';
import { reportView, type ReportView } from './report';
import { feedFtPerSec } from '../sim/hookload';
import type { WeightView } from './weight';
import type { CabinPanel, PanelRow } from '../render/consolescreens';
import { torqueShare } from '../audio/floorsounds';
import { hasKit } from '../sim/kit';

export const GAUGES = ['pit', 'spp', 'ecd', 'gas', 'mud', 'temp', 'returns', 'rate', 'drag', 'hole', 'bit', 'h2s', 'inc', 'zone', 'tf', 'dd'] as const;

/** Gauge pages, swiped left and right: the four core gauges first (plan v2). */
export const GAUGE_PAGES: readonly (readonly GaugeId[])[] = [
  ['pit', 'spp', 'ecd', 'gas'],
  ['mud', 'temp', 'returns', 'rate'],
  ['drag', 'hole', 'bit', 'h2s'],
  // The section gauge, on directional wells only (docs/rules/FIREWEED.md, section 3).
  ['inc', 'zone', 'tf', 'dd'],
];
/** The gauge page that only shows on a directional well. */
export const SECTION_PAGE = 3;

/**
 * How the gauges are grouped now. Where they swipe by fours (a short phone, a
 * phone on its side), a well being steered puts what you steer by beside the
 * pit on the first page, and the rest of the core four on the next. Where they
 * all show at once, or in trouble, the groups stay as GAUGE_PAGES has them,
 * with the section page straight after the core four.
 */
export function gaugePages(o: { directional: boolean; steering: boolean; stacked: boolean }): { name: StringKey; ids: readonly GaugeId[] }[] {
  const page = (i: number): { name: StringKey; ids: readonly GaugeId[] } => ({ name: `gauge.page.${i + 1}` as StringKey, ids: GAUGE_PAGES[i]! });
  if (!o.directional) return [page(0), page(1), page(2)];
  if (o.steering && !o.stacked) {
    return [
      { name: 'gauge.page.steer', ids: ['pit', 'zone', 'tf', 'dd'] },
      { name: 'gauge.page.steerCore', ids: ['spp', 'ecd', 'gas', 'inc'] },
      page(1),
      page(2),
    ];
  }
  return [page(0), page(SECTION_PAGE), page(1), page(2)];
}
export type GaugeId = (typeof GAUGES)[number];

/** A gauge's colour: clear, amber or red. */
export type GaugeLevel = 'off' | 'warn' | 'danger';

export interface GaugeView {
  /** Number the arc shows (oilfield units; the arc only cares about position). */
  value: number;
  /** Where the bar sits, when it isn't the reading itself (the Rate gauge). */
  bar?: number;
  text: string;
  unit: string;
  level: GaugeLevel;
  spoken: string;
}

/** Near enough to the best rate to call it the sweet spot. */
const SWEET_SHARE = 0.9;

/** The Rate gauge's full bar (its trend is scaled to this too, ft/hr). */
export const RATE_BAR = 400;

/**
 * Where trouble starts on a gauge's bar, in the gauge's own (oilfield)
 * units: the readings that light its lamp amber (warn) or red (danger),
 * each as from-to spans. Gauges without a lamp have none.
 */
export interface GaugeZones {
  warn: [number, number][];
  danger: [number, number][];
}

export interface RadioView {
  id: number;
  speaker: string;
  speakerId: string;
  text: string;
  urgency: Urgency;
  /** The cab clock when it was said, for the radio log. */
  time: string;
}

export interface FaderView {
  readout: string;
  spoken: string;
  disabled: boolean;
  /** The mud fader's dashed line: kill mud while shut in on a kick, else the plan's mud for this section, ppg (null for none). */
  planPpg?: number | null;
}

export interface ActionView {
  label: string;
  enabled: boolean;
  /** Needs a hold to fire (the costly or dangerous ones). */
  hold: boolean;
  /** Lit up: the thing to do now. */
  lit?: boolean;
  /** Shut in, with a kick coming in: full red and pulsing until it's done. */
  alarm?: boolean;
}

/** The drillship over the well, for the watch circle (src/ui/watchcircle.ts). */
export interface StationView {
  watch: Watch;
  /** How far off, a share of the riser's limit. */
  share: number;
  offset: string;
  power: string;
  trouble: boolean;
  spoken: string;
}

export interface CabView {
  depth: string;
  rate: string;
  budget: string;
  /** How close the rate is to this rock's best, 0 to 1 (0 when the bit isn't drilling), and whether it chatters past it. */
  rateShare: number;
  chatter: boolean;
  budgetLow: boolean;
  /** How far from the start depth to TD, 0 to 1, and the small line under each readout ('' for none). */
  depthShare: number;
  depthNote: string;
  rateNote: string;
  paceNote: string;
  clock: string;
  mode: string;
  crewClock: boolean;
  /** `acked`: lit, and acknowledged by the driller (src/game/alarmack.ts): steady, no reminders. */
  lamps: Record<LampId, { level: LampLevel; spoken: string; acked: boolean }>;
  /** The marker for the second lamp page: the worst lamp lit over there. */
  moreLamps: { level: LampLevel; spoken: string; acked: boolean };
  radio: RadioView | null;
  radioLog: RadioView[];
  gauges: Record<GaugeId, GaugeView>;
  /** The ECD gauge's safe band, ppg (null if nothing to show). */
  ecdBand: { pore: number | null; frac: number | null };
  /** The SPP gauge's band during a kill: the schedule, give or take the coach's tolerance, psi. */
  sppBand: { from: number | null; to: number | null };
  /** The drillship's watch circle (null on every other rig). */
  station: StationView | null;
  /** A directional well: the section gauge page shows, and its zone gauge's band (ft about the centre line). */
  directional: boolean;
  zoneBand: { from: number | null; to: number | null };
  /** Each gauge's amber and red zones (gauges with none are left out). */
  zones: Partial<Record<GaugeId, GaugeZones>>;
  /** The Kill sheet view in the cab window. */
  killSheet: KillSheetView;
  helper: string;
  faders: Record<'wob' | 'rotary' | 'pumps' | 'mud' | 'choke', FaderView>;
  /** The weight indicator on the landscape cab's console. */
  weight: WeightView;
  /** The brake handle's readout: how fast the block is coming down (landscape cab). */
  brake: FaderView;
  actions: Record<'flowCheck' | 'shutIn' | 'casing' | 'bitTrip', ActionView>;
  /** The end-of-well report: handed over, or lost in a blowout (src/ui/report.ts). */
  done: ReportView | null;
  /** Labels for the Hole view, in the player's units. */
  hole: { bit: string; ecd: string; shoe: string; casingPoint: string | null; pore: string; frac: string };
}

/** The Kill sheet view: a status line, the schedule as a chart, and the sheet's rows. */
export interface KillSheetView {
  /** One short line for the Kill tab. */
  status: string;
  /** ICP, FCP and the kill mud on one line (null before a kill sheet). */
  summary: string | null;
  /** What to do next, in full, at the top of the open sheet (null when there's nothing to do). */
  note: string | null;
  /** The kill console: the schedule, both gauges and the gas in the hole (null before a kill sheet). */
  chart: KillChart | null;
  rows: [string, string][];
  /** The player's own working, from Senior driller (null when the toolpush fills the sheet in). */
  form: KillFormView | null;
}

/**
 * Where the player's own kill sheet stands (src/game/session.ts, sheetState):
 * 'none' when the toolpush fills it in or the kill is under way, 'open' while
 * it waits to check out, 'checked' once it has.
 */
export type OwnSheet = 'none' | 'open' | 'checked';

/** The four lines the player works out: each with its unit and the formula shown when it's wrong. */
export interface KillFormView {
  checked: boolean;
  /** Changes when a new kill sheet goes up, so the form starts blank. */
  sheetId: number;
  lines: Record<'kmw' | 'icp' | 'fcp' | 'toBit', { label: string; unit: string; formula: string; decimal: boolean }>;
}

/** The fader settings the player has chosen, in real units. */
export interface FaderSettings {
  wobKlb: number;
  rpm: number;
  gpm: number;
  mudTargetPpg: number;
  chokeOpen: number;
  /** The brake handle, when it drives weight on bit (src/sim/hookload.ts). */
  brakeRelease?: number;
}

export function cabView(state: TourState, units: Units, faders: FaderSettings, selected: GaugeId, own: OwnSheet = 'none'): CabView {
  const f = formatter(units);
  const live = state.live;
  const lampLevels = lamps(state);
  const well = getWell(state.wellId);

  // Top readouts.
  const edge = edgeNow(state);
  const rate =
    state.mode === 'connection'
      ? t('readout.connection')
      : state.mode === 'drilling'
        ? live.ropFtHr > 0
          ? f.full(f.rate, live.ropFtHr)
          : t('readout.offBottom')
        : t(modeKey(state));
  const left = budgetLeft(state);

  // Cab wall.
  const wall = wallClock(state);
  const monthKey = `month.${wall.month}`;
  const clock = t('clock.wall', {
    month: tDynamic(monthKey),
    day: wall.day,
    time: clockTime(wall),
  });

  // Lamps.
  const ack = ackFor(state);
  const lampViews = {} as CabView['lamps'];
  for (const id of LAMPS) {
    const level = lampLevels[id];
    const acked = lampAcked(ack, id, level);
    const spoken = t('lamp.state', { lamp: t(`lamp.${id}`), level: t(`lamp.${level}`) });
    lampViews[id] = { level, acked, spoken: acked ? t('lamp.ackedState', { lamp: spoken }) : spoken };
  }

  // The second lamp page's marker. BOP's white status shows as white.
  const litMore = MORE_LAMPS.filter((id) => lampLevels[id] !== 'off');
  const moreLevel = litMore.reduce<LampLevel>((w, id) => (rank(lampLevels[id]) > rank(w) || w === 'off' ? lampLevels[id] : w), 'off');
  const moreLamps = {
    level: moreLevel,
    acked: litMore.length > 0 && litMore.every((id) => lampLevels[id] === 'on' || lampViews[id].acked),
    spoken: litMore.length
      ? t('lamp.moreLit', { lamps: litMore.map((id) => lampViews[id].spoken).join(', ') })
      : t('lamp.state', { lamp: t('lamp.more'), level: t('lamp.off') }),
  };

  // Gauges.
  const section = sectionReading(state);
  const gauges = gaugeViews(state, f, lampLevels, section);

  // ECD window: the forecast (what the player was told), never the truth.
  const pore = live.windowPorePpg;
  const frac = live.windowFracPpg;

  // Radio.
  const calls = state.radio.calls;
  const said = (c: RadioCall): string => clockTime(wallClock(state, c.atSeconds));
  const radioLog = calls.slice(-8).reverse().map((c) => radioView(c, f, said(c)));
  // The strip shows the newest call, passing over repeats of a warning the
  // driller has acknowledged (they go in the log quietly) and a kill's drift
  // that has been put right.
  // While a kick runs, danger keeps the strip: "Shut her in!" used to give way
  // a second later to the mud logger on weighting up (play test, 1 Jan 2027).
  const fresh = [...calls].reverse().filter((c) => !quietCall(ack, c) && !driftOver(state, c.key));
  const kickOn = state.mode !== 'shutIn' && lampLevels.kick === 'danger';
  const stripCall = (kickOn && fresh.find((c) => c.urgency === 'danger' && (KICK_CALLS.includes(c.key) || state.seconds - c.atSeconds < DANGER_HOLD_S))) || (fresh[0] ?? null);

  return {
    depth: f.full(f.depth, state.holeDepthFt),
    rate,
    budget: f.moneyShort(left),
    rateShare: edge?.share ?? 0,
    chatter: chattering(edge),
    budgetLow: left < 0,
    depthShare: Math.min(1, Math.max(0, (state.holeDepthFt - well.startDepthFt) / Math.max(1, well.tdFt - well.startDepthFt))),
    depthNote: t('readout.toTd', { td: f.full(f.depth, well.tdFt) }),
    rateNote: !edge || live.ropFtHr <= 0 || state.mode !== 'drilling' ? '' : chattering(edge) ? t('readout.chatter') : t('readout.ofBest', { pct: `${num(edge.share * 100)}%` }),
    paceNote: paceNote(state),
    clock,
    mode: t(modeKey(state)),
    crewClock: crewClock(state, ack),
    lamps: lampViews,
    moreLamps,
    radio: stripCall ? radioView(stripCall, f, said(stripCall)) : null,
    radioLog,
    gauges,
    ecdBand: { pore, frac },
    sppBand:
      live.killTargetPsi === null
        ? { from: null, to: null }
        : { from: live.killTargetPsi - wellTuning.kill.coachTolerancePsi, to: live.killTargetPsi + wellTuning.kill.coachTolerancePsi },
    station: stationView(state, f),
    directional: section !== null,
    zoneBand: section ? { from: -section.halfFt, to: section.halfFt } : { from: null, to: null },
    zones: gaugeZones(state, pore, frac, section),
    killSheet: killSheetView(state, f, own, faders),
    // A section gauge chosen on an earlier, directional well: back to the pit.
    helper: helperLine(state, f, gauges, section || !GAUGE_PAGES[SECTION_PAGE]?.includes(selected) ? selected : 'pit', pore, frac, own, faders),
    faders: faderViews(state, f, faders, own),
    weight: weightView(state, f),
    brake: brakeView(state, f, faders.brakeRelease ?? 0),
    actions: actionViews(state, well.tdFt, f, killStep(state, faders, own), faders, lampLevels.kick),
    done: state.mode === 'done' || state.mode === 'lost' ? finishedReport(state, f) : null,
    hole: holeLabels(state, f),
  };
}

/** "0.4 h under par". Nothing on a guided well or a call-out (par is the whole well's there), or within a few minutes of the start. */
function paceNote(state: TourState): string {
  if (getWell(state.wellId).guide || state.chair || state.mode === 'done' || state.mode === 'lost') return '';
  const hours = Math.round(paceHours(state) * 10) / 10;
  if (hours === 0) return t('readout.onPar');
  return t(hours < 0 ? 'readout.under' : 'readout.over', { hours: num(Math.abs(hours), 1) });
}

/** The crew's calls to shut in: one of these keeps the strip for as long as the KICK lamp is red. */
const KICK_CALLS = ['radio.pitGain', 'radio.flowingHard', 'radio.flowCheckFlowing', 'radio.casingFlowing', 'radio.kickOpen'];
/** How long any other danger call may, game seconds. */
const DANGER_HOLD_S = 1800;

/** 07:05 on the cab's 24-hour clock. */
function clockTime({ hour, minute }: { hour: number; minute: number }): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** Puts a radio call into words, in the player's units. */
export function radioView(call: RadioCall, f: Formatter, time = ''): RadioView {
  const values: Record<string, string> = {};
  for (const [name, value] of Object.entries(call.params)) {
    values[name] = name === 'rock' ? tDynamic(`rock.${String(value)}`) : radioValue(f, name, value);
  }
  return {
    id: call.id,
    speaker: tDynamic(`speaker.${call.speaker}`),
    speakerId: call.speaker,
    text: capitalise(tDynamic(call.key, values)),
    urgency: call.urgency,
    time,
  };
}

/** The drillship's watch circle: how far off the well, and the engines. */
function stationView(state: TourState, f: Formatter): StationView | null {
  const s = state.station;
  if (!s) return null;
  const well = getWell(state.wellId);
  const watch = watchOf(state, well);
  const offset = f.full(f.depth, Math.round(s.offsetFt));
  const pct = `${num(powerShare(s.event) * 100)}%`;
  return {
    watch,
    share: s.offsetFt / watchCircle(well).limitFt,
    offset: t('station.offset', { offset }),
    power: t('station.power', { pct }),
    trouble: stationTrouble(state, well),
    spoken: t('station.spoken', { offset, watch: t(`station.${watch}`), pct }),
  };
}

/** The helper line while the drillship is in trouble or off the well: what to do about it, and how long there is. */
function stationLine(state: TourState, f: Formatter): string | null {
  const s = state.station;
  if (!s) return null;
  const well = getWell(state.wellId);
  const offset = f.full(f.depth, Math.round(s.offsetFt));
  const eds = state.riser?.eds;
  if (eds?.phase === 'off') return t('help.station.off', { offset });
  if (eds?.phase === 'relatching') return t('help.station.latching', { hours: num(Math.ceil(eds.secondsLeft / 3600)) });
  if (!stationTrouble(state, well)) return null;
  if (eds) return t('help.station.hangOff', { offset, minutes: num(Math.ceil(eds.secondsLeft / 60)) });
  const event = s.event ? t(`help.station.event.${s.event.kind}`, { minutes: num(minutesLeft(s.event)) }) : t('help.station.event.none');
  const next = nextRing(state, well);
  if (!next) return t('help.station.hold', { offset, event });
  if (powerHelps(state, well)) return t('help.station.power', { offset, event });
  return t('help.station.drift', {
    offset,
    rate: f.full(f.depth, Math.round(s.driftFtMin)),
    ring: t(`help.station.ring.${next.ring}`),
    minutes: num(Math.max(1, Math.round(next.minutes))),
    event,
  });
}

function modeKey(state: TourState): StringKey {
  const live = state.live;
  if (!state.riser?.eds && watchOf(state, getWell(state.wellId)) !== 'green') return 'mode.offStation';
  if (state.mode === 'drilling') {
    if (state.sea?.waitingFor === 'drill') return 'mode.weatherWait';
    if (live.wobKlb > 0 && live.ropFtHr > 0) return 'mode.drilling';
    return live.gpm > 0 ? 'mode.offBottom' : 'mode.still';
  }
  if (state.mode === 'shutIn' && state.riser?.eds) return 'mode.riserOff';
  return `mode.${state.mode}`;
}

function gaugeViews(
  state: TourState,
  f: Formatter,
  lampLevels: Record<LampId, LampLevel>,
  section: SectionReading | null,
): Record<GaugeId, GaugeView> {
  const live = state.live;
  const edge = edgeNow(state);
  const gas = shownGasUnits(state);
  const pit = state.pit.shownBbl;
  const pitLevel = worst(lampLevels.kick, lampLevels.loss);
  const ecdLevel = forecastVerdict(state) === 'help.verdict.safe' ? 'off' : forecastVerdict(state) === 'help.verdict.thin' ? 'warn' : 'danger';
  const g = (
    label: StringKey,
    value: number,
    text: string,
    unit: string,
    level: GaugeLevel,
    bar?: number,
  ): GaugeView => ({ ...(bar !== undefined ? { bar } : {}), value, text, unit, level, spoken: `${t(label)} ${text} ${unit}` });

  return {
    pit: g('gauge.pit', pit, f.gain.value(pit), f.gain.unit, pitLevel),
    spp: g('gauge.spp', live.sppPsi, f.pressure.value(live.sppPsi), f.pressure.unit, 'off'),
    ecd: g('gauge.ecd', live.ecdPpg, f.density.value(live.ecdPpg), f.density.unit, ecdLevel),
    gas: g('gauge.gas', gas, num(gas), t('unit.gasUnits'), toGauge(lampLevels.gas)),
    mud: g('gauge.mud', state.mud.ppg, f.density.value(state.mud.ppg), f.density.unit, 'off'),
    returns: g(
      'gauge.returns',
      live.returnsPct,
      live.gpm > 0 ? num(live.returnsPct) : '0',
      t('unit.pct'),
      live.gpm > 0 && Math.abs(live.returnsPct - 100) >= 2 ? 'warn' : 'off',
    ),
    rate: g(
      'gauge.rate',
      state.mode === 'drilling' ? live.ropFtHr : 0,
      f.rate.value(state.mode === 'drilling' ? live.ropFtHr : 0),
      f.rate.unit,
      chattering(edge) ? 'warn' : 'off',
      // The bar fills to this rock's best rate: full is right on the sweet spot.
      (edge?.share ?? 0) * RATE_BAR,
    ),
    temp: g('gauge.temp', live.temperatureF, f.temperature.value(live.temperatureF), f.temperature.unit, 'off'),
    drag: g('gauge.drag', live.dragPct, num(live.dragPct), t('unit.pct'), toGauge(lampLevels.drag)),
    hole: g('gauge.hole', holePct(state), num(holePct(state)), t('unit.pct'), toGauge(lampLevels.hole)),
    bit: g('gauge.bit', state.bit.lifePct, num(state.bit.lifePct), t('unit.pct'), toGauge(lampLevels.bit)),
    // The shakers' H2S sensor (Coldspring's sour gas): reads 0 on a sweet well.
    h2s: g('gauge.h2s', state.h2s.ppm, num(state.h2s.ppm), t('unit.ppm'), toGauge(lampLevels.h2s)),
    ...sectionGauges(section, f, g),
  };
}

/** Far enough past any gauge's end that a zone runs off it. */
const PAST = 1e9;

/**
 * Each gauge's amber and red zones: the same lines its lamp lights at
 * (alarms.json), so the bar shows how close a reading is to trouble before
 * it gets there. ECD's come from the forecast window it already shades:
 * red outside it, amber within the thin margin inside each edge. The zone
 * gauge's from the target zone, once landed.
 */
export function gaugeZones(state: TourState, pore: number | null, frac: number | null, section: SectionReading | null): Partial<Record<GaugeId, GaugeZones>> {
  const a = alarmTuning;
  const up = (warn: number, danger: number): GaugeZones => ({ warn: [[warn, danger]], danger: [[danger, PAST]] });
  const down = (warn: number, danger: number): GaugeZones => ({ warn: [[danger, warn]], danger: [[-PAST, danger]] });
  const bg = state.gas.backgroundUnits;
  const zones: Partial<Record<GaugeId, GaugeZones>> = {
    pit: up(a.kick.warnGainBbl, a.kick.dangerGainBbl),
    gas: up(bg + a.gas.warnOverBackground, bg + a.gas.dangerOverBackground),
    h2s: up(a.h2s.warnPpm, a.h2s.dangerPpm),
    temp: up(a.temp.warnF, a.temp.dangerF),
    drag: up(a.drag.warnPct, a.drag.dangerPct),
    hole: down(a.hole.warnPct, a.hole.dangerPct),
    bit: down(a.bit.warnPct, a.bit.dangerPct),
  };
  // Either edge of the window may be unknown (no pore pressure forecast yet).
  if (pore !== null || frac !== null) {
    const thin = pore !== null && frac !== null ? Math.min(a.ecdGauge.thinMarginPpg, Math.max(0, frac - pore) / 2) : a.ecdGauge.thinMarginPpg;
    const ecd: GaugeZones = { warn: [], danger: [] };
    if (pore !== null) {
      ecd.warn.push([pore, pore + thin]);
      ecd.danger.push([-PAST, pore]);
    }
    if (frac !== null) {
      ecd.warn.push([frac - thin, frac]);
      ecd.danger.push([frac, PAST]);
    }
    zones.ecd = ecd;
  }
  if (section?.landed && !section.dark) {
    const h = section.halfFt;
    zones.zone = { warn: [[-h, -h / 2], [h / 2, h]], danger: [[-PAST, -h], [h, PAST]] };
  }
  return zones;
}

/**
 * The section gauge (docs/rules/FIREWEED.md, section 3): inclination, the
 * gamma's height about the zone's centre line (amber in the zone's outer
 * quarters, red out of it, once landed), the toolface (tap to switch) and
 * the DD's call. Zeros on a vertical well, where the page is hidden.
 */
function sectionGauges(
  s: SectionReading | null,
  f: Formatter,
  g: (label: StringKey, value: number, text: string, unit: string, level: GaugeLevel) => GaugeView,
): Pick<Record<GaugeId, GaugeView>, 'inc' | 'zone' | 'tf' | 'dd'> {
  const inc = s?.incDeg ?? 0;
  const off = s?.aboveCentreFt ?? 0;
  const half = s?.halfFt ?? 0;
  const out = Math.abs(off) > half;
  const edge = Math.abs(off) > half / 2;
  const zoneLevel: GaugeLevel = !s?.landed ? 'off' : out ? 'danger' : edge ? 'warn' : 'off';
  const call = s?.call ?? null;
  const pending = call !== null && call.kind === 'slide' && call.leftFt > 0;
  const wrongSide = pending && s !== null && s.toolface !== call.toolface;
  const side = (tf: 'high' | 'low'): string => t(tf === 'high' ? 'gauge.tf.high' : 'gauge.tf.low');
  // A rotary steerable picks its own side.
  const face = s?.steersItself ? t('gauge.tf.tool') : side(s?.toolface ?? 'high');
  const ddUnit = !call ? t('gauge.dd.none') : pending ? `${f.depth.unit} ${side(call.toolface)}` : t('gauge.dd.rotate');
  // The MWD over its temperature rating (docs/rules/OSSARA.md, section 4): no inclination, no gamma.
  if (s?.dark) {
    const blank = t('gauge.dark');
    return {
      inc: g('gauge.inc', 0, blank, t('unit.deg'), 'warn'),
      zone: g('gauge.zone', 0, blank, f.depth.unit, 'warn'),
      tf: g('gauge.tf', s.toolface === 'low' ? 0 : 1, face, t('gauge.tf.unit'), wrongSide ? 'warn' : 'off'),
      dd: g('gauge.dd', pending ? call.leftFt : 0, pending ? f.depth.value(call.leftFt) : '0', ddUnit, 'off'),
    };
  }
  return {
    inc: g('gauge.inc', inc, num(inc, 1), t('unit.deg'), 'off'),
    zone: g('gauge.zone', off, `${off > 0 ? '+' : ''}${f.depth.value(off)}`, f.depth.unit, zoneLevel),
    tf: g('gauge.tf', s?.toolface === 'low' ? 0 : 1, face, t('gauge.tf.unit'), wrongSide ? 'warn' : 'off'),
    dd: g('gauge.dd', pending ? call.leftFt : 0, pending ? f.depth.value(call.leftFt) : '0', ddUnit, 'off'),
  };
}

/** The one line under the gauges that says what the selected gauge means now. */
function helperLine(
  state: TourState,
  f: Formatter,
  gauges: Record<GaugeId, GaugeView>,
  selected: GaugeId,
  pore: number | null,
  frac: number | null,
  own: OwnSheet,
  faders: FaderSettings,
): string {
  const live = state.live;
  const station = stationLine(state, f);
  if (station) return station;
  if (own === 'open') {
    return live.gpm > 0 || !live.shutInSettled
      ? t('help.sheetFirst')
      : t('help.shutInYours', { sidpp: f.full(f.pressure, live.sidppPsi), sicp: f.full(f.pressure, live.sicpPsi) });
  }
  // Between circulations: the kill waits on the mud, whatever the pumps do.
  if (state.mode === 'shutIn' && state.kill?.phase === 'weightUp' && state.killSheet) {
    const kmw = f.full(f.density, state.killSheet.mixPpg);
    return atKillWeight(state.killSheet, state.mud.ppg) ? t('help.killPitsReady', { kmw }) : t('help.killWeightUp', { mud: f.full(f.density, state.mud.ppg), kmw });
  }
  if (state.mode === 'shutIn' && live.gpm > 0 && live.killTargetPsi !== null && state.killSheet) {
    const sheet = state.killSheet;
    return t('help.kill', {
      dp: f.full(f.pressure, live.sppPsi),
      target: f.full(f.pressure, live.killTargetPsi),
      verdict: t(killSettling(state) ? 'kill.verdict.settling' : scheduleVerdict(live.sppPsi, live.killTargetPsi)),
      strokes: num(live.killStrokes),
      total: num(sheet.strokesToBit + sheet.strokesBitToSurface),
    });
  }
  if (killedAndDead(state)) return deadLine(state);
  if (state.kill?.phase === 'check') return checkLine(state, faders);
  if (state.mode === 'shutIn') {
    return live.shutInSettled
      ? t('help.shutIn', {
          sidpp: f.full(f.pressure, live.sidppPsi),
          sicp: f.full(f.pressure, live.sicpPsi),
          // The toolpush's sheet once it's in: the two said different weights on a small kick.
          kmw: f.full(f.density, state.killSheet && state.killSheet.atSeconds >= state.shutIn.startedAt ? state.killSheet.mixPpg : live.killMudPpg),
        })
      : t('help.shutInBuilding', { sidpp: f.full(f.pressure, live.sidppPsi) });
  }
  const full = (id: GaugeId): string => `${gauges[id].text} ${gauges[id].unit}`;
  switch (selected) {
    case 'ecd': {
      const verdict = forecastVerdict(state);
      const ecd = f.density.value(live.ecdPpg);
      if (frac === null) return t('help.ecdNoPore', { ecd, frac: '?', verdict: t(verdict) });
      if (pore === null) return t('help.ecdNoPore', { ecd, frac: f.density.value(frac), verdict: t(verdict) });
      return t('help.ecd', { ecd, pore: f.density.value(pore), frac: f.density.value(frac), verdict: t(verdict) });
    }
    case 'pit':
      return t('help.pit', { gain: full('pit') });
    case 'spp':
      return t('help.spp', { spp: full('spp') });
    case 'gas':
      return t('help.gas', { units: gauges.gas.text });
    case 'mud': {
      const line = t('help.mud', { mud: full('mud'), target: f.full(f.density, state.mud.targetPpg) });
      const plan = planMudNow(state);
      return plan === null ? line : `${line} ${t('help.mudPlan', { plan: f.full(f.density, plan) })}`;
    }
    case 'returns':
      return t('help.returns', { pct: `${gauges.returns.text}%` });
    case 'temp':
      return t('help.temp', { temp: full('temp') });
    case 'rate': {
      const edge = edgeNow(state);
      const rate = full('rate');
      const past = pastEdge(edge);
      if (past) return t(past === 'wob' ? 'help.rate.pastWob' : 'help.rate.pastRpm', { rate });
      if (edge && edge.share >= SWEET_SHARE) return t('help.rate.edge', { rate });
      if (edge) return t('help.rate.under', { rate, pct: `${num(edge.share * 100)}%` });
      return t('help.rate', { rate: full('rate'), avg: f.full(f.rate, state.ropAvgFtHr) });
    }
    case 'drag':
      return t('help.drag', { pct: `${gauges.drag.text}%` });
    case 'hole':
      return t('help.hole', { pct: `${gauges.hole.text}%` });
    case 'bit':
      return t('help.bit', { pct: `${gauges.bit.text}%` });
    case 'h2s':
      return t(state.h2s.scavenger > 0 ? 'help.h2sTreated' : 'help.h2s', { ppm: full('h2s') });
    case 'inc':
      if (state.heat.mwdDark) return t('help.mwdDark');
      return t('help.inc', { inc: gauges.inc.text });
    case 'zone': {
      const s = sectionReading(state);
      if (!s) return t('help.zone.none');
      if (s.dark) return t('help.mwdDark');
      const away = f.full(f.depth, Math.abs(s.aboveCentreFt));
      return t(s.aboveCentreFt >= 0 ? 'help.zone.above' : 'help.zone.below', { away, half: f.full(f.depth, s.halfFt) });
    }
    case 'tf':
      if (steersItself(state)) return t('help.tf.tool');
      return t(state.path?.toolface === 'low' ? 'help.tf.low' : 'help.tf.high');
    case 'dd': {
      if (steersItself(state)) return t('help.dd.tool', { rpm: num(pathTuning.steerable.minRpm) });
      const s = sectionReading(state);
      const call = s?.call;
      if (!s || !call) return t('help.dd.none', { kop: f.full(f.depth, s?.kopFt ?? 0) });
      if (call.kind === 'slide' && call.leftFt > 0) {
        if (crewSliding(state)) return t('help.dd.sliding', { left: f.full(f.depth, call.leftFt) });
        return t(call.toolface === 'high' ? 'help.dd.slideHigh' : 'help.dd.slideLow', { left: f.full(f.depth, call.leftFt) });
      }
      return t('help.dd.rotate');
    }
  }
}

/** On the schedule, or which way to move the choke. */
function scheduleVerdict(dp: number, target: number): StringKey {
  const off = dp - target;
  if (Math.abs(off) <= wellTuning.kill.coachTolerancePsi) return 'kill.verdict.on';
  return off > 0 ? 'kill.verdict.high' : 'kill.verdict.low';
}

/** The Kill sheet view: what the toolpush filled in, and where the kill stands. */
function killSheetView(state: TourState, f: Formatter, own: OwnSheet, faders: FaderSettings): KillSheetView {
  const sheet = state.killSheet;
  const live = state.live;
  if (!sheet) return { status: t('kill.none'), summary: t('kill.noneNote'), note: null, chart: null, rows: [], form: null };
  if (own !== 'none') {
    const form = killFormView(sheet.atSeconds, f, own === 'checked');
    if (own === 'open') {
      // The player works the sheet out: show what they work from, not the answers.
      const p = (psi: number): string => f.full(f.pressure, psi);
      const bblPerStroke = wellTuning.geometry.pumpBblPerStroke;
      return {
        status: t('kill.yours'),
        summary: null,
        note: t('kill.yoursNote'),
        chart: null,
        rows: [
          [t('kill.row.sidpp'), p(sheet.sidppPsi)],
          [t('kill.row.sicp'), p(sheet.sicpPsi)],
          [t('kill.row.mud'), f.full(f.density, sheet.mudPpg)],
          // Kill mud works from true vertical depth (a directional well's is less than the hole's length).
          [t('kill.row.depth'), f.full(f.depth, sheet.tvdFt ?? sheet.depthFt)],
          ...(sheet.tvdFt !== undefined && Math.round(sheet.tvdFt) !== Math.round(sheet.depthFt)
            ? ([[t('kill.row.md'), f.full(f.depth, sheet.depthFt)]] as [string, string][])
            : []),
          [t('kill.row.scr'), t('kill.scrValue', { psi: p(sheet.scrPsi), spm: num(sheet.scrSpm), depth: f.full(f.depth, sheet.scrDepthFt) })],
          // The semi: the crew measured the choke line's friction too.
          ...(sheet.clfPsi !== undefined ? ([[t('kill.row.clf'), p(sheet.clfPsi)]] as [string, string][]) : []),
          [t('kill.row.string'), f.full(f.volume, sheet.strokesToBit * bblPerStroke)],
          [t('kill.row.annulus'), f.full(f.volume, sheet.strokesBitToSurface * bblPerStroke)],
          [t('kill.row.pump'), t('kill.pumpValue', { volume: f.full(f.pumpOutput, bblPerStroke) })],
          [t('kill.row.gain'), f.full(f.volume, sheet.gainBbl)],
          [t('kill.row.maasp'), p(sheet.maaspPsi)],
        ],
        form,
      };
    }
    return { ...killSheetView(state, f, 'none', faders), form };
  }
  const kill = state.kill;
  const total = sheet.strokesToBit + sheet.strokesBitToSurface;
  const p = (psi: number): string => f.full(f.pressure, psi);
  // What the driller needs while pumping comes first: the window shows
  // about five rows before it scrolls.
  const rows: [string, string][] = [
    [t('kill.row.icp'), p(sheet.icpPsi)],
    [t('kill.row.fcp'), p(sheet.fcpPsi)],
    [t('kill.row.kmw'), t('kill.kmwValue', { kmw: f.full(f.density, sheet.killPpg), mix: f.full(f.density, sheet.mixPpg) })],
    ...(sheet.clfPsi !== undefined
      ? ([
          [t('kill.row.startCasing'), p(sheet.startCasingPsi ?? 0)],
          [t('kill.row.clf'), p(sheet.clfPsi)],
        ] as [string, string][])
      : []),
    [t('kill.row.toBit'), num(sheet.strokesToBit)],
    [t('kill.row.toSurface'), num(sheet.strokesBitToSurface)],
    [t('kill.row.maasp'), t('kill.maaspValue', { now: p(sheet.maaspPsi), kill: p(sheet.maaspKillPsi) })],
    [t('kill.row.sidpp'), p(sheet.sidppPsi)],
    [t('kill.row.sicp'), p(sheet.sicpPsi)],
    [t('kill.row.gain'), f.full(f.volume, sheet.gainBbl)],
    [t('kill.row.mud'), f.full(f.density, sheet.mudPpg)],
    [t('kill.row.scr'), t('kill.scrValue', { psi: p(sheet.scrPsi), spm: num(sheet.scrSpm), depth: f.full(f.depth, sheet.scrDepthFt) })],
  ];
  const mix = f.full(f.density, sheet.mixPpg);
  let status: string;
  let note: string | null = null;
  const open = state.mode === 'shutIn' && sheet.atSeconds >= state.shutIn.startedAt;
  if (!open) status = t('kill.closed');
  else if (!kill) {
    status = t(faders.chokeOpen > 0 ? 'kill.readyPump' : 'kill.ready');
    note = t('kill.readyNote', { mix, icp: p(sheet.icpPsi) });
  } else if (kill.phase === 'dead') status = deadLine(state);
  else if (kill.phase === 'check') {
    status = checkLine(state, faders);
    note = t('kill.checkNote');
  } else if (kill.phase === 'weightUp') {
    status = t('kill.weightUp', { mix });
    note = t('kill.weightUpNote', { mix });
  } else
    status = t('kill.circulating', {
      method: t(kill.method === 'waitWeight' ? 'kill.method.waitWeight' : 'kill.method.drillers'),
      n: num(kill.circulation),
      strokes: num(kill.strokes),
      total: num(total),
    });
  // The kick in the hole, from the bit up, neighbouring pieces joined.
  const depthFt = Math.max(1, state.holeDepthFt);
  const gas: [number, number][] = [];
  for (const { slug, topFt, baseFt } of open ? annulusLayout(state.column, geometryOf(state)) : []) {
    if (slug.fluid === 'mud' || baseFt <= topFt) continue;
    const last = gas[gas.length - 1];
    if (last && last[0] * depthFt - baseFt < 1) last[0] = topFt / depthFt;
    else gas.push([topFt / depthFt, baseFt / depthFt]);
  }
  const onSchedule = open && kill !== null && (kill.phase === 'circulating' || kill.phase === 'weightUp');
  const pumping = onSchedule && live.gpm > 0;
  return {
    status,
    // While pumping, the readings under it carry the target instead.
    summary: pumping ? null : t('kill.summary', { icp: p(sheet.icpPsi), fcp: p(sheet.fcpPsi), mix }),
    note,
    chart: {
      id: `${sheet.atSeconds}:${kill?.circulation ?? 0}`,
      icp: sheet.icpPsi,
      fcp: sheet.fcpPsi,
      toBit: sheet.strokesToBit,
      down: sheet.schedule ?? [{ strokes: 0, psi: sheet.icpPsi }, { strokes: sheet.strokesToBit, psi: sheet.fcpPsi }],
      total,
      strokes: onSchedule ? Math.min(kill.strokes, total) : null,
      dp: pumping ? live.sppPsi : null,
      casing: live.casingPsi,
      limit: live.maaspPsi,
      band: wellTuning.kill.coachTolerancePsi,
      flat: onSchedule && kill.method === 'drillers' && kill.circulation === 1,
      gas,
      shoe: state.shoe.ft / depthFt,
      readings: {
        dp:
          pumping && live.killTargetPsi !== null
            ? t('kill.reading.dpTarget', { dp: f.pressure.value(live.sppPsi), target: p(live.killTargetPsi) })
            : t('kill.reading.dp', { dp: p(live.gpm > 0 ? live.sppPsi : live.sidppPsi) }),
        casing: t('kill.reading.casing', { casing: f.pressure.value(live.casingPsi), limit: p(live.maaspPsi) }),
        gas: gas.length > 0 ? t('kill.reading.gas', { depth: f.full(f.depth, (gas[gas.length - 1] as [number, number])[0] * depthFt) }) : t('kill.reading.noGas'),
      },
      dpOff: pumping && live.killTargetPsi !== null && scheduleVerdict(live.sppPsi, live.killTargetPsi) !== 'kill.verdict.on',
      casingHigh: live.casingPsi > live.maaspPsi,
      scale: f.scale.pressure,
      unit: f.pressure.unit,
    },
    rows,
    form: null,
  };
}

/** The player's four lines, in their units, with the formula for each. */
function killFormView(sheetId: number, f: Formatter, checked: boolean): KillFormView {
  const metric = f.units === 'metric';
  return {
    checked,
    sheetId,
    lines: {
      kmw: { label: t('kill.form.kmw'), unit: f.density.unit, formula: t(metric ? 'kill.formula.kmwMetric' : 'kill.formula.kmw'), decimal: !metric },
      icp: { label: t('kill.form.icp'), unit: f.pressure.unit, formula: t('kill.formula.icp'), decimal: false },
      fcp: { label: t('kill.form.fcp'), unit: f.pressure.unit, formula: t('kill.formula.fcp'), decimal: false },
      toBit: { label: t('kill.form.toBit'), unit: t('kill.form.strokes'), formula: t('kill.formula.toBit'), decimal: false },
    },
  };
}

/** Hole pressure and pore pressure this close count as level, ppg. */
const SAME_PPG = 0.02;

/**
 * How the hole pressure sits in the forecast window: the gauge colour and the
 * helper's verdict. Read against the forecast, as the player would; the
 * truth shows itself in kicks, gas and losses.
 */
function forecastVerdict(state: TourState): StringKey {
  const live = state.live;
  const pore = live.windowPorePpg;
  const frac = live.windowFracPpg;
  const poreMargin = pore === null ? NO_MARGIN : live.wellborePpg - pore;
  const fracMargin = frac === null ? NO_MARGIN : frac - live.wellborePpg;
  // Kill mud mixed right at the pore pressure reads a hair under it at times: thin, not a fresh kick's red.
  if (poreMargin < -SAME_PPG) return 'help.verdict.under';
  if (fracMargin < 0) return 'help.verdict.over';
  if (Math.min(poreMargin, fracMargin) < alarmTuning.ecdGauge.thinMarginPpg) return 'help.verdict.thin';
  return 'help.verdict.safe';
}

/** Each plan's mud by section, ppg, worked out once (the cab asks every frame). */
const planMuds = new WeakMap<TourState['plan'], number[]>();

/**
 * The mud the plan calls for in the section being drilled, ppg. Null on the
 * guided tour (it has no plan screen), while shut in, and once a kick needed
 * heavier mud than the plan: easing back to the plan would let it in again.
 */
export function planMudNow(state: TourState): number | null {
  const well = getWell(state.wellId);
  if (well.guide || state.mode === 'shutIn') return null;
  let muds = planMuds.get(state.plan);
  if (!muds) planMuds.set(state.plan, (muds = sectionsOf(well, state.plan.casingPoints, state.plan.mudPpg).map((s) => s.mudPpg)));
  const ppg = muds[state.casing.next];
  return ppg === undefined || ppg < (state.killSheet?.mixPpg ?? 0) ? null : ppg;
}

/** The mud fader's dashed line: kill mud while a kick is shut in, else the plan's. */
function mudAim(state: TourState): number | null {
  const sheet = state.killSheet;
  if (state.mode === 'shutIn') return sheet && sheet.atSeconds >= state.shutIn.startedAt ? sheet.mixPpg : null;
  return planMudNow(state);
}

function faderViews(state: TourState, f: Formatter, s: FaderSettings, own: OwnSheet): CabView['faders'] {
  const shut = state.mode === 'shutIn';
  const weight = f.full(f.weight, s.wobKlb);
  const rpm = t('fader.rpm', { rpm: num(s.rpm) });
  const flow = f.full(f.flow, s.gpm);
  const mud = f.full(f.density, s.mudTargetPpg);
  const planPpg = own === 'open' ? null : mudAim(state);
  const choke = t('fader.pctOpen', { pct: num(s.chokeOpen * 100) });
  return {
    wob: { readout: f.weight.value(s.wobKlb), spoken: weight, disabled: false },
    // The crew has the rotary through a slide; the fader keeps its place for after.
    rotary: crewSliding(state)
      ? { readout: t('fader.sliding'), spoken: t('fader.sliding'), disabled: true }
      : { readout: num(s.rpm), spoken: rpm, disabled: false },
    pumps: { readout: f.flow.value(s.gpm), spoken: flow, disabled: false },
    mud: {
      readout: f.density.value(s.mudTargetPpg),
      spoken: planPpg === null ? mud : t(shut ? 'fader.mudKill' : 'fader.mudPlan', { mud, plan: f.full(f.density, planPpg) }),
      disabled: false,
      planPpg,
    },
    choke: shut
      ? { readout: `${num(s.chokeOpen * 100)}%`, spoken: choke, disabled: false }
      : { readout: t('fader.chokeLocked'), spoken: t('fader.chokeLocked'), disabled: true },
  };
}

/** The weight indicator: hook load against the off-bottom weight, and the weight on bit between them. */
export function weightView(state: TourState, f: Formatter): WeightView {
  const live = state.live;
  const rig = rigOf(state);
  const wob = f.weight.value(live.wobKlb);
  const hook = f.weight.value(live.hookLoadKlb);
  return {
    hookKlb: live.hookLoadKlb,
    offBottomKlb: live.offBottomKlb,
    maxKlb: rig.hookLoadKlb,
    wob,
    hook: t('weight.hook', { unit: f.weight.unit, hook }),
    hookValue: hook,
    unit: f.weight.unit,
    level: live.wobKlb > rig.wobKlb[1] ? 'warn' : 'off',
    spoken: t('weight.spoken', { wob: f.full(f.weight, live.wobKlb), hook: f.full(f.weight, live.hookLoadKlb) }),
  };
}

/**
 * The 3D console's monitors (src/render/consolescreens.ts): the weight asked
 * for against the weight on the bit, and the machinery. The autodriller is
 * holding while it has the bit on bottom. With the brake in charge
 * (`byBrake`) no weight is asked for: the driller's hand holds it.
 */
export function consoleView(state: TourState, f: Formatter, s: FaderSettings, byBrake: boolean): CabinPanel {
  const live = state.live;
  const rig = rigOf(state);
  const fitted = hasKit(state.kit, 'autodriller');
  const onBottom = state.mode === 'drilling' && live.wobKlb > 0;
  const crew = state.mode !== 'drilling' && state.mode !== 'done' && state.mode !== 'lost';
  const most = rig.wobKlb[1];
  const torque = torqueShare(state);
  const row = (label: string, m: Measure, x: number, of: number): PanelRow => ({ label, value: m.value(x), unit: m.unit, share: of > 0 ? x / of : 0 });
  return {
    auto: !fitted ? 'none' : onBottom ? 'holding' : 'ready',
    title: t(fitted ? 'console.autodriller' : 'console.manual'),
    status: t(crew ? 'console.crew' : !fitted ? 'console.byHand' : onBottom ? 'console.holding' : 'console.ready'),
    weight: row(t('fader.wobLong'), f.weight, live.wobKlb, most),
    set: byBrake ? null : { text: t('console.setPoint', { weight: f.full(f.weight, s.wobKlb) }), share: s.wobKlb / most },
    rate: { label: t('gauge.rate'), value: f.rate.value(live.ropFtHr), unit: f.rate.unit },
    machines: {
      title: t('console.machines'),
      rows: [
        { label: t('fader.rotary'), value: num(live.rpm), unit: t('unit.rpm'), share: live.rpm / rig.rpm[1] },
        { label: t('console.torque'), value: num(torque * 100), unit: t('unit.pct'), share: torque },
        row(t('fader.pumps'), f.flow, live.gpm, rig.gpm[1]),
        row(t('gauge.plain.spp'), f.pressure, live.sppPsi, render.cabin.desk.sppFullPsi),
      ],
    },
  };
}

/** The brake handle's readout: the feed rate, or that the crew has the string. */
export function brakeView(state: TourState, f: Formatter, release: number): FaderView {
  if (state.mode !== 'drilling') return { readout: t('brake.crew'), spoken: t('brake.crew'), disabled: true };
  // On bottom the block follows the bit, sweet spot and all.
  const ftHr = feedFtPerSec(release) * 3600 * (edgeNow(state)?.rate ?? 1);
  if (ftHr <= 0) return { readout: t('brake.held'), spoken: t('brake.held'), disabled: false };
  return {
    readout: f.full(f.rate, ftHr),
    spoken: t('brake.spoken', { pct: num(release * 100), rate: f.full(f.rate, ftHr) }),
    disabled: false,
  };
}

/** The sea's wave height now, ft (0 on land). */
function seaNow(state: TourState): number {
  const well = getWell(state.wellId);
  return seaNowFt(state, well, REGIONS[well.region]!);
}

/** True when the crew can steam the lines (a freeze-up warning is up and they aren't at it yet). */
export function steamDue(state: TourState): boolean {
  return freezeWarning(state) && state.freeze.steamLeft === 0;
}

/**
 * What the casing button does now: steam frozen lines first, then treat the
 * mud for H2S when the lamp is lit with no scavenger in it, else take the
 * slide the directional driller called, else run casing.
 */
export function casingAction(state: TourState): 'steamLines' | 'treatMud' | 'jar' | 'chill' | 'slide' | 'runCasing' {
  if (steamDue(state)) return 'steamLines';
  if (treatDue(state)) return 'treatMud';
  if (state.stuck.pipe) return 'jar';
  if (chillDue(state)) return 'chill';
  if (slideDue(state) && !state.assists.ddSlides) return 'slide';
  return 'runCasing';
}

/**
 * True when the casing button is the Chill switch (docs/rules/FROSTBANK.md,
 * section 4): on the Arctic rig while permafrost or a hydrate is open (or the
 * chiller is still on), and not when it's time to run casing.
 */
function chillDue(state: TourState): boolean {
  const a = state.arctic;
  if (!a || state.mode === 'td' || state.mode === 'casingPoint' || state.mode === 'done' || state.mode === 'lost') return false;
  return a.chill || chillUseful(state, getWell(state.wellId));
}

/**
 * What the flow check button does now on the semi and the drillship
 * (docs/rules/GREYBANKS.md, sections 6 and 12): Disconnect when a storm is
 * called or the ship is in trouble on station, Divert with gas in the
 * riser, else a flow check.
 */
export function flowCheckAction(state: TourState): 'disconnect' | 'divert' | 'glycol' | 'flowCheck' {
  if (glycolOffered(state)) return 'glycol';
  const r = state.riser;
  if (disconnectOffered(state, getWell(state.wellId))) return 'disconnect';
  if (r?.gas) return 'divert';
  return 'flowCheck';
}

/** The flow check button on the semi: Disconnect (held, it can't be undone), the disconnect under way, or Divert. */
function riserAction(state: TourState): ActionView | null {
  const r = state.riser;
  if (!r) return null;
  const over = state.mode === 'done' || state.mode === 'lost';
  if (r.eds) {
    const { phase, cut } = r.eds;
    const key = { unlatching: cut ? 'action.shearing' : 'action.unlatching', off: 'action.riserOff', relatching: 'action.relatching' } as const;
    return { label: t(key[phase]), enabled: false, hold: false };
  }
  const well = getWell(state.wellId);
  if (disconnectOffered(state, well)) {
    // On the drillship in the red there is no time to hang off: the button says what it will do.
    const watch = watchOf(state, well);
    return { label: t(watch === 'red' ? 'action.shear' : 'action.disconnect'), enabled: true, hold: true, ...(watch !== 'green' ? { lit: true } : {}) };
  }
  if (r.gas) return { label: t(r.diverting ? 'action.diverting' : 'action.divert'), enabled: !r.diverting && !over, hold: false };
  return null;
}

/** The flow check button shut in on Frostbank with ice in the choke: Glycol, or the glycol going in. */
function glycolAction(state: TourState): ActionView | null {
  if (!glycolOffered(state)) return null;
  const going = (state.arctic?.glycolLeft ?? 0) > 0;
  return { label: t(going ? 'action.glycolIn' : 'action.glycol'), enabled: !going, hold: false };
}

/** What the bit trip button does now: fish for stuck pipe, else a bit trip. */
export function tripAction(state: TourState): 'fish' | 'bitTrip' {
  return state.stuck.pipe ? 'fish' : 'bitTrip';
}

/** The casing and bit trip buttons while the string is stuck: Jar it, and Fish it (held, it can't be undone). */
function stuckActions(state: TourState): Pick<CabView['actions'], 'casing' | 'bitTrip'> | null {
  const pipe = state.stuck.pipe;
  if (!pipe) return null;
  const busy = pipe.jarLeft > 0 || pipe.fishLeft > 0 || state.mode === 'shutIn';
  return {
    casing: { label: t(pipe.jarLeft > 0 ? 'action.jarring' : 'action.jar'), enabled: !busy, hold: false },
    bitTrip: { label: t(pipe.fishLeft > 0 ? 'action.fishing' : 'action.fish'), enabled: !busy, hold: true },
  };
}

/** What the flow check button does through a kill (screen.ts), or null when there's nothing for it to do. */
export type KillStep = 'killRate' | 'stopPumps' | 'shutChoke';

/**
 * The next pump or choke step of a kill, one at a time: pumps to the kill
 * rate; then, once kill mud is round, stop them, then shut the choke. The
 * driller works the choke in between.
 */
export function killStep(state: TourState, faders: FaderSettings, own: OwnSheet): KillStep | null {
  const { kill, killSheet: sheet } = state;
  if (state.mode !== 'shutIn' || !sheet || sheet.atSeconds < state.shutIn.startedAt || own === 'open' || kill?.phase === 'dead') return null;
  if (kill?.phase === 'check') return faders.gpm > 0 ? 'stopPumps' : faders.chokeOpen > 0 ? 'shutChoke' : null;
  return 'killRate';
}

/** The pump rate the kill sheet is worked out at, gpm. */
export function killRateGpm(state: TourState): number {
  return (state.killSheet?.scrSpm ?? wellTuning.kill.scrSpm) * wellTuning.geometry.pumpBblPerStroke * 42;
}

function killStepAction(state: TourState, step: KillStep, faders: FaderSettings): ActionView {
  if (step !== 'killRate') return { label: t(`action.${step}`), enabled: true, hold: false, lit: true };
  // The choke has to be open first: pumping on a shut choke breaks down the shoe in seconds.
  const there = Math.abs(faders.gpm - killRateGpm(state)) <= KILL_RATE_NEAR_GPM;
  const enabled = faders.chokeOpen > 0 && !there;
  return { label: t('action.killRate'), enabled, hold: false, ...(enabled ? { lit: true } : {}) };
}

/** Kill mud's round: stop the pumps, then shut the choke, then read the gauges. */
function checkLine(state: TourState, faders: FaderSettings): string {
  if (faders.gpm > 0) return t('kill.checkStop');
  if (faders.chokeOpen > 0) return t('kill.checkShut');
  return t(state.live.shutInSettled ? 'kill.check' : 'kill.checkWait');
}

/** The pump fader steps by 10 gpm, so this near is at the kill rate. */
const KILL_RATE_NEAR_GPM = 10;

/** The well's dead: which button to tap now. */
function deadLine(state: TourState): string {
  return t(drillsOn(state) ? 'kill.dead' : 'kill.deadOpenUp');
}

/** True when opening up goes back to making hole: not at TD, a casing point or a call-out's hand-back. */
export function drillsOn(state: TourState): boolean {
  const well = getWell(state.wellId);
  const casingFt = state.plan.casingPoints[state.casing.next];
  // A bit trip the shut-in broke into carries on first; a connection is part of drilling on.
  if (state.shutIn.job && state.shutIn.job.mode !== 'connection') return false;
  return !state.chair && state.holeDepthFt < well.tdFt && (casingFt === undefined || state.holeDepthFt < casingFt);
}

/** The last flow check found flow, and nobody has shut the well in since. */
function sawFlow(state: TourState): boolean {
  if (!state.flowCheck.sawFlow) return false;
  const call = [...state.radio.calls].reverse().find((c) => c.key === 'radio.flowCheckFlowing' || c.key === 'radio.casingFlowing');
  return state.mode === 'flowCheck' || (call !== undefined && call.atSeconds >= state.shutIn.startedAt && !state.kicks.some((k) => k.shutInAt >= call.atSeconds));
}

function actionViews(state: TourState, tdFt: number, f: Formatter, step: KillStep | null, faders: FaderSettings, kick: LampLevel): CabView['actions'] {
  const m = state.mode;
  // Not once the well is lost: there's nothing left to shut in, and the blowout has the window to itself.
  const alarm = m !== 'done' && m !== 'lost' && (kick === 'danger' || sawFlow(state));
  const atTd = state.holeDepthFt >= tdFt;
  // The riser off in a storm: nothing to do but wait for it to latch back up.
  const off = !!state.riser?.eds;
  const views: CabView['actions'] = {
    flowCheck: glycolAction(state) ?? riserAction(state) ?? (step ? killStepAction(state, step, faders) : null) ?? { label: t('action.flowCheck'), enabled: m === 'drilling', hold: false },
    shutIn:
      m === 'shutIn'
        ? // The kick's killed: one tap opens up and drills on (screen.ts puts the
          // faders back). Any other shut-in keeps the held Open up.
          killedAndDead(state)
          ? { label: t(drillsOn(state) ? 'action.backToDrilling' : 'action.openUp'), enabled: !off, hold: false }
          : { label: t('action.openUp'), enabled: !off, hold: true }
        : { label: t('action.shutIn'), enabled: m !== 'done' && m !== 'lost', hold: true, ...(alarm ? { alarm: true } : {}) },
    // A freeze-up turns the casing button into Steam lines until the lines
    // are clear; H2S with no scavenger in the mud turns it into Treat mud.
    casing: casingAction(state) === 'chill'
      ? { label: t(state.arctic?.chill ? 'action.chillOff' : 'action.chill'), enabled: true, hold: false }
      : casingAction(state) === 'slide'
      ? // The DD wants a slide: lit until the crew has it, then a way out of it.
        crewSliding(state)
        ? { label: t('action.slideStop'), enabled: true, hold: false }
        : { label: t('action.slide'), enabled: true, hold: false, lit: true }
      : casingAction(state) !== 'runCasing'
      ? { label: t(casingAction(state) === 'steamLines' ? 'action.steamLines' : 'action.treatMud'), enabled: m !== 'done' && m !== 'lost', hold: false }
      : state.sea?.waitingFor
        ? // Offshore, the crew is waiting on weather to bring the casing aboard: the sea now.
          { label: t('action.weatherWait', { sea: f.full(f.depth, Math.round(seaNow(state))) }), enabled: false, hold: false }
        : {
            label: atTd || m === 'casingPoint' ? t('action.runCasing') : t('action.casing'),
            enabled: m === 'td' || m === 'casingPoint',
            hold: false,
            // The hole's made and the clock's running: this is the next thing to do (not with a kick coming in).
            ...((m === 'td' || m === 'casingPoint') && !alarm ? { lit: true } : {}),
          },
    bitTrip: { label: t('action.bitTrip'), enabled: m === 'drilling' || m === 'td' || m === 'casingPoint', hold: true },
    // Stuck pipe takes over both (after steaming and treating, which still come first).
    ...stuckActions(state),
  };
  if (off) {
    views.casing = { ...views.casing, enabled: false };
    views.bitTrip = { ...views.bitTrip, enabled: false };
  }
  return views;
}

/**
 * The well report, built once per finished well and unit system: a finished
 * tour doesn't change, and working out par's curve every frame would be waste.
 */
let reportCache: { tour: TourState; seconds: number; units: Units; rig: string | null; view: ReportView } | null = null;
function finishedReport(state: TourState, f: Formatter): ReportView {
  const c = reportCache;
  // The rig's name in the line at the top (and on the share card), on a career well.
  const rig = shownRigName();
  if (c && c.tour === state && c.seconds === state.seconds && c.units === f.units && c.rig === rig) return c.view;
  const view = reportView(buildReport(state, settle(state)), f, rig, isDailyWell(state.wellId) ? loadRecord() : null);
  reportCache = { tour: state, seconds: state.seconds, units: f.units, rig, view };
  return view;
}

/** The worse of two lamp levels, as a gauge level (a white status counts as clear). */
function worst(a: LampLevel, b: LampLevel): GaugeLevel {
  return toGauge(rank(a) >= rank(b) ? a : b);
}

function rank(level: LampLevel): number {
  return { off: 0, on: 0, warn: 1, danger: 2 }[level];
}

function toGauge(level: LampLevel): GaugeLevel {
  return level === 'on' ? 'off' : level;
}

function capitalise(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The Hole view's labels: bit depth, hole pressure, shoe, and the layer at the bit. */
function holeLabels(state: TourState, f: Formatter): CabView['hole'] {
  const well = getWell(state.wellId);
  // The Hole view draws by true vertical depth (on a vertical well, the depth).
  const tvd = bitTvd(state);
  const layer = layerAt(well, tvd);
  const planFt = state.plan.casingPoints[state.casing.next];
  return {
    bit: state.path
      ? t('window.bitTvd', { depth: f.full(f.depth, tvd) })
      : t('window.bit', { depth: f.full(f.depth, state.holeDepthFt) }),
    ecd: t('window.ecd', { value: f.density.value(state.live.wellborePpg) }),
    shoe: t('window.shoe', { depth: f.full(f.depth, state.shoe.ft) }),
    casingPoint: planFt === undefined ? null : t('window.casingPoint', { depth: f.full(f.depth, planFt) }),
    pore: t('window.pore', { value: f.density.value(layer.porePpg) }),
    frac: t('window.frac', { value: f.density.value(layer.fracPpg) }),
  };
}
