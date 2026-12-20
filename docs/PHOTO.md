# Photo mode

Kelbo asked for it in the visual push (19 Dec 2026): pause, a free camera,
and a shot you can share. Looks only: nothing in the sim or the save changes.

## How it plays

1. Pause, then **Photo mode** (under Career on the pause card).
2. The 3D window fills the screen and the camera starts behind the doghouse,
   looking up at the derrick.
3. Move round the rig:
   - **Phone:** drag to turn, pinch to move in and out, two fingers to slide.
   - **Computer:** drag to turn, the wheel to move in and out, right-drag to
     slide. Keys: arrows turn, W A S D slide, + and − move in and out, Enter
     takes the photo, Escape leaves.
4. **Sky** steps through the tour's own time, then sunrise, 12:30, sunset
   and 23:00. Sunrise and sunset are worked out for the tour's date and the
   region's latitude (the sun 3° up, render.json `sky.golden.photoSunDeg`),
   so golden hour lands even on a short winter day. The tour's clock doesn't
   move; at a picked hour the floods show fully warm and the frost as it
   would have grown (`settled` in `src/render/night.ts`).
5. The round button takes the photo: one frame drawn bigger (1920 px on the
   long side on a phone, 2560 on a computer), "Flare Stack" stamped in the
   corner (with the rig's name on a career well), saved as a JPEG. A phone opens its share sheet; a computer
   downloads `flarestack-photo-<date>-<time>.jpg`. Nothing is uploaded.
6. **Done** puts the window back in the cab, on the pause card.

Photo mode needs the 3D view: with graphics on Flat it says so and points to
Settings, Display.

## Where it lives

| File | What |
| --- | --- |
| `src/ui/photo.ts` | The full-screen frame, controls, Sky button, taking and sharing the picture |
| `src/render/photoCamera.ts` | Pure orbit maths: turn, dolly, slide, stay over the prairie (tested) |
| `src/render/shot.ts`, `stage.setShot` | The camera hook from the start screen work: draws while paused |
| `src/data/tuning/photo.json` | Camera limits, start view, picture size, JPEG quality, sky hours |
| `src/data/strings/en.ts` | `photo.*` |

The photo module loads the first time it's opened, so it adds nothing to
the first load. `main.ts` wires the pause card's button (`onPhoto`).

## Notes

- The picture is drawn into a 2D canvas in the same task as the render, so
  the WebGL buffer doesn't need `preserveDrawingBuffer` (that would cost
  every frame).
- The page security policy already allows `blob:` images (the thumbnail).
- The play count notes `photo_open` with no details.
- On a career well the stamp reads "Flare Stack · <rig name>" (the rig in
  the 3D window, `shownRigName` in `src/game/rigLook.ts`); off the career
  it says "Flare Stack".

## The sky at sunrise and sunset

The sky shader in `src/render/rig.ts` (render.json `sky.golden`, 20 Dec
2026): while the sun is near the horizon the sky on its side burns orange,
the sky opposite takes a pink band (the Belt of Venus), and the clouds'
undersides catch the low sun. The sun's disc shows while it is up. Every day
has some drifting cloud (a share drawn from the seed and the date), more as
the weather clouds over; phones draw them with less detail. At dusk and dawn
the prairie carries some of the sky's glow instead of going black.
