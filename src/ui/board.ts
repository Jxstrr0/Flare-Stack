// The daily tour's leaderboard on the Daily tour page (docs/DAILY.md): the
// day's top ten, your place, and joining or leaving. The rules and the calls
// are in src/game/board.ts.

import { t } from '../data/strings';
import { board, NAME_MAX, type BoardRow, type Trouble } from '../game/board';
import { dayBefore, type DailyDate } from '../game/daily';
import { el, setData, setText } from './dom';
import { num } from './format';
import { createTabs } from './menu';

/** One line on where the player stands that day: for the board, and for the report's score box. */
export function placeLine(date: DailyDate): string {
  if (!board.joined) return t('board.notJoined');
  if (board.refused) return t('board.trouble.name');
  const seen = board.seen(date);
  if (seen?.place != null) return t('board.place', { place: num(seen.place), players: num(seen.players) });
  return board.waiting(date) ? t('board.waiting') : t('board.noScore');
}

/** What it says under a day's list. */
function underLine(date: DailyDate): string {
  const seen = board.seen(date);
  if (!seen) return board.trouble ? '' : t('board.loading');
  if (seen.players === 0) return t(date === board.today() ? 'board.empty' : 'board.emptyBefore');
  return board.joined ? placeLine(date) : t('board.players', { players: num(seen.players) });
}

/** One row. The server never says whose a row is, so your own is matched by your place and name. */
function rowItem(row: BoardRow, place: number | null): HTMLElement {
  const mine = row.rank === place && row.name === board.name;
  const marks = [mine ? t('board.you') : '', row.assisted ? t('report.assisted') : ''].filter(Boolean).join(' · ');
  return el('li', { class: 'board__row', 'data-mine': mine }, [
    el('span', { class: 'board__rank' }, [num(row.rank)]),
    el('span', { class: 'board__name' }, [row.name || t('board.nameless'), ...(marks ? [' ', el('small', {}, [marks])] : [])]),
    el('span', {}, [num(row.score)]),
  ]);
}

/** One day's list, and a function that redraws it. */
function dayPanel(date: DailyDate): { root: HTMLElement; sync(): void } {
  const list = el('ol', { class: 'board__rows' });
  const place = el('p', { class: 'overlay__fine' });
  return {
    root: el('div', { class: 'choices' }, [list, place]),
    sync() {
      const seen = board.seen(date);
      list.replaceChildren(...(seen?.rows ?? []).map((r) => rowItem(r, seen?.place ?? null)));
      list.hidden = !list.firstChild;
      setText(place, underLine(date));
      place.hidden = !place.textContent;
    },
  };
}

export function createBoardControls(): HTMLElement {
  const today = board.today();
  const days = { today, yesterday: dayBefore(today) };
  const panels = { today: dayPanel(days.today), yesterday: dayPanel(days.yesterday) };
  const tabs = createTabs(
    'board',
    t('board.title'),
    [
      { id: 'today', label: t('board.today'), content: [panels.today.root] },
      { id: 'yesterday', label: t('board.yesterday'), content: [panels.yesterday.root] },
    ],
    (id) => void board.refresh(days[id]),
  );
  const refresh = (): void => void board.refresh(days[tabs.current()]);

  // Joining, or changing the name: one box for both.
  const about = el('p', { class: 'overlay__fine' }, [t('board.about')]);
  const box = el('input', {
    class: 'savecode__box board__box',
    id: 'board-name',
    type: 'text',
    autocomplete: 'off',
    spellcheck: 'false',
    maxlength: NAME_MAX,
    'aria-describedby': 'board-status',
  });
  const label = el('label', { class: 'savecode__label', for: 'board-name' }, [t('board.name')]);
  const save = el('button', { class: 'choice', type: 'submit' });
  const form = el('form', { class: 'choices' }, [about, label, box, save]);
  const as = el('p', { class: 'overlay__fine' });
  const rename = el('button', { class: 'choice', type: 'button' }, [t('board.rename')]);
  const leave = el('button', { class: 'choice', type: 'button' }, [t('board.leave')]);
  const status = el('p', { class: 'savecode__status', id: 'board-status', role: 'status', 'aria-live': 'polite' });

  let renaming = false;
  let busy = false;
  /** Why the name wasn't taken, or leaving didn't work. */
  let refusal: Trouble = '';
  function sync(): void {
    panels.today.sync();
    panels.yesterday.sync();
    const { joined } = board;
    form.hidden = joined && !renaming;
    about.hidden = joined;
    as.hidden = rename.hidden = leave.hidden = !joined || renaming;
    setText(as, t('board.as', { name: board.name }));
    setText(save, t(joined ? 'board.save' : 'board.join'));
    for (const button of [save, rename, leave]) button.disabled = busy;
    const trouble = refusal || board.trouble;
    setText(status, busy ? t('board.busy') : trouble ? t(`board.trouble.${trouble}`) : '');
    setData(status, 'tone', trouble && !busy ? 'warn' : 'ok');
  }
  /** Runs a call with the buttons off; afterwards focus goes somewhere still on the page. */
  async function run(call: () => Promise<Trouble>, next: () => HTMLElement): Promise<void> {
    if (busy) return;
    busy = true;
    sync();
    refusal = await call();
    busy = false;
    if (!refusal) renaming = false;
    sync();
    if (!refusal) refresh();
    const to = refusal ? box : next();
    // On a failed Leave the box isn't showing: focus stays with the button.
    (to.offsetParent ? to : leave).focus({ preventScroll: true });
  }
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    void run(() => board.join(box.value), () => rename);
  });
  rename.addEventListener('click', () => {
    renaming = true;
    box.value = board.name;
    sync();
    box.focus();
  });
  leave.addEventListener('click', () => {
    box.value = '';
    void run(() => board.leave(), () => box);
  });

  const root = el('div', { class: 'choices board', role: 'group', 'aria-label': t('board.title') }, [
    el('span', { class: 'choices__label' }, [t('board.title')]),
    tabs.list,
    ...tabs.panels.values(),
    form,
    as,
    rename,
    leave,
    status,
  ]);
  board.listen('page', sync);
  sync();
  // Nothing is fetched until the page with the board on it is opened.
  new IntersectionObserver((seen) => {
    if (seen.some((s) => s.isIntersecting)) refresh();
  }).observe(root);
  return root;
}
