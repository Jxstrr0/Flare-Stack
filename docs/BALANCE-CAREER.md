# Balance: a whole career

Written by `BALANCE_REGION=career npm run balance` (tests/balance/career-run.ts). Do not edit by hand.

3 careers, each a careful player from a new Sundog (relief driller, the single, $15k) for up to 200 steps or three wells past the finale. The player takes the hardest well its own rig can drill, on whichever contract pays best at par; buys kit in the careful order and the next land rig while keeping a reserve; as Rig manager sends idle fleet rigs board wells, buys the rig the next legend needs into the fleet and sits in it, and takes every legend its rig can drill; waits out spring breakup; leaves call-outs to the crew. Every well is played by the balance bot's careful driver.

## The careers

| Career | Steps | Wells | Days | Wells a year (yr 1, 2, 3...) | Driller | Senior | Toolpush | Manager | Legends | Finale | Hands quit | Money at end | Rep |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | 102 | 101 | 1329 | 24, 29, 30, 18 | well 3 (day 25) | well 8 (day 89) | well 15 (day 182) | well 25 (day 365) | 6 of 6 | day 1278 | 0 | $15,577k | 100 |
| whole-1 | 88 | 86 | 1194 | 23, 24, 31, 8 | well 3 (day 24) | well 8 (day 93) | well 16 (day 264) | well 26 (day 404) | 6 of 6 | day 1158 | 0 | -$2,789k | 100 |
| whole-2 | 100 | 99 | 1272 | 24, 30, 31, 14 | well 3 (day 27) | well 12 (day 144) | well 20 (day 311) | well 30 (day 442) | 6 of 6 | day 1220 | 0 | $13,286k | 100 |

## Land rigs: payback

Net cost (price less the trade-in) over the extra profit a well on the new rig made, comparing the player’s 8 wells before and after the purchase (legends left out).

| Career | Rig | At well | Net cost | Profit a well before | After | Payback, wells |
| --- | --- | --- | --- | --- | --- | --- |
| whole-0 | double | 16 | $190k | $75k | $113k | 4.9 |
| whole-0 | triple | 27 | $640k | $114k | $248k | 4.8 |
| whole-0 | heavy | 33 | $2,465k | $220k | $288k | 36.5 |
| whole-1 | double | 18 | $190k | $76k | $98k | 8.6 |
| whole-1 | triple | 30 | $640k | $84k | $134k | 12.8 |
| whole-1 | heavy | 39 | $2,350k | $178k | $363k | 12.7 |
| whole-2 | double | 19 | $190k | $78k | $105k | 6.8 |
| whole-2 | triple | 31 | $640k | $107k | $257k | 4.3 |
| whole-2 | heavy | 36 | $2,410k | $133k | $378k | 9.9 |

## Legends

| Career | Legend | Handed over on day | Tries |
| --- | --- | --- | --- |
| whole-0 | legend-esker | 390 | 1 |
| whole-0 | legend-coldspring | 409 | 1 |
| whole-0 | legend-fireweed | 421 | 1 |
| whole-0 | legend-ossara | 476 | 1 |
| whole-0 | legend-frostbank | 586 | 1 |
| whole-0 | legend-greybanks | 1278 | 1 |
| whole-1 | legend-esker | 429 | 1 |
| whole-1 | legend-coldspring | 473 | 1 |
| whole-1 | legend-fireweed | 489 | 1 |
| whole-1 | legend-ossara | 657 | 1 |
| whole-1 | legend-frostbank | 735 | 1 |
| whole-1 | legend-greybanks | 1158 | 1 |
| whole-2 | legend-esker | 467 | 1 |
| whole-2 | legend-coldspring | 484 | 1 |
| whole-2 | legend-fireweed | 498 | 1 |
| whole-2 | legend-ossara | 536 | 1 |
| whole-2 | legend-frostbank | 639 | 1 |
| whole-2 | legend-greybanks | 1220 | 1 |

## The named hands

| Career | First "trusts" (career day, by hand) | Moved on |
| --- | --- | --- |
| whole-0 | gord 38, noor 38, shay 38, mitch 38 | none |
| whole-1 | gord 35, noor 35, shay 35, mitch 35 | none |
| whole-2 | gord 40, noor 40, shay 40, mitch 40 | none |

## Well by well

