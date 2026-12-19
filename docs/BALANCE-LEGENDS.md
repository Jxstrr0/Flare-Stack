# Balance: legend wells

Written by `BALANCE_REGION=legends npm run balance`: 5 seeds a driver, turnkey, the region's usual kit (Old Nine on the bare single). Targets from docs/rules/LEGENDS.md, section 7.

"Pays" is the careful driver's median turnkey profit with the legend fee (x1.5, priced into the plan), against the region's hardest regular well on the same seeds and contract.

| Well | Careful handed over (target 3 of 5 or better) | Greedy handed over (target under 1 in 5) | Careful real minutes, median (target 30 to 50) | Pays, legend vs normal (target 2x or more) |
| --- | --- | --- | --- | --- |
| legend-esker | 5 of 5 | 2 of 5 | 45 | $254k vs $16k |
| legend-coldspring | 5 of 5 | 5 of 5 | 49 | $1,376k vs $181k |
| legend-fireweed | 5 of 5 | 5 of 5 | 26 | $1,196k vs $438k |
| legend-ossara | 4 of 5 | 3 of 5 | 50 | $1,640k vs $709k |
| legend-greybanks | 5 of 5 | 5 of 5 | 45 | $8,560k vs $2,467k |
| legend-frostbank | 5 of 5 | 5 of 5 | 38 | $1,799k vs $727k |

## Every run

