# Balance: super-deep wells

Written by `BALANCE_REGION=superdeep npm run balance`: 6 seeds a template for each driver, the heavy rig with its autodriller and the high-temperature MWD, the well's first contract. Targets from docs/rules/OSSARA.md, section 11.

| Well | Driver | Handed over | Lost returns (wells) | MWD dark (wells) | Kicks, median | Real minutes, median | Profit, median |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ossara-09 | Careful, water-based mud | 6 of 6 | 2 | 0 | 1.5 | 34 | $1,026k |
| ossara-09 | Careful, oil-based mud | 6 of 6 | 2 | 0 | 1.5 | 32 | $1,029k |
| ossara-09 | Greedy, water-based mud | 4 of 6 | 4 | 0 | 4 | 57 | $1,050k |
| ossara-10 | Careful, water-based mud | 6 of 6 | 1 | 0 | 1.5 | 40 | $1,064k |
| ossara-10 | Careful, oil-based mud | 6 of 6 | 2 | 0 | 2 | 44 | $1,057k |
| ossara-10 | Greedy, water-based mud | 4 of 6 | 4 | 0 | 4.5 | 56 | $883k |
| ossara-11 | Careful, water-based mud | 6 of 6 | 3 | 0 | 1.5 | 40 | $1,105k |
| ossara-11 | Careful, oil-based mud | 6 of 6 | 2 | 0 | 2 | 42 | $1,105k |
| ossara-11 | Greedy, water-based mud | 6 of 6 | 4 | 0 | 4 | 71 | $1,105k |
| ossara-12 | Careful, water-based mud | 6 of 6 | 1 | 6 | 2.5 | 52 | $1,140k |
| ossara-12 | Careful, oil-based mud | 6 of 6 | 1 | 6 | 2.5 | 46 | $1,140k |
| ossara-12 | Greedy, water-based mud | 3 of 6 | 2 | 5 | 3 | 44 | $1,159k |

## Every run

