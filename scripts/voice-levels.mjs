// Works out how much to turn each crew voice line up or down so they all come
// over the radio equally loud (audit fix L8, 21 Dec 2026), and writes
// src/data/voice/levels.json (decibels per line id). The recordings
// themselves are never touched.
//
//   node scripts/voice-levels.mjs [folder of flarestack/voice from longlight-assets]
//
// Run it by hand after adding lines; it needs ffmpeg. Crews B and C live on
// the assets host, so point it at a checkout of that repo's files; without
// one it downloads them.
//
// Each line is measured the way the game plays it: through the radio's band
// and its soft clip (audio.json `voice`, synth.ts playThroughRadio), counting
// only the parts where someone is talking, so pauses don't make a line look
// quiet. The gain goes in before the clip, as in the game, so it is solved
// for by a few rounds of measure and correct.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const voice = read('src/data/tuning/audio.json').voice;
const crews = read('src/data/voice/crews.json');
const packs = ['esker', 'coldspring'].map((n) => read(`src/data/voice/${n}.json`));
const local = process.argv[2]?.replace(/\/?$/, '/');
const RATE = 24000;
const CREW = new Set(['toolpush', 'mudLogger', 'derrickhand', 'floorhand']);

/** Where every line's file is, crews B and C included (the same names as src/audio/voice.ts). */
const files = {};
for (const p of packs) {
  for (const [id, l] of Object.entries(p.lines)) {
    files[id] = `public/${p.pack}${l.file}`;
    if (!CREW.has(l.speaker)) continue;
    for (const set of crews.sets) {
      const name = `${set.folder}${l.file.replace(/\.mp3$/, `-${set.id.toLowerCase()}.mp3`)}`;
      files[`${id}-${set.id}`] = local && existsSync(local + name) ? local + name : crews.base + name;
    }
  }
}

function decode(file) {
  const raw = execFileSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(RATE), '-'], { maxBuffer: 1 << 28 });
  return new Float32Array(raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.length));
}

/** Web Audio's own high-pass and low-pass (Q 1 dB, its default). */
function biquad(x, type, hz) {
  const w = (2 * Math.PI * hz) / RATE;
  const alpha = Math.sin(w) / (2 * 10 ** (1 / 20));
  const c = Math.cos(w);
  const s = type === 'lowpass' ? 1 - c : 1 + c;
  const b0 = s / 2;
  const b1 = type === 'lowpass' ? s : -s;
  const a0 = 1 + alpha;
  const y = new Float32Array(x.length);
  let [x1, x2, y1, y2] = [0, 0, 0, 0];
  for (let i = 0; i < x.length; i++) {
    const v = (b0 * x[i] + b1 * x1 + b0 * x2 + 2 * c * y1 - (1 - alpha) * y2) / a0;
    [x2, x1, y2, y1] = [x1, x[i], y1, v];
    y[i] = v;
  }
  return y;
}

/** Loudness of the talking parts after the clip, dB: 50 ms blocks within 15 dB of the loudest tenth. */
function loudness(band, gain) {
  const norm = Math.tanh(voice.drive);
  const step = RATE / 20;
  const blocks = [];
  for (let at = 0; at + step <= band.length; at += step) {
    let sum = 0;
    for (let i = at; i < at + step; i++) {
      const v = Math.tanh(voice.drive * Math.max(-1, Math.min(1, band[i] * gain))) / norm;
      sum += v * v;
    }
    blocks.push(sum / step);
  }
  blocks.sort((a, b) => b - a);
  const top = blocks[Math.floor(blocks.length / 10)];
  const talking = blocks.filter((b) => b > top / 10 ** 1.5);
  return 10 * Math.log10(talking.reduce((a, b) => a + b, 0) / talking.length);
}

const measured = Object.entries(files).map(([id, file]) => {
  const band = biquad(biquad(decode(file), 'highpass', voice.lowHz), 'lowpass', voice.highHz);
  return { id, band, before: loudness(band, 1) };
});
const target = voice.targetDb;
const db = {};
let [low, high] = [Infinity, -Infinity];
for (const m of measured) {
  let gain = 0;
  for (let i = 0; i < 12; i++) gain += target - loudness(m.band, 10 ** (gain / 20));
  gain = Math.max(-voice.maxTrimDb, Math.min(voice.maxTrimDb, gain));
  db[m.id] = Math.round(gain * 10) / 10;
  const after = loudness(m.band, 10 ** (db[m.id] / 20));
  low = Math.min(low, after);
  high = Math.max(high, after);
}
const before = measured.map((m) => m.before).sort((a, b) => a - b);
console.log(`${measured.length} lines: ${before[0].toFixed(1)} to ${before.at(-1).toFixed(1)} dB before (middle ${before[before.length >> 1].toFixed(1)}), ${low.toFixed(1)} to ${high.toFixed(1)} after`);
writeFileSync(
  'src/data/voice/levels.json',
  `${JSON.stringify(
    {
      about: 'How much each recorded line is turned up or down, dB, so every voice comes over the radio equally loud (audit fix L8). Written by scripts/voice-levels.mjs; do not edit by hand.',
      db,
    },
    null,
    1,
  )}\n`,
);
