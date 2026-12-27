# Balance bot report

Written by `npm run balance` for version 1.2.56.0: four drivers play every Esker Plains template on many seeds (275 wells), then 6 careers each of 15 wells. The drivers are in `tests/balance/bot.ts`; the targets come from docs/rules/ESKER.md section 6. Every run is seeded, so the same code always writes the same report.

- **careful**: the plan's mud, a flow check on every drilling break, shuts in on the first gain or the KICK lamp, steams the lines at the first freeze warning, normal speed, Careful crew pace.
- **greedy**: fast mode everywhere on Push crew pace, mud 0.2 ppg under the plan, heavy weight on bit, shuts in at 12 bbl, steams only once the lines freeze.
- **beginner**: never touches the mud fader, reacts 15 real seconds after a sign, shuts in at 8 bbl, a rough hand on the choke.
- **killer**: the careful driver on mud 0.4 ppg light, so it takes kicks and kills each one by the book (weight up and wait).

## Targets

| Target | Wanted | Bot | Met |
| --- | --- | --- | --- |
| Careful driver, recordables | under 1 in 5 wells | 0.045 a well | yes |
| Careful driver, lost-time incidents | under 1 in 20 wells | 0.009 a well | yes |
| Greedy driver incidents | at least 3× careful's | 1.4× over careers (0.12 against 0.09 a well, near misses included); 4.5× on the same bare rig | **no** |
| Careful driver, every template | no blowout | 1 lost of 110 | **no** |
| Beginner meets a warning sign | on every well | 98% | **no** |
| Kicks, first sign to 10 bbl | 30 to 90 real seconds | 28% of 74 in the band, median 30 s | **no** |
| First upgrade affordable | after 2 to 3 wells | careful can buy its first after well 2, 2, 2, 2, 2, 2 | yes |
| Upgrade payback | 2 to 4 wells each | pvt 0.7, gasDetector 1.1, flowSensor 1.8, ironRoughneck 2.2, pipeHandler 2.4, heatedFloor 1.3, extraPump 2.1, shakers 1.5, autodriller 2.6, hiTempMwd 2.2, mpd 28.0 wells of median careful profit ($54k) | **no** |
| Driller (rank 2) | after 3 wells, no LTI | careful promoted at well 3, 3, 3, 3, 3, 3 | yes |
| Senior driller's bar, careful | by well 8 | met at 8, 8, 8, 8, 8, 8 | yes |
| Senior driller's bar, beginner | by well 15 | met at not by 15, not by 15, not by 15, not by 15, not by 15, not by 15 | **no** |

## Wells, by driver

| Driver | Wells | Handed over | Lost | Timed out | Hours / par | Kicks a well | Median kick | Biggest kick | Near misses a well | Recordables /100 | LTI /100 | Freeze warnings a well | Mean profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careful | 110 | 99% | 1 | 0 | 1.12 | 0.25 | 2.8 bbl | 28.1 bbl | 0.25 | 4.5 | 0.9 | 0.01 | $54k |
| greedy | 55 | 93% | 4 | 0 | 0.88 | 0.49 | 10.8 bbl | 81.6 bbl | 1.25 | 7.3 | 3.6 | 0.05 | $50k |
| beginner | 55 | 62% | 21 | 0 | 1.27 | 1.38 | 10.2 bbl | 89.6 bbl | 0.56 | 5.5 | 1.8 | 0.05 | −$1k |
| killer | 55 | 96% | 2 | 0 | 1.14 | 1.16 | 3.6 bbl | 65.0 bbl | 0.56 | 5.5 | 1.8 | 0.09 | $52k |

Real minutes to play a well (mean): careful 11, greedy 6, beginner 22, killer 18.

## Kick speed

Real seconds from the first warning sign of a kick to 10 bbl in, for every kick left to reach 10 bbl (the careful and killer drivers mostly shut in first).

| Driver | Kicks timed | 10th pct | Median | 90th pct | In 30 to 90 s |
| --- | --- | --- | --- | --- | --- |
| careful | 6 | 12 | 19 | 24 | 0% |
| greedy | 13 | 10 | 37 | 945 | 31% |
| beginner | 46 | 10 | 36 | 314 | 30% |
| killer | 9 | 11 | 27 | 39 | 33% |

## Wells, by template

Handed over, hours over par and mean profit for each driver.