<details><summary>whole-0</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $17k |  | $32k | 24 |  |
| 2 | 13 | relief | single | esker-03 | daywork | handedOver | $25k |  | $57k | 28 |  |
| 3 | 25 | driller | single | esker-04 | daywork | handedOver | $55k |  | $111k | 32 | promoted to driller |
| 4 | 38 | driller | single | esker-05 | footage | handedOver | $91k |  | $202k | 36 |  |
| 5 | 50 | driller | single | esker-05 | footage | handedOver | $82k |  | $244k | 43 | bought pvt |
| 6 | 66 | driller | single | esker-04 | footage | handedOver | $78k |  | $262k | 47 | bought gasDetector |
| 7 | 78 | driller | single | esker-04 | footage | handedOver | $74k |  | $267k | 51 | bought heatedFloor |
| 8 | 89 | senior | single | esker-04 | footage | handedOver | $76k |  | $263k | 55 | bought shakers; promoted to senior |
| 9 | 101 | senior | single | esker-04 | footage | handedOver | $92k |  | $235k | 61 | bought ironRoughneck |
| 10 | 111 | senior | single | esker-04 | footage | handedOver | $95k |  | $330k | 67 |  |
| 11 | 127 | senior | single | esker-04 | footage | handedOver | $93k |  | $283k | 73 | bought autodriller |
| 12 | 143 | senior | single | esker-04 | footage | handedOver | $97k |  | $271k | 79 | bought extraPump |
| 13 | 158 | senior | single | esker-04 | footage | handedOver | $36k |  | $307k | 79 |  |
| 14 | 171 | senior | single | esker-02 | daywork | handedOver | $12k |  | $320k | 85 |  |
| 15 | 182 | toolpush | single | esker-04 | footage | handedOver | $94k |  | $414k | 91 | promoted to toolpush |
| 16 | 196 | toolpush | double | esker-06 | footage | handedOver | $110k |  | $334k | 95 | bought double rig for $190k |
| 17 | 208 | toolpush | double | breakup: breakup, 52 days |  |  | $0k |  | $160k | 95 | bought heatedFloor |
| 18 | 260 | toolpush | double | esker-06 | footage | handedOver | $117k |  | $277k | 99 |  |
| 19 | 275 | toolpush | double | esker-05 | footage | handedOver | $103k |  | $380k | 100 |  |
| 20 | 289 | toolpush | double | esker-06 | footage | handedOver | $118k |  | $418k | 100 | bought shakers |
| 21 | 305 | toolpush | double | esker-05 | footage | handedOver | $103k |  | $401k | 100 | bought ironRoughneck |
| 22 | 320 | toolpush | double | esker-05 | footage | handedOver | $117k |  | $378k | 100 | bought autodriller |
| 23 | 331 | toolpush | double | esker-05 | footage | handedOver | $119k |  | $387k | 100 | bought extraPump |
| 24 | 341 | toolpush | double | esker-05 | footage | handedOver | $120k |  | $507k | 100 |  |
| 25 | 352 | toolpush | double | esker-05 | footage | handedOver | $122k |  | $629k | 100 |  |
| 26 | 365 | manager | double | esker-05 | footage | handedOver | $99k |  | $728k | 100 | promoted to manager |
| 27 | 377 | manager | single | legend: legend-esker | turnkey | handedOver | $253k |  | $981k | 100 |  |
| 28 | 390 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,458k |  | $1,799k | 100 | bought triple rig for $640k |
| 29 | 409 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,122k |  | $2,851k | 100 | bought heatedFloor |
| 30 | 421 | manager | triple | fireweed-07 | daywork | handedOver | $234k |  | $3,005k | 100 | bought shakers |
| 31 | 429 | manager | triple | fireweed-07 | daywork | handedOver | $269k |  | $3,304k | 100 |  |
| 32 | 437 | manager | triple | fireweed-07 | daywork | handedOver | $266k |  | $3,599k | 100 |  |
| 33 | 443 | manager | triple | fireweed-07 | daywork | handedOver | $234k |  | $3,863k | 100 |  |
| 34 | 459 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,341k |  | $2,619k | 100 | bought ironRoughneck; bought heavy rig for $2465k |
| 35 | 476 | manager | heavy | coldspring-05 | daywork | handedOver | $236k |  | $2,785k | 100 | bought heatedFloor |
| 36 | 493 | manager | heavy | coldspring-05 | daywork | handedOver | $184k |  | $2,889k | 100 | bought shakers |
| 37 | 506 | manager | heavy | fireweed-06 | daywork | handedOver | $186k |  | $2,955k | 93 | bought ironRoughneck |
| 38 | 513 | manager | heavy | fireweed-06 | daywork | handedOver | $348k |  | $3,333k | 100 |  |
| 39 | 519 | manager | heavy | fireweed-06 | daywork | handedOver | $361k |  | $3,724k | 100 |  |
| 40 | 525 | manager | heavy | fireweed-06 | daywork | handedOver | $332k |  | $4,086k | 100 |  |
| 41 | 541 | manager | heavy | coldspring-08 | daywork | handedOver | $367k |  | $4,343k | 100 | bought extraPump |
| 42 | 558 | manager | heavy | ossara-06 | daywork | handedOver | $419k |  | $4,642k | 100 | bought hiTempMwd |
| 43 | 571 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,954k | $530k | $3,126k | 100 | bought a arctic into the fleet; sat in the arctic; sent ossara-07 to the heavy |
| 44 | 587 | manager | heavy | ossara-07 | daywork | handedOver | $494k | -$219k | $3,321k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 45 | 605 | manager | heavy | ossara-07 | daywork | handedOver | $431k | -$156k | $3,597k | 100 |  |
| 46 | 618 | manager | heavy | ossara-05 | daywork | handedOver | $351k | -$235k | $3,713k | 100 |  |
| 47 | 638 | manager | heavy | fireweed-05 | daywork | handedOver | $294k | -$66k | $3,941k | 100 |  |
| 48 | 643 | manager | heavy | fireweed-05 | daywork | handedOver | $281k | -$137k | $4,115k | 100 |  |
| 49 | 655 | manager | heavy | ossara-06 | daywork | handedOver | $384k | -$204k | $4,295k | 100 |  |
| 50 | 672 | manager | heavy | ossara-02 | daywork | handedOver | $319k | -$216k | $4,398k | 100 |  |
| 51 | 690 | manager | heavy | ossara-02 | daywork | handedOver | $376k | -$185k | $4,588k | 100 |  |
| 52 | 705 | manager | heavy | ossara-07 | daywork | handedOver | $568k | -$175k | $4,981k | 100 |  |
| 53 | 720 | manager | heavy | fireweed-08 | turnkey | handedOver | $747k | -$80k | $5,648k | 100 |  |
| 54 | 726 | manager | heavy | fireweed-08 | turnkey | handedOver | $757k | -$186k | $6,249k | 100 |  |
| 55 | 742 | manager | heavy | ossara-07 | daywork | handedOver | $454k | -$174k | $6,529k | 100 |  |
| 56 | 756 | manager | heavy | ossara-06 | daywork | handedOver | $382k | -$176k | $6,735k | 100 |  |
| 57 | 771 | manager | heavy | ossara-06 | daywork | handedOver | $512k | -$191k | $7,056k | 100 |  |
| 58 | 787 | manager | heavy | ossara-07 | daywork | handedOver | $549k | -$229k | $7,377k | 100 |  |
| 59 | 806 | manager | heavy | fireweed-07 | daywork | handedOver | $297k | -$75k | $7,598k | 100 |  |
| 60 | 812 | manager | heavy | fireweed-07 | daywork | handedOver | $289k | -$85k | $7,833k | 100 |  |
| 61 | 819 | manager | heavy | fireweed-07 | daywork | handedOver | $299k | -$135k | $8,027k | 100 |  |
| 62 | 831 | manager | heavy | coldspring-07 | daywork | handedOver | $169k | -$153k | $8,044k | 100 |  |
| 63 | 843 | manager | heavy | fireweed-06 | daywork | handedOver | $306k | -$81k | $8,268k | 100 |  |
| 64 | 850 | manager | heavy | fireweed-06 | daywork | handedOver | $304k | -$83k | $8,520k | 100 |  |
| 65 | 857 | manager | heavy | fireweed-06 | daywork | handedOver | $296k | -$203k | $8,643k | 100 |  |
| 66 | 874 | manager | heavy | fireweed-06 | daywork | handedOver | $319k | $778k | $9,740k | 100 | sent frostbank-05 to the arctic |
| 67 | 881 | manager | heavy | fireweed-06 | daywork | handedOver | $304k | -$83k | $9,991k | 100 |  |
| 68 | 888 | manager | heavy | fireweed-06 | daywork | handedOver | $297k | -$143k | $10,176k | 100 |  |
| 69 | 900 | manager | heavy | coldspring-08 | daywork | handedOver | $316k | $235k | $10,726k | 100 | sent frostbank-01 to the arctic |
| 70 | 920 | manager | heavy | ossara-06 | daywork | handedOver | $380k | $800k | $11,907k | 100 | sent frostbank-04 to the arctic |
| 71 | 935 | manager | heavy | ossara-06 | daywork | handedOver | $379k | $330k | $12,616k | 100 | sent frostbank-02 to the arctic |
| 72 | 949 | manager | heavy | ossara-07 | daywork | handedOver | $428k | -$152k | $12,892k | 100 |  |
| 73 | 962 | manager | heavy | ossara-04 | daywork | handedOver | $421k | -$152k | $13,161k | 100 |  |
| 74 | 975 | manager | heavy | ossara-07 | daywork | handedOver | $441k | -$147k | $13,455k | 100 |  |
| 75 | 987 | manager | heavy | ossara-07 | daywork | handedOver | $471k | -$179k | $13,748k | 100 |  |
| 76 | 1002 | manager | heavy | fireweed-07 | daywork | handedOver | $289k | -$82k | $13,954k | 100 |  |
| 77 | 1009 | manager | heavy | fireweed-07 | daywork | handedOver | $350k | -$87k | $14,247k | 100 |  |
| 78 | 1016 | manager | heavy | fireweed-07 | daywork | handedOver | $198k | -$83k | $14,392k | 93 |  |
| 79 | 1023 | manager | heavy | fireweed-07 | daywork | handedOver | $317k | -$189k | $14,551k | 100 |  |
| 80 | 1039 | manager | heavy | fireweed-06 | daywork | handedOver | $332k | -$85k | $14,797k | 100 |  |
| 81 | 1046 | manager | heavy | fireweed-06 | daywork | handedOver | $338k | -$141k | $15,025k | 100 |  |
| 82 | 1058 | manager | heavy | ossara-08 | daywork | handedOver | $666k | -$180k | $15,511k | 100 |  |
| 83 | 1072 | manager | heavy | coldspring-07 | daywork | handedOver | $240k | -$158k | $15,593k | 100 |  |
| 84 | 1086 | manager | heavy | ossara-07 | daywork | handedOver | $426k | -$194k | $15,826k | 100 |  |
| 85 | 1102 | manager | heavy | ossara-04 | daywork | handedOver | $403k | -$153k | $16,076k | 100 |  |
| 86 | 1114 | manager | heavy | ossara-06 | daywork | handedOver | $437k | -$214k | $16,300k | 100 |  |
| 87 | 1132 | manager | heavy | fireweed-06 | daywork | handedOver | $299k | -$74k | $16,525k | 100 |  |
| 88 | 1138 | manager | heavy | fireweed-06 | daywork | handedOver | $311k | -$197k | $16,668k | 100 |  |
| 89 | 1155 | manager | heavy | ossara-07 | daywork | handedOver | $588k | -$168k | $17,088k | 100 |  |
| 90 | 1169 | manager | heavy | fireweed-02 | daywork | handedOver | $264k | -$68k | $17,284k | 100 |  |
| 91 | 1175 | manager | heavy | fireweed-02 | daywork | handedOver | $282k | -$66k | $17,530k | 100 |  |
| 92 | 1180 | manager | heavy | fireweed-02 | daywork | handedOver | $268k | -$79k | $17,749k | 100 |  |
| 93 | 1187 | manager | heavy | fireweed-02 | daywork | handedOver | $266k | -$174k | $17,871k | 100 |  |
| 94 | 1201 | manager | heavy | coldspring-08 | daywork | handedOver | $294k | -$228k | $17,938k | 100 |  |
| 95 | 1220 | manager | heavy | fireweed-06 | daywork | handedOver | $303k | -$79k | $18,162k | 100 |  |
| 96 | 1227 | manager | heavy | fireweed-06 | daywork | handedOver | $319k | -$85k | $18,425k | 100 |  |
| 97 | 1234 | manager | heavy | fireweed-06 | daywork | handedOver | $303k | -$68k | $18,691k | 100 |  |
| 98 | 1239 | manager | heavy | fireweed-06 | daywork | handedOver | $309k | -$177k | $18,853k | 100 |  |
| 99 | 1255 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $6,111k | $236k | $7,199k | 100 | bought a semi into the fleet; sat in the semi; sent frostbank-02 to the arctic; sent esker-01 to the heavy |
| 100 | 1278 | manager | semi | greybanks-08 | daywork | handedOver | $1,849k | $24k | $9,009k | 100 | left a call-out to the crew; bought heatedFloor; sent frostbank-03 to the arctic; sent esker-03 to the heavy |
| 101 | 1296 | manager | semi | greybanks-07 | daywork | handedOver | $2,265k | $664k | $12,297k | 100 | left a call-out to the crew; bought shakers; sent frostbank-02 to the arctic; sent ossara-03 to the heavy |
| 102 | 1310 | manager | semi | greybanks-09 | daywork | handedOver | $3,173k | $217k | $15,577k | 100 | bought extraPump; sent ossara-01 to the heavy |

