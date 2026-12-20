# Balance: a whole career

Written by `BALANCE_REGION=career npm run balance` (tests/balance/career-run.ts). Do not edit by hand.

3 careers, each a careful player from a new Sundog (relief driller, the single, $15k) for up to 200 steps or three wells past the finale. The player takes the hardest well its own rig can drill, on whichever contract pays best at par; buys kit in the careful order and the next land rig while keeping a reserve; as Rig manager sends idle fleet rigs board wells, buys the rig the next legend needs into the fleet and sits in it, and takes every legend its rig can drill; waits out spring breakup; leaves call-outs to the crew. Every well is played by the balance bot's careful driver.

## The careers

| Career | Steps | Wells | Days | Wells a year (yr 1, 2, 3...) | Driller | Senior | Toolpush | Manager | Legends | Finale | Hands quit | Money at end | Rep |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | 97 | 96 | 1281 | 24, 29, 30, 13 | well 3 (day 25) | well 8 (day 89) | well 16 (day 196) | well 26 (day 377) | 6 of 6 | day 1227 | 0 | $16,659k | 100 |
| whole-1 | 100 | 99 | 1310 | 23, 31, 27, 18 | well 3 (day 24) | well 8 (day 93) | well 17 (day 278) | well 27 (day 417) | 6 of 6 | day 1261 | 0 | $21,365k | 100 |
| whole-2 | 109 | 108 | 1407 | 24, 26, 31, 27 | well 3 (day 27) | well 12 (day 143) | well 21 (day 322) | well 31 (day 455) | 6 of 6 | day 1373 | 0 | $10,811k | 100 |

## Land rigs: payback

Net cost (price less the trade-in) over the extra profit a well on the new rig made, comparing the player’s 8 wells before and after the purchase (legends left out).

| Career | Rig | At well | Net cost | Profit a well before | After | Payback, wells |
| --- | --- | --- | --- | --- | --- | --- |
| whole-0 | double | 16 | $190k | $75k | $113k | 4.9 |
| whole-0 | triple | 28 | $640k | $111k | $254k | 4.5 |
| whole-0 | heavy | 32 | $2,465k | $169k | $336k | 14.8 |
| whole-1 | double | 18 | $190k | $76k | $100k | 7.8 |
| whole-1 | triple | 29 | $640k | $99k | $251k | 4.2 |
| whole-1 | heavy | 35 | $2,465k | $209k | $410k | 12.3 |
| whole-2 | double | 20 | $190k | $80k | $103k | 8.4 |
| whole-2 | triple | 32 | $640k | $108k | $238k | 4.9 |
| whole-2 | heavy | 40 | $2,350k | $238k | $384k | 16.1 |

## Legends

| Career | Legend | Handed over on day | Tries |
| --- | --- | --- | --- |
| whole-0 | legend-esker | 403 | 1 |
| whole-0 | legend-coldspring | 421 | 1 |
| whole-0 | legend-fireweed | 438 | 1 |
| whole-0 | legend-ossara | 477 | 1 |
| whole-0 | legend-frostbank | 601 | 1 |
| whole-0 | legend-greybanks | 1227 | 1 |
| whole-1 | legend-esker | 441 | 1 |
| whole-1 | legend-coldspring | 459 | 1 |
| whole-1 | legend-fireweed | 475 | 1 |
| whole-1 | legend-ossara | 529 | 1 |
| whole-1 | legend-frostbank | 631 | 1 |
| whole-1 | legend-greybanks | 1261 | 1 |
| whole-2 | legend-esker | 479 | 1 |
| whole-2 | legend-coldspring | 497 | 1 |
| whole-2 | legend-fireweed | 509 | 1 |
| whole-2 | legend-ossara | 592 | 1 |
| whole-2 | legend-frostbank | 688 | 1 |
| whole-2 | legend-greybanks | 1373 | 1 |

## The named hands

| Career | First "trusts" (career day, by hand) | Moved on |
| --- | --- | --- |
| whole-0 | gord 196, noor 196, shay 196, mitch 196 | none |
| whole-1 | gord 202, noor 202, shay 202, mitch 202 | none |
| whole-2 | gord 345, noor 345, shay 345, mitch 411 | none |

## Well by well

