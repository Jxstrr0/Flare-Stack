# Sound

How the game's sound is put together. The crew's voices have their own page,
`docs/VOICES.md`.

- **Pure cues, live sound.** `src/audio/cues.ts` reads the sim and decides
  what should be heard (a lamp going red, a new radio call, a connection
  starting, the hum's pitch and level). `src/audio/synth.ts` makes the noise
  with Web Audio. Every number is in `src/data/tuning/audio.json`.
- **Four sliders** on the pause card: Alarms, Radio, Machinery and Music (milestone 11; music starts at 35%, docs/MUSIC.md).

## Recorded machinery (milestone 7)

Five Freesound CC0 recordings in `public/packs/machinery/`, about 160 kB in
all, fetched once sound starts (never the first load). Credits are in
`credits/ledger.json` and `CREDITS.md`.

| File | From | Plays as |
| --- | --- | --- |
| `engine.mp3` | a large diesel generator | the rig's diesel, faster with the load |
| `pump.mp3` | a pump with a steady stroke | the mud pump, sped up or slowed to the sim's strokes a minute |
| `rotary.mp3` | a drill rig's electric motor whine | the rotary, faster with rpm |
| `slips.mp3` | an air release on an oil rig | slips set and pulled at each connection |
| `clank.mp3` | a metal pipe set down on concrete | the stand stabbed into the box |

- **Loops** are cut so they repeat cleanly: a crossfaded loop of 6 s (the
  pump: exactly 30 of its strokes), with 0.1 s of the same loop before and
  after it in the file. The game loops the middle, so a phone's mp3 decoder
  adding a little delay can't put a click in the loop. Encoded mono, 32 kHz,
  64 kbps.
- **Levels** were matched (A-weighted) to the synth layers they replace, so
  the mix sounds about as before. Tune by ear in `machinery.recorded`.
- **The synth stays as the fallback.** It plays until the recordings load,
  and for good if they can't; once they take over, its oscillators stop.
- **Someone hurt** (a recordable or lost-time call): the machinery drops
  away, the radio waits a beat, then the toolpush makes the call; the rig
  comes back after a few seconds (`incident` in the tuning). No cries or
  injury sounds, ever.
- **Changing a file:** give it a new name (`engine-v2.mp3`) so phones that
  kept the old one offline fetch the new one, add its ledger row, run
  `npm run credits`, and update `MACHINERY_FILES` and `loopSeconds`.

## The phone buzz (milestone 12)

Kelbo added it to 1.0 on 19 Dec 2026. The alarms you can feel come from the
same cues as the sound (`src/audio/cues.ts`). `src/audio/haptics.ts` buzzes
the phone through the Vibration API for a blowout, the H2S siren, a lamp
going red (a kick, a stuck string's DRAG, the shoe), someone getting hurt,
shutting in (a short thump) and a lamp going amber (a tap). Patterns and their
order are in `src/data/tuning/haptics.json`. One buzz per frame, the
strongest, and nothing more for 1.5 seconds after it.

- **Android only.** iPhone browsers don't have the Vibration API. Safari's
  old trick of clicking a hidden switch only works on a tap now, and Apple
  has closed it in recent iOS, so the game doesn't try it. On an iPhone the
  switch is hidden and nothing buzzes.
- **The switch**: "Buzz the phone on alarms" in the pause card's Sound
  group, on by default (`settings.haptics`; settings, not the save).
- Never buzzes while paused or in a test scene.
