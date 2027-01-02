// The Graphics group on the pause card: how the cab window draws the rig
// (Auto, Full, Lite or Flat, plan v2's quality tiers and no-3D tier) and how
// often it draws (60 a second, or 30 to save battery and heat), plus plain
// gauge colours and keeping the screen awake (the Display tab). Kept apart
// from screen.ts like the Sound group, so the pause card can grow without
// clashes.

import { t, tDynamic, type StringKey } from '../data/strings';
import type { Session } from '../game/session';
import type { FrameCap, GraphicsChoice } from '../render/tiers';
import { el, setAttr } from './dom';
import { TEXT_SCALE, type TextSize } from './layout';
import { switchRow } from './menu';
import { canFillScreen, fillsScreen, toggleFullScreen } from './fullscreen';

export interface GraphicsControls {
  root: HTMLElement;
  /** Shows the session's choices (call while the pause card is open). */
  sync(session: Session): void;
}

const CHOICES: { choice: GraphicsChoice; label: StringKey }[] = [
  { choice: 'auto', label: 'graphics.auto' },
  { choice: 'full', label: 'graphics.full' },
  { choice: 'lite', label: 'graphics.lite' },
  { choice: 'flat', label: 'graphics.flat' },
];

const CAPS: { fps: FrameCap; label: StringKey }[] = [
  { fps: 60, label: 'graphics.fps60' },
  { fps: 30, label: 'graphics.fps30' },
];

export function createGraphicsControls(getSession: () => Session, onChange: () => void): GraphicsControls {
  const choiceButtons = CHOICES.map(({ choice, label }) => {
    const b = el('button', { class: 'choice', type: 'button' }, [t(label)]);
    b.addEventListener('click', () => {
      getSession().settings.graphics.choice = choice;
      onChange();
    });
    return { choice, b };
  });
  const capButtons = CAPS.map(({ fps, label }) => {
    const b = el('button', { class: 'choice', type: 'button' }, [t(label)]);
    b.addEventListener('click', () => {
      getSession().settings.graphics.fps = fps;
      onChange();
    });
    return { fps, b };
  });

  // Gauge colours: their own, or plain.
  const pair = (on: StringKey, off: StringKey, set: (v: boolean) => void): { on: HTMLButtonElement; off: HTMLButtonElement } => {
    const make = (label: StringKey, v: boolean): HTMLButtonElement => {
      const b = el('button', { class: 'choice', type: 'button' }, [t(label)]);
      b.addEventListener('click', () => {
        set(v);
        onChange();
      });
      return b;
    };
    return { on: make(on, true), off: make(off, false) };
  };
  const full = switchRow(t('display.full'), '', toggleFullScreen);
  const plain = pair('display.gaugesPlain', 'display.gaugesOwn', (v) => (getSession().settings.plainGauges = v));
  full.hidden = !canFillScreen();
  // On/off settings, each a switch with a line on what it does.
  const toggles = (
    [
      ['awake', 'display.awake', 'display.awakeNote'],
      ['shake', 'display.shake', 'display.shakeNote'],
      ['rigMoves', 'display.moves', 'display.movesNote'],
    ] as const
  ).map(([key, label, note]) => {
    const b = switchRow(t(label), t(note), () => {
      const s = getSession().settings;
      s[key] = !s[key];
      onChange();
    });
    return { key, b };
  });

  const sizes = (Object.keys(TEXT_SCALE) as TextSize[]).map((size) => {
    const b = el('button', { class: 'choice', type: 'button' }, [tDynamic(`display.text.${size}`)]);
    b.addEventListener('click', () => {
      getSession().settings.textSize = size;
      onChange();
      // Everything above just grew or shrank: keep the button under the finger.
      requestAnimationFrame(() => b.scrollIntoView({ block: 'nearest' }));
    });
    return { size, b };
  });

  const root = el('div', { class: 'graphics' }, [
    el('div', { class: 'choices choices--grid', role: 'group', 'aria-label': t('display.text') }, [
      el('span', { class: 'choices__label' }, [t('display.text')]),
      ...sizes.map((c) => c.b),
    ]),
    el('p', { class: 'overlay__fine' }, [t('display.textNote')]),
    el('div', { class: 'choices choices--grid', role: 'group', 'aria-label': t('graphics.title') }, [
      el('span', { class: 'choices__label' }, [t('graphics.title')]),
      ...choiceButtons.map((c) => c.b),
    ]),
    el('p', { class: 'overlay__fine' }, [t('graphics.note')]),
    el('div', { class: 'choices choices--grid', role: 'group', 'aria-label': t('graphics.fps') }, [
      el('span', { class: 'choices__label' }, [t('graphics.fps')]),
      ...capButtons.map((c) => c.b),
    ]),
    el('div', { class: 'choices choices--grid', role: 'group', 'aria-label': t('display.gauges') }, [
      el('span', { class: 'choices__label' }, [t('display.gauges')]),
      plain.off,
      plain.on,
    ]),
    el('p', { class: 'overlay__fine' }, [t('display.gaugesNote')]),
    el('div', { class: 'choices', role: 'group', 'aria-label': t('display.more') }, [
      el('span', { class: 'choices__label' }, [t('display.more')]),
      full,
      ...toggles.map((x) => x.b),
    ]),
  ]);

  return {
    root,
    sync(session) {
      const g = session.settings.graphics;
      for (const c of choiceButtons) setAttr(c.b, 'aria-pressed', g.choice === c.choice ? 'true' : 'false');
      for (const c of sizes) setAttr(c.b, 'aria-pressed', session.settings.textSize === c.size ? 'true' : 'false');
      for (const c of capButtons) setAttr(c.b, 'aria-pressed', g.fps === c.fps ? 'true' : 'false');
      const s = session.settings;
      setAttr(plain.on, 'aria-pressed', s.plainGauges ? 'true' : 'false');
      setAttr(plain.off, 'aria-pressed', s.plainGauges ? 'false' : 'true');
      for (const x of toggles) setAttr(x.b, 'aria-pressed', s[x.key] ? 'true' : 'false');
      setAttr(full, 'aria-pressed', fillsScreen() ? 'true' : 'false');
    },
  };
}
