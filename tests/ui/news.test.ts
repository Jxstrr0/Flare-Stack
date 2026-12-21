// What's new (src/ui/title.ts): a short note on the start screen after an update.

import { describe, expect, it } from 'vitest';
import news from '../../src/data/news.json';
import { hasString } from '../../src/data/strings';
import { compareVersions, newsSince } from '../../src/ui/title';

describe("what's new", () => {
  it('compares versions number by number', () => {
    expect(compareVersions('1.2.10.0', '1.2.9.0')).toBe(1);
    expect(compareVersions('1.2.14.0', '1.2.14.0')).toBe(0);
    expect(compareVersions('1.2.14.0', '1.3.0.0')).toBe(-1);
  });

  it('lists the releases newest first, every line in the string table', () => {
    const versions = news.releases.map((r) => r.version);
    expect([...versions].sort((a, b) => compareVersions(b, a))).toEqual(versions);
    for (const r of news.releases) {
      expect(r.lines.length).toBeGreaterThan(0);
      expect(r.lines.length).toBeLessThanOrEqual(3);
      for (const key of r.lines) expect(hasString(key), key).toBe(true);
    }
  });

  it('shows what came out since the last visit, and nothing once seen', () => {
    const newest = news.releases[0]!.version;
    expect(newsSince(newest, newest)).toBeNull();
    const shown = newsSince('1.2.13.0', newest);
    expect(shown?.version).toBe(newest);
    expect(shown!.lines.length).toBeLessThanOrEqual(3);
    // A release not out yet on this build stays hidden.
    expect(newsSince('1.2.13.0', '1.2.13.0')).toBeNull();
  });

  it('shows a player from before the note the latest few lines', () => {
    expect(newsSince(null, news.releases[0]!.version)?.lines.length).toBeGreaterThan(0);
  });
});
