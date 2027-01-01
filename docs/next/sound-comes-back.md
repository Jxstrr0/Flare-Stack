# sound comes back after a phone call

## What's new

- On iPhone, the sound comes back after a phone call or Siri. Settings, Sound can also play the game in silent mode.
- If the game can't start or gets stuck, it says so and offers a reload, instead of a blank or frozen screen.

## Status

- [x] Sound: an iPhone's interrupted sound (a call, Siri, an alarm) starts again at the next tap or frame; it used to stay silent until a reload
- [x] Settings, Sound: Play in silent mode, shown only on an iPhone or iPad whose Safari allows it. Off by default
- [x] A start that fails, a start that takes over 12 seconds and a run of broken frames each say what to do (`src/ui/trouble.ts`)
