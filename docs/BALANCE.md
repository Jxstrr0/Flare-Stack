# Balance bot report

Written by `npm run balance` for version 1.2.11.0: four drivers play every Esker Plains template on many seeds (200 wells), then 6 careers each of 15 wells. The drivers are in `tests/balance/bot.ts`; the targets come from docs/rules/ESKER.md section 6. Every run is seeded, so the same code always writes the same report.

- **careful**: the plan's mud, a flow check on every drilling break, shuts in on the first gain or the KICK lamp, steams the lines at the first freeze warning, normal speed, Careful crew pace.
- **greedy**: fast mode everywhere on Push crew pace, mud 0.2 ppg under the plan, heavy weight on bit, shuts in at 12 bbl, steams only once the lines freeze.
- **beginner**: never touches the mud fader, reacts 15 real seconds after a sign, shuts in at 8 bbl, a rough hand on the choke.
- **killer**: the careful driver on mud 0.4 ppg light, so it takes kicks and kills each one by the book (weight up and wait).

## Targets

| Target | Wanted | Bot | Met |
| --- | --- | --- | --- |
| Careful driver, recordables | under 1 in 5 wells | 0.050 a well | yes |
| Careful driver, lost-time incidents | under 1 in 20 wells | 0.000 a well | yes |
| Greedy driver incidents | at least 3× careful's | 3.2× over careers (0.14 against 0.04 a well, near misses included); 4.5× on the same bare rig | yes |
| Careful driver, every template | no blowout | 1 lost of 80 | **no** |
| Beginner meets a warning sign | on every well | 98% | **no** |
| Kicks, first sign to 10 bbl | 30 to 90 real seconds | 43% of 49 in the band, median 53 s | **no** |
| First upgrade affordable | after 2 to 3 wells | careful can buy its first after well 2, 2, 2, 2, 2, 2 | yes |
| Upgrade payback | 2 to 4 wells each | pvt 1.3, gasDetector 2.0, ironRoughneck 3.9, pipeHandler 4.3, heatedFloor 2.3, extraPump 3.6, shakers 2.6, autodriller 4.6, hiTempMwd 3.9, mpd 49.3 wells of median careful profit ($30k) | **no** |
| Driller (rank 2) | after 3 wells, no LTI | careful promoted at well 3, 3, 3, 3, 3, 3 | yes |
| Senior driller's bar, careful | by well 8 | met at 8, 8, 8, 8, 8, 8 | yes |
| Senior driller's bar, beginner | by well 15 | met at not by 15, not by 15, not by 15, 11, 15, not by 15 | **no** |

## Wells, by driver

| Driver | Wells | Handed over | Lost | Timed out | Hours / par | Kicks a well | Median kick | Biggest kick | Near misses a well | Recordables /100 | LTI /100 | Freeze warnings a well | Mean profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careful | 80 | 99% | 1 | 0 | 1.27 | 0.35 | 2.5 bbl | 28.3 bbl | 0.23 | 5.0 | 0.0 | 0.03 | $58k |
| greedy | 40 | 98% | 1 | 0 | 0.84 | 0.45 | 12.8 bbl | 42.7 bbl | 1.15 | 10.0 | 0.0 | 0.07 | $43k |
| beginner | 40 | 85% | 6 | 0 | 1.47 | 1.95 | 7.9 bbl | 39.5 bbl | 0.60 | 2.5 | 0.0 | 0.15 | $26k |
| killer | 40 | 100% | 0 | 0 | 1.20 | 1.15 | 2.7 bbl | 9.5 bbl | 0.60 | 2.5 | 0.0 | 0.03 | $60k |

Real minutes to play a well (mean): careful 14, greedy 10, beginner 34, killer 20.

## Kick speed

Real seconds from the first warning sign of a kick to 10 bbl in, for every kick left to reach 10 bbl (the careful and killer drivers mostly shut in first).

| Driver | Kicks timed | 10th pct | Median | 90th pct | In 30 to 90 s |
| --- | --- | --- | --- | --- | --- |
| careful | 6 | 23 | 53 | 148 | 50% |
| greedy | 13 | 24 | 144 | 987 | 31% |
| beginner | 30 | 22 | 55 | 236 | 47% |
| killer | 0 | – | – | – | – |

## Wells, by template

Handed over, hours over par and mean profit for each driver.

