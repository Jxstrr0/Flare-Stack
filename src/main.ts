// Flare Stack entry point: loads the fonts and the saved tour, builds the cab
// screen, and runs the clock.
//
// The game pauses whenever the phone hides it (another app, a locked screen,
// a hidden tab), and a tour picks up where it stopped (Kelbo, 17 Dec 2026).
//
// Sound (src/audio/) listens to the tour each frame: alarms, the radio and
// the machinery hum, all synthesized, starting at the first tap.
//
// On the guided first tour, the toolpush stops the clock at a few moments
// (src/game/guide.ts) until the player carries on or uses the control.
//
// The 3D cab window (src/render/) loads after the first frame, so the panel
// shows at once; until it draws, and whenever it can't, the flat drawing shows.
//
// Anonymous play counts (src/game/analytics.ts) note when the game is ready,
// when a tour starts and when one is handed over: numbers only, never a save.
//
// A new tour on any well but the guided one opens on the plan screen
// (src/ui/plan.ts): the clock waits until the player taps Spud.
//
// Offline (src/pwa/): a service worker keeps the game for play with no
// signal; a new version waits for the player's Reload on a small bar.
//
// Saves (docs/SAVES.md): the tour being played is written to localStorage
// every few seconds and when the page hides; its save slot in IndexedDB is
// written at each connection, lamp change, pause and hide. If another tab
// saves this tour, this tab stops saving and offers to load the newer one.

// IBM Plex Sans Condensed: the driller's chair look (Kelbo, 18 Dec 2026).
import '@fontsource/ibm-plex-sans-condensed/400.css';
import '@fontsource/ibm-plex-sans-condensed/500.css';
import '@fontsource/ibm-plex-sans-condensed/600.css';
import '@fontsource/ibm-plex-sans-condensed/700.css';
import { advance, autoSlowDrops, skipMark, skipStop, speedUp, steadyFastDrops, type SkipMark } from './sim/clock';
import { setAssists } from './sim/assists';
import { formatter } from './ui/format';
import { incidentView } from './ui/incident';
import { finaleDue, seeFinale, type CareerChange, type Offer, type ShopRefusal, type UpgradeId } from './game/career';
import type { FleetRefusal } from './game/fleet';
import type { CompanyRefusal, SponsorId } from './game/company';
import type { RigId } from './sim/data';
import { buildReport, recordRun, runId, runOf, runsOn } from './game/report';
import { runLines, type NextTour } from './ui/report';
import { aheadLines } from './ui/careerview';
import { settle } from './game/economy';
import {
  ACTIVE_SLOT_KEY,
  activeSlot,
  buyKitFor,
  buyRigFor,
  buyFleetRigFor,
  sellFleetRigFor,
  sendOfferFor,
  sitInFor,
  buildYardFor,
  sponsorFor,
  quitPadFor,
  hireCrewFor,
  setRigLookFor,
  holdSaves,
  inputsFrom,
  loadSettings,
  comeBack,
  loadWorkingSave,
  setWorkingAside,
  newTour,
  payCareerWell,
  waitBreakupFor,
  takeChairFor,
  leaveCalloutFor,
  saveSession,
  sessionFromSave,
  setActiveSlot,
  spud,
  startCareer,
  startOver,
  takeOffer,
  toSave,
  WELL_CHOICES,
  canRetry,
  canStartOver,
  canPutBack,
  putBack,
  retryWell,
  type WellChoice,
  TOUR_KEY,
  type Session,
  type Settings,
  brakeInCharge,
  crewVoicesFor,
  dailyTour,
} from './game/session';
import { openSlotStore, SLOT_NUMBERS, switchSlot, type SlotNo, type SlotRecord, type SlotStore } from './game/save/slots';
import { moveSavesIn } from './game/save/moved';
import { encodeSaveCode } from './game/save/code';
import {
  backupFileName,
  appleMayClear,
  backupReminderDue,
  backupText,
  hasProgress,
  worthKeeping,
  worthReminder,
  keepStorage,
  lastBackupAt,
  saveBackupFile,
  storageKept,
  type FileResult,
} from './game/save/safety';
import { lamps } from './sim/alarms';
import { getWell, type TourState } from './sim/tour';
import { t, tDynamic } from './data/strings';
import { migrate, type SaveData } from './game/save/migrations';
import { dropAside, putAside, readAside } from './game/save/aside';
import { opens } from './ui/trial';
import { createAsideControls } from './ui/slots';
import { addResult, dailyDate, dailyDateOf, dailyScore, HOME_KEY, keep, lineOf, loadKept, loadRecord, RUN_KEY, saveRecord } from './game/daily';
import { board } from './game/board';
import { createDailyControls, dailyLine, runWaiting } from './ui/daily';
import { addRun, loadSchoolRecord, saveSchoolRecord, schoolResult, schoolSession, type SchoolId, type SchoolResult } from './game/school';
import { createSchoolCard } from './ui/school';
import { moveDue, movesSeen, rememberMove } from './game/rigmove';
import { finaleSample, sceneFromUrl, sceneSession } from './game/scenes';
import { startCounts, track } from './game/analytics';
import { registerServiceWorker } from './pwa/register';
import { CLOUD_LIVE, Cloud, cloudCopy } from './game/save/cloud';
import { createCloudControls, type CloudControls } from './ui/cloud';
import { createStudioControls } from './ui/studio';
import { ON_ITCH } from './game/onItch';
import { keepStamp } from './game/passport';
import { startSupporter } from './game/supporter';
import { clearDone, dueGuide, guideStops, guideWaits, showGuide } from './game/guide';
import { loadTipMemory, saveTipMemory, updateTips } from './game/tips';
import { acknowledge, ackFor, syncAck } from './game/alarmack';
import { createExplainers } from './game/explainers';
import { setTextSize } from './ui/layout';
import { createScreen, type PauseExtras } from './ui/screen';
import { lookOf, showLook, shownRigName, type RigLook } from './game/rigLook';
import { createMenuBackdrop, createTitleScreen, newsSince, type TitleView } from './ui/title';
import { startTier } from './render/tiers';
import { wellName } from './game/wellname';
import { createSound, playSilenced, SILENT, type Bus } from './audio/synth';
import { createHaptics } from './audio/haptics';
import { quietGestures } from './ui/gestures';
import { showTrouble, watchFrames } from './ui/trouble';
import { wellIsQuiet, type MusicScene, type Stinger } from './audio/music';
import type { MusicInput } from './audio/musicplayer';
import { stoppedWork } from './sim/crew';
import { wellById } from './sim/data';
import type { Stage } from './render/stage';
import { B, keyCommand, padCommands, type Command, type PadReading } from './ui/controls';
import { goBack, topLayer } from './ui/layer';
import { createPadMenu } from './ui/padmenu';
import { toggleFullScreen } from './ui/fullscreen';
import controlsTuning from './data/tuning/controls.json';
import hapticsTuning from './data/tuning/haptics.json';
import type { PlanChoices } from './sim/plan';

/** Longest real time one frame may cover, s (a slow frame doesn't skip a kick). */
const MAX_FRAME_S = 0.25;
/** How long the time control says why Skip stopped, real seconds. */
const SKIP_WHY_S = 10;
/** Autosave every this many real seconds while playing. */
const AUTOSAVE_S = 5;

/** Changes at each connection and each lamp change: the moments a save slot is written. */
function momentKey(tour: TourState): string {
  return `${tour.mode}|${Object.values(lamps(tour)).join(',')}`;
}

/** True once a well is handed over or lost. */
function ended(tour: TourState): boolean {
  return tour.mode === 'done' || tour.mode === 'lost';
}

/** A copy of the tour as it is now (a slot write may finish a moment later, after the tour has moved on). */
function snapshot(session: Session): SaveData {
  return structuredClone(toSave(session));
}

/** False on a test scene: nothing is counted. */
let counting = true;

/** A play-count note (src/game/analytics.ts), unless this is a test scene. */
function count(name: string, props: Record<string, unknown>): void {
  if (counting) track(name, props);
}

/** The play-count note for a tour handed over: plain numbers about how it went. */
function noteFinished(session: Session): void {
  const { tour } = session;
  count('tour_finished', {
    hours: Math.round((tour.seconds / 3600) * 10) / 10,
    shut_ins: tour.stats.shutIns,
    max_gain_bbl: Math.round(tour.stats.maxGainBbl * 10) / 10,
    speed: session.settings.speed,
    units: session.settings.units,
  });
}

