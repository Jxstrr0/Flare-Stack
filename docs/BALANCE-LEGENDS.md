# Balance: legend wells

Written by `BALANCE_REGION=legends npm run balance`: 5 seeds a driver, turnkey, the region's usual kit (Old Nine on the bare single). Targets from docs/rules/LEGENDS.md, section 7.

"Pays" is the careful driver's median turnkey profit with the legend fee (x1.5, priced into the plan), against the region's hardest regular well on the same seeds and contract.

| Well | Careful handed over (target 3 of 5 or better) | Greedy handed over (target under 1 in 5) | Careful real minutes, median (target 30 to 50) | Pays, legend vs normal (target 2x or more) |
| --- | --- | --- | --- | --- |
| legend-esker | 5 of 5 | 2 of 5 | 45 | $254k vs $16k |
| legend-coldspring | 5 of 5 | 5 of 5 | 49 | $1,376k vs $181k |
| legend-fireweed | 5 of 5 | 5 of 5 | 38 | $513k vs -$518k |
| legend-ossara | 4 of 5 | 4 of 5 | 50 | $1,640k vs $709k |
| legend-greybanks | 5 of 5 | 5 of 5 | 45 | $8,560k vs $2,467k |
| legend-frostbank | 5 of 5 | 4 of 5 | 38 | $1,799k vs $727k |

## Every run

