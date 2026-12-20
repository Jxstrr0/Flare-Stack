// The start screen (Kelbo's polish pass, 19 Dec 2026; he picked "Night rig").
//
// The game opens on a single rig at night on the prairie, the flare stack
// burning beside it, with the menu over it: Continue (or Start, the first
// time), Career, Daily tour, Saves and Settings, and Credits in the fine print.
// The drawing is a small SVG bundled into the page, so it shows at once, even
// offline and on the Flat graphics setting. The live 3D rig then fades in over
// it (`sceneHost`), drawn by the cab window's stage from a camera shot
// (src/render/titleShot.ts), wherever the phone can draw 3D.
//
// Like every screen, it only reads the session (through the view main.ts
// hands it) and calls back; it never changes the game itself.

import { t } from '../data/strings';
import { el, setText } from './dom';
import { icon, type IconName } from './icons';
import { mapleLeaf } from './screen';
import sceneSvg from './titleScene.svg?raw';

export interface TitleHooks {
  onContinue(): void;
  onCareer(): void;
  onDaily(): void;
  onSaves(): void;
  onSettings(): void;
  /** The credits; no Credits link without it. */
  onCredits?: () => void;
}

/** What the menu says, worked out by main.ts. */
export interface TitleView {
  /** True for a player with nothing played yet: Continue reads "Start your first tour". */
  fresh: boolean;
  /** The line under Continue: the well and depth, or the first tour's name. */
  continueDetail: string;
  /** The line under Career ('' for none). */
  careerDetail: string;
  /** Whether the daily tour can be played here (not on a test scene). */
  daily: boolean;
  /** The line under Saves: the slot being played. */
  savesDetail: string;
}

export interface TitleScreen {
  root: HTMLElement;
  /** Where the live 3D rig's canvas goes, between the drawing and the menu. */
  sceneHost: HTMLElement;
  show(view: TitleView): void;
  hide(): void;
  readonly shown: boolean;
}

/** A menu button with a name and a short line under it. */
function titleButton(
  kind: string,
  onClick: () => void,
  iconName?: IconName,
): { button: HTMLButtonElement; name: HTMLElement; detail: HTMLElement } {
  const name = el('span', { class: 'title__name' });
  const detail = el('span', { class: 'title__detail' });
  const button = el('button', { class: `title__button title__button--${kind}`, type: 'button' }, [
    ...(iconName ? [icon(iconName)] : []),
    el('span', { class: 'title__words' }, [name, detail]),
  ]);
  button.addEventListener('click', onClick);
  return { button, name, detail };
}

export function createTitleScreen(hooks: TitleHooks): TitleScreen {
  // Our own drawing, from the bundle (never anything a player typed).
  const art = el('div', { class: 'title__scene' });
  art.innerHTML = sceneSvg;
  const sceneHost = el('div', { class: 'title__live', 'aria-hidden': 'true' });

  const go = titleButton('continue', () => hooks.onContinue());
  go.button.append(el('span', { class: 'title__chevron', 'aria-hidden': 'true' }));
  const career = titleButton('career', () => hooks.onCareer(), 'career');
  const daily = titleButton('daily', () => hooks.onDaily(), 'daily');
  const saves = titleButton('saves', () => hooks.onSaves(), 'saves');
  const settings = titleButton('settings', () => hooks.onSettings(), 'settings');
  setText(career.name, t('career.button'));
  setText(daily.name, t('daily.title'));
  setText(daily.detail, t('title.dailyDetail'));
  setText(saves.name, t('menu.saves'));
  setText(settings.name, t('menu.settings'));
  settings.detail.hidden = true;

  const credits = el('button', { class: 'title__link', type: 'button' }, [t('title.credits')]);
  credits.addEventListener('click', () => hooks.onCredits?.());
  const creditsDot = el('span', {}, [' · ']);
  credits.hidden = creditsDot.hidden = !hooks.onCredits;

  const root = el('section', { class: 'title', 'aria-labelledby': 'title-name', hidden: true }, [
    art,
    sceneHost,
    el('header', { class: 'title__head' }, [
      el('p', { class: 'title__studio' }, [t('game.studio')]),
      el('h1', { class: 'title__wordmark', id: 'title-name' }, [t('game.title')]),
      el('p', { class: 'title__tagline' }, [t('title.tagline')]),
    ]),
    el('nav', { class: 'title__menu', 'aria-label': t('title.menu') }, [
      go.button,
      el('div', { class: 'title__grid' }, [career.button, daily.button, saves.button, settings.button]),
      el('p', { class: 'title__fine' }, [
        el('span', {}, [t('game.version', { version: __APP_VERSION__ })]),
        creditsDot,
        credits,
        el('span', { class: 'title__copy' }, [t('game.copyright', { year: 2026 })]),
      ]),
      el('p', { class: 'title__fine title__made' }, [t('game.made'), mapleLeaf()]),
    ]),
  ]);

  // The drawing fills the screen: cropped at the sides on a tall phone, or
  // whole with the sky carried out to the edges on a wide screen (style.css).
  const wide = window.matchMedia('(min-aspect-ratio: 4/3)');
  const fit = (): void => {
    art.querySelector('svg')?.setAttribute('preserveAspectRatio', wide.matches ? 'xMidYMax meet' : 'xMidYMax slice');
  };
  wide.addEventListener('change', fit);
  fit();

  let shown = false;
  let opened = false;
  return {
    root,
    sceneHost,
    get shown() {
      return shown;
    },
    show(view) {
      setText(go.name, view.fresh ? t('title.start') : t('title.continue'));
      setText(go.detail, view.continueDetail);
      setText(career.detail, view.careerDetail);
      career.detail.hidden = view.careerDetail === '';
      daily.button.hidden = !view.daily;
      setText(saves.detail, view.savesDetail);
      if (!shown) {
        shown = true;
        root.hidden = false;
        // Coming back from the game, focus lands on Continue (on first opening
        // nothing is focused, so no focus ring shows before the player acts).
        if (opened) go.button.focus({ preventScroll: true });
        opened = true;
      }
    },
    hide() {
      shown = false;
      root.hidden = true;
    },
  };
}

/**
 * The rig behind the pause card and the between-wells screens (Kelbo's "Mix A
 * and C" menu flair, 20 Dec 2026): the start screen's drawing, and over it a
 * still of the live 3D rig out on the lease (main.ts draws one frame into
 * `sceneHost`, then stops, so a menu never keeps the phone drawing). It shows
 * whenever an `.overlay--backdrop` card is up (style.css), so there is never a
 * frame with the cab showing through the pause card.
 */
export function createMenuBackdrop(): { root: HTMLElement; sceneHost: HTMLElement } {
  const art = el('div', { class: 'title__scene' });
  art.innerHTML = sceneSvg;
  // Whole, standing on the foot of its box: the drawing's sky and ground run
  // on past its frame to the edges (as on a wide start screen).
  art.querySelector('svg')?.setAttribute('preserveAspectRatio', 'xMidYMax meet');
  const sceneHost = el('div', { class: 'title__live', 'aria-hidden': 'true' });
  const root = el('div', { class: 'menu-backdrop', 'aria-hidden': 'true' }, [art, sceneHost]);
  return { root, sceneHost };
}