</details>

<details><summary>whole-1</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $17k |  | $32k | 24 |  |
| 2 | 13 | relief | single | esker-03 | daywork | handedOver | $24k |  | $56k | 28 |  |
| 3 | 24 | driller | single | esker-04 | daywork | handedOver | $53k |  | $109k | 32 | promoted to driller |
| 4 | 35 | driller | single | esker-04 | footage | handedOver | $77k |  | $187k | 36 |  |
| 5 | 49 | driller | single | esker-04 | footage | handedOver | $75k |  | $222k | 40 | bought pvt |
| 6 | 64 | driller | single | esker-04 | footage | handedOver | $64k |  | $226k | 40 | bought gasDetector |
| 7 | 79 | driller | single | esker-04 | footage | handedOver | $76k |  | $232k | 44 | bought heatedFloor |
| 8 | 93 | senior | single | esker-04 | footage | handedOver | $77k |  | $229k | 48 | bought shakers; promoted to senior |
| 9 | 104 | senior | single | esker-04 | footage | handedOver | $78k |  | $307k | 52 |  |
| 10 | 118 | senior | single | esker-04 | footage | handedOver | $93k |  | $279k | 58 | bought ironRoughneck |
| 11 | 131 | senior | single | esker-04 | footage | handedOver | $92k |  | $231k | 64 | bought autodriller |
| 12 | 145 | senior | single | esker-02 | daywork | handedOver | $13k |  | $134k | 70 | bought extraPump |
| 13 | 159 | senior | single | esker-02 | footage | handedOver | $29k |  | $163k | 76 |  |
| 14 | 173 | senior | single | esker-04 | footage | handedOver | $96k |  | $259k | 82 |  |
| 15 | 189 | senior | single | esker-04 | footage | handedOver | $64k |  | $323k | 82 |  |
| 16 | 202 | senior | single | breakup: breakup, 62 days |  |  | $0k |  | $248k | 82 |  |
| 17 | 264 | toolpush | single | esker-05 | footage | handedOver | $104k |  | $352k | 91 | promoted to toolpush |
| 18 | 278 | toolpush | single | esker-05 | footage | handedOver | $114k |  | $466k | 97 |  |
| 19 | 294 | toolpush | double | esker-06 | footage | handedOver | $118k |  | $394k | 100 | bought double rig for $190k |
| 20 | 305 | toolpush | double | esker-05 | footage | handedOver | $88k |  | $413k | 100 | bought heatedFloor |
| 21 | 320 | toolpush | double | esker-05 | footage | handedOver | $99k |  | $431k | 100 | bought shakers |
| 22 | 334 | toolpush | double | esker-05 | footage | handedOver | $114k |  | $425k | 100 | bought ironRoughneck |
| 23 | 345 | toolpush | double | esker-05 | footage | handedOver | $84k |  | $369k | 100 | bought autodriller |
| 24 | 361 | toolpush | double | esker-05 | footage | handedOver | $82k |  | $341k | 100 | bought extraPump |
| 25 | 375 | toolpush | double | esker-05 | footage | handedOver | $99k |  | $440k | 100 |  |
| 26 | 390 | toolpush | double | esker-05 | footage | handedOver | $97k |  | $537k | 100 |  |
| 27 | 404 | manager | double | esker-06 | footage | handedOver | $91k |  | $628k | 100 | promoted to manager |
| 28 | 417 | manager | single | legend: legend-esker | turnkey | handedOver | $227k |  | $855k | 100 |  |
| 29 | 429 | manager | double | esker-06 | footage | handedOver | $68k |  | $923k | 100 |  |
| 30 | 441 | manager | double | esker-04 | footage | handedOver | $68k |  | $991k | 100 |  |
| 31 | 453 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,193k |  | $1,543k | 100 | bought triple rig for $640k |
| 32 | 473 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,149k |  | $2,623k | 100 | bought heatedFloor |
| 33 | 489 | manager | triple | coldspring-08 | footage | handedOver | -$246k |  | $2,297k | 100 | bought shakers |
| 34 | 511 | manager | triple | coldspring-05 | daywork | handedOver | $73k |  | $2,250k | 100 | bought ironRoughneck |
| 35 | 526 | manager | triple | fireweed-03 | daywork | handedOver | $173k |  | $2,313k | 100 | bought extraPump |
| 36 | 533 | manager | triple | fireweed-03 | daywork | handedOver | $179k |  | $2,522k | 100 |  |
| 37 | 538 | manager | triple | fireweed-03 | daywork | handedOver | $177k |  | $2,729k | 100 |  |
| 38 | 553 | manager | triple | breakup: breakup, 67 days |  |  | $0k |  | $2,394k | 100 | bought hiTempMwd |
| 39 | 620 | manager | triple | fireweed-08 | turnkey | handedOver | $448k |  | $2,843k | 100 |  |
| 40 | 627 | manager | triple | fireweed-08 | turnkey | handedOver | $441k |  | $3,314k | 93 |  |
| 41 | 640 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,873k |  | $2,836k | 100 | bought heavy rig for $2350k |
| 42 | 657 | manager | heavy | fireweed-06 | daywork | handedOver | $347k |  | $3,114k | 100 | bought heatedFloor |
| 43 | 663 | manager | heavy | fireweed-06 | daywork | handedOver | $359k |  | $3,502k | 100 |  |
| 44 | 670 | manager | heavy | fireweed-06 | daywork | handedOver | $232k |  | $3,764k | 93 |  |
| 45 | 676 | manager | heavy | fireweed-06 | daywork | handedOver | $414k |  | $4,208k | 100 |  |
| 46 | 688 | manager | heavy | fireweed-06 | daywork | handedOver | $396k |  | $4,523k | 100 | bought shakers |
| 47 | 695 | manager | heavy | fireweed-06 | daywork | handedOver | $381k |  | $4,934k | 100 |  |
| 48 | 702 | manager | heavy | fireweed-06 | daywork | handedOver | $414k |  | $5,379k | 100 |  |
| 49 | 718 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $2,200k | $280k | $3,738k | 100 | bought ironRoughneck; bought a arctic into the fleet; sat in the arctic; sent coldspring-02 to the heavy |
| 50 | 736 | manager | heavy | ossara-03 | daywork | handedOver | $650k | -$217k | $4,091k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 51 | 754 | manager | heavy | ossara-04 | daywork | handedOver | $443k | -$182k | $4,243k | 100 | bought extraPump |
| 52 | 769 | manager | heavy | ossara-02 | daywork | handedOver | $589k | -$162k | $4,550k | 100 | bought hiTempMwd |
| 53 | 783 | manager | heavy | ossara-02 | daywork | handedOver | $429k | -$196k | $4,783k | 100 |  |
| 54 | 799 | manager | heavy | fireweed-07 | daywork | handedOver | $326k | -$81k | $5,028k | 100 |  |
| 55 | 806 | manager | heavy | fireweed-07 | daywork | handedOver | $360k | -$76k | $5,342k | 100 |  |
| 56 | 812 | manager | heavy | fireweed-07 | daywork | handedOver | $302k | -$70k | $5,604k | 100 |  |
| 57 | 818 | manager | heavy | fireweed-07 | daywork | handedOver | $299k | -$193k | $5,740k | 100 |  |
| 58 | 834 | manager | heavy | fireweed-07 | daywork | handedOver | $302k | -$69k | $5,974k | 100 |  |
| 59 | 840 | manager | heavy | fireweed-07 | daywork | handedOver | $287k | -$65k | $6,226k | 100 |  |
| 60 | 845 | manager | heavy | fireweed-07 | daywork | handedOver | $293k | -$142k | $6,407k | 100 |  |
| 61 | 857 | manager | heavy | fireweed-07 | daywork | handedOver | $288k | -$67k | $6,629k | 100 |  |
| 62 | 863 | manager | heavy | fireweed-07 | daywork | handedOver | $298k | -$87k | $6,870k | 100 |  |
| 63 | 870 | manager | heavy | fireweed-07 | daywork | handedOver | $289k | -$136k | $7,053k | 100 |  |
| 64 | 881 | manager | heavy | coldspring-05 | daywork | handedOver | $184k | $175k | $7,412k | 100 | sent frostbank-01 to the arctic |
| 65 | 897 | manager | heavy | coldspring-08 | daywork | handedOver | $285k | $769k | $8,466k | 100 | sent frostbank-06 to the arctic |
| 66 | 915 | manager | heavy | ossara-03 | daywork | handedOver | $538k | -$215k | $8,790k | 100 |  |
| 67 | 933 | manager | heavy | ossara-07 | daywork | handedOver | $463k | $776k | $10,028k | 100 | sent frostbank-04 to the arctic |
| 68 | 950 | manager | heavy | ossara-07 | daywork | handedOver | $524k | -$184k | $10,368k | 100 |  |
| 69 | 965 | manager | heavy | ossara-07 | daywork | handedOver | $527k | -$173k | $10,722k | 100 |  |
| 70 | 980 | manager | heavy | ossara-07 | daywork | handedOver | $563k | -$194k | $11,092k | 100 |  |
| 71 | 996 | manager | heavy | fireweed-08 | turnkey | handedOver | $735k | -$66k | $11,760k | 100 |  |
| 72 | 1001 | manager | heavy | fireweed-08 | turnkey | handedOver | $745k | -$87k | $12,448k | 100 |  |
| 73 | 1008 | manager | heavy | fireweed-08 | turnkey | handedOver | $733k | -$77k | $13,134k | 100 |  |
| 74 | 1015 | manager | heavy | fireweed-08 | turnkey | handedOver | $749k | -$200k | $13,713k | 100 |  |
| 75 | 1032 | manager | heavy | ossara-06 | daywork | handedOver | $498k | -$164k | $14,046k | 100 |  |
| 76 | 1045 | manager | heavy | fireweed-08 | turnkey | handedOver | $741k | -$68k | $14,719k | 100 |  |
| 77 | 1051 | manager | heavy | fireweed-08 | turnkey | handedOver | $742k | -$67k | $15,424k | 100 |  |
| 78 | 1057 | manager | heavy | fireweed-08 | turnkey | handedOver | $753k | -$157k | $16,049k | 100 |  |
| 79 | 1070 | manager | heavy | ossara-04 | daywork | handedOver | $394k | -$195k | $16,248k | 100 |  |
| 80 | 1086 | manager | heavy | ossara-05 | daywork | handedOver | $390k | -$160k | $16,478k | 100 |  |
| 81 | 1099 | manager | heavy | fireweed-08 | turnkey | handedOver | $745k | -$75k | $17,147k | 100 |  |
| 82 | 1106 | manager | heavy | fireweed-08 | turnkey | handedOver | $747k | -$81k | $17,842k | 100 |  |
| 83 | 1112 | manager | heavy | fireweed-08 | turnkey | handedOver | $756k | -$64k | $18,564k | 100 |  |
| 84 | 1118 | manager | heavy | fireweed-08 | turnkey | handedOver | $746k | -$197k | $19,143k | 100 |  |
| 85 | 1135 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $4,931k | -$273k | $5,800k | 100 | bought a semi into the fleet; sat in the semi; sent ossara-02 to the heavy |
| 86 | 1158 | manager | semi | greybanks-09 | turnkey | handedOver | -$8,141k | -$467k | -$2,342k | 100 | left a call-out to the crew; bought heatedFloor |
| 87 | 1180 | manager | heavy | fireweed-04 | daywork | handedOver | $262k | -$496k | -$2,578k | 100 | sat in the fleet's heavy (nothing for the semi) |
| 88 | 1187 | manager | heavy | fireweed-04 | daywork | handedOver | $344k | -$581k | -$2,789k | 100 |  |