| Well | Driver | Outcome | Real min | Rig hours | Par hours | Kicks | Lost, bbl | MWD dark | Profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ossara-09~bal-0 | Careful, water-based mud | handedOver | 63 | 210 | 153 | 4 | 21 | no | $689k |
| ossara-09~bal-1 | Careful, water-based mud | handedOver | 23 | 147 | 150 | 0 | 0 | no | $1,032k |
| ossara-09~bal-2 | Careful, water-based mud | handedOver | 42 | 179 | 151 | 3 | 6 | no | $1,022k |
| ossara-09~bal-3 | Careful, water-based mud | handedOver | 30 | 159 | 149 | 1 | 0 | no | $1,005k |
| ossara-09~bal-4 | Careful, water-based mud | handedOver | 34 | 166 | 153 | 1 | 0 | no | $1,030k |
| ossara-09~bal-5 | Careful, water-based mud | handedOver | 34 | 171 | 153 | 2 | 0 | no | $1,032k |
| ossara-10~bal-0 | Careful, water-based mud | handedOver | 41 | 181 | 160 | 1 | 0 | no | $1,078k |
| ossara-10~bal-1 | Careful, water-based mud | handedOver | 42 | 186 | 156 | 2 | 0 | no | $1,051k |
| ossara-10~bal-2 | Careful, water-based mud | handedOver | 36 | 178 | 159 | 2 | 0 | no | $1,073k |
| ossara-10~bal-3 | Careful, water-based mud | handedOver | 32 | 161 | 158 | 1 | 0 | no | $1,065k |
| ossara-10~bal-4 | Careful, water-based mud | handedOver | 74 | 231 | 159 | 5 | 335 | no | $717k |
| ossara-10~bal-5 | Careful, water-based mud | handedOver | 39 | 159 | 157 | 1 | 0 | no | $1,063k |
| ossara-11~bal-0 | Careful, water-based mud | handedOver | 62 | 212 | 165 | 2 | 96 | no | $742k |
| ossara-11~bal-1 | Careful, water-based mud | handedOver | 38 | 185 | 164 | 1 | 0 | no | $1,105k |
| ossara-11~bal-2 | Careful, water-based mud | handedOver | 51 | 200 | 165 | 2 | 12 | no | $1,112k |
| ossara-11~bal-3 | Careful, water-based mud | handedOver | 31 | 170 | 164 | 1 | 0 | no | $1,106k |
| ossara-11~bal-4 | Careful, water-based mud | handedOver | 41 | 184 | 163 | 2 | 0 | no | $1,103k |
| ossara-11~bal-5 | Careful, water-based mud | handedOver | 31 | 176 | 167 | 1 | 15 | no | $1,127k |
| ossara-12~bal-0 | Careful, water-based mud | handedOver | 55 | 227 | 170 | 3 | 0 | yes | $766k |
| ossara-12~bal-1 | Careful, water-based mud | handedOver | 58 | 230 | 170 | 3 | 0 | yes | $765k |
| ossara-12~bal-2 | Careful, water-based mud | handedOver | 32 | 183 | 169 | 1 | 0 | yes | $1,142k |
| ossara-12~bal-3 | Careful, water-based mud | handedOver | 59 | 210 | 169 | 2 | 37 | yes | $1,139k |
| ossara-12~bal-4 | Careful, water-based mud | handedOver | 33 | 176 | 172 | 1 | 0 | yes | $1,159k |
| ossara-12~bal-5 | Careful, water-based mud | handedOver | 49 | 210 | 170 | 3 | 0 | yes | $1,150k |
| ossara-09~bal-0 | Careful, oil-based mud | handedOver | 36 | 176 | 153 | 2 | 50 | no | $1,033k |
| ossara-09~bal-1 | Careful, oil-based mud | handedOver | 22 | 147 | 150 | 0 | 0 | no | $1,028k |
| ossara-09~bal-2 | Careful, oil-based mud | handedOver | 35 | 171 | 151 | 2 | 65 | no | $1,022k |
| ossara-09~bal-3 | Careful, oil-based mud | handedOver | 26 | 153 | 149 | 1 | 0 | no | $1,005k |
| ossara-09~bal-4 | Careful, oil-based mud | handedOver | 32 | 166 | 153 | 1 | 0 | no | $1,030k |
| ossara-09~bal-5 | Careful, oil-based mud | handedOver | 32 | 171 | 153 | 2 | 0 | no | $1,032k |
| ossara-10~bal-0 | Careful, oil-based mud | handedOver | 43 | 189 | 160 | 2 | 0 | no | $1,078k |
| ossara-10~bal-1 | Careful, oil-based mud | handedOver | 45 | 193 | 156 | 2 | 5 | no | $1,051k |
| ossara-10~bal-2 | Careful, oil-based mud | handedOver | 45 | 202 | 159 | 3 | 0 | no | $715k |
| ossara-10~bal-3 | Careful, oil-based mud | handedOver | 30 | 160 | 158 | 1 | 0 | no | $1,065k |
| ossara-10~bal-4 | Careful, oil-based mud | handedOver | 70 | 222 | 159 | 5 | 143 | no | $717k |
| ossara-10~bal-5 | Careful, oil-based mud | handedOver | 35 | 160 | 157 | 1 | 0 | no | $1,063k |
| ossara-11~bal-0 | Careful, oil-based mud | handedOver | 49 | 196 | 165 | 2 | 435 | no | $1,114k |
| ossara-11~bal-1 | Careful, oil-based mud | handedOver | 48 | 203 | 164 | 2 | 11 | no | $1,105k |
| ossara-11~bal-2 | Careful, oil-based mud | handedOver | 57 | 214 | 165 | 3 | 0 | no | $742k |
| ossara-11~bal-3 | Careful, oil-based mud | handedOver | 36 | 182 | 164 | 2 | 0 | no | $1,106k |
| ossara-11~bal-4 | Careful, oil-based mud | handedOver | 37 | 184 | 163 | 2 | 0 | no | $1,103k |
| ossara-11~bal-5 | Careful, oil-based mud | handedOver | 22 | 164 | 167 | 0 | 0 | no | $1,148k |
| ossara-12~bal-0 | Careful, oil-based mud | handedOver | 48 | 236 | 170 | 4 | 0 | yes | $766k |
| ossara-12~bal-1 | Careful, oil-based mud | handedOver | 79 | 289 | 170 | 5 | 2 | yes | $765k |
| ossara-12~bal-2 | Careful, oil-based mud | handedOver | 30 | 184 | 169 | 1 | 0 | yes | $1,142k |
| ossara-12~bal-3 | Careful, oil-based mud | handedOver | 51 | 210 | 169 | 2 | 0 | yes | $1,139k |
| ossara-12~bal-4 | Careful, oil-based mud | handedOver | 29 | 176 | 172 | 1 | 0 | yes | $1,159k |
| ossara-12~bal-5 | Careful, oil-based mud | handedOver | 44 | 210 | 170 | 3 | 0 | yes | $1,150k |
| ossara-09~bal-0 | Greedy, water-based mud | lost | 13 | 58 | 153 | 2 | 0 | no | -$540k |
| ossara-09~bal-1 | Greedy, water-based mud | handedOver | 67 | 136 | 150 | 3 | 0 | no | $1,103k |
| ossara-09~bal-2 | Greedy, water-based mud | handedOver | 64 | 184 | 151 | 5 | 275 | no | $1,022k |
| ossara-09~bal-3 | Greedy, water-based mud | lost | 51 | 164 | 149 | 6 | 2 | no | -$130k |
| ossara-09~bal-4 | Greedy, water-based mud | handedOver | 70 | 204 | 153 | 5 | 123 | no | $687k |
| ossara-09~bal-5 | Greedy, water-based mud | handedOver | 39 | 146 | 153 | 3 | 87 | no | $1,077k |
| ossara-10~bal-0 | Greedy, water-based mud | lost | 52 | 104 | 160 | 1 | 0 | no | -$333k |
| ossara-10~bal-1 | Greedy, water-based mud | handedOver | 41 | 171 | 156 | 4 | 0 | no | $1,051k |
| ossara-10~bal-2 | Greedy, water-based mud | handedOver | 96 | 236 | 159 | 6 | 263 | no | $715k |
| ossara-10~bal-3 | Greedy, water-based mud | handedOver | 77 | 217 | 158 | 9 | 1 | no | $710k |
| ossara-10~bal-4 | Greedy, water-based mud | lost | 40 | 141 | 159 | 4 | 27 | no | -$166k |
| ossara-10~bal-5 | Greedy, water-based mud | handedOver | 59 | 193 | 157 | 5 | 170 | no | $1,063k |
| ossara-11~bal-0 | Greedy, water-based mud | handedOver | 94 | 183 | 165 | 5 | 423 | no | $1,114k |
| ossara-11~bal-1 | Greedy, water-based mud | handedOver | 50 | 172 | 164 | 3 | 55 | no | $1,105k |
| ossara-11~bal-2 | Greedy, water-based mud | handedOver | 72 | 199 | 165 | 4 | 155 | no | $1,112k |
| ossara-11~bal-3 | Greedy, water-based mud | handedOver | 94 | 188 | 164 | 4 | 1 | no | $1,106k |
| ossara-11~bal-4 | Greedy, water-based mud | handedOver | 49 | 175 | 163 | 4 | 0 | no | $1,103k |
| ossara-11~bal-5 | Greedy, water-based mud | handedOver | 70 | 140 | 167 | 2 | 0 | no | $631k |
| ossara-12~bal-0 | Greedy, water-based mud | lost | 16 | 122 | 170 | 2 | 0 | yes | -$251k |
| ossara-12~bal-1 | Greedy, water-based mud | handedOver | 73 | 222 | 170 | 5 | 6 | yes | $765k |
| ossara-12~bal-2 | Greedy, water-based mud | lost | 40 | 167 | 169 | 4 | 0 | yes | -$46k |
| ossara-12~bal-3 | Greedy, water-based mud | handedOver | 47 | 161 | 169 | 2 | 1 | yes | $1,191k |
| ossara-12~bal-4 | Greedy, water-based mud | handedOver | 86 | 193 | 172 | 5 | 169 | yes | $1,159k |
| ossara-12~bal-5 | Greedy, water-based mud | lost | 15 | 67 | 170 | 2 | 0 | no | -$499k |
