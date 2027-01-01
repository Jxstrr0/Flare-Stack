// Photo mode (Kelbo's visual push, 19 Dec 2026): from the pause menu, put the
// tour on hold, walk a free camera round the rig, and take a picture to share.
//
//   - The 3D window moves into a full-screen frame over the pause card, and
//     the stage draws through a "shot" (src/render/shot.ts) placed by the
//     free camera (src/render/photoCamera.ts): drag turns round the rig,
//     pinch or the wheel moves in and out, two fingers or a right-drag slide.
//     Keys: arrows turn, W A S D slide, + and − move in and out, Enter takes
//     the photo, Escape leaves.
//   - The Sky button steps through the tour's own time and a few hours of
//     the day, for golden hour or the floods at night. Looks only: the
//     tour's clock doesn't move.
//   - Take photo draws one frame at a bigger size, stamps "Flare Stack ·
//     <rig name>" in the corner, and hands the JPEG to the phone's share
//     sheet (or downloads it on a computer). Nothing is uploaded anywhere.
//
// The tour stays paused the whole time; Done puts the window back in the
// cab and returns to the pause card.

import tuning from '../data/tuning/photo.json';
import { t } from '../data/strings';
import { el, setText } from './dom';
import { clampOrbit, dolly, pan, poseOf, startOrbit, turn, type Orbit } from '../render/photoCamera';
import type { Stage } from '../render/stage';
import type { Shot } from '../render/shot';

export interface PhotoOptions {
  stage: Stage;
  /** The rig's name for the stamp on the picture, when it has one. */
  rigName?: string | null;
  /** Called after Done, once the window is back in the cab. */
  onClose(): void;
  /** Where the 3D window lives when photo mode closes. */
  cab(): HTMLElement;
}

