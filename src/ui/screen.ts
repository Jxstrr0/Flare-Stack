// The portrait cab screen: one window, one panel, nothing clipped.
//
//   readouts   depth · rate · budget left
//   window     the rig or the hole, wall clock, rig state, pause and speed
//   lamps      the annunciator: dark until something is wrong
//   radio      the crew talking: speaker, line, colour by urgency (on the
//              guided tour, the toolpush's guide card takes its place while
//              the clock is stopped, and a ring marks the control to use)
//   gauges     four core gauges, swipe for six more; a helper line under them
//   faders     WOB, rotary, pumps, mud, choke
//   actions    flow check, shut in (hold), casing, bit trip (hold)
//
// On a phone on its side (or a computer) the same parts are laid out as the
// landscape cab (milestone 9, src/ui/layout.ts): the brake handle and the
// weight indicator under the driller's left hand, the window and the gauges
// in front, the lamp panel, faders and buttons on the right.
//
// The screen reads the session and sends it inputs; it never changes the
// sim's state itself. All words come from the string table.

import { t, tDynamic, type StringKey } from '../data/strings';
import { createWatchCircle } from './watchcircle';
import { LAMPS, MAIN_LAMPS, MORE_LAMPS, type LampId } from '../sim/alarms';
import { PACES } from '../sim/crew';
import { speedNow, type HeldBy, type KickSign, type SkipStop } from '../sim/clock';
import { ackFor } from '../game/alarmack';
import safety from '../data/tuning/safety.json';
import type { CabinInput } from '../render/cabin';
import type { Stage } from '../render/stage';
import type { Command } from './controls';
import { act, getWell, type Action, type TourState } from '../sim/tour';
import { checkKillSheet, killedAndDead } from '../sim/killtour';
import { RIGS, type RigId } from '../sim/data';
import { slowRateGpm } from '../sim/kill';
import { formatter, num, readNumber } from './format';
import {
  brakeInCharge,
  faderSteps,
  faderToMatch,
  handleToMatch,
  moveBrake,
  inputsFrom,
  positionsFor,
  rememberLevers,
  resumeLevers,
  sheetState,
  WELL_CHOICES,
  canPutBack,
  canRetry,
  canStartOver,
  type FaderId,
  type Session,
  type WeightControl,
  type WellChoice,
} from '../game/session';
import { createBrake } from './brake';
import { createWeightIndicator } from './weight';
import { currentLayout, gaugesStack, isDesk, type Layout } from './layout';
import { hintActions, keyCap, type HintTarget } from './controls';
import { markMoments, momentBetween, type MomentMark } from '../game/moments';
import { createMomentStamp } from './momentstamp';
import { GUIDE_TARGET, guideAim, guideStops, guideWaits, guideWords, type GuideTarget } from '../game/guide';
import guideTuning from '../data/tuning/guide.json';
import type { TipTarget } from '../game/tips';
import { crewFirst, tipView } from './tips';
import { countsWanted, setCountsOn } from '../game/analytics';
import { el, setAttr, setData, setText, svg } from './dom';
import { createFader, type Fader } from './fader';
import { createGauge, type Gauge } from './gauge';
import { GaugeHold } from './hold';
import { TrendRecorder } from './trends';
import { createTrendPanel } from './trendpanel';
import { cabView, consoleView, casingAction, drillsOn, flowCheckAction, killRateGpm, killStep, tripAction, GAUGE_PAGES, GAUGES, gaugePages, RATE_BAR, type GaugeId, type RadioView } from './view';
import { createCabWindow } from './window';
import { createMuteButton, createSoundControls } from './sound';
import controls from '../data/tuning/controls.json';
import { createKeyControls } from './keys';
import { createGraphicsControls } from './graphics';
import { createAssistControls } from './assists';
import { createDevControls } from './dev';
import { createIncidentCard, type IncidentView } from './incident';
import { createCareerScreen } from './career';
import type { RigLook } from '../game/rigLook';
import { wellName } from '../game/wellname';
import type { CareerChange, Offer, ShopRefusal, UpgradeId } from '../game/career';
import type { FleetRefusal } from '../game/fleet';
import type { CompanyRefusal, SponsorId } from '../game/company';
import type { DailyControls } from './daily';
import { createReport, type NextTour, type ReportView, type RunLine } from './report';
import type { ExplainerId } from '../game/explainers';
import { createSaveControls, type BackupState } from './savecode';
import type { FileResult } from '../game/save/safety';
import { createSlotControls } from './slots';
import type { SlotNo, SlotRecord } from '../game/save/slots';
import type { SaveData } from '../game/save/migrations';
import type { Bus } from '../audio/synth';
import { kickFeel } from '../audio/floorsounds';
import type { PlanChoices } from '../sim/plan';
import { createPlanScreen } from './plan';
import { createPlanPage } from './planpage';
import { createMenuPages, menuItem, switchRow } from './menu';


/** The Longlight maple leaf (24 by 24), the same drawing in every Longlight game and on longlight.games. */
const MAPLE_LEAF =
  'm11.46 24 0.27-5.14a0.57 0.57 0 0 0-0.66-0.58l-5.12 0.9 0.69-1.91a0.39 0.39 0 0 0-0.12-0.43l-5.6-4.54 1.26-0.59a0.39 0.39 0 0 0 0.2-0.47l-1.11-3.41 3.23 0.68a0.39 0.39 0 0 0 0.43-0.23l0.63-1.47 2.52 2.7a0.39 0.39 0 0 0 0.66-0.34l-1.21-6.27 1.95 1.13a0.39 0.39 0 0 0 0.54-0.16l1.98-3.88 1.98 3.88a0.39 0.39 0 0 0 0.54 0.16l1.95-1.13-1.21 6.27a0.39 0.39 0 0 0 0.66 0.34l2.52-2.7 0.63 1.47a0.39 0.39 0 0 0 0.43 0.23l3.23-0.68-1.11 3.41a0.39 0.39 0 0 0 0.2 0.47l1.26 0.59-5.6 4.54a0.39 0.39 0 0 0-0.12 0.43l0.69 1.91-5.12-0.9a0.57 0.57 0 0 0-0.66 0.58l0.27 5.14z';

/** The leaf as a small inline mark in the text colour. */
export function mapleLeaf(): SVGSVGElement {
  return svg('svg', { class: 'leaf', viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' }, [
    svg('path', { d: MAPLE_LEAF }),
  ]);
}

export interface ScreenHooks {
  /** The player paused, or asked to resume. */
  onPause: (paused: boolean) => void;
  /** The player wants a fresh well. */
  onRestart: () => void;
  /** Where onRestart goes, for its buttons to say. */
  nextTour: () => NextTour;
  /** Put a career job back on the board before spud. */
  onPutBack: () => void;
  /** Try the lost well again, on the same rock (a practice run on the career). */
  onRetry?: () => void;
  /** Start the well in progress over, from its plan screen (session.ts startOver). */
  onStartOver: () => void;
  /** Your runs on the finished well, for the report (src/ui/report.ts runLines). */
  runs?: (session: Session) => RunLine[];
  /** What to beat and what's next, on a career well's report (careerview.ts aheadLines). */
  ahead?: (session: Session) => RunLine[];
  /** Settings changed (save them). */
  onSettings: () => void;
  /** A sound slider was let go: play a sample at its new level. */
  onSoundPreview: (bus: Bus) => void;
  /** A finger moved a fader across a step (src/ui/fader.ts): tick the phone and click. */
  onDetent?: () => void;
  /** A good moment just got its stamp (src/game/moments.ts): a chime and a tick. */
  onMoment?: () => void;
  /** The guided tour's card was answered (Carry on, or the control it pointed at). */
  onGuideDone: (by?: Action | 'card') => void;
  /** The lamp panel was tapped (or Z pressed): acknowledge the alarms (src/game/alarmack.ts). */
  onAck: () => void;
  /** Skip, on the blowout scene: straight to the report. */
  onSkipBlowout?: () => void;
  /** Skip, on a rig move: straight to the well. */
  onSkipMove?: () => void;
  /** A pasted save code was loaded: replace the tour with it. */
  onLoadSave: (save: SaveData) => void;
  /** The player's own tour, for Copy save code, and every slot's (savecode.ts). */
  ownSave: () => SaveData;
  allSlots: () => SlotRecord[];
  /** Save a backup file of every slot. */
  onBackup: () => Promise<FileResult>;
  /** A backup file's tours, to put in their slots. */
  onRestore: (saves: { slot: SlotNo; save: SaveData }[]) => void;
  /** Another save slot was picked on the pause card. */
  onSlot: (slot: SlotNo) => void;
  /** Another tab saved this tour since: load that newer save here. */
  onReloadSave: () => void;
  /** Spud: start the tour on the plan screen's choices. */
  onSpud: (choices: PlanChoices) => void;
  /** The pause card's Career button, or the career screen's Back (false). */
  onCareer: (open: boolean) => void;
  /** Photo mode from the pause menu (src/ui/photo.ts); `back` puts focus back on its menu button. */
  onPhoto?: (back: () => void) => void;
  /** Start a career (the career screen's button, before there is one). */
  onCareerStart: () => void;
  /** Take a well off the job board. */
  onTakeOffer: (offer: Offer) => void;
  /** Buy an upgrade in the rig shop; null when it went through, else why not. */
  onBuyKit: (id: UpgradeId, secondHand: boolean, uid: number) => ShopRefusal | 'none' | 'busy' | null;
  /** Move Sundog to another rig; null when it went through, else why not. */
  onBuyRig: (rig: RigId) => ShopRefusal | null;
  /** Walk away from the pad, between its wells. */
  onQuitPad: () => void;
  /** Hire a crew off the Crew card (Toolpush and up), between wells. */
  onHireCrew: (index: number, uid: number) => void;
  /** Rig manager's fleet: send an offer to a stacked rig, buy or sell a fleet rig, move to one. Null when it went through. */
  onSendOffer: (offer: Offer, uid: number) => FleetRefusal | null;
  onBuyFleetRig: (rig: RigId) => FleetRefusal | null;
  onSellFleetRig: (uid: number) => FleetRefusal | null;
  onSitIn: (uid: number) => FleetRefusal | null;
  /** A fleet rig's call-out: take the chair on its kick, or leave it to its crew. */
  onTakeChair: () => void;
  onLeaveCallout: () => void;
  /** Plays the finale again from the career screen. */
  onFinale: () => void;
  /** Waits out spring breakup from the career screen. */
  onWaitBreakup: () => void;
  /** Saves a rig's name and paint from the career screen (looks only). */
  onRigLook: (uid: number, look: RigLook) => void;
  /** Rig manager's company: build the training yard, sign or stop a sponsorship. Null when it went through. */
  onBuildYard: () => CompanyRefusal | 'none' | null;
  onSponsor: (id: SponsorId, keep: boolean) => CompanyRefusal | 'none' | null;
  /** The "How it really works" cards for the finished well on the report (src/game/explainers.ts). */
  explainers?: (session: Session) => ExplainerId[];
  /** The pause card's Main menu row: back to the start screen. */
  onMainMenu?: () => void;
  /** Studio groups for the pause card's pages (cloud backup, the daily tour, Passport and Support), built with the card's hold button. */
  pauseExtras?: (holdButton: (id: string, onFire: () => void) => HTMLButtonElement) => PauseExtras;
}