async function boot(): Promise<void> {
  // ?scene=kill and friends (src/game/scenes.ts): a set moment for testing,
  // never saved and never counted.
  const scene = sceneFromUrl(location.search);
  counting = scene === null;
  if (counting) startCounts();
  // Saves from when the game was called Doghouse come over first, once
  // (src/game/save/moved.ts): the first visit may wait a few seconds for the
  // old address to hand them over.
  if (!scene) await moveSavesIn();
  // The save slots open in the background; a scene never touches them.
  const storeReady: Promise<SlotStore | null> = scene ? Promise.resolve(null) : openSlotStore();
  let store: SlotStore | null = null;
  let slot: SlotNo = activeSlot();
  let session: Session;
  /** A stored tour that wouldn't open waits to one side: the start screen and Saves say so. */
  let aside = false;
  /** One put aside earlier that opens again, but waits: another tour or career has been going since. The Saves page can bring it back. */
  let waiting: SaveData | null = null;
  if (scene) session = sceneSession(scene, loadSettings());
  else {
    // The working copy in localStorage is the newest. Only without one (a
    // first visit, or a browser that kept IndexedDB but not localStorage)
    // does the boot wait for the slot.
    // Each has its trial run first (src/ui/trial.ts): one that wouldn't run
    // is put aside, never written over, and the game starts without it.
    let working = loadWorkingSave();
    if (working && !opens(working)) {
      setWorkingAside();
      working = null;
    }
    const record = working ? null : await (await storeReady)?.get(slot);
    const slotOpens = record !== null && record !== undefined && opens(record.save);
    if (record && !slotOpens) putAside('tour', JSON.stringify(record.save));
    let save = working ?? (slotOpens ? record.save : null);
    // A tour put aside before an update that can open it comes back, if nothing has been played since.
    const back = comeBack();
    if (back && opens(back)) {
      if (save && worthKeeping(save)) waiting = back;
      else {
        save = back;
        dropAside('tour');
      }
    }
    // One that still won't open is said only until the player has a tour going again.
    aside = waiting !== null || (readAside('tour') !== null && !(save && worthKeeping(save)));
    session = save ? sessionFromSave(save, loadSettings()) : newTour(loadSettings());
  }
  // A resumed tour starts paused, so the player isn't dropped into it mid-kick.
  let paused = !scene && session.tour.seconds > 0;
  const resumed = paused;
  // A tour already handed over when the page loads was noted then, not now.
  let finishNoted = session.tour.mode === 'done';
  // A daily tour finished when the page loads was scored then, not now.
  let dailyNoted = ended(session.tour);
  // game_started goes once a visit: the first time a tour actually runs.
  let started = false;
  function noteStarted(how: string): void {
    if (started) return;
    started = true;
    count('game_started', { how, first: !resumed });
  }

  // Set when another tab has saved this tour since this one last did.
  let elsewhere = false;
  let lastMoment = momentKey(session.tour);

  /** Writes the tour into its save slot (in the background). */
  /** After a fleet change that went through: save it and redraw the career screen. Passes the refusal on. */
  function fleetChange<R extends string>(refusal: R | null): R | null {
    if (!refusal) {
      saveSession(session);
      storeSlot();
      screen.showCareer(careerOpen, careerChange);
    }
    return refusal;
  }

  function storeSlot(): void {
    // A daily tour never goes in a slot: the slot keeps the tour the player left.
    if (!store || session.scene || elsewhere || isDaily()) return;
    void store.put({ slot, savedAt: Date.now(), save: snapshot(session) });
    // Cloud backup (if switched on) sends every slot once the tour is paused.
    cloud.soon();
    // Once there's a tour worth keeping, ask the browser to keep our storage (once a visit).
    if (worthKeeping(toSave(session))) void keepStorage();
  }
  // The other slots' tours as last read, so a backup file can be made the
  // moment it's tapped (the share sheet needs the tap, and a database read
  // in between can lose it).
  let otherSlots: SlotRecord[] = [];
  /** The player's own tour: the one waiting during a daily tour or a Kill school run, otherwise the one on screen. */
  function ownSave(): SaveData | null {
    const save = school?.home ?? toSave(session);
    return dailyDateOf(save.tour.wellId) === null ? save : keptSave(HOME_KEY);
  }
  /** Every slot's tour: the others as stored, the one being played as it is now. */
  function allSlots(): SlotRecord[] {
    const mine = ownSave();
    const current: SlotRecord[] = mine ? [{ slot, savedAt: Date.now(), save: mine }] : [];
    return [...otherSlots, ...current].sort((a, b) => a.slot - b.slot);
  }
  /** Reads the slots and shows them, and the Backups group, on the pause card. */
  async function refreshSlots(): Promise<void> {
    if (session.scene) return;
    otherSlots = store ? (await store.list()).filter((r) => r.slot !== slot) : [];
    const now = Date.now();
    if (store && store.kind !== 'none') screen.showSlots(allSlots(), slot, now);
    const last = lastBackupAt();
    // A cloud copy counts as a backup too.
    const backed = cloud.state.on ? Math.max(last ?? 0, cloud.state.last) || null : last;
    const worth = allSlots().some((r) => worthReminder(r.save.career));
    screen.showBackup({ last, kept: await storageKept(), due: backupReminderDue(worth, backed, now, appleMayClear()), now });
  }
  /** Replaces the tour being played (a slot, a code or a backup), paused. */
  function replaceTour(next: Session): void {
    session = next;
    sound.reset();
    haptics.reset();
    paused = true;
    finishNoted = session.tour.mode === 'done';
    dailyNoted = ended(session.tour);
    lastMoment = momentKey(session.tour);
    saveSession(session);
    storeSlot();
    mount();
  }
  /**
   * Brings back a tour put aside earlier: into an empty slot, or, with none
   * empty, in place of the tour being played, which is put aside instead.
   */
  async function bringBack(controls: HTMLElement): Promise<void> {
    if (!waiting || session.scene || elsewhere) return;
    if (isDaily()) return screen.slotNote(t('daily.slotsWait'));
    const back = waiting;
    const filled = store ? (await store.list()).map((r) => r.slot) : [...SLOT_NUMBERS];
    const empty = SLOT_NUMBERS.find((n) => n !== slot && !filled.includes(n));
    if (store && empty) {
      if (!(await store.put({ slot: empty, savedAt: Date.now(), save: back }))) return screen.slotNote(t('slots.switchFailed'));
      dropAside('tour');
      waiting = null;
      aside = false;
      controls.hidden = true;
      await refreshSlots();
      return screen.slotNote(t('slots.asideBack', { n: empty }));
    }
    const mine = snapshot(session);
    if (!putAside('tour', JSON.stringify(mine))) return screen.slotNote(t('slots.switchFailed'));
    waiting = mine;
    replaceTour(sessionFromSave(back, session.settings));
  }
  function pause(): void {
    paused = true;
    // The Longlight Passport's stamp (src/game/passport.ts), from the career.
    if (!session.scene) keepStamp(session.career);
    saveSession(session);
    storeSlot();
    void refreshSlots();
  }

  // Cloud backup (src/game/save/cloud.ts): off until switched on. The copy is
  // every slot, only from the tab that holds the tour, and only once there's
  // a tour worth keeping; it waits while the clock runs.
  let cloudControls: CloudControls | null = null;
  // One for every screen: it listens for the Supporter answer as long as the page is open.
  const studio = createStudioControls(() => session);
  const cloud = new Cloud({
    copy: async () => {
      if (session.scene || elsewhere) return null;
      const all = allSlots();
      if (!all.some((r) => worthKeeping(r.save))) return null;
      return cloudCopy(all.map((r) => ({ slot: r.slot, code: encodeSaveCode(r.save) })));
    },
    busy: () => !paused,
    changed: () => {
      cloudControls?.sync();
      if (title.shown) title.show(titleView());
    },
    restoreOnly: ON_ITCH,
  });

  const sound = createSound();
  // No long-press menus or picture drags on phones (src/ui/gestures.ts).
  quietGestures();
  // The phone buzz on alarms (src/audio/haptics.ts): Android browsers only.
  const haptics = createHaptics();
  /** When a fader or a button last clicked (softClick). */
  let lastDetent = -Infinity;
  /** The panel's soft click; true when it was due (a fast drag clicks at most every tickGapMs). */
  const softClick = (): boolean => {
    const now = performance.now();
    if (now - lastDetent < controlsTuning.fader.tickGapMs) return false;
    lastDetent = now;
    sound.detent();
    return true;
  };
  // Every button answers a tap with the same click, in the menus and the cab.
  document.addEventListener('click', (e) => {
    if (e.target instanceof Element && e.target.closest('button, summary')) softClick();
  });
  // "How it really works" (src/game/explainers.ts): which hazards the player
  // has met, for a card on the report the first time. Kept per player, not
  // in the save; private mode can block localStorage outright.
  // The player's own records (not the save): localStorage, or null where
  // private mode blocks it outright.
  const playerStorage = (): Storage | null => {
    try {
      return localStorage;
    } catch {
      return null;
    }
  };
  const explainers = createExplainers(playerStorage);
  const app = document.getElementById('app') as HTMLElement;
  /** A tour is set up from the top (onRestart, onRetry, onStartOver): save it, and rebuild the screen so the faders take its starting positions. */
  function startedAgain(): void {
    sound.reset();
    haptics.reset();
    paused = false;
    finishNoted = false;
    lastMoment = momentKey(session.tour);
    if (!session.planning) noteStarted('again');
    saveSession(session);
    storeSlot();
    mount();
  }
  const hooks = {
    explainers: (s: Session) => explainers.cardsFor(s.tour, !!s.scene),
    ahead: (s: Session) => (careerWell() && s.career ? aheadLines(s.career, s.tour.wellId, careerChange?.promotedTo ?? null, formatter(s.settings.units)) : []),
    runs: (s: Session) => (s.scene ? [] : runLines(runsOn(playerStorage(), s.tour.wellId), runId(s.tour), formatter(s.settings.units))),
    onPause(p: boolean): void {
      if (p) return pause();
      paused = false;
      if (!session.planning) noteStarted('continue');
      saveSession(session);
    },
    nextTour(): NextTour {
      // On a daily tour, New tour goes back to the player's own tour (the
      // daily can't be started over: it waits, part-way, if unfinished).
      if (isDaily() && !session.scene) return 'myTour';
      // At Kill school it goes back to the list of kicks.
      if (school) return 'school';
      // A finished career well goes back to the job board, not to free play,
      // and so does a practice run of one.
      return (careerWell() && ended(session.tour)) || (session.tour.practice && session.career) ? 'jobs' : 'again';
    },
    onRestart(): void {
      const next = hooks.nextTour();
      if (next === 'myTour') return leaveDaily();
      if (next === 'school') return openSchool();
      if (next === 'jobs') {
        payCareer();
        openCareer(true, true);
        return;
      }
      // Free play keeps the career (it waits on the career screen).
      const career = session.career;
      session = { ...newTour(session.settings), career, ...(session.scene ? { scene: session.scene } : {}) };
      startedAgain();
    },
    onRetry(): void {
      if (!canRetry(session)) return;
      // A lost career well is paid in first (it already is, as it ended), then
      // comes back as a practice run on the same rock.
      if (careerWell()) payCareer();
      retryWell(session);
      startedAgain();
    },
    onStartOver(): void {
      // Kill school goes back to its own list instead (nextTour).
      if (school || !canStartOver(session)) return;
      startOver(session);
      startedAgain();
    },
    onSettings(): void {
      // An assist turned on or off reaches the tour at once (and marks it Assisted).
      setAssists(session.tour, session.settings.assists);
      saveSession(session);
    },
    onSoundPreview(bus: Bus): void {
      sound.preview(bus, session.settings.sound);
    },
    onDetent(): void {
      // A fader clicked into a new step: a soft click and, where the phone can
      // and the buzz is on, a tiny tick.
      if (softClick() && session.settings.haptics) haptics.tick(controlsTuning.fader.tickBuzzMs, performance.now());
    },
    onMoment(): void {
      sound.win();
      if (session.settings.haptics) haptics.tick(hapticsTuning.win, performance.now());
    },
    onSkipBlowout: () => stage?.skipBlowout(),
    onSkipMove: () => stage?.endMove(),
    onAck(): void {
      // Acknowledge the alarms: a soft click and a tick of the phone say it took.
      const tour = session.tour;
      if (tour.mode === 'done' || tour.mode === 'lost') return;
      if (!acknowledge(ackFor(tour), lamps(tour), tour)) return;
      softClick();
      if (session.settings.haptics) haptics.tick(controlsTuning.fader.tickBuzzMs, performance.now());
    },
    onGuideDone(by?: string): void {
      if (!session.guide?.showing) return;
      // The first kick: only Shut in carries on, so nobody drills through it.
      // A hands-on step waits for the fader itself (clearDone, in the frame).
      if (guideWaits(session.guide.showing) && !(session.guide.showing === 'gain' && by === 'shutIn')) return;
      session.guide.showing = null;
      saveSession(session);
    },
    onLoadSave(save: SaveData): void {
      leaveSchool();
      // A code loaded during a daily tour replaces the player's own tour:
      // the daily waits (if unfinished) and the left tour is let go. A code
      // that is itself a daily never replaces it: the player's own tour waits.
      const daily = dailyDateOf(save.tour.wellId) !== null;
      if (isDaily() && !session.scene) {
        keep(RUN_KEY, ended(session.tour) ? null : snapshot(session));
        if (!daily) keep(HOME_KEY, null);
      } else if (daily && !session.scene) keep(HOME_KEY, snapshot(session));
      // A loaded code replaces the tour, like starting a new one, but stays
      // paused so the player can look before carrying on. A test scene stays
      // a scene, so it still never writes the player's save.
      replaceTour({ ...sessionFromSave(save, session.settings), ...(session.scene ? { scene: session.scene } : {}) });
      screen.saveLoaded(session);
    },
    /** What Copy save code copies: the player's own tour, never a daily or a school kick. */
    ownSave: () => ownSave() ?? toSave(session),
    allSlots: () => allSlots(),
    onBackup(): Promise<FileResult> {
      const now = new Date();
      const codes = allSlots().map((r) => ({ slot: r.slot, code: encodeSaveCode(r.save) }));
      return saveBackupFile(backupText(codes, now), backupFileName(now));
    },
    async onRestore(saves: { slot: SlotNo; save: SaveData }[]): Promise<void> {
      if (session.scene || elsewhere) return;
      // Every other slot in the file goes into storage; the slot being
      // played (if the file has it) becomes the tour on screen.
      const now = Date.now();
      for (const s of saves) if (s.slot !== slot && store) await store.put({ slot: s.slot, savedAt: now, save: s.save });
      const mine = saves.find((s) => s.slot === slot);
      if (mine) replaceTour(sessionFromSave(mine.save, session.settings));
      else await refreshSlots();
      screen.backupRestored();
    },
    async onSlot(target: SlotNo): Promise<void> {
      if (!store || session.scene || elsewhere) return;
      if (isDaily()) {
        screen.slotNote(t('daily.slotsWait'));
        return;
      }
      // This tour goes into its own slot first; if that fails, nothing moves.
      const result = await switchSlot(store, { slot, save: snapshot(session) }, target, Date.now());
      if (!result.ok) {
        screen.slotNote(t('slots.switchFailed'));
        return;
      }
      if (result.save && !opens(result.save)) {
        screen.slotNote(t('slots.wontOpen'));
        return;
      }
      slot = target;
      setActiveSlot(target);
      // An empty slot starts a new tour on the Next well.
      replaceTour(result.save ? sessionFromSave(result.save, session.settings) : newTour(session.settings));
    },
    onReloadSave(): void {
      location.reload();
    },
    onMainMenu(): void {
      showTitle();
    },
    pauseExtras(holdButton: (id: string, onFire: () => void) => HTMLButtonElement): PauseExtras {
      if (session.scene) return {};
      const saves: HTMLElement[] = [];
      if (CLOUD_LIVE) {
        cloudControls = createCloudControls(cloud, () => session, allSlots, (saves) => void hooks.onRestore(saves), holdButton);
        saves.push(cloudControls.root);
      }
      const aside = waiting && createAsideControls(waiting, session.settings.units, () => aside && void bringBack(aside));
      return {
        ...(aside ? { aside } : {}),
        saves,
        daily: createDailyControls(() => session, { onPlay: playDaily, onLeave: leaveDaily }),
        about: [studio.root],
      };
    },
    onPhoto(back: () => void): void {
      // Photo mode (src/ui/photo.ts) takes the 3D window out of the cab while
      // it is open; it loads on first use so the first load stays small.
      const view = stage;
      // The start screen holds the 3D window while it shows (placeStage).
      if (!view || title.shown) return;
      void import('./ui/photo').then(({ openPhoto }) => {
        openPhoto({ stage: view, cab: cabOf, onClose: back, rigName: shownRigName() });
        count('photo_open', {});
      });
    },
    onCareer(open: boolean): void {
      // The career belongs to the player's own tour: leave the daily first.
      if (open) leaveSchool();
      if (open && isDaily() && !session.scene) leaveDaily();
      openCareer(open);
    },
    onCareerStart(): void {
      startCareer(session);
      saveSession(session);
      openCareer(true);
    },
    onTakeOffer(offer: Offer): void {
      // The offer's well on Sundog's rig, opening on the plan screen.
      takeOffer(session, offer);
      careerOpen = false;
      careerChange = null;
      sound.reset();
    haptics.reset();
      paused = false;
      finishNoted = false;
      lastMoment = momentKey(session.tour);
      saveSession(session);
      storeSlot();
      mount();
    },
    onBuyKit(id: UpgradeId, secondHand: boolean, uid: number): ShopRefusal | 'none' | 'busy' | null {
      const refusal = buyKitFor(session, id, secondHand, uid);
      if (!refusal) {
        saveSession(session);
        storeSlot();
        screen.showCareer(careerOpen, careerChange);
      }
      return refusal;
    },
    onBuyRig(rig: RigId): ShopRefusal | null {
      const refusal = buyRigFor(session, rig);
      if (!refusal) {
        saveSession(session);
        storeSlot();
        sound.event('newRig');
        screen.showCareer(careerOpen, careerChange);
      }
      return refusal;
    },
    onSendOffer(offer: Offer, uid: number): FleetRefusal | null {
      return fleetChange(sendOfferFor(session, offer, uid));
    },
    onBuyFleetRig(rig: RigId): FleetRefusal | null {
      const refusal = fleetChange(buyFleetRigFor(session, rig));
      if (!refusal) sound.event('newRig');
      return refusal;
    },
    onSellFleetRig(uid: number): FleetRefusal | null {
      return fleetChange(sellFleetRigFor(session, uid));
    },
    onSitIn(uid: number): FleetRefusal | null {
      return fleetChange(sitInFor(session, uid));
    },
    onTakeChair(): void {
      // A fleet rig's call-out: straight into the chair on its well (no plan screen).
      if (!takeChairFor(session)) return;
      careerOpen = false;
      careerChange = null;
      sound.reset();
      haptics.reset();
      paused = false;
      finishNoted = false;
      lastMoment = momentKey(session.tour);
      saveSession(session);
      storeSlot();
      mount();
    },
    onFinale(): void {
      openFinale();
    },
    onWaitBreakup(): void {
      const change = waitBreakupFor(session);
      if (!change) return;
      careerChange = change;
      saveSession(session);
      storeSlot();
      screen.showCareer(careerOpen, careerChange);
    },
    onLeaveCallout(): void {
      const change = leaveCalloutFor(session);
      if (!change) return;
      careerChange = change;
      saveSession(session);
      storeSlot();
      screen.showCareer(careerOpen, careerChange);
    },
    onBuildYard(): CompanyRefusal | 'none' | null {
      return fleetChange(buildYardFor(session));
    },
    onSponsor(id: SponsorId, keep: boolean): CompanyRefusal | 'none' | null {
      return fleetChange(sponsorFor(session, id, keep));
    },
    onRigLook(uid: number, look: RigLook): void {
      setRigLookFor(session, uid, look);
      saveSession(session);
      storeSlot();
      screen.showCareer(careerOpen, careerChange);
    },
    onHireCrew(index: number, uid: number): void {
      hireCrewFor(session, index, uid);
      saveSession(session);
      storeSlot();
      screen.showCareer(careerOpen, careerChange);
    },
    onQuitPad(): void {
      quitPadFor(session);
      saveSession(session);
      storeSlot();
      screen.showCareer(careerOpen, careerChange);
    },
    onPutBack(): void {
      if (!canPutBack(session)) return;
      careerChange = null;
      replaceTour(putBack(session));
      openCareer(true, true);
    },
    onSpud(choices: PlanChoices): void {
      spud(session, choices);
      // The last well may have ended on the Kill tab: with no kick yet it's an empty screen.
      if (session.settings.view === 'kill') session.settings.view = 'rig';
      sound.reset();
    haptics.reset();
      paused = false;
      lastMoment = momentKey(session.tour);
      noteStarted('spud');
      // The company man introduces himself on a footage or turnkey well (once the rig is in).
      contractStarts = careerWell() && session.tour.plan.contract !== 'daywork';
      saveSession(session);
      storeSlot();
      mount();
      // Rig move day: the rig moves in first, in 3D (src/game/rigmove.ts). The clock waits.
      const due = careerWell() || session.scene ? moveDue(session, session.scene ? [] : movesSeen(playerStorage())) : null;
      if (due) stage?.playMove(session.tour, due.kind, due.pad, () => due.kind === 'full' && !session.scene && rememberMove(playerStorage(), due.id));
    },
  };

  // The career (milestone 6): the career screen, and paying each career well
  // into it once it is handed over or lost. A well off the job board is a
  // career well; the guided, lesson and practice wells are free play.
  let careerOpen = false;
  /** The company man has yet to introduce himself on this well. */
  let contractStarts = false;
  /** What the last career well did, for the career screen to say. */
  let careerChange: CareerChange | null = null;
  /** The well that earned a promotion, for the report's stinger. */
  let promotedOn: TourState | null = null;
  function careerWell(): boolean {
    // A practice run (retryWell) is on the career's rig but pays nothing into it.
    return session.career !== null && !session.scene && !session.tour.practice && !WELL_CHOICES.includes(session.tour.wellId as WellChoice);
  }
  function openCareer(open: boolean, onJobs = false): void {
    careerOpen = open;
    screen.showCareer(open, careerChange, onJobs);
    if (open && session.career) sound.event('jobBoard', session.career.log.length);
    // The last legend well handed over: the finale plays once, over the career screen.
    if (open && session.career && !session.scene && finaleDue(session.career)) openFinale();
  }
  /**
   * The finale card (src/ui/finale.ts, loaded only when it opens), over
   * whatever is on screen. The whole finale for the career (and it counts as
   * seen once closed), or only the credits for the start screen's link.
   */
  let finaleOpen = false;
  function openFinale(creditsOnly = false, onClosed: () => void = () => {}): void {
    if (finaleOpen) return;
    finaleOpen = true;
    void import('./ui/finale').then(({ createFinale, gameCredits, finaleView }) => {
      const card = createFinale();
      app.append(card.root);
      const close = (): void => {
        card.root.remove();
        finaleOpen = false;
        onClosed();
      };
      const career = session.career;
      if (creditsOnly || !career) {
        card.showCredits(gameCredits(), close);
        return;
      }
      card.show(finaleView(career, career.legends, formatter(session.settings.units)), () => {
        if (session.career && !session.career.finaleSeen) {
          session.career = seeFinale(session.career);
          saveSession(session);
          storeSlot();
        }
        close();
        screen.showCareer(careerOpen, careerChange);
      });
    });
  }
  /** Pays a finished career well in (once), with the office's calls about it. */
  function payCareer(): void {
    const change = payCareerWell(session);
    if (!change) return;
    careerChange = change;
    if (change.promotedTo) promotedOn = session.tour;
    // The company man on how it went, then the office (each waits its turn).
    const verdict = buildReport(session.tour, settle(session.tour)).verdict;
    if (verdict === 'clean') sound.event('underPar');
    else if (verdict === 'writeUp') sound.event('writeUp');
    const last = change.well ?? change.career.log[change.career.log.length - 1];
    if (last && last.lostTime > 0) sound.event('lostTimeRecord');
    else if (change.promotedTo) sound.event('promotion');
    saveSession(session);
    storeSlot();
  }
  // --- The daily tour (milestone 12, docs/DAILY.md) ---------------------------
  // The player's own tour waits in HOME_KEY (and stays in its slot) while a
  // daily runs; an unfinished daily waits in RUN_KEY while they go back.
  function isDaily(): boolean {
    return dailyDateOf(session.tour.wellId) !== null;
  }
  /** A kept save, brought up to this version, or null if there's none that loads. */
  function keptSave(key: typeof HOME_KEY | typeof RUN_KEY): SaveData | null {
    const raw = loadKept(key);
    if (raw === null) return null;
    try {
      const save = migrate(raw);
      return opens(save) ? save : null;
    } catch {
      return null;
    }
  }
  /**
   * Into the tour. One part-way down its hole opens on the pause card, which
   * says where it was left, and the clock waits for Resume (Kelbo, 22 Dec
   * 2026). A new tour, a plan screen or a finished well opens straight up.
   */
  function carryOn(): void {
    paused = session.tour.seconds > 0 && !session.planning && !ended(session.tour);
    if (paused) screen.leftOff();
  }
  function playDaily(): void {
    if (session.scene || isDaily()) return;
    const today = dailyDate(new Date());
    keep(HOME_KEY, snapshot(session));
    // Today's run part-way through carries on; otherwise today's well, fresh.
    const run = keptSave(RUN_KEY);
    keep(RUN_KEY, null);
    const fresh = !run || dailyDateOf(run.tour.wellId) !== today;
    replaceTour(fresh ? dailyTour(session.settings, today) : sessionFromSave(run, session.settings));
    // Straight to the plan screen (a fresh daily) or the cab, like New tour; the clock waits on the plan screen.
    carryOn();
    if (fresh) count('daily_started', { weekend: [0, 6].includes(new Date(`${today}T12:00:00Z`).getUTCDay()) });
  }
  function leaveDaily(): void {
    if (!isDaily()) return;
    keep(RUN_KEY, ended(session.tour) ? null : snapshot(session));
    const home = keptSave(HOME_KEY);
    keep(HOME_KEY, null);
    replaceTour(home ? sessionFromSave(home, session.settings) : newTour(session.settings));
  }
  /** A daily tour handed over or lost: its score goes in the record (the day's first finish only). */
  function noteDaily(): void {
    const date = dailyDateOf(session.tour.wellId);
    if (!date || session.scene) return;
    const report = buildReport(session.tour, settle(session.tour));
    const score = dailyScore(report).total;
    const line = lineOf(report);
    saveRecord(
      addResult(loadRecord(), {
        date,
        template: getWell(session.tour.wellId).template ?? '',
        score,
        verdict: report.verdict,
        assisted: report.assisted,
        ...(line ? { line } : {}),
      }),
    );
    count('daily_finished', { verdict: report.verdict, score });
    void board.send();
  }

  // --- Kill school (src/game/school.ts) ----------------------------------------
  // A school run is never saved. The player's own tour waits here (and in its
  // slot and the working save, as it was) and comes back when they leave.
  let school: { id: SchoolId; seconds: number; home: SaveData; screen: Pick<Settings, 'view' | 'speed'> } | null = null;
  let schoolOpen = false;
  function openSchool(result: SchoolResult | null = null): void {
    pause();
    schoolOpen = true;
    app.inert = true;
    schoolCard.show(loadSchoolRecord(), result, session.settings.units);
  }
  function playSchool(id: SchoolId): void {
    const { view, speed } = session.settings;
    school = { id, seconds: 0, home: school?.home ?? snapshot(session), screen: school?.screen ?? { view, speed } };
    closeSchool();
    replaceTour(schoolSession(id, session.settings));
    paused = false;
  }
  function closeSchool(): void {
    if (!schoolOpen) return;
    schoolOpen = false;
    app.inert = false;
    schoolCard.hide();
  }
  /** Back to the player's own tour, paused. */
  function leaveSchool(): void {
    closeSchool();
    if (!school) return;
    const { home, screen: was } = school;
    school = null;
    replaceTour(sessionFromSave(home, { ...session.settings, ...was }));
  }
  /** Dead, lost or drilled past: the medal, once any blowout has played out. */
  function noteSchool(): void {
    if (!school || schoolOpen || stage?.holdingDone(session.tour)) return;
    const result = schoolResult(school.id, session.tour, school.seconds);
    if (!result) return;
    saveSchoolRecord(addRun(loadSchoolRecord(), result));
    openSchool(result);
  }
  const schoolCard = createSchoolCard({ onPlay: playSchool, onClose: () => showTitle() });
  document.body.append(schoolCard.root);

  let screen = createScreen(() => session, hooks);
  // The incident card (milestone 6) stops the clock while it shows. Only
  // incidents that happen while playing get a card, not ones in a loaded save.
  let incidentOpen = false;
  let incidentsSeen = session.tour.crew.incidents.length;
  // ?scene=incident: the card for the scene's incident, for the layout check.
  const sceneIncident = session.scene === 'incident' ? session.tour.crew.incidents.at(-1) : undefined;
  const sceneCard = sceneIncident ? incidentView(sceneIncident) : null;
  if (sceneCard) {
    incidentOpen = true;
    screen.showIncident(sceneCard, () => {
      incidentOpen = false;
    });
  }
  // ?scene=finale: the finale card (src/ui/finale.ts, loaded only when it
  // opens) for a made-up career, for the layout check.
  if (session.scene === 'finale') {
    void import('./ui/finale').then(({ createFinale, finaleView }) => {
      const card = createFinale();
      const { career, legends } = finaleSample();
      app.append(card.root);
      card.show(finaleView(career, legends, formatter(session.settings.units)), () => card.root.remove());
    });
  }
  let stage: Stage | null = null;
  /** The start screen's camera (src/render/titleShot.ts), loaded with the stage. */
  let titleShotOf: (typeof import('./render/titleShot'))['titleShot'] | null = null;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  /**
   * Where the 3D view is: drawing behind the start screen, a still behind a
   * menu card (the menu backdrop), in the cab window, or held by photo mode.
   */
  let stagePlace: 'title' | 'backdrop' | 'cab' | 'photo' = 'cab';
  /** Frames left to draw the menu backdrop's still before it stops (a resize draws it again). */
  let backdropFrames = 0;
  /** Seconds the start screen has been showing, for its camera's slow drift. */
  let titleSeconds = 0;
  /** How long the start screen waits for the 3D rig before showing its drawing, ms. */
  const ART_WAIT_MS = 5000;
  /** Frames the menu backdrop's still is drawn for. */
  const BACKDROP_FRAMES = 3;
  /**
   * The menu backdrop's live view: frames a second, and how long it holds
   * still after the player last touched or scrolled a card, ms. Drawing the
   * rig while a card scrolls made an iPhone's scrolling stick (Kelbo,
   * 20 Dec 2026), so it only moves while the card sits still.
   */
  const BACKDROP_FPS = 20;
  const BACKDROP_HOLD_MS = 800;
  // On a tall phone the career screen takes the whole height (style.css), so
  // there's no rig in view to bring to life.
  const tallPhone = window.matchMedia('(max-aspect-ratio: 3/4)');
  let touchedAt = -Infinity;
  const touched = (): void => {
    touchedAt = performance.now();
  };
  // Scroll doesn't bubble: catch it on the way down from any card.
  for (const type of ['scroll', 'touchstart', 'wheel', 'pointerdown']) document.addEventListener(type, touched, { capture: true, passive: true });
  const cabOf = (): HTMLElement => screen.root.querySelector('.cab') as HTMLElement;
  function mount(): void {
    screen = createScreen(() => session, hooks);
    screen.showCareer(careerOpen, careerChange);
    incidentOpen = false;
    incidentsSeen = session.tour.crew.incidents.length;
    screen.setElsewhere(elsewhere);
    app.replaceChildren(screen.root);
    // (While the start screen shows, the 3D view stays on it; a menu backdrop
    // takes it back on the next frame.)
    if (stagePlace !== 'title') {
      stage?.attach(cabOf());
      stagePlace = 'cab';
    }
    void refreshSlots();
  }
  app.classList.remove('boot');
  app.replaceChildren(screen.root);

  // --- The start screen (src/ui/title.ts) ---------------------------------------
  // Every visit opens on it (a test scene goes straight in). The tour waits
  // underneath, paused, and the pause card stays out of sight until a menu
  // choice needs it.
  const title = createTitleScreen({
    onContinue() {
      hideTitle();
      carryOn();
      noteStarted(hasProgress(session.tour.seconds) ? 'resume' : 'new');
    },
    onCareer() {
      hideTitle();
      hooks.onCareer(true);
    },
    onDaily() {
      hideTitle();
      // Left on yesterday's daily: the button means today's.
      if (isDaily() && dailyDateOf(session.tour.wellId) !== dailyDate(new Date())) leaveDaily();
      if (isDaily()) carryOn();
      else playDaily();
    },
    onSchool() {
      hideTitle();
      openSchool();
    },
    onSaves() {
      hideTitle();
      screen.openPage('saves', showTitle);
      if (aside && !waiting) screen.slotNote(t('slots.setAside'));
    },
    onSettings() {
      hideTitle();
      screen.openPage('settings', showTitle);
    },
    onHelp() {
      hideTitle();
      screen.openPage('help', showTitle);
    },
    onCredits() {
      hideTitle();
      openFinale(true, showTitle);
    },
    onNewsSeen() {
      newsSeenNow();
    },
  });
  document.body.append(title.root);
  // The rig behind the pause card and between wells (menu flair, Mix A and C).
  const backdrop = createMenuBackdrop();
  document.body.append(backdrop.root);
  window.addEventListener('resize', () => {
    if (stagePlace === 'backdrop') backdropFrames = BACKDROP_FRAMES;
  });
  // What's new (src/ui/title.ts newsSince): the version the player last saw
  // the note for, kept per player (not in the save).
  const NEWS_KEY = 'flarestack.news.v1';
  const newsSeenNow = (): void => {
    try {
      playerStorage()?.setItem(NEWS_KEY, __APP_VERSION__);
    } catch {
      // Storage full: the note shows again next visit.
    }
  };
  /** The note to show, if any. A brand-new player has nothing to catch up on: their first visit marks this version seen. */
  function newsFor(fresh: boolean): ReturnType<typeof newsSince> {
    if (session.scene) return null;
    const seen = playerStorage()?.getItem(NEWS_KEY) ?? null;
    if (fresh && seen === null) {
      newsSeenNow();
      return null;
    }
    return newsSince(seen, __APP_VERSION__);
  }
  /** What the start screen's menu says, from the tour and career as they are. */
  function titleView(): TitleView {
    const fresh = session.tour.seconds === 0 && session.career === null;
    const fmt = formatter(session.settings.units);
    const well = getWell(session.tour.wellId);
    const career = session.career;
    return {
      fresh,
      continueDetail: fresh
        ? t('title.firstDetail')
        : t('title.continueDetail', { well: wellName(well), depth: `${fmt.depth.value(session.tour.holeDepthFt)} ${fmt.depth.unit}` }),
      careerDetail: career
        ? t(career.log.length === 1 ? 'title.careerWellsOne' : 'title.careerWells', { rank: tDynamic(`career.rank.${career.rank}`), n: career.log.length })
        : t('title.careerNew'),
      daily: !session.scene,
      dailyDetail: dailyDetail(),
      savesDetail: aside ? t('slots.setAsideShort') : cloud.error === 'newer' ? t('cloud.newer.short') : t('slots.slot', { n: slot }),
      news: newsFor(fresh),
    };
  }
  /** Today's daily as it stands: played, part-way (being played, or waiting), or not yet. */
  function dailyDetail(): string {
    const today = dailyDate(new Date());
    const playing = dailyDateOf(session.tour.wellId) === today && session.tour.seconds > 0 && !ended(session.tour);
    return dailyLine(loadRecord(), today, playing || runWaiting(today));
  }
  // Left open past midnight, the start screen moves on to the new day.
  window.setInterval(() => {
    if (title.shown) title.show(titleView());
  }, 30_000);
  function showTitle(): void {
    leaveSchool();
    pause();
    careerOpen = false;
    screen.showCareer(false, careerChange);
    screen.closePages();
    app.inert = true;
    title.show(titleView());
  }
  function hideTitle(): void {
    title.hide();
    app.inert = false;
  }
  /**
   * Moves the 3D view between the start screen (a camera out on the lease at
   * dusk), the menu backdrop (one still frame of the rig, at the tour's own
   * hour and weather, behind the pause card, a well report or the career
   * screen) and the cab window (the driller's seat). On Flat graphics or a
   * phone without 3D nothing draws and both keep the drawing.
   */
  function placeStage(dt: number): void {
    if (!stage || !titleShotOf) return;
    const want: typeof stagePlace = document.querySelector('.photo')
      ? 'photo'
      : title.shown
        ? 'title'
        : document.querySelector('.overlay--backdrop:not([hidden])')
          ? 'backdrop'
          : 'cab';
    if (want !== stagePlace) {
      // Photo mode moves the view itself, and hands it back to the cab.
      const from = stagePlace;
      stagePlace = want;
      titleSeconds = 0;
      if (want === 'title') stage.attach(title.sceneHost);
      else if (want === 'backdrop') {
        stage.attach(backdrop.sceneHost);
        backdropFrames = BACKDROP_FRAMES;
      } else if (want === 'cab') {
        stage.setShot(null);
        if (from !== 'photo') stage.attach(cabOf());
      }
    }
    if (want === 'title') {
      titleSeconds += dt;
      const aspect = window.innerWidth / Math.max(1, window.innerHeight);
      stage.setShot(titleShotOf(session.tour, aspect, titleSeconds, reduceMotion.matches));
    } else if (want === 'backdrop') {
      // Framed for the backdrop's own shape (a band across a tall phone), at
      // the tour's own hour and weather (no dusk).
      const host = backdrop.sceneHost;
      const aspect = host.clientWidth / Math.max(1, host.clientHeight);
      const hidden = tallPhone.matches && document.querySelector('.overlay--backdrop.career:not([hidden])') !== null;
      if (!reduceMotion.matches && !hidden && performance.now() - touchedAt > BACKDROP_HOLD_MS) {
        // Alive: the flare flickers, the clouds drift and the camera swings
        // slowly, at a few frames a second.
        titleSeconds += dt;
        const { hour: _dusk, ...shot } = titleShotOf(session.tour, aspect, titleSeconds, false);
        stage.setShot({ ...shot, fps: BACKDROP_FPS });
        backdropFrames = 0;
      } else if (backdropFrames > 0) {
        // Reduced motion, or a card being scrolled: a few frames (the canvas
        // takes its new size on the first), then no shot, and the last frame
        // stays showing.
        backdropFrames--;
        const { hour: _dusk, ...shot } = titleShotOf(session.tour, aspect, titleSeconds, reduceMotion.matches);
        stage.setShot(backdropFrames > 0 ? shot : null);
      } else stage.setShot(null);
    }
  }
  if (!scene) {
    paused = true;
    app.inert = true;
    title.show(titleView());
  }
  // On a phone that will draw the live 3D rig, the start screen opens on its
  // plain night sky (or a still picture of the same view) rather than the drawing, so the drawing doesn't flash up
  // for a second or two and then swap for the 3D rig on every refresh
  // (Kelbo, 20 Dec 2026). If the 3D view hasn't drawn after a few seconds
  // (no WebGL, graphics lost), the drawing comes back (style.css, "Start
  // screen: waiting for 3D").
  if (startTier(session.settings.graphics, new URLSearchParams(location.search).get('gfx'), Date.now()).tier !== 'flat' && 'WebGL2RenderingContext' in window) {
    title.root.dataset.art = 'wait';
    // The still shows the first tour's scene, a single on the winter prairie,
    // so only a player who will see that gets it: anyone else (a triple in
    // July, a jackup) keeps the plain sky. With it up, the drawing never needs
    // to come back, however slow the download.
    const well = getWell(session.tour.wellId);
    const still = well.rig === 'single' && (well.start.month >= 11 || well.start.month <= 3) ? title.showStill() : Promise.resolve(false);
    window.setTimeout(() => {
      void still.then((up) => {
        if (!up && title.sceneHost.dataset.gfx !== '3d') delete title.root.dataset.art;
      });
    }, ART_WAIT_MS);
  }
  count('game_ready', { load_s: Math.round(performance.now() / 100) / 10, resumed });
  // Offline play and the New version bar (src/pwa/), on the built game only.
  registerServiceWorker();
  // Longlight Supporter: a yes or no from the account service (src/game/supporter.ts).
  if (!scene) startSupporter();
  // The daily tour's leaderboard: a score finished offline goes up (src/game/board.ts).
  if (!scene) board.start();
  if (!paused && !session.planning && !title.shown) noteStarted('new');

  // Pause the moment the page is hidden, and save.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') pause();
  });
  window.addEventListener('pagehide', () => saveSession(session));

  // Another tab or window saved the tour (the storage event only fires in
  // the other tabs): stop saving here, so this older copy never lands on top.
  window.addEventListener('storage', (e) => {
    if (session.scene || (e.key !== TOUR_KEY && e.key !== ACTIVE_SLOT_KEY)) return;
    elsewhere = true;
    holdSaves(true);
    paused = true;
    screen.setElsewhere(true);
  });
  // The pause card says so, but the start screen, the career screen and a
  // finished well's report cover it, and what's done there would be lost:
  // the next tap loads the newer save instead.
  document.addEventListener(
    'click',
    (e) => {
      if (!elsewhere || !(title.shown || careerOpen || ended(session.tour))) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      location.reload();
    },
    true,
  );

  // Once the slots open: a save from before slots becomes slot 1's tour.
  void storeReady.then(async (opened) => {
    store = opened;
    // A daily tour with no tour kept for later (storage was full): the slot still has the player's own.
    if (store && isDaily() && !keptSave(HOME_KEY)) {
      const own = await store.get(slot);
      if (own && opens(own.save) && isDaily()) keep(HOME_KEY, own.save);
    }
    storeSlot();
    void refreshSlots();
  });

  // What the player has shown they know of the toolpush's tips (player-wide,
  // not the save). Private mode can block localStorage outright.
  const safeStorage = (): Storage | null => {
    try {
      return localStorage;
    } catch {
      return null;
    }
  };
  const tipMemory = loadTipMemory(safeStorage());

  // --- Keyboard and gamepad (milestone 9, src/ui/controls.ts) ------------------
  // Commands only reach the cab while it is in play. Pause (P, Esc, the
  // gamepad's Menu) opens the pause card, or takes the card that's up away.
  function run(c: Command): void {
    if (c.kind === 'fullScreen') return toggleFullScreen();
    // Letting go always counts, so a hold can't finish behind a card.
    if (c.kind === 'mute' || (c.kind === 'hold' && !c.down)) return screen.command(c);
    if (c.kind === 'pause' && (goBack() || title.shown || incidentOpen)) return;
    if (title.shown) return;
    if (c.kind === 'pause') return screen.command(c);
    if (paused || session.planning || incidentOpen || careerOpen || stage?.moving) return;
    if (c.kind === 'look') stage?.look(c.yawDeg, c.pitchDeg);
    else screen.command(c);
  }
  /** Keys typed into a box, or meant for the focused control or the kill sheet, stay theirs. */
  function keyIsTheirs(e: KeyboardEvent): boolean {
    // (defaultPrevented: a slider or the photo's camera has used this press already.)
    if (e.ctrlKey || e.metaKey || e.altKey || e.defaultPrevented) return true;
    const target = e.target instanceof Element ? e.target : null;
    if (target?.closest('input, textarea, select, [contenteditable="true"], .kill-sheet')) return true;
    // Space presses a focused button or steps a focused slider, as browsers do.
    return e.code === 'Space' && !!target?.closest('button, [role="slider"]');
  }
  for (const type of ['keydown', 'keyup'] as const) {
    window.addEventListener(type, (e) => {
      if (keyIsTheirs(e)) return;
      const c = keyCommand(e.code, type === 'keydown', e.repeat, session.settings.keys);
      if (!c) return;
      e.preventDefault();
      run(c);
    });
  }
  // Gamepads are read each frame (the browser has no events for sticks).
  let padBefore: PadReading | null = null;
  let padUsed = false;
  const padMenu = createPadMenu();
  function readPad(dt: number): void {
    const pads = typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : [];
    const pad = [...pads].find((p) => p && p.connected && p.mapping === 'standard') ?? null;
    if (!pad) {
      padBefore = null;
      return;
    }
    const now: PadReading = { axes: [...pad.axes], buttons: pad.buttons.map((b) => ({ pressed: b.pressed, value: b.value })) };
    const pressed = now.buttons.some((b, i) => b.pressed && !padBefore?.buttons[i]?.pressed);
    // Only looked up once the pad is in use: it asks the browser what's on top.
    padUsed ||= pressed;
    const layer = padUsed && (paused || title.shown || session.planning || incidentOpen || careerOpen || ended(session.tour)) ? topLayer() : null;
    if (!layer) {
      padMenu.release();
      for (const c of padCommands(now, padBefore, dt, controlsTuning)) run(c);
    } else {
      if (now.buttons[B.menu]?.pressed && !padBefore?.buttons[B.menu]?.pressed) run({ kind: 'pause' });
      else padMenu.frame(layer, now, padBefore, dt);
    }
    padBefore = now;
  }
  // A gamepad that drops out (flat battery) mid-well: the clock waits.
  window.addEventListener('gamepaddisconnected', () => {
    if (padUsed && !paused && !title.shown) pause();
  });
  // A tap, a click or a key takes the gamepad's ring away (src/ui/padmenu.ts).
  for (const type of ['pointerdown', 'keydown'] as const) window.addEventListener(type, (e) => e.isTrusted && delete document.documentElement.dataset.pad, { capture: true, passive: true });

  // --- Region music (milestone 11, docs/MUSIC.md) -----------------------------
  // The rules live in src/audio/music.ts; this only says where the player is.
  /** The well whose report a stinger last looked at, and whether its report was up. */
  let musicTour: TourState | null = null;
  let reportWasUp = false;
  function musicInput(dt: number): MusicInput {
    const tour = session.tour;
    const ended = tour.mode === 'done' || tour.mode === 'lost';
    const reportUp = ended && !(stage?.holdingDone(tour) ?? false);
    // A stinger plays once as a well's report opens; a save that loads
    // already finished gets none.
    if (musicTour !== tour) {
      musicTour = tour;
      reportWasUp = reportUp;
    }
    let stinger: Stinger | null = null;
    if (reportUp && !reportWasUp) stinger = tour.mode === 'lost' ? 'lost' : promotedOn === tour ? 'promotion' : 'handedOver';
    reportWasUp = reportUp;
    // Off the rig floor: the career screen is the menu; the plan screen and
    // the report belong to the well's region. The rest is the cab, the
    // blowout scene included (no music there).
    const scene: MusicScene = careerOpen || title.shown ? 'menu' : session.planning || reportUp || stage?.moving ? 'region' : 'cab';
    const inCab = scene === 'cab';
    // In the cab the calm only counts while the clock runs.
    const clockStill = paused || guideStops(session.guide) || incidentOpen;
    const quiet = !inCab || wellIsQuiet({ lamps: lamps(tour), mode: tour.mode, stopWork: stoppedWork(tour), lost: tour.mode === 'lost', killing: tour.kill !== null });
    return { scene, regionId: wellById(tour.wellId)?.region ?? null, quiet, dt: inCab && clockStill ? 0 : dt, stinger };
  }

  let last = performance.now();
  let sinceSave = 0;
  // The last finished tour written to the well history (src/game/report.ts).
  let runNoted = '';
  /** What the sound's crew voices were last worked out from (see the frame below). */
  let voicesFrom: { career: unknown; tour: unknown } = { career: undefined, tour: undefined };

  // Keep the screen awake while a well runs (Settings, Display), through the
  // browser's Screen Wake Lock where there is one. The browser lets go by
  // itself when the tab is hidden; this asks again once it's back.
  let wakeLock: WakeLockSentinel | null = null;
  let askingWake = false;
  // A refusal isn't asked again every frame: only after the next pause or menu.
  let wakeRefused = false;
  function keepAwake(want: boolean): void {
    if (!want) wakeRefused = false;
    if (want && !wakeLock && !askingWake && !wakeRefused && 'wakeLock' in navigator && document.visibilityState === 'visible') {
      askingWake = true;
      navigator.wakeLock
        .request('screen')
        .then((lock) => {
          wakeLock = lock;
          lock.addEventListener('release', () => {
            if (wakeLock === lock) wakeLock = null;
          });
        })
        .catch(() => {
          // Refused (low battery, a browser policy): the screen dims as usual.
          wakeRefused = true;
        })
        .finally(() => {
          askingWake = false;
        });
    } else if (!want && wakeLock) {
      void wakeLock.release();
      wakeLock = null;
    }
  }
  // Where the running skip started (the speed switch's Skip), or null.
  let skipFrom: SkipMark | null = null;
  // The rig's name and paint in the 3D window (src/game/rigLook.ts) follow
  // the career: the look of the rig being drilled (a call-out's fleet rig
  // while in its chair), or the stock look off the career.
  let lookShown = '';
  function followLook(): void {
    const career = careerWell() ? session.career : null;
    const uid = career ? (session.tour.chair?.uid ?? career.rigUid) : 0;
    const look = career ? lookOf(career.looks, uid) : null;
    const key = look ? `${uid}:${look.name}:${Object.values(look.paint).join(',')}` : '';
    if (key === lookShown) return;
    lookShown = key;
    showLook(look, uid || 1);
  }

  const frame = watchFrames(drawFrame, () => showTrouble(false));
  function drawFrame(now: number): void {
    // Asked for first: one bad frame must not stop the ones after it.
    requestAnimationFrame(frame);
    const dt = Math.min(MAX_FRAME_S, Math.max(0, (now - last) / 1000));
    last = now;
    followLook();
    readPad(dt);
    // The guide card stops the clock while it shows, except a hands-on step.
    // The clock stands still on the plan screen too, until spud, and while the rig moves in.
    const moving = stage?.moving ?? null;
    if (contractStarts && !moving && !paused) {
      contractStarts = false;
      sound.event('contractStart');
    }
    if (!paused && !session.planning && !moving && !guideStops(session.guide) && !incidentOpen && !careerOpen) {
      if (session.settings.speed !== 'skip') skipFrom = null;
      else skipFrom ??= skipMark(session.tour);
      const modeBefore = session.tour.mode;
      // What the driller has acknowledged (src/game/alarmack.ts) stops slowing the clock.
      const acked = ackFor(session.tour);
      advance(session.tour, inputsFrom(session), dt, session.settings.speed, acked);
      if (school) school.seconds += dt;
      syncAck(acked, lamps(session.tour), session.tour);
      // Auto-slow (Settings, Game): back to played speed as the crew starts a connection, trip or casing run.
      if (session.settings.autoSlow && autoSlowDrops(modeBefore, session.tour, session.settings.speed)) session.settings.speed = 'normal';
      explainers.watch(session.tour);
      // A career well handed over or lost is paid into the career at once.
      if (careerWell() && (session.tour.mode === 'done' || session.tour.mode === 'lost')) payCareer();
      if (!dailyNoted && ended(session.tour) && isDaily()) {
        dailyNoted = true;
        noteDaily();
      }
      // Someone hurt: the card says what happened and why, and the clock
      // waits until the player carries on. The worst new incident gets it.
      const incidents = session.tour.crew.incidents;
      if (incidents.length > incidentsSeen) {
        const fresh = incidents.slice(incidentsSeen);
        incidentsSeen = incidents.length;
        const worst = fresh.find((i) => i.kind === 'lostTime') ?? fresh.find((i) => i.kind === 'recordable');
        const view = worst && !session.scene ? incidentView(worst) : null;
        if (view) {
          incidentOpen = true;
          saveSession(session);
          screen.showIncident(view, () => {
            incidentOpen = false;
          });
        }
      }
      // Steady fast mode (an assist): a warning sign turns fast mode off,
      // and it stays off until the player turns it on again.
      if (steadyFastDrops(session.tour, session.settings.speed, ackFor(session.tour))) session.settings.speed = 'normal';
      // Skip hands the clock back at the first sign of anything (clock.ts
      // skipStop), and for an incident card. The time control says why for a while.
      if (session.skipStopped && ((session.skipStopped.leftS -= dt) <= 0 || session.settings.speed !== 'normal')) delete session.skipStopped;
      const stop = skipFrom && session.settings.speed === 'skip' ? skipStop(session.tour, skipFrom, ackFor(session.tour)) : null;
      if (stop) session.skipStopped = { stop, leftS: SKIP_WHY_S };
      if (stop || (skipFrom && incidentOpen)) session.settings.speed = 'normal';
      const chokeOpen = inputsFrom(session).chokeOpen;
      if (session.guide) clearDone(session.tour, session.guide, chokeOpen, brakeInCharge(session));
      const moment = session.guide && dueGuide(session.tour, session.guide, chokeOpen, brakeInCharge(session));
      if (session.guide && moment) {
        if (session.settings.speed === 'skip') session.settings.speed = 'normal';
        showGuide(session.guide, moment);
        saveSession(session);
      }
      if (session.tips && updateTips(session.tips, session.tour, tipMemory) && !session.scene) {
        saveTipMemory(safeStorage(), tipMemory);
      }
      if (session.tour.mode === 'done' && !finishNoted) {
        finishNoted = true;
        noteFinished(session);
        // Each teaching well is done once: Next well moves on from the guided
        // tour through the three lesson wells to the practice well (the pause
        // card's Next well can pick any of them again).
        const at = WELL_CHOICES.indexOf(session.tour.wellId as WellChoice);
        if (session.settings.well === session.tour.wellId && at >= 0 && at < WELL_CHOICES.length - 1) {
          session.settings.well = WELL_CHOICES[at + 1] as WellChoice;
        }
        saveSession(session);
      }
      // Each connection and lamp change also writes the save slot.
      const key = momentKey(session.tour);
      if (key !== lastMoment) {
        lastMoment = key;
        storeSlot();
      }
      sinceSave += dt;
      if (sinceSave >= AUTOSAVE_S) {
        sinceSave = 0;
        saveSession(session);
      }
    }
    noteSchool();
    const still = paused || !!session.planning;
    // A finished or lost well goes in the player's well history once, before its report shows.
    if (ended(session.tour) && !session.scene && runNoted !== runId(session.tour)) {
      runNoted = runId(session.tour);
      recordRun(playerStorage(), session.tour.wellId, runOf(session.tour, buildReport(session.tour, settle(session.tour)), new Date()));
    }
    keepAwake(session.settings.awake && !still && !careerOpen && !title.shown && !ended(session.tour));
    // Plain gauges (Settings, Display): style.css swaps the gauges' tints for plain ink.
    const gauges = session.settings.plainGauges ? 'plain' : 'own';
    if (document.documentElement.dataset.gauges !== gauges) document.documentElement.dataset.gauges = gauges;
    setTextSize(session.settings.textSize);
    // Gloves mode (Settings, Controls): style.css makes the faders bigger, with − / + buttons.
    const gloves = session.settings.gloves ? 'on' : 'off';
    if (document.documentElement.dataset.gloves !== gloves) document.documentElement.dataset.gloves = gloves;
    // Two taps in place of a hold (Settings, Controls): screen.ts asks for the second; a gamepad asks here.
    const taps = session.settings.twoTaps ? 'two' : 'hold';
    if (document.documentElement.dataset.taps !== taps) document.documentElement.dataset.taps = taps;
    // The crew's voices change only with the career (a hire, a quit, sitting in) or a new tour (a call-out).
    if (session.career !== voicesFrom.career || session.tour !== voicesFrom.tour) {
      voicesFrom = { career: session.career, tour: session.tour };
      sound.crew(crewVoicesFor(session));
    }
    // The machinery is shut down while the rig moves; the move has its own sounds (below).
    sound.update(session.tour, session.settings.muted ? SILENT : session.settings.sound, still || moving !== null);
    haptics.update(session.tour, session.settings.haptics && !session.scene, still || moving !== null, now);
    playSilenced(session.settings.silentToo && !session.settings.muted);
    sound.music(musicInput(dt));
    screen.render(session, paused, stage?.holdingDone(session.tour) ?? false, moving);
    placeStage(dt);
    // A menu card over the cab (the career screen, a well report, an incident
    // card) covers the 3D window, so the window stops drawing while one is up.
    // Drawing an unseen rig every frame kept an iPhone's graphics busy and made
    // the card's scrolling stick (Kelbo, 20 Dec 2026). The pause card and the
    // plan screen already stop it (still), and a shot (the start screen, photo
    // mode) still draws.
    const menuUp = document.querySelector('.overlay:not([hidden])') !== null;
    sound.move(still || menuUp ? null : moving);
    stage?.frame({ state: session.tour, view: session.settings.view, paused: still || menuUp, graphics: session.settings.graphics, cabin: screen.cabin(), speedUp: speedUp(session.settings.speed), shake: session.settings.shake }, now);
  }
  requestAnimationFrame(frame);

  // The 3D window after the first frame. Auto's step-downs are remembered.
  requestAnimationFrame(() => {
    void Promise.all([import('./render/stage'), import('./render/titleShot')]).then(([{ createStage }, { titleShot }]) => {
      titleShotOf = titleShot;
      stage = createStage(cabOf(), {
        onAutoTier(tier) {
          session.settings.graphics.autoTier = tier;
          session.settings.graphics.autoAt = Date.now();
          saveSession(session);
        },
        // Cab shake (Settings, Display): the doghouse felt the floor. A stall
        // or a torque spike rattles the cab's panels; each buzzes the phone
        // a little when buzz is on (never in a test scene).
        onJolt(jolt) {
          if (!session.settings.shake) return;
          if (jolt === 'stall' || jolt === 'torque') sound.rattle(jolt);
          if (session.settings.haptics && !session.scene) haptics.tick(hapticsTuning.jolts[jolt], performance.now());
        },
      });
    });
  });
}

// The last net under a tour that stops the game from starting: put it aside
// and start once more without it. With nothing left to move it stays stopped.
boot().catch((err: unknown) => {
  console.error(err);
  if (sceneFromUrl(location.search) === null && setWorkingAside()) location.reload();
  else showTrouble(true);
});
