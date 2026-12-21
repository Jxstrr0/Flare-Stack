// Collects the notes in docs/next/ into one release.
//
// A feature PR never edits VERSION, src/data/news.json or docs/STATUS.md
// (every PR did, so each merge put a conflict in all the others). It adds one
// small file of its own, docs/next/<name>.md (docs/next/README.md says how).
// `npm run release` on a branch of its own then, in one go:
//   1. bumps VERSION (1.2.36.0 to 1.2.37.0, or the number given:
//      `npm run release -- 1.3.0.0`),
//   2. adds the What's new lines to news.json and the string table,
//   3. adds each note's status to docs/STATUS.md,
//   4. puts the version on any "| next |" row in docs/SAVES.md,
//   5. deletes the notes it collected.
// Merging that PR makes the GitHub release, as before (publish-release.yml).
// tests/release.test.ts checks every waiting note, so a bad one fails its own PR.
//
// Plain Node, no packages.

import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const NOTES = 'docs/next';
/** The start screen shows three lines at most (newsSince in src/ui/title.ts). */
export const MAX_NEWS = 3;
export const MAX_NEWS_CHARS = 150;

/** Reads a note: its title, What's new lines and status text. Throws, in plain words, if it is badly made. */
export function parseNote(name, text) {
  const wrong = (why) => new Error(`${NOTES}/${name}.md: ${why}`);
  if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(name)) throw wrong('name the file in lowercase words with dashes, like kick-grades.md');
  const [top, ...parts] = text.replaceAll('\r\n', '\n').split(/^## /m);
  const title = /^# (.+)\n\s*$/.exec(top)?.[1].trim();
  if (!title) throw wrong('start with "# " and a short title, then the "## " parts');
  const sections = new Map(parts.map((p) => [p.split('\n', 1)[0].trim(), p.slice(p.indexOf('\n') + 1).trim()]));
  for (const heading of sections.keys()) {
    if (heading !== "What's new" && heading !== 'Status') throw wrong(`"## ${heading}" isn't a part of a note; use "## What's new" and "## Status"`);
  }
  if (!sections.get('Status')) throw wrong('it needs a "## Status" part saying what changed');
  const news = (sections.get("What's new") ?? '').split('\n').filter((line) => line.trim() !== '').map((line) => {
    if (!line.startsWith('- ')) throw wrong('each What\'s new line starts with "- " and stays on one line');
    return line.slice(2).trim();
  });
  if (news.length > MAX_NEWS) throw wrong(`at most ${MAX_NEWS} What's new lines`);
  for (const line of news) if (line.length > MAX_NEWS_CHARS) throw wrong(`a What's new line is over ${MAX_NEWS_CHARS} characters`);
  return { name, title, news, status: sections.get('Status') };
}

/** Every note waiting for a release, by file name (the README is not a note). */
export function waitingNotes(root) {
  return readdirSync(new URL(`${NOTES}/`, root))
    .filter((file) => file.endsWith('.md') && file !== 'README.md')
    .sort()
    .map((file) => parseNote(file.slice(0, -3), readFileSync(new URL(`${NOTES}/${file}`, root), 'utf8')));
}

/** The next version: the third number goes up, the last goes back to 0. */
export function nextVersion(version) {
  const [major, minor, patch] = version.split('.').map(Number);
  return `${major}.${minor}.${patch + 1}.0`;
}

/** The string table key for a note's What's new line: kick-grades gives news.kickGrades, then news.kickGrades2. */
function newsKey(name, i) {
  return `news.${name.replace(/-(.)/g, (_, c) => c.toUpperCase())}${i ? i + 1 : ''}`;
}

/** Replaces the one place `find` matches, or stops: a file that has changed shape must not be half edited. */
function replaceOnce(text, find, put, where) {
  if (!find.test(text)) throw new Error(`${where} has changed shape: scripts/release.mjs can't find where to write.`);
  return text.replace(find, put);
}

/**
 * The files after the release, from the files before it. `files` holds the
 * text of version, news, strings, status and saves; `date` reads like
 * "21 Dec 2026". `leftOut` lists What's new lines past the three that fit:
 * every note gets one before any gets a second.
 */
export function release(files, notes, version, date) {
  if (notes.length === 0) throw new Error(`No notes in ${NOTES}/, nothing to release.`);
  if (!/^\d+\.\d+\.\d+\.\d+$/.test(version)) throw new Error(`The version must be four numbers like 1.2.0.0, not ${version}`);
  const all = notes.flatMap((n) => n.news.map((text, i) => ({ key: newsKey(n.name, i), text, i }))).sort((a, b) => a.i - b.i);
  const lines = all.slice(0, MAX_NEWS);
  const out = { ...files, version: `${version}\n` };

  if (lines.length > 0) {
    const entry = `    { "version": "${version}", "lines": [${lines.map((l) => `"${l.key}"`).join(', ')}] },\n`;
    out.news = replaceOnce(files.news, /("releases": \[\n)/, (m) => m + entry, 'src/data/news.json');
    const strings = lines.map(({ key, text }) => {
      if (files.strings.includes(`'${key}'`)) throw new Error(`${key} is already in the string table: rename its note.`);
      return `  '${key}': '${text.replaceAll('\\', '\\\\').replaceAll("'", '\\u2019')}',\n`;
    });
    out.strings = replaceOnce(files.strings, /( {2}'news\.ok': .*\n)/, (m) => m + strings.join(''), 'src/data/strings/en.ts');
  }

  const titles = notes.map((n) => n.title).join('; ');
  out.status = replaceOnce(
    files.status,
    /^Updated .*?: [\d.]+ \(.*?\), all twelve/m,
    () => `Updated ${date}: ${version} (${titles}; src/data/news.json lists the releases before it), all twelve`,
    'docs/STATUS.md',
  );
  out.status = `${out.status.trimEnd()}\n${notes.map((n) => `\n## ${n.title[0].toUpperCase()}${n.title.slice(1)} (${version})\n\n${n.status}\n`).join('')}`;
  out.saves = files.saves.replaceAll('| next |', `| ${version} |`);
  return { files: out, title: `${version}: ${titles}`, leftOut: all.slice(MAX_NEWS).map((l) => l.text) };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('../', import.meta.url);
  const paths = { version: 'VERSION', news: 'src/data/news.json', strings: 'src/data/strings/en.ts', status: 'docs/STATUS.md', saves: 'docs/SAVES.md' };
  const files = Object.fromEntries(Object.entries(paths).map(([k, p]) => [k, readFileSync(new URL(p, root), 'utf8')]));
  const notes = waitingNotes(root);
  const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'America/Regina' });
  const done = release(files, notes, process.argv[2] ?? nextVersion(files.version.trim()), date);
  for (const [k, p] of Object.entries(paths)) writeFileSync(new URL(p, root), done.files[k]);
  for (const n of notes) rmSync(new URL(`${NOTES}/${n.name}.md`, root));
  console.log(`Collected ${notes.length} note${notes.length === 1 ? '' : 's'}. Commit, and title the PR:\n  ${done.title}`);
  if (done.leftOut.length > 0) console.log(`The start screen shows ${MAX_NEWS} lines, so these What's new lines were left out:\n${done.leftOut.map((l) => `  - ${l}`).join('\n')}`);
}
