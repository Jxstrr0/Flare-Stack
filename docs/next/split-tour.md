# the biggest sim file, split in five

## Status

- [x] Sim audit finding 14: `src/sim/tour.ts` went from about 3,000 lines to 2,300. Directional wells, kicks and kills, the crew's warnings and the timed jobs moved word for word to `pathtour.ts`, `killtour.ts`, `crewcalls.ts` and `jobs.ts`. Nothing plays differently: 16 wells came out identical before and after
