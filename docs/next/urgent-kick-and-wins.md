# a kick feels urgent, and the good moments feel good

## What's new

- A kick coming in lights Shut in, edges the window red, and keeps the crew's call to shut in on the radio until you do.
- Catching a kick early, killing it, setting casing and reaching TD each get a stamp on the window, a chime and a buzz.

## Status

- [x] Shut in is filled only while there's a kick to shut in (view.ts `alarm`), and the strip holds the crew's shut-in calls over newer chatter. Moments are worked out by src/game/moments.ts and stamped by src/ui/momentstamp.ts; a write-up gets none
- [x] On a phone held sideways the guide's ring round a fader no longer slips behind the buttons (style.css `.fader[data-guide]`)
