# Rig move day

Between wells the rig goes to its next one, in one short 3D scene as a career
well spuds (Kelbo's pick, 22 Dec 2026). It shows the machinery off. There is
nothing to play, and it changes nothing: the clock stands still, and the money
and days of a move are what `docs/CAREER.md` says, watched or not.

## When it plays

`src/game/rigmove.ts`, on **Spud**:

| | |
| --- | --- |
| The whole move, about 15 to 40 s | The first time a rig goes to work in a region, and the first time it walks a pad there |
| The short one, about 10 s | Every career well after that |
| None | Guided, lesson, practice and daily wells; Settings, Display, **Rig moves** off; reduced motion; Flat graphics; a rig pack that can't be had |

What has been watched is kept for the player (`flarestack.moves.v1`), not in the
save. A rig still loading at Spud is waited for on black, up to 20 s (`waitS`).
**Skip** (or the end) goes straight to the cab. The pause card holds the
scene where it is.

## How each rig goes

| Way | Rigs | Shots |
| --- | --- | --- |
| `road` | every land rig | The mast comes down over the V-door onto its stand, the loads roll out of the gate, the convoy crosses the region, the mast goes back up |
| `pad` | a land rig on wells 2 and up of a pad | Four walking feet lift the whole rig, mast up and pipe racked, and step it across; the old well's tree stays behind |
| `jackup` | the jackup | The hull is jacked down until it floats, the legs come up, two tugs tow it, the legs go down and the hull climbs clear |
| `semi` | the semi | Ballast out, up on its pontoons, two tugs, ballast in |
| `ship` | the drillship | No tugs: she pulls off the old well, steams past under her own power, and settles over the new one |

The order follows how it is done: floors, ramp and stairs off before the mast is
laid on a crown stand, and a jackup towed afloat with its legs raised
([drillingmanual.com](https://www.drillingmanual.com/oil-rig-move-operations-procedure-onshore-offshore/),
[OSHA](https://www.osha.gov/etools/oil-and-gas/drilling/rigging-up)); Canadian
land rigs go on flatbed trucks ([oilandgasinfo.ca](https://oilandgasinfo.ca/patchworks/moving-a-rig/));
a pad rig lifts on its feet and steps to a well a few metres away
([US 9,518,429](https://patents.google.com/patent/US9518429)). The hydraulic
raising rams are from general knowledge. A real move takes days; this one
cuts between them.

## How it is built

- `src/render/move/plan.ts`: the running order, the mast's angle, the stride,
  the cameras and the cuts, all from the clock alone, so the tests can check
  them. Every number is in `src/data/tuning/move.json`.
- `src/render/move/road.ts`, `walk.ts`, `afloat.ts`: one for each way (`move.ts`
  picks). `trucks.ts` builds the trucks.
- `src/render/move/parts.ts`: the baked rig is a few big meshes, one a paint. Each
  corner is given the number of the part it belongs to, by where it stands, and
  the kit's shader moves it with that part's matrix (`kitRig.ts` `takeApart`). So
  the rig comes apart with no draw calls added and no second pack. **A new bake
  that moves a shack, a tank or a mast must be looked at in a move**: the
  parts are found from the positions in `tools/blender/rigkit/land.py`.
- `stage.ts` runs the clock (`playMove`, `moving`, `endMove`); `rig.ts` draws what
  the move's `update` says, in fair weather, with nobody on the floor.
- The sea has ripples and mirrors the sky everywhere in the game now
  (`sea.ts`), because a move's cameras sit a few metres over it.

## What it sounds like

`src/audio/movesounds.ts` works the sound out from the same clock as the
picture, so each noise belongs to something on screen: the hydraulics
work only while the mast or the feet move, the jacking gears while the hull or
the legs do, trucks get louder as they come to the camera, and a clang or a
thud lands with the mast, the hull or a foot. It plays on the
machinery bus, so the Machinery slider and Mute set it, and Skip or a pause
fades it out at once. The rig's own hum stays off until the cab.

Seven recordings are the move's own, in `public/packs/move/` (about 260 kB,
fetched while the first move loads): hydraulics, jacking gears, a truck on
gravel, a tug, the sea on a hull, the mast landing and a rig foot coming down.
The rest are the rig's (the diesel, the pump, the wind, the flowline, air,
clank, groan and latch). Levels, rates and the times of the
one-offs are `sound` in `move.json`: a hit's time has to match its shot, and
`tests/audio/movesounds.test.ts` checks the landings.

## Budget

Heaviest frame on Lite, 22 Dec 2026: land 144k triangles and 58 calls, offshore
119k and 51, of 150k and 150. A move hides the shakers, and offshore the mud
gear under the deck: neither shows from its cameras.

## Looking at it

`?scene=rigMove` opens a plan screen; press Spud. Add `&well=greybanks-01` (or
any well template) for its rig and region, and `&pad=1` for the pad walk.
