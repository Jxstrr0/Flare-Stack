// Keyboard and gamepad (milestone 9). Both turn into the same few commands,
// which the screen carries out exactly as a finger on the controls would:
// the faders and the brake move, the buttons press, and Shut in and Bit trip
// still need holding. This file only maps keys and gamepad readings to
// commands, so it can be tested without a browser.
//
// The usual keyboard map (Settings, Controls shows it, and each key can be changed):
//
//   W / S        brake handle up (lets the block down) / down; the WOB fader
//                when it holds the weight
//   Space        Set brake
//   Q / A        rotary up / down          E / D   pumps up / down
//   R / F        mud up / down             T / G   choke open / close
//   C            Flow check                V       Casing
//   H            Toolface (high side / low side, directional wells)
//   X (hold)     Shut in, Open up          B (hold) Bit trip
//   1 / 2 / 3    Rig, Hole, Kill view      P, Esc  Pause
//   Z            Acknowledge the alarms (horn off, lamps stay lit)
//   N            Next speed                M  Mute     L  Full screen
//
// A standard gamepad (the browser's "standard" layout: Xbox and PlayStation
// pads alike):
//
//   left stick up / down    brake handle (or WOB fader)
//   right stick             look around the doghouse
//   bumpers (RB / LB)       rotary up / down
//   triggers (RT / LT)      pumps up / down
//   d-pad up / down         mud up / down      d-pad right / left  choke open / close
//   A  Set brake    X  Flow check    B (hold)  Shut in    Y (hold)  Bit trip
//   left stick press  Toolface (directional wells)
//   right stick press Acknowledge the alarms
//   View / Back  Casing             Menu / Start  Pause
//
// In a menu the gamepad moves between buttons instead (src/ui/padmenu.ts).

import type { FaderId, View } from '../game/session';

/** The brake handle, or the WOB fader when that holds the weight: the screen decides. */
export type Lever = FaderId | 'brake';

export type Command =
  /** Moves a lever by `by` of its travel (+ up, - down), or by whole key steps with `steps`. */
  | { kind: 'nudge'; lever: Lever; by?: number; steps?: number }
  | { kind: 'press'; action: 'flowCheck' | 'casing' }
  /** A button that fires after a hold: down starts the hold, up lets go. */
  | { kind: 'hold'; action: 'shutIn' | 'bitTrip'; down: boolean }
  | { kind: 'setBrake' }
  /** The Toolface switch on a directional well. */
  | { kind: 'toolface' }
  /** Acknowledge the alarms (src/game/alarmack.ts). */
  | { kind: 'ack' }
  | { kind: 'view'; view: View }
  | { kind: 'pause' }
  /** The next speed: 1×, 4×, Skip, and round again. */
  | { kind: 'speed' }
  | { kind: 'mute' }
  | { kind: 'fullScreen' }
  /** Turns the head in the doghouse, degrees (+ right, + up). */
  | { kind: 'look'; yawDeg: number; pitchDeg: number };

/** Everything a key can do. The player can give each one another key (Settings, Controls). */
export type KeyAction =
  | 'brakeUp' | 'brakeDown' | 'rotaryUp' | 'rotaryDown' | 'pumpsUp' | 'pumpsDown' | 'mudUp' | 'mudDown' | 'chokeUp' | 'chokeDown'
  | 'setBrake' | 'flowCheck' | 'casing' | 'toolface' | 'shutIn' | 'bitTrip'
  | 'viewRig' | 'viewHole' | 'viewKill' | 'ack' | 'speed' | 'mute' | 'fullScreen' | 'pause';

/** The key for each action, by its place on the keyboard (KeyboardEvent.code). */
export type KeyMap = Record<KeyAction, string>;

export const DEFAULT_KEYS: Readonly<KeyMap> = {
  brakeUp: 'KeyW', brakeDown: 'KeyS',
  rotaryUp: 'KeyQ', rotaryDown: 'KeyA',
  pumpsUp: 'KeyE', pumpsDown: 'KeyD',
  mudUp: 'KeyR', mudDown: 'KeyF',
  chokeUp: 'KeyT', chokeDown: 'KeyG',
  setBrake: 'Space', flowCheck: 'KeyC', casing: 'KeyV', toolface: 'KeyH',
  shutIn: 'KeyX', bitTrip: 'KeyB',
  viewRig: 'Digit1', viewHole: 'Digit2', viewKill: 'Digit3',
  ack: 'KeyZ', speed: 'KeyN', mute: 'KeyM', fullScreen: 'KeyL', pause: 'KeyP',
};

