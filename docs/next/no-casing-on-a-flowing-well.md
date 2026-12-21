# no casing on a flowing well, and the calendar turns the month

## What's new

- The crew won't run casing or hand over a well that is still flowing: shut it in first.

## Status

From the sim audit of 21 Dec 2026 (Kelbo picked every finding), first batch.

- [x] The crew won't run casing, or hand over at TD, while the well flows or
      KICK is lit: the toolpush says to shut in first. A casing job waiting
      on weather offshore follows the same rule
- [x] The cab's calendar turns the month ("35 January" is gone), and the air
      temperature follows it
- [x] Water on its way up is saved in lots of 5 bbl of pumping instead of one
      entry a second, so a save code no longer balloons on a long water flow