/** The hours on the Sky button as text, like the cab's clock chip ("17:30"). */
function clockText(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.round((hour - Math.floor(hour)) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Today's date for the file name, YYYY-MM-DD-HHMM on the phone's own clock. */
function stampDate(d = new Date()): string {
  const p = (n: number): string => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}`;
}

/** Opens photo mode; returns a function that closes it (the same as Done). */
export function openPhoto(options: PhotoOptions): () => void {
  const { stage } = options;
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // --- The page.
  const view = el('div', { class: 'photo__view' });
  const done = el('button', { class: 'photo__button', type: 'button', 'data-back': true }, [t('photo.done')]);
  const sky = el('button', { class: 'photo__button', type: 'button' });
  const take = el('button', { class: 'photo__take', type: 'button', 'aria-label': t('photo.take') }, [el('span', { class: 'photo__take-ring', 'aria-hidden': 'true' })]);
  const hint = el('p', { class: 'photo__hint' }, [t(coarse ? 'photo.hint' : 'photo.hintKeys')]);
  const status = el('p', { class: 'photo__status', role: 'status', 'aria-live': 'polite' });
  const thumb = el('img', { class: 'photo__thumb', alt: '', hidden: true });
  const flash = el('div', { class: 'photo__flash', 'aria-hidden': 'true' });
  const root = el('div', { class: 'photo', role: 'dialog', 'aria-modal': 'true', 'aria-label': t('photo.title') }, [
    view,
    flash,
    el('div', { class: 'photo__top' }, [done, sky]),
    el('div', { class: 'photo__bottom' }, [hint, status, el('div', { class: 'photo__row' }, [thumb, take])]),
  ]);
  document.body.append(root);
  // The game behind stays out of reach (taps, Tab and screen readers) while photo mode is up.
  const app = document.getElementById('app');
  app?.setAttribute('inert', '');

  // --- The camera.
  let orbit: Orbit = startOrbit();
  let skyIndex = 0;
  const hours = tuning.hours as (number | 'sunrise' | 'sunset' | null)[];
  function showSky(): void {
    const h = hours[skyIndex] ?? null;
    const time = h === null ? t('photo.skyNow') : h === 'sunrise' ? t('photo.skySunrise') : h === 'sunset' ? t('photo.skySunset') : t('photo.skyAt', { time: clockText(h) });
    setText(sky, t('photo.sky', { time }));
  }
  function shot(): Shot {
    const pose = poseOf(orbit);
    const h = hours[skyIndex] ?? null;
    return {
      position: { x: pose.position[0], y: pose.position[1], z: pose.position[2] },
      target: { x: pose.target[0], y: pose.target[1], z: pose.target[2] },
      fovDeg: pose.fovDeg,
      ...(h === null ? {} : typeof h === 'string' ? { golden: h } : { hour: h }),
    };
  }
  function aim(): void {
    stage.setShot(shot());
  }
  showSky();
  stage.attach(view);
  aim();
  if (stage.tier === 'flat') setText(status, t('photo.needs3d'));
  take.focus({ preventScroll: true });

  // --- Touch, mouse and pen. One pointer turns (a right or middle button
  // slides); two pinch and slide together.
  const pointers = new Map<number, { x: number; y: number; button: number }>();
  let moved = false;
  const height = (): number => Math.max(1, view.getBoundingClientRect().height);
  const firstMove = (): void => {
    if (!moved) {
      moved = true;
      hint.hidden = true;
    }
  };
  function spread(): { d: number; x: number; y: number } | null {
    const [a, b] = [...pointers.values()];
    if (!a || !b) return null;
    return { d: Math.hypot(a.x - b.x, a.y - b.y), x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  }
  view.addEventListener('pointerdown', (e) => {
    view.setPointerCapture?.(e.pointerId);
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, button: e.button });
  });
  view.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const before = spread();
    const dx = e.clientX - p.x;
    const dy = e.clientY - p.y;
    p.x = e.clientX;
    p.y = e.clientY;
    if (dx === 0 && dy === 0) return;
    firstMove();
    if (pointers.size >= 2) {
      const after = spread();
      if (before && after && after.d > 0 && before.d > 0) {
        orbit = dolly(orbit, before.d / after.d);
        orbit = pan(orbit, after.x - before.x, after.y - before.y, height());
      }
    } else if (p.button === 1 || p.button === 2 || e.shiftKey) {
      orbit = pan(orbit, dx, dy, height());
    } else {
      orbit = turn(orbit, dx, dy, height());
    }
    aim();
  });
  const lift = (e: PointerEvent): void => {
    pointers.delete(e.pointerId);
  };
  view.addEventListener('pointerup', lift);
  view.addEventListener('pointercancel', lift);
  view.addEventListener('contextmenu', (e) => e.preventDefault());
  view.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      firstMove();
      orbit = dolly(orbit, Math.exp(Math.max(-1, Math.min(1, e.deltaY * 0.0015))));
      aim();
    },
    { passive: false },
  );

  // --- Keys: arrows turn, W A S D slide, + and − move in and out.
  function onKey(e: KeyboardEvent): void {
    if (e.key === 'Escape') {
      e.preventDefault();
      close();
      return;
    }
    const step = 24; // pixels' worth of a drag per press
    const before = orbit;
    switch (e.key) {
      case 'ArrowLeft':
        orbit = turn(orbit, step, 0, 400);
        break;
      case 'ArrowRight':
        orbit = turn(orbit, -step, 0, 400);
        break;
      case 'ArrowUp':
        orbit = turn(orbit, 0, step, 400);
        break;
      case 'ArrowDown':
        orbit = turn(orbit, 0, -step, 400);
        break;
      case 'a':
      case 'A':
        orbit = pan(orbit, step, 0, 400);
        break;
      case 'd':
      case 'D':
        orbit = pan(orbit, -step, 0, 400);
        break;
      case 'w':
      case 'W':
        orbit = pan(orbit, 0, step, 400);
        break;
      case 's':
      case 'S':
        orbit = pan(orbit, 0, -step, 400);
        break;
      case '+':
      case '=':
        orbit = dolly(orbit, 0.9);
        break;
      case '-':
      case '_':
        orbit = dolly(orbit, 1 / 0.9);
        break;
      default:
        return;
    }
    if (orbit !== before) {
      e.preventDefault();
      firstMove();
      aim();
    }
  }
  root.addEventListener('keydown', onKey);

  sky.addEventListener('click', () => {
    skyIndex = (skyIndex + 1) % hours.length;
    showSky();
    aim();
  });

  // --- Taking the photo.
  let lastUrl: string | null = null;
  let busy = false;
  take.addEventListener('click', () => void snap());
  async function snap(): Promise<void> {
    if (busy) return;
    const v = stage.view();
    if (!v) {
      setText(status, t(stage.tier === 'flat' ? 'photo.needs3d' : 'photo.loading'));
      return;
    }
    busy = true;
    take.disabled = true;
    try {
      const blob = await grab(v, options.rigName);
      if (!reducedMotion) {
        flash.classList.remove('photo__flash--on');
        void flash.offsetWidth; // restart the animation
        flash.classList.add('photo__flash--on');
      }
      if (lastUrl) URL.revokeObjectURL(lastUrl);
      lastUrl = URL.createObjectURL(blob);
      thumb.src = lastUrl;
      thumb.hidden = false;
      const name = t('photo.file', { date: stampDate() });
      const file = new File([blob], name, { type: 'image/jpeg' });
      if (coarse && navigator.canShare?.({ files: [file] })) {
        try {
          await navigator.share({ files: [file], title: t('game.title') });
          setText(status, t('photo.shared'));
        } catch (err) {
          // The player closed the share sheet: not a failure.
          if ((err as Error)?.name !== 'AbortError') download(lastUrl, name);
        }
      } else {
        download(lastUrl, name);
        setText(status, t('photo.saved'));
      }
    } catch (err) {
      console.warn('photo:', err); // for whoever opens the console; the player reads the status line
      setText(status, t('photo.failed'));
    } finally {
      busy = false;
      take.disabled = false;
    }
  }

  function download(url: string, name: string): void {
    const a = el('a', { href: url, download: name });
    document.body.append(a);
    a.click();
    a.remove();
  }

  // --- Leaving.
  let closed = false;
  function close(): void {
    if (closed) return;
    closed = true;
    stage.setShot(null);
    stage.attach(options.cab());
    root.remove();
    app?.removeAttribute('inert');
    if (lastUrl) {
      // Give a download a moment to start before letting go of the picture.
      const url = lastUrl;
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
    options.onClose();
  }
  done.addEventListener('click', close);
  // Keep the camera inside its limits if the tuning changed under a saved orbit.
  orbit = clampOrbit(orbit);
  return close;
}

/**
 * Draws one frame of the shot at the picture's size into a 2D canvas, adds
 * the stamp, and returns it as a JPEG. The 3D window's own size is put back
 * straight after, before the browser shows a frame.
 */
async function grab(
  v: NonNullable<ReturnType<Stage['view']>>,
  rigName: string | null | undefined,
): Promise<Blob> {
  const { renderer, scene, camera } = v;
  const canvas = renderer.domElement;
  const oldW = canvas.width;
  const oldH = canvas.height;
  const oldRatio = renderer.getPixelRatio();
  const oldAspect = camera.aspect;
  const aspect = oldW / Math.max(1, oldH);
  const coarse = window.matchMedia('(pointer: coarse)').matches;
  const long = coarse ? tuning.shot.longSidePhone : tuning.shot.longSideComputer;
  // Never ask for more than the phone's graphics can draw in one go.
  const most = Math.min(renderer.capabilities.maxTextureSize, 4096);
  const w = Math.min(most, Math.round(aspect >= 1 ? long : long * aspect));
  const h = Math.min(most, Math.round(aspect >= 1 ? long / aspect : long));

  const out = document.createElement('canvas');
  out.width = w;
  out.height = h;
  const g = out.getContext('2d');
  if (!g) throw new Error('no 2D canvas');
  try {
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.render(scene, camera);
    // Copy it now, in the same task as the draw, before the browser clears it.
    g.drawImage(canvas, 0, 0, w, h);
  } finally {
    renderer.setPixelRatio(oldRatio);
    renderer.setSize(oldW / oldRatio, oldH / oldRatio, false);
    camera.aspect = oldAspect;
    camera.updateProjectionMatrix();
  }

  // The stamp: small, bottom left, with a soft shadow so it reads on sky or snow.
  const size = Math.max(12, Math.round(h * tuning.shot.stampPx));
  g.font = `600 ${size}px "IBM Plex Sans Condensed", "Arial Narrow", sans-serif`;
  g.textBaseline = 'bottom';
  g.shadowColor = 'rgba(0, 0, 0, 0.6)';
  g.shadowBlur = size * 0.4;
  g.fillStyle = 'rgba(250, 249, 245, 0.92)';
  const stamp = rigName ? t('photo.stamp', { game: t('game.title'), rig: rigName }) : t('game.title');
  g.fillText(stamp, size, h - size * 0.9);

  return await new Promise<Blob>((resolve, reject) =>
    out.toBlob((b) => (b ? resolve(b) : reject(new Error('no picture'))), 'image/jpeg', tuning.shot.jpegQuality),
  );
}
