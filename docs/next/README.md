# Notes for the next release

Every feature PR adds **one file of its own** here, and leaves `VERSION`,
`src/data/news.json` and `docs/STATUS.md` alone. That way two PRs never edit
the same lines, and merging one doesn't put a conflict in the others.

Name the file after the change (`kick-grades.md`, lowercase with dashes):

```md
# every kick counts on the report

## What's new

- Every kick is graded now, even one nobody shuts in.

## Status

- [x] A kick left open goes on the report with its biggest gain
```

- **Title** (`# `): a few words, lowercase like a PR title. No version number,
  here or in the PR's own title.
- **What's new**: what a player will notice, up to three lines of 150
  characters or less, each starting with `- `. Leave the part out if a player
  won't notice. The release puts these in the string table, so don't add
  `news.*` strings yourself.
- **Status**: what changed, for `docs/STATUS.md`. Any Markdown but `## `.
- A new row in the version table of `docs/SAVES.md` says `next` where the
  release number goes. Save numbers are still agreed between threads first.

`npm test` checks every note here, so a badly made one fails its own PR.

## Making the release

When some notes have merged, on a fresh branch from `main`:

1. `npm run release` (or `npm run release -- 1.3.0.0` for a bigger step). It
   raises `VERSION` once, moves the What's new lines and status text into place
   and deletes the notes.
2. Read the diff, then open a PR with the title it prints. If more than three
   What's new lines were waiting, it lists the ones it left out: the start
   screen only shows three.
3. Merge on green. The GitHub release is made from `VERSION`, as always.

Merging a feature PR still puts it live straight away. Until the release
merges, the game shows the last version number and no What's new note for it.
Only one release PR at a time.