/** Where the studio's groups go on the pause card (src/ui/menu.ts). */
export interface PauseExtras {
  /** On the Saves page, right after the slots (a tour put aside that can come back). */
  aside?: HTMLElement;
  /** On the Saves page, after Backups (cloud backup). */
  saves?: HTMLElement[];
  /** The Daily tour page; no Daily tour row without it. */
  daily?: DailyControls;
  /** On the Settings page's About tab (the Passport, Support Longlight). */
  about?: HTMLElement[];
}

export interface Screen {
  root: HTMLElement;
  /**
   * Draws the cab. `holdDone` keeps the end-of-tour card back while the 3D
   * window plays the blowout scene; `moving` is the rig move it is playing.
   */
  render(session: Session, paused: boolean, holdDone?: boolean, moving?: Stage['moving']): void;
  /**
   * The landscape cab's controls as the last render left them, for the 3D
   * doghouse (src/render/cabin.ts); null in portrait.
   */
  cabin(): CabinInput | null;
  /**
   * A keyboard or gamepad command (src/ui/controls.ts), carried out as a
   * finger on the controls would. 'look' is the stage's, not the screen's.
   */
  command(c: Command): void;
  /** Back to the pause card's menu page (the start screen is coming up). */
  closePages(): void;
  /** Opens a page of the pause card from the start screen; its Back calls `back`. */
  openPage(id: 'settings' | 'saves' | 'help', back: () => void): void;
  /** The pause card as the way back into a tour part-way down (Continue on the start screen): it says so until the clock runs. */
  leftOff(): void;
  /** Says on the pause card which tour a save code just loaded. */
  saveLoaded(session: Session): void;
  /** The save slots, once main has read them (hidden until then, and where nothing can be stored). */
  showSlots(records: SlotRecord[], active: SlotNo, now: number): void;
  /** A line under the slots, or null to clear it. */
  slotNote(text: string | null): void;
  /** Another tab saved this tour since: the pause card says so and offers to load it. */
  setElsewhere(on: boolean): void;
  /** The Backups group: last backup, whether storage is kept, and the reminder. */
  showBackup(state: BackupState): void;
  /** Says a backup file was restored. */
  backupRestored(): void;
  /** The incident report card; `onClose` runs when the player taps its button. */
  showIncident(view: IncidentView, onClose: () => void): void;
  /** Takes the incident card down (a new tour, or a loaded one). */
  hideIncident(): void;
  /** Shows or hides the career screen; `change` is what the last career well did, if one was just paid. */
  showCareer(open: boolean, change: CareerChange | null, onJobs?: boolean): void;
}

/** What the New tour page says about where its button goes. */
const NEXT_NOTE: Record<NextTour, StringKey> = {
  again: 'menu.newTourNote',
  myTour: 'menu.newTourMine',
  jobs: 'menu.newTourJobs',
  school: 'menu.newTourSchool',
};

/** How often an open Daily tour page looks for a new day or a new result, ms. */
const DAILY_SYNC_MS = 1000;

const FADERS: { id: FaderId; label: StringKey; long: StringKey }[] = [
  { id: 'wob', label: 'fader.wob', long: 'fader.wobLong' },
  { id: 'rotary', label: 'fader.rotary', long: 'fader.rotaryLong' },
  { id: 'pumps', label: 'fader.pumps', long: 'fader.pumpsLong' },
  { id: 'mud', label: 'fader.mud', long: 'fader.mudLong' },
  { id: 'choke', label: 'fader.choke', long: 'fader.chokeLong' },
];

/** How long a hold-to-fire button must be held, ms. */
const HOLD_MS = 600; // plan v2: SHUT IN is held for 0.6 s

/** Keyboard steps across the brake handle's travel, as its arrow keys step it. */
const BRAKE_KEY_STEPS = 100;

/** How long the handset in the 3D doghouse stays lit after a call comes in, ms. */
const CALL_LIGHT_MS = 4000;
/** How long the speed switch stays bright after a tap or a change, ms (then it fades back). */
const SPEED_FADE_MS = 4000;

/** A kick's sign in a word or two; `connecting` says it showed on a connection. */
function signLabel(sign: KickSign, connecting: boolean): string {
  if (sign === 'flow') return t(connecting ? 'speed.why.flowConnection' : 'speed.why.flow');
  return t(sign === 'pit' ? 'speed.why.pit' : 'speed.why.gas');
}

/** The mode chip's words just after Skip stopped by itself: what the driller should look at (clock.ts skipStop). */
function stoppedLabel(stop: SkipStop, mode: string, connecting: boolean): string {
  switch (stop.kind) {
    case 'lamp':
      return t('speed.stoppedBy', { why: t(`lamp.${stop.lamp}`) });
    case 'sign':
      return t('speed.stoppedBy', { why: signLabel(stop.sign, connecting) });
    case 'call':
      return t('speed.stoppedBy', { why: t('speed.whyCall') });
    case 'directional':
      return t('speed.stoppedBy', { why: t('speed.why.directional') });
    case 'rig':
      return t('speed.stoppedBy', { why: mode });
  }
}

/** The mode chip's words when Fast or Skip is held at 1× (clock.ts speedNow). */
function heldLabel(held: HeldBy, mode: string): string {
  switch (held.kind) {
    case 'lamp':
      return t('speed.heldBy', { why: t(`lamp.${held.lamp}`) });
    case 'sign':
      return t('speed.heldBy', { why: signLabel(held.sign, false) });
    case 'call':
      return t('speed.heldBy', { why: t('speed.whyCall') });
    case 'rig':
      // Shut in, a kill, a flow check: the rig's own pace, so its name says why.
      return mode;
  }
}

