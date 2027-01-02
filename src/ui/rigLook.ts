// The rig's name and paint card (Kelbo's visual push, 19 Dec 2026), opened
// from the career screen. Looks only: nothing here changes the well.
//
// The player types a name (blank keeps the default, "Sundog 11"), and for
// each part (mast and rails, drawworks and pumps, shacks) taps a colour. A
// small drawing of the rig at the top of the card takes the colours as they
// are tapped, and each part says its colour's name in words, so colour is
// never the only signal. Save keeps the look; Cancel or Escape leaves it as
// it was. "Stock paint" puts Sundog's colours back.

import { t, tDynamic } from '../data/strings';
import { loadRecord, longestStreak } from '../game/daily';
import { NAME_MAX, PAINT_PARTS, SWATCHES, cleanName, defaultRigName, nextStreakPaint, paintShown, stockPaint, streakDays, supporterOnly, swatchHex, type PaintPart, type RigLook, type SwatchId } from '../game/rigLook';
import { isSupporter } from '../game/supporter';
import { el, svg, setText } from './dom';

export interface RigLookRequest {
  /** The rig's number in the fleet (its default name comes from it). */
  uid: number;
  /** What kind of rig it is, in words ("Starter single"). */
  rigLabel: string;
  look: RigLook;
  onSave(look: RigLook): void;
  onCancel?(): void;
}

export interface RigLookCard {
  root: HTMLElement;
  show(request: RigLookRequest): void;
  hide(): void;
}

/** The little rig drawing: a lattice mast, a drawworks house and a shack, each in its part's colour. */
function rigDrawing(): { root: SVGSVGElement; paint(p: Record<PaintPart, SwatchId>): void } {
  const mast = svg('g', { 'stroke-width': 3, 'stroke-linecap': 'round', fill: 'none' }, [
    svg('path', { d: 'M54 96 L70 12 L86 96 M58 76 H82 M62 56 H78 M66 34 H74 M54 96 L82 76 L58 76 L78 56 L62 56 L74 34' }),
  ]);
  const machinery = svg('rect', { x: 92, y: 74, width: 34, height: 22, rx: 2 });
  const shack = svg('rect', { x: 6, y: 66, width: 40, height: 30, rx: 2 });
  const root = svg('svg', { class: 'rig-look__drawing', viewBox: '0 0 132 104', 'aria-hidden': 'true' }, [
    svg('rect', { class: 'rig-look__ground', x: 0, y: 96, width: 132, height: 8 }),
    svg('rect', { class: 'rig-look__floor', x: 46, y: 94, width: 48, height: 4 }),
    shack,
    svg('rect', { class: 'rig-look__window', x: 12, y: 72, width: 10, height: 8 }),
    machinery,
    mast,
  ]);
  return {
    root,
    paint(p) {
      mast.setAttribute('stroke', swatchHex(p.mast));
      machinery.setAttribute('fill', swatchHex(p.machinery));
      shack.setAttribute('fill', swatchHex(p.buildings));
    },
  };
}

