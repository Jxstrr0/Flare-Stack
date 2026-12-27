# Balance: super-deep wells

Written by `BALANCE_REGION=superdeep npm run balance`: 6 seeds a template for each driver, the heavy rig with its autodriller and the high-temperature MWD, the well's first contract. Targets from docs/rules/OSSARA.md, section 11.

| Well | Driver | Handed over | Lost returns (wells) | MWD dark (wells) | Kicks, median | Real minutes, median | Profit, median |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ossara-09 | Careful, water-based mud | 6 of 6 | 1 | 0 | 1.5 | 33 | $1,031k |
| ossara-09 | Careful, oil-based mud | 6 of 6 | 2 | 0 | 1.5 | 31 | $1,029k |
| ossara-09 | Greedy, water-based mud | 6 of 6 | 5 | 0 | 5 | 68 | $856k |
| ossara-10 | Careful, water-based mud | 6 of 6 | 1 | 0 | 1.5 | 40 | $1,064k |
| ossara-10 | Careful, oil-based mud | 6 of 6 | 3 | 0 | 2 | 44 | $1,057k |
| ossara-10 | Greedy, water-based mud | 4 of 6 | 4 | 0 | 4 | 54 | $883k |
| ossara-11 | Careful, water-based mud | 6 of 6 | 3 | 0 | 1.5 | 40 | $1,105k |
| ossara-11 | Careful, oil-based mud | 6 of 6 | 2 | 0 | 2 | 43 | $1,105k |
| ossara-11 | Greedy, water-based mud | 5 of 6 | 4 | 0 | 4 | 54 | $751k |
| ossara-12 | Careful, water-based mud | 6 of 6 | 2 | 6 | 2.5 | 51 | $1,140k |
| ossara-12 | Careful, oil-based mud | 6 of 6 | 1 | 6 | 2 | 39 | $1,146k |
| ossara-12 | Greedy, water-based mud | 4 of 6 | 2 | 5 | 3.5 | 44 | $1,175k |

## Every run

