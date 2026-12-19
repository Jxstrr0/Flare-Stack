// Packs a rig kit bake (tools/blender/rigkit/build.py, rig v2) for the
// studio's assets host:
//
//   <in>/rig_raw.glb    -> rig.glb (quantized meshes; the thin steel keeps
//                          its baked vertex light as an 8-bit colour)
//   <in>/day.png        -> day-2k.jpg and day-1k.jpg
//   <in>/night.png      -> night-2k.jpg and night-1k.jpg
//   kit-materials.json  -> its textures, copied as they are (512 px detail maps)
//   <in>/rig_bake.json  -> rig.json, the manifest the game reads
//
// Unlike the first rig (scripts/rig-pack.mjs), this pack is too big for the
// game's own folder, so it goes to the assets host
// (https://assets.longlight.games/flarestack/, already in the page security
// policy). Files there are never replaced, so the folder is named after the
// bake's input hash: a new bake is a new folder, and the game's
// src/data/rig/kit-packs.json says which folder to load.
//
// Same formats as the first rig, for the same reason: the page security
// policy blocks decoders that build code at run time (Draco, KTX2), so the
// meshes are quantized (KHR_mesh_quantization, read by three.js itself) and
// the lightmaps are JPEG.
//
//   node scripts/rigkit-pack.mjs [--in tools/blender/rigkit/out/single] [--out <folder>]
//
// With no --out, it writes to tools/blender/rigkit/packs/<rig>-<hash>/,
// ready to copy into Jxstrr0/longlight-assets files/flarestack/rigkit/.
//
//   node scripts/rigkit-pack.mjs --crew [--in tools/blender/rigkit/out/crew] [--out <folder>]
//
// packs the crew (tools/blender/rigkit/crew.py, Rocketbox people): each
// hand's glb quantized with its moves thinned (keys that a straight line
// between their neighbours already gives are dropped), its colour maps
// copied, and crew.json. The folder is crew-<hash of the files>.

import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Logger, NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, prune, quantize, resample } from '@gltf-transform/functions';
import jpeg from 'jpeg-js';
import { PNG } from 'pngjs';

const args = process.argv.slice(2);
const opt = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : fallback;
};
const crew = args.includes('--crew');
const inDir = opt('--in', crew ? 'tools/blender/rigkit/out/crew' : 'tools/blender/rigkit/out/single');
/** JPEG quality for the lightmaps: smooth light needs little to look clean. */
const LIGHTMAP_QUALITY = 90;

function readPng(buffer) {
  const png = PNG.sync.read(buffer);
  return { data: new Uint8Array(png.data), width: png.width, height: png.height };
}

/** Halves an RGBA image (2 x 2 box average). */
function half(img) {
  const w = img.width >> 1;
  const h = img.height >> 1;
  const out = new Uint8Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      for (let c = 0; c < 4; c++) {
        const at = (yy, xx) => img.data[(yy * img.width + xx) * 4 + c];
        out[(y * w + x) * 4 + c] = (at(2 * y, 2 * x) + at(2 * y, 2 * x + 1) + at(2 * y + 1, 2 * x) + at(2 * y + 1, 2 * x + 1) + 2) >> 2;
      }
    }
  }
  return { data: out, width: w, height: h };
}

async function packGlb(outDir) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(path.join(inDir, 'rig_raw.glb'));
  // uv0 tiles past 0..1 on purpose and stays unquantized; no need to say so each time.
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  await doc.transform(
    // Materials look the same to glTF (the game paints them by name), so
    // keep each name or they would all merge into one.
    dedup({ keepUniqueNames: true }),
    // No glTF texture points at uv0 or uv1 (the game adds the textures), so keep them.
    prune({ keepExtras: true, keepAttributes: true }),
    // 14-bit positions are 4 mm steps over the 60 m lease; 8-bit normals
    // only decide where snow settles; the vertex light is square-rooted
    // in the bake, so 8 bits keep the darks smooth.
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 14, quantizeColor: 8 }),
  );
  const file = path.join(outDir, 'rig.glb');
  await io.write(file, doc);
  return file;
}

