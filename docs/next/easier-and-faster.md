# easier to read, quicker to open

## What's new
- The start screen comes up sooner, most of all on a slow connection.
- Gauge names are no longer crossed out by their own trend line, and small red and greyed-out words are easier to read.
- On a short phone the clock no longer hides behind the view buttons.

## Status
- [x] Checked text size, contrast, colour-blind safety, reduced motion and one-handed reach at 360 to 390 px wide. Fixed: gauge names, small red words on a card (`--danger-text`), greyed-out controls, the gauge page dots, the Credits link, the kill chart's numbers, and the clock on a 360 by 560 screen.
- [x] The 3D engine no longer loads before the start screen: `atSea` and `siteOf` moved to `src/render/siteKind.ts`, so the sound code stops pulling three.js in. The start script went from 1.12 MB to 0.83 MB, and the size check now holds it under 0.95 MB.
- [x] The cab glass's frost picture is drawn the first time it frosts, not for every rig.
