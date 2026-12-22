// 3D window check: opens the built game on a 360 x 560 phone and makes sure
// the 3D cab window works and stays within the phone budget (plan v2,
// "Speed on phones" and "Size budget"):
//
//   - the 3D window draws (the cab says data-gfx="3d") with no page errors;
//   - triangles and draw calls stay under the budget for each tier;
//   - when the graphics are taken away (as iOS does in the background), the
//     flat drawing shows at once, and the 3D window comes back by itself;
//   - the Flat choice (?gfx=flat) draws no 3D at all;
//   - nothing draws while the Hole view covers the window;
//   - snow (?weather=snow) draws within budget;
//   - a phone on its side draws the inside of the doghouse, within budget,
//     with the shaker camera's monitor in the corner (whole frames, its
//     picture included, stay in budget too; it stays off on Lite);
//   - in a blowout (?scene=blowout) the window fills the screen and the end-of-tour card waits for the
//     scene (the spray, the crew clearing the floor, the fire), then shows;
//   - a rig move (?scene=rigMove) starts on Spud, stays in budget, and Skip
//     goes to the cab;
//   - rig v2 (the default since 19 Dec 2026) loads its pack from the
//     studio's assets host, and the first rig still loads with ?rig=v1.
//
// The rig v2 packs live on assets.longlight.games, which only answers the
// game's own address: this check fetches them itself and hands them to the
// page. With no network it says so and checks the rest (the game then
// draws the stand-in, which is what a player offline on a first visit sees).
//
//   npm run render-check     after `npm run build`; part of `npm run check`
//   RENDER_SHOTS=1 npm run render-check   also saves pictures in layout-shots/
//
// The browser is Playwright's Chromium, drawing WebGL in software
// (SwiftShader), so frame rates here say nothing about a phone; the
// triangle and draw-call counts do. LAYOUT_CHROMIUM works as in layout.mjs.

import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { preview } from 'vite';

const PORT = 4175;
const URL = `http://localhost:${PORT}/`;
const SHOTS = process.env.RENDER_SHOTS === '1';
/** Where the rig v2 packs live (src/data/rig/kit-packs.json). */
const PACK_BASE = JSON.parse(readFileSync('src/data/rig/kit-packs.json', 'utf8')).base;
/** Set when the assets host could not be reached from here. */
let packsUnreachable = false;

/** Plan v2's budget: triangles on screen per tier, and draw calls (a phone's real limit). */
const BUDGET = {
  full: { tris: 400_000, calls: 150 },
  lite: { tris: 150_000, calls: 150 },
};

const problems = [];
const fail = (msg) => problems.push(msg);

async function open(browser, query = '', viewport = { width: 360, height: 560 }) {
  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });
  // The rig v2 packs: fetched here and handed over with an open CORS header,
  // since the assets host only answers the game's own address.
  // Fetched with Node's own fetch, not the test browser's (its headless
  // name can be turned away by the host's bot screening).
  await context.route(`${PACK_BASE}**`, async (route) => {
    const url = route.request().url();
    try {
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const body = Buffer.from(await res.arrayBuffer());
      const type = res.headers.get('content-type') ?? 'application/octet-stream';
      await route.fulfill({ status: 200, body, headers: { 'content-type': type, 'access-control-allow-origin': '*' } });
    } catch (err) {
      if (!packsUnreachable) console.log(`rig v2 pack: ${url.slice(PACK_BASE.length)} could not be fetched from here (${err?.message ?? err})`);
      packsUnreachable = true;
      await route.abort();
    }
  });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.addInitScript(() => localStorage.setItem('flarestack.analytics', 'off'));
  await page.goto(URL + query);
  // Every visit opens on the start screen (src/ui/title.ts), with the tour
  // paused under it: Continue lets the 3D window draw.
  await page.waitForSelector('.screen');
  const title = page.locator('.title:not([hidden]) .title__button--continue');
  if (await title.count()) await title.click();
  return { context, page, errors };
}

const gfx = (page) => page.locator('.cab').getAttribute('data-gfx');

