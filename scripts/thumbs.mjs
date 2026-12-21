// Draws the career's rig pictures with the game's own 3D stage
// (tools/thumbs/rigs.ts) and writes them as small WebP files beside the
// shop's Blender renders in src/ui/pictures/. See docs/LOOK.md, "Card pictures".
//
//   node scripts/thumbs.mjs              every rig
//   node scripts/thumbs.mjs double heavy only these
//   THUMBS_RAW=dir node scripts/thumbs.mjs   also keeps full-size PNGs in dir
//   node scripts/thumbs.mjs --png dir    shrinks finished PNGs (kit-*.png from
//                                        tools/blender/pictures/shop.py, hand-*.png)
//                                        into WebP files, no 3D drawn
//
// Not part of `npm run check`: run it by hand when a rig's look changes,
// look at the pictures, and commit them. LAYOUT_CHROMIUM works as in
// layout.mjs. The rig packs come from the studio's assets host, fetched
// here with Node and handed to the page (as in render-check.mjs).

import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';
import { createServer } from 'vite';

const OUT = 'src/ui/pictures';
const RAW = process.env.THUMBS_RAW ?? null;
const shots = JSON.parse(readFileSync('tools/thumbs/shots.json', 'utf8'));
const xyz = ([x, y, z]) => ({ x, y, z });
const PACK_BASE = JSON.parse(readFileSync('src/data/rig/kit-packs.json', 'utf8')).base;
const args = process.argv.slice(2);
const pngAt = args.indexOf('--png');
const pngDir = pngAt >= 0 ? args[pngAt + 1] : null;
const rigs = Object.keys(shots.rigs).filter((r) => args.length === 0 || args.includes(r));

/** Shrinks a PNG (a data address) to w x h in the browser and writes it as <name>.webp in OUT. */
async function shrink(page, png, name, w, h, q) {
  const webp = await page.evaluate(
    async ([src, w, h, q]) => {
      const img = new Image();
      img.src = src;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, w, h);
      return c.toDataURL('image/webp', q);
    },
    [png, w, h, q],
  );
  const bytes = Buffer.from(webp.split(',')[1], 'base64');
  writeFileSync(`${OUT}/${name}.webp`, bytes);
  console.log(`${name}.webp ${(bytes.length / 1024).toFixed(1)} kB`);
}

const server = await createServer({ server: { port: 4177, strictPort: true }, logLevel: 'warn' });
await server.listen();
const browser = await chromium.launch(process.env.LAYOUT_CHROMIUM ? { executablePath: process.env.LAYOUT_CHROMIUM } : {});
try {
  // A computer-sized page (the 2k lightmaps), drawing at the picture's own size.
  const context = await browser.newContext({ viewport: { width: 1200, height: 900 }, deviceScaleFactor: 1 });
  // Each pack file fetched once and kept for the next rigs (a fresh page per rig).
  const packs = new Map();
  await context.route(`${PACK_BASE}**`, async (route) => {
    const url = route.request().url();
    if (!packs.has(url)) {
      const res = await fetch(url).catch((e) => (console.log(`can't reach ${url}: ${e.message}`), null));
      if (!res?.ok) return route.abort();
      packs.set(url, { body: Buffer.from(await res.arrayBuffer()), type: res.headers.get('content-type') ?? 'application/octet-stream' });
    }
    const { body, type } = packs.get(url);
    await route.fulfill({ status: 200, body, headers: { 'content-type': type, 'access-control-allow-origin': '*' } });
  });
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log(`page error: ${e}`));
  mkdirSync(OUT, { recursive: true });
  if (RAW) mkdirSync(RAW, { recursive: true });
  const { width, height, scale, webpQuality } = shots.size;
  if (pngDir) {
    // Finished renders: kit pictures at the rigs' size, hand portraits square.
    await page.goto('about:blank');
    for (const name of readdirSync(pngDir).filter((n) => /^(kit|hand)-.+\.png$/.test(n)).sort()) {
      const png = `data:image/png;base64,${readFileSync(`${pngDir}/${name}`).toString('base64')}`;
      const size = name.startsWith('hand-') ? shots.handSize : shots.size;
      await shrink(page, png, name.slice(0, -4), size.width, size.height, webpQuality);
    }
  } else for (const rig of rigs) {
    const s = shots.rigs[rig];
    // A fresh page per rig, with its weather pinned (?weather=, src/render/rig.ts).
    await page.goto(`http://localhost:4177/tools/thumbs/rigs.html?perf=1&weather=${s.weather ?? shots.weather}`);
    await page.waitForSelector('body[data-ready="yes"]', { state: 'attached' });
    const png = await page.evaluate(
      ([r, shot, w, h, m, k]) => window.shoot(r, shot, w, h, m, k),
      [rig, { position: xyz(s.position), target: xyz(s.target), fovDeg: s.fovDeg, hour: s.hour ?? shots.hour, duskDeg: s.duskDeg ?? shots.duskDeg, gasUnits: shots.gasUnits }, width * scale, height * scale, s.month ?? null, (s.kit ?? []).map((id) => ({ id, secondHand: false }))],
    );
    if (RAW) writeFileSync(`${RAW}/rig-${rig}.png`, Buffer.from(png.split(',')[1], 'base64'));
    await shrink(page, png, `rig-${rig}`, width, height, webpQuality);
  }
} finally {
  await browser.close();
  await server.close();
}
