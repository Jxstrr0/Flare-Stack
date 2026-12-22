# faster first load, lighter frames

## What's new

- The game downloads faster the first time, and each frame is less work for your phone.

## Status

- [x] The notes inside `src/data/*.json` ("about" entries) are left out of the built game (`dropDataNotes` in vite.config.ts): the code is about 65 kB smaller to download, 10%
- [x] The machines' shared material has a twin for each kind of mesh (`src/render/machine.ts`), so three.js no longer sets it up again several times a frame, and the gauges' trend lines reuse their spacing
