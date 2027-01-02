// The 3D cab window's stage: the WebGL canvas behind the cab window's chips
// and tabs, and everything that keeps it kind to a phone (plan v2, "Speed on
// phones"):
//
//   - quality tiers (src/render/tiers.ts): full, lite, or the flat drawing,
//     picked by the player or by Auto, which steps down when frames drop;
//   - a frame cap: 60, or 30 to save battery and heat on a long tour;
//   - it draws only while the Rig view is showing, the game isn't paused
//     and the page is visible (or, with a shot set, whenever the page is
//     visible: see src/render/shot.ts);
//   - graphics loss: when the phone takes the graphics away (iOS does this
//     to a page in the background), the flat drawing shows at once and the
//     3D window rebuilds itself when it can;
//   - ?perf=1 in the address shows the tier, frame rate, draw calls and
//     triangles over the window.
//
// The flat drawing stays in the page under the canvas the whole time, so
// whenever the 3D window can't draw, the cab window still shows the rig.

import * as THREE from 'three';
import { burnsGas, getWell, type TourState } from '../sim/tour';
import { blowoutTimes } from './blowout';
import { isSupporter, onSupporter } from '../game/supporter';
import { createRigScene, rigStyleFor, type RigScene } from './rig';
import type { KitStyle } from './rigkit/style';
import type { CabinInput } from './cabin';
import type { Shot } from './shot';
import type { Jolt } from './pose';
import { siteOf } from './siteKind';
import { fadeAt, MOVE_WAIT_S, moveSeconds, moveWay, shotAt, type MoveKind, type MoveWay, type ShotName } from './move/plan';
import { createGaze, dragGaze, settleGaze, tapGaze, turnGaze } from './gaze';
import { t } from '../data/strings';
import renderTuning from '../data/tuning/render.json';
import { TIER_SETTINGS, TierGovernor, dueForFrame, startTier, type Graphics, type Tier } from './tiers';

export interface StageInput {
  state: TourState;
  /** The cab window's view: only 'rig' shows the 3D window. */
  view: string;
  paused: boolean;
  graphics: Graphics;
  /** The landscape cab's controls for the inside of the doghouse; null in portrait. */
  cabin?: CabinInput | null;
  /**
   * How many times faster than played speed the speed button runs the clock
   * (1, Fast 4, Skip more): the drawn top drive and pipe handler hurry by as
   * much, so they keep up with the crew instead of falling behind.
   */
  speedUp?: number;
  /** The Settings switch for the cab shake (default on). */
  shake?: boolean;
}