const ACTIONS = Object.keys(DEFAULT_KEYS) as KeyAction[];

/** Keys that stay the browser's or the menus' own, so nothing can be locked out. */
const RESERVED = /^(Escape|Tab|Enter|NumpadEnter|F\d+|CapsLock|ContextMenu|(Shift|Control|Alt|Meta|OS).*)$/;

/** True when an action may be put on this key. */
export function canBind(code: string): boolean {
  return code !== '' && code !== 'Unidentified' && !RESERVED.test(code);
}

/** Puts an action on a key. An action already there takes the old key, so none is ever left without one. */
export function rebind(keys: KeyMap, action: KeyAction, code: string): KeyMap {
  const holder = ACTIONS.find((a) => keys[a] === code);
  return { ...keys, ...(holder ? { [holder]: keys[action] } : {}), [action]: code };
}

/** The saved keys, or the usual ones if they're junk: every action on a key of its own. */
export function cleanKeys(saved: unknown): KeyMap {
  const from = (saved && typeof saved === 'object' ? saved : {}) as Partial<Record<KeyAction, unknown>>;
  const keys = { ...DEFAULT_KEYS };
  for (const a of ACTIONS) if (typeof from[a] === 'string' && canBind(from[a])) keys[a] = from[a];
  return new Set(Object.values(keys)).size === ACTIONS.length ? keys : { ...DEFAULT_KEYS };
}

const NUDGES: Partial<Record<KeyAction, [Lever, number]>> = {
  brakeUp: ['brake', 1], brakeDown: ['brake', -1],
  rotaryUp: ['rotary', 1], rotaryDown: ['rotary', -1],
  pumpsUp: ['pumps', 1], pumpsDown: ['pumps', -1],
  mudUp: ['mud', 1], mudDown: ['mud', -1],
  chokeUp: ['choke', 1], chokeDown: ['choke', -1],
};

/** The actions that fire once as their key goes down. */
const PRESSES: Partial<Record<KeyAction, Command>> = {
  setBrake: { kind: 'setBrake' },
  flowCheck: { kind: 'press', action: 'flowCheck' },
  casing: { kind: 'press', action: 'casing' },
  toolface: { kind: 'toolface' },
  ack: { kind: 'ack' },
  viewRig: { kind: 'view', view: 'rig' },
  viewHole: { kind: 'view', view: 'hole' },
  viewKill: { kind: 'view', view: 'kill' },
  speed: { kind: 'speed' },
  mute: { kind: 'mute' },
  fullScreen: { kind: 'fullScreen' },
  pause: { kind: 'pause' },
};

/**
 * The command for a key going down (`down`) or up, by its physical key
 * (`code`, so the map stays put on any keyboard layout), or null.
 * Held keys repeat their nudges as the keyboard repeats.
 */
export function keyCommand(code: string, down: boolean, repeat: boolean, keys: Readonly<KeyMap> = DEFAULT_KEYS): Command | null {
  // Escape always pauses and goes back, whatever key Pause is on.
  const action = code === 'Escape' ? 'pause' : ACTIONS.find((a) => keys[a] === code);
  if (!action) return null;
  const nudge = NUDGES[action];
  if (nudge) return down ? { kind: 'nudge', lever: nudge[0], steps: nudge[1] } : null;
  if (repeat) return null;
  if (action === 'shutIn' || action === 'bitTrip') return { kind: 'hold', action, down };
  return down ? (PRESSES[action] ?? null) : null;
}

/** The controls that show a key hint on a computer (src/ui/screen.ts). */
export type HintTarget = Lever | 'setBrake' | 'flowCheck' | 'casing' | 'shutIn' | 'bitTrip';

/** The actions whose keys a control shows, the "up" one first. */
export function hintActions(target: HintTarget): KeyAction[] {
  // The WOB fader answers to the brake's keys when it holds the weight.
  const lever = target === 'wob' ? 'brake' : target;
  const nudges = ACTIONS.filter((a) => NUDGES[a]?.[0] === lever);
  return nudges.length ? nudges : [target as KeyAction];
}