| Well | Driver | Outcome | Real min | Rig hours | Par hours | Kicks | Lost, bbl | MWD dark | Profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ossara-09~bal-0 | Careful, water-based mud | handedOver | 36 | 172 | 153 | 2 | 0 | no | $1,033k |
| ossara-09~bal-1 | Careful, water-based mud | handedOver | 23 | 147 | 150 | 0 | 0 | no | $1,032k |
| ossara-09~bal-2 | Careful, water-based mud | handedOver | 32 | 165 | 151 | 2 | 6 | no | $1,022k |
| ossara-09~bal-3 | Careful, water-based mud | handedOver | 30 | 159 | 149 | 1 | 0 | no | $1,005k |
| ossara-09~bal-4 | Careful, water-based mud | handedOver | 34 | 166 | 153 | 1 | 0 | no | $1,030k |
| ossara-09~bal-5 | Careful, water-based mud | handedOver | 34 | 170 | 153 | 2 | 0 | no | $1,032k |
| ossara-10~bal-0 | Careful, water-based mud | handedOver | 41 | 181 | 160 | 1 | 0 | no | $1,078k |
| ossara-10~bal-1 | Careful, water-based mud | handedOver | 42 | 186 | 156 | 2 | 0 | no | $1,051k |
| ossara-10~bal-2 | Careful, water-based mud | handedOver | 36 | 178 | 159 | 2 | 0 | no | $1,073k |
| ossara-10~bal-3 | Careful, water-based mud | handedOver | 32 | 161 | 158 | 1 | 0 | no | $1,065k |
| ossara-10~bal-4 | Careful, water-based mud | handedOver | 86 | 246 | 159 | 5 | 308 | no | $717k |
| ossara-10~bal-5 | Careful, water-based mud | handedOver | 39 | 159 | 157 | 1 | 0 | no | $1,063k |
| ossara-11~bal-0 | Careful, water-based mud | handedOver | 62 | 212 | 165 | 2 | 96 | no | $742k |
| ossara-11~bal-1 | Careful, water-based mud | handedOver | 38 | 185 | 164 | 1 | 0 | no | $1,105k |
| ossara-11~bal-2 | Careful, water-based mud | handedOver | 51 | 200 | 165 | 2 | 12 | no | $1,112k |
| ossara-11~bal-3 | Careful, water-based mud | handedOver | 31 | 170 | 164 | 1 | 0 | no | $1,106k |
| ossara-11~bal-4 | Careful, water-based mud | handedOver | 41 | 184 | 163 | 2 | 0 | no | $1,103k |
| ossara-11~bal-5 | Careful, water-based mud | handedOver | 28 | 173 | 167 | 1 | 15 | no | $1,127k |
| ossara-12~bal-0 | Careful, water-based mud | handedOver | 48 | 218 | 170 | 3 | 12 | yes | $766k |
| ossara-12~bal-1 | Careful, water-based mud | handedOver | 58 | 230 | 170 | 3 | 0 | yes | $765k |
| ossara-12~bal-2 | Careful, water-based mud | handedOver | 32 | 183 | 169 | 1 | 0 | yes | $1,142k |
| ossara-12~bal-3 | Careful, water-based mud | handedOver | 59 | 210 | 169 | 2 | 37 | yes | $1,139k |
| ossara-12~bal-4 | Careful, water-based mud | handedOver | 33 | 175 | 172 | 1 | 0 | yes | $1,159k |
| ossara-12~bal-5 | Careful, water-based mud | handedOver | 55 | 215 | 170 | 3 | 0 | yes | $1,150k |
| ossara-09~bal-0 | Careful, oil-based mud | handedOver | 34 | 173 | 153 | 2 | 50 | no | $1,033k |
| ossara-09~bal-1 | Careful, oil-based mud | handedOver | 22 | 147 | 150 | 0 | 0 | no | $1,028k |
| ossara-09~bal-2 | Careful, oil-based mud | handedOver | 31 | 166 | 151 | 2 | 65 | no | $1,022k |
| ossara-09~bal-3 | Careful, oil-based mud | handedOver | 26 | 153 | 149 | 1 | 0 | no | $1,005k |
| ossara-09~bal-4 | Careful, oil-based mud | handedOver | 32 | 166 | 153 | 1 | 0 | no | $1,030k |
| ossara-09~bal-5 | Careful, oil-based mud | handedOver | 33 | 177 | 153 | 3 | 0 | no | $1,032k |
| ossara-10~bal-0 | Careful, oil-based mud | handedOver | 43 | 189 | 160 | 2 | 0 | no | $1,078k |
| ossara-10~bal-1 | Careful, oil-based mud | handedOver | 45 | 193 | 156 | 2 | 6 | no | $1,051k |
| ossara-10~bal-2 | Careful, oil-based mud | handedOver | 51 | 210 | 159 | 3 | 5 | no | $715k |
| ossara-10~bal-3 | Careful, oil-based mud | handedOver | 30 | 160 | 158 | 1 | 0 | no | $1,065k |
| ossara-10~bal-4 | Careful, oil-based mud | handedOver | 80 | 238 | 159 | 5 | 304 | no | $717k |
| ossara-10~bal-5 | Careful, oil-based mud | handedOver | 36 | 159 | 157 | 1 | 0 | no | $1,063k |
| ossara-11~bal-0 | Careful, oil-based mud | handedOver | 49 | 196 | 165 | 2 | 435 | no | $1,114k |
| ossara-11~bal-1 | Careful, oil-based mud | handedOver | 48 | 203 | 164 | 2 | 11 | no | $1,105k |
| ossara-11~bal-2 | Careful, oil-based mud | handedOver | 57 | 214 | 165 | 3 | 0 | no | $742k |
| ossara-11~bal-3 | Careful, oil-based mud | handedOver | 28 | 171 | 164 | 1 | 0 | no | $1,106k |
| ossara-11~bal-4 | Careful, oil-based mud | handedOver | 37 | 184 | 163 | 2 | 0 | no | $1,103k |
| ossara-11~bal-5 | Careful, oil-based mud | handedOver | 22 | 164 | 167 | 0 | 0 | no | $1,148k |
| ossara-12~bal-0 | Careful, oil-based mud | handedOver | 33 | 200 | 170 | 2 | 0 | yes | $1,149k |
| ossara-12~bal-1 | Careful, oil-based mud | handedOver | 62 | 247 | 170 | 4 | 8 | yes | $765k |
| ossara-12~bal-2 | Careful, oil-based mud | handedOver | 30 | 184 | 169 | 1 | 0 | yes | $1,142k |
| ossara-12~bal-3 | Careful, oil-based mud | handedOver | 51 | 210 | 169 | 2 | 0 | yes | $1,139k |
| ossara-12~bal-4 | Careful, oil-based mud | handedOver | 29 | 175 | 172 | 1 | 0 | yes | $1,159k |
| ossara-12~bal-5 | Careful, oil-based mud | handedOver | 45 | 210 | 170 | 3 | 0 | yes | $1,150k |
| ossara-09~bal-0 | Greedy, water-based mud | handedOver | 78 | 212 | 153 | 6 | 72 | no | $689k |
| ossara-09~bal-1 | Greedy, water-based mud | handedOver | 67 | 136 | 150 | 3 | 0 | no | $1,103k |
| ossara-09~bal-2 | Greedy, water-based mud | handedOver | 56 | 177 | 151 | 5 | 36 | no | $1,022k |
| ossara-09~bal-3 | Greedy, water-based mud | handedOver | 79 | 210 | 149 | 6 | 3 | no | $670k |
| ossara-09~bal-4 | Greedy, water-based mud | handedOver | 69 | 203 | 153 | 5 | 64 | no | $687k |
| ossara-09~bal-5 | Greedy, water-based mud | handedOver | 40 | 152 | 153 | 3 | 114 | no | $1,039k |
| ossara-10~bal-0 | Greedy, water-based mud | lost | 52 | 104 | 160 | 1 | 0 | no | -$333k |
| ossara-10~bal-1 | Greedy, water-based mud | handedOver | 53 | 179 | 156 | 4 | 0 | no | $1,051k |
| ossara-10~bal-2 | Greedy, water-based mud | handedOver | 77 | 211 | 159 | 5 | 31 | no | $715k |
| ossara-10~bal-3 | Greedy, water-based mud | handedOver | 54 | 165 | 158 | 4 | 2 | no | $1,065k |
| ossara-10~bal-4 | Greedy, water-based mud | lost | 49 | 153 | 159 | 4 | 15 | no | -$110k |
| ossara-10~bal-5 | Greedy, water-based mud | handedOver | 73 | 209 | 157 | 5 | 111 | no | $709k |
| ossara-11~bal-0 | Greedy, water-based mud | handedOver | 58 | 189 | 165 | 4 | 491 | no | $1,114k |
| ossara-11~bal-1 | Greedy, water-based mud | handedOver | 50 | 172 | 164 | 3 | 55 | no | $1,105k |
| ossara-11~bal-2 | Greedy, water-based mud | handedOver | 90 | 233 | 165 | 5 | 155 | no | $742k |
| ossara-11~bal-3 | Greedy, water-based mud | handedOver | 110 | 222 | 164 | 5 | 1 | no | $737k |
| ossara-11~bal-4 | Greedy, water-based mud | lost | 32 | 138 | 163 | 3 | 0 | no | -$179k |
| ossara-11~bal-5 | Greedy, water-based mud | handedOver | 45 | 177 | 167 | 4 | 0 | no | $751k |
| ossara-12~bal-0 | Greedy, water-based mud | handedOver | 36 | 161 | 170 | 3 | 0 | yes | $1,212k |
| ossara-12~bal-1 | Greedy, water-based mud | handedOver | 69 | 213 | 170 | 5 | 25 | yes | $1,147k |
| ossara-12~bal-2 | Greedy, water-based mud | lost | 40 | 167 | 169 | 4 | 0 | yes | -$46k |
| ossara-12~bal-3 | Greedy, water-based mud | handedOver | 47 | 161 | 169 | 2 | 1 | yes | $1,191k |
| ossara-12~bal-4 | Greedy, water-based mud | handedOver | 79 | 183 | 172 | 5 | 140 | yes | $1,159k |
| ossara-12~bal-5 | Greedy, water-based mud | lost | 15 | 66 | 170 | 2 | 0 | no | -$501k |
