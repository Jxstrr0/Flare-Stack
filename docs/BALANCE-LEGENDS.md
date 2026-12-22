# Balance: legend wells

Written by `BALANCE_REGION=legends npm run balance`: 5 seeds a driver, turnkey, the region's usual kit (Old Nine on the bare single). Targets from docs/rules/LEGENDS.md, section 7.

"Pays" is the careful driver's median turnkey profit with the legend fee (x1.5, priced into the plan), against the region's hardest regular well on the same seeds and contract.

| Well | Careful handed over (target 3 of 5 or better) | Greedy handed over (target under 1 in 5) | Careful real minutes, median (target 30 to 50) | Pays, legend vs normal (target 2x or more) |
| --- | --- | --- | --- | --- |
| legend-esker | 5 of 5 | 3 of 5 | 37 | $279k vs $82k |
| legend-coldspring | 5 of 5 | 5 of 5 | 48 | $1,319k vs $27k |
| legend-fireweed | 5 of 5 | 5 of 5 | 28 | $1,151k vs $367k |
| legend-ossara | 4 of 5 | 3 of 5 | 38 | $1,428k vs $985k |
| legend-greybanks | 5 of 5 | 5 of 5 | 46 | $4,701k vs $2,170k |
| legend-frostbank | 2 of 5 | 0 of 5 | 21 | $1,485k vs $452k |

## Every run