| Well | Driver | Seed | Outcome | Real min | Rig hours | Kicks | Biggest kick, bbl | Near miss / recordable / lost time | Profit, legend fee included |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| legend-esker | careful | bal-0 | handedOver | 46 | 44 | 2 | 9.6 | 1 / 0 / 0 | $256k |
| legend-esker | careful | bal-1 | handedOver | 45 | 46 | 2 | 4.9 | 2 / 0 / 0 | $246k |
| legend-esker | careful | bal-2 | handedOver | 22 | 39 | 1 | 3.4 | 1 / 0 / 0 | $282k |
| legend-esker | careful | bal-3 | handedOver | 77 | 60 | 3 | 21.5 | 3 / 0 / 0 | $173k |
| legend-esker | careful | bal-4 | handedOver | 44 | 44 | 2 | 6.4 | 0 / 0 / 0 | $254k |
| legend-esker | greedy | bal-0 | lost | 41 | 34 | 2 | 12.9 | 1 / 0 / 0 | -$397k |
| legend-esker | greedy | bal-1 | lost | 7 | 31 | 0 | - | 3 / 0 / 0 | -$384k |
| legend-esker | greedy | bal-2 | lost | 28 | 39 | 1 | 14.1 | 0 / 0 / 0 | -$422k |
| legend-esker | greedy | bal-3 | handedOver | 93 | 51 | 3 | 13.9 | 2 / 1 / 0 | $215k |
| legend-esker | greedy | bal-4 | handedOver | 46 | 44 | 4 | 13.0 | 1 / 0 / 0 | $257k |
| legend-coldspring | careful | bal-0 | handedOver | 61 | 191 | 3 | 3.0 | 2 / 0 / 1 | $1,187k |
| legend-coldspring | careful | bal-1 | handedOver | 41 | 164 | 2 | 2.7 | 1 / 1 / 0 | $1,511k |
| legend-coldspring | careful | bal-2 | handedOver | 73 | 199 | 4 | 3.0 | 8 / 1 / 0 | $1,087k |
| legend-coldspring | careful | bal-3 | handedOver | 49 | 175 | 3 | 2.6 | 3 / 1 / 1 | $1,376k |
| legend-coldspring | careful | bal-4 | handedOver | 46 | 169 | 2 | 2.6 | 2 / 0 / 0 | $1,454k |
| legend-coldspring | greedy | bal-0 | handedOver | 54 | 178 | 3 | 11.0 | 7 / 1 / 1 | $1,331k |
| legend-coldspring | greedy | bal-1 | handedOver | 45 | 173 | 3 | 9.6 | 1 / 3 / 0 | $1,393k |
| legend-coldspring | greedy | bal-2 | handedOver | 51 | 183 | 4 | 12.1 | 10 / 2 / 0 | $1,272k |
| legend-coldspring | greedy | bal-3 | handedOver | 54 | 186 | 5 | 9.5 | 7 / 1 / 1 | $1,232k |
| legend-coldspring | greedy | bal-4 | handedOver | 45 | 176 | 3 | 9.7 | 5 / 0 / 0 | $1,358k |
| legend-fireweed | careful | bal-0 | handedOver | 26 | 65 | 0 | - | 3 / 0 / 0 | $1,197k |
| legend-fireweed | careful | bal-1 | handedOver | 26 | 65 | 0 | - | 1 / 1 / 0 | $1,197k |
| legend-fireweed | careful | bal-2 | handedOver | 27 | 66 | 0 | - | 0 / 0 / 0 | $1,192k |
| legend-fireweed | careful | bal-3 | handedOver | 26 | 65 | 0 | - | 3 / 0 / 0 | $1,196k |
| legend-fireweed | careful | bal-4 | handedOver | 26 | 66 | 0 | - | 2 / 2 / 0 | $1,194k |
| legend-fireweed | greedy | bal-0 | handedOver | 6 | 61 | 0 | - | 5 / 1 / 0 | $1,251k |
| legend-fireweed | greedy | bal-1 | handedOver | 8 | 61 | 0 | - | 3 / 1 / 0 | $1,255k |
| legend-fireweed | greedy | bal-2 | handedOver | 6 | 60 | 0 | - | 1 / 0 / 0 | $1,257k |
| legend-fireweed | greedy | bal-3 | handedOver | 8 | 61 | 0 | - | 6 / 0 / 0 | $1,249k |
| legend-fireweed | greedy | bal-4 | handedOver | 22 | 69 | 1 | 1.4 | 5 / 2 / 0 | $1,155k |
| legend-ossara | careful | bal-0 | handedOver | 48 | 126 | 2 | 4.0 | 3 / 1 / 0 | $1,656k |
| legend-ossara | careful | bal-1 | handedOver | 54 | 133 | 2 | 3.9 | 5 / 2 / 0 | $1,539k |
| legend-ossara | careful | bal-2 | handedOver | 50 | 126 | 2 | 5.5 | 3 / 1 / 0 | $1,624k |
| legend-ossara | careful | bal-3 | lost | 63 | 135 | 4 | 5.0 | 3 / 0 / 0 | -$3,715k |
| legend-ossara | careful | bal-4 | handedOver | 49 | 124 | 2 | 23.4 | 1 / 0 / 0 | $1,669k |
| legend-ossara | greedy | bal-0 | handedOver | 32 | 115 | 2 | 11.0 | 8 / 1 / 0 | $1,861k |
| legend-ossara | greedy | bal-1 | handedOver | 39 | 122 | 2 | 11.3 | 9 / 2 / 1 | $1,732k |
| legend-ossara | greedy | bal-2 | handedOver | 42 | 123 | 2 | 11.6 | 3 / 2 / 0 | $1,710k |
| legend-ossara | greedy | bal-3 | lost | 40 | 111 | 2 | 12.0 | 8 / 0 / 0 | -$3,257k |
| legend-ossara | greedy | bal-4 | lost | 44 | 123 | 2 | 12.4 | 4 / 0 / 0 | -$3,484k |
| legend-greybanks | careful | bal-0 | handedOver | 45 | 202 | 3 | 3.4 | 4 / 0 / 0 | $7,762k |
| legend-greybanks | careful | bal-1 | handedOver | 46 | 212 | 3 | 3.4 | 5 / 0 / 0 | $6,443k |
| legend-greybanks | careful | bal-2 | handedOver | 37 | 196 | 3 | 6.2 | 5 / 0 / 0 | $8,560k |
| legend-greybanks | careful | bal-3 | handedOver | 46 | 188 | 3 | 5.8 | 1 / 0 / 0 | $9,658k |
| legend-greybanks | careful | bal-4 | handedOver | 29 | 166 | 2 | 3.4 | 6 / 1 / 0 | $12,485k |
| legend-greybanks | greedy | bal-0 | handedOver | 51 | 213 | 4 | 12.1 | 6 / 0 / 0 | $6,252k |
| legend-greybanks | greedy | bal-1 | handedOver | 35 | 207 | 3 | 12.7 | 7 / 2 / 0 | $7,153k |
| legend-greybanks | greedy | bal-2 | handedOver | 69 | 237 | 5 | 12.8 | 12 / 0 / 0 | $3,178k |
| legend-greybanks | greedy | bal-3 | handedOver | 38 | 175 | 3 | 12.9 | 8 / 0 / 0 | $11,333k |
| legend-greybanks | greedy | bal-4 | handedOver | 46 | 191 | 4 | 12.5 | 9 / 1 / 0 | $9,219k |
| legend-frostbank | careful | bal-0 | handedOver | 34 | 112 | 1 | 8.0 | 6 / 0 / 0 | $1,870k |
| legend-frostbank | careful | bal-1 | handedOver | 38 | 116 | 1 | 19.1 | 4 / 0 / 1 | $1,799k |
| legend-frostbank | careful | bal-2 | handedOver | 35 | 112 | 1 | 4.5 | 5 / 2 / 0 | $1,871k |
| legend-frostbank | careful | bal-3 | handedOver | 53 | 123 | 2 | 26.7 | 6 / 0 / 0 | $1,226k |
| legend-frostbank | careful | bal-4 | handedOver | 38 | 117 | 2 | 8.2 | 5 / 0 / 0 | $1,706k |
| legend-frostbank | greedy | bal-0 | handedOver | 27 | 110 | 1 | 25.6 | 9 / 1 / 0 | $1,849k |
| legend-frostbank | greedy | bal-1 | handedOver | 64 | 143 | 3 | 66.4 | 10 / 0 / 1 | $727k |
| legend-frostbank | greedy | bal-2 | handedOver | 28 | 110 | 1 | 35.1 | 8 / 4 / 0 | $1,889k |
| legend-frostbank | greedy | bal-3 | handedOver | 49 | 121 | 2 | 40.0 | 11 / 3 / 0 | $1,388k |
| legend-frostbank | greedy | bal-4 | handedOver | 52 | 125 | 3 | 23.2 | 8 / 1 / 0 | $1,333k |
