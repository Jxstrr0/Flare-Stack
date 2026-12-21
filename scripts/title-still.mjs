// Draws the start screen's still pictures: the same rig at dusk the live 3D
// view shows, so the start screen has its rig while the 3D downloads and the
// live view fades in over it (src/ui/title.ts, "still").
//
//   node scripts/title-still.mjs
//
// Opens the game's own start screen as a new player sees it on a clear night, hides the menu,
// waits for the 3D rig and writes src/ui/title/still-tall.webp (phones) and
// still-wide.webp (computers, sideways phones). Run it again whenever the
// start screen's scene changes (the rig, the lease, the sky or title.json).
// Needs Playwright's browser (or LAYOUT_CHROMIUM, like the layout check) and
// the assets host. PACK_DIR=<folder> reads the rig packs from a folder instead.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const OUT = 'src/ui/title';
const PORT = 4179;
const PACK_BASE = JSON.parse(readFileSync('src/data/rig/kit-packs.json', 'utf8')).base;
// The camera's view is the same height on any phone (title.json portraitBelow)
// and on any wide screen (wideAbove), so each still is drawn at the widest shape
// it covers and CSS crops the sides: the rig then sits just where the live one will.
const STILLS = [
  { name: 'still-tall', width: 675, height: 844, scale: 1.75, quality: 0.7 },
  { name: 'still-wide', width: 1600, height: 720, scale: 1.2, quality: 0.7 },
];

async function packFile(url) {
  const local = process.env.PACK_DIR && `${process.env.PACK_DIR}/${url.slice(PACK_BASE.length)}`;
  if (local && existsSync(local)) return readFileSync(local);
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: HTTP ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

const server = await createServer({ server: { port: PORT, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch(process.env.LAYOUT_CHROMIUM ? { executablePath: process.env.LAYOUT_CHROMIUM } : {});
try {
  mkdirSync(OUT, { recursive: true });
  for (const s of STILLS) {
    // Reduced motion holds the camera where the live view's drift starts.
    const context = await browser.newContext({ viewport: { width: s.width, height: s.height }, deviceScaleFactor: s.scale, reducedMotion: 'reduce' });
    await context.route(`${PACK_BASE}**`, async (route) => {
      await route.fulfill({ status: 200, body: await packFile(route.request().url()), headers: { 'access-control-allow-origin': '*' } });
    });
    await context.addInitScript(() => localStorage.setItem('flarestack.analytics', 'off'));
    const page = await context.newPage();
    page.on('pageerror', (e) => console.log(`page error: ${e}`));
    await page.goto(`http://localhost:${PORT}/?gfx=full&perf=1&weather=clear`);
    await page.waitForSelector('.title__live[data-gfx="3d"]', { timeout: 90_000 });
    const readout = await page.locator('.perf-readout').textContent();
    if (!/rig baked/.test(readout ?? '')) throw new Error(`the rig did not load (${readout})`);
    // Only the 3D picture: no menu, no readout, and its fade-in done. Then a
    // few seconds for the crew to load and the flare to settle.
    await page.addStyleTag({ content: '.title__head, .title__menu, .title__still, .perf-readout { visibility: hidden !important; } .title__live { transition: none !important; }' });
    await page.waitForTimeout(6000);
    const png = (await page.screenshot({ timeout: 90_000 })).toString('base64');
    const webp = await page.evaluate(
      async ([src, q]) => {
        const img = new Image();
        img.src = src;
        await img.decode();
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        c.getContext('2d').drawImage(img, 0, 0);
        return c.toDataURL('image/webp', q);
      },
      [`data:image/png;base64,${png}`, s.quality],
    );
    const bytes = Buffer.from(webp.split(',')[1], 'base64');
    writeFileSync(`${OUT}/${s.name}.webp`, bytes);
    console.log(`${s.name}.webp ${(bytes.length / 1024).toFixed(1)} kB`);
    await context.close();
  }
} finally {
  await browser.close();
  await server.close();
}