export interface Stage {
  /** Call every animation frame; the stage decides whether to draw. */
  frame(input: StageInput, nowMs: number): void;
  /** Moves the window into a new cab (the screen is rebuilt when a well starts again). */
  attach(host: HTMLElement): void;
  /** The tier on screen now. */
  readonly tier: Tier;
  /**
   * True while the 3D window is showing a blowout scene that hasn't finished,
   * so the end-of-tour card waits for it. False whenever the window isn't
   * drawing (Flat, another tab, graphics lost): the card shows at once.
   */
  holdingDone(state: TourState): boolean;
  /** The player's Skip on the blowout scene: straight to the end-of-tour card. */
  skipBlowout(): void;
  /**
   * Starts rig move day (src/render/move/) for the well in `state`,
   * unless the graphics are Flat, motion is reduced or the baked rig can't be
   * had. A rig still loading is waited for on black, up to waitS (move.json);
   * `onStart` is called when the scene really begins.
   */
  playMove(state: TourState, kind: MoveKind, pad: boolean, onStart: () => void): void;
  /** The move on screen: whether it still waits for its rig, how it goes and how far in it is (s), which shot, and how dark the cut has it (0 to 1). Null when none is playing. */
  readonly moving: { loading: boolean; way: MoveWay; kind: MoveKind; t: number; shot: ShotName; fade: number } | null;
  /** The player's Skip on a rig move, or the end of it: back to the driller's seat. */
  endMove(): void;
  /** A gamepad's right stick: turns the head in the doghouse, degrees right (+) and up (+). */
  look(rightDeg: number, upDeg: number): void;
  /**
   * Puts the camera at a shot (src/render/shot.ts) instead of the driller's
   * seat, or back in the seat with null. While a shot is set the stage draws
   * even when the game is paused or another cab tab is showing. Cheap to
   * call every frame.
   */
  setShot(shot: Shot | null): void;
  /** The renderer, scene and camera of the last drawn frame (for taking a picture of it); null while nothing is drawn. */
  view(): { renderer: THREE.WebGLRenderer; scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null;
  dispose(): void;
}

export interface StageHooks {
  /** Auto stepped down a tier: remember it for the next visit. */
  onAutoTier(tier: Tier): void;
  /** The doghouse felt the floor (src/render/pose.ts Jolt): a stall, a torque spike or the slips. */
  onJolt?(jolt: Jolt): void;
}

/** More graphics losses than this in a visit, and the window stays flat until reload. */
const MAX_LOSSES = 3;

export function createStage(firstHost: HTMLElement, hooks: StageHooks): Stage {
  let host = firstHost;
  const params = new URLSearchParams(location.search);
  const urlTier = params.get('gfx');
  const perf = params.get('perf') === '1';
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let rig: RigScene | null = null;
  let renderer: THREE.WebGLRenderer | null = null;
  let canvas: HTMLCanvasElement | null = null;
  let tier: Tier = 'flat';
  let choiceSeen = '';
  let governor: TierGovernor | null = null;
  let lastDrawMs: number | null = null;
  let losses = 0;
  let lost = false;
  /** The blowout scene's clock (seconds drawn since the well was lost), or null. */
  let sceneT: number | null = null;
  /** The rig move on screen and its clock (seconds drawn), or null. */
  let move: { state: TourState; way: MoveWay; kind: MoveKind; pad: boolean; t: number; onStart: () => void } | null = null;
  /** When the rig move began to wait for its rig to load (clock ms), or null. */
  let moveWaits: number | null = null;
  let lastView = '';
  let noGl = false;
  let width = 0;
  let height = 0;
  let shot: Shot | null = null;
  /** The heaviest frame's draw calls and triangles, this second and last (the ?perf=1 readout's "frame"). */
  let peakNow = { calls: 0, tris: 0 };
  let peakLast = { calls: 0, tris: 0 };
  let peakSince = 0;
  /** The rig style the scene is built for, and whether it uses the small (1k) lightmaps. */
  let style: KitStyle = 'single';
  let small = false;
  /** Portrait: a drag on the window looks around only while the page fits; with big text the page scrolls instead. */
  let lookable = false;

  const overlay = perf ? document.createElement('div') : null;
  if (overlay) {
    overlay.className = 'perf-readout';
    host.append(overlay);
  }

  /** Shows the flat drawing (data-gfx="flat") or the 3D window (data-gfx="3d"). */
  function show(mode: 'flat' | '3d'): void {
    host.dataset.gfx = mode;
  }
  show('flat');
  const stopSupporter = onSupporter((yes) => rig?.setSupporter(yes));

  function dropRenderer(): void {
    // Not a loss to come back from: the listeners go first.
    canvas?.removeEventListener('webglcontextlost', onLost);
    canvas?.removeEventListener('webglcontextrestored', onRestored);
    if (renderer) {
      // Dispose alone leaves the old context and its picture buffer alive for the visit.
      renderer.forceContextLoss();
      renderer.dispose();
      renderer = null;
    }
    if (canvas) {
      canvas.remove();
      canvas = null;
    }
  }

  function build(next: Tier): void {
    dropRenderer();
    tier = next;
    lastDrawMs = null;
    if (next === 'flat' || noGl) {
      tier = 'flat';
      show('flat');
      return;
    }
    const settings = TIER_SETTINGS[next];
    const c = document.createElement('canvas');
    c.className = 'cab__3d';
    c.setAttribute('aria-hidden', 'true');
    try {
      renderer = new THREE.WebGLRenderer({ canvas: c, antialias: settings.antialias, powerPreference: 'default', alpha: false });
    } catch {
      // No WebGL on this phone or browser: the flat drawing it is.
      noGl = true;
      tier = 'flat';
      show('flat');
      return;
    }
    canvas = c;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, settings.pixelRatioCap));
    c.addEventListener('webglcontextlost', onLost);
    c.addEventListener('webglcontextrestored', onRestored);
    host.prepend(c);
    // Phones and Lite get the 1k lightmaps, the rest the 2k ones (plan v2).
    small = next === 'lite' || window.matchMedia('(pointer: coarse)').matches;
    if (!rig) makeRig(style);
    sizeTo(width, height);
  }

  /** Builds the rig scene for a rig style (src/render/rigkit/style.ts). */
  function makeRig(next: KitStyle): void {
    if (!renderer) return;
    rig?.dispose();
    style = next;
    rig = createRigScene(renderer, small, next);
    // A Supporter's crew kit (looks only), kept in step if the answer changes.
    rig.setSupporter(isSupporter());
    rig.setShot(shot);
    if (move && moveWaits === null) rig.setMove(move.kind, move.t, move.pad);
  }

  function endMove(): void {
    move = moveWaits = null;
    rig?.setMove('full', null);
  }

  /** The part of the window not under the chips (top) and tabs (bottom), as -1 to 1. */
  function clearBand(): { bottom: number; top: number } {
    const box = host.getBoundingClientRect();
    const chips = host.querySelector('.cab__top')?.getBoundingClientRect();
    const tabs = host.querySelector('.cab__bottom')?.getBoundingClientRect();
    if (!chips || !tabs || box.height <= 0) return { bottom: -1, top: 1 };
    const toNdc = (y: number): number => 1 - ((y - box.top) / box.height) * 2;
    return { bottom: toNdc(tabs.top), top: toNdc(chips.bottom) };
  }

  function sizeTo(w: number, h: number): void {
    width = w;
    height = h;
    lookable = document.documentElement.scrollHeight <= window.innerHeight + 1;
    if (!renderer || !rig || w <= 0 || h <= 0) return;
    renderer.setSize(w, h, false);
    rig.resize(w, h, clearBand(), renderer.getPixelRatio());
  }

  // Graphics loss: show the flat drawing straight away and stop drawing.
  // Rebuild with a fresh canvas when the browser says it can, or the next
  // time the page comes back into view.
  function onLost(e: Event): void {
    e.preventDefault();
    if (lost) return;
    lost = true;
    losses++;
    show('flat');
  }
  function onRestored(): void {
    rebuildAfterLoss();
  }
  function rebuildAfterLoss(): void {
    if (!lost) return;
    lost = false;
    if (losses > MAX_LOSSES) {
      dropRenderer();
      tier = 'flat';
      show('flat');
      return;
    }
    build(tier);
  }
  const onVisible = (): void => {
    if (document.visibilityState === 'visible') rebuildAfterLoss();
  };
  document.addEventListener('visibilitychange', onVisible);

  const watcher = new ResizeObserver(() => {
    const box = host.getBoundingClientRect();
    sizeTo(Math.round(box.width), Math.round(box.height));
  });
  function observe(): void {
    watcher.disconnect();
    watcher.observe(host);
    // The chips and tabs grow with big text; the view keeps clear of them.
    for (const part of host.querySelectorAll('.cab__top, .cab__bottom')) watcher.observe(part);
    const box = host.getBoundingClientRect();
    sizeTo(Math.round(box.width), Math.round(box.height));
  }
  observe();

  // --- The camera monitor's name, and the tap that turns it: a clear button over the picture.
  const cameraButton = document.createElement('button');
  cameraButton.type = 'button';
  cameraButton.className = 'cab__camera';
  cameraButton.hidden = true;
  cameraButton.addEventListener('click', () => rig?.nextCamera());
  let labelled = '';
  function labelMonitor(m: RigScene['monitor']): void {
    const key = m ? `${m.camera} ${m.box.x} ${m.box.y} ${m.box.w} ${m.box.h}` : '';
    if (key === labelled) return;
    labelled = key;
    cameraButton.hidden = !m;
    if (!m) return;
    const name = t(`camera.${m.camera}`);
    cameraButton.textContent = name;
    cameraButton.setAttribute('aria-label', t('camera.next', { name }));
    Object.assign(cameraButton.style, { left: `${m.box.x}px`, bottom: `${m.box.y}px`, width: `${m.box.w}px`, height: `${m.box.h}px` });
  }
  host.append(cameraButton);

  // --- Looking around the doghouse (landscape cab): drag to turn, tap to lean in.
  const gaze = createGaze();
  let cabinOn = false;
  let held: { id: number; x: number; y: number; startX: number; startY: number; moved: boolean } | null = null;
  function onDown(e: PointerEvent): void {
    if (!cabinOn || !rig || lastView !== 'rig' || held) return;
    // The chips, the tabs and the kill sheet keep their own taps.
    if ((e.target as Element | null)?.closest('button, a, .cab__top, .cab__bottom, .kill-sheet')) return;
    held = { id: e.pointerId, x: e.clientX, y: e.clientY, startX: e.clientX, startY: e.clientY, moved: false };
    host.setPointerCapture?.(e.pointerId);
  }
  function onMove(e: PointerEvent): void {
    if (!held || e.pointerId !== held.id || !rig) return;
    if (!held.moved && Math.hypot(e.clientX - held.startX, e.clientY - held.startY) >= renderTuning.cabin.gaze.tapPx) held.moved = true;
    if (held.moved) dragGaze(gaze, e.clientX - held.x, e.clientY - held.y, Math.max(1, height), rig.fovDeg.v);
    held.x = e.clientX;
    held.y = e.clientY;
  }
  function onUp(e: PointerEvent): void {
    if (!held || e.pointerId !== held.id) return;
    if (!held.moved && rig && e.type === 'pointerup') {
      const box = host.getBoundingClientRect();
      const x = ((e.clientX - box.left) / Math.max(1, box.width)) * 2 - 1;
      const y = 1 - ((e.clientY - box.top) / Math.max(1, box.height)) * 2;
      tapGaze(gaze, x, y, rig.fovDeg.h, rig.fovDeg.v);
    }
    held = null;
  }
  function listen(on: HTMLElement, add: boolean): void {
    if (add) {
      on.addEventListener('pointerdown', onDown);
      on.addEventListener('pointermove', onMove);
      on.addEventListener('pointerup', onUp);
      on.addEventListener('pointercancel', onUp);
    } else {
      on.removeEventListener('pointerdown', onDown);
      on.removeEventListener('pointermove', onMove);
      on.removeEventListener('pointerup', onUp);
      on.removeEventListener('pointercancel', onUp);
    }
  }
  listen(host, true);

  function applyChoice(g: Graphics): void {
    const key = `${g.choice}`;
    if (key === choiceSeen) return;
    choiceSeen = key;
    const start = startTier(g, urlTier, Date.now());
    governor = start.pinned ? null : new TierGovernor(start.tier);
    if (start.tier !== tier || (!renderer && start.tier !== 'flat')) build(start.tier);
  }

  return {
    get tier() {
      return tier;
    },
    look(rightDeg, upDeg) {
      if (cabinOn) turnGaze(gaze, -rightDeg, upDeg);
    },
    setShot(next) {
      shot = next;
      rig?.setShot(next);
      // Behind the pause card and in photo mode the rig stands whole; the move carries on after.
      if (move && moveWaits === null) rig?.setMove(move.kind, next ? null : move.t, move.pad);
    },
    view() {
      if (!renderer || !rig || lost || lastDrawMs === null) return null;
      return { renderer, scene: rig.scene, camera: rig.camera };
    },
    holdingDone(state) {
      // Only while the 3D window is up on the Rig tab: flat, another tab or
      // lost graphics show the card at once.
      if (!state.lost || lost || tier === 'flat' || lastView !== 'rig' || shot !== null) return false;
      if (sceneT === null) return lastDrawMs !== null; // starts on the next drawn frame
      return sceneT < (rig?.cardAt ?? blowoutTimes(state.lost.reason, undefined, burnsGas(state)).cardAt);
    },
    skipBlowout() {
      if (sceneT !== null) sceneT = Math.max(sceneT, rig?.cardAt ?? 0);
    },
    playMove(state, kind, pad, onStart) {
      if (!rig || rig.rigKind === 'stand-in' || lost || tier === 'flat' || noGl || reducedMotion.matches) return;
      move = { state, way: moveWay(siteOf(getWell(state.wellId).rig), pad), kind, pad, t: 0, onStart };
      moveWaits = performance.now();
    },
    get moving() {
      return move && { loading: moveWaits !== null, way: move.way, kind: move.kind, t: move.t, shot: shotAt(move.way, move.kind, move.t).name, fade: fadeAt(move.way, move.kind, move.t) };
    },
    endMove,
    attach(next) {
      if (next === host) return;
      listen(host, false);
      host = next;
      listen(host, true);
      held = null;
      if (canvas) host.prepend(canvas);
      if (overlay) host.append(overlay);
      host.append(cameraButton);
      show(canvas && !lost && lastDrawMs !== null ? '3d' : 'flat');
      observe();
    },
    frame(input, nowMs) {
      applyChoice(input.graphics);
      // Rig v2: a well on a different rig (a triple after a double) gets that
      // rig's scene, with its own floor, mast and bake.
      const wantStyle = rigStyleFor(input.state);
      if (rig && wantStyle !== style) {
        makeRig(wantStyle);
        sizeTo(width, height);
      } else if (!rig) style = wantStyle;
      lastView = input.view;
      if (!input.state.lost) sceneT = null;
      // Graphics lost or switched to Flat part-way, or another tour loaded: straight on to the well.
      if (move && (lost || tier === 'flat' || input.state !== move.state)) endMove();
      // It begins, on black, once the rig has loaded; one that can't be had in time is not waited for.
      if (move && moveWaits !== null) {
        if (rig?.ready && rig.rigKind === 'baked') {
          moveWaits = null;
          rig.setMove(move.kind, 0, move.pad);
          move.onStart();
        } else if (!rig || rig.ready || nowMs - moveWaits > MOVE_WAIT_S * 1000) endMove();
      }
      const visible = document.visibilityState === 'visible';
      // A shot draws whatever the tab and the pause; the seat only on the Rig tab, playing.
      const wanted = shot !== null || ((input.view === 'rig' || move !== null) && !input.paused);
      const drawing = renderer !== null && rig !== null && rig.ready && !lost && wanted && visible;
      if (!drawing) {
        // Measuring starts over when drawing resumes (the first frames back are slow).
        if (lastDrawMs !== null) governor?.reset();
        lastDrawMs = null;
        // Paused, the last picture stays up, with its name; anywhere else it's gone.
        if (lastView !== 'rig' || lost || !renderer) labelMonitor(null);
        return;
      }
      const since = lastDrawMs === null ? 0 : (nowMs - lastDrawMs) / 1000;
      // A shot may ask for fewer frames (the menu backdrop's slow live view).
      const slow = shot?.fps !== undefined && shot.fps < input.graphics.fps;
      if (lastDrawMs !== null && !dueForFrame(since, slow ? shot!.fps! : input.graphics.fps)) return;
      lastDrawMs = nowMs;
      const r = renderer!;
      const scene = rig!;
      const dt = Math.min(0.25, since);
      // The blowout scene's clock runs only while it is on screen.
      if (input.state.lost) sceneT = sceneT === null ? 0 : sceneT + dt;
      if (move && !shot) {
        // The first frame, still black, sets the scene up: that time isn't the move's.
        move.t += Math.min(dt, 0.1);
        if (move.t >= moveSeconds(move.way, move.kind)) endMove();
        else scene.setMove(move.kind, move.t, move.pad);
      }
      scene.setShake(input.shake ?? true);
      scene.update(input.state, dt, reducedMotion.matches, sceneT, input.speedUp ?? 1);
      const jolt = scene.takeJolt();
      if (jolt) hooks.onJolt?.(jolt);
      scene.setCabin(input.cabin ?? null);
      cabinOn = !!input.cabin && shot === null && !move && (input.cabin.whole || lookable);
      if (!cabinOn) Object.assign(gaze, createGaze());
      settleGaze(gaze, dt, held !== null);
      scene.setGaze(gaze);
      // Says on the page whether the doghouse's inside is drawn (the 3D window check reads it).
      host.dataset.cabin = input.cabin?.whole ? 'on' : 'off';
      host.dataset.look = cabinOn ? 'on' : 'off';
      // Draw calls and triangles add up over the frame's pictures (the
      // window, the shaker camera's when one is due, its monitor) for ?perf=1.
      r.info.autoReset = false;
      r.info.reset();
      r.render(scene.scene, scene.camera);
      const main = { calls: r.info.render.calls, tris: r.info.render.triangles };
      // Says on the page whether the shaker camera's monitor shows (the 3D window check reads it).
      host.dataset.monitor = scene.drawMonitor(r, tier === 'lite') ? 'on' : 'off';
      labelMonitor(scene.monitor);
      const whole = { calls: r.info.render.calls, tris: r.info.render.triangles };
      if (nowMs - peakSince > 1000) {
        peakLast = peakNow;
        peakNow = whole;
        peakSince = nowMs;
      } else if (whole.calls > peakNow.calls) peakNow = whole;
      const peak = peakLast.calls > peakNow.calls ? peakLast : peakNow;
      show('3d');

      // A slow shot runs under its cap on purpose: no stepping down for it.
      // Nor in a blowout or a rig move: rebuilding the scene would cut it off half way.
      if (governor && since > 0 && !slow && !input.state.lost && !move) {
        const down = governor.sample(since, input.graphics.fps);
        if (down) {
          hooks.onAutoTier(down);
          build(down);
        }
      }
      if (overlay) {
        const fps = governor?.lastFps;
        overlay.textContent =
          `${tier} · px ${r.getPixelRatio().toFixed(2)} · cap ${input.graphics.fps}` +
          `${fps ? ` · ${Math.round(fps)} fps` : ''}\ncalls ${main.calls} · tris ${(main.tris / 1000).toFixed(1)}k · rig ${rig?.rigKind ?? '-'}` +
          // The whole frame, the shaker camera included: the most of the last second.
          `\nframe ${peak.calls} · ${(peak.tris / 1000).toFixed(1)}k`;
      }
    },
    dispose() {
      stopSupporter();
      listen(host, false);
      watcher.disconnect();
      document.removeEventListener('visibilitychange', onVisible);
      dropRenderer();
      rig?.dispose();
      rig = null;
      overlay?.remove();
      cameraButton.remove();
      show('flat');
    },
  };
}