export function createRigLookCard(): RigLookCard {
  let request: RigLookRequest | null = null;
  let paint = stockPaint();

  const title = el('h2', { id: 'rig-look-title', class: 'overlay__title', tabindex: -1 }, [t('rigLook.title')]);
  const rigLine = el('p', { class: 'overlay__fine' });
  const drawing = rigDrawing();
  const nameId = 'rig-look-name';
  const hintId = 'rig-look-hint';
  const name = el('input', {
    id: nameId,
    class: 'rig-look__name',
    type: 'text',
    maxlength: NAME_MAX * 2, // accents can take two code units; cleanName() counts letters
    autocomplete: 'off',
    autocapitalize: 'words',
    spellcheck: 'false',
    enterkeyhint: 'done',
    'aria-describedby': hintId,
  });
  const hint = el('p', { id: hintId, class: 'overlay__fine' });

  // One row of colours per part, with the chosen colour's name beside the heading.
  const rows = new Map<PaintPart, { buttons: Map<SwatchId, HTMLButtonElement>; chosen: HTMLElement }>();
  const parts = PAINT_PARTS.map((part) => {
    const chosen = el('span', { class: 'rig-look__chosen' });
    const heading = el('h3', { class: 'overlay__subtitle rig-look__part', id: `rig-look-${part}` }, [tDynamic(`rigLook.part.${part}`), chosen]);
    const buttons = new Map<SwatchId, HTMLButtonElement>();
    const grid = el('div', { class: 'rig-look__swatches', role: 'group', 'aria-labelledby': `rig-look-${part}` });
    for (const id of SWATCHES) {
      const b = el('button', { class: 'rig-look__swatch', type: 'button', 'aria-pressed': 'false', 'aria-label': tDynamic(`paint.swatch.${id}`) });
      // Set through the style object: the page's security policy blocks style="" attributes.
      b.style.setProperty('--swatch', swatchHex(id));
      b.addEventListener('click', () => {
        paint = { ...paint, [part]: id };
        refresh();
      });
      buttons.set(id, b);
      grid.append(b);
    }
    rows.set(part, { buttons, chosen });
    return el('section', { class: 'rig-look__group' }, [heading, grid]);
  });

  const stock = el('button', { class: 'choice rig-look__stock', type: 'button' }, [t('rigLook.stock')]);
  stock.addEventListener('click', () => {
    paint = stockPaint();
    refresh();
  });
  const streakNote = el('p', { class: 'overlay__fine' });
  const note = el('p', { class: 'overlay__fine' }, [t('rigLook.note')]);
  const save = el('button', { class: 'big-button', type: 'button' }, [t('rigLook.save')]);
  const cancel = el('button', { class: 'choice rig-look__cancel', type: 'button', 'data-back': true }, [t('rigLook.cancel')]);

  function refresh(): void {
    drawing.paint(paint);
    for (const [part, row] of rows) {
      for (const [id, b] of row.buttons) b.setAttribute('aria-pressed', String(paint[part] === id));
      setText(row.chosen, tDynamic(`paint.swatch.${paint[part]}`));
    }
  }

  function close(saved: boolean): void {
    const r = request;
    if (!r) return;
    root.hidden = true;
    request = null;
    if (saved) r.onSave({ name: cleanName(name.value), paint: { ...paint } });
    else r.onCancel?.();
  }
  save.addEventListener('click', () => close(true));
  cancel.addEventListener('click', () => close(false));
  name.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') name.blur();
  });

  const root = el('div', { class: 'overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rig-look-title', hidden: true }, [
    el('div', { class: 'overlay__card rig-look' }, [
      title,
      rigLine,
      drawing.root,
      el('label', { class: 'choices__label', for: nameId }, [t('rigLook.name')]),
      name,
      hint,
      ...parts,
      streakNote,
      stock,
      note,
      save,
      cancel,
    ]),
  ]);
  root.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') close(false);
  });

  return {
    root,
    show(r) {
      request = r;
      paint = paintShown({ ...stockPaint(), ...r.look.paint }, isSupporter());
      name.value = r.look.name;
      const fallback = defaultRigName(r.uid);
      name.placeholder = fallback;
      setText(rigLine, t('rigLook.rigLine', { name: r.look.name || fallback, rig: r.rigLabel }));
      setText(hint, t('rigLook.nameHint', { max: NAME_MAX, name: fallback }));
      // Supporter-only colours show only for a Supporter, and streak colours once earned
      // (or when the rig already wears one, from a save brought from another phone).
      const longest = longestStreak(loadRecord());
      const supporter = isSupporter();
      for (const row of rows.values()) for (const [id, b] of row.buttons) b.hidden = (supporterOnly(id) && !supporter) || (streakDays(id) > longest && !Object.values(paint).includes(id));
      const next = nextStreakPaint(longest);
      streakNote.hidden = next === null;
      if (next) setText(streakNote, t('rigLook.streak', { days: streakDays(next), paint: tDynamic(`paint.swatch.${next}`) }));
      refresh();
      root.hidden = false;
      // The title, not the name box: focusing a text box would pop the phone's keyboard over the colours.
      title.focus({ preventScroll: true });
    },
    hide() {
      root.hidden = true;
      request = null;
    },
  };
}
