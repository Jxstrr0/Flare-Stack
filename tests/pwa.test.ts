// Offline play (src/pwa/): what the service worker keeps, and that it only
// ever touches its own caches (and Doghouse's old ones).

import { describe, expect, it } from 'vitest';
import { CACHE_PREFIX, MUSIC_STORE, PACKS_STORE, SKIP_MESSAGE, coreFiles, packFolders, serviceWorkerSource } from '../src/pwa/serviceWorker';
import kitPacks from '../src/data/rig/kit-packs.json';

describe('service worker', () => {
  it('takes the hashed files from the browser\u2019s own copy, and only the plain names afresh', async () => {
    const source = serviceWorkerSource('b1', ['assets/index-abc12345.js', 'icons/icon-192.png']);
    const asked: { url: string; cache: string }[] = [];
    const on: Record<string, (e: { waitUntil(p: Promise<unknown>): void }) => void> = {};
    const self = { registration: { scope: 'https://x.test/' }, location: { origin: 'https://x.test' }, addEventListener: (type: string, fn: (typeof on)[string]) => void (on[type] = fn) };
    const caches = { open: async () => ({ add: async (r: { url: string; cache: string }) => void asked.push(r) }) };
    class Req {
      cache: string;
      constructor(public url: string, init: { cache: string }) {
        this.cache = init.cache;
      }
    }
    new Function('self', 'caches', 'Request', 'URL', source)(self, caches, Req, URL);
    let done: Promise<unknown> = Promise.resolve();
    on.install!({ waitUntil: (p) => void (done = p) });
    await done;
    expect(asked.map((r) => [r.url, r.cache])).toEqual([
      ['./', 'reload'],
      ['assets/index-abc12345.js', 'default'],
      ['icons/icon-192.png', 'reload'],
    ]);
  });

  it('keeps the shell on install, not the packs', () => {
    const files = coreFiles([
      'index.html',
      'assets/index-abc.js',
      'assets/index-abc.css',
      'assets/font-abc.woff2',
      'manifest.webmanifest',
      'icons/icon-192.png',
      'packs/floor/dog-sfx-flr-0001.mp3',
      'packs/voice-esker/DOG-PUSH-0001.mp3',
      'sw.js',
    ]);
    expect(files).toEqual(['assets/font-abc.woff2', 'assets/index-abc.css', 'assets/index-abc.js', 'icons/icon-192.png', 'manifest.webmanifest']);
  });

  it('names its store flarestack- and deletes only its own older stores, Doghouse-era ones included', () => {
    const source = serviceWorkerSource('0.7.0.0-x', ['assets/index-abc.js']);
    expect(CACHE_PREFIX).toBe('flarestack-');
    expect(source).toContain("const PREFIX = 'flarestack-';");
    expect(source).toContain("const OLD_PREFIX = 'doghouse-';");
    expect(source).toContain('(k.startsWith(PREFIX) && k !== STORE && k !== PACKS && k !== MUSIC) || k.startsWith(OLD_PREFIX)');
    expect(source).toContain('["./","assets/index-abc.js"]');
    expect(source).toContain(SKIP_MESSAGE);
  });

  it('keeps the rig v2 packs from build to build, only for the folders the game names', () => {
    const folders = packFolders(kitPacks);
    expect(PACKS_STORE.startsWith(CACHE_PREFIX)).toBe(true);
    expect(MUSIC_STORE.startsWith(CACHE_PREFIX)).toBe(true);
    expect(folders).toContain(`${kitPacks.base}${kitPacks.packs.single}/`);
    expect(folders).toContain(`${kitPacks.base}${kitPacks.crew}/`);
    expect(folders).toContain(`${kitPacks.base}${kitPacks.textures}/`);
    for (const f of folders) expect(f).toMatch(/^https:\/\/assets\.longlight\.games\/flarestack\/rigkit\/[a-z]+-[0-9a-f]+\/$/);
    const source = serviceWorkerSource('b', ['a.js'], folders);
    expect(source).toContain(JSON.stringify(folders));
    expect(source).toContain(`const PACKS = '${PACKS_STORE}';`);
    expect(() => new Function(source)).not.toThrow();
  });

  it('is valid JavaScript', () => {
    // Parse only: the worker's globals don't exist here.
    expect(() => new Function(serviceWorkerSource('b', ['a.js']))).not.toThrow();
  });
});
