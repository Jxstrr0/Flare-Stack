# The look: driller's chair screens, on the night shift

Kelbo picked this look on 18 Dec 2026 (it replaced "Night tour"). The game's
screens look like the touch screens in a modern driller's chair. On 19 Dec
2026 he picked "Sodium night shift" to give it more life: the same layout and
rules, lit as if the rig's sodium floods were overhead.

- **Warm dark panels, plain numbers.** Panels are `--cab-1`, raised things
  `--cab-2`, edges `--cab-line`, all warm dark browns; text is warm white
  (`--text`). Corners are soft (`--radius`, 6 px).
- **Lit, not coloured** (the "Sodium night shift" block at the end of
  `src/style.css`): the page warms toward the top (`--page-glow`), panels
  catch the light on their top edge (`--lit-edge`), readings glow softly
  (`--glow-ink`), gauge bars and fader caps are floodlit cream (`--fill-hi`,
  `--cap-hi`), and the cab window gives off a little orange
  (`--glow-window`). The glows go when the player asks for more contrast.
- **Colour only means trouble.** Warm white is normal, amber (`--warn`) a warning,
  red (`--danger`) danger. Nothing else on screen is amber, red or yellow, so
  a player's eye goes straight to what's wrong. Colour is never the only
  signal: lamps flash, the radio speaks.
- **Selected and main buttons are floodlit cream** (`--accent` with
  `--accent-ink` words), not yellow or amber. Safety yellow (`--derrick`) and sodium
  orange (`--sodium`) are only for drawings of the rig.
- **Type:** IBM Plex Sans Condensed (400 to 700), sentence case everywhere,
  figures all one width (`tabular-nums` on the body) so readouts don't jitter.
- **Radio speakers** keep soft tints (`--speaker-*`) that are never amber or red.
- **Gauges are bar indicators** (`src/ui/gauge.ts`): label and reading on top,
  a bar under them with the safe range shaded (`--face-band`) (`band()`), a light fill
  from the gauge's origin and a pointer at the reading. Pages are two by two
  on a phone, four in a row in the landscape cab. On a tall phone (700 px or
  more, normal text) the pages stack instead of swiping: the core four stay
  big, and the other pages become rows of four small tiles (label over the
  reading, thinner bar), so every gauge shows at once (Kelbo, 20 Dec 2026). Each gauge has its own
  soft tint (`--tint-*`); Settings, Display, Gauge colours: Plain sets
  `data-gauges="plain"` on the page, which swaps every tint for plain ink
  (amber and red trouble are untouched).

Every colour lives in the `:root` block at the top of `src/style.css`. A new
screen uses those variables and no new hex values.

- **Trend tracks:** every gauge keeps its last half hour of readings
  (`src/ui/trends.ts`, one sample per 20 s of well time, kept by the screen
  and never saved) and draws them faintly behind its bar.
- **The computer cab** (`DESK_QUERY` in `src/ui/layout.ts`, a window of at
  least 68.75 by 40 lines of text, so 1100 x 640 at normal text): standing
  trend tracks for hook load, pump pressure, pit and gas beside the window
  (`src/ui/trendpanel.ts`, now at the top), levers that stop at a sensible
  height and sit low near the buttons, taller lamp tiles, and key caps on the
  controls when there is a mouse (`hintKeys()` in `src/ui/controls.ts`, read
  from the same map the keyboard uses).

- **Wide menus:** the pause card, the plan, the career screen and the well
  report open up to two columns on a wide screen (60 lines of text across,
  960 px at normal text). Their parts are grouped in `.split__col` wrappers,
  which a phone never sees (`display: contents`), so the phone's one column,
  its order and its gaps don't change. A new card joins in with the
  `overlay__card--wide split` classes and two or three groups.

- **The pause card** (`src/ui/menu.ts`, 19 Dec 2026): a short menu page
  (Resume, then rows for Career, Daily tour, New tour, Saves and Settings,
  each with a chevron and a short detail line) and a page per row with a Back
  button and a title that stays at the top while the page scrolls. Settings
  has tabs (Game, Sound, Display, About): a segmented row on a phone, a column
  down the left on a wide screen. Escape on a page goes back to the menu. A new
  switch goes in the tab that fits; a new place to go gets a row.
