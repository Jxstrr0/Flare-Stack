// Layout check: opens every screen on a 360 x 560 phone, at normal text and at
// 200% text, and fails if any label is clipped (plan v2, "Automated checks").
// The landscape cab (milestone 9) is checked the same way on a phone on its
// side with the browser's bars showing (740 x 300) and on a computer
// (1280 x 720). At normal text it must fit both with no scrolling; with big
// text a phone on its side drops back to the portrait panel, which scrolls.
//
//   npm run layout          after `npm run build`; part of `npm run check`
//   LAYOUT_SHOTS=1 npm run layout   also saves a picture of each screen in
//                                   layout-shots/ (not committed)
//   LAYOUT_ONLY=computer npm run layout   checks one of the VIEWPORTS only
//   LAYOUT_SCENE=lateral npm run layout   checks only the scenes whose name holds that word
//
// "200% text" is the browser's own text size setting doubled (16 px to 32 px),
// the same knob as the text size in Chrome's settings. Our CSS sizes text in
// rem, so everything written follows it.
//
// What counts as clipped:
//   - text cut off by a box that hides its overflow (including "..." endings;
//     a list that scrolls down may cut its last line, since you can scroll),
//   - text running off the side of the screen, or the page scrolling sideways,
//   - two pieces of text drawn on top of each other.
// Each visit opens on the start screen; the check taps Continue first unless
// a scene has `title: true`.
// At normal text the cab screen must also fit 360 x 560 with no scrolling.
// At big text the page may scroll down, but nothing may be cut off or overlap
// (Kelbo, 17 Dec 2026). 150% text is checked too, where the big-text layout
// in style.css takes over.
//
// To check a new screen, add a scene to SCENES below: a name and the taps
// that open it. Mark purely decorative text that is meant to sit under other
// text with data-layout-skip.
//
// The browser: Playwright's Chromium. CI installs it with
// `npx playwright install --with-deps chromium`. On a computer that already has
// a Chromium somewhere else, point LAYOUT_CHROMIUM at it.

import { mkdirSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { chromium } from 'playwright';
import { preview } from 'vite';

/**
 * The screens to check on. `skip` names scenes that don't apply there (the
 * landscape cab shows every lamp at once, so there is no second lamp page).
 * `landscape` marks the cab's sizes.
 */
const VIEWPORTS = [
  { name: 'phone', width: 360, height: 560 },
  // A tall phone, where the gauge pages stack so every gauge shows at once
  // (style.css, "A tall phone in portrait"; Kelbo, 20 Dec 2026).
  { name: 'tall phone', width: 390, height: 844, only: ['cab, rig view', 'cab, rig view, metric', 'mid-kill', 'section gauges, sliding', 'section gauges, metric'] },
  { name: 'phone on its side', width: 740, height: 300, landscape: true, skip: ['lamps, page 2'] },
  { name: 'computer', width: 1280, height: 720, landscape: true, skip: ['lamps, page 2'] },
  // The computer cab with a mouse, so the key hints show (src/ui/layout.ts
  // DESK_QUERY). Only at normal text: with bigger text the window is too small
  // in lines for the computer cab, and the plain landscape cab above is checked.
  {
    name: 'computer with a mouse',
    width: 1280,
    height: 720,
    landscape: true,
    mouse: true,
    scales: [1],
    only: ['cab, rig view', 'cab, rig view, metric', 'mid-kill', 'mid-kill, metric', 'section gauges, metric', 'kill sheet open'],
  },
];
const PORT = 4174;
const URL = `http://localhost:${PORT}/`;
const SHOTS = process.env.LAYOUT_SHOTS === '1';

/**
 * Text sizes to try: 1 is the browser default (16 px), 1.25 is Large in Settings, 1.5 is where the
 * big-text layout takes over, 2 is 200% text. A size that isn't `strict`
 * only reports its problems (for trying out a new size before it counts).
 */
/**
 * How many pages to check at once: one per processor core, less one for the
 * preview server, at most 4 (GitHub's runners have 4 cores). LAYOUT_PAGES
 * sets it by hand (1 = one at a time, as before).
 */
const PAGES_AT_ONCE = Math.max(1, Number(process.env.LAYOUT_PAGES) || Math.min(4, Math.max(1, availableParallelism() - 1)));

const TEXT_SIZES = [
  { scale: 1, strict: true },
  // Large in Settings. Small phones are the tight fit, so only the phone checks it.
  { scale: 1.25, strict: true, only: 'phone' },
  { scale: 1.5, strict: true },
  { scale: 2, strict: true },
];

/**
 * Every screen worth checking. `open` gets the Playwright page with a fresh
 * tour loaded and does the taps that bring the screen up. `root` limits the
 * check to the part of the page that is on top (an open card covers the rest).
 * `layer` names a pop-up that is meant to sit over the screen: its text is not
 * compared with the text it covers. `units` picks the units switch first;
 * `well` starts the tour on that well (any but the guided one opens the plan screen).
 * `query` adds to the address: `?scene=` opens a set moment of the guided
 * tour (src/game/scenes.ts), for screens that take minutes of play to reach.
 */
const SCENES = [
  // The start screen, for a new player and for one with a career under way.
  { name: 'start screen', title: true, root: '.title', open: async () => {} },
  { name: 'start screen, metric', title: true, units: 'metric', root: '.title', open: async () => {} },
  // What's new after an update (a player last here on an older version).
  { name: "start screen, what's new", title: true, news: true, root: '.title', open: async () => {} },
  {
    name: 'start screen, from the pause card',
    root: '.title',
    open: async (page) => {
      await page.click('.icon-button');
      await page.click('.menu-item:has-text("Main menu")');
    },
  },
  {
    name: 'settings from the start screen',
    title: true,
    root: '.overlay--cover:not([hidden])',
    open: async (page) => page.click('.title__button--settings'),
  },
  { name: 'kill school', title: true, root: '.overlay--cover:not([hidden])', open: async (page) => page.click('.title__button--school') },
  { name: 'kill school, metric', title: true, units: 'metric', root: '.overlay--cover:not([hidden])', open: async (page) => page.click('.title__button--school') },
  { name: 'cab, rig view', open: async () => {} },
  { name: 'cab, rig view, metric', units: 'metric', open: async () => {} },
  // Gloves mode (Settings, Display): faders three to a row with − / + buttons;
  // the page may scroll, like big text, so it only has to show every word.
  // Measured at the foot of the page: anywhere else the action buttons stay on screen, over what scrolls under them.
  { name: 'cab, gloves mode', gloves: true, scrolls: true, open: async (page) => page.evaluate(() => scrollTo({ top: document.documentElement.scrollHeight, behavior: 'instant' })) },
  { name: 'cab, hole view', open: async (page) => page.click('.tab >> nth=1') },
  { name: 'cab, hole view, metric', units: 'metric', open: async (page) => page.click('.tab >> nth=1') },
  // A pipe connection has longer words than drilling, over a shallow bit.
  { name: 'connection, hole view', query: '?scene=connection', open: async () => {} },
  { name: 'connection, hole view, metric', query: '?scene=connection', units: 'metric', open: async () => {} },
  // The guided tour hides the Kill tab until the kill sheet, so this one
  // opens a later well (scenes carry no guide).
  { name: 'cab, kill tab', query: '?scene=lateral', open: async (page) => page.click('.tab >> nth=2') },
  // A fresh profile starts on the guided first tour, on the toolpush's first
  // card: bring up the pumps.
  { name: 'guide card', open: async (page) => page.waitForSelector('.guide:not([hidden])', { timeout: 20000 }) },
  {
    name: 'guide card, metric',
    units: 'metric',
    open: async (page) => page.waitForSelector('.guide:not([hidden])', { timeout: 20000 }),
  },
  { name: 'mid-kill', query: '?scene=kill', open: async () => {} },
  { name: 'guide card, mid-kill', query: '?scene=lesson', open: async (page) => page.waitForSelector('.guide:not([hidden])', { timeout: 20000 }) },
  { name: 'guide card, mid-kill, metric', query: '?scene=lesson', units: 'metric', open: async (page) => page.waitForSelector('.guide:not([hidden])', { timeout: 20000 }) },
  { name: 'mid-kill, metric', query: '?scene=kill', units: 'metric', open: async () => {} },
  { name: 'well dead', query: '?scene=dead', open: async () => {} },
  {
    name: 'kill sheet open',
    query: '?scene=killSheet',
    layer: '.kill-sheet',
    open: async (page) => page.click('.cab__killview'),
  },
  {
    name: 'senior kill sheet open',
    query: '?scene=seniorSheet',
    layer: '.kill-sheet',
    open: async (page) => page.click('.cab__killview'),
  },
  {
    // Every line wrong: the longest the player's working gets (each mark carries its formula).
    name: 'senior kill sheet, marked, metric',
    query: '?scene=seniorSheet',
    units: 'metric',
    layer: '.kill-sheet',
    open: async (page) => {
      await page.click('.cab__killview');
      for (const line of ['kmw', 'icp', 'fcp', 'toBit']) await page.fill(`#kill-form-${line}`, '1');
      await page.click('.kill-form__check');
    },
  },
  { name: 'end of well', query: '?scene=done', root: '.overlay:not(.overlay--cover)', open: async () => {} },
  { name: 'incident card', query: '?scene=incident', root: '[role="alertdialog"]', open: async () => {} },
  { name: 'stuck pipe', query: '?scene=stuck', open: async () => {} },
  { name: 'finale, story', query: '?scene=finale', root: '[aria-labelledby="finale-title"]', open: async (page) => page.waitForSelector('.finale') },
  { name: 'finale, credits', query: '?scene=finale', root: '[aria-labelledby="finale-title"]', open: async (page) => { await page.waitForSelector('.finale'); for (let i = 0; i < 2; i++) await page.click('.finale .big-button'); } },
  {
    // The career screen with a fresh career's job board, from the pause card.
    name: 'career screen',
    root: '.career',
    open: async (page) => {
      await page.click('.icon-button');
      await page.click('.overlay--cover button:has-text("Career")');
      await page.click('.career button:has-text("Start a career")');
    },
  },
  {
    // A Rig manager's career screen: the Fleet card with three rigs, send buttons on the board.
    name: 'career screen, fleet',
    query: '?scene=fleet',
    root: '.career',
    open: async (page) => {
      await page.click('.icon-button');
      await page.click('.overlay--cover button:has-text("Career")');
    },
  },
  {
    // The Overview's Past wells, opened out.
    name: 'career screen, past wells',
    query: '?scene=fleet',
    root: '.career',
    open: async (page) => {
      await page.click('.icon-button');
      await page.click('.overlay--cover button:has-text("Career")');
      await page.click('.career summary:has-text("Past wells")');
      // Back to the top: scrolled, the words pass under the tabs, which counts as an overlap.
      await page.$$eval('.career__card, .career__scroll', (boxes) => boxes.forEach((box) => box.scrollTo({ top: 0, behavior: 'instant' })));
    },
  },
  // The career screen's other tabs (src/ui/career.ts), for a Rig manager.
  ...['Shop', 'Rigs', 'Crew', 'Jobs'].map((tab) => ({
    name: `career screen, fleet, ${tab.toLowerCase()}`,
    query: '?scene=fleet',
    root: '.career',
    open: async (page) => {
      await page.click('.icon-button');
      await page.click('.overlay--cover button:has-text("Career")');
      await page.click(`.career .menu-tab:has-text("${tab}")`);
    },
  })),
  {
    // The Name and paint card (src/ui/rigLook.ts), from a Rig manager's Fleet card.
    name: 'career screen, name and paint',
    query: '?scene=fleet',
    root: '.rig-look',
    open: async (page) => {
      await page.click('.icon-button');
      await page.click('.overlay--cover button:has-text("Career")');
      await page.click('.career .menu-tab:has-text("Rigs")');
      await page.click('.career button:has-text("Name and paint") >> nth=1');
    },
  },
  { name: 'gauges, page 2', open: async (page) => gaugePage(page, 1) },
  { name: 'gauges, page 3', open: async (page) => gaugePage(page, 2) },
  // The section page shows only on a directional well (a Fireweed horizontal, mid-slide).
  { name: 'section gauges, sliding', query: '?scene=lateral', open: async (page) => gaugePage(page, 3) },
  { name: 'section gauges, first page', query: '?scene=lateral', open: async (page) => gaugePage(page, 0) },
  { name: 'section gauges, second page', query: '?scene=lateral', open: async (page) => gaugePage(page, 1) },
  { name: 'section gauges, metric', query: '?scene=lateral', units: 'metric', open: async (page) => gaugePage(page, 3) },
  { name: 'lateral, hole view', query: '?scene=lateral', open: async (page) => page.click('.tab >> nth=1') },
  // Fireweed: the plan's steering cards with the rotary steerable picked, and its section gauges.
  { name: 'steering plan', query: '?scene=steerPlan', root: '.plan', open: async (page) => page.click('.plan button:has-text("Rotary steerable")') },
  {
    name: 'section gauges, rotary steerable',
    query: '?scene=steerPlan',
    open: async (page) => {
      await page.click('.plan button:has-text("Rotary steerable")');
      await page.click('.plan .big-button');
      await page.waitForTimeout(400);
      await gaugePage(page, 1);
    },
  },
  // Grey Banks: the plan screen's sea lines, and the cab waiting on weather at a casing point.
  { name: 'offshore plan', query: '?scene=seaPlan', root: '.plan', open: async () => {} },
  { name: 'offshore plan, metric', query: '?scene=seaPlan', units: 'metric', root: '.plan', open: async () => {} },
  { name: 'weather wait', query: '?scene=weather', open: async () => {} },
  // The semi-submersible: its plan (sea lines with the drilling limit, riser margin) and the cab waiting on weather while drilling.
  { name: 'semi plan', query: '?scene=semiPlan', root: '.plan', open: async () => {} },
  { name: 'semi in a storm', query: '?scene=semiStorm', open: async () => {} },
  // The semi's riser: gas past the stack (Divert), and a storm called (Disconnect).
  { name: 'gas in the riser', query: '?scene=riserGas', open: async () => {} },
  { name: 'disconnect called', query: '?scene=disconnect', open: async () => {} },
  // The drillship: her plan (the watch circle's line) and the cab with half the engines tripped (the circle, Unlatch).
  { name: 'drillship plan', query: '?scene=shipPlan', root: '.plan', open: async () => {} },
  { name: 'drillship drifting off', query: '?scene=drift', open: async () => {} },
  // Frostbank: the plan's ice-road line on a late start, and a well suspended when the road went soft.
  { name: 'frostbank plan', query: '?scene=frostPlan', root: '.plan', open: async () => {} },
  { name: 'road gone soft', query: '?scene=roadGone', root: '.overlay:not(.overlay--cover)', open: async () => {} },
  {
    name: 'lamps, page 2',
    open: async (page) => {
      await page.$eval('.lamps', (lamps) => lamps.scrollTo({ left: lamps.scrollWidth, behavior: 'instant' }));
    },
  },
  { name: 'radio log open', layer: '.radio-log', open: async (page) => page.click('.radio') },
  { name: 'pause card', root: '.overlay--cover:not([hidden])', open: async (page) => page.click('.icon-button') },
  // The pause card's pages and the Settings tabs (src/ui/menu.ts).
  ...['Saves', 'New tour', 'Daily tour'].map((row) => ({
    name: `pause card, ${row.toLowerCase()}`,
    root: '.overlay--cover:not([hidden])',
    open: async (page) => pausePage(page, row),
  })),
  {
    // A career job on the plan screen: it can go back, and the New tour page says so.
    name: 'job not spudded, new tour',
    query: '?scene=seaPlan',
    root: '.overlay--cover:not([hidden])',
    open: async (page) => {
      await page.click('.plan__menu');
      await page.click('.overlay--cover .menu-item:has-text("New tour")');
    },
  },
  // Part-way through a career well: no other well to pick, and starting this one over.
  { name: 'career well, new tour', query: '?scene=lateral', root: '.overlay--cover:not([hidden])', open: async (page) => pausePage(page, 'New tour') },
  { name: 'career well, start over', query: '?scene=lateral', root: '.overlay--cover:not([hidden])', open: async (page) => pausePage(page, 'Start this well over') },
  // The plan to look back at part-way down a well (src/ui/planpage.ts).
  { name: 'pause card, well plan', query: '?scene=lateral', root: '.overlay--cover:not([hidden])', open: async (page) => pausePage(page, 'Well plan') },
  { name: 'pause card, well plan, metric', query: '?scene=lateral', units: 'metric', root: '.overlay--cover:not([hidden])', open: async (page) => pausePage(page, 'Well plan') },
  // The leaderboard with a full day on it, joined and not (src/ui/board.ts).
  { name: 'leaderboard', root: '.overlay--cover:not([hidden])', open: async (page) => leaderboard(page, false) },
  { name: 'leaderboard, joined', root: '.overlay--cover:not([hidden])', open: async (page) => leaderboard(page, true) },
  ...['game', 'controls', 'sound', 'display', 'about'].map((tab, i) => ({
    name: `settings, ${tab}`,
    root: '.overlay--cover:not([hidden])',
    open: async (page) => {
      await settingsTab(page, i);
    },
  })),
  // The game's own text size (Settings, Display): lays out as the same size set in the browser does.
  {
    name: 'settings, display, largest text',
    textSize: 'largest',
    root: '.overlay--cover:not([hidden])',
    open: async (page) => {
      await settingsTab(page, 3);
    },
  },
  // Dev mode at the foot of the About tab (src/ui/dev.ts), opened by ?dev=1.
  {
    name: 'settings, about, dev mode',
    query: '?dev=1',
    root: '.overlay--cover:not([hidden])',
    open: async (page) => {
      await settingsTab(page, 4);
    },
  },
  // Photo mode (src/ui/photo.ts): its buttons over the 3D view, or the note when there's none.
  { name: 'photo mode', root: '.photo', open: async (page) => { await pausePage(page, 'Photo mode'); await page.waitForSelector('.photo'); } },
  { name: 'settings, game, metric', units: 'metric', root: '.overlay--cover:not([hidden])', open: async (page) => pausePage(page, 'Settings') },
  // The plan screen opens a new tour on any well but the guided one.
  { name: 'plan screen', well: 'practice', root: '.plan', open: async () => {} },
  { name: 'plan screen, metric', well: 'practice', units: 'metric', root: '.plan', open: async () => {} },
  {
    name: 'plan screen, no casing',
    well: 'practice',
    root: '.plan',
    open: async (page) => page.locator('.plan button', { hasText: 'No casing' }).click(),
  },
];

async function pausePage(page, row) {
  await page.click('.icon-button');
  await page.click(`.menu-item:has-text("${row}")`);
}

/** Back to the top: scrolled, a page's words pass under its fixed heading, which counts as an overlap. */
async function menuToTop(page) {
  await page.$eval('.overlay--cover:not([hidden]) .menu', (card) => card.scrollTo({ top: 0, behavior: 'instant' }));
}

/** Settings, on its tab number i. Clicking a tab low on the card can scroll it, so it goes back to the top. */
async function settingsTab(page, i) {
  await pausePage(page, 'Settings');
  await page.click(`.overlay--cover .menu-tab >> nth=${i}`);
  await menuToTop(page);
}

/** The Daily tour page with a pretend scores server: ten players, the longest names, and the player in third. */
async function leaderboard(page, join) {
  const names = ['WWWWWWWWWWWW', 'Mary-Ann O\'B', 'Dusty', '', 'Zoé', 'Rig 42', 'Big Red', 'Slim', 'Driller Dan', 'Jo'];
  const rows = names.map((name, i) => ({ rank: i + 1, name, score: 1480 - i * 35, assisted: i % 3 === 0 }));
  await page.route('https://scores.longlight.games/**', (route) =>
    route.fulfill({
      headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' },
      json: route.request().url().endsWith('/name') ? { name: 'Dusty' } : { players: 1041, rows, place: 3 },
    }),
  );
  await page.evaluate(() => {
    const date = new Date(Date.now() - 6 * 3600_000).toISOString().slice(0, 10);
    localStorage.setItem('flarestack.daily.v1', JSON.stringify({ results: [{ date, template: 'esker-01', score: 1410, verdict: 'clean', assisted: false }] }));
  });
  await pausePage(page, 'Daily tour');
  await page.locator('.board__box').scrollIntoViewIfNeeded();
  await page.waitForSelector('.board__row');
  if (join) {
    await page.fill('.board__box', 'Dusty');
    await page.click('.board button[type="submit"]');
    await page.waitForSelector('.board__row[data-mine]');
  }
  await menuToTop(page);
}

async function gaugePage(page, index) {
  await page.$eval(
    '.gauges__pager',
    (pager, i) => pager.scrollTo({ left: i * pager.clientWidth, behavior: 'instant' }),
    index,
  );
}

/**
 * Runs inside the page: finds every piece of visible text under `rootSelector`
 * and returns the problems as plain strings.
 */
function findProblems({ rootSelector, layerSelector, mustFit }) {
  const problems = [];
  const root = document.querySelector(rootSelector);
  if (!root) return [`nothing matches ${rootSelector}`];
  const layer = layerSelector ? document.querySelector(layerSelector) : null;
  if (layerSelector && !layer) return [`nothing matches ${layerSelector}`];
  const vw = document.documentElement.clientWidth;
  const vh = document.documentElement.clientHeight;

  const name = (node) => {
    const id = node.id ? `#${node.id}` : '';
    const cls = typeof node.className === 'string' && node.className ? `.${node.className.trim().split(/\s+/)[0]}` : '';
    return `${node.tagName.toLowerCase()}${id}${cls}`;
  };
  const shown = (node) => {
    for (let n = node; n && n !== document.documentElement; n = n.parentElement) {
      if (n.hasAttribute('data-layout-skip') || n.hidden) return false;
      const s = getComputedStyle(n);
      if (s.display === 'none' || s.visibility === 'hidden' || s.opacity === '0') return false;
      if (s.clipPath && s.clipPath !== 'none') return false; // screen-reader-only text
    }
    return true;
  };
  const hidesOverflow = (s) => s.overflowX !== 'visible' || s.overflowY !== 'visible';
  const scrolls = (s) => /auto|scroll/.test(s.overflowX) || /auto|scroll/.test(s.overflowY);
  const inside = (r, box) => r.left >= box.left - 1 && r.right <= box.right + 1 && r.top >= box.top - 1 && r.bottom <= box.bottom + 1;
  const outside = (r, box) => r.right <= box.left || r.left >= box.right || r.bottom <= box.top || r.top >= box.bottom;

  // Every element that holds text of its own, with one box per line of text.
  const texts = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.textContent.trim()) continue;
    const owner = node.parentElement;
    if (!owner || !shown(owner)) continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    // A line's box is its line height: with tight line spacing the font's
    // own box pokes a little above and below it, which is not clipping.
    const ownStyle = getComputedStyle(owner);
    const fontPx = parseFloat(ownStyle.fontSize);
    const linePx = ownStyle.lineHeight === 'normal' ? fontPx * 1.2 : parseFloat(ownStyle.lineHeight);
    const lines = [...range.getClientRects()]
      .filter((r) => r.width > 0.5 && r.height > 0.5)
      .map((r) => {
        const trim = Math.max(0, (r.height - linePx) / 2);
        return { left: r.left, right: r.right, top: r.top + trim, bottom: r.bottom - trim };
      });
    if (lines.length) texts.push({ owner, lines, text: node.textContent.trim().slice(0, 40) });
  }

  const onScreen = [];
  for (const item of texts) {
    const { owner, lines, text } = item;
    const where = `"${text}" (${name(owner)})`;
    let offPage = false; // on a pager page that is scrolled out of view: fine
    let clipped = false;

    // "..." endings and other text cut short inside its own box.
    const own = getComputedStyle(owner);
    if (hidesOverflow(own) && !scrolls(own)) {
      if (owner.scrollWidth > owner.clientWidth + 1 || owner.scrollHeight > owner.clientHeight + 1) {
        const size = `${owner.scrollWidth}x${owner.scrollHeight} in ${owner.clientWidth}x${owner.clientHeight} px`;
        problems.push(`${where} is cut off by its own box (${size})`);
        clipped = true;
      }
    }

    // Boxes further up that hide what spills out of them.
    for (let n = owner; n && n !== document.body && !clipped && !offPage; n = n.parentElement) {
      const s = getComputedStyle(n);
      if (!hidesOverflow(s)) continue;
      const box = n.getBoundingClientRect();
      for (const line of lines) {
        if (inside(line, box)) continue;
        const scrollsDown = /auto|scroll/.test(s.overflowY) && n.scrollHeight > n.clientHeight;
        const sideways = lines.some((l) => l.left < box.left - 1 || l.right > box.right + 1);
        if (scrolls(s) && lines.every((l) => outside(l, box))) {
          offPage = true; // the whole piece is out of view on a scroller: you can swipe to it
        } else if (scrollsDown && !sideways) {
          offPage = true; // part way down a list that scrolls: scroll to read the rest
        } else if (n !== owner || !scrolls(s)) {
          problems.push(`${where} is cut off by ${name(n)}`);
          clipped = true;
        }
        break;
      }
    }
    if (offPage || clipped) continue;

    // The edges of the screen.
    if (lines.some((l) => l.left < -1 || l.right > vw + 1)) {
      problems.push(`${where} runs off the side of the screen`);
      continue;
    }
    if (mustFit && lines.some((l) => l.bottom > vh + 1)) {
      problems.push(`${where} is below the bottom of the screen`);
      continue;
    }
    onScreen.push(item);
  }

  // Text drawn over other text (owners nested in each other don't count).
  for (let i = 0; i < onScreen.length; i++) {
    for (let j = i + 1; j < onScreen.length; j++) {
      const a = onScreen[i];
      const b = onScreen[j];
      if (a.owner === b.owner || a.owner.contains(b.owner) || b.owner.contains(a.owner)) continue;
      if (layer && layer.contains(a.owner) !== layer.contains(b.owner)) continue; // a pop-up over the screen
      const hit = a.lines.some((la) =>
        b.lines.some((lb) => {
          const w = Math.min(la.right, lb.right) - Math.max(la.left, lb.left);
          const h = Math.min(la.bottom, lb.bottom) - Math.max(la.top, lb.top);
          return w > 2 && h > 2;
        }),
      );
      if (hit) problems.push(`"${a.text}" (${name(a.owner)}) overlaps "${b.text}" (${name(b.owner)})`);
    }
  }

  // Sideways scrolling, and at normal text, any scrolling at all.
  const doc = document.documentElement;
  if (doc.scrollWidth > vw + 1) problems.push(`the page scrolls sideways (${doc.scrollWidth} px wide)`);
  if (mustFit && doc.scrollHeight > vh + 1) problems.push(`the page scrolls down (${doc.scrollHeight} px tall)`);
  return problems;
}