| Template | careful | greedy | beginner | killer |
| --- | --- | --- | --- | --- |
| esker-01 | 100%, ×1.23, $13k | 100%, ×0.79, $9k | 100%, ×1.17, $13k | 100%, ×1.06, $12k |
| esker-02 | 100%, ×1.23, $21k | 100%, ×0.79, $14k | 100%, ×2.01, $14k | 100%, ×1.18, $18k |
| esker-03 | 100%, ×1.23, $29k | 100%, ×0.80, $19k | 100%, ×1.35, $21k | 100%, ×1.16, $28k |
| esker-04 | 100%, ×1.35, $54k | 100%, ×0.96, $52k | 80%, ×1.52, $28k | 100%, ×1.26, $66k |
| esker-05 | 100%, ×1.25, $77k | 100%, ×0.81, $52k | 100%, ×1.37, $80k | 100%, ×1.19, $75k |
| esker-06 | 100%, ×1.28, $120k | 100%, ×0.79, $79k | 60%, ×1.33, $16k | 100%, ×1.19, $117k |
| esker-07 | 90%, ×1.37, $128k | 80%, ×1.01, $104k | 40%, ×1.34, $21k | 100%, ×1.33, $146k |
| esker-08 | 100%, ×1.23, $18k | 100%, ×0.79, $12k | 100%, ×1.63, $13k | 100%, ×1.22, $15k |

## Careers

Each driver runs Sundog from a new career for 15 wells, 6 times: careful and killer take the board's first job on the safest contract and buy safety kit new, keeping $50k back; greedy takes the deepest job on the richest contract and buys second-hand; the beginner buys only the PVT.

| Driver | Money, well 1 | Money, well 3 | Money, well 5 | Money, well 8 | Money, well 10 | Money, well 15 | Reputation at the end | Driller at well | Wells lost | LTI | Kit at the end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careful | $31k | $81k | $103k | $115k | $107k | $117k | 65 | 3, 3, 3, 3, 3, 3 | 0 | 1 | pvt, gasDetector, heatedFloor, ironRoughneck |
| greedy | $27k | $24k | $83k | $213k | $312k | $544k | 65 | 6, 4, 3, 3, 3, 3 | 3 | 1 | extraPump(2nd), autodriller(2nd), ironRoughneck(2nd) |
| beginner | $28k | $21k | $52k | $120k | $166k | $275k | 38 | 3, 3, 3, 3, 3, 3 | 0 | 1 | pvt |
| killer | $29k | $70k | $83k | $97k | $107k | $135k | 54 | 3, 3, 3, 3, 3, 3 | 0 | 2 | pvt, gasDetector, heatedFloor, ironRoughneck |

### One careful career, well by well

| Well | Job | Contract | Outcome | Profit | Money | Reputation | Rank | Kit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | esker-02 | daywork | handedOver | $20k | $35k | 24 | relief | – |
| 2 | esker-03 | daywork | handedOver | $31k | $65k | 28 | relief | – |
| 3 | esker-04 | daywork | handedOver | $68k | $93k | 32 | driller | pvt |
| 4 | esker-01 | daywork | handedOver | $13k | $106k | 35 | driller | pvt |
| 5 | esker-04 | daywork | handedOver | $62k | $109k | 38 | driller | pvt, gasDetector |
| 6 | esker-02 | daywork | handedOver | $20k | $58k | 41 | driller | pvt, gasDetector, heatedFloor |
| 7 | esker-04 | daywork | handedOver | $67k | $125k | 44 | driller | pvt, gasDetector, heatedFloor |
| 8 | esker-02 | daywork | handedOver | $20k | $145k | 47 | senior | pvt, gasDetector, heatedFloor |
| 9 | esker-02 | daywork | handedOver | $22k | $166k | 50 | senior | pvt, gasDetector, heatedFloor |
| 10 | esker-04 | daywork | handedOver | $66k | $113k | 53 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 11 | esker-02 | daywork | handedOver | $15k | $128k | 57 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 12 | esker-02 | daywork | handedOver | $14k | $142k | 60 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 13 | esker-08 | daywork | handedOver | $13k | $154k | 63 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 14 | esker-02 | daywork | handedOver | $15k | $169k | 66 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
| 15 | esker-08 | daywork | handedOver | $12k | $181k | 69 | senior | pvt, gasDetector, heatedFloor, ironRoughneck |