async function waitForGfx(page, want, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    if ((await gfx(page)) === want) return true;
    await page.waitForTimeout(100);
  }
  return false;
}

/** Waits until the rig has loaded (the readout no longer says "rig loading"). */
async function waitForRig(page, ms = 45_000) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    const text = (await page.locator('.perf-readout').textContent().catch(() => '')) ?? '';
    if (/rig (baked|stand-in)/.test(text)) return;
    await page.waitForTimeout(250);
  }
}

/** Reads the ?perf=1 readout: tier, draw calls and triangles. */
async function readout(page) {
  const text = (await page.locator('.perf-readout').textContent()) ?? '';
  const tier = text.split(' ')[0];
  const calls = Number(/calls (\d+)/.exec(text)?.[1] ?? NaN);
  const tris = Number(/tris ([\d.]+)k/.exec(text)?.[1] ?? NaN) * 1000;
  const rig = /rig ([a-z-]+)/.exec(text)?.[1] ?? '';
  // The heaviest whole frame of the last second or two: the window plus the
  // shaker camera's picture when one is due (src/render/shakercam.ts).
  const frameCalls = Number(/frame (\d+)/.exec(text)?.[1] ?? NaN);
  const frameTris = Number(/frame \d+ · ([\d.]+)k/.exec(text)?.[1] ?? NaN) * 1000;
  return { tier, calls, tris, rig, text, frameCalls, frameTris };
}

