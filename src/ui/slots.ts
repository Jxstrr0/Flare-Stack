// The Save slots group on the pause card: three slots, each keeping its own
// tour. The slot being played is ticked; tapping another saves this tour into
// its slot first, then opens that one (an empty slot starts a new tour on the
// Next well). Main reads the slots (they're in IndexedDB, so it's async) and
// calls show() with what it found.

import { t } from '../data/strings';
import { wellName } from '../game/wellname';
import { SLOT_NUMBERS, type SlotNo, type SlotRecord } from '../game/save/slots';
import { el, setAttr, setText } from './dom';
import type { SaveData } from '../game/save/migrations';
import { formatter, type Formatter, type Units } from './format';

export interface SlotControls {
  root: HTMLElement;
  show(records: SlotRecord[], active: SlotNo, units: Units, now: number): void;
  /** A line under the slots (a switch that couldn't save), or null to clear it. */
  note(text: string | null): void;
}

/** What a save holds, in a few words: its well and depth, then the career's wells and money. */
export function saveLine(save: SaveData, fmt: Formatter): string {
  const parts = [wellName(save.well), `${fmt.depth.value(save.tour.holeDepthFt)} ${fmt.depth.unit}`];
  const career = save.career;
  if (career) {
    const wells = career.wellsDrilled;
    parts.push(t(wells === 1 ? 'slots.wellsOne' : 'slots.wells', { n: wells }), fmt.money(career.money));
  }
  return parts.join(', ');
}

/** "Slot 1 (well, depth, 6 wells handed over, $2,680,000), Slot 3 (...)". */
export function slotLines(saves: { slot: SlotNo; save: SaveData }[], fmt: Formatter): string {
  return saves.map(({ slot, save }) => t('backup.fileSlot', { n: slot, save: saveLine(save, fmt) })).join(', ');
}

/** What this phone has in the slots a copy would replace, said beside it (nothing if they're all empty). */
export function hereLine(saves: { slot: SlotNo }[], here: SlotRecord[], fmt: Formatter): string {
  const same = here.filter((h) => saves.some((s) => s.slot === h.slot));
  return same.length === 0 ? '' : ` ${t('backup.here', { slots: slotLines(same, fmt) })}`;
}

/**
 * A tour put aside earlier that opens again, on the Saves page with a button
 * to bring it back (docs/SAVES.md, "A save that won't open").
 */
export function createAsideControls(save: SaveData, units: Units, onBring: () => void): HTMLElement {
  const bring = el('button', { class: 'choice', type: 'button' }, [t('slots.asideBring')]);
  bring.addEventListener('click', onBring);
  return el('div', { class: 'choices', role: 'group', 'aria-label': t('slots.asideTitle') }, [
    el('span', { class: 'choices__label' }, [t('slots.asideTitle')]),
    el('p', { class: 'overlay__fine' }, [t('slots.asideNote', { save: saveLine(save, formatter(units)) })]),
    bring,
  ]);
}

/** "just now", "12 min ago", "3 hr ago", "2 days ago". */
export function agoText(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / 60_000);
  if (min < 1) return t('slots.ago.now');
  if (min < 60) return t('slots.ago.min', { n: min });
  const hr = Math.floor(min / 60);
  if (hr < 24) return t('slots.ago.hr', { n: hr });
  return t('slots.ago.day', { n: Math.floor(hr / 24) });
}

export function createSlotControls(onPick: (slot: SlotNo) => void): SlotControls {
  const buttons = SLOT_NUMBERS.map((slot) => {
    const title = el('span', { class: 'slot__title' }, [t('slots.slot', { n: slot })]);
    const detail = el('span', { class: 'slot__detail' });
    const button = el('button', { class: 'choice slot', type: 'button', 'aria-pressed': 'false' }, [title, detail]);
    button.addEventListener('click', () => {
      if (button.getAttribute('aria-pressed') !== 'true') onPick(slot);
    });
    return { slot, button, detail };
  });
  const status = el('p', { class: 'savecode__status', role: 'status', 'aria-live': 'polite', 'data-tone': 'warn' });
  const root = el('div', { class: 'choices slots', role: 'group', 'aria-label': t('slots.title'), hidden: true }, [
    el('span', { class: 'choices__label' }, [t('slots.title')]),
    ...buttons.map((b) => b.button),
    el('p', { class: 'overlay__fine' }, [t('slots.note')]),
    status,
  ]);

  return {
    root,
    show(records, active, units, now) {
      const fmt = formatter(units);
      for (const { slot, button, detail } of buttons) {
        const record = records.find((r) => r.slot === slot);
        let text = t('slots.empty');
        if (record) {
          const { tour } = record.save;
          const depth = `${fmt.depth.value(tour.holeDepthFt)} ${fmt.depth.unit}`;
          const where = t(tour.mode === 'done' ? 'slots.done' : 'slots.summary', {
            well: wellName(record.save.well),
            depth,
          });
          text = `${where} · ${slot === active ? t('slots.playing') : agoText(now - record.savedAt)}`;
        }
        setText(detail, text);
        setAttr(button, 'aria-pressed', slot === active ? 'true' : 'false');
      }
      root.hidden = false;
    },
    note(text) {
      setText(status, text ?? '');
    },
  };
}