/**
 * Opens one scene at one viewport and text size in a fresh browser profile
 * and looks for clipped or overlapping words. Returns what it found, as the
 * lines to print and the problem counts.
 */
async function checkPage(browser, { viewport, scale, strict, scene }) {
  const context = await browser.newContext({
    viewport: { width: viewport.width, height: viewport.height },
    deviceScaleFactor: SHOTS ? 2 : 1,
    hasTouch: !viewport.mouse,
    isMobile: !viewport.mouse,
    reducedMotion: 'reduce',
  });
  // Music and voices stay off the network: this check reads words and boxes,
  // and its hundreds of fresh profiles would each download them again.
  await context.route('https://assets.longlight.games/**', (route) => route.abort());
  const page = await context.newPage();
  // The plain cab scenes drill the practice well, past its plan screen: a new
  // player's first tour opens on the toolpush's cards instead.
  const inCab = !scene.query && !scene.well && !scene.title && !scene.name.startsWith('guide card');
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  // The browser's default text size: 16 px, or 32 px for 200% text.
  const cdp = await context.newCDPSession(page);
  await cdp.send('Page.setFontSizes', { fontSizes: { standard: Math.round(16 * scale), fixed: Math.round(13 * scale) } });
  // Each scene gets a new, empty browser profile, so a fresh tour loads.
  // Play counts off, and the chosen units.
  await page.addInitScript(([settings, news]) => {
    localStorage.setItem('flarestack.analytics', 'off');
    if (news) localStorage.setItem('flarestack.news.v1', '0.1.0.0');
    if (Object.keys(settings).length) localStorage.setItem('flarestack.settings.v1', JSON.stringify(settings));
  }, [{ ...(scene.units ? { units: scene.units } : {}), ...(scene.well || inCab ? { well: scene.well ?? 'practice' } : {}), ...(scene.gloves ? { gloves: true } : {}), ...(scene.textSize ? { textSize: scene.textSize } : {}) }, !!scene.news]);
  // Flat graphics: this check is about the page's words and boxes, and a
  // software-drawn 3D view (the start screen's is full-screen) only slows
  // it down. The 3D window check (render-check.mjs) covers the 3D view.
  const query = scene.query ?? '';
  await page.goto(URL + query + (query.includes('?') ? '&' : '?') + 'gfx=flat');
  await page.waitForSelector('.screen');
  await page.evaluate(() => document.fonts.ready);
  // Every visit opens on the start screen (src/ui/title.ts): Continue
  // goes past it, except for the scenes that check it.
  if (!scene.title && (await page.locator('.title:not([hidden])').count())) await page.click('.title__button--continue');
  if (inCab) await page.click('.plan .big-button');
  await page.waitForTimeout(400); // a few frames, so every readout has its words
  await scene.open(page);
  await page.waitForTimeout(250);
  const problems = await page.evaluate(findProblems, {
    rootSelector: scene.root ?? '.screen',
    layerSelector: scene.layer ?? null,
    mustFit: scale === 1 && !scene.root && !scene.scrolls,
  });
  problems.push(...errors.map((e) => `page error: ${e}`));
  const label = `${viewport.name}: ${scene.name}, ${scale * 100}% text`;
  if (SHOTS) {
    const file = `layout-shots/${label.replace(/[^a-z0-9]+/gi, '-').toLowerCase()}.png`;
    await page.screenshot({ path: file, fullPage: true });
  }
  await context.close();
  const out = [...new Set(problems)].map((p) => `    ${p}`);
  if (problems.length && !strict) return { reported: problems.length, failures: 0, lines: [`! ${label} (report only)`, ...out] };
  if (problems.length) return { reported: 0, failures: problems.length, lines: [`✗ ${label}`, ...out] };
  return { reported: 0, failures: 0, lines: [`✓ ${label}`] };
}

