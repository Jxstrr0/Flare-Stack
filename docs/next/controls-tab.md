# a Controls tab: your own keys, gamepad menus and two taps instead of a hold

## What's new

- Settings has a Controls tab: change any key, or have Shut in and Bit trip take two taps instead of a hold.
- A gamepad now works every menu, and pulling it out pauses the game.
- New keys for the next speed (N), mute (M) and full screen (L). Full screen is under Settings, Display too.

## Status

- [x] Settings, Controls: every key can be changed (`src/ui/keys.ts`), with Gloves mode and Weight in the cab moved there; the key caps on the cab follow
- [x] Two taps instead of a hold, for anyone who finds holding hard
- [x] A gamepad moves around the start screen, pause card, plan, career and reports (`src/ui/padmenu.ts`), and a lost one pauses the tour
- [x] Esc goes back from every card that has a Back or Close, and opens the pause card on the plan screen
- [x] Full screen where the browser has it, on the Display tab and a key
- [x] Enter and Space press Flow check and Casing when they have the focus
