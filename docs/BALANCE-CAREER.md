# Balance: a whole career

Written by `BALANCE_REGION=career npm run balance` (tests/balance/career-run.ts). Do not edit by hand.

3 careers, each a careful player from a new Sundog (relief driller, the single, $15k) for up to 200 steps or three wells past the finale. The player takes the hardest well its own rig can drill, on whichever contract pays best at par; buys kit in the careful order and the next land rig while keeping a reserve; as Rig manager sends idle fleet rigs board wells, buys the rig the next legend needs into the fleet and sits in it, and takes every legend its rig can drill; waits out spring breakup; leaves call-outs to the crew. Every well is played by the balance bot's careful driver.

## The careers

| Career | Steps | Wells | Days | Wells a year (yr 1, 2, 3...) | Driller | Senior | Toolpush | Manager | Legends | Finale | Hands quit | Money at end | Rep |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | 90 | 89 | 1083 | 24, 33, 32 | well 3 (day 25) | well 8 (day 89) | well 15 (day 182) | well 25 (day 365) | 6 of 6 | day 1051 | 0 | $13,877k | 100 |
| whole-1 | 170 | 167 | 1862 | 23, 32, 37, 36, 36, 3 | well 3 (day 24) | well 8 (day 93) | well 16 (day 264) | well 26 (day 404) | 6 of 6 | day 1838 | 0 | $5,236k | 100 |
| whole-2 | 200 | 195 | 1952 | 24, 34, 44, 39, 38, 16 | well 3 (day 27) | well 12 (day 144) | well 20 (day 311) | well 30 (day 442) | 3 of 6 | no | 0 | -$145k | 100 |

## Land rigs: payback

Net cost (price less the trade-in) over the extra profit a well on the new rig made, comparing the player’s 8 wells before and after the purchase (legends left out).

| Career | Rig | At well | Net cost | Profit a well before | After | Payback, wells |
| --- | --- | --- | --- | --- | --- | --- |
| whole-0 | double | 16 | $190k | $75k | $113k | 4.9 |
| whole-0 | triple | 27 | $640k | $114k | $248k | 4.8 |
| whole-0 | heavy | 33 | $2,465k | $221k | $288k | 36.6 |
| whole-1 | double | 18 | $190k | $76k | $98k | 8.6 |
| whole-1 | triple | 30 | $640k | $84k | $184k | 6.4 |
| whole-1 | heavy | 109 | $2,350k | $244k | $273k | 80.8 |
| whole-2 | double | 19 | $190k | $78k | $105k | 6.8 |
| whole-2 | triple | 31 | $640k | $107k | $175k | 9.5 |

## Legends

