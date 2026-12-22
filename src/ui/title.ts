// The start screen (Kelbo's polish pass, 19 Dec 2026; he picked "Night rig").
//
// The game opens on a single rig at night on the prairie, the flare stack
// burning beside it, with the menu over it: Continue (or Start, the first
// time), Career and Daily tour, then Saves, Settings and Help (the row every
// Longlight game shares), and Credits in the fine print.
// The drawing is a small SVG bundled into the page, so it shows at once, even
// offline and on the Flat graphics setting. The live 3D rig then fades in over
// it (`sceneHost`), drawn by the cab window's stage from a camera shot
// (src/render/titleShot.ts), wherever the phone can draw 3D. While that
// downloads, a new player sees a small still picture of the same view
// (`showStill`), so the rig is there from the start.
//
// Like every screen, it only reads the session (through the view main.ts
// hands it) and calls back; it never changes the game itself.

import news from '../data/news.json';
import { t, type StringKey } from '../data/strings';
import { el, setText } from './dom';
import { icon, type IconName } from './icons';
import { mapleLeaf } from './screen';
import sceneSvg from './titleScene.svg?raw';
import stillTall from './title/still-tall.webp';
import stillWide from './title/still-wide.webp';

export interface TitleHooks {
  onContinue(): void;
  onCareer(): void;
  onDaily(): void;
  onSchool(): void;
  onSaves(): void;
  onSettings(): void;
  onHelp(): void;
  /** The credits; no Credits link without it. */
  onCredits?: () => void;
  /** The player read (or dismissed) the What's new note. */
  onNewsSeen?: () => void;
}

/** What the menu says, worked out by main.ts. */
export interface TitleView {
  /** True for a player with nothing played yet: Continue reads "Start your first tour". */
  fresh: boolean;
  /** The line under Continue: the well and depth, or the first tour's name. */
  continueDetail: string;
  /** The line under Career ('' for none). */
  careerDetail: string;
  /** Whether the daily tour and Kill school can be played here (not on a test scene). */
  daily: boolean;
  /** The line under Daily tour: today's score, or a run waiting (src/ui/daily.ts dailyLine). */
  dailyDetail: string;
  /** The line under Saves: the slot being played. */
  savesDetail: string;
  /** What's new since the player's last visit (newsSince), or null for nothing to show. */
  news?: { version: string; lines: StringKey[] } | null;
}

/** Compares two dotted versions number by number (1.2.10.0 is after 1.2.9.0). Pure. */
export function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map(Number);
  const pb = b.split('.').map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return Math.sign(d);
  }
  return 0;
}

/**
 * What's new for a player last here on `seen` and now on `current`: the
 * lines of every release after `seen` up to `current`, newest first, at most
 * `max` lines, under the newest release's number; null if there's nothing
 * new. `seen` null is a player from before the note existed: every listed
 * release counts as new. Pure.
 */
export function newsSince(seen: string | null, current: string, max = 3): { version: string; lines: StringKey[] } | null {
  const due = news.releases.filter((r) => compareVersions(r.version, current) <= 0 && (seen === null || compareVersions(r.version, seen) > 0));
  const lines = due.flatMap((r) => r.lines as StringKey[]).slice(0, max);
  return lines.length ? { version: due[0]!.version, lines } : null;
}

export interface TitleScreen {
  root: HTMLElement;
  /** Where the live 3D rig's canvas goes, between the drawing and the menu. */
  sceneHost: HTMLElement;
  /**
   * Puts up the still picture of the live view (scripts/title-still.mjs draws
   * it) for the 3D rig to fade in over. Answers whether it loaded.
   */
  showStill(): Promise<boolean>;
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
  const school = titleButton('school', () => hooks.onSchool(), 'school');
  const saves = titleButton('saves', () => hooks.onSaves(), 'saves');
  const settings = titleButton('settings', () => hooks.onSettings(), 'settings');
  const help = titleButton('help', () => hooks.onHelp(), 'help');
  setText(career.name, t('career.button'));
  setText(daily.name, t('daily.title'));
  setText(school.name, t('school.title'));
  setText(school.detail, t('title.schoolDetail'));
  setText(saves.name, t('menu.saves'));
  setText(settings.name, t('menu.settings'));
  setText(help.name, t('menu.help'));
  settings.detail.hidden = true;
  help.detail.hidden = true;

  const credits = el('button', { class: 'title__link', type: 'button' }, [t('title.credits')]);
  credits.addEventListener('click', () => hooks.onCredits?.());
  const creditsDot = el('span', {}, [' · ']);
  credits.hidden = creditsDot.hidden = !hooks.onCredits;

  // What's new: a short note after an update, until the player taps Got it or plays on.
  const newsTitle = el('h2', { class: 'title__news-title', id: 'title-news' });
  const newsList = el('ul', { class: 'title__news-list' });
  const newsOk = el('button', { class: 'title__news-ok', type: 'button' }, [t('news.ok')]);
  const newsBox = el('aside', { class: 'title__news', 'aria-labelledby': 'title-news', hidden: true }, [
    el('div', { class: 'title__news-head' }, [newsTitle, newsOk]),
    newsList,
  ]);
  const newsSeen = (): void => {
    if (newsBox.hidden) return;
    newsBox.hidden = true;
    hooks.onNewsSeen?.();
  };
  newsOk.addEventListener('click', () => {
    newsSeen();
    go.button.focus({ preventScroll: true });
  });
  go.button.addEventListener('click', newsSeen);

  const root = el('section', { class: 'title', 'aria-labelledby': 'title-name', hidden: true }, [
    art,
    sceneHost,
    el('header', { class: 'title__head' }, [
      el('h1', { class: 'title__wordmark', id: 'title-name' }, [t('game.title')]),
      el('p', { class: 'title__tagline' }, [t('title.tagline')]),
      newsBox,
    ]),
    el('nav', { class: 'title__menu', 'aria-label': t('title.menu') }, [
      go.button,
      // This game's own extras, then the row every Longlight game shares: Saves, Settings, Help.
      el('div', { class: 'title__grid' }, [career.button, daily.button, school.button]),
      el('div', { class: 'title__grid title__grid--shared' }, [saves.button, settings.button, help.button]),
      el('p', { class: 'title__fine' }, [
        el('span', {}, [t('game.version', { version: __APP_VERSION__ })]),
        creditsDot,
        credits,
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
    showStill() {
      // Tall for a phone, wide for a computer or a phone on its side, as titleShot frames them.
      const img = el('img', { class: 'title__still', alt: '' });
      img.src = window.matchMedia('(min-aspect-ratio: 1/1)').matches ? stillWide : stillTall;
      sceneHost.before(img);
      return img.decode().then(
        () => true,
        () => {
          img.remove();
          return false;
        },
      );
    },
    get shown() {
      return shown;
    },
    show(view) {
      setText(go.name, view.fresh ? t('title.start') : t('title.continue'));
      setText(go.detail, view.continueDetail);
      setText(career.detail, view.careerDetail);
      career.detail.hidden = view.careerDetail === '';
      daily.button.hidden = school.button.hidden = !view.daily;
      setText(daily.detail, view.dailyDetail);
      setText(saves.detail, view.savesDetail);
      if (view.news && !shown) {
        setText(newsTitle, t('news.title', { version: view.news.version }));
        newsList.replaceChildren(...view.news.lines.map((key) => el('li', {}, [t(key)])));
        newsBox.hidden = false;
      } else if (!view.news) newsBox.hidden = true;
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