async function main() {
  const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'silent' });
  const launch = process.env.LAYOUT_CHROMIUM ? { executablePath: process.env.LAYOUT_CHROMIUM } : {};
  const browser = await chromium.launch(launch);
  if (SHOTS) mkdirSync('layout-shots', { recursive: true });
  let failures = 0;
  let reported = 0;
  try {
    // Every viewport, text size and scene to check, in order.
    const only = process.env.LAYOUT_ONLY;
    const jobs = [];
    for (const viewport of VIEWPORTS.filter((v) => !only || v.name === only)) for (const { scale, strict, only: where } of TEXT_SIZES) {
      if (where && viewport.name !== where) continue;
      if (viewport.scales && !viewport.scales.includes(scale)) continue;
      for (const scene of SCENES) {
        if (viewport.skip?.includes(scene.name)) continue;
        if (viewport.only && !viewport.only.includes(scene.name)) continue;
        // LAYOUT_SCENE=section checks only the scenes whose name holds that word.
        if (process.env.LAYOUT_SCENE && !scene.name.includes(process.env.LAYOUT_SCENE)) continue;
        jobs.push({ viewport, scale, strict, scene });
      }
    }
    // Several pages at once (each in its own fresh browser profile, so they
    // can't see each other): the check used to take most of the PR check's
    // 15 minutes one page at a time. Results print in the order above.
    const results = new Array(jobs.length);
    let next = 0;
    let printed = 0;
    const flush = () => {
      while (printed < jobs.length && results[printed]) {
        for (const line of results[printed].lines) console.log(line);
        printed++;
      }
    };
    const worker = async () => {
      while (next < jobs.length) {
        const i = next++;
        results[i] = await checkPage(browser, jobs[i]);
        failures += results[i].failures;
        reported += results[i].reported;
        flush();
      }
    };
    await Promise.all(Array.from({ length: Math.min(PAGES_AT_ONCE, jobs.length) }, worker));
  } finally {
    await browser.close();
    server.httpServer.close();
  }
  if (failures) {
    console.log(`\nLayout check failed: ${failures} problem(s). Set LAYOUT_SHOTS=1 to save pictures.`);
    process.exit(1);
  }
  const note = reported ? ` (${reported} report-only problem(s) at sizes not checked strictly yet)` : '';
  const sizes = [...new Set(VIEWPORTS.map((v) => `${v.width} x ${v.height}`))].join(', ');
  console.log(`\nLayout check passed: nothing clipped at ${sizes}, at 100%, 125% (phone), 150% and 200% text${note}.`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
