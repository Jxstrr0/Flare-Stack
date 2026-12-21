# directional drilling split out of the biggest sim file

## Status

- [x] First step of splitting up `src/sim/tour.ts`: the directional driller's
      calls, slides, section gauge and in-zone footage moved to
      `src/sim/pathtour.ts`. Nothing plays differently: 16 wells played before
      and after the move ended in exactly the same state
