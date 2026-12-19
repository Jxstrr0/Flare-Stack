# Night shift lighting

Added 19 Dec 2026 (Kelbo's visual push). Presentation only: it reads the
tour and never changes it. Code in `src/render/night.ts`, numbers in
`src/data/tuning/night.json`, tests in `tests/render/night.test.ts`. It works
the same on the first baked rig and on rig v2 (`?rig=v2`).

| Piece | What the player sees | Driven by |
| --- | --- | --- |
| Sodium floods | At dusk the floods strike a dim pinkish glow and warm up to full orange over about 6 game minutes. A tour that opens after dark finds them already warm. | The sun going below `render.json` `sun.floodsBelowDeg`, then game time. Scales the point lights, the halos and the baked night map. |
| Beams | Soft cones of light under each flood. Faint on a clear night, strong in falling snow or frosty air. | Snowfall and air temperature (`beams`). |
| Flare | The flare stack out past the lease keeps its pilot lit day and night. The flame grows with gas at the shakers and, much more, with gas sent to the flare through the gas buster while a kick is circulated out. The small pilot burns blue at the root; as gas comes it turns yellow, then deep orange, licks harder and leans downwind, and past `sootFrom` it trails black smoke that drifts on the lease wind (`lease.json` `wind`, the way the windsocks point). At night it glows, lights the bottom of its own smoke, and burning hard it washes the low sky orange. How hard it burns is `src/render/flareburn.ts` (no three.js, so the flare's roar in the sound code reads the same number). | `tour.pit.ventedBbl` (as a rate) and gas units (`flare`). The first rig has no stack in its bake, so the game builds a plain one at the same spot as rig v2's (`kit.json` `flare`). |
| Frost | Frost creeps in from the edges of the doghouse glass on cold nights (below 28 °F, full by -4 °F) over about 90 game minutes, and clears in about 40 once the sun is up or the air warms. The heater keeps the middle clear. A tour that loads on a cold night starts frosted. | Air temperature and how dark the sky is (`frost`). One pane over the portrait window's view, one in the landscape cab's glass. |

`?at=22` (or `?at=21:30`) pins the sky to that hour of the tour's day, to
preview dusk and night without playing to them. Looks only: the tour's
clock runs on. Combine with `?weather=snow` and `?gfx=full`.

Cost on a phone: three beams, the flame and two glow sprites, and two frost
panes (only drawn while there is frost). No new lights and no new textures
to download (the frost picture is drawn in code at start-up).
