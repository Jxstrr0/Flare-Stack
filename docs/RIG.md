# The 3D rig and its baked light

The cab window (milestone 4) shows the rig floor, derrick and lease in 3D.
The parts that never move are built by a Blender script and lit ahead of
time ("baked"), so a phone draws them with almost no lighting maths. The
parts that move (top drive, travelling block, drilling line, drawworks, pipe,
slips) are built in code and follow the tour every frame.

## How a bake happens

1. `tools/blender/rig.py` builds the rig from numbers in
   `src/data/tuning/render.json` (floor height, mast height and so on) and
   the paints in `src/data/rig/materials.json`.
2. It bakes two lightmaps: **day** (the sky and a low winter sun) and
   **night** (the sodium floods, the light tower and the lease lights).
3. `scripts/rig-pack.mjs` shrinks them for the web: a quantized glb (no
   extra decoders), JPEG lightmaps at 2048 and 1024 px, and the detail
   textures. It writes `public/packs/rig-single/` with `rig.json`, which
   lists the files and the bake's input hash (the browser cache key).

On a computer with Blender 4.5:

```
npm run rig:bake -- --quality full --out tools/blender/out
npm run rig:pack
```

Or on GitHub: Actions, **Rig bake**, Run workflow. It runs the same steps
and hands back the pack as the run's artifact ("rig-pack"); unzip it over
`public/packs/rig-single/` on a branch and open a PR. It never writes to
the repo.

## In the game

`src/render/bakedRig.ts` loads the pack after the first frame and rebuilds
every material from `materials.json`, so the bake and the game always agree
on colours. Each frame the light is:

- day map x the sky's colour and strength (dark at night, pink at dawn),
- plus night map x the floods (on when the sun is below 4 degrees),
- with snow whitening upward faces in snowy weather.

Phones and the Lite tier load the 1024 px lightmaps; Full on a computer
loads 2048 px. If the pack can't load, a plain stand-in rig shows instead
(the `?perf=1` readout says `rig stand-in`, and the 3D window check fails).

## Weather, crew and the blowout

These are built in code, not baked, because they change while you watch.

- **Weather** (`src/render/weather.ts`): cloud, falling snow and snow on the
  ground, drawn from a hash of the tour's seed and the date, so the same
  tour always has the same weather. Presentation only: it never changes the
  well. Chances by month are in the `weather` block of `render.json`.
  `?weather=snow`, `cloud` or `clear` forces a look.
- **Rain, sleet, fog, blowing snow and storms** (Kelbo, 21 Dec 2026; the
  `weather.wet` block of `render.json`): rain days in the warm months, turning
  to sleet as the floor's air nears freezing and to snow below that; fog
  mornings; windy days that blow lying snow about; and summer thunderstorms
  whose lightning flashes the sky after dark (`lightningAt`: at most one
  flash in each 9 s slot, none with reduced motion) with thunder after it.
  Fog and blowing snow pull the view in and wash out the sky. Rain falls as
  streaks (`createRain` in `effects.ts`); the wind and the fall are added up
  on the CPU (`moveParticles`) so a change of wind never makes them jump.
  `?weather=rain`, `sleet`, `storm`, `fog` or `blow` forces a look.
- **Rain on the glass** (`src/render/rainglass.ts`, `render.json`
  `cabin.rainGlass`): a pane in front of the view like the frost, whose
  shader places drops from a grid and the time. Drops gather after the wiper
  clears them, big ones run down in heavy rain, and the wiper (intermittent,
  slow or fast with the rain) sweeps them off. Where the blade has been is
  worked out from its sweep and its own clock (`wipeAge`), so nothing is
  remembered per drop. Lite draws bigger cells and no runners.
- **Cab shake** (`createCabShake` in `src/render/pose.ts`, `render.json`
  `shake`): the seated view rattles a fraction of a degree while the top
  drive's torque runs near its limit, jolts when it stalls or the torque
  spikes, and dips once as the slips go in. It nudges the camera after the
  gaze (`aim()`), never in a shot or the blowout scene, and is off with
  reduced motion or the Settings switch (`settings.shake`). The jolts still
  reach `main.ts` through the stage's `onJolt`, which rattles the panels
  (`synth.ts` `rattle`) and buzzes the phone (`haptics.json` `jolts`).
- **Crew** (`src/render/crew.ts`): two floorhands and the motorhand, simple
  figures in coveralls and hard hats. The floorhands step up to the rotary
  table for each connection and stay there through a trip.