const CAPS: Record<string, string> = {
  ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→',
  Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[', BracketRight: ']', Backslash: '\\', Minus: '-', Equal: '=', Backquote: '`',
};

/** A key code as printed on the key: "KeyQ" is Q, "Digit1" is 1. Space comes from the string table. */
export function keyCap(code: string, space: string): string {
  if (code === 'Space') return space;
  return CAPS[code] ?? code.replace(/^(Key|Digit)/, '');
}

/** What the gamepad mapper needs from a browser Gamepad. */
export interface PadReading {
  axes: readonly number[];
  buttons: readonly { pressed: boolean; value: number }[];
}

/** Rates for the gamepad's held controls, share of travel per second, and the sticks' dead zone. */
export interface PadTuning {
  deadZone: number;
  brakePerSecond: number;
  faderPerSecond: number;
  lookDegPerSecond: number;
}

/** The standard layout's button numbers. */
export const B = { a: 0, b: 1, x: 2, y: 3, lb: 4, rb: 5, lt: 6, rt: 7, view: 8, menu: 9, ls: 10, rs: 11, up: 12, down: 13, left: 14, right: 15 } as const;

/** A stick past its dead zone, rescaled to start from 0 there. */
export function stick(v: number | undefined, dead: number): number {
  const x = v ?? 0;
  if (Math.abs(x) <= dead) return 0;
  return (Math.sign(x) * (Math.abs(x) - dead)) / (1 - dead);
}

/**
 * The commands for one frame of a gamepad: `pad` now, `before` last frame
 * (for presses and releases), `dt` real seconds between them. Held controls
 * (sticks, triggers, bumpers, the d-pad) nudge every frame by rate x dt.
 */
export function padCommands(pad: PadReading, before: PadReading | null, dt: number, t: PadTuning): Command[] {
  const out: Command[] = [];
  const held = (i: number): boolean => pad.buttons[i]?.pressed ?? false;
  const was = (i: number): boolean => before?.buttons[i]?.pressed ?? false;
  const value = (i: number): number => pad.buttons[i]?.value ?? 0;
  const pressed = (i: number): boolean => held(i) && !was(i);
  const released = (i: number): boolean => !held(i) && was(i);

  // Sticks: up is negative on a gamepad.
  const lift = -stick(pad.axes[1], t.deadZone);
  if (lift !== 0) out.push({ kind: 'nudge', lever: 'brake', by: lift * t.brakePerSecond * dt });
  const lookX = stick(pad.axes[2], t.deadZone);
  const lookY = -stick(pad.axes[3], t.deadZone);
  if (lookX !== 0 || lookY !== 0) out.push({ kind: 'look', yawDeg: lookX * t.lookDegPerSecond * dt, pitchDeg: lookY * t.lookDegPerSecond * dt });

  const rate = t.faderPerSecond * dt;
  const pairs: [Lever, number][] = [
    ['rotary', (held(B.rb) ? 1 : 0) - (held(B.lb) ? 1 : 0)],
    ['pumps', value(B.rt) - value(B.lt)],
    ['mud', (held(B.up) ? 1 : 0) - (held(B.down) ? 1 : 0)],
    ['choke', (held(B.right) ? 1 : 0) - (held(B.left) ? 1 : 0)],
  ];
  for (const [lever, dir] of pairs) if (Math.abs(dir) > 0.05) out.push({ kind: 'nudge', lever, by: dir * rate });

  if (pressed(B.a)) out.push({ kind: 'setBrake' });
  if (pressed(B.x)) out.push({ kind: 'press', action: 'flowCheck' });
  if (pressed(B.view)) out.push({ kind: 'press', action: 'casing' });
  if (pressed(B.menu)) out.push({ kind: 'pause' });
  if (pressed(B.ls)) out.push({ kind: 'toolface' });
  if (pressed(B.rs)) out.push({ kind: 'ack' });
  if (pressed(B.b)) out.push({ kind: 'hold', action: 'shutIn', down: true });
  if (released(B.b)) out.push({ kind: 'hold', action: 'shutIn', down: false });
  if (pressed(B.y)) out.push({ kind: 'hold', action: 'bitTrip', down: true });
  if (released(B.y)) out.push({ kind: 'hold', action: 'bitTrip', down: false });
  return out;
}
