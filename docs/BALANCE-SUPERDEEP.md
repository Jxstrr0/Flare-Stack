# Balance: super-deep wells

Written by `BALANCE_REGION=superdeep npm run balance`: 6 seeds a template for each driver, the heavy rig with its autodriller and the high-temperature MWD, the well's first contract. Targets from docs/rules/OSSARA.md, section 11.

| Well | Driver | Handed over | Lost returns (wells) | MWD dark (wells) | Kicks, median | Real minutes, median | Profit, median |
| --- | --- | --- | --- | --- | --- | --- | --- |
| ossara-09 | Careful, water-based mud | 6 of 6 | 0 | 0 | 1 | 45 | $912k |
| ossara-09 | Careful, oil-based mud | 6 of 6 | 2 | 0 | 1 | 42 | $915k |
| ossara-09 | Greedy, water-based mud | 5 of 6 | 5 | 0 | 4 | 66 | $908k |
| ossara-10 | Careful, water-based mud | 6 of 6 | 2 | 6 | 1.5 | 62 | $1,076k |
| ossara-10 | Careful, oil-based mud | 6 of 6 | 1 | 6 | 1.5 | 53 | $1,294k |
| ossara-10 | Greedy, water-based mud | 5 of 6 | 4 | 0 | 2.5 | 51 | $1,232k |
| ossara-11 | Careful, water-based mud | 6 of 6 | 1 | 6 | 1 | 65 | $1,610k |
| ossara-11 | Careful, oil-based mud | 6 of 6 | 0 | 6 | 1 | 51 | $1,609k |
| ossara-11 | Greedy, water-based mud | 4 of 6 | 3 | 1 | 2 | 55 | $1,158k |
| ossara-12 | Careful, water-based mud | 6 of 6 | 3 | 6 | 2.5 | 73 | $1,138k |
| ossara-12 | Careful, oil-based mud | 6 of 6 | 2 | 6 | 2.5 | 56 | $1,138k |
| ossara-12 | Greedy, water-based mud | 6 of 6 | 6 | 6 | 3 | 77 | $1,140k |

## Every run

