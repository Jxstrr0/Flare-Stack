// The pause card's pages (Kelbo's polish pass, 19 Dec 2026).
//
// The pause card used to be one long scroll of every switch in the game. Now
// its first page is a short menu (Resume, Career, Daily tour, New tour, Saves,
// Settings) and each of those opens a page of its own inside the same card,
// with a Back button. The Settings page has tabs: Game, Sound, Display, About.
//
// This file only shows and hides pages and tabs; the switches themselves are
// the same groups they always were (sound.ts, graphics.ts, assists.ts, ...),
// built in screen.ts and handed in here.

import { t } from '../data/strings';
import { el, setAttr, setData, setText } from './dom';
import { icon, type IconName } from './icons';

/** A page of the pause card besides the first one. */
export type MenuPageId = 'settings' | 'saves' | 'newTour' | 'daily';

/** A tab on the Settings page. */
export type SettingsTabId = 'game' | 'sound' | 'display' | 'about';

/** A row on the menu page: a label, an optional short line beside it, and a chevron. */
export interface MenuItem {
  button: HTMLButtonElement;
  /** Sets the short line beside the label ('' hides it). */
  detail(text: string): void;
}

/** A button that opens a page (or the career screen): an icon, the label, a detail line, and a chevron. */
export function menuItem(label: string, onClick: () => void, iconName?: IconName): MenuItem {
  const detail = el('span', { class: 'menu-item__detail' });
  const button = el('button', { class: 'menu-item', type: 'button' }, [
    ...(iconName ? [icon(iconName)] : []),
    el('span', { class: 'menu-item__label' }, [label]),
    detail,
    el('span', { class: 'menu-item__chevron', 'aria-hidden': 'true' }),
  ]);
  button.addEventListener('click', onClick);
  return {
    button,
    detail(text) {
      setText(detail, text);
      detail.hidden = text === '';
    },
  };
}

export interface MenuPages {
  /** The card: the menu page and every other page, one showing at a time. */
  root: HTMLElement;
  /** Opens a page, or the menu page with null. Focus moves to the page's title. */
  show(id: MenuPageId | null): void;
  /** The page showing, or null for the menu page. */
  current(): MenuPageId | null;
  /** Opens a tab on the Settings page (and the page). */
  showTab(id: SettingsTabId): void;
  /**
   * Opens a page from somewhere else (the start screen): its Back button, and
   * Escape, call `back` instead of showing the menu page.
   */
  openFrom(id: MenuPageId, back: () => void): void;
  /** Goes back from the page showing: the menu page, or where openFrom came from. */
  back(): void;
}

export interface MenuParts {
  /** The menu page: the card's heading, Resume and the menu rows. */
  main: HTMLElement[];
  /** What each page holds (Settings holds its tabs instead). */
  pages: Record<Exclude<MenuPageId, 'settings'>, HTMLElement[]>;
  tabs: Record<SettingsTabId, HTMLElement[]>;
  /** Fine print at the foot of the menu page (version, copyright). */
  foot: HTMLElement[];
}

const PAGE_TITLE: Record<MenuPageId, 'menu.settings' | 'menu.saves' | 'menu.newTour' | 'daily.title'> = {
  settings: 'menu.settings',
  saves: 'menu.saves',
  newTour: 'menu.newTour',
  daily: 'daily.title',
};

const TAB_LABEL: Record<SettingsTabId, 'settings.tab.game' | 'settings.tab.sound' | 'settings.tab.display' | 'settings.tab.about'> = {
  game: 'settings.tab.game',
  sound: 'settings.tab.sound',
  display: 'settings.tab.display',
  about: 'settings.tab.about',
};

const TABS: readonly SettingsTabId[] = ['game', 'sound', 'display', 'about'];