- **The start screen** (`src/ui/title.ts`, 19 Dec 2026, Kelbo picked "Night
  rig"): every visit opens on a drawing of the rig at night
  (`src/ui/titleScene.svg`: the derrick under its floods, the flare burning to
  the right, the doghouse's lit window), with the wordmark in the sky and the
  menu on a dark panel at the foot (down the right side on a wide or
  landscape screen). Continue (or "Start your first tour" on a first visit)
  is the main button, then Career (the career screen), Daily tour (today's
  well), Kill school (its own card), and Saves, Settings and Help, which open
  the pause card's own pages with Back returning to the start screen. The
  pause card's Main menu row comes back here. The flare breathes and the
  beacon blinks, both still with reduced motion. Its colours are the
  `--title-*` variables. Once the 3D view has loaded it fades in over the
  drawing (`.title__live`): the cab window's own canvas moves onto the start
  screen with a camera out on the lease (`src/render/titleShot.ts`, numbers in
  `src/data/tuning/title.json`), framed for a tall phone or a wide screen,
  at blue hour on the tour's date, drifting a few degrees round the rig (still
  with reduced motion). On Flat graphics, or a phone without 3D, the drawing
  stays. Where 3D will draw, the drawing is held back (`data-art="wait"`) so it
  never flashes up before the 3D rig (1.2.8.0); it comes back after 5 s if 3D never draws. A player whose tour is on a single in winter (every new player) sees a still picture of the live view meanwhile, drawn by `node scripts/title-still.mjs`: run that again whenever the scene changes. Leaving the start screen hands the canvas back to the cab window.

- **Menu flair** (20 Dec 2026, Kelbo asked for "flair and life"; he picked
  "Mix A and C" from https://claude.ai/artifact/488B6k8zXkbb8Yz5wysgDZ): the
  "Menu flair" block at the end of `src/style.css`. Cards rise in, menu pages
  slide in from the side they belong to, buttons sink and a band of light
  sweeps across them when pressed, the well report's depth curve draws
  itself, the profit and the career money count to their value
  (`countTo()` in `src/ui/motion.ts`), and a promotion glows once. Motion
  never touches the cab, stays under a second, and only moves transform,
  opacity and clip-path. Reduce motion turns all of it off.
- **Menu flair, the look** (the second "Menu flair" block): cards are lit
  from above and throw a shadow, the main button glows, menu rows carry a
  line icon (`src/ui/icons.ts`, our own drawings, decorative) and a thin bar
  in the tour's region colour, and a dot of that colour sits by the well's
  name on the pause card and the report. `screen.ts` puts the region on
  `<html>` (`data-region`); each region's `--region` is soft and cool (sky
  blue, spruce teal, fireweed pink, dusk violet, sea slate, sea ice), never
  amber or red. A well that went well gets a stamp on its profit box (Under
  par, TD reached, Kick killed) that lands once the profit has counted up.
- **Menu flair, the rig in view** (the third block): behind the pause card,
  a well report and the career screen (`.overlay--backdrop`) stands the rig:
  the start screen's drawing (`createMenuBackdrop()` in `src/ui/title.ts`),
  then the live 3D rig at the tour's own hour and weather, with the start
  screen's camera. Since 1.2.14.0 it moves (the flare flickers, the clouds
  drift, the camera swings slowly) at `BACKDROP_FPS` (20) frames a second,
  and holds still from the moment a card is touched or scrolled until
  `BACKDROP_HOLD_MS` after, so scrolling stays smooth. With reduced motion,
  and behind the full-height career screen on a tall phone, it draws a
  couple of frames and stops. It shows straight from CSS (`:has`), so the
  pause card never lets the gauges through. On a tall phone the rig stands
  in a band across the top (`--backdrop-band`) and the card sits below it; on
  a wide screen the card stands to the right.
- **Digital screens** (21 Dec 2026, Kelbo: "make the drilling screen feel
  more digital when you're watching the screen not the rig"; he picked B of
  three mockups, the whole panel): while the window shows Hole or Kill,
  `screen.ts` sets `data-screens="true"` on `.screen` and the "Digital
  screens" block in `src/style.css` takes over. The window is a
  dark monitor (fine grid, faint scanlines, glowing lines, a slow scan sweep
  that stops with reduced motion); the gauges, readouts, radio and window
  buttons get dark faces (`--hmi-*`) and glowing readings; gauge readings,
  gauge labels and the window's chips and tabs use the phone's own mono face
  (`--font-mono`, no font file), with tick marks under each bar. The chart
  labels, kill lines and the depth/rate/budget boxes keep the narrow face so
  they fit a small window and big text. Amber and red still mean trouble and each gauge keeps its own
  colour. More contrast drops the glow and scanlines. Back on Rig, it all
  turns warm again.
