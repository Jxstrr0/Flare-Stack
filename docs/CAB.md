# The landscape cab (milestone 9)

Turn the phone on its side, or open the game on a computer, and the screen
becomes the driller's console: three columns, laid out the way the controls
sit around the chair in a real doghouse.

| Left hand | In front | Right hand |
| --- | --- | --- |
| The weight indicator, and under it the brake handle (or the WOB fader) | The readouts, the window, the radio and the gauges | The lamp panel, the faders (rotary, pumps, mud, choke) and the four buttons |

The same parts as the portrait screen, moved into columns (`arrange()` in
`src/ui/screen.ts`), so nothing is built twice.

On a big window (at least 1100 x 640 at normal text, `DESK_QUERY` in
`src/ui/layout.ts`) the screen also gets `data-desk="true"`: the window and
the standing trend tracks share the front row, the levers stop at a sensible
height, and with a mouse the controls show their keys. See `docs/LOOK.md`.

## When the cab layout is on

`CAB_QUERY` in `src/ui/layout.ts`: the screen is wider than it is tall, at
least 37.5 lines of text wide and 18.75 tall (600 x 300 px at normal text).
The sizes are in `em`, which follow the phone's own text size (and the game's,
Settings, Display: `setTextSize` scales both together), so with big
text a phone on its side keeps the portrait panel, which scrolls down and
never clips (the same rule as portrait at big text, Kelbo 17 Dec 2026).

