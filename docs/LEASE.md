# Life round the lease

Added 19 Dec 2026 (Kelbo's picks 5 to 8 from the lease-life ideas).
Presentation only: it reads the tour and never changes it. Numbers in
`src/data/tuning/lease.json`, tests in `tests/render/`. The flare's colour
and smoke are with the rest of the night lighting in `docs/NIGHT.md`.

| Piece | What the player sees | Driven by |
| --- | --- | --- |
| Wind | Smoke, steam and exhaust drift the way the baked windsocks point: a light breeze on a clear day, stronger under cloud and in a snowstorm. | The sky's cloud and falling snow (`wind`, `src/render/plume.ts` `windOver`). |
| Mud over the shakers | Mud coming back up the hole runs over the shale shaker's screens on rig v2's mud tank: the pool spreads part way down them and ripples down the slope, drilled cuttings creep off the far end and drop onto the tank while the bit makes hole, and gas in the mud froths. On a kick the well gives back more than the pumps put in, so the pool surges down the screens and, past about 135% returns, spills off the end. Pumps off, the screens drain. Oil-based mud is darker. | `tour.live.flowOutBblMin`, `returnsPct`, `ropFtHr`, gas units and the plan's mud (`shaker`, `src/render/mudflow.ts`). The first rig (`?rig=v1`) has no shaker, so nothing shows there. |
| Engines | Each gen set has two radiator fans spinning behind guards, facing the driller, and two silenced stacks whose rain caps are blown open and flap, wider the harder it works. Two always run (all of them on a small rig); another starts, smoking, when the rest are near their limit, and stops half a minute after they can do without it. | The kilowatts the pumps, top drive and drawworks draw, by the horsepower formulas (`engines`, `src/render/engines.ts`, `powerKw`). |
| Loader | An articulated loader on forks shuttles a pallet of mud sacks between the yard by the trucks and a drop beside the rig, off to the driller's right. It bends in the middle to steer, its wheels turn with the ground they cover, it dips on its tyres as it pulls away and brakes, and it climbs the steel ramps over the flare line. The pallet is always on the ground or on the forks. Work lights and a beacon after dark. Land rigs only; it stops where it is in a blowout. | The clock alone, in real seconds (`loader`, `src/render/loader.ts` `loaderAt`). One skinned mesh, one draw call. |
| Diesel exhaust | A faint grey haze drifts off each running engine's stacks, thicker with its load. When the load jumps (the pumps come up, the block starts up with the string) the turbo lags for a second or two and the smoke is black until it catches up. Each puff keeps the colour it left with. | Each engine's load and soot (`exhaust`, `src/render/exhaust.ts`; `sources` in `plume.ts`). |
| Cold-day steam | Below 40 °F (full by 0 °F) the gen sets' exhaust turns into white plumes, and the boiler house stack and the shacks' heater vents steam too. Warm mud coming back steams off the shaker and rises round the rotary table, right in front of the driller. Steam stays white under the floods at night. Plumes fade in and out over a few seconds (`easeS`): when the pumps stop for a connection the shaker's steam thins away rather than vanishing, and a puff thins out as a camera comes close to it, so the shaker camera looks through the steam instead of into a white wall. | Air temperature, and the returns for the mud steam (`exhaust`). |
| Heat shimmer | On a hot day (above 85 °F, full by 100 °F: Ossara's desert in summer) shimmering pools of sky lie on the far ground, a desert mirage. Gone at night. | Air temperature and the sky's light (`exhaust` mirage). |
| Lease lights | Through dusk the light plants come on one by one, each on its own photocell: the metal-halide lamps flicker as they strike, then warm to full over a few seconds and throw a pool of light on the pad. The shacks' porch lights come on too. At dawn they go off in turn. | The sun's height (`lights`, `src/render/lease.ts`). |
| Crew change trucks | Half an hour before 06:00 and 18:00 the next crew's pickups come up the lease road and pull in by the shacks. Just after the change the last crew's back out and drive away, headlights and tail lights on in the dark. Land rigs only: offshore crews fly. | The hour of the day and `safety.json` `crewChangeHours` (`trucks`). |
| Shaker camera | A small live picture of the shakers in the top right of the 3D window, like the security-camera monitor in a real doghouse: grainy, a little washed out, with a blinking red recording dot. It's how the driller watches the mud come back and surge on a kick, since the shakers are behind the seat. It shows when the window has room (the landscape cab, a tall phone held upright) and on the Full tier only: its picture is redrawn 10 times a second, and whole frames with it stay inside the phone budget (the 3D window check counts them). | The scene from a camera on a post over the shakers (`shakerCam`, `src/render/shakercam.ts`). |

The shakers sit on the mud tank beside the doghouse, behind the driller:
the shaker camera's monitor shows them in the cab, and photo mode can walk
round to them.

The engines and the loader share a machine kit of their own (`yard` in
`rig.ts` and `lease.json`): three's floods are aimed at the rig floor and don't
reach the lease, so at night the kit's colour is turned up to match the light
baked into the ground and houses around it.