</details>

<details><summary>whole-2</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $18k |  | $33k | 24 |  |
| 2 | 15 | relief | single | esker-03 | daywork | handedOver | $25k |  | $59k | 28 |  |
| 3 | 27 | driller | single | esker-03 | daywork | handedOver | $26k |  | $84k | 32 | promoted to driller |
| 4 | 40 | driller | single | esker-04 | footage | handedOver | $76k |  | $160k | 36 |  |
| 5 | 55 | driller | single | esker-04 | footage | handedOver | $74k |  | $194k | 40 | bought pvt |
| 6 | 70 | driller | single | esker-04 | footage | handedOver | $79k |  | $213k | 44 | bought gasDetector |
| 7 | 82 | driller | single | esker-04 | footage | handedOver | -$10k |  | $133k | 29 | bought heatedFloor |
| 8 | 96 | driller | single | esker-04 | footage | handedOver | $77k |  | $210k | 33 |  |
| 9 | 109 | driller | single | esker-04 | footage | handedOver | $75k |  | $205k | 37 | bought shakers |
| 10 | 121 | driller | single | esker-04 | footage | handedOver | $77k |  | $282k | 41 |  |
| 11 | 131 | driller | single | esker-04 | footage | handedOver | $97k |  | $259k | 47 | bought ironRoughneck |
| 12 | 144 | senior | single | esker-02 | daywork | handedOver | $13k |  | $272k | 53 | promoted to senior |
| 13 | 157 | senior | single | esker-04 | footage | handedOver | $57k |  | $188k | 53 | bought autodriller |
| 14 | 171 | senior | single | esker-02 | daywork | handedOver | $13k |  | $201k | 59 |  |
| 15 | 183 | senior | single | esker-04 | footage | handedOver | $98k |  | $299k | 65 |  |
| 16 | 198 | senior | single | breakup: breakup, 60 days |  |  | $0k |  | $117k | 65 | bought extraPump |
| 17 | 258 | senior | single | esker-05 | footage | handedOver | $110k |  | $228k | 71 |  |
| 18 | 271 | senior | single | esker-05 | footage | handedOver | $120k |  | $348k | 77 |  |
| 19 | 284 | senior | single | esker-05 | footage | handedOver | $113k |  | $461k | 83 |  |
| 20 | 296 | senior | double | esker-06 | footage | handedOver | $119k |  | $390k | 87 | bought double rig for $190k |
| 21 | 311 | toolpush | double | esker-05 | footage | handedOver | $89k |  | $409k | 94 | bought heatedFloor; promoted to toolpush |
| 22 | 322 | toolpush | double | esker-05 | footage | handedOver | $85k |  | $414k | 100 | bought shakers |
| 23 | 335 | toolpush | double | esker-05 | footage | handedOver | $112k |  | $406k | 100 | bought ironRoughneck |
| 24 | 345 | toolpush | double | esker-05 | footage | handedOver | $95k |  | $361k | 100 | bought autodriller |
| 25 | 357 | toolpush | double | esker-05 | footage | handedOver | $121k |  | $372k | 100 | bought extraPump |
| 26 | 370 | toolpush | double | esker-05 | footage | handedOver | $118k |  | $490k | 100 |  |
| 27 | 385 | toolpush | double | esker-05 | footage | handedOver | $104k |  | $594k | 100 |  |
| 28 | 396 | toolpush | double | esker-06 | footage | handedOver | $113k |  | $707k | 100 |  |
| 29 | 411 | toolpush | double | esker-06 | footage | handedOver | $108k |  | $815k | 100 |  |
| 30 | 426 | toolpush | double | esker-06 | footage | handedOver | $109k |  | $924k | 100 |  |
| 31 | 442 | manager | double | esker-06 | footage | handedOver | $91k |  | $1,015k | 100 | promoted to manager |
| 32 | 454 | manager | single | legend: legend-esker | turnkey | handedOver | $203k |  | $578k | 100 | bought triple rig for $640k |
| 33 | 467 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,272k |  | $1,780k | 100 | bought heatedFloor |
| 34 | 484 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,155k |  | $2,855k | 100 | bought shakers |
| 35 | 498 | manager | triple | fireweed-03 | daywork | handedOver | $178k |  | $2,913k | 100 | bought ironRoughneck |
| 36 | 504 | manager | triple | fireweed-03 | daywork | handedOver | $181k |  | $3,124k | 100 |  |
| 37 | 516 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,694k |  | $2,298k | 100 | bought extraPump; bought heavy rig for $2410k |
| 38 | 536 | manager | heavy | fireweed-06 | daywork | handedOver | $336k |  | $2,565k | 100 | bought heatedFloor |
| 39 | 543 | manager | heavy | fireweed-06 | daywork | handedOver | $332k |  | $2,927k | 100 |  |
| 40 | 549 | manager | heavy | fireweed-06 | daywork | handedOver | $326k |  | $3,283k | 100 |  |
| 41 | 563 | manager | heavy | ossara-06 | daywork | handedOver | $409k |  | $3,613k | 100 | bought shakers |
| 42 | 580 | manager | heavy | ossara-06 | daywork | handedOver | $370k |  | $3,863k | 100 | bought ironRoughneck |
| 43 | 594 | manager | heavy | ossara-06 | daywork | handedOver | $428k |  | $4,181k | 100 | bought extraPump |
| 44 | 608 | manager | heavy | ossara-07 | daywork | handedOver | $442k |  | $4,503k | 100 | bought hiTempMwd |
| 45 | 621 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $2,184k | $514k | $3,201k | 100 | bought a arctic into the fleet; sat in the arctic; sent ossara-04 to the heavy |
| 46 | 640 | manager | heavy | ossara-05 | daywork | handedOver | $386k | -$166k | $3,341k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 47 | 654 | manager | heavy | fireweed-07 | daywork | handedOver | $293k | -$70k | $3,563k | 100 |  |
| 48 | 660 | manager | heavy | fireweed-07 | daywork | handedOver | $299k | -$86k | $3,806k | 100 |  |
| 49 | 667 | manager | heavy | fireweed-07 | daywork | handedOver | $299k | -$71k | $4,065k | 100 |  |
| 50 | 673 | manager | heavy | fireweed-07 | daywork | handedOver | $284k | -$154k | $4,225k | 100 |  |
| 51 | 686 | manager | heavy | ossara-07 | daywork | handedOver | $489k | -$152k | $4,561k | 100 |  |
| 52 | 699 | manager | heavy | ossara-08 | daywork | handedOver | $358k | -$194k | $4,725k | 100 |  |
| 53 | 715 | manager | heavy | fireweed-08 | turnkey | handedOver | $736k | -$85k | $5,375k | 100 |  |
| 54 | 722 | manager | heavy | fireweed-08 | turnkey | handedOver | $748k | -$84k | $6,069k | 100 |  |
| 55 | 729 | manager | heavy | fireweed-08 | turnkey | handedOver | $757k | -$161k | $6,695k | 100 |  |
| 56 | 742 | manager | heavy | ossara-01 | daywork | handedOver | $337k | -$144k | $6,888k | 100 |  |
| 57 | 754 | manager | heavy | ossara-06 | daywork | handedOver | $383k | -$179k | $7,092k | 100 |  |
| 58 | 769 | manager | heavy | ossara-04 | daywork | handedOver | $478k | -$175k | $7,395k | 100 |  |
| 59 | 784 | manager | heavy | fireweed-07 | daywork | handedOver | $295k | -$77k | $7,612k | 100 |  |
| 60 | 790 | manager | heavy | fireweed-07 | daywork | handedOver | $291k | -$180k | $7,754k | 100 |  |
| 61 | 805 | manager | heavy | fireweed-05 | daywork | handedOver | $294k | -$76k | $7,972k | 100 |  |
| 62 | 812 | manager | heavy | fireweed-05 | daywork | handedOver | $290k | -$144k | $8,148k | 100 |  |
| 63 | 824 | manager | heavy | coldspring-08 | daywork | handedOver | $330k | -$232k | $8,246k | 100 |  |
| 64 | 843 | manager | heavy | fireweed-04 | daywork | handedOver | $265k | -$77k | $8,435k | 100 |  |
| 65 | 849 | manager | heavy | fireweed-04 | daywork | handedOver | $258k | -$82k | $8,641k | 100 |  |
| 66 | 856 | manager | heavy | fireweed-04 | daywork | handedOver | $259k | -$178k | $8,752k | 100 |  |
| 67 | 871 | manager | heavy | esker-07 | daywork | handedOver | $260k | $613k | $9,625k | 100 | sent frostbank-05 to the arctic |
| 68 | 884 | manager | heavy | fireweed-05 | daywork | handedOver | $181k | $176k | $9,982k | 95 | sent frostbank-01 to the arctic |
| 69 | 890 | manager | heavy | fireweed-05 | daywork | handedOver | $320k | -$187k | $10,146k | 100 |  |
| 70 | 906 | manager | heavy | fireweed-04 | daywork | handedOver | $286k | -$69k | $10,363k | 100 |  |
| 71 | 911 | manager | heavy | fireweed-04 | daywork | handedOver | $286k | -$65k | $10,614k | 100 |  |
| 72 | 917 | manager | heavy | fireweed-04 | daywork | handedOver | $286k | -$175k | $10,755k | 100 |  |
| 73 | 931 | manager | heavy | ossara-07 | daywork | handedOver | $461k | $286k | $11,502k | 100 | sent frostbank-02 to the arctic |
| 74 | 949 | manager | heavy | ossara-06 | daywork | handedOver | $427k | -$203k | $11,726k | 100 |  |
| 75 | 966 | manager | heavy | ossara-07 | daywork | handedOver | $482k | -$182k | $12,026k | 100 |  |
| 76 | 982 | manager | heavy | ossara-07 | daywork | handedOver | $433k | -$203k | $12,256k | 100 |  |
| 77 | 999 | manager | heavy | fireweed-08 | turnkey | handedOver | $777k | -$86k | $12,947k | 100 |  |
| 78 | 1006 | manager | heavy | fireweed-08 | turnkey | handedOver | $773k | -$149k | $13,601k | 100 |  |
| 79 | 1018 | manager | heavy | ossara-07 | daywork | handedOver | $453k | -$162k | $13,892k | 100 |  |
| 80 | 1032 | manager | heavy | fireweed-08 | turnkey | handedOver | $733k | -$73k | $14,551k | 100 |  |
| 81 | 1038 | manager | heavy | fireweed-08 | turnkey | handedOver | $744k | -$83k | $15,242k | 100 |  |
| 82 | 1045 | manager | heavy | fireweed-08 | turnkey | handedOver | -$1,076k | -$110k | $14,085k | 91 |  |
| 83 | 1054 | manager | heavy | fireweed-08 | turnkey | handedOver | $751k | -$187k | $14,679k | 99 |  |
| 84 | 1069 | manager | heavy | ossara-06 | daywork | handedOver | $547k | -$176k | $15,051k | 99 |  |
| 85 | 1084 | manager | heavy | fireweed-06 | daywork | handedOver | $338k | -$70k | $15,319k | 100 |  |
| 86 | 1090 | manager | heavy | fireweed-06 | daywork | handedOver | $340k | -$140k | $15,550k | 100 |  |
| 87 | 1102 | manager | heavy | ossara-02 | daywork | handedOver | $494k | -$151k | $15,893k | 100 |  |
| 88 | 1114 | manager | heavy | fireweed-08 | turnkey | handedOver | $758k | -$65k | $16,586k | 100 |  |
| 89 | 1119 | manager | heavy | fireweed-08 | turnkey | handedOver | $758k | -$66k | $17,309k | 100 |  |
| 90 | 1125 | manager | heavy | fireweed-08 | turnkey | handedOver | $732k | -$185k | $17,886k | 100 |  |
| 91 | 1140 | manager | heavy | ossara-04 | daywork | handedOver | $395k | -$163k | $18,118k | 100 |  |
| 92 | 1154 | manager | heavy | ossara-04 | daywork | handedOver | $483k | -$187k | $18,413k | 97 |  |
| 93 | 1170 | manager | heavy | fireweed-05 | daywork | handedOver | $285k | -$74k | $18,625k | 100 |  |
| 94 | 1176 | manager | heavy | fireweed-05 | daywork | handedOver | $289k | -$74k | $18,870k | 100 |  |
| 95 | 1182 | manager | heavy | fireweed-05 | daywork | handedOver | $285k | -$79k | $19,106k | 100 |  |
| 96 | 1188 | manager | heavy | fireweed-05 | daywork | handedOver | $283k | -$169k | $19,250k | 100 |  |
| 97 | 1204 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $12,532k | -$96k | $13,686k | 100 | bought a semi into the fleet; sat in the semi; sent coldspring-03 to the heavy |
| 98 | 1220 | manager | semi | greybanks-09 | turnkey | handedOver | -$3,612k | -$221k | $9,783k | 100 | bought heatedFloor; sent esker-08 to the heavy |
| 99 | 1240 | manager | semi | greybanks-07 | daywork | handedOver | $2,296k | -$210k | $11,790k | 100 | bought shakers; sent esker-02 to the heavy |
| 100 | 1258 | manager | semi | greybanks-08 | daywork | handedOver | $1,766k | -$175k | $13,286k | 100 | left a call-out to the crew; bought extraPump; sent esker-07 to the heavy |

</details>