| Well | Driver | Seed | Outcome | Real min | Rig hours | Kicks | Biggest kick, bbl | Near miss / recordable / lost time | Profit, legend fee included |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| legend-esker | careful | bal-0 | handedOver | 46 | 44 | 2 | 9.6 | 1 / 0 / 0 | $256k |
| legend-esker | careful | bal-1 | handedOver | 45 | 46 | 2 | 4.9 | 2 / 0 / 0 | $246k |
| legend-esker | careful | bal-2 | handedOver | 22 | 39 | 1 | 3.4 | 1 / 0 / 0 | $282k |
| legend-esker | careful | bal-3 | handedOver | 77 | 60 | 3 | 21.5 | 3 / 0 / 0 | $173k |
| legend-esker | careful | bal-4 | handedOver | 44 | 44 | 2 | 6.4 | 0 / 0 / 0 | $254k |
| legend-esker | greedy | bal-0 | lost | 41 | 34 | 2 | 12.9 | 1 / 0 / 0 | -$397k |
| legend-esker | greedy | bal-1 | lost | 9 | 31 | 0 | - | 3 / 0 / 0 | -$384k |
| legend-esker | greedy | bal-2 | handedOver | 41 | 42 | 2 | 13.7 | 1 / 0 / 0 | $264k |
| legend-esker | greedy | bal-3 | handedOver | 110 | 56 | 4 | 13.9 | 2 / 1 / 0 | $190k |
| legend-esker | greedy | bal-4 | lost | 42 | 42 | 3 | 13.0 | 1 / 0 / 0 | -$437k |
| legend-coldspring | careful | bal-0 | handedOver | 61 | 191 | 3 | 3.0 | 2 / 0 / 1 | $1,187k |
| legend-coldspring | careful | bal-1 | handedOver | 41 | 164 | 2 | 2.7 | 1 / 1 / 0 | $1,511k |
| legend-coldspring | careful | bal-2 | handedOver | 73 | 199 | 4 | 3.0 | 8 / 1 / 0 | $1,087k |
| legend-coldspring | careful | bal-3 | handedOver | 49 | 175 | 3 | 2.6 | 3 / 1 / 1 | $1,376k |
| legend-coldspring | careful | bal-4 | handedOver | 46 | 169 | 2 | 2.6 | 2 / 0 / 0 | $1,454k |
| legend-coldspring | greedy | bal-0 | handedOver | 101 | 224 | 4 | 11.1 | 9 / 0 / 1 | $779k |
| legend-coldspring | greedy | bal-1 | handedOver | 52 | 173 | 3 | 10.1 | 1 / 2 / 0 | $1,398k |
| legend-coldspring | greedy | bal-2 | handedOver | 63 | 188 | 4 | 12.3 | 10 / 0 / 0 | $1,209k |
| legend-coldspring | greedy | bal-3 | handedOver | 70 | 203 | 6 | 9.4 | 8 / 2 / 1 | $1,020k |
| legend-coldspring | greedy | bal-4 | handedOver | 54 | 171 | 3 | 10.1 | 5 / 1 / 0 | $1,422k |
| legend-fireweed | careful | bal-0 | handedOver | 40 | 199 | 0 | - | 3 / 0 / 0 | -$686k |
| legend-fireweed | careful | bal-1 | handedOver | 30 | 69 | 0 | - | 1 / 1 / 0 | $1,149k |
| legend-fireweed | careful | bal-2 | handedOver | 38 | 119 | 0 | - | 0 / 0 / 0 | $513k |
| legend-fireweed | careful | bal-3 | handedOver | 44 | 216 | 0 | - | 3 / 0 / 0 | -$730k |
| legend-fireweed | careful | bal-4 | handedOver | 30 | 70 | 0 | - | 2 / 2 / 0 | $1,147k |
| legend-fireweed | greedy | bal-0 | handedOver | 11 | 61 | 0 | - | 5 / 1 / 0 | $1,256k |
| legend-fireweed | greedy | bal-1 | handedOver | 14 | 61 | 0 | - | 3 / 1 / 0 | $1,250k |
| legend-fireweed | greedy | bal-2 | handedOver | 11 | 61 | 0 | - | 1 / 0 / 0 | $1,252k |
| legend-fireweed | greedy | bal-3 | handedOver | 12 | 61 | 0 | - | 6 / 0 / 0 | $1,255k |
| legend-fireweed | greedy | bal-4 | handedOver | 20 | 65 | 1 | 1.7 | 5 / 2 / 0 | $1,206k |
| legend-ossara | careful | bal-0 | handedOver | 48 | 126 | 2 | 4.0 | 3 / 1 / 0 | $1,656k |
| legend-ossara | careful | bal-1 | handedOver | 54 | 133 | 2 | 3.9 | 5 / 2 / 0 | $1,539k |
| legend-ossara | careful | bal-2 | handedOver | 50 | 126 | 2 | 5.5 | 3 / 1 / 0 | $1,624k |
| legend-ossara | careful | bal-3 | lost | 63 | 135 | 4 | 5.0 | 3 / 0 / 0 | -$3,715k |
| legend-ossara | careful | bal-4 | handedOver | 49 | 124 | 2 | 23.4 | 1 / 0 / 0 | $1,669k |
| legend-ossara | greedy | bal-0 | handedOver | 54 | 136 | 3 | 11.7 | 8 / 1 / 0 | $1,476k |
| legend-ossara | greedy | bal-1 | handedOver | 47 | 129 | 2 | 12.0 | 9 / 2 / 1 | $1,610k |
| legend-ossara | greedy | bal-2 | handedOver | 48 | 124 | 2 | 13.0 | 3 / 2 / 0 | $1,690k |
| legend-ossara | greedy | bal-3 | lost | 57 | 131 | 4 | 13.4 | 8 / 0 / 0 | -$3,636k |
| legend-ossara | greedy | bal-4 | handedOver | 60 | 139 | 3 | 138.9 | 4 / 0 / 0 | $1,393k |
| legend-greybanks | careful | bal-0 | handedOver | 45 | 202 | 3 | 3.4 | 4 / 0 / 0 | $7,762k |
| legend-greybanks | careful | bal-1 | handedOver | 46 | 212 | 3 | 3.4 | 5 / 0 / 0 | $6,443k |
| legend-greybanks | careful | bal-2 | handedOver | 37 | 196 | 3 | 6.2 | 5 / 0 / 0 | $8,560k |
| legend-greybanks | careful | bal-3 | handedOver | 46 | 188 | 3 | 5.8 | 1 / 0 / 0 | $9,658k |
| legend-greybanks | careful | bal-4 | handedOver | 29 | 166 | 2 | 3.4 | 6 / 1 / 0 | $12,485k |
| legend-greybanks | greedy | bal-0 | handedOver | 58 | 214 | 4 | 12.5 | 6 / 0 / 0 | $6,216k |
| legend-greybanks | greedy | bal-1 | handedOver | 50 | 207 | 3 | 12.4 | 7 / 2 / 0 | $7,044k |
| legend-greybanks | greedy | bal-2 | handedOver | 59 | 205 | 4 | 12.7 | 12 / 0 / 0 | $7,284k |
| legend-greybanks | greedy | bal-3 | handedOver | 58 | 193 | 4 | 12.8 | 8 / 0 / 0 | $8,895k |
| legend-greybanks | greedy | bal-4 | handedOver | 43 | 178 | 3 | 13.1 | 9 / 1 / 0 | $10,893k |
| legend-frostbank | careful | bal-0 | handedOver | 34 | 112 | 1 | 8.0 | 6 / 0 / 0 | $1,870k |
| legend-frostbank | careful | bal-1 | handedOver | 38 | 116 | 1 | 19.1 | 4 / 0 / 1 | $1,799k |
| legend-frostbank | careful | bal-2 | handedOver | 35 | 112 | 1 | 4.5 | 5 / 2 / 0 | $1,871k |
| legend-frostbank | careful | bal-3 | handedOver | 53 | 123 | 2 | 26.7 | 6 / 0 / 0 | $1,226k |
| legend-frostbank | careful | bal-4 | handedOver | 38 | 117 | 2 | 8.2 | 5 / 0 / 0 | $1,706k |
| legend-frostbank | greedy | bal-0 | handedOver | 35 | 110 | 1 | 25.3 | 9 / 1 / 0 | $1,932k |
| legend-frostbank | greedy | bal-1 | handedOver | 54 | 127 | 2 | 66.4 | 9 / 0 / 1 | $1,288k |
| legend-frostbank | greedy | bal-2 | handedOver | 43 | 116 | 2 | 35.1 | 8 / 4 / 0 | $1,717k |
| legend-frostbank | greedy | bal-3 | lost | 57 | 125 | 2 | 51.3 | 11 / 3 / 0 | -$4,936k |
| legend-frostbank | greedy | bal-4 | handedOver | 68 | 135 | 3 | 22.1 | 8 / 1 / 0 | $913k |
