# saves that won't open no longer stop the game

## What's new

- A broken save code is refused before it can touch the tour you're on.
- A stored tour that won't open is put aside, so the game always starts.

## Status

- [x] Every loaded save gets a trial run on a copy first (`src/ui/trial.ts`); one that throws is refused, and numbers no well could have are refused before that
- [x] A stored save this version can't read is put aside, never written over, and comes back when an update can open it (`src/game/save/aside.ts`)
- [x] A daily result with a date that isn't a real day is dropped (it froze the start), and the leaderboard caps what it draws