The layout check (`scripts/layout.mjs`) tests every screen at 360 x 560
(portrait), 740 x 300 (a phone on its side with the browser's bars showing)
and 1280 x 720 (a computer), at 100%, 150% and 200% text (and 125% on the upright phone), plus the computer
cab with a mouse (key hints showing) at normal text. At normal text the
cab must fit with no scrolling. `LAYOUT_ONLY=computer npm run layout` checks
one size.

## The brake handle

Kelbo's call (18 Dec 2026): in the cab the brake handle drives weight on bit.

- Down is the brake set. Lift the handle and the drum lets the block down,
  faster the higher it goes (60 ft/min at the top, times the lift squared,
  `hookload.json`). The readout above the handle says the feed rate.
- The bit tags bottom, the string stretches, and the weight indicator shows
  the weight on the bit. Hold weight by matching the feed to the drilling
  rate: ease the handle back as the weight builds.
- The handle moves the way a hand moves it: grab anywhere and drag, and it
  follows the finger from where it was, never jumping, so a touch can't drop
  the block. Arrow keys step it finely, Page Up and Page Down in big steps,
  Home sets it. **Set brake** sets it at once; so does Shut in.
- When the crew has the string (a connection, a flow check, a trip, shut in)
  the handle is greyed out and says "Crew's got it".
- When the brake takes over (turning the phone, loading a tour) the handle
  starts where it holds the bit as it is: feeding at today's drilling rate
  if the bit is drilling, set otherwise (`handleToMatch` in
  `src/game/session.ts`). Turning back to portrait hands the fader the weight
  the brake had on (`faderToMatch`). While the crew has the string there is
  none on, so the fader keeps the weight it had, unless the player set the
  brake.
- On the guided first tour the toolpush stops the clock once, the first time
  the brake holds the weight, and points at the handle (`guide.brake`).

**Weight in the cab** on the pause card switches the left hand back to the
WOB fader (saved in `flarestack.settings.v1` as `weight`). A rig with the
autodriller always uses the fader: the autodriller holds the weight you set.

## The weight indicator

A big cream dial like the gauges (`src/ui/weight.ts`). The needle is the hook
load, everything hanging from the block. The orange pointer on the rim is the
off-bottom weight: the block and the string turning clear of bottom. Let the
block down and the needle falls back from that pointer; the shaded arc
between them is the weight on the bit, and the digits in the bottom of the
dial say it. The scale runs to the rig's hook load rating, with a red tick at
the top. Past the bit's top weight the arc turns amber and the floorhand
calls it on the radio.

## The doghouse in 3D

In the landscape cab the window is seen from the driller's chair, inside the
doghouse (`src/render/cabin.ts`, tuning in `render.json` under `cabin`):

- the front glass in its steel frame, with the roof window over it: the
  view follows the top drive, but only as far up as keeps the crew on the
  floor in the bottom of the window (`camera.floorAt`; Kelbo, 21 Dec 2026).
  It comes back down to the table for a connection and leans in a little
  while the crew works there (`camera.leanIn`). Drag up to see the derrick
  through the roof window;
- the annunciator along the top of the glass, its twelve lamps matching the
  lamp panel (amber and red flash);
- the console under the sill (next section);
- the radio handset on the left post, lit for a few seconds when a call
  comes in.

The steel darkens with the sky at night; the lamps and screens keep their
glow. It is cheap: about ten draw calls, all code-built, no new files to
download. The portrait window keeps its plain frame bars.

### The console

Look down (drag the window) and there's a working console
(`src/render/console.ts`, sizes in `render.json` `cabin.desk`), rebuilt
21 Dec 2026 (Kelbo: a major pass on the machinery's looks and motion). In
portrait too: the frame stays plain and nothing shows at rest, but a drag
turns the head to it. With text so big that the page scrolls, a drag on the
portrait window scrolls the page instead.

- **Left pod:** the brake lever in its slot, and the AUTO button. It's dark on
  a rig without the autodriller, amber while the autodriller waits (a
  connection, a trip) and green while it holds the weight, and then the lever
  moves by itself: open further the faster the bit drills, with a small nudge
  for each feed (`leverAt` in `cabin.ts`). Without one the lever is wherever
  the brake handle or the WOB fader is.
- **Right pod:** the rotary joystick leans with the rotary's speed; the knobs
  turn with the pumps, mud and choke faders; the emergency stop is for looks.
- **Two monitors** (`src/render/consolescreens.ts`) with the tour's own
  numbers in the player's units (`consoleView` in `src/ui/view.ts`): the
  weight, the weight asked for, the drilling rate and the weight's trace on
  the left; rotary, torque, pumps and pump pressure on the right. They
  repaint five times a second, and only while they're in view.

Every solid part shares one material and one small picture painted in code:
worn paint, vinyl, rubber and the engraved face plates. Its light is a
"matcap", a picture of a lit ball with the front window mirrored in it, so
paint, rubber and bare steel each shine their own way with no real lights.
The machines outside use `src/render/machine.ts` instead: that one is lit by
the sun and the floods, which don't reach in here.

**Looking around** (`src/render/gaze.ts`): drag the window to turn your
head (down to the levers and screens, up through the roof), tap it to lean
in where you tapped, tap again to sit back. A few seconds after you let go,
the eyes drift back to the work. The chips, tabs and kill sheet keep their
own taps.

The 3D window check (`scripts/render-check.mjs`) opens a phone on its side
and fails if the inside isn't drawn or the draw calls or triangles go over
the full tier's budget.

## Keyboard and gamepad

`src/ui/controls.ts` turns keys and gamepad readings into the same commands
a finger gives, so the faders and the brake move, buttons press, and Shut
in and Bit trip still need holding. The map is in Settings, Controls
(hidden on touch-only phones), where each key can be changed: a key that's
taken swaps, and Esc, Tab and Enter are kept for the menus. The same tab has
Two taps instead of a hold, which asks for a second tap.

| Control | Keyboard | Gamepad |
| --- | --- | --- |
| Brake handle (or the WOB fader) | W / S | left stick up / down |
| Set brake | Space | A |
| Rotary | Q / A | bumpers |
| Pumps | E / D | triggers |
| Mud | R / F | d-pad up / down |
| Choke | T / G | d-pad right / left |
| Flow check | C | X |
| Casing | V | View (Back) |
| Shut in, Open up | hold X | hold B |
| Bit trip | hold B | hold Y |
| Rig, Hole, Kill view | 1, 2, 3 | |
| Look around the doghouse | drag the window | right stick |
| Acknowledge alarms | Z | right stick press |
| Next speed | N | |
| Mute, full screen | M, L | |
| Pause | P or Esc | Menu (Start) |

Keys go by their place on the keyboard (`code`), so the map stays put on
any layout. Keys typed into a box, or meant for the focused button, slider
or the kill sheet, are left alone. Gamepads use the browser's "standard"
layout and are read every frame; the rates are in `tuning/controls.json`.
Nothing in the cab moves while the pause card, the plan screen or a card is
up: there the gamepad works the menu instead (`src/ui/padmenu.ts`: d-pad or
left stick moves, A presses, B goes back, bumpers change tab, right stick
scrolls). Esc and B tap the top card's own way out, the button marked
`data-back` (`src/ui/layer.ts`). A new card needs that mark on its Back or
Close button. A gamepad that drops out pauses the tour.
