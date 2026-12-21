// Plays the region music (docs/MUSIC.md) through the sound's Music group.
// The rules (what, when, how loud) are src/audio/music.ts; this file only
// turns the director's orders into sound.
//
// One <audio> element streams the piece from the studio's assets host, so a
// two-minute piece never sits decoded in memory (about 40 MB on a phone). It
// goes through Web Audio: a fade, then the Music slider's group. The host
// lets this game's address read the files (CORS), which Web Audio needs to
// hear them; if that ever fails the music is silent and nothing else breaks.
//
// Each piece is downloaded once, whole, and kept: in the game's own store
// (MUSIC_STORE, Cache Storage) so a later visit plays it with no download,
// and as a blob address for this visit, so the element never streams it
// again. The pieces' names carry a version and never change. Before this
// (before 1.2.15.0) every start streamed the file afresh, and idle tabs that
// sat on the menu fetched it again every few minutes.
//
// A hidden tab plays nothing: the piece pauses and picks up when the tab
// comes back, and no new piece starts while it is hidden.
//
// Phones only let an <audio> element play after a tap. The first tap that
// starts the sound also plays a tiny silent clip on the element, which
// unlocks it for the pieces later.

import { MUSIC_STORE } from '../pwa/serviceWorker';
import { directMusic, musicUrl, newDirector, type MusicFrame, type MusicScene, type Stinger } from './music';

/** One frame of the game, as the music needs it. */
export interface MusicInput {
  scene: MusicScene;
  regionId: string | null;
  quiet: boolean;
  dt: number;
  stinger: Stinger | null;
}

export interface MusicPlayer {
  /** Call from the tap that starts the sound (unlocks the element on phones). */
  unlock(): void;
  /** Call once a frame. */
  frame(input: MusicInput): void;
  /** Lets the player hear the Music slider: a stinger, if nothing is playing. */
  preview(): void;
}

/** Blob addresses for this visit, one per piece, so a piece is fetched at most once. */
const loaded = new Map<string, Promise<string | null>>();

/** The piece as a blob address: from the store, else fetched whole once and stored. Null if it can't be had. */
export function pieceUrl(src: string): Promise<string | null> {
  let p = loaded.get(src);
  if (!p) {
    p = loadPiece(src).then((url) => {
      // A failed load may be tried again, but only when the music next asks for it (after the gap).
      if (!url) loaded.delete(src);
      return url;
    });
    loaded.set(src, p);
  }
  return p;
}

async function loadPiece(src: string): Promise<string | null> {
  try {
    const store = typeof caches === 'undefined' ? null : await caches.open(MUSIC_STORE).catch(() => null);
    let res = store ? await store.match(src) : undefined;
    if (!res) {
      res = await fetch(src, { mode: 'cors' });
      if (!res.ok) return null;
      if (store) await store.put(src, res.clone()).catch(() => undefined);
    }
    return URL.createObjectURL(await res.blob());
  } catch {
    return null;
  }
}

export function createMusicPlayer(ctx: AudioContext, out: AudioNode): MusicPlayer {
  const director = newDirector();
  const el = new Audio();
  el.crossOrigin = 'anonymous';
  el.preload = 'auto';
  const fade = ctx.createGain();
  fade.gain.value = 0;
  ctx.createMediaElementSource(el).connect(fade).connect(out);

  let ended = false;
  let unlocked = false;
  let previewWanted = false;
  /** The blob address of the piece on the element ('' for none, or the unlock clip). */
  let piece = '';
  /** Counts starts and stops, so a piece that finishes loading after a newer order is dropped. */
  let order = 0;
  /** True while a piece is paused because the tab is hidden. */
  let heldHidden = false;
  // A piece that ends, or can't load (offline, host down), counts as ended:
  // the silence after it starts, and nothing is retried before the gap.
  el.addEventListener('ended', () => (ended = true));
  el.addEventListener('error', () => {
    if (piece && el.src === piece) ended = true;
  });
  const hidden = (): boolean => typeof document !== 'undefined' && document.visibilityState === 'hidden';
  if (typeof document !== 'undefined') {
    document.addEventListener('visibilitychange', () => {
      if (hidden()) {
        if (!el.paused && piece) {
          el.pause();
          heldHidden = true;
        }
      } else if (heldHidden) {
        heldHidden = false;
        el.play().catch(() => (ended = true));
      }
    });
  }

  return {
    unlock() {
      if (unlocked) return;
      unlocked = true;
      const url = URL.createObjectURL(silentWav());
      el.src = url;
      void el
        .play()
        .then(() => el.pause())
        .catch(() => undefined)
        .finally(() => URL.revokeObjectURL(url));
    },
    frame(input) {
      // Nothing new starts in a hidden tab: the frame waits until it is seen again.
      if (hidden()) return;
      const f: MusicFrame = { ...input, ended, stinger: input.stinger ?? (previewWanted ? 'handedOver' : null) };
      ended = false;
      previewWanted = false;
      const orders = directMusic(director, f);
      if (orders.stop) {
        order++;
        heldHidden = false;
        el.pause();
      }
      if (orders.start) {
        const mine = ++order;
        void pieceUrl(musicUrl(orders.start)).then((url) => {
          if (mine !== order) return;
          if (!url) {
            ended = true;
            return;
          }
          piece = url;
          el.src = url;
          el.currentTime = 0;
          if (hidden()) heldHidden = true;
          else el.play().catch(() => (ended = true));
        });
      }
      fade.gain.setTargetAtTime(orders.gain, ctx.currentTime, 0.05);
    },
    preview() {
      if (!director.playing) previewWanted = true;
    },
  };
}

/** A tenth of a second of silence as a WAV file (mono, 8 kHz, 8-bit). */
function silentWav(): Blob {
  const samples = 800;
  const buf = new ArrayBuffer(44 + samples);
  const v = new DataView(buf);
  const text = (at: number, s: string): void => {
    for (let i = 0; i < s.length; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  text(0, 'RIFF');
  v.setUint32(4, 36 + samples, true);
  text(8, 'WAVEfmt ');
  v.setUint32(16, 16, true); // format chunk size
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, 1, true); // mono
  v.setUint32(24, 8000, true); // sample rate
  v.setUint32(28, 8000, true); // bytes a second
  v.setUint16(32, 1, true); // bytes a frame
  v.setUint16(34, 8, true); // bits a sample
  text(36, 'data');
  v.setUint32(40, samples, true);
  for (let i = 0; i < samples; i++) v.setUint8(44 + i, 128); // 8-bit silence is 128
  return new Blob([buf], { type: 'audio/wav' });
}