| Career | Legend | Handed over on day | Tries |
| --- | --- | --- | --- |
| whole-0 | legend-esker | 390 | 1 |
| whole-0 | legend-coldspring | 409 | 1 |
| whole-0 | legend-fireweed | 423 | 1 |
| whole-0 | legend-ossara | 466 | 1 |
| whole-0 | legend-frostbank | 596 | 1 |
| whole-0 | legend-greybanks | 1051 | 1 |
| whole-1 | legend-esker | 429 | 1 |
| whole-1 | legend-coldspring | 473 | 1 |
| whole-1 | legend-fireweed | 499 | 1 |
| whole-1 | legend-ossara | 1232 | 1 |
| whole-1 | legend-frostbank | 1361 | 1 |
| whole-1 | legend-greybanks | 1838 | 1 |
| whole-2 | legend-esker | 467 | 1 |
| whole-2 | legend-coldspring | 484 | 1 |
| whole-2 | legend-fireweed | 1419 | 5 |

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
| 29 | 409 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $413k |  | $2,142k | 100 | bought heatedFloor |
| 30 | 423 | manager | triple | fireweed-07 | daywork | handedOver | $236k |  | $2,298k | 100 | bought shakers |
| 31 | 426 | manager | triple | fireweed-07 | daywork | handedOver | $269k |  | $2,597k | 100 |  |
| 32 | 429 | manager | triple | fireweed-07 | daywork | handedOver | $265k |  | $2,892k | 100 |  |
| 33 | 432 | manager | triple | fireweed-07 | daywork | handedOver | $234k |  | $3,155k | 100 |  |
| 34 | 448 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,341k |  | $1,911k | 100 | bought ironRoughneck; bought heavy rig for $2465k |
| 35 | 466 | manager | heavy | coldspring-05 | daywork | handedOver | $236k |  | $2,077k | 100 | bought heatedFloor |
| 36 | 482 | manager | heavy | coldspring-05 | daywork | handedOver | $184k |  | $2,181k | 100 | bought shakers |
| 37 | 495 | manager | heavy | fireweed-06 | daywork | handedOver | $186k |  | $2,247k | 93 | bought ironRoughneck |
| 38 | 497 | manager | heavy | fireweed-06 | daywork | handedOver | $348k |  | $2,625k | 100 |  |
| 39 | 500 | manager | heavy | fireweed-06 | daywork | handedOver | $361k |  | $3,016k | 100 |  |
| 40 | 502 | manager | heavy | fireweed-06 | daywork | handedOver | $332k |  | $3,378k | 100 |  |
| 41 | 518 | manager | heavy | coldspring-08 | daywork | handedOver | $367k |  | $3,636k | 100 | bought extraPump |
| 42 | 535 | manager | heavy | coldspring-05 | daywork | handedOver | $214k |  | $3,729k | 100 | bought hiTempMwd |
| 43 | 547 | manager | heavy | ossara-07 | daywork | handedOver | $435k |  | $4,164k | 100 |  |
| 44 | 561 | manager | heavy | ossara-07 | daywork | handedOver | $539k |  | $4,703k | 100 |  |
| 45 | 577 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,917k | $448k | $3,067k | 100 | bought a arctic into the fleet; sat in the arctic; sent ossara-03 to the heavy |
| 46 | 597 | manager | heavy | ossara-04 | daywork | handedOver | $405k | -$215k | $3,178k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 47 | 615 | manager | heavy | ossara-04 | daywork | handedOver | $402k | -$152k | $3,427k | 100 |  |
| 48 | 628 | manager | heavy | fireweed-08 | turnkey | handedOver | $739k | -$28k | $4,138k | 100 |  |
| 49 | 630 | manager | heavy | fireweed-08 | turnkey | handedOver | $741k | -$29k | $4,880k | 100 |  |
| 50 | 632 | manager | heavy | fireweed-08 | turnkey | handedOver | $752k | -$28k | $5,634k | 100 |  |
| 51 | 635 | manager | heavy | fireweed-08 | turnkey | handedOver | $735k | -$178k | $6,220k | 100 |  |
| 52 | 650 | manager | heavy | ossara-07 | daywork | handedOver | $568k | -$175k | $6,613k | 100 |  |
| 53 | 664 | manager | heavy | fireweed-08 | turnkey | handedOver | $747k | -$28k | $7,333k | 100 |  |
| 54 | 667 | manager | heavy | fireweed-08 | turnkey | handedOver | $757k | -$186k | $7,934k | 100 |  |
| 55 | 682 | manager | heavy | ossara-08 | daywork | handedOver | $260k | -$173k | $8,022k | 91 |  |
| 56 | 696 | manager | heavy | ossara-07 | daywork | handedOver | $362k | -$188k | $8,195k | 85 |  |
| 57 | 712 | manager | heavy | ossara-06 | daywork | handedOver | $449k | -$201k | $8,444k | 88 |  |
| 58 | 729 | manager | heavy | ossara-07 | daywork | handedOver | $657k | -$229k | $8,872k | 95 |  |
| 59 | 748 | manager | heavy | ossara-07 | daywork | handedOver | $534k | -$181k | $9,225k | 100 |  |
| 60 | 763 | manager | heavy | ossara-06 | daywork | handedOver | $511k | -$211k | $9,524k | 100 |  |
| 61 | 781 | manager | heavy | ossara-06 | daywork | handedOver | $468k | -$143k | $9,849k | 100 |  |
| 62 | 792 | manager | heavy | fireweed-05 | daywork | handedOver | $360k | -$28k | $10,181k | 100 |  |
| 63 | 795 | manager | heavy | fireweed-05 | daywork | handedOver | $356k | -$185k | $10,382k | 100 |  |
| 64 | 810 | manager | heavy | fireweed-07 | daywork | handedOver | $350k | -$27k | $10,705k | 100 |  |
| 65 | 812 | manager | heavy | fireweed-07 | daywork | handedOver | $370k | -$29k | $11,077k | 100 |  |
| 66 | 815 | manager | heavy | fireweed-07 | daywork | handedOver | $356k | -$189k | $11,273k | 100 |  |
| 67 | 831 | manager | heavy | fireweed-03 | daywork | handedOver | $253k | -$30k | $11,497k | 96 |  |
| 68 | 833 | manager | heavy | fireweed-03 | daywork | handedOver | $419k | -$31k | $11,915k | 100 |  |
| 69 | 836 | manager | heavy | fireweed-03 | daywork | handedOver | $374k | -$28k | $12,291k | 100 |  |
| 70 | 838 | manager | heavy | fireweed-03 | daywork | handedOver | $411k | -$198k | $12,534k | 100 |  |
| 71 | 855 | manager | heavy | coldspring-07 | daywork | handedOver | $312k | -$186k | $12,660k | 100 |  |
| 72 | 870 | manager | heavy | fireweed-07 | daywork | handedOver | $389k | $800k | $13,849k | 100 | sent frostbank-04 to the arctic |
| 73 | 872 | manager | heavy | fireweed-07 | daywork | handedOver | $453k | -$35k | $14,297k | 100 |  |
| 74 | 875 | manager | heavy | fireweed-07 | daywork | handedOver | $356k | -$167k | $14,517k | 100 |  |
| 75 | 889 | manager | heavy | fireweed-03 | daywork | handedOver | $335k | $588k | $15,440k | 100 | sent frostbank-05 to the arctic |
| 76 | 891 | manager | heavy | fireweed-03 | daywork | handedOver | $338k | -$27k | $15,781k | 100 |  |
| 77 | 894 | manager | heavy | fireweed-03 | daywork | handedOver | $400k | -$166k | $16,045k | 100 |  |
| 78 | 908 | manager | heavy | fireweed-06 | daywork | handedOver | $382k | -$30k | $16,396k | 100 |  |
| 79 | 910 | manager | heavy | fireweed-06 | daywork | handedOver | $361k | -$189k | $16,599k | 100 |  |
| 80 | 926 | manager | heavy | ossara-04 | daywork | handedOver | $544k | -$197k | $16,947k | 100 |  |
| 81 | 942 | manager | heavy | ossara-06 | daywork | handedOver | $599k | -$208k | $17,338k | 100 |  |
| 82 | 960 | manager | heavy | ossara-06 | daywork | handedOver | $470k | -$206k | $17,601k | 100 |  |
| 83 | 977 | manager | heavy | ossara-07 | daywork | handedOver | $534k | -$153k | $17,982k | 100 |  |
| 84 | 989 | manager | heavy | ossara-07 | daywork | handedOver | $591k | -$170k | $18,404k | 100 |  |
| 85 | 1004 | manager | heavy | coldspring-07 | daywork | handedOver | $229k | -$156k | $18,477k | 100 |  |
| 86 | 1017 | manager | heavy | ossara-07 | daywork | handedOver | $470k | -$194k | $18,754k | 100 |  |
| 87 | 1034 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $12,007k | -$62k | $12,699k | 100 | bought a semi into the fleet; sat in the semi; sent esker-05 to the heavy |
| 88 | 1052 | manager | heavy | fireweed-07 | daywork | handedOver | $365k | -$212k | $12,783k | 100 | bought heatedFloor; sat in the fleet's heavy (nothing for the semi) |
| 89 | 1054 | manager | heavy | fireweed-07 | daywork | handedOver | $326k | -$1,338k | $11,801k | 100 |  |
| 90 | 1070 | manager | heavy | ossara-07 | daywork | handedOver | $487k | $1,589k | $13,877k | 100 | sent greybanks-08 to the semi |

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
| 32 | 473 | manager | triple | legend: legend-fireweed | turnkey | handedOver | -$2,195k |  | -$721k | 100 | bought heatedFloor |
| 33 | 499 | manager | triple | fireweed-04 | daywork | handedOver | $176k |  | -$546k | 100 |  |
| 34 | 501 | manager | triple | fireweed-04 | daywork | handedOver | $177k |  | -$340k | 100 |  |
| 35 | 515 | manager | triple | fireweed-03 | daywork | handedOver | $181k |  | -$159k | 100 |  |
| 36 | 517 | manager | triple | fireweed-03 | daywork | handedOver | $189k |  | $60k | 100 |  |
| 37 | 520 | manager | triple | fireweed-03 | daywork | handedOver | $185k |  | $275k | 100 |  |
| 38 | 535 | manager | triple | fireweed-07 | daywork | handedOver | $193k |  | $468k | 100 |  |
| 39 | 537 | manager | triple | fireweed-07 | daywork | handedOver | $207k |  | $705k | 100 |  |
| 40 | 550 | manager | triple | fireweed-05 | turnkey | handedOver | $413k |  | $1,038k | 100 | bought shakers |
| 41 | 553 | manager | triple | fireweed-05 | turnkey | handedOver | $387k |  | $1,455k | 100 |  |
| 42 | 556 | manager | triple | fireweed-05 | turnkey | handedOver | $410k |  | $1,895k | 100 |  |
| 43 | 558 | manager | triple | fireweed-05 | turnkey | handedOver | $361k |  | $2,286k | 100 |  |
| 44 | 571 | manager | triple | breakup: breakup, 49 days |  |  | $0k |  | $2,009k | 100 | bought ironRoughneck |
| 45 | 620 | manager | triple | fireweed-06 | turnkey | handedOver | $458k |  | $2,358k | 100 | bought extraPump |
| 46 | 623 | manager | triple | fireweed-06 | turnkey | handedOver | -$3,523k |  | -$1,135k | 100 |  |
| 47 | 637 | manager | triple | fireweed-06 | daywork | handedOver | -$95k |  | -$1,208k | 100 |  |
| 48 | 650 | manager | triple | fireweed-06 | daywork | handedOver | $10k |  | -$1,173k | 100 |  |
| 49 | 672 | manager | triple | fireweed-01 | daywork | handedOver | $157k |  | -$1,018k | 100 |  |
| 50 | 674 | manager | triple | fireweed-01 | daywork | handedOver | $156k |  | -$832k | 100 |  |
| 51 | 676 | manager | triple | fireweed-01 | daywork | handedOver | $168k |  | -$635k | 100 |  |
| 52 | 678 | manager | triple | fireweed-01 | daywork | handedOver | $214k |  | -$392k | 100 |  |
| 53 | 693 | manager | triple | fireweed-05 | turnkey | handedOver | $442k |  | $49k | 100 |  |
| 54 | 696 | manager | triple | fireweed-05 | turnkey | handedOver | $450k |  | $529k | 100 |  |
| 55 | 711 | manager | triple | fireweed-08 | turnkey | handedOver | $424k |  | $833k | 100 | bought hiTempMwd |
| 56 | 714 | manager | triple | fireweed-08 | turnkey | handedOver | -$880k |  | -$17k | 100 |  |
| 57 | 720 | manager | triple | fireweed-08 | turnkey | timedOut | -$5,328k |  | -$5,345k | 100 |  |
| 58 | 745 | manager | triple | fireweed-02 | daywork | handedOver | $170k |  | -$5,181k | 100 |  |
| 59 | 747 | manager | triple | fireweed-02 | daywork | handedOver | $166k |  | -$4,993k | 100 |  |
| 60 | 759 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$4,833k | 100 |  |
| 61 | 761 | manager | triple | fireweed-02 | daywork | handedOver | $164k |  | -$4,647k | 100 |  |
| 62 | 773 | manager | triple | fireweed-02 | daywork | handedOver | $166k |  | -$4,486k | 100 |  |
| 63 | 775 | manager | triple | fireweed-02 | daywork | handedOver | $164k |  | -$4,296k | 100 |  |
| 64 | 777 | manager | triple | fireweed-02 | daywork | handedOver | $166k |  | -$4,107k | 100 |  |
| 65 | 788 | manager | triple | fireweed-02 | daywork | handedOver | $174k |  | -$3,938k | 100 |  |
| 66 | 791 | manager | triple | fireweed-02 | daywork | handedOver | $168k |  | -$3,747k | 100 |  |
| 67 | 807 | manager | triple | fireweed-04 | daywork | handedOver | $167k |  | -$3,583k | 100 |  |
| 68 | 809 | manager | triple | fireweed-04 | daywork | handedOver | $164k |  | -$3,393k | 100 |  |
| 69 | 812 | manager | triple | fireweed-04 | daywork | handedOver | $168k |  | -$3,200k | 100 |  |
| 70 | 828 | manager | triple | esker-02 | daywork | handedOver | $13k |  | -$3,189k | 100 |  |
| 71 | 841 | manager | triple | fireweed-04 | daywork | handedOver | $176k |  | -$3,017k | 100 |  |
| 72 | 843 | manager | triple | fireweed-04 | daywork | handedOver | $162k |  | -$2,828k | 100 |  |
| 73 | 846 | manager | triple | fireweed-04 | daywork | handedOver | $162k |  | -$2,640k | 100 |  |
| 74 | 858 | manager | triple | fireweed-04 | daywork | handedOver | $176k |  | -$2,467k | 100 |  |
| 75 | 860 | manager | triple | fireweed-04 | daywork | handedOver | $167k |  | -$2,273k | 100 |  |
| 76 | 863 | manager | triple | fireweed-04 | daywork | handedOver | $168k |  | -$2,078k | 100 |  |
| 77 | 865 | manager | triple | fireweed-04 | daywork | handedOver | $164k |  | -$1,887k | 100 |  |
| 78 | 879 | manager | triple | coldspring-03 | daywork | handedOver | $87k |  | -$1,804k | 100 |  |
| 79 | 897 | manager | triple | fireweed-04 | daywork | handedOver | $161k |  | -$1,645k | 100 |  |
| 80 | 899 | manager | triple | fireweed-04 | daywork | handedOver | $170k |  | -$1,447k | 100 |  |
| 81 | 901 | manager | triple | fireweed-04 | daywork | handedOver | $172k |  | -$1,247k | 100 |  |
| 82 | 913 | manager | triple | fireweed-04 | daywork | handedOver | $168k |  | -$1,081k | 100 |  |
| 83 | 915 | manager | triple | fireweed-04 | daywork | handedOver | $170k |  | -$882k | 100 |  |
| 84 | 931 | manager | triple | breakup: breakup, 63 days |  |  | $0k |  | -$1,111k | 100 |  |
| 85 | 994 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$948k | 100 |  |
| 86 | 996 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$753k | 100 |  |
| 87 | 998 | manager | triple | fireweed-02 | daywork | handedOver | $168k |  | -$556k | 100 |  |
| 88 | 1014 | manager | triple | coldspring-03 | daywork | handedOver | $76k |  | -$481k | 100 |  |
| 89 | 1026 | manager | triple | coldspring-07 | daywork | handedOver | $103k |  | -$379k | 100 |  |
| 90 | 1044 | manager | triple | fireweed-08 | turnkey | handedOver | -$929k |  | -$1,309k | 100 |  |
| 91 | 1051 | manager | triple | fireweed-08 | daywork | timedOut | -$118k |  | -$1,438k | 100 |  |
| 92 | 1074 | manager | triple | fireweed-02 | daywork | handedOver | $163k |  | -$1,276k | 100 |  |
| 93 | 1077 | manager | triple | fireweed-02 | daywork | handedOver | $169k |  | -$1,078k | 100 |  |
| 94 | 1079 | manager | triple | fireweed-02 | daywork | handedOver | $167k |  | -$883k | 100 |  |
| 95 | 1094 | manager | triple | fireweed-02 | daywork | handedOver | $166k |  | -$717k | 100 |  |
| 96 | 1096 | manager | triple | fireweed-02 | daywork | handedOver | $170k |  | -$518k | 100 |  |
| 97 | 1099 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$324k | 100 |  |
| 98 | 1112 | manager | triple | coldspring-05 | daywork | handedOver | $96k |  | -$229k | 100 |  |
| 99 | 1128 | manager | triple | fireweed-07 | daywork | handedOver | $187k |  | -$42k | 100 |  |
| 100 | 1130 | manager | triple | fireweed-07 | daywork | handedOver | $193k |  | $181k | 100 |  |
| 101 | 1133 | manager | triple | fireweed-07 | daywork | handedOver | $190k |  | $401k | 100 |  |
| 102 | 1147 | manager | triple | fireweed-07 | daywork | handedOver | $223k |  | $624k | 100 |  |
| 103 | 1149 | manager | triple | fireweed-07 | daywork | handedOver | $239k |  | $893k | 100 |  |
| 104 | 1153 | manager | triple | fireweed-07 | daywork | handedOver | $211k |  | $1,134k | 100 |  |
| 105 | 1166 | manager | triple | fireweed-04 | daywork | handedOver | $168k |  | $1,302k | 100 |  |
| 106 | 1168 | manager | triple | fireweed-04 | daywork | handedOver | $163k |  | $1,495k | 100 |  |
| 107 | 1170 | manager | triple | fireweed-04 | daywork | handedOver | $164k |  | $1,690k | 100 |  |
| 108 | 1183 | manager | triple | fireweed-03 | daywork | handedOver | $179k |  | $1,868k | 100 |  |
| 109 | 1186 | manager | triple | fireweed-03 | daywork | handedOver | $173k |  | $2,071k | 100 |  |
| 110 | 1200 | manager | triple | fireweed-05 | turnkey | handedOver | $446k |  | $2,517k | 100 |  |
| 111 | 1202 | manager | triple | fireweed-05 | turnkey | handedOver | $447k |  | $2,994k | 100 |  |
| 112 | 1216 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,722k |  | $2,366k | 100 | bought heavy rig for $2350k |
| 113 | 1232 | manager | heavy | coldspring-05 | daywork | handedOver | $147k |  | $2,443k | 100 | bought heatedFloor |
| 114 | 1248 | manager | heavy | fireweed-04 | daywork | handedOver | $276k |  | $2,640k | 100 | bought shakers |
| 115 | 1251 | manager | heavy | fireweed-04 | daywork | handedOver | $272k |  | $2,942k | 100 |  |
| 116 | 1253 | manager | heavy | fireweed-04 | daywork | handedOver | $271k |  | $3,242k | 100 |  |
| 117 | 1269 | manager | heavy | coldspring-05 | daywork | handedOver | $104k |  | $3,226k | 100 | bought ironRoughneck |
| 118 | 1285 | manager | heavy | ossara-03 | daywork | handedOver | $404k |  | $3,520k | 100 | bought extraPump |
| 119 | 1303 | manager | heavy | ossara-07 | daywork | handedOver | $437k |  | $3,837k | 100 | bought hiTempMwd |
| 120 | 1316 | manager | heavy | ossara-07 | daywork | handedOver | $446k |  | $4,283k | 100 |  |
| 121 | 1332 | manager | heavy | ossara-06 | daywork | handedOver | $383k |  | $4,666k | 100 |  |
| 122 | 1346 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,931k | $442k | $3,040k | 100 | bought a arctic into the fleet; sat in the arctic; sent ossara-01 to the heavy |
| 123 | 1362 | manager | heavy | fireweed-08 | turnkey | handedOver | $759k | -$28k | $3,690k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 124 | 1364 | manager | heavy | fireweed-08 | turnkey | handedOver | $745k | -$29k | $4,437k | 100 |  |
| 125 | 1367 | manager | heavy | fireweed-08 | turnkey | handedOver | $736k | -$180k | $5,022k | 100 |  |
| 126 | 1382 | manager | heavy | coldspring-06 | daywork | handedOver | $169k | -$154k | $5,037k | 100 |  |
| 127 | 1395 | manager | heavy | ossara-05 | daywork | handedOver | $406k | -$171k | $5,271k | 100 |  |
| 128 | 1409 | manager | heavy | ossara-03 | daywork | handedOver | $400k | -$201k | $5,471k | 100 |  |
| 129 | 1426 | manager | heavy | ossara-06 | daywork | handedOver | $394k | -$170k | $5,695k | 100 |  |
| 130 | 1440 | manager | heavy | ossara-04 | daywork | handedOver | $445k | -$182k | $5,958k | 100 |  |
| 131 | 1455 | manager | heavy | ossara-08 | daywork | handedOver | $439k | -$207k | $6,190k | 100 |  |
| 132 | 1472 | manager | heavy | ossara-06 | daywork | handedOver | $334k | -$210k | $6,315k | 100 |  |
| 133 | 1490 | manager | heavy | coldspring-04 | daywork | handedOver | $144k | -$189k | $6,270k | 100 |  |
| 134 | 1505 | manager | heavy | ossara-04 | daywork | handedOver | $471k | -$199k | $6,542k | 100 |  |
| 135 | 1522 | manager | heavy | fireweed-06 | daywork | handedOver | $315k | -$29k | $6,828k | 100 |  |
| 136 | 1524 | manager | heavy | fireweed-06 | daywork | handedOver | $302k | -$28k | $7,131k | 100 |  |
| 137 | 1527 | manager | heavy | fireweed-06 | daywork | handedOver | $316k | -$30k | $7,448k | 100 |  |
| 138 | 1529 | manager | heavy | fireweed-06 | daywork | handedOver | $316k | -$144k | $7,649k | 100 |  |
| 139 | 1541 | manager | heavy | fireweed-06 | daywork | handedOver | $317k | -$30k | $7,937k | 100 |  |
| 140 | 1544 | manager | heavy | fireweed-06 | daywork | handedOver | $307k | -$183k | $8,090k | 100 |  |
| 141 | 1559 | manager | heavy | fireweed-07 | daywork | handedOver | $304k | -$29k | $8,366k | 100 |  |
| 142 | 1561 | manager | heavy | fireweed-07 | daywork | handedOver | $290k | -$172k | $8,514k | 100 |  |
| 143 | 1576 | manager | heavy | coldspring-07 | daywork | handedOver | $217k | -$163k | $8,568k | 100 |  |
| 144 | 1589 | manager | heavy | fireweed-07 | daywork | handedOver | $295k | -$28k | $8,835k | 100 |  |
| 145 | 1592 | manager | heavy | fireweed-07 | daywork | handedOver | $298k | -$28k | $9,135k | 100 |  |
| 146 | 1594 | manager | heavy | fireweed-07 | daywork | handedOver | $294k | -$160k | $9,300k | 100 |  |
| 147 | 1607 | manager | heavy | fireweed-07 | daywork | handedOver | $291k | $239k | $9,829k | 100 | sent frostbank-01 to the arctic |
| 148 | 1609 | manager | heavy | fireweed-07 | daywork | handedOver | $329k | -$209k | $9,979k | 100 |  |
| 149 | 1627 | manager | heavy | coldspring-08 | daywork | handedOver | $282k | $616k | $10,876k | 100 | sent frostbank-05 to the arctic |
| 150 | 1647 | manager | heavy | ossara-07 | daywork | handedOver | $436k | $234k | $11,546k | 100 | sent frostbank-02 to the arctic |
| 151 | 1664 | manager | heavy | ossara-01 | daywork | handedOver | $347k | $526k | $12,419k | 100 | sent frostbank-05 to the arctic |
| 152 | 1677 | manager | heavy | ossara-07 | daywork | handedOver | $375k | -$222k | $12,572k | 95 |  |
| 153 | 1696 | manager | heavy | ossara-06 | daywork | handedOver | $446k | -$218k | $12,800k | 100 |  |
| 154 | 1714 | manager | heavy | ossara-07 | daywork | handedOver | $430k | -$165k | $13,065k | 100 |  |
| 155 | 1728 | manager | heavy | fireweed-08 | turnkey | handedOver | $741k | -$29k | $13,778k | 100 |  |
| 156 | 1730 | manager | heavy | fireweed-08 | turnkey | handedOver | -$1,082k | -$70k | $12,656k | 100 |  |
| 157 | 1736 | manager | heavy | fireweed-08 | turnkey | handedOver | $672k | -$31k | $13,328k | 100 |  |
| 158 | 1738 | manager | heavy | fireweed-08 | turnkey | handedOver | $735k | -$135k | $13,957k | 100 |  |
| 159 | 1750 | manager | heavy | fireweed-08 | turnkey | handedOver | $742k | -$28k | $14,671k | 100 |  |
| 160 | 1752 | manager | heavy | fireweed-08 | turnkey | handedOver | $750k | -$29k | $15,423k | 100 |  |
| 161 | 1754 | manager | heavy | fireweed-08 | turnkey | handedOver | $749k | -$138k | $16,064k | 100 |  |
| 162 | 1766 | manager | heavy | fireweed-08 | turnkey | handedOver | $757k | -$28k | $16,792k | 100 |  |
| 163 | 1768 | manager | heavy | fireweed-08 | turnkey | handedOver | $760k | -$28k | $17,554k | 100 |  |
| 164 | 1771 | manager | heavy | fireweed-08 | turnkey | handedOver | $746k | -$186k | $18,145k | 100 |  |
| 165 | 1786 | manager | heavy | ossara-08 | daywork | handedOver | $390k | -$213k | $18,322k | 100 |  |
| 166 | 1804 | manager | heavy | ossara-04 | daywork | handedOver | $396k | -$151k | $18,567k | 100 |  |
| 167 | 1817 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $5,176k | $226k | $5,968k | 100 | bought a semi into the fleet; sat in the semi; sent ossara-07 to the heavy |
| 168 | 1839 | manager | heavy | ossara-07 | daywork | handedOver | $481k | -$1,409k | $4,971k | 100 | bought heatedFloor; sat in the fleet's heavy (nothing for the semi) |
| 169 | 1857 | manager | heavy | fireweed-03 | daywork | handedOver | $281k | -$181k | $5,071k | 100 |  |
| 170 | 1859 | manager | heavy | fireweed-03 | daywork | handedOver | $371k | -$235k | $5,236k | 100 |  |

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
| 34 | 484 | manager | triple | legend: legend-fireweed | turnkey | timedOut | -$5,194k |  | -$3,494k | 100 | bought shakers |
| 35 | 510 | manager | triple | fireweed-02 | daywork | handedOver | $174k |  | -$3,323k | 100 |  |
| 36 | 512 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$3,120k | 100 |  |
| 37 | 525 | manager | triple | fireweed-02 | daywork | handedOver | $180k |  | -$2,944k | 100 |  |
| 38 | 527 | manager | triple | fireweed-02 | daywork | handedOver | $170k |  | -$2,747k | 100 |  |
| 39 | 529 | manager | triple | fireweed-02 | daywork | handedOver | $172k |  | -$2,549k | 100 |  |
| 40 | 531 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$2,347k | 100 |  |
| 41 | 545 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$2,176k | 100 |  |
| 42 | 547 | manager | triple | fireweed-02 | daywork | handedOver | $172k |  | -$1,977k | 100 |  |
| 43 | 550 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$1,771k | 100 |  |
| 44 | 552 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$1,568k | 100 |  |
| 45 | 563 | manager | triple | breakup: breakup, 62 days |  |  | $0k |  | -$1,815k | 100 |  |
| 46 | 625 | manager | triple | fireweed-02 | daywork | handedOver | $174k |  | -$1,643k | 100 |  |
| 47 | 628 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$1,442k | 100 |  |
| 48 | 630 | manager | triple | fireweed-02 | daywork | handedOver | $177k |  | -$1,237k | 100 |  |
| 49 | 632 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$1,033k | 100 |  |
| 50 | 645 | manager | triple | fireweed-02 | daywork | handedOver | $180k |  | -$854k | 100 |  |
| 51 | 647 | manager | triple | fireweed-02 | daywork | handedOver | $179k |  | -$647k | 100 |  |
| 52 | 660 | manager | triple | fireweed-02 | daywork | handedOver | $181k |  | -$467k | 100 |  |
| 53 | 663 | manager | triple | fireweed-02 | daywork | handedOver | $175k |  | -$263k | 100 |  |
| 54 | 674 | manager | triple | legend: legend-fireweed | turnkey | timedOut | -$5,352k |  | -$5,617k | 100 |  |
| 55 | 699 | manager | triple | fireweed-02 | daywork | handedOver | $185k |  | -$5,439k | 100 |  |
| 56 | 701 | manager | triple | fireweed-02 | daywork | handedOver | $175k |  | -$5,240k | 100 |  |
| 57 | 703 | manager | triple | fireweed-02 | daywork | handedOver | $106k |  | -$5,111k | 96 |  |
| 58 | 706 | manager | triple | fireweed-02 | daywork | handedOver | $207k |  | -$4,881k | 100 |  |
| 59 | 718 | manager | triple | fireweed-02 | daywork | handedOver | $207k |  | -$4,680k | 100 |  |
| 60 | 720 | manager | triple | fireweed-02 | daywork | handedOver | $209k |  | -$4,449k | 100 |  |
| 61 | 733 | manager | triple | coldspring-03 | daywork | handedOver | $113k |  | -$4,344k | 100 |  |
| 62 | 748 | manager | triple | fireweed-02 | daywork | handedOver | $259k |  | -$4,091k | 100 |  |
| 63 | 751 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$3,890k | 100 |  |
| 64 | 766 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$3,716k | 100 |  |
| 65 | 768 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$3,519k | 100 |  |
| 66 | 783 | manager | triple | fireweed-02 | daywork | handedOver | $181k |  | -$3,342k | 100 |  |
| 67 | 785 | manager | triple | fireweed-02 | daywork | handedOver | $179k |  | -$3,137k | 100 |  |
| 68 | 788 | manager | triple | fireweed-02 | daywork | handedOver | $174k |  | -$2,937k | 100 |  |
| 69 | 790 | manager | triple | fireweed-02 | daywork | handedOver | $175k |  | -$2,736k | 100 |  |
| 70 | 803 | manager | triple | fireweed-04 | daywork | handedOver | $175k |  | -$2,564k | 100 |  |
| 71 | 805 | manager | triple | fireweed-04 | daywork | handedOver | $175k |  | -$2,362k | 100 |  |
| 72 | 808 | manager | triple | fireweed-04 | daywork | handedOver | $170k |  | -$2,166k | 100 |  |
| 73 | 823 | manager | triple | fireweed-04 | daywork | handedOver | $177k |  | -$1,991k | 100 |  |
| 74 | 826 | manager | triple | fireweed-04 | daywork | handedOver | $179k |  | -$1,785k | 100 |  |
| 75 | 839 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$1,609k | 100 |  |
| 76 | 841 | manager | triple | fireweed-02 | daywork | handedOver | $175k |  | -$1,406k | 100 |  |
| 77 | 843 | manager | triple | fireweed-02 | daywork | handedOver | $179k |  | -$1,199k | 100 |  |
| 78 | 846 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$992k | 100 |  |
| 79 | 858 | manager | triple | fireweed-02 | daywork | handedOver | $174k |  | -$819k | 100 |  |
| 80 | 860 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$617k | 100 |  |
| 81 | 862 | manager | triple | fireweed-02 | daywork | handedOver | $174k |  | -$413k | 100 |  |
| 82 | 865 | manager | triple | fireweed-02 | daywork | handedOver | $180k |  | -$204k | 100 |  |
| 83 | 881 | manager | triple | legend: legend-fireweed | turnkey | timedOut | -$5,153k |  | -$5,359k | 100 |  |
| 84 | 906 | manager | triple | fireweed-04 | daywork | handedOver | $172k |  | -$5,192k | 100 |  |
| 85 | 908 | manager | triple | fireweed-04 | daywork | handedOver | $176k |  | -$4,992k | 100 |  |
| 86 | 910 | manager | triple | fireweed-04 | daywork | handedOver | $174k |  | -$4,794k | 100 |  |
| 87 | 913 | manager | triple | fireweed-04 | daywork | handedOver | $172k |  | -$4,599k | 100 |  |
| 88 | 925 | manager | triple | breakup: breakup, 64 days |  |  | $0k |  | -$4,951k | 100 |  |
| 89 | 989 | manager | triple | fireweed-02 | daywork | handedOver | $175k |  | -$4,782k | 100 |  |
| 90 | 991 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$4,584k | 100 |  |
| 91 | 993 | manager | triple | fireweed-02 | daywork | handedOver | $179k |  | -$4,381k | 100 |  |
| 92 | 996 | manager | triple | fireweed-02 | daywork | handedOver | $180k |  | -$4,178k | 100 |  |
| 93 | 1007 | manager | triple | fireweed-02 | daywork | handedOver | $189k |  | -$3,993k | 100 |  |
| 94 | 1010 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$3,792k | 100 |  |
| 95 | 1012 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$3,590k | 100 |  |
| 96 | 1024 | manager | triple | fireweed-02 | daywork | handedOver | $171k |  | -$3,423k | 100 |  |
| 97 | 1026 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$3,219k | 100 |  |
| 98 | 1028 | manager | triple | fireweed-02 | daywork | handedOver | $240k |  | -$2,955k | 100 |  |
| 99 | 1043 | manager | triple | coldspring-03 | daywork | handedOver | $32k |  | -$2,930k | 100 |  |
| 100 | 1058 | manager | triple | fireweed-02 | daywork | handedOver | $177k |  | -$2,757k | 100 |  |
| 101 | 1061 | manager | triple | fireweed-02 | daywork | handedOver | $178k |  | -$2,552k | 100 |  |
| 102 | 1063 | manager | triple | fireweed-02 | daywork | handedOver | $175k |  | -$2,350k | 100 |  |
| 103 | 1065 | manager | triple | fireweed-02 | daywork | handedOver | $119k |  | -$2,205k | 91 |  |
| 104 | 1077 | manager | triple | coldspring-03 | daywork | handedOver | $135k |  | -$2,075k | 94 |  |
| 105 | 1094 | manager | triple | fireweed-02 | daywork | handedOver | $203k |  | -$1,875k | 100 |  |
| 106 | 1096 | manager | triple | fireweed-02 | daywork | handedOver | $127k |  | -$1,720k | 93 |  |
| 107 | 1098 | manager | triple | fireweed-02 | daywork | handedOver | $259k |  | -$1,433k | 100 |  |
| 108 | 1101 | manager | triple | fireweed-02 | daywork | handedOver | $236k |  | -$1,170k | 100 |  |
| 109 | 1115 | manager | triple | coldspring-03 | daywork | handedOver | $146k |  | -$1,027k | 100 |  |
| 110 | 1128 | manager | triple | fireweed-02 | daywork | handedOver | $234k |  | -$794k | 100 |  |
| 111 | 1130 | manager | triple | fireweed-02 | daywork | handedOver | $242k |  | -$523k | 100 |  |
| 112 | 1133 | manager | triple | fireweed-02 | daywork | handedOver | $208k |  | -$286k | 100 |  |
| 113 | 1135 | manager | triple | fireweed-02 | daywork | handedOver | $205k |  | -$51k | 100 |  |
| 114 | 1147 | manager | triple | legend: legend-fireweed | turnkey | timedOut | -$5,160k |  | -$5,211k | 100 |  |
| 115 | 1173 | manager | triple | fireweed-04 | daywork | handedOver | $206k |  | -$5,011k | 100 |  |
| 116 | 1175 | manager | triple | fireweed-04 | daywork | handedOver | $203k |  | -$4,784k | 100 |  |
| 117 | 1177 | manager | triple | fireweed-04 | daywork | handedOver | $197k |  | -$4,562k | 100 |  |
| 118 | 1180 | manager | triple | fireweed-04 | daywork | handedOver | $262k |  | -$4,278k | 100 |  |
| 119 | 1194 | manager | triple | fireweed-04 | daywork | handedOver | $207k |  | -$4,076k | 100 |  |
| 120 | 1197 | manager | triple | fireweed-04 | daywork | handedOver | $179k |  | -$3,872k | 100 |  |
| 121 | 1199 | manager | triple | fireweed-04 | daywork | handedOver | $175k |  | -$3,673k | 100 |  |
| 122 | 1215 | manager | triple | fireweed-04 | daywork | handedOver | $177k |  | -$3,500k | 100 |  |
| 123 | 1218 | manager | triple | fireweed-04 | daywork | handedOver | $170k |  | -$3,304k | 100 |  |
| 124 | 1220 | manager | triple | fireweed-04 | daywork | handedOver | $174k |  | -$3,105k | 100 |  |
| 125 | 1234 | manager | triple | esker-02 | daywork | handedOver | $15k |  | -$3,091k | 100 |  |
| 126 | 1245 | manager | triple | coldspring-03 | daywork | handedOver | $85k |  | -$3,013k | 100 |  |
| 127 | 1262 | manager | triple | fireweed-04 | daywork | handedOver | $99k |  | -$2,917k | 93 |  |
| 128 | 1265 | manager | triple | fireweed-04 | daywork | handedOver | $202k |  | -$2,688k | 98 |  |
| 129 | 1267 | manager | triple | fireweed-04 | daywork | handedOver | $175k |  | -$2,489k | 100 |  |
| 130 | 1271 | manager | triple | fireweed-04 | daywork | handedOver | $203k |  | -$2,259k | 100 |  |
| 131 | 1285 | manager | triple | fireweed-04 | daywork | handedOver | $149k |  | -$2,114k | 93 |  |
| 132 | 1287 | manager | triple | fireweed-04 | daywork | handedOver | $295k |  | -$1,791k | 100 |  |
| 133 | 1290 | manager | triple | fireweed-04 | daywork | handedOver | $238k |  | -$1,526k | 100 |  |
| 134 | 1303 | manager | triple | breakup: breakup, 46 days |  |  | $0k |  | -$1,709k | 100 |  |
| 135 | 1349 | manager | triple | fireweed-02 | daywork | handedOver | $240k |  | -$1,471k | 100 |  |
| 136 | 1351 | manager | triple | fireweed-02 | daywork | handedOver | $241k |  | -$1,201k | 100 |  |
| 137 | 1353 | manager | triple | fireweed-02 | daywork | handedOver | $235k |  | -$938k | 100 |  |
| 138 | 1369 | manager | triple | fireweed-02 | daywork | handedOver | $209k |  | -$731k | 100 |  |
| 139 | 1371 | manager | triple | fireweed-02 | daywork | handedOver | $210k |  | -$492k | 100 |  |
| 140 | 1374 | manager | triple | fireweed-02 | daywork | handedOver | $206k |  | -$256k | 100 |  |
| 141 | 1376 | manager | triple | fireweed-02 | daywork | handedOver | $202k |  | -$25k | 100 |  |
| 142 | 1393 | manager | triple | legend: legend-fireweed | turnkey | handedOver | -$2,034k |  | -$2,059k | 100 |  |
| 143 | 1419 | manager | triple | coldspring-03 | daywork | handedOver | $81k |  | -$1,982k | 100 |  |
| 144 | 1433 | manager | triple | coldspring-03 | daywork | handedOver | $81k |  | -$1,906k | 100 |  |
| 145 | 1451 | manager | triple | coldspring-03 | daywork | handedOver | $80k |  | -$1,830k | 100 |  |
| 146 | 1467 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$1,656k | 100 |  |
| 147 | 1469 | manager | triple | fireweed-02 | daywork | handedOver | $177k |  | -$1,452k | 100 |  |
| 148 | 1483 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$1,277k | 100 |  |
| 149 | 1485 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$1,076k | 100 |  |
| 150 | 1488 | manager | triple | fireweed-02 | daywork | handedOver | $175k |  | -$873k | 100 |  |
| 151 | 1501 | manager | triple | fireweed-02 | daywork | handedOver | $174k |  | -$700k | 100 |  |
| 152 | 1504 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$495k | 100 |  |
| 153 | 1506 | manager | triple | fireweed-02 | daywork | handedOver | $176k |  | -$289k | 100 |  |
| 154 | 1508 | manager | triple | fireweed-02 | daywork | handedOver | $181k |  | -$78k | 100 |  |
| 155 | 1522 | manager | triple | fireweed-05 | turnkey | handedOver | $415k |  | $336k | 100 |  |
| 156 | 1525 | manager | triple | fireweed-05 | turnkey | handedOver | $403k |  | $769k | 100 |  |
| 157 | 1527 | manager | triple | fireweed-05 | turnkey | handedOver | $391k |  | $1,190k | 100 |  |
| 158 | 1530 | manager | triple | fireweed-05 | turnkey | handedOver | $407k |  | $1,627k | 100 |  |
| 159 | 1542 | manager | triple | fireweed-04 | daywork | handedOver | $168k |  | $1,675k | 100 | bought ironRoughneck |
| 160 | 1545 | manager | triple | fireweed-04 | daywork | handedOver | $164k |  | $1,869k | 100 |  |
| 161 | 1559 | manager | triple | fireweed-06 | turnkey | handedOver | $434k |  | $2,193k | 100 | bought extraPump |
| 162 | 1562 | manager | triple | fireweed-06 | turnkey | handedOver | $434k |  | $2,657k | 100 |  |
| 163 | 1578 | manager | triple | coldspring-05 | daywork | handedOver | $91k |  | $2,628k | 100 | bought hiTempMwd |
| 164 | 1596 | manager | triple | coldspring-08 | footage | handedOver | -$274k |  | $2,354k | 100 |  |
| 165 | 1616 | manager | triple | fireweed-06 | turnkey | handedOver | -$282k |  | $2,071k | 100 |  |
| 166 | 1621 | manager | triple | fireweed-06 | turnkey | timedOut | -$5,651k |  | -$3,580k | 100 |  |
| 167 | 1645 | manager | triple | fireweed-04 | daywork | handedOver | $166k |  | -$3,417k | 100 |  |
| 168 | 1648 | manager | triple | fireweed-04 | daywork | handedOver | $169k |  | -$3,224k | 100 |  |
| 169 | 1664 | manager | triple | breakup: breakup, 47 days |  |  | $0k |  | -$3,450k | 100 |  |
| 170 | 1711 | manager | triple | fireweed-02 | daywork | handedOver | $169k |  | -$3,285k | 100 |  |
| 171 | 1713 | manager | triple | fireweed-02 | daywork | handedOver | $163k |  | -$3,097k | 100 |  |
| 172 | 1727 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$2,936k | 100 |  |
| 173 | 1729 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$2,746k | 100 |  |
| 174 | 1744 | manager | triple | coldspring-03 | daywork | handedOver | $69k |  | -$2,682k | 100 |  |
| 175 | 1762 | manager | triple | fireweed-02 | daywork | handedOver | $167k |  | -$2,518k | 100 |  |
| 176 | 1764 | manager | triple | fireweed-02 | daywork | handedOver | $166k |  | -$2,325k | 100 |  |
| 177 | 1766 | manager | triple | fireweed-02 | daywork | handedOver | $170k |  | -$2,129k | 100 |  |
| 178 | 1781 | manager | triple | fireweed-02 | daywork | handedOver | $166k |  | -$1,965k | 100 |  |
| 179 | 1783 | manager | triple | fireweed-02 | daywork | handedOver | $170k |  | -$1,768k | 100 |  |
| 180 | 1785 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$1,568k | 100 |  |
| 181 | 1799 | manager | triple | fireweed-02 | daywork | handedOver | $169k |  | -$1,401k | 100 |  |
| 182 | 1801 | manager | triple | fireweed-02 | daywork | handedOver | $181k |  | -$1,192k | 100 |  |
| 183 | 1804 | manager | triple | fireweed-02 | daywork | handedOver | $164k |  | -$1,000k | 100 |  |
| 184 | 1820 | manager | triple | coldspring-03 | daywork | handedOver | $71k |  | -$930k | 100 |  |
| 185 | 1832 | manager | triple | fireweed-02 | daywork | handedOver | $168k |  | -$763k | 100 |  |
| 186 | 1835 | manager | triple | fireweed-02 | daywork | handedOver | $203k |  | -$531k | 100 |  |
| 187 | 1837 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$337k | 100 |  |
| 188 | 1853 | manager | triple | fireweed-08 | turnkey | handedOver | -$1,596k |  | -$1,935k | 100 |  |
| 189 | 1862 | manager | triple | fireweed-08 | daywork | handedOver | -$61k |  | -$1,978k | 100 |  |
| 190 | 1874 | manager | triple | fireweed-08 | daywork | handedOver | -$59k |  | -$2,019k | 100 |  |
| 191 | 1896 | manager | triple | fireweed-02 | daywork | handedOver | $168k |  | -$1,853k | 100 |  |
| 192 | 1898 | manager | triple | fireweed-02 | daywork | handedOver | $169k |  | -$1,656k | 100 |  |
| 193 | 1900 | manager | triple | fireweed-02 | daywork | handedOver | $167k |  | -$1,462k | 100 |  |
| 194 | 1914 | manager | triple | fireweed-02 | daywork | handedOver | $168k |  | -$1,295k | 100 |  |
| 195 | 1916 | manager | triple | fireweed-02 | daywork | handedOver | $161k |  | -$1,106k | 100 |  |
| 196 | 1918 | manager | triple | fireweed-02 | daywork | handedOver | $173k |  | -$904k | 100 |  |
| 197 | 1929 | manager | triple | fireweed-02 | daywork | handedOver | $168k |  | -$737k | 100 |  |
| 198 | 1932 | manager | triple | fireweed-02 | daywork | handedOver | $171k |  | -$537k | 100 |  |
| 199 | 1934 | manager | triple | fireweed-02 | daywork | handedOver | $168k |  | -$339k | 100 |  |
| 200 | 1936 | manager | triple | fireweed-02 | daywork | handedOver | $165k |  | -$145k | 100 |  |

</details>

