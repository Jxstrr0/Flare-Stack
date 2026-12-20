# Balance: a whole career

Written by `BALANCE_REGION=career npm run balance` (tests/balance/career-run.ts). Do not edit by hand.

3 careers, each a careful player from a new Sundog (relief driller, the single, $15k) for up to 200 steps or three wells past the finale. The player takes the hardest well its own rig can drill, on whichever contract pays best at par; buys kit in the careful order and the next land rig while keeping a reserve; as Rig manager sends idle fleet rigs board wells, buys the rig the next legend needs into the fleet and sits in it, and takes every legend its rig can drill; then, keeping three reserves back, fits out its stacked fleet rigs, builds the training yard and signs the sponsorships; waits out spring breakup; leaves call-outs to the crew. Every well is played by the balance bot's careful driver.

## The careers

| Career | Steps | Wells | Days | Wells a year (yr 1, 2, 3...) | Driller | Senior | Toolpush | Manager | Legends | Finale | Hands quit | Money at end | Rep |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | 85 | 84 | 1125 | 24, 29, 29, 2 | well 3 (day 25) | well 8 (day 89) | well 16 (day 196) | well 26 (day 377) | 6 of 6 | day 1083 | 1 | $13,087k | 100 |
| whole-1 | 91 | 90 | 1215 | 23, 29, 30, 8 | well 3 (day 24) | well 8 (day 93) | well 17 (day 278) | well 27 (day 417) | 6 of 6 | day 1168 | 0 | $17,287k | 100 |
| whole-2 | 108 | 107 | 1368 | 24, 29, 31, 23 | well 3 (day 27) | well 12 (day 143) | well 21 (day 322) | well 31 (day 455) | 6 of 6 | day 1312 | 0 | $20,765k | 100 |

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
| whole-2 | heavy | 40 | $1,600k | $238k | $367k | 12.4 |

## Late money

Where a Rig manager’s money went (late-career update): rigs bought into the fleet, kit fitted to fleet rigs, top-tier kit (managed pressure drilling) on any rig, the training yard, and the yard’s and sponsorships’ day rates. The fleet’s net is what its rigs earned less their stacked days, from Rig manager on.

| Career | Money at Manager | Fleet rigs | Fleet kit | Top-tier kit | Yard | Company upkeep | Fleet net | Sponsorships at end | Money at end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | $824k | $22,000k | $290k | $1,500k | $1,200k | $135k | $1,930k | 1 | $13,087k |
| whole-1 | $751k | $22,000k | $180k | $1,500k | $1,200k | $143k | $2,073k | 2 | $17,287k |
| whole-2 | $1,002k | $22,000k | $290k | $3,000k | $1,200k | $371k | $2,979k | 3 | $20,765k |

## Legends

| Career | Legend | Handed over on day | Tries |
| --- | --- | --- | --- |
| whole-0 | legend-esker | 403 | 1 |
| whole-0 | legend-coldspring | 421 | 1 |
| whole-0 | legend-fireweed | 438 | 1 |
| whole-0 | legend-ossara | 477 | 1 |
| whole-0 | legend-frostbank | 646 | 1 |
| whole-0 | legend-greybanks | 1083 | 1 |
| whole-1 | legend-esker | 441 | 1 |
| whole-1 | legend-coldspring | 459 | 1 |
| whole-1 | legend-fireweed | 475 | 1 |
| whole-1 | legend-ossara | 529 | 1 |
| whole-1 | legend-frostbank | 675 | 1 |
| whole-1 | legend-greybanks | 1168 | 1 |
| whole-2 | legend-esker | 479 | 1 |
| whole-2 | legend-coldspring | 497 | 1 |
| whole-2 | legend-fireweed | 509 | 1 |
| whole-2 | legend-ossara | 592 | 1 |
| whole-2 | legend-frostbank | 773 | 1 |
| whole-2 | legend-greybanks | 1312 | 1 |

## The named hands