const ROCKETBOX_LICENCE = `The people in this folder are from Microsoft Rocketbox
(https://github.com/microsoft/Microsoft-Rocketbox), shrunk and repacked for
Flare Stack by tools/blender/rigkit/crew.py and scripts/rigkit-pack.mjs.

MIT License

Copyright (c) 2020 Microsoft

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

/** One hand: quantized, moves thinned, pictures left out (the game adds them). */
async function packHand(src, dst) {
  const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
  const doc = await io.read(src);
  doc.setLogger(new Logger(Logger.Verbosity.ERROR));
  // A Biped's bones only turn: keep each bone's rotation, and position only
  // for the pelvis (the body's bob and sway). Scale never changes.
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      const keep = ch.getTargetPath() === 'rotation' || (ch.getTargetPath() === 'translation' && /Pelvis$/.test(ch.getTargetNode()?.getName() ?? ''));
      if (!keep) {
        const sampler = ch.getSampler();
        ch.dispose();
        sampler?.dispose();
      }
    }
  }
  await doc.transform(
    dedup({ keepUniqueNames: true }),
    prune({ keepAttributes: true }),
    // Drop keys a straight line between their neighbours already gives.
    resample({ tolerance: 2e-4 }),
    quantize({ quantizePosition: 14, quantizeNormal: 8, quantizeTexcoord: 12, quantizeWeight: 8 }),
  );
  // Rotations as 16-bit numbers instead of 32-bit floats: glTF allows it for
  // rotations, and three.js reads them as they are. Half the size, no visible change.
  const done = new Set();
  for (const anim of doc.getRoot().listAnimations()) {
    for (const ch of anim.listChannels()) {
      const out = ch.getSampler()?.getOutput();
      if (ch.getTargetPath() !== 'rotation' || !out || done.has(out) || out.getComponentType() !== 5126) continue;
      const src = out.getArray();
      const q = new Int16Array(src.length);
      for (let i = 0; i < src.length; i++) q[i] = Math.round(Math.max(-1, Math.min(1, src[i])) * 32767);
      out.setArray(q).setNormalized(true);
      done.add(out);
    }
  }
  await io.write(dst, doc);
}

async function packCrew() {
  const manifest = JSON.parse(await readFile(path.join(inDir, 'crew.json'), 'utf8'));
  const files = [...manifest.hands.map((h) => h.glb), ...new Set(manifest.hands.flatMap((h) => Object.values(h.materials)))].sort();
  // The folder is named after what goes in it, so a new build is a new folder.
  const hash = createHash('sha256');
  for (const f of files) hash.update(await readFile(path.join(inDir, f)));
  const outDir = opt('--out', path.join('tools/blender/rigkit/packs', `crew-${hash.digest('hex').slice(0, 16)}`));
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  const written = [];
  for (const f of files) {
    const dst = path.join(outDir, f);
    if (f.endsWith('.glb')) await packHand(path.join(inDir, f), dst);
    else await copyFile(path.join(inDir, f), dst);
    written.push(dst);
  }
  await writeFile(path.join(outDir, 'crew.json'), JSON.stringify(manifest, null, 2) + '\n');
  // MIT asks for its notice to travel with the files.
  const licence = path.join(outDir, 'LICENSE-rocketbox.txt');
  await writeFile(licence, ROCKETBOX_LICENCE);
  written.push(licence);
  return { outDir, written };
}

async function report(outDir, written) {
  let total = 0;
  for (const f of written) {
    const kb = (await stat(f)).size / 1024;
    total += kb;
    console.log(`[pack] ${f}: ${kb.toFixed(0)} KB`);
  }
  console.log(`[pack] total ${(total / 1024).toFixed(2)} MB in ${outDir}`);
}

async function main() {
  if (crew) {
    const { outDir, written } = await packCrew();
    return report(outDir, written);
  }
  const bake = JSON.parse(await readFile(path.join(inDir, 'rig_bake.json'), 'utf8'));
  if (!bake.baked) throw new Error('rig_bake.json says nothing was baked (a --no-bake run?)');
  const outDir = opt('--out', path.join('tools/blender/rigkit/packs', `${bake.rig}-${bake.inputHash}`));
  await rm(outDir, { recursive: true, force: true });
  await mkdir(outDir, { recursive: true });
  const written = [await packGlb(outDir)];

  const lightmaps = {};
  for (const name of ['day', 'night']) {
    const full = readPng(await readFile(path.join(inDir, `${name}.png`)));
    const sizes = full.width >= 2048 ? { '2k': full, '1k': half(full) } : { '1k': full };
    lightmaps[name] = {};
    for (const [label, img] of Object.entries(sizes)) {
      const file = path.join(outDir, `${name}-${label}.jpg`);
      await writeFile(file, jpeg.encode(img, LIGHTMAP_QUALITY).data);
      lightmaps[name][label] = path.basename(file);
      written.push(file);
    }
  }

  // Only the textures the kit's materials use, under their own names.
  const kit = JSON.parse(await readFile('src/data/rig/kit-materials.json', 'utf8'));
  const used = new Set(Object.values(kit.materials).map((m) => m.texture).filter(Boolean));
  const textures = {};
  for (const name of [...used].sort()) {
    const src = kit.textures[name];
    if (!src) throw new Error(`kit-materials.json: no file for texture "${name}"`);
    const file = path.join(outDir, path.basename(src));
    await copyFile(src, file);
    textures[name] = path.basename(src);
    written.push(file);
  }

  const manifest = {
    ...bake,
    commit: process.env.GITHUB_SHA?.slice(0, 7) ?? null,
    files: { glb: 'rig.glb', lightmaps, textures },
  };
  await writeFile(path.join(outDir, 'rig.json'), JSON.stringify(manifest, null, 2) + '\n');
  await report(outDir, written);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
