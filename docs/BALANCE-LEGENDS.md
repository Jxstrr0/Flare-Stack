# Balance: legend wells

Written by `BALANCE_REGION=legends npm run balance`: 5 seeds a driver, turnkey, the region's usual kit (Old Nine on the bare single). Targets from docs/rules/LEGENDS.md, section 7.

"Pays" is the careful driver's median turnkey profit with the legend fee (x1.5, priced into the plan), against the region's hardest regular well on the same seeds and contract.

| Well | Careful handed over (target 3 of 5 or better) | Greedy handed over (target under 1 in 5) | Careful real minutes, median (target 30 to 50) | Pays, legend vs normal (target 2x or more) |
| --- | --- | --- | --- | --- |
| legend-esker | 5 of 5 | 4 of 5 | 39 | $278k vs $82k |
| legend-coldspring | 5 of 5 | 5 of 5 | 50 | $1,218k vs -$40k |
| legend-fireweed | 5 of 5 | 5 of 5 | 28 | $1,151k vs $367k |
| legend-ossara | 4 of 5 | 3 of 5 | 38 | $1,428k vs $985k |
| legend-greybanks | 5 of 5 | 4 of 5 | 46 | $2,924k vs -$2,201k |
| legend-frostbank | 4 of 5 | 1 of 5 | 27 | $1,469k vs $452k |

## Every run