| Well | Driver | Outcome | Real min | Rig hours | Par hours | Kicks | Lost, bbl | MWD dark | Profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| ossara-09~bal-0 | Careful, water-based mud | handedOver | 48 | 228 | 170 | 1 | 0 | no | $918k |
| ossara-09~bal-1 | Careful, water-based mud | handedOver | 38 | 210 | 166 | 0 | 0 | no | $898k |
| ossara-09~bal-2 | Careful, water-based mud | handedOver | 39 | 213 | 168 | 0 | 0 | no | $908k |
| ossara-09~bal-3 | Careful, water-based mud | handedOver | 46 | 223 | 165 | 1 | 0 | no | $893k |
| ossara-09~bal-4 | Careful, water-based mud | handedOver | 70 | 466 | 169 | 1 | 0 | no | $915k |
| ossara-09~bal-5 | Careful, water-based mud | handedOver | 44 | 221 | 170 | 1 | 0 | no | $916k |
| ossara-10~bal-0 | Careful, water-based mud | handedOver | 87 | 258 | 199 | 2 | 9 | yes | $1,077k |
| ossara-10~bal-1 | Careful, water-based mud | handedOver | 60 | 235 | 173 | 1 | 0 | yes | $933k |
| ossara-10~bal-2 | Careful, water-based mud | handedOver | 64 | 252 | 198 | 2 | 0 | yes | $1,071k |
| ossara-10~bal-3 | Careful, water-based mud | handedOver | 47 | 226 | 197 | 1 | 0 | yes | $1,524k |
| ossara-10~bal-4 | Careful, water-based mud | handedOver | 113 | 347 | 199 | 5 | 242 | yes | $1,074k |
| ossara-10~bal-5 | Careful, water-based mud | handedOver | 53 | 225 | 197 | 1 | 0 | yes | $1,517k |
| ossara-11~bal-0 | Careful, water-based mud | handedOver | 69 | 248 | 205 | 1 | 0 | yes | $1,667k |
| ossara-11~bal-1 | Careful, water-based mud | handedOver | 62 | 246 | 204 | 1 | 0 | yes | $1,657k |
| ossara-11~bal-2 | Careful, water-based mud | handedOver | 129 | 311 | 205 | 4 | 17 | yes | $1,108k |
| ossara-11~bal-3 | Careful, water-based mud | handedOver | 48 | 231 | 204 | 0 | 0 | yes | $1,557k |
| ossara-11~bal-4 | Careful, water-based mud | handedOver | 68 | 253 | 204 | 2 | 0 | yes | $1,667k |
| ossara-11~bal-5 | Careful, water-based mud | handedOver | 43 | 232 | 207 | 0 | 0 | yes | $1,564k |
| ossara-12~bal-0 | Careful, water-based mud | handedOver | 71 | 289 | 211 | 3 | 30 | yes | $1,139k |
| ossara-12~bal-1 | Careful, water-based mud | handedOver | 93 | 306 | 210 | 4 | 13 | yes | $1,136k |
| ossara-12~bal-2 | Careful, water-based mud | handedOver | 75 | 288 | 210 | 2 | 125 | yes | $1,132k |
| ossara-12~bal-3 | Careful, water-based mud | handedOver | 67 | 260 | 209 | 1 | 0 | yes | $1,711k |
| ossara-12~bal-4 | Careful, water-based mud | handedOver | 51 | 245 | 212 | 1 | 0 | yes | $1,654k |
| ossara-12~bal-5 | Careful, water-based mud | handedOver | 85 | 334 | 210 | 3 | 0 | yes | $1,134k |
| ossara-09~bal-0 | Careful, oil-based mud | handedOver | 64 | 254 | 170 | 2 | 21 | no | $918k |
| ossara-09~bal-1 | Careful, oil-based mud | handedOver | 35 | 210 | 166 | 0 | 0 | no | $1,366k |
| ossara-09~bal-2 | Careful, oil-based mud | handedOver | 36 | 213 | 168 | 0 | 0 | no | $908k |
| ossara-09~bal-3 | Careful, oil-based mud | handedOver | 44 | 223 | 165 | 1 | 0 | no | $893k |
| ossara-09~bal-4 | Careful, oil-based mud | handedOver | 59 | 246 | 169 | 2 | 91 | no | $915k |
| ossara-09~bal-5 | Careful, oil-based mud | handedOver | 40 | 221 | 170 | 1 | 0 | no | $916k |
| ossara-10~bal-0 | Careful, oil-based mud | handedOver | 54 | 246 | 199 | 1 | 0 | yes | $1,628k |
| ossara-10~bal-1 | Careful, oil-based mud | handedOver | 59 | 250 | 173 | 2 | 7 | yes | $933k |
| ossara-10~bal-2 | Careful, oil-based mud | handedOver | 53 | 251 | 198 | 2 | 0 | yes | $1,071k |
| ossara-10~bal-3 | Careful, oil-based mud | handedOver | 43 | 226 | 197 | 1 | 0 | yes | $1,523k |
| ossara-10~bal-4 | Careful, oil-based mud | handedOver | 61 | 266 | 199 | 3 | 0 | yes | $1,074k |
| ossara-10~bal-5 | Careful, oil-based mud | handedOver | 47 | 224 | 197 | 1 | 0 | yes | $1,514k |
| ossara-11~bal-0 | Careful, oil-based mud | handedOver | 54 | 246 | 205 | 1 | 0 | yes | $1,661k |
| ossara-11~bal-1 | Careful, oil-based mud | handedOver | 49 | 253 | 204 | 1 | 0 | yes | $1,669k |
| ossara-11~bal-2 | Careful, oil-based mud | handedOver | 69 | 276 | 205 | 2 | 0 | yes | $1,108k |
| ossara-11~bal-3 | Careful, oil-based mud | handedOver | 41 | 230 | 204 | 0 | 0 | yes | $1,554k |
| ossara-11~bal-4 | Careful, oil-based mud | handedOver | 53 | 251 | 204 | 2 | 0 | yes | $1,664k |
| ossara-11~bal-5 | Careful, oil-based mud | handedOver | 36 | 230 | 207 | 0 | 0 | yes | $1,556k |
| ossara-12~bal-0 | Careful, oil-based mud | handedOver | 57 | 286 | 211 | 3 | 0 | yes | $1,139k |
| ossara-12~bal-1 | Careful, oil-based mud | handedOver | 66 | 300 | 210 | 4 | 7 | yes | $1,136k |
| ossara-12~bal-2 | Careful, oil-based mud | handedOver | 46 | 252 | 210 | 1 | 0 | yes | $1,698k |
| ossara-12~bal-3 | Careful, oil-based mud | handedOver | 63 | 268 | 209 | 2 | 12 | yes | $1,130k |
| ossara-12~bal-4 | Careful, oil-based mud | handedOver | 44 | 244 | 212 | 1 | 0 | yes | $1,649k |
| ossara-12~bal-5 | Careful, oil-based mud | handedOver | 56 | 271 | 210 | 3 | 0 | yes | $1,134k |
| ossara-09~bal-0 | Greedy, water-based mud | handedOver | 92 | 216 | 170 | 5 | 186 | no | $918k |
| ossara-09~bal-1 | Greedy, water-based mud | handedOver | 19 | 117 | 166 | 0 | 0 | no | $790k |
| ossara-09~bal-2 | Greedy, water-based mud | handedOver | 95 | 224 | 168 | 6 | 21 | no | $908k |
| ossara-09~bal-3 | Greedy, water-based mud | handedOver | 85 | 211 | 165 | 5 | 231 | no | $893k |
| ossara-09~bal-4 | Greedy, water-based mud | handedOver | 34 | 145 | 169 | 1 | 44 | no | $981k |
| ossara-09~bal-5 | Greedy, water-based mud | lost | 48 | 110 | 170 | 3 | 135 | no | -$306k |
| ossara-10~bal-0 | Greedy, water-based mud | handedOver | 42 | 159 | 199 | 2 | 24 | no | $715k |
| ossara-10~bal-1 | Greedy, water-based mud | handedOver | 60 | 183 | 173 | 3 | 5 | no | $1,232k |
| ossara-10~bal-2 | Greedy, water-based mud | lost | 41 | 153 | 198 | 2 | 4 | no | -$109k |
| ossara-10~bal-3 | Greedy, water-based mud | handedOver | 33 | 131 | 197 | 1 | 0 | no | $881k |
| ossara-10~bal-4 | Greedy, water-based mud | handedOver | 97 | 222 | 199 | 5 | 298 | no | $1,499k |
| ossara-10~bal-5 | Greedy, water-based mud | handedOver | 66 | 195 | 197 | 4 | 0 | no | $1,313k |
| ossara-11~bal-0 | Greedy, water-based mud | handedOver | 55 | 181 | 205 | 2 | 170 | no | $1,222k |
| ossara-11~bal-1 | Greedy, water-based mud | handedOver | 56 | 180 | 204 | 2 | 201 | no | $1,214k |
| ossara-11~bal-2 | Greedy, water-based mud | lost | 14 | 68 | 205 | 0 | 0 | no | -$495k |
| ossara-11~bal-3 | Greedy, water-based mud | handedOver | 92 | 281 | 204 | 5 | 5 | no | $1,103k |
| ossara-11~bal-4 | Greedy, water-based mud | lost | 42 | 153 | 204 | 2 | 0 | no | -$112k |
| ossara-11~bal-5 | Greedy, water-based mud | handedOver | 59 | 193 | 207 | 3 | 0 | yes | $868k |
| ossara-12~bal-0 | Greedy, water-based mud | handedOver | 70 | 213 | 211 | 3 | 7 | yes | $1,441k |
| ossara-12~bal-1 | Greedy, water-based mud | handedOver | 137 | 325 | 210 | 7 | 15 | yes | $1,136k |
| ossara-12~bal-2 | Greedy, water-based mud | handedOver | 79 | 222 | 210 | 3 | 105 | yes | $998k |
| ossara-12~bal-3 | Greedy, water-based mud | handedOver | 75 | 203 | 209 | 2 | 16 | yes | $1,369k |
| ossara-12~bal-4 | Greedy, water-based mud | handedOver | 185 | 301 | 212 | 3 | 28 | yes | $1,144k |
| ossara-12~bal-5 | Greedy, water-based mud | handedOver | 50 | 194 | 210 | 3 | 3 | yes | $873k |