- **Supporter crew kit** (Kelbo, 18 Dec 2026; looks only): when the phone
  knows the player is a Longlight Supporter, the crew's hard hats turn
  Longlight lilac (the motorhand's purple), and a purple pennant with an
  ivory stripe flies from the derrick's front left leg, low enough to stay
  in the driller's view. One extra draw call. Colours and sizes are in the
  `supporter` block of `render.json`. To see it without an account, set
  `flarestack.supporter` to `{"yes":true,"at":<now in ms>}` in the browser's
  storage on a local copy.
- **Blowout** (`src/render/blowout.ts`, `effects.ts`; Kelbo, 17 Dec 2026):
  the spray comes up through the table (or from the BOP below the floor),
  the crew runs for the V-door and the stairs, and the fire starts only once
  the last hand is off the rig. The fire's start is worked out from the
  crew's own routes, so no tuning change can light it early, and
  `tests/render/blowout.test.ts` holds that rule. Nobody is ever shown hurt.
  An underground blowout clears the rig with no spray or fire. The
  end-of-tour card waits for the scene while the 3D window shows it.
  Since 21 Dec 2026 a surface blowout fills the whole screen
  (`data-blowout` on the cab screen, `style.css`), with the radio across the
  top and a Skip to the report. The gas, the fire and the smoke are three
  tall sheets shaded with noise; once everyone is off (`wideAt`) the view
  cuts to the edge of the lease, where the fire lights the rig, the trees
  and the ground.
  `?scene=blowout` opens a tour just before the well goes.

## The rotary table and slips

`src/render/rotary.ts` builds the rotary table at the well centre on top
of the rig kit's housing: the turntable with its cleats and yellow lock lever,
the split master bushing with its bowl, and three-piece slips with handles
(numbers in `render.json` `rotary`). Every rig in the game has a top drive, so, as
on a real top-drive rig, the table never turns while drilling: the top
drive turns the pipe, and the pipe's stripe shows it turning in the
table. While drilling the slips stand on the table beside the pipe; for a
connection or a trip stand the slips' hand lifts them in an arc by two of
their handles (`slipsGrips` says where those are) and sets them in the bowl,
and the stump of pipe stands in them (Kelbo, 19 Dec 2026). The third segment
stays folded back on its hinge until the pipe is inside, then swings shut, so
nothing passes through the pipe; its handle lies low, under the iron
roughneck's jaws.

## Tongs, iron roughneck and elevators

The tools the floor crew makes a connection with are built by the game so
they can move (`createFloorTools` in `src/render/rotary.ts`); the rig kit's
bake no longer has fixed tongs. What they do each frame comes from
`pipework.ts` ("The pipe on rig v2", below), or on the plain `?rig=v1` rig from
`createFloorWork` in `src/render/pose.ts` (pure, tested), which plays a
connection at a believable pace while the sim runs ahead:

1. **Set the slips:** the top drive finishes drilling the stand down to the
   table, and the slips go in.
2. **Break out:** the top drive's own wrench turns it out of the pipe
   (`breakOutS`).
3. **Up:** the top drive climbs at its usual speed, the links leaning back.
4. **Latch:** at the top the links swing in and the elevators latch the new
   stand (`latchS`, with its clank).
5. **Make up:** the hand tongs swing in from their lines either side of the
   table, the spinner spins the joint up, the lead tong bites and torques it,
   lets off, and both swing back out. A rig with the iron roughneck has its
   hand tongs put away and sends the machine in instead (below).
6. **Pull the slips,** and the top drive follows the sim back down.

A trip or casing run does steps 1, 5 and 6 with each stand, and its clock
waits at the table meanwhile. **The slips and tongs only move with hands on
them** (Kelbo, 21 Dec 2026: the crew has to look right): each move waits for
the crew to say it has hold (`Crew.holding`), but never longer than `waitS`.
Every tool is a `Glide` (pose.ts), a number that picks up and slows down and
can be turned round halfway without a jump, so work dropped by a shut-in is
put away smoothly. With reduced motion everything stays parked. Times and
places are in render.json `floorTools`.

Each of the crew has one job (`job` in render.json `crew.members`), so nobody
crosses the floor: floorhand 1 has the lead tong, the motorhand the backup
tong, and floorhand 2 the slips.

- The slips' hand steps up to the table when the stand is `readyM` from
  drilled down, takes the handles at `gripM`, and stands by between moves.
- The tong hands stand behind their tong's crossbar and walk with it as it
  swings, both hands on it.
- They stay for a whole trip, and wait `leaveAfterS` after the work before
  walking back (`crew.work`).
- The machines mean fewer people at the table. With the iron roughneck the
  tong hands stay at their spots, clear of its head. With the pipe handler
  nobody works the table at all.
- With Fast or Skip on, the block runs and the whole crew stands by, tools
  parked: nobody could work at that pace, and trying to was what looked
  jumpy.

No one is ever hurt on screen.

## How fast the top drive moves on screen

The game clock runs 60 times real time while drilling and 240 times for
routine connections and trips (`time.json`), so a connection is over in
under a second. Drawn as the sim has it, the top drive would leap up the
mast, which shows most on the double's and triple's 62 and 93 ft stands
(Kelbo, 19 Dec 2026). The 3D view only ever draws it moving at up to
`topDriveMps` (1.5 m/s, about a real rig hoisting fast, in `render.json`
`rig`): `BlockTravel` in `src/render/hoistmotion.ts` draws it after the
sim's as something heavy moves, gathering speed and settling, and while it is still climbing to the top the floor work (below) keeps the
slips set and the new joint back, so it reads as the crew making the
connection.
Trips run one stand per `tripCycleSeconds` (stand length x
`tripSecondsPerMetre`), so a triple's stand takes three times a single's.
The sim is untouched; with reduced motion the top drive goes straight to
its place.

## The hoist: top drive, block, lines and drawworks

`src/render/hoist.ts` builds it and `src/render/hoistmotion.ts` works out how
it moves (pure, tested). Numbers are in render.json `hoist`.

- **One mesh, one draw call.** Each moving part is tied to a bone (three's
  skinning), and so is each run of the drilling line and each ring of the
  service loop. Moving a part is moving its bone.
- **The line can't drift.** Sheaves, drum and lines are all worked out from
  the block's height. There are 8 falls, so the drum takes in 8 m of line for
  each metre the block climbs, and each sheave turns faster than the last from
  the dead line to the fast line. The spool fattens and the fast line walks
  across the drum as it lays on.
- **Fast wheels blur.** Above `blurRadS` a wheel's holes swap for a smooth
  band, or at 30 frames a second it would seem to turn backward.
- **Weight.** The block gathers speed and settles. When the hook takes the
  string the lines stretch and it dips and bounces (`stretchM`). The links and
  the service loop swing on after a stop.
- **Strain.** From `strainFrom` of the torque limit the turning drags and
  surges (stick-slip), the top drive shudders and it twists on its rails. A
  stall winds the pipe up until it lets go.
- **The baked ones are hidden.** The rig packs still hold a fixed drawworks,
  crown sheaves and lines. `bakedTwins` says which, and `hideBaked`
  (`src/render/rigkit/hide.ts`) leaves them out as the rig loads. The next
  bake can drop them.

For other machines: `setLinks(tilt, closed)` holds the links out for the pipe
handler, `elevatorAt` says where a pipe is held, and `mudHoseAt` where the mud
hose joins the gooseneck.

## Only what's in the window is drawn

Each paint in the rig pack is one mesh that reaches over the whole lease, so
three can't skip the parts off screen. `drawInView`
(`src/render/rigkit/inview.ts`) puts each mesh's triangles in order along one
direction, cuts them into 64 slices, and draws only the run of slices in view.
It saves about 23,000 to 33,000 triangles from the driller's seat, adds no
draw calls, and changes no pixels. It works for any camera, so photo mode and
the shaker camera need nothing special. One mesh is cut each frame as the rig
comes in. If a mesh gets a new index (`hideBaked`), it is cut again by itself.

## Why no Draco or KTX2

Those compressed formats need a decoder that builds code at run time, which
the page's security policy blocks (it would need `unsafe-eval`). Quantized
glb and JPEG load with nothing extra and keep the policy strict. The pack
is about 1 to 3 MB and streams after the first frame, outside the 6 MB
first-load budget (`npm run size` checks it against its own 8 MB budget).

## The iron roughneck

Modelled on the pedestal machines land rigs use (NOV's ST-80 and ST-120), in
three files (Kelbo, 21 Dec 2026):

- `src/render/roughneckwork.ts` (pure, tested) is what it does, step by step:
  drive in, creep the last bit to line up, shut the lower jaw on the box, roll
  the pin in with the spinner, bite with the upper jaw, turn it `strokeDeg` in
  one hard pull, open, back away and fold. `'break'` undoes a joint in the
  real order: pull first, then spin. Every part is a `Glide`, so it can be
  sent home from any point, and it looks the same at any frame rate.
- `src/render/roughneck.ts` draws it: pedestal, folding arm with levelling
  rods and cylinder, head, jaws, wrench and its two cylinders, spinner,
  panel and hoses. About 5,500 triangles in one draw call.
- `src/render/steelwork.ts` is how any machine with moving parts is drawn in
  one go: every piece rides on a numbered part, all merged into one skinned
  mesh, and a hose blends from one part to the next. The slips and the hand
  tongs use it too.

Its times, speeds and distances are in render.json `roughneck`.

## What the machines are made of

Every machine the game builds (as opposed to the baked rig) is made of one
material, `createMachineKit` in `src/render/machine.ts` (Kelbo, 21 Dec 2026).
It draws worn paint that chips to bare steel on the edges, polished contact
points, rust, grease and grime running down the sides, and snow on top.

- **One material, one draw call.** Each corner of a mesh carries its surface
  (`yellow`, `blue`, `steel`, `bright`, `rubber`, `grease`...), so a machine
  with many paints is still one merged mesh: `kit.mesh([place(box(...),
  'blue', { at, turn, worn, shade }), ...])`. It also works on instanced and
  skinned meshes. The wear is laid on before anything moves, so it never
  swims over a moving part.
- **One rig.** Colours come from the bake's `kit-materials.json`. Yellow
  follows the mast's paint and blue the machinery's (`paint.ts`), and the
  rig's wear, the snow, the sky and the sun reach it each frame (`rig.ts`).
- **Nothing to download.** The wear picture is drawn in code when the scene
  is made (256 px, 128 on Lite).
- **Triangles.** `box` cuts its edges off so they catch the light: 44
  triangles instead of 12. Pass a bevel of 0 for small or far things: phones
  on Lite are close to the scene's limit.

Finishes are in render.json `machine`. `mud` on a placed part splashes it with
dried drilling mud, and what stands off the rig floor also takes the lease
floods at night.

A machine with moving parts and springs or hoses between them is built with
`GearBuilder` (`src/render/gear/kit.ts`): still one mesh and one draw call,
each part a bone whose matrix is set each frame. `gear.json` `replaces` lists
the baked pieces it stands in for, which `kitRig.ts` leaves out as it loads.

## Changing the rig

- Moving parts: `src/render/rig.ts` and `src/render/pose.ts`.
- Sizes: `src/data/tuning/render.json` (both the bake and the game read it;
  rebake after changing the `rig` block).
- Paint: `src/data/rig/materials.json` (a colour change shows at once;
  the light it bounces catches up at the next bake).
- Textures: `tools/blender/textures/`, made from CC0 ambientCG photos by
  `tools/blender/prepare_textures.py`; each has a row in
  `credits/ledger.json`, and the credits test checks the pack's copies.

## Rig v2: the rig kit (the default since 19 Dec 2026)

Kelbo asked for a much more real rig and crew (19 Dec 2026): built in
Blender by script, CC0 sources only. Rig v2 is a second, far more detailed
build of the lease, made by `tools/blender/rigkit/`. It replaced the first
rig for everyone on 19 Dec 2026, after Kelbo's phone test (all three
bigger rigs ran smoothly on his iPhone); add `?rig=v1` to the address to
see the first rig. The packs come from the assets host, so the service
worker keeps each one it fetches in its own store, `flarestack-packs`,
from build to build (`src/pwa/serviceWorker.ts`): a rig seen once draws
offline. Offline on a first visit the game draws the stand-in.
`npm run render-check` fetches the packs itself (the host only answers
the game's address) and checks the first rig with `?rig=v1`.

- `geo.py` is a small toolkit for steel: beams with real profiles (I-beam,
  channel, angle), pipe, hoses that sag, handrails with toe boards, ladders
  with cages, stairs, valves. `land.py` uses it to build a land rig: the
  mast with its lattice, crown and monkeyboard, racked stands, the rig
  floor with tongs, drawworks and mousehole, the substructure, the BOP stack
  in the cellar, the catwalk and pipe racks, the mud tanks, shaker and gas
  buster, two triplex pumps, gen sets, the accumulator, choke manifold,
  shacks, light towers and the flare stack. `textures.py` makes the extra
  detail maps (planks, ribbed siding, grime from ambientCG; the grating and
  safety stripes are drawn by the script). `build.py` puts it together,
  bakes it and exports it.
- Sizes are in `src/data/rig/kit.json` (one entry per rig style; the
  single's mast and floor match `render.json`, which the moving parts use,
  and a test keeps them in line). Paint is in `src/data/rig/kit-materials.json`.
- Two kinds of surface. Broad ones (decks, walls, the pad) get lightmaps
  as before. Thin steel (lattice, rails, pipe, hoses) would waste most of a
  lightmap, so its light is baked into each corner of the mesh instead:
  day light as a colour, the floods as a strength (tinted sodium orange in
  the game). The game mixes day and night by the hour, as before.
- Grating has see-through holes, and ground dirt creeps up the lowest
  metre of anything on the pad (`grime`).
- The pack is several megabytes, so it lives on the studio's assets host,
  not in the game's files: `https://assets.longlight.games/flarestack/rigkit/<rig>-<hash>/`
  (Jxstrr0/longlight-assets `files/flarestack/rigkit/`). Files there are
  never replaced; a new bake gets a new folder and
  `src/data/rig/kit-packs.json` moves to it.
- The host sends a glb as it is, so the packs carry a `.glbz` instead
  (21 Dec 2026): the same glb with its corner numbers and positions stored as
  steps from the one before, then gzipped. `src/render/rigkit/pack.ts` undoes
  that, bit for bit. The single went from 3.96 MB to 0.65 MB, the crew from
  1.5 to 0.57. The surface pictures live in one `textures-<hash>` folder every
  rig shares. The loader still reads plain `.glb` packs.
- The game's loader is `src/render/rigkit/kitRig.ts`. It hands `rig.ts` the
  same object as the first rig, so the moving parts, weather and lamps work
  on it unchanged.

To bake and pack (Blender 4.5.15, as pinned in `bake.yml`):

    cd tools/blender/rigkit
    blender -b --factory-startup --python build.py -- --rig single --quality full
    cd ../../.. && node scripts/rigkit-pack.mjs

Copy the rig's folder and the `textures-<hash>` folder beside it (when it's a
new one) to longlight-assets, and name both in `kit-packs.json`.
`node scripts/rigkit-pack.mjs --repack <folder>` writes an older pack again in
today's format without its bake. If the single or the start screen's view
changes, run `node scripts/title-still.mjs` too (docs/LOOK.md).

`--look picture.png --look-at seat|floor|lease` renders a quick view
without baking, for checking the build by eye. A full bake takes about
half an hour on four cores; `--quality preview` takes about two minutes.

## Rig v2 for every rig: double, triple and heavy

`src/data/rig/kit.json` has a block per rig style, and `build.py --rig <style>`
bakes each one:

| Style | Mast | Floor up | Racking board | Ramp | BOP rams, pumps, gen sets | Drawn for |
| --- | --- | --- | --- | --- | --- | --- |
| single | 26 m | 4.2 m | 10.2 m | 11 m | 2, 2, 2 | the single |
| double | 37 m | 5.5 m | 19.6 m | 12 m | 2, 2, 3 | the double, the Arctic rig |
| triple | 44 m | 7.6 m | 28.8 m | 15 m | 3, 3, 4 | the triple |
| heavy | 46 m | 9.0 m | 28.8 m | 17 m | 4, 3, 4 | the heavy desert rig |
| offshore | 46 m | 9.0 m | 28.8 m | 17 m | 4, 3, 3 | the jackup and the semi |

Each racking board sits a stand up (62 ft for the double, 93 ft for the
triple and heavy), with room for the top drive and block above it. Every rig
has a crew stairway down the mud tank side; tall substructures are braced in
tiers. The tall rigs cut their thin steel less often for its vertex light
(`vertexSegment`), so each stays near 100k triangles for phones.

In the game, `src/render/rigkit/style.ts` maps each rig to a style (only once
its pack is named in `kit-packs.json`; until then it draws as the single),
`rigSize(style)` in `rig.ts` gives the scene that style's floor and mast, and
`stage.ts` builds a new scene when a well is on a different style. The seat
moves back with a bigger floor (the doghouse walk stays the same), the floods,
flare, pipe handler and name banner follow the style's sizes. With
`?rig=v1` (the first rig), every rig is still the single.

The offshore style is the heavy's floor and mast on a deck of its own
(`afloat` in `kit.json`, `tools/blender/rigkit/afloat.py`): steel plate with a
kerb and handrail, a five-storey accommodation block with the helideck on its
roof, two pedestal cranes, bays of casing and riser beside the catwalk,
containers, lifeboats on davits and a burner boom out over the water. The mud
system, pumps, gen sets and cabins stand where they do on land; the berm,
lease road, power line, guy wires and flare stack aren't built. The hull, legs
and columns under it are the game's (`src/render/site.ts`), since the two rigs
differ there. `render.json` `site.hull` and `site.heli` repeat the deck's plan
and helideck from `afloat.py`: change them together.

## Crew v2: Rocketbox people (with rig v2)

Kelbo picked Microsoft Rocketbox people for the crew (19 Dec 2026; MIT
licence). `tools/blender/rigkit/crew.py` takes three of Rocketbox's
construction workers (two floorhands and the motorhand: blue coveralls, a
hi-vis vest, an orange vest), shrinks their colour maps to phone sizes,
turns the hard hats grey so the game can paint them (Longlight colours for
a Supporter), and adds five of Rocketbox's own moves: idle, look about,
work at waist height, walk and run, all on the spot. Their animation files
use the same skeleton, but its bones rest at slightly different angles, so
the moves are copied bone by bone in the world and baked, not copied as
numbers. About 8,000 to 9,400 triangles a person; the pack is 1.6 MB.

The Rocketbox files never enter this repo. To rebuild, check out
github.com/microsoft/Microsoft-Rocketbox (a sparse checkout of the three
avatars and the animation files named in `crew.py` is enough), then:

    cd tools/blender/rigkit
    blender -b --factory-startup --python crew.py -- --rocketbox <checkout>
    cd ../../.. && node scripts/rigkit-pack.mjs --crew

`--look picture.png` renders the three for a check by eye. The folder is
`crew-<hash>` on the assets host, with Rocketbox's MIT notice beside the
files; `kit-packs.json` names it.

In the game, `src/render/rigkit/kitCrew.ts` draws these people where
`crew.ts` has its hands. The boxes show until the people load, and stay if
they never do.

### How they move

The first two crews played a recorded walk and slid the figure along the
floor, so feet skated, hands missed the tools and every change of clip was a
jolt (Kelbo, 21 Dec 2026: "correct and glassy smooth and not janky or
jumpy"). Now the feet and hands come first and the body follows:

- **The steps** (`src/render/gait.ts`, pure and tested; numbers in
  `crew.gait`). The body glides to its spot. A foot on the ground never
  moves; when the body gets ahead of it, the foot lifts, swings to where the
  body will be and lands. Walking, turning, side steps and stepping up onto
  the table housing all come from that one rule. Going sideways or backwards
  is slower than ahead, a foot never lands across the other, and with empty
  hands they walk round the mousehole and rathole (`roundHoles` in crew.ts).
- **The body** (`src/render/rigkit/body.ts`; numbers in `crew.posture`). The
  legs bend to reach the planted feet, heels lifting as the body moves on;
  the hips ride as high as both legs allow, seeing a long step coming; the
  arms reach the grips the crew's job gives, the back and knees bending as
  far as the work is low; the head turns to what they watch. Rocketbox's idle
  runs underneath for the breathing, and its walk for the swing of the arms,
  turned by the steps instead of a clock.
- **The weight.** A tong hand braces, feet wide and one ahead, and leans in
  or back with how fast the tong goes and how hard it pulls; the slips come up
  with the knees. All of it is worked out from the tools' own movement
  (`crew.work` driveRad, pushRad), so new tool timings need no new animation.
  Standing about, they shift from leg to leg.
- **The machines.** A small swing goes through a tong hand's back as the tong
  bites and lets go (`giveRad`), everyone free watches the block while it
  moves, and the slips hand leans back out of its way as it comes down.
- **Between jobs** (`crew.gestures`). A free hand can do something of its
  own: the slips hand signals the driller once the slips are out, the tong
  hands wipe their brows after a hard pull and stay short of breath for a
  while, and one at a time they stand with hands on hips. A gesture and a
  hold never share a hand: whoever is needed puts their hands down first.
- **The derrickhand** walks round the outside of the mast on a plank to the
  ladder. Until the rig packs are baked again, `openBoard` in `kitRig.ts` lays
  that plank and turns the ladder's cage the right way round; delete it, and
  set `crew.derrickhand` `ladder` and `cageM` to suit, with the new packs.
- **Clear of the steel.** `FLOOR` in `crew.ts` is where a boot may land: up on
  the table housing (the slips hand only) or clear of its edge, and round the
  rathole and the mousehole (`crew.holes`). New things that stand on the floor
  near the crew belong there.
- **Running** from a blowout is the recorded run, in step with the metres
  covered, taking over from the last pose in about a third of a second
  (`Runner` in `crew.ts` eases the path).

Two things to know before changing it. The clips are cleaned as they load:
`stripDrift` takes out the forward travel, and `closeLoop` the hitch where a
loop starts again. And three.js only writes a bone when its clip has moved,
so `body.ts` puts every bone back as the clip left it before each frame.

## The pipe on rig v2

Every length of pipe on the rig, and the machines or the crew that move it.

### With the pipe handler

A rig with the pipe handler upgrade (`pipeHandler` in `src/sim/kit.ts`)
does its trips, connections and casing on screen the way an automated rig
does them, in the real order (Kelbo, 21 Dec 2026). Looks only: the sim's pay,
times and risk don't change.

- **The order of work** is `src/render/rigkit/pipework.ts`: no three.js, so
  the tests run it. Each job is a script that reads top to bottom (slips in,
  break out, racker takes hold, top drive lets go, ...), and one machine can
  wait for another. A job that has started always finishes, so pipe is never
  dropped or swapped; the sim is far ahead by then, and the top drive catches
  up afterwards. It hands back a `PipeScene`: where every machine and every
  length of pipe is.
- **The drawing** is `src/render/rigkit/handler.ts`, with no timing in it. The
  machines are one skinned mesh of the shared material (`machine.ts`): a rigid
  part follows one bone, a hose two, so it flexes. The pipe, stands and string
  are one instanced mesh (`src/render/pipe.ts`). Two draw calls in all.
- **The racker** is a column beside the V-door with two scissor arms and
  gripper heads. It fills and empties its own fingers, in front of the baked
  stands on the right. A rig that drills with stands (all but the single)
  makes its connections from there too.
- **The catwalk machine** runs its trough up the V-door ramp. The elevators
  tilt out and pick the joint up, and the racker's lower arm walks the pin end
  in, so it never swings. The single's connections and every rig's casing come
  this way.
- **Steel in the way.** The baked mast has ties across its front where a stand
  comes through. `inTheWay` (handler.ts) leaves
  them out through `BakedRig.leaveOut`, and side braces hold the rails
  instead. A machine that replaces other baked parts can use `leaveOut` too.
- **Speeds and places** are in `src/data/tuning/handler.json`. Fast and Skip
  hurry it by up to `rig.hurryMax`. With reduced motion the machines hold
  still. `tests/render/pipework.test.ts` checks that pipe never jumps and never
  touches the rails, the column or another stand, on every rig.

Where the handler is fitted, the floorhands stand well clear of it (`clearAt`
in `crew.members`) instead of working the table, which is the point of the upgrade: fewer
people near moving pipe. Each move posts its recorded sound
(`docs/SOUND.md`).

### By hand

Without the upgrade the crew does the same jobs (`createPipeWork(style, true)`,
tuning `byHand` in handler.json), drawn by `createHandPipe` in handler.ts:

- **Pulling out,** the elevators carry the string. The stand is broken out with
  the hand tongs (or the iron roughneck), floorhand 2 walks its pin back to the
  setback while it hangs with the links leaning out, and the derrickhand ropes
  its top into the fingers before the elevators open. Running in, and a
  connection on a rig that drills with stands, go the other way round.
- **Casing, and the single's connections:** a winch line pulls each joint up the
  V-door, the elevators tilt out and pick it up, and floorhand 2 meets its pin
  end at the V-door and walks it in.
- **Round the table.** Over the table floorhand 2 stands beside the pipe, not
  behind it (`besidePipe` in crew.ts), so they never walk through the pipe
  standing in the slips.
- **Hands first.** The pipe waits for `Crew.holding().pipe`, up to `waitS`. The
  work says where to hold it (`FloorWork.crew.pipe`) and where the
  derrickhand's rope is (`PipeScene.rope`). With Fast or Skip on the crew
  stands back and the pipe moves by itself.

## Well control on screen

`src/render/wellcontrol.ts` (render.json `wellControl`) draws the signs of a
kick you can see. When the well gives back more than the pumps put in (a
flow check that keeps flowing, gas unloading), gas cut mud wells up into the
master bushing's bore, boiling with gas, and spills across the bushing on a
strong flow. A shut-in closes the top pipe ram on the
game-built stack (`gear/bop.ts`: the tail rods slide back into the bonnets,
the hoses shudder and the choke line's hydraulic valve opens) and squeezes
the annular; the shaker camera turns to a cellar camera for
`cellarSeconds` to show it (land rigs only; offshore the stack is out of
sight). The choke line flaring is the flare stack's own (`flareburn.ts`).

## The ground through the year

`src/render/season.ts` (render.json `season`) works out the ground's season
from the tour's date. The prairie's colour moves from dormant grass to spring
breakup's mud (March to May), summer green and autumn gold; Ossara is sand
all year and never sees snow. On rig v2 the same numbers reach the bake's
shader (`kitRig.ts` `setSeason`): in breakup the pad goes muddy with puddles
that mirror the sky and mud splashes up everything standing on it, and snow
on the ground drifts up to `driftM` against the rig, highest on the faces
into the wind (lease.json `wind`). The branches are on uniforms, so a dry
summer day costs nothing extra.

## The land round the lease

Each region on land has its own country (Kelbo's pick, 21 Dec 2026):
`src/render/landscape.ts` builds it from `src/data/tuning/landscape.json`, so
it adds nothing to the download. Esker has a coulee, an esker, farms behind
shelterbelts, a grain elevator and nodding pumpjacks; Coldspring has wooded
foothills and mountains; Fireweed is bush; Ossara is dunes; Frostbank is sea
ice with pressure ridges and open leads. It is one mesh of rings, one draw
call of trees that turn to face the camera, one mesh of buildings
(`landprops.ts`) and the far lights, about 40k triangles on Full and 9k on Lite. It
follows the season, the snow and the hour by taking the ground's own colour.
The land is flat out to `flatM`, and no tree stands in `clearings`, where the
start screen's, photo mode's and the blowout's cameras stand.

Everyone and everything on the floor and the lease also has a soft shadow
(`src/render/shadows.ts`): flat dark patches in one draw call, lying the way
the bake's sun casts them and fainter without sun. The rig's own shadows are
baked in.

## Life round an offshore rig

`src/render/sealife.ts` (render.json `seaLife`) adds, on the jackup and the
semi: spray bursting up the legs or columns on the swell's side, more with a
bigger sea; the supply boat standing off through the working day (it leaves
when the sea gets past `maxHsM`), riding the same waves the water draws
(`sea.ts` `waveHeight`), nav lights on after dark; the crew change
helicopter, which flies in half an hour before each crew change, sits on the
helideck with its rotor idling and leaves after (in `flyS` real seconds,
whatever the game speed); and gulls wheeling round the derrick by day.

## The derrickhand

On rig v2 the crew pack has a fourth hand (`rigkit/kitCrew.ts`, render.json
`crew.derrickhand`): when the crew trips pipe by hand, the derrickhand walks
on up the catwalk, climbs the ladder on the V-door leg to the racking board
and stands out over the V-door, pulling the top of each stand into the fingers
with a rope, or letting it out to the elevators. Until they are up there the
rope is tied to the board.
When the trip ends they climb down and walk off. With the pipe handler the
racker does the board's work, so they stay down. They're a copy of one of the
crew (same meshes, their own skeleton), drawn only while they're on the rig.
In a blowout they ride the escape line (the geronimo) from the board to its
foot, or go back down the way they came, and the fire waits for them like the
rest of the crew (`crew.aloft()` joins the escape list in `rig.ts`).

## Wear

A rig gets dirtier the longer it works (Kelbo's visual list, 20 Dec 2026).
`src/game/rigLook.ts` counts the wells each rig has drilled since it was
bought or last had kit fitted (`wells` in its saved look, so no new save
version; `wornAfterWell` in `finishWell` and the fleet's off-screen wells,
`cleanedUp` when kit is bought for that rig). The 3D window turns the count
into a share of render.json `wear.fullAfterWells` and rig v2's shader
(`kitRig.ts` `setWear`) lets the pad dirt climb higher and rust bloom in
patches and streaks on the steel. Looks only: wear never changes the well,
the money or the rig's limits.
