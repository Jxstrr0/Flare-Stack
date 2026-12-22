// Offline play (src/pwa/): what the service worker keeps, and that it only
// ever touches its own caches (and Doghouse's old ones).

import { describe, expect, it } from 'vitest';
import { CACHE_PREFIX, MUSIC_STORE, PACKS_STORE, SKIP_MESSAGE, coreFiles, packFolders, serviceWorkerSource } from '../src/pwa/serviceWorker';
import kitPacks from '../src/data/rig/kit-packs.json';

describe('service worker', () => {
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