| Well | Driver | Seed | Outcome | Real min | Rig hours | Kicks | Biggest kick, bbl | Near miss / recordable / lost time | Profit, legend fee included |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| legend-esker | careful | bal-0 | handedOver | 44 | 42 | 2 | 6.2 | 0 / 1 / 0 | $278k |
| legend-esker | careful | bal-1 | handedOver | 27 | 41 | 1 | 15.2 | 1 / 0 / 0 | $285k |
| legend-esker | careful | bal-2 | handedOver | 20 | 41 | 1 | 1.8 | 1 / 0 / 0 | $289k |
| legend-esker | careful | bal-3 | handedOver | 64 | 54 | 3 | 28.5 | 1 / 0 / 0 | $214k |
| legend-esker | careful | bal-4 | handedOver | 37 | 43 | 2 | 5.4 | 0 / 0 / 0 | $279k |
| legend-esker | greedy | bal-0 | handedOver | 37 | 35 | 2 | 8.4 | 1 / 1 / 0 | $311k |
| legend-esker | greedy | bal-1 | lost | 5 | 26 | 0 | - | 3 / 0 / 0 | -$380k |
| legend-esker | greedy | bal-2 | handedOver | 30 | 38 | 2 | 15.3 | 1 / 0 / 0 | $299k |
| legend-esker | greedy | bal-3 | lost | 26 | 35 | 2 | 10.6 | 0 / 1 / 0 | -$427k |
| legend-esker | greedy | bal-4 | handedOver | 50 | 47 | 4 | 11.1 | 1 / 0 / 0 | $259k |
| legend-coldspring | careful | bal-0 | handedOver | 50 | 185 | 3 | 3.1 | 1 / 0 / 1 | $1,210k |
| legend-coldspring | careful | bal-1 | handedOver | 41 | 172 | 2 | 2.8 | 1 / 1 / 0 | $1,377k |
| legend-coldspring | careful | bal-2 | handedOver | 67 | 195 | 4 | 3.0 | 3 / 1 / 0 | $1,082k |
| legend-coldspring | careful | bal-3 | handedOver | 46 | 176 | 2 | 2.7 | 2 / 1 / 0 | $1,322k |
| legend-coldspring | careful | bal-4 | handedOver | 48 | 177 | 2 | 2.7 | 1 / 0 / 0 | $1,319k |
| legend-coldspring | greedy | bal-0 | handedOver | 37 | 139 | 5 | 12.8 | 6 / 0 / 1 | $1,777k |
| legend-coldspring | greedy | bal-1 | handedOver | 54 | 175 | 6 | 11.8 | 1 / 1 / 1 | $1,335k |
| legend-coldspring | greedy | bal-2 | handedOver | 46 | 160 | 5 | 12.2 | 5 / 0 / 0 | $1,524k |
| legend-coldspring | greedy | bal-3 | handedOver | 55 | 165 | 4 | 9.8 | 3 / 1 / 0 | $1,442k |
| legend-coldspring | greedy | bal-4 | handedOver | 43 | 145 | 4 | 9.8 | 3 / 1 / 0 | $1,695k |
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
| legend-ossara | careful | bal-3 | lost | 47 | 125 | 4 | 5.7 | 0 / 0 / 0 | -$3,536k |
| legend-ossara | careful | bal-4 | handedOver | 31 | 98 | 1 | 3.2 | 0 / 0 / 0 | $1,628k |
| legend-ossara | greedy | bal-0 | handedOver | 29 | 91 | 2 | 11.6 | 5 / 1 / 0 | $1,770k |
| legend-ossara | greedy | bal-1 | handedOver | 43 | 111 | 3 | 10.8 | 5 / 2 / 1 | $1,407k |
| legend-ossara | greedy | bal-2 | handedOver | 31 | 91 | 2 | 12.0 | 1 / 1 / 0 | $1,759k |
| legend-ossara | greedy | bal-3 | lost | 29 | 89 | 2 | 12.0 | 5 / 0 / 0 | -$2,860k |
| legend-ossara | greedy | bal-4 | lost | 47 | 118 | 6 | 74.0 | 2 / 0 / 0 | -$3,418k |
| legend-greybanks | careful | bal-0 | handedOver | 55 | 320 | 5 | 6.6 | 1 / 0 / 0 | $1,170k |
| legend-greybanks | careful | bal-1 | handedOver | 48 | 286 | 5 | 7.2 | 1 / 0 / 0 | $1,638k |
| legend-greybanks | careful | bal-2 | handedOver | 40 | 198 | 3 | 7.7 | 1 / 0 / 0 | $4,701k |
| legend-greybanks | careful | bal-3 | handedOver | 46 | 172 | 3 | 6.9 | 0 / 0 / 0 | $7,774k |
| legend-greybanks | careful | bal-4 | handedOver | 24 | 168 | 2 | 6.5 | 3 / 0 / 0 | $8,408k |
| legend-greybanks | greedy | bal-0 | handedOver | 60 | 341 | 9 | 13.2 | 5 / 0 / 0 | -$1,268k |
| legend-greybanks | greedy | bal-1 | handedOver | 50 | 296 | 7 | 12.8 | 5 / 1 / 0 | $2,668k |
| legend-greybanks | greedy | bal-2 | handedOver | 43 | 180 | 7 | 13.9 | 7 / 0 / 0 | $6,782k |
| legend-greybanks | greedy | bal-3 | handedOver | 35 | 145 | 3 | 13.0 | 4 / 0 / 0 | $11,409k |
| legend-greybanks | greedy | bal-4 | handedOver | 55 | 223 | 6 | 8.9 | 8 / 1 / 0 | $1,040k |
| legend-frostbank | careful | bal-0 | handedOver | 32 | 103 | 1 | 5.9 | 0 / 0 / 0 | $1,480k |
| legend-frostbank | careful | bal-1 | lost | 21 | 91 | 1 | 7.5 | 0 / 0 / 1 | -$3,592k |
| legend-frostbank | careful | bal-2 | lost | 20 | 88 | 2 | 45.0 | 3 / 0 / 0 | -$3,529k |
| legend-frostbank | careful | bal-3 | lost | 19 | 86 | 1 | 14.9 | 2 / 0 / 0 | -$3,480k |
| legend-frostbank | careful | bal-4 | handedOver | 31 | 103 | 1 | 4.8 | 1 / 0 / 0 | $1,489k |
| legend-frostbank | greedy | bal-0 | lost | 28 | 77 | 1 | 44.0 | 6 / 0 / 0 | -$3,586k |
| legend-frostbank | greedy | bal-1 | lost | 13 | 62 | 1 | 20.6 | 5 / 0 / 1 | -$2,948k |
| legend-frostbank | greedy | bal-2 | lost | 7 | 60 | 0 | - | 6 / 2 / 0 | -$2,888k |
| legend-frostbank | greedy | bal-3 | lost | 40 | 71 | 3 | 32.4 | 6 / 1 / 0 | -$3,302k |
| legend-frostbank | greedy | bal-4 | lost | 71 | 99 | 3 | 46.4 | 6 / 1 / 0 | -$4,391k |
