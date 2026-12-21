// The pipe handler's recorded sounds (DOG-SFX-HND-0001 to 0006, ElevenLabs
// sound effects, 19 Dec 2026; credits in CREDITS.md). The handler's
// order of work (src/render/rigkit/pipework.ts) knows when its machines start
// to move, so rig.ts posts a sound here at that moment; src/audio/synth.ts takes what has
// been posted once a frame and plays it on the machinery bus.
//
// A small queue rather than a cue from the sim, because the machines' timing
// lives in the 3D scene (the racker follows the stands going up and down the
// derrick), and the sound has to land on the movement you see.
//
// Pure: no Web Audio, no fetch.

import t from '../data/tuning/handler.json';

export const HANDLER_SOUNDS = ['troughLift', 'troughLower', 'pipeSlide', 'rackerMotor', 'clamp', 'release'] as const;
export type HandlerSound = (typeof HANDLER_SOUNDS)[number];

const queue: HandlerSound[] = [];

/** The 3D handler: one of its machines just started to move. */
export function postHandlerSound(sound: HandlerSound): void {
  // If nothing takes them (sound not started yet), old ones are dropped.
  if (queue.length >= t.sound.maxQueued) queue.shift();
  queue.push(sound);
}

/** The sound engine, once a frame: everything posted since last time, oldest first. */
export function takeHandlerSounds(): HandlerSound[] {
  return queue.splice(0);
}

/** Where a sound's file is, relative to the page (public/packs/handler/). */
export function handlerFile(sound: HandlerSound): string {
  return `${t.sound.pack}${t.sound.files[sound]}.mp3`;
}

/** How loud a sound plays on the machinery bus. */
export function handlerLevel(sound: HandlerSound): number {
  return t.sound.levels[sound];
}
