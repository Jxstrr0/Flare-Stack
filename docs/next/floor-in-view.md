# the rig floor stays in view, and offshore rigs lose the prairie

## What's new

- The cab view keeps the rig floor in sight and leans in while the crew works at the table.
- The offshore rigs stand on a steel deck now: no more prairie, power poles or gravel out at sea.
- The shaker camera stays small until something is up.

## Status

Kelbo, 21 Dec 2026, from the audit's list: take the prairie off the offshore
rigs, keep the rig floor in view, a smart cab camera, small 3D flaws, shadows,
a landscape for each region, the blowout as a set piece, real offshore decks.

- [x] Offshore, the baked rig's lease (berm, road, poles, guy wires) is
      hidden and the pad is painted as steel deck with a handrail round the
      hull (`setSite` in `rigkit/kitRig.ts`, `site.ts`)
- [x] The seat's view never tilts so far that the floor leaves the window;
      it leans in at connections (not at Fast or Skip, or with reduced motion)
- [x] The shaker camera's picture is about half size until a KICK, GAS, H2S
      or LOSS lamp lights or the BOP closes, never sooner than the lamps
- [x] A thinner beam over the cab's glass, the name sign clear of the window
      post, fog that reaches the rig and the horizon, a softer desert mirage
