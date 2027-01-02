// The Sound group on the pause card: one volume slider each for alarms, the
// radio, the machinery and the region music (plan v2: separate sliders). Letting go of a slider plays a short sample at its new
// level. Kept apart from screen.ts so the pause card can grow without clashes.

import { t, type StringKey } from '../data/strings';
import { canPlaySilenced, type Bus } from '../audio/synth';
import type { Session } from '../game/session';
import { canBuzz } from '../audio/haptics';
import { el, setAttr, setText } from './dom';

export interface SoundControls {
  root: HTMLElement;
  /** Shows the session's levels (call while the pause card is open). */
  sync(session: Session): void;
}

const SLIDERS: { bus: Bus; label: StringKey }[] = [
  { bus: 'alarms', label: 'sound.alarms' },
  { bus: 'radio', label: 'sound.radio' },
  { bus: 'machinery', label: 'sound.machinery' },
  { bus: 'music', label: 'sound.music' },
];

/** What a slider's level reads as: "Off" or a percentage. */
function levelText(v: number): string {
  return v <= 0 ? t('sound.off') : t('sound.level', { pct: Math.round(v * 100) });
}

/** One tap for silence, and back to the sliders' own levels. Used on the pause card's front and on the Sound tab. */
export function createMuteButton(getSession: () => Session, onChange: () => void): { button: HTMLButtonElement; sync(session: Session): void } {
  const button = el('button', { class: 'choice', type: 'button' });
  button.addEventListener('click', () => {
    const s = getSession().settings;
    s.muted = !s.muted;
    onChange();
  });
  return { button, sync: (session) => setText(button, t(session.settings.muted ? 'sound.unmute' : 'sound.mute')) };
}

export function createSoundControls(
  getSession: () => Session,
  onChange: () => void,
  onPreview: (bus: Bus) => void,
): SoundControls {
  const rows = SLIDERS.map(({ bus, label }) => {
    const id = `sound-${bus}`;
    const value = el('span', { class: 'sound__value', 'aria-hidden': 'true' });
    const input = el('input', { class: 'sound__slider', id, type: 'range', min: 0, max: 100, step: 10 });
    input.addEventListener('input', () => {
      const v = Number(input.value) / 100;
      const s = getSession().settings;
      s.sound[bus] = v;
      s.muted = false; // moving a slider is asking to hear it
      setText(value, levelText(v));
      input.setAttribute('aria-valuetext', levelText(v));
    });
    // Saved and sampled once the slider is let go, not on every step of a drag.
    input.addEventListener('change', () => {
      onChange();
      onPreview(bus);
    });
    const row = el('div', { class: 'sound__row' }, [
      el('label', { class: 'sound__label', for: id }, [t(label)]),
      value,
      input,
    ]);
    return { bus, input, value, row };
  });

  // Phone buzz on alarms: a switch, shown only where the browser can buzz
  // (Android; iPhone browsers can't).
  const buzz = el('button', { class: 'choice', type: 'button', 'aria-pressed': 'true', hidden: !canBuzz() }, [t('sound.buzz')]);
  buzz.addEventListener('click', () => {
    const s = getSession().settings;
    s.haptics = !s.haptics;
    setAttr(buzz, 'aria-pressed', s.haptics ? 'true' : 'false');
    onChange();
    if (s.haptics) navigator.vibrate?.(70);
  });

  // The iPhone's silent switch: shown only where Safari lets a page play through it.
  const silent = el('button', { class: 'choice', type: 'button', 'aria-pressed': 'false', hidden: !canPlaySilenced() }, [t('sound.silent')]);
  silent.addEventListener('click', () => {
    const s = getSession().settings;
    s.silentToo = !s.silentToo;
    onChange();
  });
  const silentNote = el('p', { class: 'overlay__fine', hidden: silent.hidden }, [t('sound.silentNote')]);

  const mute = createMuteButton(getSession, onChange);
  const root = el('div', { class: 'choices sound', role: 'group', 'aria-label': t('sound.title') }, [
    el('span', { class: 'choices__label' }, [t('sound.title')]),
    ...rows.map((r) => r.row),
    mute.button,
    buzz,
    silent,
    silentNote,
  ]);

  return {
    root,
    sync(session) {
      mute.sync(session);
      for (const r of rows) {
        const v = session.settings.sound[r.bus];
        // Don't fight a finger that is mid-drag.
        if (document.activeElement !== r.input) r.input.value = String(Math.round(v * 100));
        setText(r.value, levelText(v));
        r.input.setAttribute('aria-valuetext', levelText(v));
      }
      setAttr(buzz, 'aria-pressed', session.settings.haptics ? 'true' : 'false');
      setAttr(silent, 'aria-pressed', session.settings.silentToo ? 'true' : 'false');
    },
  };
}