export function createMenuPages(parts: MenuParts, titleId: string): MenuPages {
  let page: MenuPageId | null = null;
  let tab: SettingsTabId = 'game';
  /** The menu row that opened the page showing, to hand focus back to on Back. */
  let opener: HTMLElement | null = null;
  /** Set while a page was opened from outside the card (openFrom). */
  let backTo: (() => void) | null = null;

  const mainPage = el('section', { class: 'menu-page menu-page--main', 'aria-labelledby': titleId }, [
    ...parts.main,
    el('div', { class: 'menu-page__foot' }, parts.foot),
  ]);

  // --- The Settings tabs ----------------------------------------------------
  // A row of tabs (role="tablist"): arrow keys move between them, as a
  // screen reader expects. On a wide screen they stand down the left side.
  const tabButtons = new Map<SettingsTabId, HTMLButtonElement>();
  const tabPanels = new Map<SettingsTabId, HTMLElement>();
  const tabList = el('div', { class: 'menu-tabs', role: 'tablist', 'aria-label': t('menu.settings') });
  for (const id of TABS) {
    const button = el(
      'button',
      { class: 'menu-tab', type: 'button', role: 'tab', id: `settings-tab-${id}`, 'aria-controls': `settings-panel-${id}` },
      [t(TAB_LABEL[id])],
    );
    button.addEventListener('click', () => selectTab(id, false));
    button.addEventListener('keydown', (e) => {
      const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!step) return;
      e.preventDefault();
      const next = TABS[(TABS.indexOf(id) + step + TABS.length) % TABS.length] as SettingsTabId;
      selectTab(next, true);
    });
    tabButtons.set(id, button);
    tabList.append(button);
    const panel = el(
      'div',
      { class: `menu-panel menu-panel--${id}`, role: 'tabpanel', id: `settings-panel-${id}`, 'aria-labelledby': `settings-tab-${id}` },
      parts.tabs[id],
    );
    tabPanels.set(id, panel);
  }
  function selectTab(id: SettingsTabId, focus: boolean): void {
    tab = id;
    for (const [other, button] of tabButtons) {
      const on = other === id;
      setAttr(button, 'aria-selected', on ? 'true' : 'false');
      // Only the chosen tab is in the Tab order; the arrows reach the rest.
      setAttr(button, 'tabindex', on ? '0' : '-1');
      (tabPanels.get(other) as HTMLElement).hidden = !on;
    }
    if (focus) tabButtons.get(id)?.focus();
  }
  selectTab(tab, false);

  // --- The other pages: a Back button and a title over their groups ----------
  const pageTitles = new Map<MenuPageId, HTMLElement>();
  const pageRoots = new Map<MenuPageId, HTMLElement>();
  for (const id of Object.keys(PAGE_TITLE) as MenuPageId[]) {
    const back = el('button', { class: 'menu-back', type: 'button', 'aria-label': t('menu.back') }, [
      el('span', { class: 'menu-back__chevron', 'aria-hidden': 'true' }),
    ]);
    back.addEventListener('click', () => goBack());
    const title = el('h2', { class: 'overlay__title menu-page__title', id: `menu-title-${id}`, tabindex: '-1' }, [
      t(PAGE_TITLE[id]),
    ]);
    pageTitles.set(id, title);
    const body =
      id === 'settings'
        ? [tabList, el('div', { class: 'menu-panels' }, [...tabPanels.values()])]
        : [el('div', { class: 'menu-page__body' }, parts.pages[id as Exclude<MenuPageId, 'settings'>])];
    const section = el(
      'section',
      { class: `menu-page menu-page--${id}`, 'aria-labelledby': `menu-title-${id}`, hidden: true },
      [el('div', { class: 'menu-page__head' }, [back, title]), ...body],
    );
    pageRoots.set(id, section);
  }

  const root = el('div', { class: 'overlay__card menu', 'data-page': 'main' }, [mainPage, ...pageRoots.values()]);

  function goBack(): void {
    const to = backTo;
    backTo = null;
    if (to) to();
    else show(null);
  }

  function show(id: MenuPageId | null): void {
    if (id === null) backTo = null;
    if (id === page) return;
    const from = page;
    page = id;
    mainPage.hidden = id !== null;
    for (const [other, section] of pageRoots) section.hidden = other !== id;
    setData(root, 'page', id ?? 'main');
    root.scrollTop = 0;
    if (id) {
      if (from === null && document.activeElement instanceof HTMLElement && mainPage.contains(document.activeElement)) {
        opener = document.activeElement;
      }
      pageTitles.get(id)?.focus();
    } else {
      // Back on the menu page: focus returns to the row that opened the page.
      opener?.focus();
      opener = null;
    }
  }

  return {
    root,
    show,
    current: () => page,
    showTab(id) {
      show('settings');
      selectTab(id, false);
    },
    openFrom(id, back) {
      show(id);
      opener = null;
      backTo = back;
    },
    back: goBack,
  };
}
