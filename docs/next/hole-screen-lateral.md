# the Hole screen follows a horizontal well

## What's new

- The Hole screen no longer stops on a horizontal well: you see the hole bend through the curve, then move along the lateral.
- Near the bottom of any well, the bit stays in sight on the Hole screen instead of sinking behind the buttons.

## Status

- [x] The Hole view keeps the bit at one height all the way to TD and below the planned depth (`holeViewTopFt` in `src/ui/window.ts`); it used to stop 1,500 ft above the planned bottom
- [x] On a directional well the rock column is a side view: the hole as drilled, a tick at each survey, the target layer and the rock's dip (`holeSection`, `sectionTilt`)
