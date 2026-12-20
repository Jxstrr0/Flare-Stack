// Dev mode on the Settings page's About tab (Kelbo, 20 Dec 2026, for
// playtesting): cash and reputation boosts, and an Unlock all switch.
//
// Hidden from players: it shows only after the version line on the About tab
// is tapped seven times (or the address has ?dev=1), and that is remembered
// in localStorage `flarestack.dev` until "Hide dev mode". Anything used here
// marks the career (career.dev, src/game/career.ts), so its reports and
// share cards say "Dev mode" and the Passport gets no stamp from it.
// Kept apart from screen.ts like the Sound and Assists groups.

import { t } from '../data/strings';
import careerTuning from '../data/tuning/career.json';
import { devBoost, devUnlockAll, type Career } from '../game/career';
import type { Session } from '../game/session';
import { el, setAttr, setText } from './dom';
import { formatter, num } from './format';

const KEY = 'flarestack.dev';
/** Taps on the version line that open dev mode. */
const TAPS = 7;

function remembered(): boolean {
  try {
    return localStorage.getItem(KEY) === '1' || new URLSearchParams(location.search).get('dev') === '1';
  } catch {
    return false;
  }
}

function remember(on: boolean): void {
  try {
    if (on) localStorage.setItem(KEY, '1');
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode: dev mode lasts until the page closes.
  }
}

export interface DevControls {
  /** The group, hidden until dev mode is opened. */
  root: HTMLElement;
  /** Shows the career's Unlock all state (call while the pause card is open). */
  sync(session: Session): void;
  /** Makes `line` the secret: tapping it seven times opens dev mode. */
  secret(line: HTMLElement): void;
}

export function createDevControls(getSession: () => Session, onChange: () => void): DevControls {
  const money = formatter('oilfield').money;
  const status = el('p', { class: 'savecode__status', role: 'status', 'aria-live': 'polite' });
  /** Changes the career if there is one, saves, and says what happened. */
  const change = (fn: (career: Career) => Career, said: (career: Career) => string): void => {
    const session = getSession();
    if (!session.career) {
      setText(status, t('dev.noCareer'));
      return;
    }
    session.career = fn(session.career);
    onChange();
    setText(status, said(session.career));
    sync(session);
  };
  const moneyButtons = careerTuning.dev.money.map((dollars) => {
    const b = el('button', { class: 'choice', type: 'button' }, [t('dev.addMoney', { money: money(dollars) })]);
    b.addEventListener('click', () =>
      change(
        (c) => devBoost(c, { money: dollars }),
        (c) => t('dev.didMoney', { money: money(dollars), total: money(c.money) }),
      ),
    );
    return b;
  });
  const repButtons = careerTuning.dev.reputation.map((points) => {
    const b = el('button', { class: 'choice', type: 'button' }, [t('dev.addRep', { n: num(points) })]);
    b.addEventListener('click', () =>
      change(
        (c) => devBoost(c, { reputation: points }),
        (c) => t('dev.didRep', { n: num(c.reputation) }),
      ),
    );
    return b;
  });
  const unlock = ([true, false] as const).map((on) => {
    const b = el('button', { class: 'choice', type: 'button', 'aria-pressed': 'false' }, [t(on ? 'dev.unlockOn' : 'dev.unlockOff')]);
    b.addEventListener('click', () =>
      change(
        (c) => devUnlockAll(c, on),
        () => t(on ? 'dev.didUnlockOn' : 'dev.didUnlockOff'),
      ),
    );
    return { on, b };
  });
  const hide = el('button', { class: 'choice', type: 'button' }, [t('dev.hide')]);
  hide.addEventListener('click', () => {
    remember(false);
    root.hidden = true;
  });

  const group = (label: string, buttons: HTMLElement[]): HTMLElement =>
    el('div', { class: 'choices', role: 'group', 'aria-label': label }, [el('span', { class: 'choices__label' }, [label]), ...buttons]);
  const root = el('div', { class: 'dev', hidden: !remembered() }, [
    el('p', { class: 'choices__label' }, [t('dev.title')]),
    el('p', { class: 'overlay__fine' }, [t('dev.note')]),
    group(t('dev.money'), moneyButtons),
    group(t('dev.reputation'), repButtons),
    group(
      t('dev.unlock'),
      unlock.map((u) => u.b),
    ),
    el('p', { class: 'overlay__fine' }, [t('dev.unlockNote')]),
    status,
    hide,
  ]);

  function sync(session: Session): void {
    const on = session.career?.dev?.unlockAll ?? false;
    for (const u of unlock) setAttr(u.b, 'aria-pressed', u.on === on ? 'true' : 'false');
  }

  return {
    root,
    sync,
    secret(line) {
      let taps = 0;
      let last = 0;
      line.addEventListener('click', () => {
        const now = Date.now();
        // Seven taps in a row, each within two seconds of the last.
        taps = now - last < 2000 ? taps + 1 : 1;
        last = now;
        if (taps < TAPS || !root.hidden) return;
        remember(true);
        root.hidden = false;
        setText(status, t('dev.shown'));
      });
    },
  };
}
