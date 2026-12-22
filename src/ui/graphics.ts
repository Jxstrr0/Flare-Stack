// The Graphics group on the pause card: how the cab window draws the rig
// (Auto, Full, Lite or Flat, plan v2's quality tiers and no-3D tier) and how
// often it draws (60 a second, or 30 to save battery and heat), plus plain
// gauge colours and keeping the screen awake (the Display tab). Kept apart
// from screen.ts like the Sound group, so the pause card can grow without
// clashes.

import { t, type StringKey } from '../data/strings';
import type { Session } from '../game/session';
import type { FrameCap, GraphicsChoice } from '../render/tiers';
import { el, setAttr } from './dom';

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

  // On-off pairs: plain gauges, keeping the screen awake, gloves mode and cab shake.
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
  const plain = pair('display.gaugesPlain', 'display.gaugesOwn', (v) => (getSession().settings.plainGauges = v));
  const awake = pair('display.awakeOn', 'display.awakeOff', (v) => (getSession().settings.awake = v));
  const gloves = pair('display.glovesOn', 'display.glovesOff', (v) => (getSession().settings.gloves = v));
  const shake = pair('display.shakeOn', 'display.shakeOff', (v) => (getSession().settings.shake = v));

  const moves = pair('display.movesOn', 'display.movesOff', (v) => (getSession().settings.rigMoves = v));

  const root = el('div', { class: 'graphics' }, [
    el('div', { class: 'choices choices--grid', role: 'group', 'aria-label': t('graphics.title') }, [
      el('span', { class: 'choices__label' }, [t('graphics.title')]),
      ...choiceButtons.map((c) => c.b),
    ]),
    el('p', { class: 'overlay__fine' }, [t('graphics.note')]),
    el('div', { class: 'choices choices--grid', role: 'group', 'aria-label': t('graphics.fps') }, [
      el('span', { class: 'choices__label' }, [t('graphics.fps')]),
      ...capButtons.map((c) => c.b),
    ]),
    el('div', { class: 'choices', role: 'group', 'aria-label': t('display.gauges') }, [
      el('span', { class: 'choices__label' }, [t('display.gauges')]),
      plain.off,
      plain.on,
    ]),
    el('p', { class: 'overlay__fine' }, [t('display.gaugesNote')]),
    el('div', { class: 'choices', role: 'group', 'aria-label': t('display.awake') }, [
      el('span', { class: 'choices__label' }, [t('display.awake')]),
      awake.on,
      awake.off,
    ]),
    el('p', { class: 'overlay__fine' }, [t('display.awakeNote')]),
    el('div', { class: 'choices', role: 'group', 'aria-label': t('display.gloves') }, [
      el('span', { class: 'choices__label' }, [t('display.gloves')]),
      gloves.off,
      gloves.on,
    ]),
    el('p', { class: 'overlay__fine' }, [t('display.glovesNote')]),
    el('div', { class: 'choices', role: 'group', 'aria-label': t('display.shake') }, [
      el('span', { class: 'choices__label' }, [t('display.shake')]),
      shake.on,
      shake.off,
    ]),
    el('p', { class: 'overlay__fine' }, [t('display.shakeNote')]),
    el('div', { class: 'choices', role: 'group', 'aria-label': t('display.moves') }, [
      el('span', { class: 'choices__label' }, [t('display.moves')]),
      moves.on,
      moves.off,
    ]),
    el('p', { class: 'overlay__fine' }, [t('display.movesNote')]),
  ]);

  return {
    root,
    sync(session) {
      const g = session.settings.graphics;
      for (const c of choiceButtons) setAttr(c.b, 'aria-pressed', g.choice === c.choice ? 'true' : 'false');
      for (const c of capButtons) setAttr(c.b, 'aria-pressed', g.fps === c.fps ? 'true' : 'false');
      const s = session.settings;
      setAttr(plain.on, 'aria-pressed', s.plainGauges ? 'true' : 'false');
      setAttr(plain.off, 'aria-pressed', s.plainGauges ? 'false' : 'true');
      setAttr(awake.on, 'aria-pressed', s.awake ? 'true' : 'false');
      setAttr(awake.off, 'aria-pressed', s.awake ? 'false' : 'true');
      setAttr(gloves.on, 'aria-pressed', s.gloves ? 'true' : 'false');
      setAttr(gloves.off, 'aria-pressed', s.gloves ? 'false' : 'true');
      setAttr(shake.on, 'aria-pressed', s.shake ? 'true' : 'false');
      setAttr(shake.off, 'aria-pressed', s.shake ? 'false' : 'true');
      setAttr(moves.on, 'aria-pressed', s.rigMoves ? 'true' : 'false');
      setAttr(moves.off, 'aria-pressed', s.rigMoves ? 'false' : 'true');
    },
  };
}