| Template | careful | greedy | beginner | killer |
| --- | --- | --- | --- | --- |
| esker-01 | 100%, ×1.07, $11k | 100%, ×0.90, $13k | 100%, ×1.37, $11k | 100%, ×1.10, $11k |
| esker-02 | 100%, ×1.07, $18k | 100%, ×0.91, $19k | 100%, ×1.48, $12k | 100%, ×1.07, $18k |
| esker-03 | 100%, ×1.10, $24k | 100%, ×0.94, $26k | 100%, ×1.34, $18k | 100%, ×1.18, $21k |
| esker-04 | 100%, ×1.16, $54k | 80%, ×0.88, $37k | 40%, ×1.22, −$5k | 80%, ×1.10, $35k |
| esker-05 | 100%, ×1.10, $63k | 100%, ×0.90, $73k | 20%, ×1.06, −$13k | 100%, ×1.16, $64k |
| esker-06 | 100%, ×1.15, $96k | 100%, ×0.88, $109k | 20%, ×1.17, −$55k | 100%, ×1.21, $97k |
| esker-07 | 90%, ×1.19, $119k | 60%, ×0.88, $56k | 0%, ×1.14, −$59k | 100%, ×1.25, $137k |
| esker-08 | 100%, ×1.08, $15k | 100%, ×0.90, $17k | 100%, ×1.27, $13k | 100%, ×1.10, $15k |
| esker-09 | 100%, ×1.09, $51k | 100%, ×0.83, $56k | 100%, ×1.26, $50k | 100%, ×1.07, $50k |
| esker-10 | 100%, ×1.13, $73k | 100%, ×0.83, $78k | 80%, ×1.39, $40k | 100%, ×1.13, $72k |
| esker-11 | 100%, ×1.21, $67k | 80%, ×0.82, $62k | 20%, ×1.22, −$22k | 80%, ×1.11, $52k |

## Careers

Each driver runs Sundog from a new career for 15 wells, 6 times: careful and killer take the board's first job on the safest contract and buy safety kit new, keeping $50k back; greedy takes the deepest job on the richest contract and buys second-hand; the beginner buys only the PVT.

| Driver | Money, well 1 | Money, well 3 | Money, well 5 | Money, well 8 | Money, well 10 | Money, well 15 | Reputation at the end | Driller at well | Wells lost | LTI | Kit at the end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careful | $29k | $68k | $104k | $123k | $123k | $293k | 66 | 3, 3, 3, 3, 3, 3 | 0 | 2 | pvt, gasDetector, heatedFloor, ironRoughneck, autodriller, shakers |
| greedy | $31k | $29k | −$62k | $11k | $44k | $170k | 41 | 3, 3, 3, 3, 3, 3 | 6 | 1 | extraPump(2nd), autodriller(2nd) |
| beginner | $27k | $13k | $34k | $70k | $93k | $149k | 15 | 3, 3, 3, 3, 3, 3 | 0 | 2 | pvt |
| killer | $27k | $60k | $69k | $103k | $88k | $174k | 43 | 3, 3, 3, 3, 3, 3 | 0 | 2 | pvt, gasDetector, heatedFloor |

### One careful career, well by well

| Well | Job | Contract | Outcome | Profit | Money | Reputation | Rank | Kit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | esker-02 | daywork | handedOver | $17k | $32k | 24 | relief | – |
| 2 | esker-03 | daywork | handedOver | $26k | $57k | 28 | relief | – |
| 3 | esker-04 | daywork | handedOver | $56k | $73k | 32 | driller | pvt |
| 4 | esker-01 | daywork | handedOver | $11k | $84k | 35 | driller | pvt |
| 5 | esker-05 | daywork | handedOver | $95k | $119k | 38 | driller | pvt, gasDetector |
| 6 | esker-04 | daywork | handedOver | $53k | $102k | 41 | driller | pvt, gasDetector, heatedFloor |
| 7 | esker-02 | daywork | handedOver | $18k | $120k | 42 | driller | pvt, gasDetector, heatedFloor |
| 8 | coldspring-02 | daywork | handedOver | $130k | $130k | 45 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 9 | esker-01 | daywork | handedOver | $14k | $144k | 49 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 10 | esker-08 | daywork | handedOver | $19k | $163k | 55 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 11 | coldspring-03 | daywork | handedOver | $131k | $154k | 58 | senior | pvt, gasDetector, heatedFloor, ironRoughneck, autodriller |
| 12 | esker-02 | daywork | handedOver | $22k | $96k | 61 | senior | pvt, gasDetector, heatedFloor, ironRoughneck, autodriller, shakers |
| 13 | esker-08 | daywork | handedOver | $23k | $118k | 65 | senior | pvt, gasDetector, heatedFloor, ironRoughneck, autodriller, shakers |
| 14 | coldspring-06 | daywork | handedOver | $208k | $326k | 68 | senior | pvt, gasDetector, heatedFloor, ironRoughneck, autodriller, shakers |
| 15 | esker-04 | daywork | handedOver | $79k | $405k | 72 | toolpush | pvt, gasDetector, heatedFloor, ironRoughneck, autodriller, shakers |