async function main() {
  const server = await preview({ preview: { port: PORT, strictPort: true }, logLevel: 'silent' });
  const launch = process.env.LAYOUT_CHROMIUM ? { executablePath: process.env.LAYOUT_CHROMIUM } : {};
  const browser = await chromium.launch(launch);
  if (SHOTS) mkdirSync('layout-shots', { recursive: true });
  try {
    for (const tier of ['full', 'lite']) {
      const { context, page, errors } = await open(browser, `?perf=1&gfx=${tier}`);
      if (!(await waitForGfx(page, '3d', 20_000))) fail(`${tier}: the 3D window never drew`);
      await waitForRig(page);
      await page.waitForTimeout(1500);
      const r = await readout(page);
      if (r.tier !== tier) fail(`${tier}: the readout says tier "${r.tier}"`);
      // Rig v2's pack must load from the assets host, not the stand-in.
      if (r.rig !== 'baked' && !packsUnreachable) fail(`${tier}: rig v2 did not load (readout says "${r.rig}")`);
      if (packsUnreachable) console.log(`${tier}: the assets host could not be reached from here; rig v2's pack not checked`);
      if (!(r.tris <= BUDGET[tier].tris)) fail(`${tier}: ${r.tris} triangles, over ${BUDGET[tier].tris}`);
      if (!(r.calls <= BUDGET[tier].calls)) fail(`${tier}: ${r.calls} draw calls, over ${BUDGET[tier].calls}`);
      if (!(r.frameTris <= BUDGET[tier].tris)) fail(`${tier}: ${r.frameTris} triangles in a whole frame (shaker camera included), over ${BUDGET[tier].tris}`);
      if (!(r.frameCalls <= BUDGET[tier].calls)) fail(`${tier}: ${r.frameCalls} draw calls in a whole frame (shaker camera included), over ${BUDGET[tier].calls}`);
      // The shaker camera stays off on Lite (no room in its budget).
      const monitor = await page.locator('.cab').getAttribute('data-monitor');
      if (tier === 'lite' && monitor !== 'off') fail(`lite: the shaker camera shows (data-monitor "${monitor}")`);
      console.log(`${tier}: ${r.calls} draw calls, ${Math.round(r.tris / 1000)}k triangles; whole frame ${r.frameCalls} calls, ${Math.round(r.frameTris / 1000)}k`);
      if (SHOTS) await page.locator('.cab').screenshot({ path: `layout-shots/3d-${tier}.png` });

      if (tier === 'full') {
        // Graphics loss and recovery, the way iOS does it to a background page.
        await page.evaluate(() => {
          const c = document.querySelector('.cab__3d');
          const gl = c && (c.getContext('webgl2') || c.getContext('webgl'));
          window.__lose = gl?.getExtension('WEBGL_lose_context') ?? null;
          window.__lose?.loseContext();
        });
        if (!(await waitForGfx(page, 'flat', 3000))) fail('graphics loss: the flat drawing did not take over');
        await page.evaluate(() => window.__lose?.restoreContext());
        if (!(await waitForGfx(page, '3d', 10_000))) fail('graphics loss: the 3D window did not come back');
        else console.log('graphics loss: flat at once, 3D back after');

        // The Hole view covers the window: nothing should draw.
        await page.locator('.cab__tabs .tab').nth(1).click();
        await page.waitForTimeout(300);
        const before = await readout(page);
        await page.waitForTimeout(800);
        const after = await readout(page);
        // The readout only changes when a frame is drawn; frozen means not drawing.
        if (before.text !== after.text) fail('the 3D window kept drawing under the Hole view');
        const hidden = await page.locator('.cab__3d').evaluate((c) => getComputedStyle(c).visibility);
        if (hidden !== 'hidden') fail('the 3D canvas shows over the Hole view');
      }
      for (const e of errors) fail(`${tier}: page error: ${e}`);
      await context.close();
    }

    {
      // A phone on its side: the landscape cab draws the inside of the
      // doghouse (milestone 9), still within the full tier's budget.
      const { context, page, errors } = await open(browser, '?perf=1&gfx=full', { width: 844, height: 390 });
      if (!(await waitForGfx(page, '3d', 20_000))) fail('landscape cab: the 3D window never drew');
      await waitForRig(page);
      await page.waitForTimeout(1500);
      const cabin = await page.locator('.cab').getAttribute('data-cabin');
      if (cabin !== 'on') fail(`landscape cab: the doghouse's inside is not drawn (data-cabin "${cabin}")`);
      const r = await readout(page);
      if (!(r.tris <= BUDGET.full.tris)) fail(`landscape cab: ${r.tris} triangles, over ${BUDGET.full.tris}`);
      if (!(r.calls <= BUDGET.full.calls)) fail(`landscape cab: ${r.calls} draw calls, over ${BUDGET.full.calls}`);
      if (!(r.frameTris <= BUDGET.full.tris)) fail(`landscape cab: ${r.frameTris} triangles in a whole frame, over ${BUDGET.full.tris}`);
      if (!(r.frameCalls <= BUDGET.full.calls)) fail(`landscape cab: ${r.frameCalls} draw calls in a whole frame, over ${BUDGET.full.calls}`);
      // The shaker camera's monitor shows in the landscape cab, on rig v2's lease.
      const monitor = await page.locator('.cab').getAttribute('data-monitor');
      if (r.rig === 'baked' && monitor !== 'on') fail(`landscape cab: the shaker camera does not show (data-monitor "${monitor}")`);
      console.log(`landscape cab: ${r.calls} draw calls, ${Math.round(r.tris / 1000)}k triangles; whole frame ${r.frameCalls} calls, ${Math.round(r.frameTris / 1000)}k; shaker camera ${monitor}`);
      if (SHOTS) await page.locator('.cab').screenshot({ path: 'layout-shots/3d-landscape.png' });
      if (monitor === 'on') {
        // A tap on the monitor turns its camera to the next machine, on every one still within budget.
        const camera = page.locator('.cab__camera');
        const seen = [await camera.textContent()];
        for (let i = 0; i < 4; i++) {
          await camera.click();
          await page.waitForTimeout(1500);
          seen.push(await camera.textContent());
          const c = await readout(page);
          if (!(c.frameCalls <= BUDGET.full.calls)) fail(`landscape cab: ${c.frameCalls} draw calls with the camera on "${seen.at(-1)}", over ${BUDGET.full.calls}`);
          if (SHOTS) await page.locator('.cab').screenshot({ path: `layout-shots/3d-camera-${i + 1}.png` });
        }
        if (new Set(seen).size !== seen.length) fail(`landscape cab: tapping the camera monitor showed ${seen.join(', ')}`);
      }
      for (const e of errors) fail(`landscape cab: page error: ${e}`);
      await context.close();
    }

    {
      // Falling snow and the floor crew, at night or day, within budget.
      const { context, page, errors } = await open(browser, '?perf=1&gfx=lite&weather=snow');
      if (!(await waitForGfx(page, '3d', 20_000))) fail('snow: the 3D window never drew');
      await waitForRig(page);
      await page.waitForTimeout(1500);
      const r = await readout(page);
      if (!(r.calls <= BUDGET.lite.calls)) fail(`snow: ${r.calls} draw calls, over ${BUDGET.lite.calls}`);
      console.log(`snow: ${r.calls} draw calls, ${Math.round(r.tris / 1000)}k triangles`);
      if (SHOTS) await page.locator('.cab').screenshot({ path: 'layout-shots/3d-snow.png' });
      for (const e of errors) fail(`snow: page error: ${e}`);
      await context.close();
    }

    // Offshore and in the Arctic (milestone 11): the sea, the hulls and the
    // windwalls, within budget, with no page errors.
    // Then the most there is to draw on Lite: a phone on its side, the heavy
    // rig with every upgrade, and with none and the crew tripping by hand.
    const onItsSide = { width: 844, height: 390 };
    for (const [name, query, size] of [
      ['semi in a storm', '?perf=1&gfx=full&scene=semiStorm'],
      ['jackup', '?perf=1&gfx=lite&scene=weather'],
      ['every upgrade, sideways', '?perf=1&gfx=lite&scene=fitted', onItsSide],
      ['hand trip, sideways', '?perf=1&gfx=lite&scene=handTrip', onItsSide],
    ]) {
      const { context, page, errors } = await open(browser, query, size);
      if (!(await waitForGfx(page, '3d', 20_000))) fail(`${name}: the 3D window never drew`);
      await waitForRig(page);
      // Long enough to have cut the rig down to what's in the window, a mesh a frame (rigkit/inview.ts).
      await page.waitForTimeout(6000);
      const r = await readout(page);
      const tier = r.tier === 'lite' ? 'lite' : 'full';
      if (!(r.tris <= BUDGET[tier].tris)) fail(`${name}: ${r.tris} triangles, over ${BUDGET[tier].tris}`);
      if (!(r.calls <= BUDGET[tier].calls)) fail(`${name}: ${r.calls} draw calls, over ${BUDGET[tier].calls}`);
      if (!(r.frameTris <= BUDGET[tier].tris)) fail(`${name}: ${r.frameTris} triangles in a whole frame, over ${BUDGET[tier].tris}`);
      if (!(r.frameCalls <= BUDGET[tier].calls)) fail(`${name}: ${r.frameCalls} draw calls in a whole frame, over ${BUDGET[tier].calls}`);
      console.log(`${name}: ${r.calls} draw calls, ${Math.round(r.tris / 1000)}k triangles; whole frame ${r.frameCalls} calls, ${Math.round(r.frameTris / 1000)}k`);
      for (const e of errors) fail(`${name}: page error: ${e}`);
      await context.close();
    }

    {
      // The first rig, kept with ?rig=v1: its pack is in the game's own files.
      const { context, page, errors } = await open(browser, '?perf=1&gfx=lite&rig=v1');
      if (!(await waitForGfx(page, '3d', 20_000))) fail('first rig: the 3D window never drew');
      await waitForRig(page);
      const r = await readout(page);
      if (r.rig !== 'baked') fail(`first rig (?rig=v1): the baked rig did not load (readout says "${r.rig}")`);
      else console.log(`first rig (?rig=v1): ${r.calls} draw calls, ${Math.round(r.tris / 1000)}k triangles`);
      for (const e of errors) fail(`first rig: page error: ${e}`);
      await context.close();
    }

    {
      // The blowout: the well goes a moment after the scene opens. The card
      // must wait while the scene plays, then show.
      const { context, page, errors } = await open(browser, '?perf=1&gfx=lite&scene=blowout');
      const card = page.locator('.overlay[aria-labelledby="done-title"]');
      if (!(await waitForGfx(page, '3d', 20_000))) fail('blowout: the 3D window never drew');
      // The window fills the screen while the scene plays, with a Skip to the report.
      await page.locator('.screen[data-scene="blowout"]').waitFor({ timeout: 20_000 }).catch(() => fail('blowout: the well never blew out'));
      await page.waitForTimeout(3000);
      if (SHOTS) await page.screenshot({ path: 'layout-shots/3d-blowout.png' });
      if (await card.isVisible()) fail('blowout: the end card showed before the scene played');
      const [box, screen] = [await page.locator('.cab').boundingBox(), page.viewportSize()];
      if (box?.width !== screen.width || box?.height !== screen.height) fail(`blowout: the window is ${box?.width} x ${box?.height}, not the whole screen`);
      await page.locator('.scene-skip').click({ timeout: 5000 }).catch(() => fail('blowout: Skip could not be tapped'));
      await card.waitFor({ timeout: 5000 }).catch(() => fail('blowout: the end card never showed after Skip'));
      if (await card.isVisible()) console.log('blowout: the scene filled the screen, and Skip brought the card');
      for (const e of errors) fail(`blowout: page error: ${e}`);
      await context.close();
    }

    {
      // Rig move day (docs/MOVE.md): the single's, the heaviest of them, up to
      // the loads rolling out past the camera, then Skip to the cab.
      const { context, page, errors } = await open(browser, '?perf=1&gfx=lite&scene=rigMove');
      // Spud before the rig has loaded: the move waits for it.
      await page.locator('.plan button:has-text("Spud")').click();
      await waitForRig(page);
      const moving = await page.locator('.screen[data-scene="move"]').waitFor({ timeout: 10_000 }).then(() => true, () => false);
      // With no pack there is no rig to take apart, and the well just starts.
      if (moving) {
        let most = { frameCalls: 0, frameTris: 0 };
        for (let i = 0; i < 16; i++) {
          await page.waitForTimeout(1000);
          const r = await readout(page);
          if (r.frameTris > most.frameTris) most = r;
        }
        if (SHOTS) await page.screenshot({ path: 'layout-shots/3d-move.png' });
        if (!(most.frameCalls > 0 && most.frameCalls <= BUDGET.lite.calls)) fail(`rig move: ${most.frameCalls} draw calls, over ${BUDGET.lite.calls}`);
        if (!(most.frameTris > 0 && most.frameTris <= BUDGET.lite.tris)) fail(`rig move: ${most.frameTris} triangles, over ${BUDGET.lite.tris}`);
        await page.locator('.scene-skip').click({ timeout: 5000 }).catch(() => fail('rig move: Skip could not be tapped'));
        await page.locator('.screen[data-scene="none"]').waitFor({ timeout: 5000 }).catch(() => fail('rig move: Skip did not go to the cab'));
        console.log(`rig move, lite: ${most.frameCalls} draw calls, ${Math.round(most.frameTris / 1000)}k triangles, and Skip went to the cab`);
      } else if (!packsUnreachable) fail('rig move: the scene never started');
      for (const e of errors) fail(`rig move: page error: ${e}`);
      await context.close();
    }

    const { context, page, errors } = await open(browser, '?gfx=flat');
    await page.waitForTimeout(2500);
    if ((await gfx(page)) !== 'flat') fail('?gfx=flat still draws 3D');
    if ((await page.locator('.cab__3d').count()) > 0) fail('?gfx=flat made a 3D canvas');
    if (!(await page.locator('.cab__rig').isVisible())) fail('?gfx=flat: the flat drawing is not showing');
    for (const e of errors) fail(`flat: page error: ${e}`);
    await context.close();
  } finally {
    await browser.close();
    server.httpServer.close();
  }

  if (problems.length) {
    console.error(`3D window check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`);
    process.exit(1);
  }
  console.log('3D window check passed: draws, stays in budget, survives graphics loss, snow and the blowout scene work, flat works');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
