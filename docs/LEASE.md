# Life round the lease

Added 19 Dec 2026 (Kelbo's picks 5 to 8 from the lease-life ideas).
Presentation only: it reads the tour and never changes it. Numbers in
`src/data/tuning/lease.json`, tests in `tests/render/`. The flare's colour
and smoke are with the rest of the night lighting in `docs/NIGHT.md`.

| Piece | What the player sees | Driven by |
| --- | --- | --- |
| Wind | Smoke (and later steam and exhaust) drifts the way the baked windsocks point: a light breeze on a clear day, stronger under cloud and in a snowstorm. | The sky's cloud and falling snow (`wind`, `src/render/plume.ts` `windOver`). |
| Mud over the shakers | Mud coming back up the hole runs over the shale shaker's screens on rig v2's mud tank: the pool spreads part way down them and ripples down the slope, drilled cuttings creep off the far end and drop onto the tank while the bit makes hole, and gas in the mud froths. On a kick the well gives back more than the pumps put in, so the pool surges down the screens and, past about 135% returns, spills off the end. Pumps off, the screens drain. Oil-based mud is darker. | `tour.live.flowOutBblMin`, `returnsPct`, `ropFtHr`, gas units and the plan's mud (`shaker`, `src/render/mudflow.ts`). The first rig (`?rig=v1`) has no shaker, so nothing shows there. |

The shakers sit on the mud tank beside the doghouse, behind the driller:
photo mode, or turning the head in the landscape cab, shows them.
