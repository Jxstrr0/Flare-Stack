# release notes in files of their own

## Status

- [x] A feature PR adds one note in `docs/next/` instead of editing `VERSION`,
      `news.json` and this file, so merging one no longer puts a conflict in
      the others. `npm run release` collects the notes and raises the version
      once (`docs/next/README.md`)