| Well | Driver | Seed | Outcome | Real min | Rig hours | Kicks | Biggest kick, bbl | Near miss / recordable / lost time | Profit, legend fee included |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| legend-esker | careful | bal-0 | handedOver | 43 | 42 | 2 | 7.3 | 0 / 1 / 0 | $278k |
| legend-esker | careful | bal-1 | handedOver | 27 | 41 | 1 | 15.2 | 1 / 0 / 0 | $285k |
| legend-esker | careful | bal-2 | handedOver | 20 | 41 | 1 | 1.8 | 1 / 0 / 0 | $289k |
| legend-esker | careful | bal-3 | handedOver | 55 | 52 | 3 | 21.4 | 1 / 0 / 0 | $220k |
| legend-esker | careful | bal-4 | handedOver | 39 | 43 | 2 | 9.9 | 0 / 0 / 0 | $278k |
| legend-esker | greedy | bal-0 | handedOver | 38 | 38 | 2 | 18.4 | 1 / 0 / 1 | $297k |
| legend-esker | greedy | bal-1 | lost | 5 | 26 | 0 | - | 3 / 0 / 0 | -$380k |
| legend-esker | greedy | bal-2 | handedOver | 30 | 38 | 2 | 15.3 | 1 / 0 / 0 | $299k |
| legend-esker | greedy | bal-3 | handedOver | 52 | 43 | 3 | 18.2 | 0 / 1 / 0 | $273k |
| legend-esker | greedy | bal-4 | handedOver | 41 | 42 | 3 | 11.1 | 1 / 0 / 0 | $281k |
| legend-coldspring | careful | bal-0 | handedOver | 50 | 185 | 3 | 3.1 | 1 / 0 / 1 | $1,218k |
| legend-coldspring | careful | bal-1 | handedOver | 41 | 171 | 2 | 2.7 | 1 / 1 / 0 | $1,379k |
| legend-coldspring | careful | bal-2 | handedOver | 79 | 209 | 5 | 3.0 | 3 / 0 / 0 | $914k |
| legend-coldspring | careful | bal-3 | handedOver | 49 | 183 | 3 | 2.6 | 2 / 1 / 0 | $1,242k |
| legend-coldspring | careful | bal-4 | handedOver | 55 | 189 | 3 | 2.7 | 1 / 1 / 0 | $1,165k |
| legend-coldspring | greedy | bal-0 | handedOver | 37 | 139 | 5 | 12.8 | 6 / 1 / 1 | $1,774k |
| legend-coldspring | greedy | bal-1 | handedOver | 48 | 169 | 6 | 11.8 | 2 / 1 / 0 | $1,405k |
| legend-coldspring | greedy | bal-2 | handedOver | 44 | 160 | 5 | 12.2 | 5 / 1 / 0 | $1,531k |
| legend-coldspring | greedy | bal-3 | handedOver | 50 | 165 | 5 | 12.2 | 3 / 3 / 0 | $1,449k |
| legend-coldspring | greedy | bal-4 | handedOver | 41 | 145 | 4 | 10.0 | 3 / 0 / 0 | $1,702k |
| legend-fireweed | careful | bal-0 | handedOver | 28 | 76 | 0 | - | 2 / 0 / 0 | $1,151k |
| legend-fireweed | careful | bal-1 | handedOver | 29 | 121 | 0 | - | 1 / 0 / 0 | $575k |
| legend-fireweed | careful | bal-2 | handedOver | 28 | 76 | 0 | - | 0 / 0 / 0 | $1,148k |
| legend-fireweed | careful | bal-3 | handedOver | 27 | 75 | 0 | - | 3 / 0 / 0 | $1,156k |
| legend-fireweed | careful | bal-4 | handedOver | 27 | 75 | 0 | - | 3 / 0 / 0 | $1,161k |
| legend-fireweed | greedy | bal-0 | handedOver | 11 | 67 | 1 | 12.1 | 6 / 1 / 0 | $1,257k |
| legend-fireweed | greedy | bal-1 | handedOver | 6 | 52 | 0 | - | 4 / 1 / 0 | $1,440k |
| legend-fireweed | greedy | bal-2 | handedOver | 5 | 52 | 0 | - | 2 / 0 / 0 | $1,437k |
| legend-fireweed | greedy | bal-3 | handedOver | 6 | 53 | 0 | - | 10 / 0 / 0 | $1,430k |
| legend-fireweed | greedy | bal-4 | handedOver | 7 | 52 | 0 | - | 6 / 2 / 0 | $1,438k |
| legend-ossara | careful | bal-0 | handedOver | 45 | 120 | 2 | 5.0 | 1 / 0 / 0 | $1,255k |
| legend-ossara | careful | bal-1 | handedOver | 38 | 113 | 2 | 3.6 | 2 / 1 / 0 | $1,371k |
| legend-ossara | careful | bal-2 | handedOver | 33 | 106 | 2 | 5.0 | 1 / 0 / 0 | $1,484k |
| legend-ossara | careful | bal-3 | lost | 51 | 131 | 4 | 5.6 | 0 / 0 / 0 | -$3,646k |
| legend-ossara | careful | bal-4 | handedOver | 31 | 98 | 1 | 3.2 | 0 / 0 / 0 | $1,628k |
| legend-ossara | greedy | bal-0 | handedOver | 29 | 91 | 2 | 11.6 | 5 / 1 / 0 | $1,770k |
| legend-ossara | greedy | bal-1 | handedOver | 43 | 111 | 3 | 10.8 | 5 / 2 / 1 | $1,407k |
| legend-ossara | greedy | bal-2 | handedOver | 31 | 91 | 2 | 12.0 | 1 / 1 / 0 | $1,759k |
| legend-ossara | greedy | bal-3 | lost | 30 | 88 | 2 | 12.0 | 5 / 0 / 0 | -$2,848k |
| legend-ossara | greedy | bal-4 | lost | 27 | 82 | 3 | 54.9 | 3 / 0 / 0 | -$2,763k |
| legend-greybanks | careful | bal-0 | handedOver | 51 | 272 | 5 | 6.7 | 1 / 0 / 0 | $914k |
| legend-greybanks | careful | bal-1 | handedOver | 47 | 220 | 5 | 7.7 | 1 / 0 / 0 | $1,826k |
| legend-greybanks | careful | bal-2 | handedOver | 46 | 211 | 4 | 7.7 | 1 / 0 / 0 | $2,924k |
| legend-greybanks | careful | bal-3 | handedOver | 41 | 166 | 3 | 6.9 | 0 / 0 / 0 | $8,595k |
| legend-greybanks | careful | bal-4 | handedOver | 24 | 167 | 2 | 6.5 | 3 / 0 / 0 | $8,466k |
| legend-greybanks | greedy | bal-0 | handedOver | 46 | 247 | 5 | 12.5 | 4 / 0 / 0 | $5,540k |
| legend-greybanks | greedy | bal-1 | handedOver | 39 | 207 | 4 | 12.7 | 5 / 1 / 0 | $5,731k |
| legend-greybanks | greedy | bal-2 | handedOver | 33 | 166 | 6 | 13.9 | 7 / 0 / 0 | $8,575k |
| legend-greybanks | greedy | bal-3 | handedOver | 38 | 151 | 3 | 13.0 | 4 / 0 / 0 | $10,570k |
| legend-greybanks | greedy | bal-4 | timedOut | 136 | 550 | 33 | 12.1 | 16 / 4 / 2 | -$57,878k |
| legend-frostbank | careful | bal-0 | handedOver | 27 | 103 | 1 | 5.3 | 0 / 0 / 0 | $1,449k |
| legend-frostbank | careful | bal-1 | handedOver | 33 | 102 | 1 | 7.5 | 0 / 0 / 1 | $1,515k |
| legend-frostbank | careful | bal-2 | handedOver | 37 | 103 | 1 | 21.8 | 3 / 0 / 0 | $1,379k |
| legend-frostbank | careful | bal-3 | lost | 21 | 88 | 1 | 14.9 | 2 / 0 / 0 | -$3,518k |
| legend-frostbank | careful | bal-4 | handedOver | 27 | 103 | 1 | 4.8 | 1 / 0 / 0 | $1,488k |
| legend-frostbank | greedy | bal-0 | handedOver | 30 | 78 | 1 | 44.0 | 5 / 0 / 0 | $1,917k |
| legend-frostbank | greedy | bal-1 | lost | 17 | 67 | 1 | 20.6 | 5 / 0 / 1 | -$3,127k |
| legend-frostbank | greedy | bal-2 | lost | 7 | 60 | 0 | - | 6 / 2 / 0 | -$2,888k |
| legend-frostbank | greedy | bal-3 | lost | 34 | 72 | 2 | 15.9 | 6 / 1 / 0 | -$3,311k |
| legend-frostbank | greedy | bal-4 | lost | 46 | 79 | 3 | 80.2 | 5 / 1 / 0 | -$3,620k |
