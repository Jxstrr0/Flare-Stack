# Sound

How the game's sound is put together. The crew's voices have their own page,
`docs/VOICES.md`.

- **Pure cues, live sound.** `src/audio/cues.ts` reads the sim and decides
  what should be heard (a lamp going red, a new radio call, a connection
  starting, the hum's pitch and level). `src/audio/synth.ts` makes the noise
  with Web Audio. Every number is in `src/data/tuning/audio.json`.
- **Four sliders** on the pause card: Alarms, Radio, Machinery and Music (milestone 11; music starts at 35%, docs/MUSIC.md).

## Acknowledging alarms (21 Dec 2026)

Kelbo asked for a driller's HMI style acknowledge. Tapping the lamp panel
(Z on a keyboard, the right stick press on a gamepad, Enter with the panel
focused) acknowledges every lit lamp and every warning the crew called in
the last `fastCallSeconds` (`src/game/alarmack.ts`, one set per tour, not
saved). After that:

- the horn's and siren's reminders stop for those lamps and a red lamp
  burns steady instead of flashing (portrait panel and the 3D cab's
  annunciator); it stays red with its triangle until the trouble clears;
- repeats of an acknowledged warning come in quietly: no radio click or
  voice, the strip stays on the last call it showed, the log still lists it;
- they stop slowing the clock and stop dropping Fast and Skip (the sim takes
  the acknowledgements as an input: `src/sim/clock.ts` warningSign,
  recentCrewCall, timeScale, skipStop), except KICK and H2S
  (`ALWAYS_SLOW` in `src/sim/alarms.ts`), and the pit, gas and flow signs of
  a kick always count.

A lamp getting worse (amber to red), or clearing and coming back, sounds
again; so does any new lamp, any danger call, and a warning that stopped for
more than 1.5 radio cooldowns and comes back.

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

## The pipe handler (19 Dec 2026)

Six ElevenLabs sound effects (`eleven_text_to_sound_v3`, one take each, 28
credits; Kelbo's yes on 19 Dec 2026) in `public/packs/handler/`, about
117 kB. Only rigs with the pipe handler upgrade ever fetch them: all six load
the first time one is wanted.

| Line id | File | Plays when |
| --- | --- | --- |
| DOG-SFX-HND-0001 | `dog-sfx-hnd-0001-trough-lift.mp3` | the catwalk trough starts up the V-door ramp |
| DOG-SFX-HND-0002 | `dog-sfx-hnd-0002-trough-lower.mp3` | the trough starts back down |
| DOG-SFX-HND-0003 | `dog-sfx-hnd-0003-pipe-slide.mp3` | the skate pushes the joint out over the floor |
| DOG-SFX-HND-0004 | `dog-sfx-hnd-0004-racker-motor.mp3` | the racker starts each move |
| DOG-SFX-HND-0005 | `dog-sfx-hnd-0005-gripper-clamp.mp3` | a gripper head closes on pipe |
| DOG-SFX-HND-0006 | `dog-sfx-hnd-0006-gripper-release.mp3` | a gripper head lets go |

- **Timed by the 3D scene.** The machines' moves live in
  `src/render/rigkit/pipework.ts`, so a sound is posted as each move starts
  (`src/audio/handlersounds.ts`, a small queue) and the synth plays what was
  posted that frame on the machinery bus. No rig v2, no handler sounds.
- Trimmed, evened to about -16 LUFS, mono 32 kHz 64 kbps. Levels and the
  racker's timing are in `src/data/tuning/handler.json`; tune by ear.

## The rig floor and the weather (19 Dec 2026)

Thirteen ElevenLabs sound effects (`eleven_text_to_sound_v3`, one take each,
128 credits; Kelbo approved up to 2,000 on 19 Dec 2026) in
`public/packs/floor/`, about 650 kB. They load the first time the rig is
heard after sound starts. `src/audio/floorsounds.ts` decides what plays and
how loud (pure, tested); `src/audio/ambience.ts` plays it on the machinery
bus, under the incident duck. Levels are in `src/data/tuning/floorsound.json`;
tune by ear.

| Line id | File | Plays when |
| --- | --- | --- |
| DOG-SFX-FLR-0001 | `dog-sfx-flr-0001-slips-set.mp3` | the slips you see drop into the bowl |
| DOG-SFX-FLR-0002 | `dog-sfx-flr-0002-slips-pull.mp3` | the slips come out of the bowl |
| DOG-SFX-FLR-0003 | `dog-sfx-flr-0003-tong-break.mp3` | the hand tongs bite and torque a joint (connections and trip stands) |
| DOG-SFX-FLR-0004 | `dog-sfx-flr-0004-spinner.mp3` | the spinner spins a joint up before the tongs bite |
| DOG-SFX-FLR-0005 | `dog-sfx-flr-0005-iron-roughneck.mp3` | the iron roughneck makes a joint up, where the rig has one |
| DOG-SFX-FLR-0006 | `dog-sfx-flr-0006-elevator-latch.mp3` | the elevators latch the new stand at the top of a connection |
| DOG-SFX-FLR-0007 | `dog-sfx-flr-0007-topdrive-groan.mp3` | the top drive's torque climbs past 85% of its limit, or it stalls (at most every 6 s) |
| DOG-SFX-FLR-0008 | `dog-sfx-flr-0008-wind-mast.mp3` | loop: always a little wind, more with cloud and snow, most with the sea at the limit |
| DOG-SFX-FLR-0009 | `dog-sfx-flr-0009-rain-roof.mp3` | loop: offshore, as the sea passes 70% of the drilling limit |
| DOG-SFX-FLR-0010 | `dog-sfx-flr-0010-sleet-roof.mp3` | loop: with falling snow |
| DOG-SFX-FLR-0011 | `dog-sfx-flr-0011-shaker.mp3` | loop: with the mud coming back over the shakers |
| DOG-SFX-FLR-0012 | `dog-sfx-flr-0012-flowline.mp3` | loop: with the returns; pitched up and high-passed, it is also the kick's hiss when returns run over the pumps |
| DOG-SFX-FLR-0013 | `dog-sfx-flr-0013-flare-roar.mp3` | loop: the pilot always, louder as the flare burns harder (`src/render/flareburn.ts`) |

- **You hear what the window shows.** The 3D scene posts its weather each
  frame it draws (`setSceneAmbient`, from `light()` in `src/render/rig.ts`).
  With the window shut or Flat graphics, the loops fade out after a second.
- **Snow muffles.** A low-pass sits after the duck on the whole machinery
  bus; falling snow closes it from 18 kHz toward 3.5 kHz.
- **Rain, sleet and thunder** (21 Dec 2026). The rain and sleet loops also
  follow the rain and sleet the window shows on land, and blowing snow or a
  storm push the wind up. Thunder is synthesised (no file): the scene posts
  it as lightning flashes (`postThunder`), and `thunderClap` in `synth.ts`
  rolls filtered noise after the flash's delay, with a crack first when the
  strike is close (`audio.json` `thunder`). The engine holds each clap until
  its delay is up, so a pause drops it rather than letting it roll under
  the pause cover.
- **The doghouse rattles** (cab shake, 21 Dec 2026): a stall or a torque
  spike plays a few quick taps of band-passed noise on the machinery bus
  (`audio.json` `rattle`), with the Cab shake switch.
- **The slips are timed by the scene.** `src/render/rotary.ts` posts
  slipsSet or slipsPull as the slips start to move, so the clank lands on
  what you see. While the scene draws, the older slips cue from the sim stays
  quiet; with the window shut it still plays.
- Loops are 8 or 10 s, with 0.1 s of their own sound padded each side so the
  middle loops seamlessly. Trimmed, evened to about -16 LUFS, mono 32 kHz
  64 kbps. Masters are kept outside the repo.

## The blowout, phone speakers and repeats (audit fixes L1, L11, L13, 21 Dec 2026)

No new recordings: this is all the game's own generator and the files above.

- **The blowout roars.** The sim stops when a well is lost, so the rig used to
  fall nearly silent after the horn. `src/audio/blowoutsound.ts` now makes the
  gas roar, then the fire and its crackle, from filtered noise, about 10 dB
  louder than drilling. It follows the same spray and fire the window draws
  (`blowoutLook`, posted with the weather in `setSceneAmbient`), and the cab
  shakes with it the whole time (`ShakeInput.blowout`, `render.json` `shake`).
  An underground blowout only rumbles. Once the report card is up it dies
  away; on Flat it plays for a few seconds. Levels: `audio.json` `blowout`.
- **Phone speakers.** They can't play the diesel's deep notes, so its mids are
  lifted (`engineMidsDb` around `midsHz`) and the pump is up. The sound above
  300 Hz is about 7 dB louder while drilling, the whole mix about 1 dB.
- **Repeats.** Each one-off recording plays at a slightly different pitch and
  level every time (`playShot`, `audio.json` `variation`). A routine radio
  line heard in the last five minutes is just a click; the strip still shows
  it (`voice.infoRestSeconds`). Warnings always speak.

## Rig move day (22 Dec 2026)

The scene between wells has its own sounds, timed by its own clock:
`src/audio/movesounds.ts`, told in `docs/MOVE.md`. It shares the recordings
above through `loadSound` (`src/audio/ambience.ts`), which fetches each once.

Its own seven, `DOG-SFX-MOV-0001` to `0007` in `public/packs/move/`, are
ElevenLabs sound effects (eleven_text_to_sound_v3, one take each, 395 credits,
Kelbo's yes on 22 Dec 2026), recorded with the voice recorder in
Jxstrr0/longlight-assets (`voice-jobs/flarestack-move-*.json` has the prompts).
Prepared like the rig floor's; the five loops had their ends crossfaded over a
quarter second, and the sea, the truck and the tug had their slow swings evened.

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