<details><summary>whole-0</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $17k |  | $32k | 24 |  |
| 2 | 13 | relief | single | esker-03 | daywork | handedOver | $25k |  | $57k | 28 |  |
| 3 | 25 | driller | single | esker-04 | daywork | handedOver | $55k |  | $111k | 32 | promoted to driller |
| 4 | 38 | driller | single | esker-05 | footage | handedOver | $91k |  | $202k | 35 |  |
| 5 | 50 | driller | single | esker-05 | footage | handedOver | $82k |  | $244k | 41 | bought pvt |
| 6 | 66 | driller | single | esker-04 | footage | handedOver | $78k |  | $262k | 44 | bought gasDetector |
| 7 | 78 | driller | single | esker-04 | footage | handedOver | $74k |  | $266k | 47 | bought heatedFloor |
| 8 | 89 | senior | single | esker-04 | footage | handedOver | $76k |  | $263k | 50 | bought shakers; promoted to senior |
| 9 | 101 | senior | single | esker-04 | footage | handedOver | $92k |  | $235k | 54 | bought ironRoughneck |
| 10 | 111 | senior | single | esker-04 | footage | handedOver | $95k |  | $330k | 57 |  |
| 11 | 127 | senior | single | esker-04 | footage | handedOver | $93k |  | $283k | 60 | bought autodriller |
| 12 | 143 | senior | single | esker-04 | footage | handedOver | $97k |  | $271k | 63 | bought extraPump |
| 13 | 158 | senior | single | esker-04 | footage | handedOver | $36k |  | $307k | 63 |  |
| 14 | 171 | senior | single | esker-02 | daywork | handedOver | $12k |  | $320k | 66 |  |
| 15 | 182 | senior | single | esker-04 | footage | handedOver | $94k |  | $414k | 69 |  |
| 16 | 196 | toolpush | double | esker-06 | footage | handedOver | $110k |  | $334k | 71 | bought double rig for $190k; promoted to toolpush |
| 17 | 208 | toolpush | double | breakup: breakup, 52 days |  |  | $0k |  | $160k | 71 | bought heatedFloor |
| 18 | 260 | toolpush | double | esker-06 | footage | handedOver | $117k |  | $277k | 72 |  |
| 19 | 275 | toolpush | double | esker-05 | footage | handedOver | $103k |  | $380k | 73 |  |
| 20 | 289 | toolpush | double | esker-06 | footage | handedOver | $118k |  | $418k | 74 | bought shakers |
| 21 | 305 | toolpush | double | esker-05 | footage | handedOver | $103k |  | $401k | 76 | bought ironRoughneck |
| 22 | 320 | toolpush | double | esker-05 | footage | handedOver | $117k |  | $378k | 77 | bought autodriller |
| 23 | 331 | toolpush | double | esker-05 | footage | handedOver | $119k |  | $387k | 78 | bought extraPump |
| 24 | 341 | toolpush | double | esker-05 | footage | handedOver | $120k |  | $507k | 80 |  |
| 25 | 352 | toolpush | double | esker-05 | footage | handedOver | $122k |  | $629k | 82 |  |
| 26 | 365 | toolpush | double | esker-05 | footage | handedOver | $99k |  | $728k | 84 |  |
| 27 | 377 | manager | double | esker-05 | footage | handedOver | $95k |  | $824k | 86 | promoted to manager |
| 28 | 389 | manager | single | legend: legend-esker | turnkey | handedOver | $253k |  | $1,077k | 89 |  |
| 29 | 403 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,117k |  | $1,554k | 93 | bought triple rig for $640k |
| 30 | 421 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,176k |  | $2,659k | 97 | bought heatedFloor |
| 31 | 438 | manager | triple | fireweed-07 | daywork | handedOver | $237k |  | $2,816k | 99 | bought shakers |
| 32 | 445 | manager | triple | fireweed-07 | daywork | handedOver | $293k |  | $3,139k | 100 |  |
| 33 | 458 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,379k |  | $1,933k | 95 | bought ironRoughneck; bought heavy rig for $2465k |
| 34 | 477 | manager | heavy | coldspring-07 | daywork | handedOver | $254k |  | $2,117k | 97 | bought heatedFloor |
| 35 | 492 | manager | heavy | coldspring-05 | daywork | handedOver | $270k |  | $2,307k | 97 | bought shakers |
| 36 | 508 | manager | heavy | coldspring-05 | daywork | handedOver | $215k |  | $2,402k | 99 | bought ironRoughneck |
| 37 | 521 | manager | heavy | fireweed-06 | daywork | handedOver | $400k |  | $2,692k | 90 | bought extraPump |
| 38 | 530 | manager | heavy | fireweed-06 | daywork | handedOver | $408k |  | $3,130k | 92 |  |
| 39 | 536 | manager | heavy | fireweed-06 | daywork | handedOver | $419k |  | $3,579k | 95 |  |
| 40 | 543 | manager | heavy | fireweed-06 | daywork | handedOver | $389k |  | $3,997k | 97 |  |
| 41 | 558 | manager | heavy | ossara-04 | daywork | handedOver | $572k |  | $4,450k | 99 | bought hiTempMwd |
| 42 | 573 | manager | heavy | ossara-06 | daywork | handedOver | $487k |  | $4,937k | 100 |  |
| 43 | 586 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,954k | $634k | $3,525k | 100 | bought a arctic into the fleet; sat in the arctic; sent ossara-04 to the heavy |
| 44 | 602 | manager | heavy | ossara-07 | daywork | handedOver | $599k | -$219k | $3,825k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 45 | 620 | manager | heavy | ossara-04 | daywork | handedOver | $518k | -$156k | $4,186k | 100 |  |
| 46 | 633 | manager | heavy | fireweed-07 | daywork | handedOver | $359k | -$88k | $4,458k | 100 |  |
| 47 | 640 | manager | heavy | fireweed-07 | daywork | handedOver | $414k | -$71k | $4,831k | 100 |  |
| 48 | 646 | manager | heavy | fireweed-07 | daywork | handedOver | $402k | -$142k | $5,121k | 100 |  |
| 49 | 658 | manager | heavy | ossara-06 | daywork | handedOver | $465k | -$204k | $5,382k | 100 |  |
| 50 | 675 | manager | heavy | ossara-02 | daywork | handedOver | $442k | -$214k | $5,610k | 100 |  |
| 51 | 693 | manager | heavy | ossara-02 | daywork | handedOver | $415k | -$186k | $5,840k | 100 |  |
| 52 | 708 | manager | heavy | ossara-07 | daywork | handedOver | $627k | -$176k | $6,291k | 100 |  |
| 53 | 723 | manager | heavy | fireweed-08 | turnkey | handedOver | $771k | -$80k | $6,981k | 100 |  |
| 54 | 730 | manager | heavy | fireweed-08 | turnkey | handedOver | $778k | -$186k | $7,603k | 100 |  |
| 55 | 745 | manager | heavy | ossara-07 | daywork | handedOver | $501k | -$175k | $7,929k | 100 |  |
| 56 | 760 | manager | heavy | ossara-06 | daywork | handedOver | $422k | -$176k | $8,176k | 100 |  |
| 57 | 775 | manager | heavy | ossara-06 | daywork | handedOver | $564k | -$191k | $8,548k | 100 |  |
| 58 | 790 | manager | heavy | ossara-07 | daywork | handedOver | $602k | -$229k | $8,922k | 100 |  |
| 59 | 810 | manager | heavy | fireweed-07 | daywork | handedOver | $326k | -$75k | $9,173k | 100 |  |
| 60 | 816 | manager | heavy | fireweed-07 | daywork | handedOver | $321k | -$85k | $9,439k | 100 |  |
| 61 | 823 | manager | heavy | fireweed-07 | daywork | handedOver | $299k | -$135k | $9,633k | 100 |  |
| 62 | 834 | manager | heavy | coldspring-07 | daywork | handedOver | $169k | -$153k | $9,650k | 100 |  |
| 63 | 847 | manager | heavy | fireweed-06 | daywork | handedOver | $306k | -$81k | $9,874k | 100 |  |
| 64 | 854 | manager | heavy | fireweed-06 | daywork | handedOver | $304k | -$83k | $10,126k | 100 |  |
| 65 | 861 | manager | heavy | fireweed-06 | daywork | handedOver | $296k | -$203k | $10,249k | 100 |  |
| 66 | 877 | manager | heavy | fireweed-06 | daywork | handedOver | $319k | $778k | $11,346k | 100 | sent frostbank-05 to the arctic |
| 67 | 884 | manager | heavy | fireweed-06 | daywork | handedOver | $304k | -$83k | $11,597k | 100 |  |
| 68 | 891 | manager | heavy | fireweed-06 | daywork | handedOver | $297k | -$143k | $11,782k | 100 |  |
| 69 | 903 | manager | heavy | coldspring-08 | daywork | handedOver | $316k | $235k | $12,332k | 100 | sent frostbank-01 to the arctic |
| 70 | 924 | manager | heavy | ossara-06 | daywork | handedOver | $380k | $800k | $13,513k | 100 | sent frostbank-04 to the arctic |
| 71 | 938 | manager | heavy | ossara-06 | daywork | handedOver | $379k | $330k | $14,222k | 100 | sent frostbank-02 to the arctic |
| 72 | 953 | manager | heavy | ossara-07 | daywork | handedOver | $428k | -$152k | $14,498k | 100 |  |
| 73 | 966 | manager | heavy | ossara-04 | daywork | handedOver | $421k | -$152k | $14,767k | 100 |  |
| 74 | 978 | manager | heavy | ossara-07 | daywork | handedOver | $441k | -$147k | $15,061k | 100 |  |
| 75 | 990 | manager | heavy | ossara-07 | daywork | handedOver | $471k | -$179k | $15,354k | 100 |  |
| 76 | 1005 | manager | heavy | fireweed-06 | daywork | handedOver | $297k | -$83k | $15,568k | 100 |  |
| 77 | 1012 | manager | heavy | fireweed-06 | daywork | handedOver | $308k | -$83k | $15,823k | 100 |  |
| 78 | 1019 | manager | heavy | fireweed-06 | daywork | handedOver | $302k | -$80k | $16,075k | 100 |  |
| 79 | 1026 | manager | heavy | fireweed-06 | daywork | handedOver | $306k | -$191k | $16,219k | 100 |  |
| 80 | 1042 | manager | heavy | fireweed-06 | daywork | handedOver | $297k | -$85k | $16,432k | 100 |  |
| 81 | 1049 | manager | heavy | fireweed-06 | daywork | handedOver | $308k | -$141k | $16,629k | 100 |  |
| 82 | 1061 | manager | heavy | ossara-08 | daywork | handedOver | $383k | -$182k | $16,829k | 100 |  |
| 83 | 1076 | manager | heavy | coldspring-07 | daywork | handedOver | $190k | -$158k | $16,861k | 100 |  |
| 84 | 1089 | manager | heavy | ossara-07 | daywork | handedOver | $426k | -$194k | $17,094k | 100 |  |
| 85 | 1105 | manager | heavy | ossara-04 | daywork | handedOver | $403k | -$153k | $17,345k | 100 |  |
| 86 | 1118 | manager | heavy | ossara-06 | daywork | handedOver | $437k | -$214k | $17,568k | 100 |  |
| 87 | 1136 | manager | heavy | fireweed-06 | daywork | handedOver | $299k | -$74k | $17,793k | 100 |  |
| 88 | 1142 | manager | heavy | fireweed-06 | daywork | handedOver | $311k | -$197k | $17,937k | 100 |  |
| 89 | 1158 | manager | heavy | fireweed-07 | daywork | handedOver | $387k | -$75k | $18,250k | 100 |  |
| 90 | 1164 | manager | heavy | fireweed-07 | daywork | handedOver | $273k | -$178k | $18,374k | 100 |  |
| 91 | 1179 | manager | heavy | fireweed-06 | daywork | handedOver | $308k | -$69k | $18,613k | 100 |  |
| 92 | 1185 | manager | heavy | fireweed-06 | daywork | handedOver | $298k | -$81k | $18,860k | 100 |  |
| 93 | 1192 | manager | heavy | fireweed-06 | daywork | handedOver | $299k | -$177k | $19,012k | 100 |  |
| 94 | 1208 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $14,051k | -$51k | $15,012k | 100 | bought a semi into the fleet; sat in the semi; sent coldspring-05 to the heavy |
| 95 | 1227 | manager | semi | greybanks-07 | daywork | handedOver | $2,305k | $418k | $17,665k | 100 | bought heatedFloor; sent frostbank-01 to the arctic; sent coldspring-05 to the heavy |
| 96 | 1246 | manager | arctic | frostbank-05 | daywork | handedOver | $769k | -$1,223k | $17,131k | 100 | bought shakers; sat in the fleet's arctic (nothing for the semi); sent esker-01 to the heavy |
| 97 | 1264 | manager | arctic | frostbank-06 | daywork | handedOver | $747k | -$1,106k | $16,659k | 100 | left a call-out to the crew; bought ironRoughneck; sent esker-06 to the heavy |