- **Menu flair, second pass** (Kelbo, 21 Dec 2026, "liven up the menus a
  bit"; the last block of `src/style.css`): the option lists (New tour,
  Daily tour, Saves, Settings) get small uppercase group labels with a
  region tick, the chosen option gets the region's bar and a little light
  (the tick stays), and options come in one after another. A promotion
  throws up embers in white and the region's colour off the career
  screen's news strip.
- **Sections and type** (Kelbo, 20 Dec 2026, "make sections in the menu so
  it's not all the same font and scrolling long pages"): the career screen
  is in tabs like Settings (Overview, Shop, Rigs, Crew, Jobs; `createTabs()`
  in `src/ui/menu.ts` serves both; the next bullets say how it's laid out).
  It takes the whole height of a tall phone (no rig band). Type has a clear
  ladder: card titles big, section headings (`.overlay__subtitle`) with a
  hairline over them and a tick in the region's colour, card names a step
  heavier, helper text a step smaller and dimmer, and status lines small on
  a darker strip edged in the region's colour. A long page with several
  kinds of thing to do gets tabs; a new section heading gets the ladder for free.
- **One look per job** (Kelbo, 1 Jan 2027, "bring the game, UI, UX ... to itch
  quality"; the "Menus, third pass" block of `src/style.css`): an on/off
  setting is a `switchRow()` (`src/ui/menu.ts`) with a switch at its right; a
  pick-one list keeps its tick and the region's bar; a `.choice` that does
  something (it has no `aria-pressed`) has its words in the middle and a
  lighter edge; a box to type in is sunk into the card. The chosen view over
  the cab window (Rig, Hole, Kill) has a light under its name.
- **The career screen's frame** (1 Jan 2027, same block): the Back arrow,
  rank, date, money and tabs stay at the top of the card, "Choose the next
  job" stays at its foot, and only the tab showing scrolls
  (`.career__scroll`). On a wide screen or a phone on its side the tabs stand
  down the left and cards come two to a row; on its side the button moves up
  beside the money. With big text on a small phone the whole card scrolls.
  The record is tiles with bars (`drawRecord()` in `src/ui/career.ts`): a
  notch on the reputation bar is where the next rank wants it. The words
  always say what a bar says. The Shop puts what's for sale first and what's
  on the rig in short rows under it.
- **The pause card's menu page** (1 Jan 2027, same block): the well, the clock
  and a depth bar, Resume, the crew's pace with a line on the chosen one only,
  then every other page as a tile, two to a row. The last radio call sits
  under the menu, and over Resume when a player comes back ("Where you left
  off"). On a phone held sideways every menu page opens up to 760 px: the
  menu page in two columns, Settings with its tabs down the left.
- **Card pictures** (Kelbo, 21 Dec 2026, "add some imagery"; `src/ui/pictures.ts`):
  each rig on the Rigs tab and each piece of kit in the Shop has a 16:9
  picture across the top of its card, and each named hand on the Crew tab a
  small square portrait. All are at dusk under the sodium floods, so they
  read as one set. Files are `src/ui/pictures/{rig,kit,hand}-<id>.webp`
  (640 x 360, portraits 192 x 192, 3 to 25 kB), bundled with hashed names,
  loaded lazily, kept by the service worker once seen, and described for
  screen readers by `picture.<kind>.<id>` in the string table. A card with
  no file shows no picture. To make them again (by hand, not in the check):
  - *Rigs:* `node scripts/thumbs.mjs [rig ...]` draws each rig with the
    game's own stage (`tools/thumbs/rigs.html`, cameras, months and sun
    height in `tools/thumbs/shots.json`), with the packs fetched from the
    assets host. Set `LAYOUT_CHROMIUM` in the cloud, as for the layout check.
  - *Shop kit:* `tools/blender/pictures/shop.py` builds each item from simple
    shapes (ours, CC0, with the rig kit's textures) and renders it in Cycles
    with Blender 4.5 (the build in `.github/workflows/bake.yml`), then
    `node scripts/thumbs.mjs --png <dir>` shrinks the PNGs to WebP.
  - *Crew:* `tools/blender/pictures/hands.py` poses Microsoft Rocketbox
    people (MIT, the same library as the crew on the rig; Kelbo picked a face
    of their own for every hand) from a sparse checkout of
    github.com/microsoft/Microsoft-Rocketbox. Only the finished portraits
    enter the repo, each with a row in `credits/ledger.json`. Shrink them
    with `--png` like the kit.

The directions Kelbo chose from: https://claude.ai/artifact/JpFhpujoneqhfVfv3vKMN1