export function createScreen(getSession: () => Session, hooks: ScreenHooks): Screen {
  // --- Readouts -----------------------------------------------------------
  // Each has a small line under it on a tall screen: how far to TD, how close
  // to the rock's best, and the well against par.
  const readout = (label: StringKey): [HTMLElement, HTMLElement, HTMLElement] => {
    const value = el('span', { class: 'readout__value' });
    const note = el('span', { class: 'readout__note' });
    return [el('div', { class: 'readout' }, [el('span', { class: 'readout__label' }, [t(label)]), value, note]), value, note];
  };
  const [depthBox, depthValue, depthNote] = readout('readout.depth');
  const [rateBox, rateValue, rateNote] = readout('readout.rate');
  const [budgetBox, budgetValue, parNote] = readout('readout.budget');
  setData(depthBox, 'line', 'true');
  setData(rateBox, 'line', 'true');
  const readouts = el('header', { class: 'readouts' }, [depthBox, rateBox, budgetBox]);

  // --- Cab window ------------------------------------------------------------
  const cab = createCabWindow(
    (view) => {
      getSession().settings.view = view;
      hooks.onSettings();
      if (view === 'kill') hooks.onGuideDone();
    },
    // The player's own kill sheet (Senior driller): read what they typed in
    // their units, and hand it to the toolpush (the sim) to check.
    (typed) => {
      const session = getSession();
      const sheet = session.tour.killSheet;
      if (sheetState(session) !== 'open' || !sheet) return null;
      const read = formatter(session.settings.units).read;
      const marks = checkKillSheet(session.tour, {
        kmw: read.density(typed.kmw),
        icp: read.pressure(typed.icp),
        fcp: read.pressure(typed.fcp),
        toBit: readNumber(typed.toBit),
      });
      if (marks && marks.kmw && marks.icp && marks.fcp && marks.toBit) session.sheetChecked = sheet.atSeconds;
      return marks;
    },
  );
  const pauseButton = el('button', { class: 'icon-button', type: 'button', 'aria-label': t('action.pause') }, [
    el('span', { class: 'icon icon--pause', 'aria-hidden': 'true' }),
  ]);
  pauseButton.addEventListener('click', () => hooks.onPause(true));
  // The speed switch (Kelbo, 21 Dec 2026: "make the time controls clearer",
  // option B, small and fading so it never blocks the view). Three segments,
  // one lit; the lit one turns amber when something holds the clock at 1×
  // anyway, and the mode chip says what.
  const SPEED_SEGMENTS = [
    { speed: 'normal', text: 'speed.normal', label: 'speed.normalLabel' },
    { speed: 'fast', text: 'speed.fast', label: 'speed.fastLabel' },
    { speed: 'skip', text: 'speed.skip', label: 'speed.skipLabel' },
  ] as const;
  const speedSegs = SPEED_SEGMENTS.map(({ speed, text, label }) => {
    const seg = el('button', { class: 'speed__seg', type: 'button', role: 'radio', 'aria-checked': 'false', 'aria-label': t(label), 'data-speed': speed }, [t(text)]);
    seg.addEventListener('click', () => {
      getSession().settings.speed = speed;
      hooks.onSettings();
    });
    return seg;
  });
  const speedSwitch = el('div', { class: 'speed', role: 'radiogroup', 'aria-label': t('speed.group') }, speedSegs);
  // Fades back after a few seconds untouched; a tap or keyboard focus brings it up.
  let speedWoke = 0;
  const wakeSpeed = (): void => {
    speedWoke = performance.now();
    setData(speedSwitch, 'dim', 'false');
  };
  for (const type of ['pointerdown', 'focusin'] as const) speedSwitch.addEventListener(type, wakeSpeed);
  // Arrow keys move between segments, as in any radio group.
  speedSwitch.addEventListener('keydown', (e) => {
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const at = SPEED_SEGMENTS.findIndex((s) => s.speed === getSession().settings.speed);
    const next = (at + step + SPEED_SEGMENTS.length) % SPEED_SEGMENTS.length;
    const seg = speedSegs[next] as HTMLElement;
    seg.click();
    seg.focus();
  });
  let speedShown = '';
  const stamp = createMomentStamp();
  let momentTour: TourState | null = null;
  let momentMark: MomentMark | null = null;
  cab.root.append(stamp.root);
  cab.corners.left.append(pauseButton);
  cab.corners.right.append(speedSwitch);

  // --- Lamps -------------------------------------------------------------------
  // Eight lamps in fixed places on page one; swipe for TEMP, COST and BOP.
  // The narrow last cell on page one lights to match the worst lamp over there.
  const lampEls = new Map<string, HTMLElement>();
  const makeLamp = (id: LampId): HTMLElement => {
    const lamp = el('span', { class: 'lamp', role: 'img', 'data-level': 'off' }, [t(`lamp.${id}`)]);
    lampEls.set(id, lamp);
    return lamp;
  };
  const moreLamp = el('span', { class: 'lamp lamp--more', role: 'img', 'data-level': 'off' }, ['›']);
  const lampRow = el('div', { class: 'lamps', role: 'group', 'aria-label': t('lamp.panel'), 'aria-description': t('lamp.ackHint'), tabindex: 0 }, [
    el('div', { class: 'lamps__page' }, [...MAIN_LAMPS.map(makeLamp), moreLamp]),
    el('div', { class: 'lamps__page', role: 'group', 'aria-label': t('lamp.more') }, MORE_LAMPS.map(makeLamp)),
  ]);
  // Tapping the lamp panel acknowledges the alarms (src/game/alarmack.ts):
  // the horn stops, the lamps stay lit. A swipe to the second page is a
  // scroll, not a tap. Enter does it from the keyboard while the panel has focus.
  lampRow.addEventListener('click', () => hooks.onAck());
  lampRow.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    hooks.onAck();
  });

  // --- Radio -------------------------------------------------------------------
  const radioSpeaker = el('span', { class: 'radio__speaker' });
  const radioText = el('span', { class: 'radio__text' });
  const radioButton = el(
    'button',
    { class: 'radio', type: 'button', 'aria-expanded': 'false', 'aria-controls': 'radio-log', 'data-urgency': 'info' },
    [radioSpeaker, radioText],
  );
  const radioLog = el('ol', { class: 'radio-log', id: 'radio-log', hidden: true, 'aria-label': t('radio.log') });
  // A polite live region reads each new line aloud to screen readers.
  const radioLive = el('p', { class: 'visually-hidden', 'aria-live': 'polite' });
  radioButton.addEventListener('click', () => {
    radioLog.hidden = !radioLog.hidden;
    setAttr(radioButton, 'aria-expanded', radioLog.hidden ? 'false' : 'true');
    lastLogId = -1; // redraw
  });
  const radioBox = el('section', { class: 'radio-box', 'aria-label': t('radio.label') }, [radioButton, radioLog, radioLive]);

  // --- Guide card (guided tour only) ------------------------------------------------
  // Takes the place of the lamps and the radio while the clock is stopped
  // (the phone has no room for both). The card is a button: tapping it
  // carries on, and so does using the control it points at.
  const guideText = el('span', { class: 'guide__text', 'aria-live': 'polite' });
  const guideBox = el('button', { class: 'guide', type: 'button', hidden: true }, [
    el('span', { class: 'guide__speaker' }, [t('speaker.toolpush')]),
    guideText,
    el('span', { class: 'visually-hidden' }, [` ${t('guide.carryOn')}`]),
  ]);
  guideBox.addEventListener('click', () => {
    // The kill sheet card asks for the Kill tab, so a tap on it opens the tab too.
    if (getSession().guide?.showing === 'killSheet') cab.tabs.kill.click();
    hooks.onGuideDone('card');
  });
  const guideHint = guideBox.querySelector('.visually-hidden') as HTMLElement;
  let guideShown: string | null = null;
  // Plain names on the guided first tour (itch review, 21 Dec 2026): SPP, ECD
  // and WOB read as words until the player has met them once.
  let plainShown: boolean | null = null;
  let kickShown = -1;

  // --- Gauges ------------------------------------------------------------------
  const ranges: Record<GaugeId, [number, number, number?]> = {
    pit: [-25, 25, 0],
    spp: [0, 5000],
    ecd: [8, 18],
    gas: [0, 500],
    mud: [8, 18],
    returns: [80, 120, 100],
    temp: [0, 300],
    rate: [0, RATE_BAR],
    drag: [0, 50],
    hole: [0, 100],
    bit: [0, 100],
    h2s: [0, 100],
    inc: [0, 100],
    zone: [-60, 60, 0],
    tf: [0, 1],
    dd: [0, 100],
  };
  const gauges = new Map<GaugeId, Gauge>();
  // The last half hour of every gauge's reading, drawn faintly behind it.
  const trends = new TrendRecorder();
  let trendsDrawn = -1;
  for (const id of GAUGES) {
    const [min, max, origin] = ranges[id];
    gauges.set(
      id,
      createGauge({
        id,
        label: t(`gauge.${id}`),
        min,
        max,
        ...(origin !== undefined ? { origin } : {}),
        onSelect: (g) => {
          getSession().settings.gauge = g as GaugeId;
          // The toolface gauge is the Toolface switch: a tap flips it.
          if (g === 'tf') act(getSession().tour, 'toolface');
          hooks.onSettings();
        },
      }),
    );
  }
  // The pages, filled by groupGauges below.
  const pages = GAUGE_PAGES.map((_, i) => el('div', { class: i === 0 ? 'gauges__page' : 'gauges__page gauges__page--small', role: 'group' }));
  const pager = el('div', { class: 'gauges__pager' }, pages);
  const dots = pages.map((_, i) =>
    el('button', {
      class: 'dot',
      type: 'button',
      'aria-label': t('gauge.pages', { page: i + 1, pages: pages.length }),
      'aria-pressed': i === 0 ? 'true' : 'false',
    }),
  );
  dots.forEach((dot, i) =>
    dot.addEventListener('click', () => pager.scrollTo({ left: i * pager.clientWidth, behavior: 'smooth' })),
  );
  pager.addEventListener(
    'scroll',
    () => {
      const i = Math.round(pager.scrollLeft / Math.max(1, pager.clientWidth));
      dots.forEach((d, j) => setAttr(d, 'aria-pressed', i === j ? 'true' : 'false'));
    },
    { passive: true },
  );
  /** Rate, returns and pump pressure, kept steady through a connection. */
  const hold = new GaugeHold();
  let grouped = '';
  /** Puts the gauges in their pages for the well and the screen as they are now (view.ts gaugePages). */
  function groupGauges(o: { directional: boolean; steering: boolean; stacked: boolean }): void {
    const key = `${o.directional} ${o.steering && !o.stacked} ${o.stacked}`;
    if (key === grouped) return;
    grouped = key;
    setData(root, 'gauges', o.stacked ? 'stack' : 'pages');
    const now = gaugePages(o);
    pages.forEach((p, i) => {
      const page = now[i];
      p.hidden = (dots[i] as HTMLElement).hidden = !page;
      if (!page) return;
      setAttr(p, 'aria-label', t(page.name));
      p.replaceChildren(...page.ids.map((id) => (gauges.get(id) as Gauge).root));
      setAttr(dots[i] as HTMLElement, 'aria-label', t('gauge.pages', { page: i + 1, pages: now.length }));
    });
    pager.scrollTo({ left: 0, behavior: 'instant' });
  }
  const helper = el('p', { class: 'helper' });
  const gaugesBox = el('section', { class: 'gauges' }, [pager, el('div', { class: 'dots' }, dots), helper]);
  // The computer cab's standing trend tracks, beside the window.
  const TRACKS = ['hook', 'spp', 'pit', 'gas'] as const;
  const trendPanel = createTrendPanel({
    title: t('trend.title'),
    now: t('trend.now'),
    span: t('trend.span'),
    tracks: TRACKS.map((id) => ({ id, label: id === 'hook' ? t('trend.hook') : t(`gauge.${id}`) })),
  });
  // Each track's narrowest scale: a twentieth of its gauge (hook load: of the rig's limit).
  const trackLeast: Record<string, number> = {};
  for (const id of GAUGES) trackLeast[id] = (ranges[id][1] - ranges[id][0]) / 20;
  let trendsOnPanel = -1;

  // --- Faders ------------------------------------------------------------------
  const session0 = getSession();
  const faders = new Map<FaderId, Fader>();
  for (const spec of FADERS) {
    faders.set(
      spec.id,
      createFader({
        id: spec.id,
        label: t(spec.label),
        longLabel: t(spec.long),
        value: session0.faders[spec.id],
        steps: () => faderSteps(getSession())[spec.id],
        onChange: (v) => {
          getSession().faders[spec.id] = v;
        },
        onDetent: () => hooks.onDetent?.(),
        words: {
          down: t('fader.nudgeDown', { name: t(spec.long) }),
          up: t('fader.nudgeUp', { name: t(spec.long) }),
          fine: t('fader.fine'),
        },
      }),
    );
  }
  const faderRow = el(
    'section',
    { class: 'faders' },
    FADERS.map((s) => (faders.get(s.id) as Fader).root),
  );

  // --- The driller's left hand (landscape cab) ---------------------------------
  // The weight indicator, and under it the brake handle, or the WOB fader
  // when the player picks it (or the rig's autodriller holds the weight).
  const weightDial = createWeightIndicator(t('weight.label'), t('weight.caption'));
  const brake = createBrake({
    label: t('brake.label'),
    longLabel: t('brake.long'),
    setLabel: t('brake.set'),
    offMark: t('brake.offMark'),
    setMark: t('brake.setMark'),
    onChange: (v) => {
      moveBrake(getSession(), v);
      hooks.onGuideDone();
    },
  });
  const leverSlot = el('div', { class: 'weight-box__lever' }, [brake.root]);
  const weightBox = el('section', { class: 'weight-box', 'aria-label': t('weight.label') }, [weightDial.root, leverSlot]);

  // --- Actions -----------------------------------------------------------------
  const actionButton = (id: string, onFire: () => void): HTMLButtonElement => {
    const fill = el('span', { class: 'action__fill', 'aria-hidden': 'true' });
    const label = el('span', { class: 'action__label' });
    const again = el('span', { class: 'action__again' }, [t('action.again')]);
    const button = el('button', { class: 'action', type: 'button', 'data-action': id }, [fill, label, again]);
    let timer = 0;
    // Two taps instead of a hold (Settings, Controls): the first asks, the second fires.
    const twoTaps = (): boolean => button.dataset.hold === 'true' && getSession().settings.twoTaps;
    let armed = 0;
    const arm = (on: boolean): void => {
      window.clearTimeout(armed);
      armed = on ? window.setTimeout(() => arm(false), controls.twoTapsS * 1000) : 0;
      setData(button, 'armed', on ? 'true' : 'false');
    };
    const start = (): void => {
      if (button.dataset.hold !== 'true' || twoTaps()) return;
      setData(button, 'holding', 'true');
      timer = window.setTimeout(() => {
        setData(button, 'holding', 'false');
        onFire();
      }, HOLD_MS);
    };
    const stop = (): void => {
      window.clearTimeout(timer);
      setData(button, 'holding', 'false');
    };
    button.addEventListener('pointerdown', start);
    button.addEventListener('pointerup', stop);
    button.addEventListener('pointerleave', stop);
    button.addEventListener('pointercancel', stop);
    button.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      // (A held Enter would otherwise click over and over, and be its own second tap.)
      if ((button.dataset.hold === 'true' && !twoTaps()) || e.repeat) e.preventDefault();
      if (!e.repeat) start();
    });
    button.addEventListener('keyup', (e) => {
      if (e.key === 'Enter' || e.key === ' ') stop();
    });
    button.addEventListener('click', () => {
      if (twoTaps() && !armed) return arm(true);
      arm(false);
      if (button.dataset.hold !== 'true' || getSession().settings.twoTaps) onFire();
    });
    button.addEventListener('contextmenu', (e) => e.preventDefault());
    return button;
  };
  const press = (action: Action): void => {
    const session = getSession();
    hooks.onGuideDone(action); // using a control answers the guide card
    // The kick's killed and there's hole to make: opening up is Back to drilling.
    const drillOn = action === 'openUp' && killedAndDead(session.tour) && drillsOn(session.tour);
    if (action === 'shutIn' && session.tour.mode !== 'shutIn') rememberLevers(session);
    const done = act(session.tour, action);
    if (done && drillOn) {
      resumeLevers(session);
      for (const id of ['wob', 'rotary', 'pumps', 'choke'] as const) faders.get(id)?.set(session.faders[id]);
      brake.set(session.brake ?? 0);
      session.settings.view = 'rig';
    }
    if (done && action === 'shutIn') {
      // Shutting in: the crew picks up, stops the rotary and the pumps as the
      // BOP closes. The faders follow, so pumping again is a choice.
      for (const id of ['wob', 'rotary', 'pumps', 'choke'] as const) {
        session.faders[id] = 0;
        faders.get(id)?.set(0);
      }
      session.brake = 0;
      brake.set(0);
    }
    hooks.onSettings(); // saves straight away after a button
  };
  /** Through a kill the flow check button works the pumps and the choke instead (view.ts killStep). */
  const pressFlowCheck = (): void => {
    const session = getSession();
    const action = flowCheckAction(session.tour);
    const step = action === 'flowCheck' ? killStep(session.tour, inputsFrom(session), sheetState(session)) : null;
    if (!step) return press(action);
    const id = step === 'shutChoke' ? 'choke' : 'pumps';
    const to = step === 'killRate' ? positionsFor(session.tour, { ...inputsFrom(session), gpm: killRateGpm(session.tour) }).pumps : 0;
    session.faders[id] = to;
    faders.get(id)?.set(to);
    hooks.onSettings();
  };
  const actions = {
    flowCheck: actionButton('flowCheck', () => pressFlowCheck()),
    shutIn: actionButton('shutIn', () => press(getSession().tour.mode === 'shutIn' ? 'openUp' : 'shutIn')),
    casing: actionButton('casing', () => press(casingAction(getSession().tour))),
    bitTrip: actionButton('bitTrip', () => press(tripAction(getSession().tour))),
  };
  const actionBar = el('nav', { class: 'actions' }, Object.values(actions));

  // Key hints for a mouse and keyboard: small key caps on the controls, shown
  // by the CSS only in the computer cab with a mouse (src/ui/controls.ts).
  const keyCaps: (() => void)[] = []; // each writes its cap again, for when a key is changed
  const addKeys = (into: Element | null, target: HintTarget): void => {
    const caps = hintActions(target).map((action) => {
      const cap = el('kbd', { class: 'key' });
      keyCaps.push(() => setText(cap, keyCap(getSession().settings.keys[action], t('keys.space'))));
      return cap;
    });
    into?.append(el('span', { class: 'keys', 'aria-hidden': 'true' }, caps));
  };
  for (const [id, fader] of faders) addKeys(fader.root.querySelector('.fader__label'), id);
  addKeys(brake.root.querySelector('.brake__label'), 'brake');
  addKeys(brake.root.querySelector('.brake__set'), 'setBrake');
  for (const [id, button] of Object.entries(actions)) addKeys(button, id as HintTarget);
  const showKeys = (): void => keyCaps.forEach((show) => show());
  showKeys();

  // --- Pause and end-of-well overlays --------------------------------------------
  const unitsOilfield = el('button', { class: 'choice', type: 'button' }, [t('pause.unitsOilfield')]);
  const unitsMetric = el('button', { class: 'choice', type: 'button' }, [t('pause.unitsMetric')]);
  unitsOilfield.addEventListener('click', () => {
    getSession().settings.units = 'oilfield';
    hooks.onSettings();
  });
  unitsMetric.addEventListener('click', () => {
    getSession().settings.units = 'metric';
    hooks.onSettings();
  });
  // Play counts: the anonymous notes in src/game/analytics.ts. On unless switched off here.
  const counts = switchRow(t('pause.countsSend'), t('pause.countsNote'), () => setCountsOn(counts.getAttribute('aria-pressed') !== 'true'));
  // Weight in the landscape cab: the brake handle or the WOB fader (Kelbo, 18 Dec 2026).
  const weightChoices = (['brake', 'fader'] as const).map((id) => {
    const button = el('button', { class: 'choice', type: 'button', 'data-weight': id }, [tDynamic(`pause.weight.${id}`)]);
    button.addEventListener('click', () => {
      getSession().settings.weight = id;
      hooks.onSettings();
    });
    return button;
  });
  // The crew's pace (Kelbo, 20 Dec 2026): how hard the crew works its routine
  // jobs, on the pause card's front page so it's a tap away mid-well.
  const paceChoices = PACES.map((id) => {
    const button = el('button', { class: 'choice', type: 'button', 'data-pace': id }, [tDynamic(`pause.pace.${id}`)]);
    button.addEventListener('click', () => {
      getSession().settings.pace = id;
      hooks.onSettings();
    });
    return button;
  });
  // Auto-slow (Settings, Game): the speed button drops to played speed when the crew starts a job.
  const autoSlow = switchRow(t('pause.autoSlow'), t('pause.autoSlowNote'), () => {
    const s = getSession().settings;
    s.autoSlow = !s.autoSlow;
    hooks.onSettings();
  });
  const pct = (x: number): string => String(Math.round(Math.abs(x - 1) * 100));
  // What the chosen pace costs and saves; the other two say theirs once picked.
  const paceNotes: Record<(typeof PACES)[number], string> = {
    careful: t('pause.pace.careful.note', { time: pct(safety.pace.careful.time), risk: String(Math.round(safety.pace.careful.risk * 100)) }),
    steady: t('pause.pace.steady.note'),
    push: t('pause.pace.push.note', { time: pct(safety.pace.push.time), risk: String(safety.pace.push.risk) }),
  };
  const paceNote = el('p', { class: 'overlay__fine', 'aria-live': 'polite' });
  const mute = createMuteButton(getSession, hooks.onSettings);
  const sound = createSoundControls(getSession, hooks.onSettings, hooks.onSoundPreview);
  const graphics = createGraphicsControls(getSession, hooks.onSettings);
  const assists = createAssistControls(getSession, hooks.onSettings);
  const dev = createDevControls(getSession, hooks.onSettings);
  const resume = el('button', { class: 'big-button', type: 'button', 'data-back': true }, [t('pause.resume')]);
  resume.addEventListener('click', () => hooks.onPause(false));
  // The career screen: Sundog's numbers and the job board (src/ui/career.ts).
  // Next well: where "Hold to start again" (and Drill another) starts.
  const wellChoices = WELL_CHOICES.map((id) => {
    const button = el('button', { class: 'choice', type: 'button', 'data-well': id }, [tDynamic(`pause.next.${id}`)]);
    button.addEventListener('click', () => {
      getSession().settings.well = id;
      hooks.onSettings();
    });
    return button;
  });
  const restart = actionButton('restart', () => hooks.onRestart());
  restart.dataset.hold = 'true';
  const restartLabel = restart.querySelector('.action__label') as HTMLElement;
  const saveCode = createSaveControls(
    getSession,
    { onLoad: hooks.onLoadSave, ownSave: hooks.ownSave, allSlots: hooks.allSlots, onBackup: hooks.onBackup, onRestore: hooks.onRestore },
    actionButton,
  );
  const slots = createSlotControls(hooks.onSlot);
  // Shown instead of Resume when another tab has saved this tour since.
  const reload = el('button', { class: 'big-button', type: 'button' }, [t('slots.reload')]);
  reload.addEventListener('click', () => hooks.onReloadSave());
  const elsewhere = el('div', { class: 'overlay__warn', role: 'alert', hidden: true }, [
    el('p', { class: 'overlay__note' }, [t('slots.elsewhere')]),
    reload,
  ]);
  // The Controls tab: how a hand works the cab. The keys have their own file.
  const keys = createKeyControls(getSession, () => {
    hooks.onSettings();
    showKeys();
  });
  // The Controls tab's switches.
  const touchSwitches = (
    [
      ['twoTaps', 'controls.twoTaps', 'controls.twoTapsNote'],
      ['gloves', 'display.gloves', 'display.glovesNote'],
    ] as const
  ).map(([id, name, note]) => {
    const button = switchRow(t(name), t(note), () => {
      const s = getSession().settings;
      s[id] = !s[id];
      hooks.onSettings();
    });
    return { id, button };
  });
  const wellGroup = el('div', { class: 'choices', role: 'group', 'aria-label': t('pause.next') }, [
    el('span', { class: 'choices__label' }, [t('pause.next')]),
    ...wellChoices,
  ]);
  const restartNote = el('p', { class: 'overlay__note' });
  // Start this well over, on a page of its own so it says what goes before the hold.
  const startOverButton = actionButton('startOver', () => hooks.onStartOver());
  startOverButton.dataset.hold = 'true';
  setText(startOverButton.querySelector('.action__label') as HTMLElement, t('startOver.hold'));
  const startOverNote = el('p', { class: 'overlay__note' });
  // Part-way through a career well there's no other well to pick: the page says so, with the ways out there are.
  const putBackButton = el('button', { class: 'choice', type: 'button' }, [t('plan.putBack')]);
  putBackButton.addEventListener('click', () => hooks.onPutBack());
  const dailyInstead = menuItem(t('daily.title'), () => openDaily(), 'daily');
  const pauseWell = el('p', { class: 'overlay__note menu-well' });
  const pauseTitle = el('h2', { id: 'pause-title', class: 'overlay__title' });
  const pauseClock = el('p', { class: 'overlay__clock' });
  // How far down the hole is, in words and as a bar.
  const pauseDepthValue = el('span');
  const pauseDepthFill = el('span', { class: 'record__fill' });
  const pauseDepth = el('div', { class: 'menu-depth' }, [
    el('p', { class: 'record__need' }, [el('span', {}, [t('readout.depth')]), pauseDepthValue]),
    el('span', { class: 'record__bar', 'aria-hidden': 'true' }, [pauseDepthFill]),
  ]);
  // What the crew said last: over Resume for a player coming back to the game, under the menu otherwise.
  const pauseLast = el('p', { class: 'overlay__fine' });
  const pauseFoot = el('div', {}, [pauseLast]);
  // The studio's groups (cloud backup, the daily tour, Passport and Support), from main.ts.
  const extras = hooks.pauseExtras?.(actionButton) ?? {};
  // The pause card's menu page and its pages (src/ui/menu.ts): a short menu,
  // with each group of switches a tap away instead of one long scroll.
  const careerItem = menuItem(t('career.button'), () => hooks.onCareer(true), 'career');
  const photoItem = menuItem(t('photo.open'), () => hooks.onPhoto?.(() => photoItem.button.focus({ preventScroll: true })), 'photo');
  photoItem.button.hidden = !hooks.onPhoto;
  /** The Daily tour page, brought up to date before it shows. */
  const openDaily = (back?: () => void): void => {
    extras.daily?.sync();
    if (back) menu.openFrom('daily', back);
    else menu.show('daily');
  };
  const dailyItem = menuItem(t('daily.title'), () => openDaily(), 'daily');
  dailyItem.button.hidden = !extras.daily;
  const planPage = createPlanPage();
  const planItem = menuItem(t('plan.title'), () => menu.show('plan'), 'plan');
  const newTourItem = menuItem(t('menu.newTour'), () => menu.show('newTour'), 'newTour');
  const startOverItem = menuItem(t('menu.startOver'), () => menu.show('startOver'), 'startOver');
  const savesItem = menuItem(t('menu.saves'), () => menu.show('saves'), 'saves');
  const settingsItem = menuItem(t('menu.settings'), () => menu.show('settings'), 'settings');
  const helpItem = menuItem(t('menu.help'), () => menu.show('help'), 'help');
  // The Help page: how a tour goes in four steps, then the way to the keys.
  const keysItem = menuItem(t('keys.title'), () => menu.showTab('controls'));
  keysItem.button.classList.add('keys-help');
  const helpPage = [
    el('p', { class: 'overlay__note' }, [t('help.intro')]),
    el('ol', { class: 'help-steps' }, (['help.step1', 'help.step2', 'help.step3', 'help.step4'] as const).map((k) => el('li', {}, [t(k)]))),
    el('p', { class: 'overlay__fine' }, [t('help.more')]),
    keysItem.button,
  ];
  const mainMenuItem = menuItem(t('menu.mainMenu'), () => hooks.onMainMenu?.(), 'rig');
  mainMenuItem.button.hidden = !hooks.onMainMenu;
  // The About tab's version line: seven taps on it open dev mode (src/ui/dev.ts).
  const aboutVersion = el('p', { class: 'overlay__fine' }, [
    `${t('game.title')} ${t('game.version', { version: __APP_VERSION__ })} · `,
    t('game.copyright', { year: 2026 }),
  ]);
  dev.secret(aboutVersion);
  const menu = createMenuPages(
    {
      main: [
        el('div', { class: 'menu-main__col' }, [
          el('div', { class: 'plan__head' }, [pauseTitle, mute.button]),
          el('div', { class: 'menu-now' }, [pauseWell, pauseClock]),
          pauseDepth,
          saveCode.reminder,
          elsewhere,
          resume,
          el('div', { class: 'choices choices--grid choices--short', role: 'group', 'aria-label': t('pause.pace') }, [
            el('span', { class: 'choices__label' }, [t('pause.pace')]),
            ...paceChoices,
          ]),
          paceNote,
        ]),
        el('nav', { class: 'menu-list', 'aria-label': t('pause.title') }, [
          planItem.button,
          careerItem.button,
          photoItem.button,
          dailyItem.button,
          startOverItem.button,
          newTourItem.button,
          savesItem.button,
          settingsItem.button,
          helpItem.button,
          mainMenuItem.button,
        ]),
      ],
      foot: [
        pauseFoot,
        el('p', { class: 'overlay__fine' }, [
          `${t('game.title')} ${t('game.version', { version: __APP_VERSION__ })} · `,
          t('game.copyright', { year: 2026 }),
        ]),
      ],
      pages: {
        newTour: [wellGroup, restart, restartNote, putBackButton, dailyInstead.button],
        startOver: [startOverNote, startOverButton],
        saves: [slots.root, ...(extras.aside ? [extras.aside] : []), saveCode.root, saveCode.backupRoot, ...(extras.saves ?? [])],
        daily: extras.daily ? [extras.daily.root] : [],
        plan: [planPage.root],
        help: helpPage,
      },
      tabs: {
        game: [
          el('div', { class: 'choices', role: 'group', 'aria-label': t('pause.units') }, [
            el('span', { class: 'choices__label' }, [t('pause.units')]),
            unitsOilfield,
            unitsMetric,
          ]),
          assists.root,
          el('div', { class: 'choices', role: 'group', 'aria-label': t('pause.speed') }, [
            el('span', { class: 'choices__label' }, [t('pause.speed')]),
            autoSlow,
          ]),
        ],
        controls: [
          el('div', { class: 'choices', role: 'group', 'aria-label': t('controls.touch') }, [
            el('span', { class: 'choices__label' }, [t('controls.touch')]),
            ...touchSwitches.map((x) => x.button),
          ]),
          el('div', { class: 'choices', role: 'group', 'aria-label': t('pause.weight') }, [
            el('span', { class: 'choices__label' }, [t('pause.weight')]),
            ...weightChoices,
          ]),
          el('p', { class: 'overlay__fine' }, [t('pause.weightNote')]),
          keys.root,
        ],
        sound: [sound.root],
        display: [graphics.root],
        about: [
          ...(extras.about ?? []),
          el('div', { class: 'choices', role: 'group', 'aria-label': t('pause.counts') }, [
            el('span', { class: 'choices__label' }, [t('pause.counts')]),
            counts,
          ]),
          el('p', { class: 'overlay__fine' }, [t('game.made'), mapleLeaf()]),
          aboutVersion,
          dev.root,
        ],
      },
    },
    'pause-title',
  );
  const pauseOverlay = el(
    'div',
    { class: 'overlay overlay--cover overlay--backdrop', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'pause-title', hidden: true },
    [menu.root],
  );
  // The end-of-well report covers the cab once the well is handed over or lost.
  const report = createReport({
    onAgain: () => hooks.onRestart(),
    next: () => hooks.nextTour(),
    // The Daily tour page over the report, and back to it.
    onBoard: extras.daily
      ? () => {
          hooks.onPause(true);
          openDaily(() => hooks.onPause(false));
        }
      : undefined,
    onCareer: () => hooks.onCareerStart(),
    offerCareer: () => {
      const { career: started, tour } = getSession();
      return started === null && tour.mode === 'done' && (WELL_CHOICES as readonly string[]).includes(tour.wellId);
    },
    onRetry: () => hooks.onRetry?.(),
    canRetry: () => canRetry(getSession()),
    ahead: () => hooks.ahead?.(getSession()) ?? [],
    runs: () => hooks.runs?.(getSession()) ?? [],
    explainers: () => hooks.explainers?.(getSession()) ?? [],
  });

  // The plan screen covers the cab before spud; the pause card opens over it from Menu.
  const plan = createPlanScreen({ onSpud: hooks.onSpud, onMenu: () => hooks.onPause(true), onPutBack: () => hooks.onPutBack() });

  // The kill sheet opens over the top of the panel, under the cab window.
  const panel = el('div', { class: 'panel' }, [cab.sheet, lampRow, guideBox, radioBox, gaugesBox, faderRow, actionBar]);

  /** The control a toolpush tip rings (src/game/tips.ts). */
  const tipTargets: Record<TipTarget, HTMLElement> = {
    pumps: (faders.get('pumps') as Fader).root,
    wob: (faders.get('wob') as Fader).root,
    rotary: (faders.get('rotary') as Fader).root,
    bitTrip: actions.bitTrip,
  };
  let tipShown: string | null = null;

  /** The element the guide card points at. */
  const guideTargets: Record<GuideTarget, HTMLElement> = {
    pumps: (faders.get('pumps') as Fader).root,
    rotary: (faders.get('rotary') as Fader).root,
    wob: (faders.get('wob') as Fader).root,
    rate: rateBox,
    choke: (faders.get('choke') as Fader).root,
    killRate: actions.flowCheck,
    killChart: cab.killReadings,
    speed: speedSwitch,
    pit: (gauges.get('pit') as Gauge).root,
    flowCheck: actions.flowCheck,
    shutIn: actions.shutIn,
    openUp: actions.shutIn,
    killTab: cab.tabs.kill,
    brake: brake.root,
    runCasing: actions.casing,
    mud: (faders.get('mud') as Fader).root,
  };
  const incident = createIncidentCard();
  const career = createCareerScreen({
    onStart: () => hooks.onCareerStart(),
    onTake: (offer) => hooks.onTakeOffer(offer),
    onClose: () => hooks.onCareer(false),
    onBuyKit: (id, secondHand, uid) => hooks.onBuyKit(id, secondHand, uid),
    onBuyRig: (rig) => hooks.onBuyRig(rig),
    onQuitPad: () => hooks.onQuitPad(),
    onHireCrew: (index, uid) => hooks.onHireCrew(index, uid),
    onSendOffer: (offer, uid) => hooks.onSendOffer(offer, uid),
    onBuyFleetRig: (rig) => hooks.onBuyFleetRig(rig),
    onSellFleetRig: (uid) => hooks.onSellFleetRig(uid),
    onSitIn: (uid) => hooks.onSitIn(uid),
    onTakeChair: () => hooks.onTakeChair(),
    onLeaveCallout: () => hooks.onLeaveCallout(),
    onFinale: () => hooks.onFinale(),
    onWaitBreakup: () => hooks.onWaitBreakup(),
    onRigLook: (uid, look) => hooks.onRigLook(uid, look),
    onBuildYard: () => hooks.onBuildYard(),
    onSponsor: (id, keep) => hooks.onSponsor(id, keep),
  });
  // A blowout and a rig move take over the whole screen (style.css, "Scenes");
  // this is the way past them. Hidden the rest of the time.
  const skipScene = el('button', { class: 'scene-skip', type: 'button', hidden: true });
  skipScene.addEventListener('click', () => (root.dataset.scene === 'move' ? hooks.onSkipMove?.() : hooks.onSkipBlowout?.()));
  // A rig move's cuts to black, and a line on what is going on.
  const sceneFade = el('div', { class: 'scene-fade', hidden: true });
  const sceneCaption = el('p', { class: 'scene-caption', role: 'status', hidden: true });
  // The drillship's watch circle, over the window on every view.
  const watchCircle = createWatchCircle();
  cab.root.append(watchCircle.root);
  cab.root.append(sceneFade, sceneCaption, skipScene);

  const root = el('main', { class: 'screen' }, [
    el('h1', { class: 'visually-hidden' }, [t('game.title')]),
    readouts,
    cab.root,
    panel,
    plan.root,
    pauseOverlay,
    report.root,
    incident.root,
    career.root,
  ]);

  // --- Portrait panel or landscape cab -------------------------------------------
  // The same parts, moved into three columns for the cab (CSS lays them out).
  const cabLeft = el('div', { class: 'cab-col cab-col--left' });
  const cabCentre = el('div', { class: 'cab-col cab-col--centre' });
  const cabRight = el('div', { class: 'cab-col cab-col--right' });
  const wobFader = (faders.get('wob') as Fader).root;
  // In the computer cab the window and the trend tracks share a row.
  const frontRow = el('div', { class: 'front-row' });
  let layout: Layout | null = null;
  let desk: boolean | null = null;
  let leverIs: 'brake' | 'fader' | null = null;
  function arrange(next: Layout, nextDesk: boolean): void {
    const wide = next === 'cab' && nextDesk;
    if (wide !== desk) {
      desk = wide;
      setData(root, 'desk', wide ? 'true' : 'false');
      if (wide) {
        frontRow.replaceChildren(cab.root, trendPanel.root);
        if (layout === 'cab') cabCentre.insertBefore(frontRow, guideBox);
      } else {
        frontRow.remove();
        trendPanel.root.remove();
        if (layout === 'cab') cabCentre.insertBefore(cab.root, guideBox);
      }
    }
    if (next === layout) return;
    layout = next;
    leverIs = null;
    setData(root, 'layout', next);
    if (next === 'cab') {
      cabLeft.replaceChildren(weightBox);
      cabCentre.replaceChildren(readouts, desk ? frontRow : cab.root, guideBox, radioBox, gaugesBox, cab.sheet);
      if (desk) frontRow.replaceChildren(cab.root, trendPanel.root);
      cabRight.replaceChildren(lampRow, faderRow, actionBar);
      panel.remove();
      root.insertBefore(cabLeft, plan.root);
      root.insertBefore(cabCentre, plan.root);
      root.insertBefore(cabRight, plan.root);
    } else {
      faderRow.prepend(wobFader);
      pointWeightTipAt(wobFader);
      panel.replaceChildren(cab.sheet, lampRow, guideBox, radioBox, gaugesBox, faderRow, actionBar);
      cabLeft.remove();
      cabCentre.remove();
      cabRight.remove();
      root.insertBefore(readouts, plan.root);
      root.insertBefore(cab.root, plan.root);
      root.insertBefore(panel, plan.root);
    }
  }
  /** Under the left hand: the brake handle, or the WOB fader. */
  function placeLever(want: 'brake' | 'fader'): void {
    if (want === leverIs) return;
    leverIs = want;
    leverSlot.replaceChildren(want === 'brake' ? brake.root : wobFader);
    if (want === 'brake') faderRow.querySelector('[data-fader="wob"]')?.remove();
    pointWeightTipAt(want === 'brake' ? brake.root : wobFader);
  }
  /** A weight tip rings whichever control holds the weight; a tip that's up moves with it. */
  function pointWeightTipAt(target: HTMLElement): void {
    if (tipTargets.wob === target) return;
    delete tipTargets.wob.dataset.tip;
    tipTargets.wob = target;
    tipShown = null;
  }
  arrange(currentLayout(), isDesk());

  let lastRadioId = -1;
  /** The newest call the screen has seen, whether or not a tip had the strip. */
  let callSeen = -1;
  /** The last warning or danger call and when it came in (real ms). */
  let warned: { call: RadioView; atMs: number } | null = null;
  let lastLogId = -1;
  // The handset in the 3D doghouse lights while a call is fresh (real seconds).
  let radioAtMs = -Infinity;
  let cabinNow: CabinInput | null = null;
  let wasPaused = false;
  let dailySyncedAt = -Infinity;
  let cameBack = false;
  let doneShown = false;

  return {
    root,
    saveLoaded: (session) => saveCode.loaded(session),
    openPage: (id, back) => menu.openFrom(id, back),
    closePages: () => menu.show(null),
    leftOff: () => {
      cameBack = true;
      pauseDepth.after(pauseLast);
      // The card may have been left scrolled down to its Main menu button: open it at Resume.
      menu.root.scrollTop = 0;
      resume.focus({ preventScroll: true });
    },
    showSlots: (records, active, now) => {
      slots.show(records, active, getSession().settings.units, now);
      savesItem.detail(t('slots.slot', { n: active }));
    },
    slotNote: (text) => slots.note(text),
    showBackup: (state) => saveCode.showBackup(state),
    backupRestored: () => saveCode.restored(),
    showIncident(view, onClose) {
      incident.show(view, () => {
        incident.hide();
        onClose();
      });
    },
    hideIncident: () => incident.hide(),
    showCareer: (open, change, onJobs) => career.show(getSession(), open, change, onJobs),
    setElsewhere(on) {
      elsewhere.hidden = !on;
      resume.hidden = on;
    },
    cabin: () => cabinNow,
    command(c) {
      // main.ts only sends these while the cab is in play (no pause card,
      // plan screen or open card), except 'pause', which opens and closes the card.
      const session = getSession();
      switch (c.kind) {
        case 'nudge': {
          const steps = faderSteps(session);
          if (c.lever === 'brake' && leverIs === 'brake' && layout === 'cab') {
            if (brake.root.dataset.disabled === 'true') return;
            const by = c.by ?? (c.steps ?? 0) / BRAKE_KEY_STEPS;
            const next = Math.min(1, Math.max(0, (session.brake ?? 0) + by));
            brake.set(next);
            moveBrake(session, next);
            hooks.onGuideDone();
            return;
          }
          const id = c.lever === 'brake' ? 'wob' : c.lever;
          const fader = faders.get(id);
          if (!fader || fader.root.dataset.disabled === 'true') return;
          const by = c.by ?? (c.steps ?? 0) / steps[id];
          const next = Math.min(1, Math.max(0, fader.value() + by));
          fader.set(next);
          session.faders[id] = next;
          return;
        }
        case 'setBrake':
          // With the toolpush's card up, the same press carries on from it.
          if (guideStops(session.guide)) guideBox.click();
          else if (leverIs === 'brake' && layout === 'cab' && brake.root.dataset.disabled !== 'true') {
            brake.set(0);
            moveBrake(session, 0);
          }
          return;
        case 'toolface':
          if (act(session.tour, 'toolface')) hooks.onSettings();
          return;
        case 'ack':
          hooks.onAck();
          return;
        case 'press': {
          const button = actions[c.action];
          if (!button.disabled) button.click();
          return;
        }
        case 'hold': {
          const button = actions[c.action];
          if (button.disabled && c.down) return;
          // A button that needs no hold right now fires as the key goes down.
          if (button.dataset.hold !== 'true') {
            if (c.down) button.click();
            return;
          }
          if (session.settings.twoTaps) {
            if (c.down) button.click();
            return;
          }
          button.dispatchEvent(new Event(c.down ? 'pointerdown' : 'pointerup'));
          return;
        }
        case 'view':
          cab.tabs[c.view].click();
          return;
        case 'pause':
          // (A card that's up has its own way out: src/ui/layer.ts.)
          hooks.onPause(true);
          return;
        case 'speed': {
          const at = SPEED_SEGMENTS.findIndex((s) => s.speed === session.settings.speed);
          speedSegs[(at + 1) % speedSegs.length]?.click();
          wakeSpeed();
          return;
        }
        case 'mute':
          session.settings.muted = !session.settings.muted;
          hooks.onSettings();
          return;
        case 'look':
        case 'fullScreen': // main.ts does these two
          return;
      }
    },
    render(session, paused, holdDone = false, moving = null) {
      const { tour, settings } = session;
      // The layout follows the phone's shape; the brake takes over in the cab.
      arrange(currentLayout(), isDesk());
      const wasBrake = brakeInCharge(session);
      session.cab = layout === 'cab';
      const brakeOn = brakeInCharge(session);
      if (brakeOn && (!wasBrake || session.brake === undefined)) {
        // The handle starts where it holds the bit as it is, so nothing jumps.
        handleToMatch(session);
        brake.set(session.brake ?? 0);
      } else if (!brakeOn && wasBrake) {
        faderToMatch(session);
        (faders.get('wob') as Fader).set(session.faders.wob);
      }
      if (layout === 'cab') placeLever(brakeOn ? 'brake' : 'fader');
      const inputs = inputsFrom(session);
      const view = cabView(tour, settings.units, inputs, settings.gauge, sheetState(session));
      // Steering from the kick-off on, unless the well needs the core four together.
      const steering = (tour.path?.incDeg ?? 0) > 0 && tour.mode !== 'shutIn' && view.lamps.kick.level !== 'danger';
      groupGauges({ directional: view.directional, steering, stacked: gaugesStack(layout ?? 'portrait', desk === true) });
      const before = hold.update(tour, view.gauges);

      setText(depthValue, view.depth);
      setText(rateValue, view.rate);
      // A line under the rate fills to this rock's best, and goes amber once the bit chatters past it.
      setData(rateBox, 'chatter', view.chatter ? 'true' : 'false');
      rateBox.style.setProperty('--share', view.rateShare.toFixed(2));
      // And one under the depth fills on the way to TD.
      depthBox.style.setProperty('--share', view.depthShare.toFixed(3));
      setText(depthNote, view.depthNote);
      setText(rateNote, view.rateNote);
      setText(parNote, view.paceNote);
      setText(budgetValue, view.budget);
      setData(budgetBox, 'low', view.budgetLow ? 'true' : 'false');

      // Fast or Skip held back to the played clock: the mode chip says why, in amber.
      const { held } = speedNow(tour, settings.speed, ackFor(tour));
      const stopped = session.skipStopped;
      const heldText = held !== null ? heldLabel(held, view.mode) : stopped ? stoppedLabel(stopped.stop, view.mode, tour.mode === 'connection') : null;
      // A rig move plays in the window whichever view was up.
      const showView = moving ? 'rig' : settings.view;
      cab.update(tour, showView, heldText === null ? view : { ...view, mode: heldText, held: true });
      // Watching the Hole or Kill screen: the panel goes digital (style.css, "Digital screens").
      setData(root, 'screens', showView === 'rig' ? 'false' : 'true');
      // The kill console up with a kick to kill: on a short phone it takes the gauges' room (style.css).
      setData(root, 'killing', settings.view === 'kill' && tour.mode === 'shutIn' && tour.killSheet !== null ? 'true' : 'false');

      const guided = !!getWell(tour.wellId).guide;
      // The first tour's plain names stay while the player is still a Relief driller.
      const plain = guided || session.career?.rank === 'relief';
      if (plain !== plainShown) {
        plainShown = plain;
        for (const id of ['spp', 'ecd'] as const) {
          const label = gauges.get(id)?.root.querySelector('.gauge__label');
          if (label) setText(label as HTMLElement, plain ? tDynamic(`gauge.plain.${id}`) : t(`gauge.${id}`));
        }
        const wob = faders.get('wob')?.root.querySelector('.fader__label');
        if (wob) setText(wob as HTMLElement, plain ? t('fader.plain.wob') : t('fader.wob'));
      }

      // The first tour starts bare: the alarm row waits for the first kick and
      // the Kill tab for the kill sheet, so the toolpush brings each one up.
      const seen = session.guide?.seen;
      cab.tabs.kill.hidden = !!seen && !seen.includes('killSheet');
      const lampsLater = !!seen && !seen.includes('gain');

      // A growing kick shakes the pit gauge (the Cab shake switch; reduced
      // motion stops the animation in style.css).
      const kick = settings.shake && !paused ? Math.round(kickFeel(tour) * 10) / 10 : 0;
      if (kick !== kickShown) {
        kickShown = kick;
        const pit = (gauges.get('pit') as Gauge).root;
        pit.style.setProperty('--kick', String(kick));
        setData(pit, 'kick', kick >= 0.2 ? 'on' : 'off');
      }
      setData(root, 'alarm', view.actions.shutIn.alarm && !paused ? 'true' : 'false');
      // A good moment (a kick killed, TD) gets its stamp; a tour just opened gets none.
      const moment = momentTour === tour && momentMark && !paused ? momentBetween(momentMark, tour) : null;
      momentTour = tour;
      momentMark = markMoments(tour);
      if (moment) {
        stamp.show(moment, formatter(settings.units));
        hooks.onMoment?.();
      }
      // The guide card, and the ring on the control it points at.
      const showing = session.guide?.showing ?? null;
      const guideKey = showing && `${showing}:${settings.units}`;
      lampRow.hidden = showing !== null || lampsLater;
      if (guideKey !== guideShown) {
        guideShown = guideKey;
        guideBox.hidden = showing === null;
        // The kick card waits for Shut in, and a hands-on step for its control: tapping them does nothing.
        const waits = showing !== null && guideWaits(showing);
        setText(guideHint, ` ${showing === 'gain' ? t('guide.holdShutIn') : waits ? t('guide.doIt') : t('guide.carryOn')}`);
        setData(guideBox, 'wait', waits ? 'true' : 'false');
        radioBox.hidden = showing !== null;

        for (const target of Object.values(guideTargets)) delete target.dataset.guide;
        if (showing) {
          const f = formatter(settings.units);
          setText(
            guideText,
            tDynamic(guideWords(showing, tour), {
              joint: f.full(f.depth, RIGS[getWell(tour.wellId).rig].standFt),
              // The hands-on steps at the start: what to bring each fader up to.
              gpm: f.full(f.flow, guideTuning.gpm),
              rpm: guideTuning.rpm,
              // The kill rate, as the pumps fader shows it (to the nearest 10 gpm).
              rate: f.full(f.flow, Math.round(slowRateGpm() / 10) * 10),
              wob: f.full(f.weight, guideTuning.brakeWobKlb),
              // The weight-up moment: the kill mud and the drillpipe pressure to hold meanwhile.
              kmw: f.full(f.density, tour.killSheet?.mixPpg ?? 0),
              icp: f.full(f.pressure, tour.killSheet?.icpPsi ?? 0),
            }),
          );
          const target = GUIDE_TARGET[showing];
          guideTargets[target].dataset.guide = 'on';
          // The pit gauge is on the first page of gauges.
          if (target === 'pit') pager.scrollTo({ left: 0, behavior: 'instant' });
        }
      }
      // The switch: which segment is lit, whether it is held at 1×, and the fade.
      const shown = `${settings.speed}:${held ? 'held' : ''}`;
      if (shown !== speedShown) {
        speedShown = shown;
        wakeSpeed();
        speedSegs.forEach((seg) => {
          const on = seg.dataset.speed === settings.speed;
          setAttr(seg, 'aria-checked', on ? 'true' : 'false');
          seg.tabIndex = on ? 0 : -1;
        });
        setData(speedSwitch, 'held', held ? 'true' : 'false');
        setAttr(speedSwitch, 'aria-description', heldText ?? '');
      }
      if (!held && !speedSwitch.querySelector(':focus-visible') && performance.now() - speedWoke > SPEED_FADE_MS) setData(speedSwitch, 'dim', 'true');

      for (const id of LAMPS) {
        const lamp = lampEls.get(id) as HTMLElement;
        setData(lamp, 'level', view.lamps[id].level);
        setData(lamp, 'ack', view.lamps[id].acked ? 'true' : 'false');
        setAttr(lamp, 'aria-label', view.lamps[id].spoken);
      }
      setData(moreLamp, 'level', view.moreLamps.level);
      setData(moreLamp, 'ack', view.moreLamps.acked ? 'true' : 'false');
      setAttr(moreLamp, 'aria-label', view.moreLamps.spoken);

      if (view.radio && view.radio.id !== callSeen) {
        callSeen = view.radio.id;
        radioAtMs = performance.now();
        if (view.radio.urgency !== 'info') warned = { call: view.radio, atMs: radioAtMs };
      }
      // A toolpush tip, while one is on, has the radio strip, unless the crew
      // has a warning to give (tips.ts crewFirst). Every call goes in the log.
      if (!view.radio) warned = null; // a new tour
      const urgent = warned && crewFirst(warned.call.urgency, performance.now() - warned.atMs, warned.call.id === callSeen, !!session.tips?.intro);
      const call = urgent && warned ? warned.call : view.radio;
      const tip = urgent ? null : tipView(session.tips, tour, settings.units);
      if ((tip?.key ?? null) !== tipShown) {
        tipShown = tip?.key ?? null;
        for (const target of Object.values(tipTargets)) delete target.dataset.tip;
        if (tip) {
          setText(radioSpeaker, `${t('speaker.toolpush')} \u00b7 ${t('tip.label')}`);
          setText(radioText, tip.text);
          setData(radioButton, 'urgency', 'info');
          setData(radioButton, 'speaker', 'toolpush');
          setData(radioButton, 'tipline', 'on');
          setText(radioLive, `${t('speaker.toolpush')}: ${tip.text}`);
          if (tip.target) tipTargets[tip.target].dataset.tip = 'on';
        } else {
          delete radioButton.dataset.tipline;
          lastRadioId = -1; // back to the newest crew call
        }
      }
      if (!tip && call && call.id !== lastRadioId) {
        lastRadioId = call.id;
        setText(radioSpeaker, call.speaker);
        setText(radioText, call.text);
        setData(radioButton, 'urgency', call.urgency);
        setData(radioButton, 'speaker', call.speakerId);
        setText(radioLive, `${call.speaker}: ${call.text}`);
      } else if (!tip && !call) {
        setText(radioText, t('radio.quiet'));
      }
      // The log lists every call, the quiet repeats of acknowledged warnings too.
      const newestLogged = view.radioLog[0];
      if (!radioLog.hidden && newestLogged && newestLogged.id !== lastLogId) {
        lastLogId = newestLogged.id;
        radioLog.replaceChildren(
          ...view.radioLog.map((r) =>
            el('li', { class: 'radio-log__item', 'data-urgency': r.urgency }, [
              el('span', { class: 'radio-log__time' }, [r.time]),
              ' ',
              el('span', { class: 'radio__speaker', 'data-speaker': r.speakerId }, [r.speaker]),
              ` ${r.text}`,
            ]),
          ),
        );
      }

      const readings: Record<string, number> = {};
      for (const id of GAUGES) {
        const kept = before?.[id];
        const g = kept ?? view.gauges[id];
        const gauge = gauges.get(id) as Gauge;
        gauge.show(g.bar ?? g.value, g.text, g.unit, g.level, kept ? t('gauge.held', { reading: g.spoken }) : g.spoken);
        gauge.setHeld(kept !== undefined);
        gauge.setSelected(settings.gauge === id);
        readings[id] = g.value;
      }
      readings.hook = view.weight.hookKlb;
      trends.record(tour.seconds, readings);
      if (trends.version !== trendsDrawn) {
        trendsDrawn = trends.version;
        for (const id of GAUGES) (gauges.get(id) as Gauge).trend(trends.get(id));
      }
      if (desk) {
        for (const id of TRACKS) {
          if (id === 'hook') trendPanel.show(id, view.weight.hookValue, view.weight.unit, view.weight.level);
          else {
            const g = before?.[id] ?? view.gauges[id];
            trendPanel.show(id, g.text, g.unit, g.level);
          }
        }
        if (trends.version !== trendsOnPanel) {
          trendsOnPanel = trends.version;
          trendPanel.draw(trends, { ...trackLeast, hook: view.weight.maxKlb / 20 });
        }
      }
      (gauges.get('ecd') as Gauge).band(view.ecdBand.pore, view.ecdBand.frac);
      for (const id of GAUGES) (gauges.get(id) as Gauge).zones(view.zones[id] ?? null);
      // During a kill the SPP gauge marks where drillpipe pressure should be.
      (gauges.get('spp') as Gauge).band(view.sppBand.from, view.sppBand.to);
      (gauges.get('zone') as Gauge).band(view.zoneBand.from, view.zoneBand.to);
      setText(helper, before?.[settings.gauge] ? t('help.held') : view.helper);
      watchCircle.update(view.station);

      for (const spec of FADERS) {
        const fader = faders.get(spec.id) as Fader;
        const fv = view.faders[spec.id];
        fader.setDisabled(fv.disabled, fv.readout);
        if (!fv.disabled) fader.show(fv.readout, fv.spoken);
      }
      // The dashed line: what a hands-on guide step asks for, and the mud the plan or the kill sheet does.
      const aim = guideAim(showing);
      const planPpg = view.faders.mud.planPpg ?? null;
      const aimAt = positionsFor(tour, { ...inputs, ...aim, ...(planPpg === null ? {} : { mudTargetPpg: planPpg }) });
      for (const [id, asked] of [['wob', aim?.wobKlb], ['rotary', aim?.rpm], ['pumps', aim?.gpm], ['choke', aim?.chokeOpen], ['mud', planPpg]] as const)
        (faders.get(id) as Fader).mark(asked === undefined || asked === null ? null : aimAt[id]);

      if (layout === 'cab') {
        weightDial.show(view.weight);
        brake.setDisabled(view.brake.disabled, view.brake.readout);
        if (!view.brake.disabled) brake.show(view.brake.readout, view.brake.spoken);
      }
      // The 3D console: the whole doghouse in the landscape cab, the desk and
      // pods alone under the portrait window (drag the window to look down).
      cabinNow = {
              whole: layout === 'cab',
              knobs: [session.faders.pumps, session.faders.mud, session.faders.choke],
              ropFtHr: tour.live.ropFtHr,
              panel: consoleView(tour, formatter(settings.units), inputs, brakeOn),
              brake: brakeOn ? (session.brake ?? 0) : session.faders.wob,
              rotary: session.faders.rotary,
              lamps: LAMPS.map((id) => view.lamps[id].level),
              steady: LAMPS.map((id) => view.lamps[id].acked),
              talking: performance.now() - radioAtMs < CALL_LIGHT_MS,
            };

      for (const [id, button] of Object.entries(actions)) {
        const a = view.actions[id as keyof typeof actions];
        setText(button.querySelector('.action__label') as HTMLElement, a.label);
        button.disabled = !a.enabled;
        setData(button, 'hold', a.hold ? 'true' : 'false');
        setData(button, 'lit', a.lit ? 'true' : 'false');
        setAttr(button, 'aria-description', a.hold ? t(settings.twoTaps ? 'action.twoTaps' : 'action.hold') : null);
        // Shut in and Open up keep a red edge, and Shut in fills red and pulses once a
        // kick is coming in, so the one button that matters then stands out. Plain once the well's dead.
        if (id === 'shutIn') setData(button, 'kind', killedAndDead(tour) ? 'calm' : a.alarm ? 'danger' : 'guard');
      }

      // The tour's region colours the menus (style.css, "Menu flair: the look").
      setData(document.documentElement, 'region', getWell(tour.wellId).region);
      // Pause covers the gauges, so a kick can't be frozen and studied.
      pauseOverlay.hidden = !paused;
      // Each pause opens on the menu page.
      if (!paused && menu.current() !== null) menu.show(null);
      if (paused) {
        const well = getWell(tour.wellId);
        // With a career waiting, a free-play well says so: it pays nothing into
        // the career (Kelbo played several and wondered where the money went).
        const free = session.career !== null && WELL_CHOICES.includes(tour.wellId as WellChoice);
        setText(pauseWell, t(free ? 'pause.well.free' : 'pause.well', { well: wellName(well), region: tDynamic(`region.${well.region}`) }));
        const due = well.twist?.hours;
        const left = due === undefined ? 0 : Math.max(0, due - tour.seconds / 3600);
        setText(pauseClock, [t('pause.clock', { clock: view.clock, mode: view.mode }), ...(due === undefined ? [] : [t('pause.rush', { hours: num(left, 1) })])].join(' '));
        const f = formatter(settings.units);
        const last = view.radioLog[0];
        pauseDepth.hidden = tour.seconds === 0;
        setText(pauseDepthValue, t('report.depthOf', { depth: f.depth.value(tour.holeDepthFt), td: f.depth.value(well.tdFt), unit: f.depth.unit }));
        pauseDepthFill.style.width = `${Math.min(100, (100 * tour.holeDepthFt) / well.tdFt).toFixed(1)}%`;
        setText(pauseLast, last ? t('pause.last', { time: last.time, speaker: last.speaker, text: last.text }) : '');
        pauseLast.hidden = !last;
      } else if (cameBack) {
        cameBack = false;
        pauseFoot.append(pauseLast);
      }
      setText(pauseTitle, t(cameBack ? 'pause.leftOff' : 'pause.title'));
      setData(root, 'paused', paused ? 'true' : 'false');
      const planning = !!session.planning;
      plan.show(session, planning && !paused);
      for (const part of [panel, cabLeft, cabCentre, cabRight]) setAttr(part, 'inert', paused || planning || (moving && part !== cabCentre) ? '' : null);
      if (paused && !wasPaused) resume.focus();
      wasPaused = paused;
      for (const b of wellChoices) setAttr(b, 'aria-pressed', b.dataset.well === settings.well ? 'true' : 'false');
      for (const b of weightChoices) setAttr(b, 'aria-pressed', (b.dataset.weight as WeightControl) === settings.weight ? 'true' : 'false');
      for (const b of paceChoices) setAttr(b, 'aria-pressed', b.dataset.pace === settings.pace ? 'true' : 'false');
      setText(paceNote, paceNotes[settings.pace]);
      setAttr(autoSlow, 'aria-pressed', settings.autoSlow ? 'true' : 'false');
      setAttr(unitsOilfield, 'aria-pressed', settings.units === 'oilfield' ? 'true' : 'false');
      setAttr(unitsMetric, 'aria-pressed', settings.units === 'metric' ? 'true' : 'false');
      if (paused) {
        setAttr(counts, 'aria-pressed', countsWanted() ? 'true' : 'false');
        mute.sync(session);
        sound.sync(session);
        graphics.sync(session);
        keys.sync(session);
        for (const x of touchSwitches) setAttr(x.button, 'aria-pressed', settings[x.id] ? 'true' : 'false');
        assists.sync(session);
        dev.sync(session);
        // The plan you spudded on, while its well is being drilled (the guided tour has none to show).
        planItem.button.hidden = planning || guided || view.done !== null;
        if (menu.current() === 'plan') planPage.sync(session);
        // No other well part-way through a career well: finish it, or start it over.
        const tour = session.tour;
        const busy =
          session.career !== null &&
          !session.scene &&
          !WELL_CHOICES.includes(tour.wellId as WellChoice) &&
          !tour.practice &&
          tour.mode !== 'done' &&
          tour.mode !== 'lost';
        const next = hooks.nextTour();
        const back = canPutBack(session);
        restart.hidden = busy;
        startOverItem.button.hidden = !canStartOver(session) || next === 'school';
        setText(startOverNote, t(tour.chair ? 'startOver.callout' : busy ? 'startOver.career' : 'startOver.free'));
        setText(restartLabel, tDynamic(`pause.restart.${next}`));
        // The list of wells is for free play: anywhere else the button leads somewhere already set.
        wellGroup.hidden = busy || next !== 'again';
        newTourItem.detail(wellGroup.hidden ? '' : tDynamic(`pause.next.${settings.well}`));
        setText(restartNote, t(back ? 'menu.newTourPlan' : busy ? 'menu.newTourBusy' : NEXT_NOTE[next]));
        putBackButton.hidden = !back;
        dailyInstead.button.hidden = !busy || back || !extras.daily;
        if (menu.current() === 'daily' && performance.now() - dailySyncedAt > DAILY_SYNC_MS) {
          dailySyncedAt = performance.now();
          extras.daily?.sync();
        }
      }

      // Once the card is up it stays up, even if the 3D window starts the scene late.
      const done = holdDone && !doneShown ? null : view.done;
      // It steps aside for a menu page opened from it (the leaderboard).
      report.root.hidden = !done || (paused && menu.current() !== null);
      // The window fills the screen while the scene plays (not underground: nothing comes up to see).
      const scene = !!tour.lost && !done;
      setData(root, 'scene', moving ? 'move' : scene && tour.lost?.reason !== 'underground' ? 'blowout' : 'none');
      skipScene.hidden = !scene && !moving;
      sceneFade.hidden = sceneCaption.hidden = !moving;
      if (moving) sceneFade.style.opacity = moving.fade.toFixed(2);
      if (moving) setText(sceneCaption, t(moving.loading ? 'move.loading' : `move.${moving.shot}`, { well: wellName(getWell(tour.wellId)) }));
      if (scene || moving) setText(skipScene, t(moving ? 'window.skipMove' : 'window.skipBlowout'));
      if (done && !doneShown) report.show(devMarked(done, session));
      doneShown = !!done;
    },
  };
}

/**
 * A career well on a career that used dev mode carries the "Dev mode" mark
 * beside Assisted, on the report and its share card (src/ui/dev.ts).
 */
function devMarked(view: ReportView, session: Session): ReportView {
  const devCareer = session.career?.dev && !session.scene && !WELL_CHOICES.includes(session.tour.wellId as WellChoice);
  return devCareer ? { ...view, assisted: [view.assisted, t('report.dev')].filter(Boolean).join(' · ') } : view;
}