</details>

<details><summary>whole-1</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $17k |  | $32k | 24 |  |
| 2 | 13 | relief | single | esker-03 | daywork | handedOver | $24k |  | $56k | 28 |  |
| 3 | 24 | driller | single | esker-04 | daywork | handedOver | $53k |  | $109k | 32 | promoted to driller |
| 4 | 35 | driller | single | esker-04 | footage | handedOver | $77k |  | $187k | 35 |  |
| 5 | 49 | driller | single | esker-04 | footage | handedOver | $75k |  | $222k | 38 | bought pvt |
| 6 | 64 | driller | single | esker-04 | footage | handedOver | $64k |  | $226k | 38 | bought gasDetector |
| 7 | 79 | driller | single | esker-04 | footage | handedOver | $76k |  | $232k | 41 | bought heatedFloor |
| 8 | 93 | senior | single | esker-04 | footage | handedOver | $77k |  | $229k | 44 | bought shakers; promoted to senior |
| 9 | 104 | senior | single | esker-04 | footage | handedOver | $78k |  | $307k | 47 |  |
| 10 | 118 | senior | single | esker-04 | footage | handedOver | $93k |  | $279k | 51 | bought ironRoughneck |
| 11 | 131 | senior | single | esker-04 | footage | handedOver | $92k |  | $231k | 55 | bought autodriller |
| 12 | 145 | senior | single | esker-02 | daywork | handedOver | $13k |  | $134k | 58 | bought extraPump |
| 13 | 159 | senior | single | esker-02 | footage | handedOver | $29k |  | $163k | 61 |  |
| 14 | 173 | senior | single | esker-04 | footage | handedOver | $96k |  | $259k | 64 |  |
| 15 | 189 | senior | single | esker-04 | footage | handedOver | $64k |  | $323k | 64 |  |
| 16 | 202 | senior | single | breakup: breakup, 62 days |  |  | $0k |  | $248k | 64 |  |
| 17 | 264 | senior | single | esker-05 | footage | handedOver | $104k |  | $352k | 68 |  |
| 18 | 278 | toolpush | single | esker-05 | footage | handedOver | $114k |  | $466k | 70 | promoted to toolpush |
| 19 | 294 | toolpush | double | esker-06 | footage | handedOver | $118k |  | $394k | 72 | bought double rig for $190k |
| 20 | 305 | toolpush | double | esker-05 | footage | handedOver | $88k |  | $413k | 74 | bought heatedFloor |
| 21 | 320 | toolpush | double | esker-05 | footage | handedOver | $99k |  | $431k | 75 | bought shakers |
| 22 | 334 | toolpush | double | esker-05 | footage | handedOver | $114k |  | $425k | 77 | bought ironRoughneck |
| 23 | 345 | toolpush | double | esker-05 | footage | handedOver | $102k |  | $387k | 79 | bought autodriller |
| 24 | 361 | toolpush | double | esker-05 | footage | handedOver | $82k |  | $359k | 81 | bought extraPump |
| 25 | 375 | toolpush | double | esker-05 | footage | handedOver | $99k |  | $458k | 83 |  |
| 26 | 390 | toolpush | double | esker-05 | footage | handedOver | $97k |  | $555k | 85 |  |
| 27 | 404 | toolpush | double | esker-06 | footage | handedOver | $91k |  | $646k | 87 |  |
| 28 | 417 | manager | double | esker-05 | footage | handedOver | $105k |  | $751k | 89 | promoted to manager |
| 29 | 428 | manager | single | legend: legend-esker | turnkey | handedOver | $216k |  | $968k | 92 |  |
| 30 | 441 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,085k |  | $1,413k | 94 | bought triple rig for $640k |
| 31 | 459 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,150k |  | $2,493k | 98 | bought heatedFloor |
| 32 | 475 | manager | triple | fireweed-07 | daywork | handedOver | $227k |  | $2,640k | 99 | bought shakers |
| 33 | 482 | manager | triple | fireweed-07 | daywork | handedOver | $264k |  | $2,934k | 100 |  |
| 34 | 491 | manager | triple | fireweed-07 | daywork | handedOver | $207k |  | $3,171k | 100 |  |
| 35 | 497 | manager | triple | fireweed-07 | daywork | handedOver | $242k |  | $3,442k | 100 |  |
| 36 | 514 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,521k |  | $2,378k | 100 | bought ironRoughneck; bought heavy rig for $2465k |
| 37 | 529 | manager | heavy | fireweed-06 | daywork | handedOver | $317k |  | $2,625k | 100 | bought heatedFloor |
| 38 | 536 | manager | heavy | fireweed-06 | daywork | handedOver | $320k |  | $2,974k | 100 |  |
| 39 | 543 | manager | heavy | fireweed-06 | daywork | handedOver | $317k |  | $3,321k | 100 |  |
| 40 | 556 | manager | heavy | ossara-06 | daywork | handedOver | $552k |  | $3,793k | 100 | bought shakers |
| 41 | 572 | manager | heavy | ossara-04 | daywork | handedOver | $518k |  | $4,191k | 100 | bought ironRoughneck |
| 42 | 587 | manager | heavy | ossara-07 | daywork | handedOver | $417k |  | $4,498k | 100 | bought extraPump |
| 43 | 602 | manager | heavy | ossara-07 | daywork | handedOver | $428k |  | $4,806k | 100 | bought hiTempMwd |
| 44 | 617 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $2,401k | $314k | $3,521k | 100 | bought a arctic into the fleet; sat in the arctic; sent ossara-02 to the heavy |
| 45 | 632 | manager | heavy | fireweed-08 | turnkey | handedOver | $732k | -$79k | $4,094k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 46 | 639 | manager | heavy | fireweed-08 | turnkey | handedOver | $750k | -$179k | $4,695k | 100 |  |
| 47 | 653 | manager | heavy | fireweed-08 | turnkey | handedOver | $747k | -$79k | $5,363k | 100 |  |
| 48 | 660 | manager | heavy | fireweed-08 | turnkey | handedOver | $742k | -$72k | $6,063k | 100 |  |
| 49 | 666 | manager | heavy | fireweed-08 | turnkey | handedOver | $745k | -$85k | $6,753k | 100 |  |
| 50 | 673 | manager | heavy | fireweed-08 | turnkey | handedOver | $732k | -$172k | $7,343k | 100 |  |
| 51 | 687 | manager | heavy | ossara-03 | daywork | handedOver | $332k | -$171k | $7,504k | 100 |  |
| 52 | 702 | manager | heavy | fireweed-07 | daywork | handedOver | $291k | -$81k | $7,713k | 100 |  |
| 53 | 708 | manager | heavy | fireweed-07 | daywork | handedOver | $298k | -$81k | $7,960k | 100 |  |
| 54 | 715 | manager | heavy | fireweed-07 | daywork | handedOver | $352k | -$78k | $8,264k | 100 |  |
| 55 | 722 | manager | heavy | fireweed-07 | daywork | handedOver | $338k | -$156k | $8,476k | 100 |  |
| 56 | 735 | manager | heavy | ossara-02 | daywork | handedOver | $453k | -$207k | $8,722k | 100 |  |
| 57 | 752 | manager | heavy | ossara-07 | daywork | handedOver | $364k | -$183k | $8,903k | 100 |  |
| 58 | 767 | manager | heavy | ossara-03 | daywork | handedOver | $433k | -$153k | $9,183k | 100 |  |
| 59 | 780 | manager | heavy | ossara-07 | daywork | handedOver | $424k | -$153k | $9,454k | 100 |  |
| 60 | 793 | manager | heavy | fireweed-07 | daywork | handedOver | $288k | -$67k | $9,675k | 100 |  |
| 61 | 798 | manager | heavy | fireweed-07 | daywork | handedOver | $298k | -$87k | $9,916k | 100 |  |
| 62 | 805 | manager | heavy | fireweed-07 | daywork | handedOver | $289k | -$136k | $10,100k | 100 |  |
| 63 | 817 | manager | heavy | fireweed-05 | daywork | handedOver | $294k | -$75k | $10,319k | 100 |  |
| 64 | 823 | manager | heavy | fireweed-05 | daywork | handedOver | $286k | -$200k | $10,435k | 100 |  |
| 65 | 840 | manager | heavy | coldspring-08 | daywork | handedOver | $279k | -$218k | $10,495k | 100 |  |
| 66 | 858 | manager | heavy | coldspring-08 | daywork | handedOver | $279k | -$244k | $10,531k | 100 |  |
| 67 | 878 | manager | heavy | coldspring-08 | daywork | handedOver | $326k | -$243k | $10,614k | 100 |  |
| 68 | 898 | manager | heavy | coldspring-08 | daywork | handedOver | $172k | $191k | $10,976k | 100 | sent frostbank-01 to the arctic |
| 69 | 919 | manager | heavy | fireweed-02 | daywork | handedOver | $263k | $664k | $11,904k | 100 | sent frostbank-06 to the arctic |
| 70 | 925 | manager | heavy | fireweed-02 | daywork | handedOver | $262k | -$167k | $12,029k | 100 |  |
| 71 | 939 | manager | heavy | ossara-06 | daywork | handedOver | $396k | $189k | $12,615k | 100 | sent frostbank-01 to the arctic |
| 72 | 951 | manager | heavy | ossara-07 | daywork | handedOver | $494k | -$193k | $12,916k | 100 |  |
| 73 | 967 | manager | heavy | ossara-04 | daywork | handedOver | $508k | -$218k | $13,206k | 100 |  |
| 74 | 986 | manager | heavy | ossara-07 | daywork | handedOver | $428k | -$158k | $13,476k | 100 |  |
| 75 | 999 | manager | heavy | ossara-05 | daywork | handedOver | $395k | -$153k | $13,718k | 100 |  |
| 76 | 1012 | manager | heavy | fireweed-06 | daywork | handedOver | $306k | -$68k | $13,956k | 100 |  |
| 77 | 1017 | manager | heavy | fireweed-06 | daywork | handedOver | $307k | -$72k | $14,221k | 100 |  |
| 78 | 1023 | manager | heavy | fireweed-06 | daywork | handedOver | $308k | -$188k | $14,372k | 100 |  |
| 79 | 1039 | manager | heavy | ossara-05 | daywork | handedOver | $390k | -$160k | $14,601k | 100 |  |
| 80 | 1052 | manager | heavy | ossara-01 | daywork | handedOver | $348k | -$170k | $14,779k | 100 |  |
| 81 | 1066 | manager | heavy | ossara-08 | daywork | handedOver | $377k | -$226k | $14,930k | 100 |  |
| 82 | 1085 | manager | heavy | ossara-07 | daywork | handedOver | $503k | -$153k | $15,280k | 100 |  |
| 83 | 1098 | manager | heavy | fireweed-07 | daywork | handedOver | $330k | -$88k | $15,523k | 100 |  |
| 84 | 1105 | manager | heavy | fireweed-07 | daywork | handedOver | $297k | -$82k | $15,768k | 100 |  |
| 85 | 1112 | manager | heavy | fireweed-07 | daywork | handedOver | $298k | -$143k | $15,953k | 100 |  |
| 86 | 1124 | manager | heavy | ossara-06 | daywork | handedOver | $381k | -$175k | $16,159k | 100 |  |
| 87 | 1139 | manager | heavy | ossara-04 | daywork | handedOver | $489k | -$187k | $16,461k | 100 |  |
| 88 | 1154 | manager | heavy | ossara-07 | daywork | handedOver | $460k | -$200k | $16,722k | 100 |  |
| 89 | 1171 | manager | heavy | fireweed-07 | daywork | handedOver | $291k | -$76k | $16,936k | 100 |  |
| 90 | 1177 | manager | heavy | fireweed-07 | daywork | handedOver | $316k | -$77k | $17,205k | 100 |  |
| 91 | 1184 | manager | heavy | fireweed-07 | daywork | handedOver | $354k | -$78k | $17,511k | 100 |  |
| 92 | 1190 | manager | heavy | fireweed-07 | daywork | handedOver | $304k | -$173k | $17,672k | 100 |  |
| 93 | 1205 | manager | heavy | fireweed-06 | daywork | handedOver | $302k | -$77k | $17,897k | 100 |  |
| 94 | 1211 | manager | heavy | fireweed-06 | daywork | handedOver | $302k | -$69k | $18,160k | 100 |  |
| 95 | 1217 | manager | heavy | fireweed-06 | daywork | handedOver | $306k | -$164k | $18,332k | 100 |  |
| 96 | 1230 | manager | heavy | esker-02 | daywork | handedOver | $18k | $929k | $19,279k | 100 | sent frostbank-06 to the arctic |
| 97 | 1243 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $12,440k | $721k | $14,440k | 100 | bought a semi into the fleet; sat in the semi; sent frostbank-04 to the arctic; sent coldspring-03 to the heavy |
| 98 | 1262 | manager | arctic | frostbank-06 | daywork | handedOver | $792k | -$1,003k | $14,159k | 100 | bought heatedFloor; sat in the fleet's arctic (nothing for the semi); sent esker-08 to the heavy |
| 99 | 1278 | manager | semi | greybanks-09 | daywork | handedOver | $3,224k | $146k | $17,409k | 100 | bought ironRoughneck; sat in the fleet's semi (nothing for the arctic); sent ossara-01 to the heavy |
| 100 | 1296 | manager | semi | greybanks-06 | turnkey | handedOver | $3,524k | $513k | $21,365k | 100 | bought shakers; sent ossara-06 to the heavy; sent frostbank-01 to the arctic |