| Career | First "trusts" (career day, by hand) | Moved on |
| --- | --- | --- |
| whole-0 | gord 196, noor 196, shay 196, mitch 196 | mitch (day 675) |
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
| 42 | 573 | manager | heavy | ossara-06 | daywork | handedOver | $453k |  | $3,402k | 100 | bought mpd |
| 43 | 585 | manager | heavy | ossara-07 | daywork | handedOver | $466k |  | $3,868k | 100 |  |
| 44 | 598 | manager | heavy | ossara-07 | daywork | handedOver | $572k |  | $4,439k | 100 |  |
| 45 | 613 | manager | heavy | ossara-07 | daywork | handedOver | $479k |  | $4,919k | 100 |  |
| 46 | 632 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,973k | $396k | $3,288k | 96 | bought a arctic into the fleet; sat in the arctic; sent ossara-04 to the heavy |
| 47 | 647 | manager | heavy | coldspring-04 | daywork | handedOver | $217k | -$38k | $3,388k | 98 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 48 | 660 | manager | heavy | fireweed-06 | daywork | handedOver | $366k | -$17k | $3,737k | 100 |  |
| 49 | 665 | manager | heavy | fireweed-06 | daywork | handedOver | $366k | -$21k | $4,112k | 100 |  |
| 50 | 672 | manager | heavy | fireweed-06 | daywork | handedOver | $254k | -$21k | $4,375k | 93 |  |
| 51 | 680 | manager | heavy | fireweed-06 | daywork | handedOver | $387k | -$45k | $4,747k | 94 |  |
| 52 | 694 | manager | heavy | ossara-07 | daywork | handedOver | $678k | -$43k | $5,382k | 94 |  |
| 53 | 709 | manager | heavy | fireweed-08 | turnkey | handedOver | $792k | -$20k | $6,153k | 96 |  |
| 54 | 716 | manager | heavy | fireweed-08 | turnkey | handedOver | $800k | -$47k | $6,937k | 98 |  |
| 55 | 731 | manager | heavy | ossara-07 | daywork | handedOver | $523k | -$50k | $7,410k | 98 |  |
| 56 | 748 | manager | heavy | ossara-06 | daywork | handedOver | $488k | -$44k | $7,854k | 100 |  |
| 57 | 763 | manager | heavy | ossara-06 | daywork | handedOver | $674k | -$48k | $8,479k | 100 |  |
| 58 | 779 | manager | heavy | ossara-07 | daywork | handedOver | $716k | -$58k | $9,138k | 100 |  |
| 59 | 798 | manager | heavy | fireweed-07 | daywork | handedOver | $380k | -$19k | $9,498k | 100 |  |
| 60 | 804 | manager | heavy | fireweed-07 | daywork | handedOver | $373k | -$21k | $9,880k | 100 |  |
| 61 | 811 | manager | heavy | fireweed-07 | daywork | handedOver | $358k | -$34k | $10,234k | 100 |  |
| 62 | 823 | manager | heavy | coldspring-07 | daywork | handedOver | $299k | -$40k | $10,493k | 100 |  |
| 63 | 836 | manager | heavy | fireweed-06 | daywork | handedOver | $372k | -$21k | $10,844k | 100 |  |
| 64 | 843 | manager | heavy | fireweed-06 | daywork | handedOver | $366k | -$21k | $11,219k | 100 |  |
| 65 | 850 | manager | heavy | fireweed-06 | daywork | handedOver | $357k | -$51k | $11,556k | 100 |  |
| 66 | 867 | manager | heavy | fireweed-06 | daywork | handedOver | $360k | $747k | $12,663k | 100 | sent frostbank-05 to the arctic |
| 67 | 874 | manager | heavy | fireweed-06 | daywork | handedOver | $348k | -$84k | $12,957k | 100 |  |
| 68 | 881 | manager | heavy | fireweed-06 | daywork | handedOver | $338k | -$144k | $13,181k | 100 |  |
| 69 | 893 | manager | heavy | coldspring-08 | daywork | handedOver | $269k | $225k | $13,676k | 100 | sent frostbank-01 to the arctic |
| 70 | 914 | manager | heavy | ossara-06 | daywork | handedOver | $429k | $768k | $14,873k | 100 | sent frostbank-04 to the arctic |
| 71 | 928 | manager | heavy | ossara-02 | daywork | handedOver | $544k | $314k | $15,731k | 100 | sent frostbank-02 to the arctic |
| 72 | 944 | manager | heavy | ossara-07 | daywork | handedOver | $482k | $181k | $16,394k | 100 | sent frostbank-01 to the arctic |
| 73 | 957 | manager | heavy | ossara-07 | daywork | handedOver | $497k | -$37k | $16,855k | 100 |  |
| 74 | 969 | manager | heavy | ossara-07 | daywork | handedOver | $490k | -$44k | $17,301k | 100 |  |
| 75 | 984 | manager | heavy | ossara-06 | daywork | handedOver | $454k | -$50k | $17,704k | 100 |  |
| 76 | 1000 | manager | heavy | ossara-07 | daywork | handedOver | $474k | -$50k | $18,128k | 100 |  |
| 77 | 1017 | manager | heavy | ossara-01 | daywork | handedOver | $393k | -$47k | $18,475k | 100 |  |
| 78 | 1033 | manager | heavy | fireweed-07 | daywork | handedOver | $295k | -$21k | $18,749k | 100 |  |
| 79 | 1040 | manager | heavy | fireweed-07 | daywork | handedOver | $309k | -$21k | $19,067k | 100 |  |
| 80 | 1047 | manager | heavy | fireweed-07 | daywork | handedOver | $299k | -$16k | $19,380k | 100 |  |
| 81 | 1052 | manager | heavy | fireweed-07 | daywork | handedOver | $307k | -$38k | $19,678k | 100 |  |
| 82 | 1066 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $10,402k | $92k | $12,172k | 100 | bought a semi into the fleet; sat in the semi; sent coldspring-03 to the heavy |
| 83 | 1083 | manager | semi | greybanks-07 | turnkey | handedOver | $841k | $156k | $11,819k | 100 | bought heatedFloor; fitted gasDetector to the fleet's arctic; built the training yard; sent esker-05 to the heavy |
| 84 | 1096 | manager | semi | greybanks-07 | turnkey | handedOver | -$329k | $135k | $11,361k | 100 | bought shakers; fitted ironRoughneck to the fleet's arctic; sponsored rink; sent coldspring-03 to the heavy |
| 85 | 1112 | manager | semi | greybanks-08 | daywork | handedOver | $1,869k | $128k | $13,087k | 100 | bought extraPump; fitted extraPump to the fleet's arctic; sent coldspring-07 to the heavy |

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
| 44 | 616 | manager | heavy | ossara-06 | daywork | handedOver | $436k |  | $3,742k | 100 | bought mpd |
| 45 | 629 | manager | heavy | fireweed-08 | turnkey | handedOver | $730k |  | $4,472k | 100 |  |
| 46 | 636 | manager | heavy | fireweed-08 | turnkey | handedOver | $710k |  | $5,212k | 100 |  |
| 47 | 642 | manager | heavy | fireweed-08 | turnkey | handedOver | $726k |  | $5,968k | 100 |  |
| 48 | 658 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $2,200k | $114k | $4,282k | 100 | bought a arctic into the fleet; sat in the arctic; sent coldspring-02 to the heavy |
| 49 | 676 | manager | heavy | ossara-04 | daywork | handedOver | $357k | -$51k | $4,508k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 50 | 693 | manager | heavy | ossara-05 | daywork | handedOver | $363k | -$45k | $4,826k | 100 |  |
| 51 | 709 | manager | heavy | ossara-03 | daywork | handedOver | $279k | -$42k | $5,063k | 100 |  |
| 52 | 723 | manager | heavy | fireweed-07 | daywork | handedOver | $265k | -$20k | $5,307k | 100 |  |
| 53 | 729 | manager | heavy | fireweed-07 | daywork | handedOver | $271k | -$20k | $5,588k | 100 |  |
| 54 | 736 | manager | heavy | fireweed-07 | daywork | handedOver | $304k | -$19k | $5,903k | 100 |  |
| 55 | 743 | manager | heavy | fireweed-07 | daywork | handedOver | $309k | -$39k | $6,204k | 100 |  |
| 56 | 756 | manager | heavy | ossara-02 | daywork | handedOver | $360k | -$50k | $6,513k | 100 |  |
| 57 | 772 | manager | heavy | ossara-07 | daywork | handedOver | $389k | -$40k | $6,862k | 100 |  |
| 58 | 786 | manager | heavy | ossara-03 | daywork | handedOver | $477k | -$40k | $7,299k | 100 |  |
| 59 | 799 | manager | heavy | fireweed-07 | daywork | handedOver | $269k | -$17k | $7,551k | 100 |  |
| 60 | 805 | manager | heavy | fireweed-07 | daywork | handedOver | $270k | -$36k | $7,815k | 100 |  |
| 61 | 817 | manager | heavy | fireweed-05 | daywork | handedOver | $263k | -$22k | $8,057k | 100 |  |
| 62 | 824 | manager | heavy | fireweed-05 | daywork | handedOver | $266k | -$16k | $8,337k | 100 |  |
| 63 | 829 | manager | heavy | fireweed-05 | daywork | handedOver | $262k | -$42k | $8,587k | 100 |  |
| 64 | 843 | manager | heavy | fireweed-06 | daywork | handedOver | $277k | -$22k | $8,843k | 100 |  |
| 65 | 850 | manager | heavy | fireweed-06 | daywork | handedOver | $277k | -$45k | $9,105k | 100 |  |
| 66 | 865 | manager | heavy | coldspring-05 | daywork | handedOver | $58k | $804k | $9,967k | 100 | sent frostbank-06 to the arctic |
| 67 | 884 | manager | heavy | coldspring-08 | daywork | handedOver | $100k | $177k | $10,244k | 100 | sent frostbank-01 to the arctic |
| 68 | 904 | manager | heavy | coldspring-03 | daywork | handedOver | $102k | $857k | $11,203k | 100 | sent frostbank-06 to the arctic |
| 69 | 918 | manager | heavy | fireweed-03 | daywork | handedOver | $245k | $777k | $12,224k | 100 | sent frostbank-06 to the arctic |
| 70 | 925 | manager | heavy | fireweed-03 | daywork | handedOver | $247k | -$85k | $12,417k | 100 |  |
| 71 | 932 | manager | heavy | fireweed-03 | daywork | handedOver | $255k | -$174k | $12,528k | 100 |  |
| 72 | 946 | manager | heavy | ossara-04 | daywork | handedOver | $406k | $155k | $13,089k | 100 | sent frostbank-01 to the arctic |
| 73 | 964 | manager | heavy | ossara-07 | daywork | handedOver | $400k | -$39k | $13,450k | 100 |  |
| 74 | 977 | manager | heavy | ossara-05 | daywork | handedOver | $362k | -$38k | $13,774k | 100 |  |
| 75 | 990 | manager | heavy | ossara-06 | daywork | handedOver | $356k | -$41k | $14,089k | 100 |  |
| 76 | 1003 | manager | heavy | ossara-04 | daywork | handedOver | $359k | -$49k | $14,399k | 100 |  |
| 77 | 1020 | manager | heavy | ossara-05 | daywork | handedOver | $355k | -$40k | $14,714k | 100 |  |
| 78 | 1033 | manager | heavy | ossara-01 | daywork | handedOver | $317k | -$43k | $14,989k | 100 |  |
| 79 | 1047 | manager | heavy | ossara-08 | daywork | handedOver | $307k | -$57k | $15,239k | 100 |  |
| 80 | 1066 | manager | heavy | ossara-07 | daywork | handedOver | $396k | -$37k | $15,599k | 100 |  |
| 81 | 1078 | manager | heavy | fireweed-08 | turnkey | handedOver | $720k | -$21k | $16,297k | 100 |  |
| 82 | 1086 | manager | heavy | fireweed-08 | turnkey | handedOver | $715k | -$21k | $17,022k | 100 |  |
| 83 | 1092 | manager | heavy | fireweed-08 | turnkey | handedOver | $715k | -$36k | $17,731k | 100 |  |
| 84 | 1104 | manager | heavy | ossara-06 | daywork | handedOver | $347k | -$44k | $18,034k | 100 |  |
| 85 | 1119 | manager | heavy | fireweed-08 | turnkey | handedOver | $714k | -$19k | $18,729k | 100 |  |
| 86 | 1125 | manager | heavy | fireweed-08 | turnkey | handedOver | $712k | -$20k | $19,451k | 100 |  |
| 87 | 1132 | manager | heavy | fireweed-08 | turnkey | handedOver | $728k | -$43k | $20,166k | 100 |  |
| 88 | 1147 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $6,774k | $364k | $9,303k | 100 | bought a semi into the fleet; sat in the semi; sent ossara-07 to the heavy |
| 89 | 1168 | manager | semi | greybanks-07 | daywork | handedOver | $2,303k | $98k | $11,634k | 100 | bought heatedFloor; sent esker-06 to the heavy |
| 90 | 1185 | manager | semi | greybanks-08 | daywork | handedOver | $1,870k | $123k | $13,454k | 100 | bought shakers; fitted gasDetector to the fleet's arctic; sponsored rink; sent esker-06 to the heavy |
| 91 | 1198 | manager | semi | greybanks-09 | turnkey | handedOver | $5,396k | -$24k | $17,287k | 100 | bought extraPump; fitted ironRoughneck to the fleet's arctic; built the training yard; sponsored fireHall; sent esker-02 to the heavy |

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
| 41 | 573 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,394k |  | $1,958k | 100 | bought mpd; bought heavy rig for $1600k |
| 42 | 592 | manager | heavy | ossara-06 | daywork | handedOver | $389k |  | $2,278k | 100 | bought heatedFloor |
| 43 | 606 | manager | heavy | ossara-06 | daywork | handedOver | $484k |  | $2,681k | 100 | bought shakers |
| 44 | 620 | manager | heavy | ossara-07 | daywork | handedOver | $442k |  | $3,003k | 100 | bought ironRoughneck |
| 45 | 633 | manager | heavy | fireweed-06 | daywork | handedOver | $294k |  | $3,188k | 100 | bought extraPump |
| 46 | 640 | manager | heavy | fireweed-06 | daywork | handedOver | $307k |  | $3,525k | 100 |  |
| 47 | 656 | manager | heavy | ossara-05 | daywork | handedOver | $386k |  | $3,791k | 100 | bought hiTempMwd |
| 48 | 669 | manager | heavy | fireweed-07 | daywork | handedOver | $267k |  | $2,557k | 100 | bought mpd |
| 49 | 675 | manager | heavy | fireweed-07 | daywork | handedOver | $273k |  | $2,860k | 100 |  |
| 50 | 682 | manager | heavy | fireweed-07 | daywork | handedOver | $273k |  | $3,163k | 100 |  |
| 51 | 688 | manager | heavy | fireweed-07 | daywork | handedOver | $258k |  | $3,451k | 100 |  |
| 52 | 701 | manager | heavy | ossara-07 | daywork | handedOver | $384k |  | $3,836k | 100 |  |
| 53 | 713 | manager | heavy | ossara-08 | daywork | handedOver | $317k |  | $4,153k | 100 |  |
| 54 | 729 | manager | heavy | fireweed-08 | turnkey | handedOver | $708k |  | $4,861k | 100 |  |
| 55 | 736 | manager | heavy | fireweed-08 | turnkey | handedOver | $721k |  | $5,612k | 100 |  |
| 56 | 743 | manager | heavy | fireweed-08 | turnkey | handedOver | $731k |  | $6,373k | 100 |  |
| 57 | 757 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $859k | $131k | $3,363k | 100 | bought a arctic into the fleet; sat in the arctic; sent coldspring-06 to the heavy |
| 58 | 774 | manager | heavy | ossara-04 | daywork | handedOver | $375k | -$42k | $3,615k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 59 | 788 | manager | heavy | fireweed-07 | daywork | handedOver | $269k | -$19k | $3,865k | 100 |  |
| 60 | 795 | manager | heavy | fireweed-07 | daywork | handedOver | $265k | -$45k | $4,115k | 100 |  |
| 61 | 810 | manager | heavy | fireweed-05 | daywork | handedOver | $268k | -$19k | $4,364k | 100 |  |
| 62 | 816 | manager | heavy | fireweed-05 | daywork | handedOver | $264k | -$36k | $4,622k | 100 |  |
| 63 | 828 | manager | heavy | coldspring-08 | daywork | handedOver | $243k | -$57k | $4,808k | 100 |  |
| 64 | 847 | manager | heavy | fireweed-04 | daywork | handedOver | $242k | -$19k | $5,031k | 100 |  |
| 65 | 853 | manager | heavy | fireweed-04 | daywork | handedOver | $235k | -$21k | $5,276k | 100 |  |
| 66 | 860 | manager | heavy | fireweed-04 | daywork | handedOver | $236k | -$178k | $5,363k | 100 |  |
| 67 | 875 | manager | heavy | esker-07 | daywork | handedOver | $237k | $613k | $6,213k | 100 | sent frostbank-05 to the arctic |
| 68 | 888 | manager | heavy | fireweed-05 | daywork | handedOver | $154k | $176k | $6,544k | 94 | sent frostbank-01 to the arctic |
| 69 | 894 | manager | heavy | fireweed-05 | daywork | handedOver | $294k | -$187k | $6,681k | 96 |  |
| 70 | 910 | manager | heavy | fireweed-04 | daywork | handedOver | $263k | $589k | $7,533k | 99 | sent frostbank-05 to the arctic |
| 71 | 915 | manager | heavy | fireweed-04 | daywork | handedOver | $263k | -$75k | $7,751k | 100 |  |
| 72 | 922 | manager | heavy | fireweed-04 | daywork | handedOver | $263k | -$202k | $7,841k | 100 |  |
| 73 | 939 | manager | heavy | ossara-02 | daywork | handedOver | $384k |  | $8,225k | 100 | sent frostbank-02 to the arctic |
| 74 | 951 | manager | heavy | ossara-07 | daywork | handedOver | $398k | -$45k | $8,815k | 100 | left a call-out to the crew |
| 75 | 966 | manager | heavy | ossara-07 | daywork | handedOver | $392k | -$46k | $9,162k | 100 |  |
| 76 | 982 | manager | heavy | ossara-05 | daywork | handedOver | $360k | -$53k | $9,469k | 100 |  |
| 77 | 999 | manager | heavy | ossara-07 | daywork | handedOver | $393k | -$40k | $9,822k | 100 |  |
| 78 | 1013 | manager | heavy | ossara-07 | daywork | handedOver | $509k | -$43k | $10,288k | 97 |  |
| 79 | 1027 | manager | heavy | fireweed-08 | turnkey | handedOver | $706k | -$18k | $10,976k | 99 |  |
| 80 | 1033 | manager | heavy | fireweed-08 | turnkey | handedOver | $718k | -$21k | $11,703k | 100 |  |
| 81 | 1040 | manager | heavy | fireweed-08 | turnkey | handedOver | -$1,144k | -$28k | $10,561k | 91 |  |
| 82 | 1049 | manager | heavy | fireweed-08 | turnkey | handedOver | $724k | -$47k | $11,268k | 93 |  |
| 83 | 1065 | manager | heavy | ossara-06 | daywork | handedOver | $468k | -$43k | $11,693k | 94 |  |
| 84 | 1079 | manager | heavy | fireweed-06 | daywork | handedOver | $311k | -$17k | $11,986k | 96 |  |
| 85 | 1085 | manager | heavy | fireweed-06 | daywork | handedOver | $313k | -$35k | $12,294k | 98 |  |
| 86 | 1097 | manager | heavy | ossara-02 | daywork | handedOver | $386k | -$36k | $12,644k | 100 |  |
| 87 | 1109 | manager | heavy | fireweed-08 | turnkey | handedOver | $731k | -$16k | $13,359k | 100 |  |
| 88 | 1114 | manager | heavy | fireweed-08 | turnkey | handedOver | $731k | -$16k | $14,104k | 100 |  |
| 89 | 1120 | manager | heavy | fireweed-08 | turnkey | handedOver | $706k | -$46k | $14,793k | 100 |  |
| 90 | 1135 | manager | heavy | ossara-04 | daywork | handedOver | $360k | -$41k | $15,112k | 100 |  |
| 91 | 1149 | manager | heavy | ossara-04 | daywork | handedOver | $356k | -$45k | $15,424k | 100 |  |
| 92 | 1163 | manager | heavy | fireweed-05 | daywork | handedOver | $260k | -$18k | $15,665k | 100 |  |
| 93 | 1170 | manager | heavy | fireweed-05 | daywork | handedOver | $263k | -$19k | $15,940k | 100 |  |
| 94 | 1176 | manager | heavy | fireweed-05 | daywork | handedOver | $260k | -$20k | $16,210k | 100 |  |
| 95 | 1182 | manager | heavy | fireweed-05 | daywork | handedOver | $258k | -$42k | $16,456k | 100 |  |
| 96 | 1196 | manager | heavy | coldspring-07 | daywork | handedOver | $150k | -$39k | $16,567k | 100 |  |
| 97 | 1209 | manager | heavy | coldspring-05 | daywork | handedOver | $117k | -$49k | $16,635k | 100 |  |
| 98 | 1226 | manager | heavy | fireweed-05 | daywork | handedOver | $265k | $590k | $17,489k | 100 | sent frostbank-04 to the arctic |
| 99 | 1232 | manager | heavy | fireweed-05 | daywork | handedOver | $269k | -$80k | $17,708k | 100 |  |
| 100 | 1239 | manager | heavy | fireweed-05 | daywork | handedOver | $270k | -$173k | $17,834k | 100 |  |
| 101 | 1253 | manager | heavy | coldspring-08 | daywork | handedOver | $208k | $240k | $18,282k | 100 | sent frostbank-02 to the arctic |
| 102 | 1268 | manager | heavy | fireweed-07 | daywork | handedOver | $272k | $570k | $19,124k | 100 | sent frostbank-03 to the arctic |
| 103 | 1275 | manager | heavy | fireweed-07 | daywork | handedOver | $268k | -$69k | $19,353k | 100 |  |
| 104 | 1281 | manager | heavy | fireweed-07 | daywork | handedOver | $297k | -$162k | $19,518k | 100 |  |
| 105 | 1295 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $9,947k | $1,278k | $12,743k | 100 | bought a semi into the fleet; sat in the semi; sent frostbank-06 to the arctic; sent ossara-01 to the heavy |
| 106 | 1312 | manager | semi | greybanks-09 | daywork | handedOver | $3,039k | $353k | $14,737k | 100 | bought heatedFloor; fitted gasDetector to the fleet's arctic; built the training yard; sponsored rink; sent ossara-01 to the heavy; sent frostbank-01 to the arctic |
| 107 | 1330 | manager | semi | greybanks-08 | turnkey | handedOver | $3,446k | $352k | $18,394k | 100 | left a call-out to the crew; bought shakers; fitted ironRoughneck to the fleet's arctic; sponsored fireHall; sent ossara-06 to the heavy |
| 108 | 1347 | manager | semi | greybanks-09 | turnkey | handedOver | $2,484k | $295k | $20,765k | 100 | bought extraPump; fitted extraPump to the fleet's arctic; sponsored bursary; sent ossara-04 to the heavy |

</details>

