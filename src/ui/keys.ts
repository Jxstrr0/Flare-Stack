// The Keys group on the Controls tab: every key, and a press on one changes
// it. A phone with no mouse or keyboard doesn't show it (style.css).

import { t, type StringKey } from '../data/strings';
import type { Session } from '../game/session';
import { canBind, DEFAULT_KEYS, keyCap, rebind, type KeyAction } from './controls';
import { el, setAttr, setData, setText } from './dom';

/** A row: its name, and its key, or its up and down keys. */
const ROWS: readonly (readonly [StringKey, KeyAction, KeyAction?])[] = [
  ['brake.label', 'brakeUp', 'brakeDown'],
  ['brake.set', 'setBrake'],
  ['fader.rotaryLong', 'rotaryUp', 'rotaryDown'],
  ['fader.pumpsLong', 'pumpsUp', 'pumpsDown'],
  ['fader.mudLong', 'mudUp', 'mudDown'],
  ['fader.chokeLong', 'chokeUp', 'chokeDown'],
  ['action.flowCheck', 'flowCheck'],
  ['action.shutIn', 'shutIn'],
  ['action.casing', 'casing'],
  ['action.bitTrip', 'bitTrip'],
  ['keys.toolface', 'toolface'],
  ['keys.viewRig', 'viewRig'],
  ['keys.viewHole', 'viewHole'],
  ['keys.viewKill', 'viewKill'],
  ['keys.ack', 'ack'],
  ['keys.speed', 'speed'],
  ['sound.mute', 'mute'],
  ['keys.fullScreen', 'fullScreen'],
  ['action.pause', 'pause'],
];

export interface KeyControls {
  root: HTMLElement;
  sync(session: Session): void;
}

export function createKeyControls(getSession: () => Session, onChange: () => void): KeyControls {
  /** The key being changed, while it waits for a press. */
  let waiting: { action: KeyAction; button: HTMLButtonElement } | null = null;
  const status = el('p', { class: 'savecode__status', role: 'status', 'aria-live': 'polite' });
  const buttons: { action: KeyAction; name: string; button: HTMLButtonElement }[] = [];

  function wait(next: typeof waiting): void {
    if (waiting) setData(waiting.button, 'waiting', 'false');
    waiting = next;
    if (next) setData(next.button, 'waiting', 'true');
    setText(status, next ? t('keys.press') : '');
    // Listening only while a key is waited for: every new tour builds a new
    // screen, and a listener left on the window would keep the old one.
    if (next) window.addEventListener('keydown', hear, { capture: true });
    else window.removeEventListener('keydown', hear, { capture: true });
  }

  /** The press, caught before the game's own keys hear it. */
  function hear(e: KeyboardEvent): void {
    if (!waiting) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (e.key === 'Escape' || e.key === 'Tab') return wait(null);
    if (!canBind(e.code)) return setText(status, t('keys.cant'));
    const { settings } = getSession();
    settings.keys = rebind(settings.keys, waiting.action, e.code);
    wait(null);
    onChange();
  }

  const keyButton = (action: KeyAction, name: string): HTMLButtonElement => {
    const button = el('button', { class: 'choice key-row__key', type: 'button' });
    button.addEventListener('click', () => wait(waiting?.button === button ? null : { action, button }));
    button.addEventListener('blur', () => waiting?.button === button && wait(null));
    buttons.push({ action, name, button });
    return button;
  };

  const rows = ROWS.map(([label, up, down]) => {
    const name = t(label);
    return el('div', { class: 'key-row' }, [
      el('span', {}, [name]),
      keyButton(up, down ? t('keys.up', { name }) : name),
      ...(down ? [keyButton(down, t('keys.down', { name }))] : []),
    ]);
  });

  const usual = el('button', { class: 'choice', type: 'button' }, [t('keys.usual')]);
  usual.addEventListener('click', () => {
    getSession().settings.keys = { ...DEFAULT_KEYS };
    onChange();
  });

  const list = (keys: readonly StringKey[]): HTMLElement => el('ul', { class: 'keys-help__list' }, keys.map((k) => el('li', {}, [t(k)])));
  return {
    root: el('div', { class: 'keys-help' }, [
      el('div', { class: 'choices', role: 'group', 'aria-label': t('keys.keyboard') }, [
        el('span', { class: 'choices__label' }, [t('keys.keyboard')]),
        el('p', { class: 'overlay__fine' }, [t('keys.note')]),
        ...rows,
        status,
        usual,
      ]),
      el('p', { class: 'keys-help__head' }, [t('keys.gamepad')]),
      list(['keys.g.brake', 'keys.g.faders', 'keys.g.buttons', 'keys.g.look', 'keys.g.menus']),
    ]),
    sync(session) {
      for (const { action, name, button } of buttons) {
        const cap = keyCap(session.settings.keys[action], t('keys.space'));
        setText(button, button.dataset.waiting === 'true' ? '…' : cap);
        setAttr(button, 'aria-label', t('keys.change', { name, key: cap }));
      }
    },
  };
}