</details>

<details><summary>whole-2</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $18k |  | $33k | 24 |  |
| 2 | 15 | relief | single | esker-03 | daywork | handedOver | $25k |  | $59k | 28 |  |
| 3 | 27 | driller | single | esker-03 | daywork | handedOver | $26k |  | $84k | 32 | promoted to driller |
| 4 | 40 | driller | single | esker-04 | footage | handedOver | $76k |  | $160k | 35 |  |
| 5 | 55 | driller | single | esker-04 | footage | handedOver | $74k |  | $194k | 38 | bought pvt |
| 6 | 70 | driller | single | esker-04 | footage | handedOver | $79k |  | $213k | 41 | bought gasDetector |
| 7 | 82 | driller | single | esker-04 | footage | handedOver | -$10k |  | $133k | 26 | bought heatedFloor |
| 8 | 96 | driller | single | esker-02 | footage | handedOver | $17k |  | $149k | 30 |  |
| 9 | 108 | driller | single | esker-04 | footage | handedOver | $75k |  | $224k | 34 |  |
| 10 | 120 | driller | single | esker-04 | footage | handedOver | $77k |  | $221k | 37 | bought shakers |
| 11 | 130 | driller | single | esker-04 | footage | handedOver | $77k |  | $298k | 40 |  |
| 12 | 143 | senior | single | esker-02 | daywork | handedOver | $13k |  | $191k | 45 | bought ironRoughneck; promoted to senior |
| 13 | 156 | senior | single | esker-04 | footage | handedOver | $57k |  | $248k | 45 |  |
| 14 | 171 | senior | single | esker-02 | daywork | handedOver | $13k |  | $260k | 49 |  |
| 15 | 183 | senior | single | esker-04 | footage | handedOver | $98k |  | $219k | 53 | bought autodriller |
| 16 | 197 | senior | single | breakup: breakup, 61 days |  |  | $0k |  | $145k | 53 |  |
| 17 | 258 | senior | single | esker-05 | footage | handedOver | $110k |  | $256k | 57 |  |
| 18 | 271 | senior | single | esker-05 | footage | handedOver | $120k |  | $266k | 60 | bought extraPump |
| 19 | 284 | senior | single | esker-05 | footage | handedOver | $113k |  | $379k | 63 |  |
| 20 | 296 | senior | single | esker-05 | footage | handedOver | $120k |  | $499k | 66 |  |
| 21 | 311 | senior | double | esker-05 | footage | handedOver | $89k |  | $398k | 69 | bought double rig for $190k |
| 22 | 322 | toolpush | double | esker-05 | footage | handedOver | $85k |  | $413k | 72 | bought heatedFloor; promoted to toolpush |
| 23 | 335 | toolpush | double | esker-05 | footage | handedOver | $83k |  | $416k | 74 | bought shakers |
| 24 | 345 | toolpush | double | esker-05 | footage | handedOver | $95k |  | $391k | 76 | bought ironRoughneck |
| 25 | 357 | toolpush | double | esker-05 | footage | handedOver | $121k |  | $371k | 78 | bought autodriller |
| 26 | 370 | toolpush | double | esker-05 | footage | handedOver | $118k |  | $380k | 80 | bought extraPump |
| 27 | 385 | toolpush | double | esker-05 | footage | handedOver | $121k |  | $500k | 82 |  |
| 28 | 396 | toolpush | double | esker-06 | footage | handedOver | $113k |  | $613k | 84 |  |
| 29 | 411 | toolpush | double | esker-06 | footage | handedOver | $108k |  | $721k | 86 |  |
| 30 | 427 | toolpush | double | esker-06 | footage | handedOver | $109k |  | $830k | 88 |  |
| 31 | 442 | toolpush | double | esker-06 | footage | handedOver | $91k |  | $921k | 90 |  |
| 32 | 455 | manager | double | esker-04 | footage | handedOver | $81k |  | $1,002k | 92 | promoted to manager |
| 33 | 467 | manager | single | legend: legend-esker | turnkey | handedOver | $206k |  | $569k | 95 | bought triple rig for $640k |
| 34 | 479 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,196k |  | $1,695k | 98 | bought heatedFloor |
| 35 | 497 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,152k |  | $2,766k | 100 | bought shakers |
| 36 | 509 | manager | triple | coldspring-08 | footage | handedOver | -$279k |  | $2,367k | 100 | bought ironRoughneck |
| 37 | 527 | manager | triple | coldspring-07 | daywork | handedOver | $96k |  | $2,353k | 100 | bought extraPump |
| 38 | 546 | manager | triple | fireweed-06 | turnkey | handedOver | $455k |  | $2,689k | 100 | bought hiTempMwd |
| 39 | 553 | manager | triple | fireweed-06 | turnkey | handedOver | $458k |  | $3,177k | 100 |  |
| 40 | 559 | manager | triple | fireweed-06 | turnkey | handedOver | $458k |  | $3,665k | 100 |  |
| 41 | 573 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,394k |  | $2,708k | 100 | bought heavy rig for $2350k |
| 42 | 592 | manager | heavy | ossara-06 | daywork | handedOver | $389k |  | $3,028k | 100 | bought heatedFloor |
| 43 | 606 | manager | heavy | ossara-06 | daywork | handedOver | $484k |  | $3,431k | 100 | bought shakers |
| 44 | 620 | manager | heavy | ossara-07 | daywork | handedOver | $442k |  | $3,753k | 100 | bought ironRoughneck |
| 45 | 633 | manager | heavy | fireweed-06 | daywork | handedOver | $294k |  | $3,938k | 100 | bought extraPump |
| 46 | 640 | manager | heavy | fireweed-06 | daywork | handedOver | $307k |  | $4,275k | 100 |  |
| 47 | 656 | manager | heavy | ossara-05 | daywork | handedOver | $386k |  | $4,541k | 100 | bought hiTempMwd |
| 48 | 670 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $363k |  | $904k | 100 | bought a arctic into the fleet; sat in the arctic; sent coldspring-05 to the heavy |
| 49 | 689 | manager | heavy | ossara-07 | daywork | handedOver | $530k | -$176k | $1,377k | 100 | left a call-out to the crew; bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 50 | 703 | manager | heavy | ossara-08 | daywork | handedOver | $463k | -$170k | $1,671k | 100 |  |
| 51 | 718 | manager | heavy | ossara-07 | daywork | handedOver | $488k | -$152k | $2,007k | 100 |  |
| 52 | 730 | manager | heavy | ossara-07 | daywork | handedOver | $424k | -$166k | $2,265k | 100 |  |
| 53 | 744 | manager | heavy | ossara-04 | daywork | handedOver | $530k | -$217k | $2,578k | 100 |  |
| 54 | 762 | manager | heavy | ossara-06 | daywork | handedOver | $387k | -$202k | $2,763k | 100 |  |
| 55 | 779 | manager | heavy | fireweed-06 | daywork | handedOver | $310k | -$74k | $2,999k | 100 |  |
| 56 | 785 | manager | heavy | fireweed-06 | daywork | handedOver | $314k | -$142k | $3,200k | 100 |  |
| 57 | 797 | manager | heavy | fireweed-07 | daywork | handedOver | $300k | -$77k | $3,424k | 100 |  |
| 58 | 803 | manager | heavy | fireweed-07 | daywork | handedOver | $290k | -$72k | $3,673k | 100 |  |
| 59 | 809 | manager | heavy | fireweed-07 | daywork | handedOver | $358k | -$180k | $3,880k | 100 |  |
| 60 | 824 | manager | heavy | coldspring-08 | daywork | handedOver | $298k | -$224k | $3,955k | 100 |  |
| 61 | 843 | manager | heavy | fireweed-04 | daywork | handedOver | $260k | -$73k | $4,143k | 100 |  |
| 62 | 849 | manager | heavy | fireweed-04 | daywork | handedOver | $257k | -$141k | $4,289k | 100 |  |
| 63 | 861 | manager | heavy | fireweed-03 | daywork | handedOver | $314k | $177k | $4,780k | 100 | sent frostbank-01 to the arctic |
| 64 | 868 | manager | heavy | fireweed-03 | daywork | handedOver | $285k | -$84k | $5,010k | 100 |  |
| 65 | 875 | manager | heavy | fireweed-03 | daywork | handedOver | $285k | -$79k | $5,247k | 100 |  |
| 66 | 881 | manager | heavy | fireweed-03 | daywork | handedOver | $303k | -$158k | $5,422k | 100 |  |
| 67 | 894 | manager | heavy | esker-07 | daywork | handedOver | $282k |  | $5,703k | 100 | sent frostbank-02 to the arctic |
| 68 | 910 | manager | heavy | coldspring-03 | daywork | handedOver | $133k | $238k | $6,437k | 100 | left a call-out to the crew; sent frostbank-02 to the arctic |
| 69 | 927 | manager | heavy | ossara-06 | daywork | handedOver | $416k | $238k | $7,091k | 100 | sent frostbank-02 to the arctic |
| 70 | 941 | manager | heavy | ossara-07 | daywork | handedOver | $437k | $563k | $8,090k | 95 | sent frostbank-04 to the arctic |
| 71 | 957 | manager | heavy | ossara-07 | daywork | handedOver | $423k | -$156k | $8,357k | 96 |  |
| 72 | 970 | manager | heavy | ossara-06 | daywork | handedOver | $387k | -$203k | $8,541k | 98 |  |
| 73 | 987 | manager | heavy | ossara-07 | daywork | handedOver | $437k | -$182k | $8,796k | 100 |  |
| 74 | 1002 | manager | heavy | ossara-05 | daywork | handedOver | $424k | -$183k | $9,037k | 100 |  |
| 75 | 1017 | manager | heavy | fireweed-07 | daywork | handedOver | $294k | -$86k | $9,245k | 100 |  |
| 76 | 1024 | manager | heavy | fireweed-07 | daywork | handedOver | $335k | -$152k | $9,458k | 100 |  |
| 77 | 1037 | manager | heavy | ossara-07 | daywork | handedOver | $455k | -$162k | $9,750k | 100 |  |
| 78 | 1050 | manager | heavy | fireweed-07 | daywork | handedOver | $293k | -$73k | $9,970k | 100 |  |
| 79 | 1056 | manager | heavy | fireweed-07 | daywork | handedOver | $289k | -$83k | $10,206k | 100 |  |
| 80 | 1063 | manager | heavy | fireweed-07 | daywork | handedOver | $294k | -$68k | $10,461k | 100 |  |
| 81 | 1069 | manager | heavy | fireweed-07 | daywork | handedOver | $301k | -$187k | $10,606k | 100 |  |
| 82 | 1085 | manager | heavy | ossara-06 | daywork | handedOver | $465k | -$173k | $10,898k | 100 |  |
| 83 | 1099 | manager | heavy | fireweed-08 | turnkey | handedOver | $746k | -$69k | $11,575k | 100 |  |
| 84 | 1105 | manager | heavy | fireweed-08 | turnkey | handedOver | $733k | -$138k | $12,200k | 100 |  |
| 85 | 1116 | manager | heavy | ossara-02 | daywork | handedOver | $448k | -$151k | $12,498k | 100 |  |
| 86 | 1129 | manager | heavy | ossara-04 | daywork | handedOver | $410k | -$146k | $12,762k | 100 |  |
| 87 | 1141 | manager | heavy | fireweed-07 | daywork | handedOver | $335k | -$68k | $13,029k | 100 |  |
| 88 | 1147 | manager | heavy | fireweed-07 | daywork | handedOver | $302k | -$81k | $13,280k | 100 |  |
| 89 | 1153 | manager | heavy | fireweed-07 | daywork | handedOver | $327k | -$73k | $13,564k | 100 |  |
| 90 | 1159 | manager | heavy | fireweed-07 | daywork | handedOver | $324k | -$173k | $13,745k | 100 |  |
| 91 | 1174 | manager | heavy | fireweed-05 | daywork | handedOver | $285k | -$74k | $13,956k | 100 |  |
| 92 | 1180 | manager | heavy | fireweed-05 | daywork | handedOver | $289k | -$74k | $14,201k | 100 |  |
| 93 | 1186 | manager | heavy | fireweed-05 | daywork | handedOver | $285k | -$79k | $14,437k | 100 |  |
| 94 | 1193 | manager | heavy | fireweed-05 | daywork | handedOver | $283k | -$169k | $14,581k | 100 |  |
| 95 | 1207 | manager | heavy | coldspring-07 | daywork | handedOver | $173k | -$150k | $14,605k | 100 |  |
| 96 | 1219 | manager | heavy | coldspring-05 | daywork | handedOver | $152k | -$195k | $14,562k | 100 |  |
| 97 | 1236 | manager | heavy | fireweed-05 | daywork | handedOver | $291k | $590k | $15,442k | 100 | sent frostbank-04 to the arctic |
| 98 | 1242 | manager | heavy | fireweed-05 | daywork | handedOver | $295k | -$80k | $15,687k | 100 |  |
| 99 | 1249 | manager | heavy | fireweed-05 | daywork | handedOver | $297k | -$173k | $15,840k | 100 |  |
| 100 | 1263 | manager | heavy | coldspring-08 | daywork | handedOver | $260k | -$178k | $15,922k | 100 |  |
| 101 | 1278 | manager | heavy | ossara-04 | daywork | handedOver | $405k | $816k | $17,143k | 100 | sent frostbank-05 to the arctic |
| 102 | 1293 | manager | heavy | ossara-07 | daywork | handedOver | $540k | $212k | $17,895k | 100 | sent frostbank-01 to the arctic |
| 103 | 1311 | manager | heavy | ossara-06 | daywork | handedOver | $416k | -$170k | $18,141k | 100 |  |
| 104 | 1325 | manager | heavy | ossara-07 | daywork | handedOver | $419k | -$147k | $18,413k | 100 |  |
| 105 | 1337 | manager | heavy | ossara-05 | daywork | handedOver | $429k | -$205k | $18,638k | 100 |  |
| 106 | 1355 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $7,773k | -$70k | $8,341k | 100 | bought a semi into the fleet; sat in the semi; sent coldspring-04 to the heavy |
| 107 | 1374 | manager | heavy | ossara-08 | daywork | handedOver | $354k | -$1,562k | $7,063k | 100 | bought heatedFloor; sat in the fleet's heavy (nothing for the semi) |
| 108 | 1393 | manager | heavy | fireweed-08 | turnkey | handedOver | $751k | -$83k | $7,731k | 100 | sent greybanks-09 to the semi |
| 109 | 1400 | manager | heavy | fireweed-08 | turnkey | handedOver | $752k | -$570k | $10,811k | 100 | left a call-out to the crew |

</details>

