# Balance: legend wells

Written by `BALANCE_REGION=legends npm run balance`: 5 seeds a driver, turnkey, the region's usual kit (Old Nine on the bare single). Targets from docs/rules/LEGENDS.md, section 7.

"Pays" is the careful driver's median turnkey profit with the legend fee (x1.5), against the region's hardest regular well on the same seeds and contract.

| Well | Careful handed over (target 3 of 5 or better) | Greedy handed over (target under 1 in 5) | Careful real minutes, median (target 30 to 50) | Pays, legend vs normal (target 2x or more) |
| --- | --- | --- | --- | --- |
| legend-esker | 5 of 5 | 2 of 5 | 45 | $254k vs $16k |
| legend-coldspring | 5 of 5 | 5 of 5 | 49 | $1,376k vs $181k |
| legend-fireweed | 5 of 5 | 5 of 5 | 38 | $513k vs -$518k |
| legend-ossara | 4 of 5 | 4 of 5 | 55 | $1,640k vs $709k |

## Every run

| Well | Driver | Seed | Outcome | Real min | Rig hours | Kicks | Biggest kick, bbl | Near miss / recordable / lost time | Profit before the legend fee |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| legend-esker | careful | bal-0 | handedOver | 46 | 44 | 2 | 9.6 | 1 / 0 / 0 | $46k |
| legend-esker | careful | bal-1 | handedOver | 45 | 46 | 2 | 4.9 | 2 / 0 / 0 | $35k |
| legend-esker | careful | bal-2 | handedOver | 22 | 39 | 1 | 3.4 | 1 / 0 / 0 | $72k |
| legend-esker | careful | bal-3 | handedOver | 77 | 60 | 3 | 21.5 | 3 / 0 / 0 | -$37k |
| legend-esker | careful | bal-4 | handedOver | 44 | 44 | 2 | 6.4 | 0 / 0 / 0 | $44k |
| legend-esker | greedy | bal-0 | lost | 41 | 34 | 2 | 12.9 | 1 / 0 / 0 | -$397k |
| legend-esker | greedy | bal-1 | lost | 9 | 31 | 0 | - | 3 / 0 / 0 | -$384k |
| legend-esker | greedy | bal-2 | handedOver | 41 | 42 | 2 | 13.7 | 1 / 0 / 0 | $54k |
| legend-esker | greedy | bal-3 | handedOver | 110 | 56 | 4 | 13.9 | 2 / 1 / 0 | -$20k |
| legend-esker | greedy | bal-4 | lost | 42 | 42 | 3 | 13.0 | 1 / 0 / 0 | -$437k |
| legend-coldspring | careful | bal-0 | handedOver | 61 | 191 | 3 | 3.0 | 2 / 0 / 1 | -$274k |
| legend-coldspring | careful | bal-1 | handedOver | 41 | 164 | 2 | 2.7 | 1 / 1 / 0 | $51k |
| legend-coldspring | careful | bal-2 | handedOver | 73 | 199 | 4 | 3.0 | 8 / 1 / 0 | -$374k |
| legend-coldspring | careful | bal-3 | handedOver | 49 | 175 | 3 | 2.6 | 3 / 1 / 1 | -$84k |
| legend-coldspring | careful | bal-4 | handedOver | 46 | 169 | 2 | 2.6 | 2 / 0 / 0 | -$6k |
| legend-coldspring | greedy | bal-0 | handedOver | 101 | 224 | 4 | 11.1 | 9 / 0 / 1 | -$681k |
| legend-coldspring | greedy | bal-1 | handedOver | 52 | 173 | 3 | 10.1 | 1 / 2 / 0 | -$63k |
| legend-coldspring | greedy | bal-2 | handedOver | 63 | 188 | 4 | 12.3 | 10 / 0 / 0 | -$251k |
| legend-coldspring | greedy | bal-3 | handedOver | 70 | 203 | 6 | 9.4 | 8 / 2 / 1 | -$441k |
| legend-coldspring | greedy | bal-4 | handedOver | 54 | 171 | 3 | 10.1 | 5 / 1 / 0 | -$38k |
| legend-fireweed | careful | bal-0 | handedOver | 40 | 199 | 0 | - | 3 / 0 / 0 | -$1,441k |
| legend-fireweed | careful | bal-1 | handedOver | 30 | 69 | 0 | - | 1 / 1 / 0 | $395k |
| legend-fireweed | careful | bal-2 | handedOver | 38 | 119 | 0 | - | 0 / 0 / 0 | -$242k |
| legend-fireweed | careful | bal-3 | handedOver | 44 | 216 | 0 | - | 3 / 0 / 0 | -$1,485k |
| legend-fireweed | careful | bal-4 | handedOver | 30 | 70 | 0 | - | 2 / 2 / 0 | $392k |
| legend-fireweed | greedy | bal-0 | handedOver | 11 | 61 | 0 | - | 5 / 1 / 0 | $501k |
| legend-fireweed | greedy | bal-1 | handedOver | 14 | 61 | 0 | - | 3 / 1 / 0 | $496k |
| legend-fireweed | greedy | bal-2 | handedOver | 11 | 61 | 0 | - | 1 / 0 / 0 | $497k |
| legend-fireweed | greedy | bal-3 | handedOver | 12 | 61 | 0 | - | 6 / 0 / 0 | $500k |
| legend-fireweed | greedy | bal-4 | handedOver | 20 | 65 | 1 | 1.7 | 5 / 2 / 0 | $452k |
| legend-ossara | careful | bal-0 | handedOver | 53 | 126 | 2 | 4.0 | 3 / 1 / 0 | $197k |
| legend-ossara | careful | bal-1 | handedOver | 60 | 133 | 2 | 3.9 | 5 / 2 / 0 | $80k |
| legend-ossara | careful | bal-2 | handedOver | 55 | 126 | 2 | 5.5 | 3 / 1 / 0 | $165k |
| legend-ossara | careful | bal-3 | lost | 70 | 135 | 4 | 5.0 | 3 / 0 / 0 | -$3,565k |
| legend-ossara | careful | bal-4 | handedOver | 54 | 124 | 2 | 23.4 | 1 / 0 / 0 | $210k |
| legend-ossara | greedy | bal-0 | handedOver | 61 | 136 | 3 | 11.7 | 8 / 1 / 0 | $17k |
| legend-ossara | greedy | bal-1 | handedOver | 53 | 129 | 2 | 12.0 | 9 / 2 / 1 | $151k |
| legend-ossara | greedy | bal-2 | handedOver | 53 | 124 | 2 | 13.0 | 3 / 2 / 0 | $231k |
| legend-ossara | greedy | bal-3 | lost | 64 | 131 | 4 | 13.4 | 8 / 0 / 0 | -$3,486k |
| legend-ossara | greedy | bal-4 | handedOver | 67 | 139 | 3 | 138.9 | 4 / 0 / 0 | -$66k |
