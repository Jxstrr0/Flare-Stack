# half the first download, and full graphics comes back

## What's new

- The rig loads much sooner: a first visit downloads half as much, and the start screen shows its rig right away.
- Auto graphics no longer gets stuck on Lite, for example after a visit in Low Power Mode.

## Status

- [x] Rig models ship stepped and gzipped (`.glbz`), and the rigs share one textures folder: a first visit is about 4.0 MB, down from 8.4 MB
- [x] The start screen shows a still of a single rig (November to March) until the live one is ready; `node scripts/title-still.mjs` redraws it
- [x] Auto graphics treats a steady 30 fps as a limit, not a slow phone, and tries full quality again a day after dropping to Lite
