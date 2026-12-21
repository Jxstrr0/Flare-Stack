// The release notes in docs/next and the script that collects them (scripts/release.mjs).

import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import { MAX_NEWS, nextVersion, parseNote, release, waitingNotes } from '../scripts/release.mjs';

const root = pathToFileURL(`${process.cwd()}/`);
const read = (path: string): string => readFileSync(new URL(path, root), 'utf8');
const files = () => ({
  version: read('VERSION'),
  news: read('src/data/news.json'),
  strings: read('src/data/strings/en.ts'),
  status: read('docs/STATUS.md'),
  saves: read('docs/SAVES.md'),
});
const note = (name: string, news: string[]) => parseNote(name, `# ${name} title\n\n${news.length ? `## What's new\n\n${news.map((l) => `- ${l}`).join('\n')}\n\n` : ''}## Status\n\n- [x] ${name} done\n`);

describe('release notes', () => {
  it('can release every note waiting in docs/next', () => {
    const waiting = waitingNotes(root);
    if (waiting.length > 0) expect(() => release(files(), waiting, nextVersion(files().version.trim()), '1 Jan 2027')).not.toThrow();
  });

  it('refuses a badly made note, saying why', () => {
    const ok = '# a title\n\n## Status\n\n- done\n';
    expect(parseNote('a-note', ok)).toMatchObject({ title: 'a title', news: [], status: '- done' });
    expect(() => parseNote('A note', ok)).toThrow(/lowercase/);
    expect(() => parseNote('a', '## Status\n\n- done\n')).toThrow(/title/);
    expect(() => parseNote('a', '# a title\n')).toThrow(/Status/);
    expect(() => parseNote('a', `${ok}\n## News\n\n- hi\n`)).toThrow(/isn't a part/);
    expect(() => parseNote('a', `${ok}\n## What's new\n\nno dash\n`)).toThrow(/starts with/);
    expect(() => parseNote('a', `${ok}\n## What's new\n\n- ${'x'.repeat(200)}\n`)).toThrow(/characters/);
    expect(() => parseNote('a', `${ok}\n## What's new\n\n- 1\n- 2\n- 3\n- 4\n`)).toThrow(/at most/);
  });

  it('bumps the version once and puts each note in its place', () => {
    const before = { ...files(), saves: '| 99 | next | Something. |\n' };
    const { files: after, title, leftOut } = release(before, [note('zz-one', ["the crew won't", 'second']), note('zz-two', []), note('zz-three', ['x', 'y'])], '9.9.9.0', '1 Jan 2027');
    expect(after.version).toBe('9.9.9.0\n');
    expect(title).toBe('9.9.9.0: zz-one title; zz-two title; zz-three title');
    // Every note gets a line before any gets a second, and three is the most.
    const releases = JSON.parse(after.news).releases;
    expect(releases[0]).toEqual({ version: '9.9.9.0', lines: ['news.zzOne', 'news.zzThree', 'news.zzOne2'] });
    expect(releases.slice(1)).toEqual(JSON.parse(before.news).releases);
    expect(releases[0].lines).toHaveLength(MAX_NEWS);
    expect(leftOut).toEqual(['y']);
    expect(after.strings).toContain("  'news.zzOne': 'the crew won\\u2019t',\n");
    expect(after.status).toContain('Updated 1 Jan 2027: 9.9.9.0 (zz-one title; zz-two title; zz-three title;');
    expect(after.status).toContain('\n## Zz-two title (9.9.9.0)\n\n- [x] zz-two done\n');
    expect(after.saves).toBe('| 99 | 9.9.9.0 | Something. |\n');
  });

  it('leaves the What’s new list alone when no player will notice', () => {
    const { files: after } = release(files(), [note('zz-quiet', [])], '9.9.9.0', '1 Jan 2027');
    expect(after.news).toBe(files().news);
    expect(after.strings).toBe(files().strings);
  });

  it('goes up by the third number', () => {
    expect(nextVersion('1.2.36.0')).toBe('1.2.37.0');
    expect(nextVersion('1.2.9.4')).toBe('1.2.10.0');
  });
});
