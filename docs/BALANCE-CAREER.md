# Balance: a whole career

Written by `BALANCE_REGION=career npm run balance` (tests/balance/career-run.ts). Do not edit by hand.

3 careers, each a careful player from a new Sundog (relief driller, the single, $15k) for up to 200 steps or three wells past the finale. The player takes the hardest well its own rig can drill, on whichever contract pays best at par; buys kit in the careful order and the next land rig while keeping a reserve; as Rig manager sends idle fleet rigs board wells, buys the rig the next legend needs into the fleet and sits in it, and takes every legend its rig can drill; then, keeping three reserves back, fits out its stacked fleet rigs, builds the training yard and signs the sponsorships; waits out spring breakup; leaves call-outs to the crew. Every well is played by the balance bot's careful driver.

## The careers

| Career | Steps | Wells | Days | Wells a year (yr 1, 2, 3...) | Driller | Senior | Toolpush | Manager | Legends | Finale | Hands quit | Money at end | Rep |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | 66 | 65 | 997 | 24, 27, 14 | well 3 (day 25) | well 8 (day 88) | well 16 (day 199) | well 26 (day 385) | 6 of 6 | day 945 | 1 | $5,323k | 88 |
| whole-1 | 58 | 56 | 945 | 23, 22, 11 | well 3 (day 24) | well 8 (day 94) | well 18 (day 293) | well 28 (day 433) | 6 of 6 | day 886 | 1 | $5,247k | 99 |
| whole-2 | 59 | 58 | 894 | 24, 25, 9 | well 3 (day 27) | well 8 (day 95) | well 16 (day 257) | well 27 (day 402) | 6 of 6 | day 835 | 0 | $4,183k | 100 |

## Land rigs: payback

Net cost (price less the trade-in) over the extra profit a well on the new rig made, comparing the player’s 8 wells before and after the purchase (legends left out).

| Career | Rig | At well | Net cost | Profit a well before | After | Payback, wells |
| --- | --- | --- | --- | --- | --- | --- |
| whole-0 | double | 15 | $190k | $86k | $102k | 11.5 |
| whole-0 | triple | 28 | $640k | $108k | $137k | 22.2 |
| whole-0 | heavy | 42 | $1,600k | $275k | $522k | 6.5 |
| whole-1 | triple | 36 | $640k | $103k | $472k | 1.7 |
| whole-1 | heavy | 40 | $2,410k | $205k | $632k | 5.6 |
| whole-2 | triple | 28 | $640k | $132k | $74k | never |
| whole-2 | heavy | 40 | $1,600k | $152k | $794k | 2.5 |

## Late money

Where a Rig manager’s money went (late-career update): rigs bought into the fleet, kit fitted to fleet rigs, top-tier kit (managed pressure drilling) on any rig, the training yard, and the yard’s and sponsorships’ day rates. The fleet’s net is what its rigs earned less their stacked days, from Rig manager on.

| Career | Money at Manager | Fleet rigs | Fleet kit | Top-tier kit | Yard | Company upkeep | Fleet net | Sponsorships at end | Money at end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | $838k | $7,200k | $460k | $3,000k | $1,200k | $332k | $3,701k | 3 | $5,323k |
| whole-1 | $680k | $7,200k | $460k | $1,500k | $1,200k | $111k | $3,366k | 1 | $5,247k |
| whole-2 | $1,010k | $7,200k | $460k | $3,000k | $1,200k | $385k | $180k | 3 | $4,183k |

## Legends

| Career | Legend | Handed over on day | Tries |
| --- | --- | --- | --- |
| whole-0 | legend-esker | 414 | 1 |
| whole-0 | legend-coldspring | 431 | 1 |
| whole-0 | legend-fireweed | 448 | 1 |
| whole-0 | legend-ossara | 581 | 1 |
| whole-0 | legend-frostbank | 755 | 2 |
| whole-0 | legend-greybanks | 945 | 1 |
| whole-1 | legend-esker | 472 | 2 |
| whole-1 | legend-coldspring | 567 | 1 |
| whole-1 | legend-fireweed | 637 | 1 |
| whole-1 | legend-ossara | 675 | 1 |
| whole-1 | legend-frostbank | 810 | 1 |
| whole-1 | legend-greybanks | 886 | 1 |
| whole-2 | legend-esker | 432 | 1 |
| whole-2 | legend-coldspring | 454 | 1 |
| whole-2 | legend-fireweed | 468 | 1 |
| whole-2 | legend-ossara | 589 | 1 |
| whole-2 | legend-frostbank | 671 | 1 |
| whole-2 | legend-greybanks | 835 | 1 |

## The named hands

| Career | First "trusts" (career day, by hand) | Moved on |
| --- | --- | --- |
| whole-0 | gord 199, noor 199, shay 199, mitch 199 | mitch (day 972) |
| whole-1 | gord 320, noor 320, shay 320, mitch 363 | mitch (day 729) |
| whole-2 | gord 187, noor 187, shay 187, mitch 187 | none |

## Well by well

<details><summary>whole-0</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $17k |  | $32k | 26 |  |
| 2 | 13 | relief | single | esker-03 | daywork | handedOver | $24k |  | $56k | 30 |  |
| 3 | 25 | driller | single | esker-09 | daywork | handedOver | $53k |  | $109k | 34 | promoted to driller |
| 4 | 38 | driller | single | esker-05 | footage | handedOver | $88k |  | $197k | 37 |  |
| 5 | 50 | driller | single | esker-04 | footage | handedOver | $100k |  | $256k | 40 | bought pvt |
| 6 | 66 | driller | single | esker-04 | footage | handedOver | $79k |  | $275k | 40 | bought gasDetector |
| 7 | 78 | driller | single | esker-02 | daywork | handedOver | $18k |  | $224k | 43 | bought heatedFloor |
| 8 | 88 | senior | triple | coldspring-01 | daywork | handedOver | $119k |  | $262k | 46 | bought shakers; promoted to senior |
| 9 | 101 | senior | single | esker-04 | footage | handedOver | $99k |  | $242k | 50 | bought ironRoughneck |
| 10 | 111 | senior | single | esker-02 | daywork | handedOver | $29k |  | $271k | 54 |  |
| 11 | 126 | senior | triple | coldspring-04 | daywork | handedOver | $169k |  | $300k | 58 | bought autodriller |
| 12 | 145 | senior | single | esker-04 | footage | handedOver | $97k |  | $287k | 61 | bought extraPump |
| 13 | 161 | senior | single | esker-02 | daywork | handedOver | $27k |  | $314k | 64 |  |
| 14 | 172 | senior | triple | coldspring-02 | daywork | handedOver | $127k |  | $441k | 66 |  |
| 15 | 185 | senior | double | esker-11 | footage | handedOver | $68k |  | $318k | 68 | bought double rig for $190k |
| 16 | 199 | toolpush | double | esker-10 | footage | handedOver | $68k |  | $316k | 70 | bought heatedFloor; promoted to toolpush |
| 17 | 211 | toolpush | double | breakup: breakup, 49 days |  |  | $0k |  | $138k | 70 | bought shakers |
| 18 | 260 | toolpush | triple | coldspring-07 | daywork | handedOver | $178k |  | $316k | 73 |  |
| 19 | 277 | toolpush | double | esker-11 | footage | handedOver | $49k |  | $365k | 74 |  |
| 20 | 291 | toolpush | double | esker-11 | footage | handedOver | $85k |  | $331k | 75 | bought ironRoughneck |
| 21 | 306 | toolpush | triple | coldspring-06 | daywork | handedOver | $197k |  | $527k | 76 |  |
| 22 | 324 | toolpush | double | esker-11 | footage | handedOver | $100k |  | $488k | 77 | bought autodriller |
| 23 | 335 | toolpush | double | esker-11 | footage | handedOver | $72k |  | $450k | 78 | bought extraPump |
| 24 | 345 | toolpush | triple | coldspring-08 | daywork | handedOver | $88k |  | $538k | 79 |  |
| 25 | 361 | toolpush | double | esker-11 | footage | handedOver | $75k |  | $612k | 80 |  |
| 26 | 374 | toolpush | double | esker-11 | footage | handedOver | $93k |  | $705k | 81 |  |
| 27 | 385 | manager | triple | coldspring-07 | daywork | handedOver | $133k |  | $838k | 82 | promoted to manager |
| 28 | 400 | manager | single | legend: legend-esker | turnkey | handedOver | $215k |  | $1,054k | 85 |  |
| 29 | 414 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,134k |  | $1,548k | 88 | bought triple rig for $640k |
| 30 | 431 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,094k |  | $2,572k | 92 | bought heatedFloor |
| 31 | 448 | manager | triple | fireweed-07 | daywork | handedOver | $232k |  | $2,724k | 94 | bought shakers |
| 32 | 456 | manager | triple | fireweed-07 | daywork | handedOver | $186k |  | $2,941k | 95 |  |
| 33 | 467 | manager | triple | coldspring-07 | footage | handedOver | -$82k |  | $2,739k | 97 | bought ironRoughneck |
| 34 | 485 | manager | triple | coldspring-08 | footage | handedOver | $46k |  | $2,675k | 99 | bought extraPump |
| 35 | 503 | manager | triple | fireweed-03 | daywork | handedOver | $217k |  | $2,772k | 100 | bought hiTempMwd |
| 36 | 509 | manager | triple | fireweed-03 | daywork | handedOver | $222k |  | $3,025k | 100 |  |
| 37 | 514 | manager | triple | fireweed-03 | daywork | handedOver | $214k |  | $3,269k | 100 |  |
| 38 | 521 | manager | triple | fireweed-03 | daywork | handedOver | $216k |  | $3,515k | 100 |  |
| 39 | 534 | manager | triple | fireweed-06 | turnkey | handedOver | $334k |  | $2,349k | 100 | bought mpd |
| 40 | 540 | manager | triple | fireweed-06 | turnkey | handedOver | $348k |  | $2,727k | 100 |  |
| 41 | 547 | manager | triple | fireweed-06 | turnkey | handedOver | $323k |  | $3,080k | 100 |  |
| 42 | 554 | manager | triple | fireweed-06 | turnkey | handedOver | $328k |  | $3,438k | 100 |  |
| 43 | 566 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,421k |  | $3,259k | 100 | bought heavy rig for $1600k |
| 44 | 581 | manager | heavy | ossara-11 | daywork | handedOver | $491k |  | $3,680k | 100 | bought heatedFloor |
| 45 | 601 | manager | heavy | ossara-10 | daywork | handedOver | $940k |  | $4,539k | 100 | bought shakers |
| 46 | 622 | manager | heavy | ossara-06 | daywork | handedOver | $524k |  | $4,943k | 100 | bought ironRoughneck |
| 47 | 636 | manager | arctic | legend: legend-frostbank | turnkey | lost | -$3,481k | $380k | -$2,268k | 71 | bought extraPump; bought a arctic into the fleet; sat in the arctic; sent ossara-01 to the heavy |
| 48 | 656 | manager | heavy | ossara-02 | daywork | handedOver | $614k | -$35k | -$1,693k | 75 | sat in the fleet's heavy (nothing for the arctic) |
| 49 | 669 | manager | heavy | ossara-03 | daywork | handedOver | $224k | -$53k | -$1,526k | 75 | sat in the fleet's arctic; sat in the fleet's heavy (nothing for the arctic) |
| 50 | 689 | manager | heavy | ossara-01 | daywork | handedOver | $340k | -$48k | -$1,236k | 76 | sat in the fleet's arctic; sat in the fleet's heavy (nothing for the arctic) |
| 51 | 707 | manager | heavy | ossara-02 | daywork | handedOver | $469k | -$45k | -$814k | 76 | sat in the fleet's arctic; sat in the fleet's heavy (nothing for the arctic) |
| 52 | 724 | manager | heavy | ossara-03 | daywork | handedOver | $376k | -$40k | -$479k | 78 | sat in the fleet's arctic; sat in the fleet's heavy (nothing for the arctic) |
| 53 | 738 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,687k | $269k | $1,476k | 82 | sat in the fleet's arctic; sent coldspring-07 to the heavy |
| 54 | 756 | manager | heavy | ossara-07 | daywork | handedOver | $482k | -$42k | $1,835k | 88 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 55 | 771 | manager | heavy | ossara-09 | daywork | handedOver | $458k | -$60k | $2,114k | 88 | bought hiTempMwd |
| 56 | 790 | manager | heavy | ossara-06 | daywork | handedOver | $546k | -$46k | $1,113k | 90 | bought mpd |
| 57 | 806 | manager | heavy | ossara-11 | daywork | handedOver | $929k | -$64k | $1,978k | 94 |  |
| 58 | 827 | manager | heavy | ossara-10 | daywork | handedOver | $401k | -$59k | $2,320k | 95 |  |
| 59 | 847 | manager | heavy | ossara-09 | daywork | handedOver | $859k | -$61k | $3,118k | 97 |  |
| 60 | 867 | manager | heavy | ossara-09 | daywork | handedOver | $756k | $643k | $4,517k | 95 | sent frostbank-05 to the arctic |
| 61 | 883 | manager | heavy | ossara-10 | daywork | handedOver | $878k | $428k | $5,823k | 98 | sent frostbank-05 to the arctic |
| 62 | 902 | manager | heavy | ossara-09 | daywork | handedOver | $854k | $186k | $6,863k | 100 | sent frostbank-04 to the arctic |
| 63 | 923 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $6,773k | $285k | $7,922k | 100 | sent frostbank-02 to the arctic |
| 64 | 945 | manager | heavy | ossara-10 | daywork | handedOver | $356k | $1,407k | $5,109k | 100 | bought a heavy into the fleet; fitted gasDetector to the fleet's arctic; fitted pvt to the fleet's heavy; built the training yard; sponsored rink; sent ossara-07 to the heavy; sent frostbank-05 to the arctic |
| 65 | 963 | manager | heavy | ossara-11 | daywork | lost | -$348k | $249k | $4,706k | 85 | fitted ironRoughneck to the fleet's arctic; fitted gasDetector to the fleet's heavy; sponsored fireHall; sent ossara-02 to the heavy |
| 66 | 982 | manager | heavy | ossara-07 | daywork | handedOver | $524k | $406k | $5,323k | 88 | fitted extraPump to the fleet's arctic; fitted heatedFloor to the fleet's heavy; sponsored bursary; sent ossara-03 to the heavy |

</details>

<details><summary>whole-1</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $17k |  | $32k | 26 |  |
| 2 | 13 | relief | single | esker-03 | daywork | handedOver | $23k |  | $55k | 30 |  |
| 3 | 24 | driller | single | esker-09 | daywork | handedOver | $55k |  | $110k | 34 | promoted to driller |
| 4 | 35 | driller | single | esker-05 | footage | handedOver | $89k |  | $199k | 37 |  |
| 5 | 49 | driller | single | esker-03 | daywork | handedOver | $23k |  | $182k | 40 | bought pvt |
| 6 | 63 | driller | single | esker-04 | footage | handedOver | $52k |  | $175k | 40 | bought gasDetector |
| 7 | 79 | driller | single | esker-04 | footage | handedOver | $43k |  | $218k | 40 |  |
| 8 | 94 | senior | triple | coldspring-01 | daywork | handedOver | $120k |  | $268k | 40 | bought heatedFloor; promoted to senior |
| 9 | 106 | senior | single | esker-02 | footage | handedOver | $20k |  | $208k | 43 | bought shakers |
| 10 | 119 | senior | single | esker-04 | footage | handedOver | $77k |  | $284k | 46 |  |
| 11 | 132 | senior | triple | coldspring-02 | daywork | handedOver | $135k |  | $299k | 49 | bought ironRoughneck |
| 12 | 148 | senior | single | esker-02 | daywork | handedOver | $24k |  | $183k | 53 | bought autodriller |
| 13 | 161 | senior | single | esker-04 | footage | handedOver | $96k |  | $278k | 57 |  |
| 14 | 177 | senior | triple | coldspring-05 | daywork | handedOver | $147k |  | $315k | 59 | bought extraPump |
| 15 | 194 | senior | single | esker-04 | footage | handedOver | $92k |  | $407k | 61 |  |
| 16 | 207 | senior | double | breakup: breakup, 57 days |  |  | $0k |  | $103k | 61 | bought double rig for $190k |
| 17 | 264 | senior | double | esker-11 | footage | handedOver | $68k |  | $171k | 63 |  |
| 18 | 278 | senior | double | esker-11 | footage | handedOver | $100k |  | $271k | 65 |  |
| 19 | 293 | toolpush | double | esker-07 | footage | handedOver | $59k |  | $260k | 70 | bought heatedFloor; promoted to toolpush |
| 20 | 306 | toolpush | double | esker-11 | footage | handedOver | $68k |  | $328k | 72 |  |
| 21 | 320 | toolpush | triple | coldspring-04 | daywork | handedOver | $167k |  | $416k | 74 | bought shakers |
| 22 | 336 | toolpush | double | esker-11 | footage | handedOver | $46k |  | $342k | 75 | bought ironRoughneck |
| 23 | 348 | toolpush | double | esker-11 | footage | handedOver | $111k |  | $313k | 76 | bought autodriller |
| 24 | 363 | toolpush | triple | coldspring-02 | daywork | handedOver | $131k |  | $333k | 77 | bought extraPump |
| 25 | 379 | toolpush | double | esker-11 | footage | handedOver | $73k |  | $406k | 78 |  |
| 26 | 393 | toolpush | double | esker-11 | footage | handedOver | $90k |  | $496k | 79 |  |
| 27 | 408 | toolpush | triple | coldspring-05 | daywork | handedOver | $104k |  | $601k | 80 |  |
| 28 | 422 | toolpush | double | esker-11 | footage | handedOver | $8k |  | $608k | 80 |  |
| 29 | 433 | manager | double | esker-10 | footage | handedOver | $72k |  | $680k | 81 | promoted to manager |
| 30 | 446 | manager | single | legend: legend-esker | turnkey | lost | -$451k |  | $228k | 51 |  |
| 31 | 457 | manager | single | legend: legend-esker | turnkey | handedOver | $251k |  | $479k | 59 |  |
| 32 | 472 | manager | double | esker-07 | footage | handedOver | $180k |  | $659k | 61 |  |
| 33 | 488 | manager | triple | coldspring-01 | daywork | handedOver | $87k |  | $746k | 58 |  |
| 34 | 506 | manager | double | esker-06 | footage | handedOver | $103k |  | $849k | 62 |  |
| 35 | 519 | manager | double | esker-10 | footage | handedOver | $69k |  | $919k | 64 |  |
| 36 | 534 | manager | triple | coldspring-04 | daywork | handedOver | $105k |  | $1,024k | 68 |  |
| 37 | 547 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,022k |  | $1,406k | 67 | bought triple rig for $640k |
| 38 | 567 | manager | triple | breakup: breakup, 53 days |  |  | $0k |  | $1,166k | 67 | bought heatedFloor |
| 39 | 620 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,174k |  | $2,260k | 74 | bought shakers |
| 40 | 637 | manager | triple | fireweed-08 | turnkey | handedOver | $434k |  | $2,574k | 76 | bought ironRoughneck |
| 41 | 643 | manager | triple | fireweed-08 | turnkey | handedOver | $429k |  | $3,034k | 88 |  |
| 42 | 658 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,146k |  | $1,659k | 91 | bought extraPump; bought heavy rig for $2410k |
| 43 | 675 | manager | heavy | ossara-06 | daywork | handedOver | $794k |  | $2,383k | 93 | bought heatedFloor |
| 44 | 690 | manager | heavy | ossara-08 | daywork | handedOver | $287k |  | $2,591k | 99 | bought shakers |
| 45 | 705 | manager | heavy | ossara-02 | daywork | handedOver | $416k |  | $2,886k | 100 | bought ironRoughneck |
| 46 | 718 | manager | heavy | fireweed-08 | turnkey | handedOver | $705k |  | $3,481k | 100 | bought extraPump |
| 47 | 725 | manager | heavy | fireweed-08 | turnkey | handedOver | $549k |  | $4,061k | 93 |  |
| 48 | 741 | manager | heavy | ossara-11 | daywork | handedOver | $1,139k |  | $5,079k | 95 | bought hiTempMwd |
| 49 | 760 | manager | heavy | ossara-06 | daywork | handedOver | $531k |  | $4,111k | 97 | bought mpd |
| 50 | 777 | manager | heavy | ossara-07 | daywork | handedOver | $570k |  | $4,681k | 100 |  |
| 51 | 791 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,522k | $1,053k | $3,256k | 100 | bought a arctic into the fleet; sat in the arctic; sent ossara-09 to the heavy |
| 52 | 811 | manager | heavy | ossara-11 | daywork | handedOver | $1,121k | -$48k | $4,249k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 53 | 827 | manager | heavy | ossara-10 | daywork | handedOver | $1,227k | -$61k | $5,415k | 100 |  |
| 54 | 847 | manager | heavy | ossara-09 | daywork | handedOver | $1,232k | -$58k | $6,590k | 100 |  |
| 55 | 866 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $4,412k | $639k | $5,640k | 100 | sent frostbank-05 to the arctic |
| 56 | 886 | manager | heavy | ossara-10 | daywork | handedOver | $521k | $406k | $3,267k | 92 | bought a heavy into the fleet; fitted gasDetector to the fleet's arctic; fitted pvt to the fleet's heavy; sent frostbank-03 to the arctic |
| 57 | 906 | manager | heavy | ossara-09 | daywork | handedOver | $889k | $802k | $3,553k | 95 | fitted ironRoughneck to the fleet's arctic; fitted gasDetector to the fleet's heavy; built the training yard; sent frostbank-03 to the arctic; sent coldspring-08 to the heavy |
| 58 | 924 | manager | heavy | ossara-11 | daywork | handedOver | $1,326k | $633k | $5,247k | 99 | fitted extraPump to the fleet's arctic; fitted heatedFloor to the fleet's heavy; sponsored rink; sent ossara-04 to the heavy; sent frostbank-03 to the arctic |

</details>

<details><summary>whole-2</summary>

| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 0 | relief | single | esker-02 | daywork | handedOver | $19k |  | $34k | 26 |  |
| 2 | 15 | relief | single | esker-03 | daywork | handedOver | $25k |  | $58k | 30 |  |
| 3 | 27 | driller | single | esker-09 | daywork | handedOver | $50k |  | $108k | 34 | promoted to driller |
| 4 | 41 | driller | single | esker-05 | footage | handedOver | $92k |  | $200k | 37 |  |
| 5 | 56 | driller | single | esker-04 | footage | handedOver | $99k |  | $259k | 40 | bought pvt |
| 6 | 71 | driller | single | esker-04 | footage | handedOver | $76k |  | $276k | 43 | bought gasDetector |
| 7 | 83 | driller | single | esker-02 | daywork | handedOver | $18k |  | $224k | 47 | bought heatedFloor |
| 8 | 95 | senior | triple | coldspring-02 | daywork | handedOver | $136k |  | $280k | 50 | bought shakers; promoted to senior |
| 9 | 110 | senior | single | esker-04 | footage | handedOver | $94k |  | $253k | 54 | bought ironRoughneck |
| 10 | 121 | senior | single | esker-02 | daywork | handedOver | $24k |  | $277k | 57 |  |
| 11 | 131 | senior | triple | coldspring-01 | daywork | handedOver | $119k |  | $256k | 59 | bought autodriller |
| 12 | 144 | senior | single | esker-04 | footage | handedOver | $98k |  | $245k | 62 | bought extraPump |
| 13 | 158 | senior | single | esker-02 | footage | handedOver | $31k |  | $275k | 65 |  |
| 14 | 172 | senior | triple | coldspring-02 | daywork | handedOver | $89k |  | $365k | 65 |  |
| 15 | 187 | senior | single | esker-04 | footage | handedOver | $123k |  | $488k | 68 |  |
| 16 | 201 | senior | double | breakup: breakup, 56 days |  |  | $0k |  | $186k | 68 | bought double rig for $190k |
| 17 | 257 | toolpush | double | esker-11 | footage | handedOver | $69k |  | $255k | 70 | promoted to toolpush |
| 18 | 270 | toolpush | triple | coldspring-04 | daywork | handedOver | $116k |  | $371k | 59 |  |
| 19 | 285 | toolpush | double | esker-11 | footage | handedOver | $31k |  | $332k | 59 | bought heatedFloor |
| 20 | 298 | toolpush | double | esker-11 | footage | handedOver | $75k |  | $327k | 61 | bought shakers |
| 21 | 312 | toolpush | triple | coldspring-06 | daywork | handedOver | $243k |  | $449k | 72 | bought ironRoughneck |
| 22 | 326 | toolpush | double | esker-11 | footage | handedOver | $112k |  | $421k | 73 | bought autodriller |
| 23 | 338 | toolpush | double | esker-11 | footage | handedOver | $124k |  | $435k | 74 | bought extraPump |
| 24 | 349 | toolpush | triple | coldspring-05 | daywork | handedOver | $148k |  | $583k | 80 |  |
| 25 | 362 | toolpush | double | esker-11 | footage | handedOver | $117k |  | $701k | 81 |  |
| 26 | 375 | toolpush | double | esker-11 | footage | handedOver | $101k |  | $802k | 82 |  |
| 27 | 390 | toolpush | triple | coldspring-01 | daywork | handedOver | $122k |  | $924k | 85 |  |
| 28 | 402 | manager | double | esker-11 | footage | handedOver | $86k |  | $1,010k | 86 | promoted to manager |
| 29 | 417 | manager | single | legend: legend-esker | turnkey | handedOver | $286k |  | $656k | 90 | bought triple rig for $640k |
| 30 | 432 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,070k |  | $1,656k | 94 | bought heatedFloor |
| 31 | 454 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,135k |  | $2,711k | 98 | bought shakers |
| 32 | 468 | manager | triple | coldspring-05 | footage | handedOver | $137k |  | $2,727k | 100 | bought ironRoughneck |
| 33 | 482 | manager | triple | coldspring-08 | footage | handedOver | -$420k |  | $2,197k | 100 | bought extraPump |
| 34 | 500 | manager | triple | fireweed-07 | daywork | handedOver | $229k |  | $2,306k | 100 | bought hiTempMwd |
| 35 | 505 | manager | triple | fireweed-07 | daywork | handedOver | $234k |  | $2,570k | 100 |  |
| 36 | 511 | manager | triple | fireweed-07 | daywork | handedOver | $190k |  | $2,790k | 100 |  |
| 37 | 516 | manager | triple | fireweed-07 | daywork | handedOver | $238k |  | $3,058k | 100 |  |
| 38 | 533 | manager | triple | coldspring-07 | footage | handedOver | $67k |  | $1,626k | 100 | bought mpd |
| 39 | 550 | manager | triple | fireweed-06 | turnkey | handedOver | $337k |  | $1,963k | 100 |  |
| 40 | 556 | manager | triple | fireweed-06 | turnkey | handedOver | $341k |  | $2,334k | 100 |  |
| 41 | 570 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,150k |  | $1,884k | 100 | bought heavy rig for $1600k |
| 42 | 589 | manager | heavy | ossara-07 | daywork | handedOver | $475k |  | $2,289k | 100 | bought heatedFloor |
| 43 | 603 | manager | heavy | ossara-10 | daywork | handedOver | $1,093k |  | $3,303k | 100 | bought shakers |
| 44 | 621 | manager | heavy | ossara-11 | daywork | handedOver | $1,365k |  | $4,548k | 100 | bought ironRoughneck |
| 45 | 637 | manager | heavy | ossara-04 | daywork | handedOver | $481k |  | $4,919k | 100 | bought extraPump |
| 46 | 654 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,998k | $134k | $2,932k | 100 | bought hiTempMwd; bought a arctic into the fleet; sat in the arctic; sent coldspring-01 to the heavy |
| 47 | 672 | manager | heavy | ossara-02 | daywork | handedOver | $396k | -$39k | $3,209k | 100 | bought shakers; sat in the fleet's heavy (nothing for the arctic) |
| 48 | 685 | manager | heavy | ossara-12 | daywork | handedOver | $955k | -$64k | $2,599k | 100 | bought mpd |
| 49 | 706 | manager | heavy | ossara-08 | daywork | handedOver | $550k | -$41k | $3,108k | 100 |  |
| 50 | 720 | manager | heavy | ossara-07 | daywork | handedOver | $536k | -$40k | $3,604k | 100 |  |
| 51 | 733 | manager | heavy | ossara-11 | daywork | handedOver | $1,163k | -$47k | $4,720k | 100 |  |
| 52 | 749 | manager | heavy | ossara-06 | daywork | handedOver | $533k | -$42k | $5,211k | 100 |  |
| 53 | 763 | manager | heavy | ossara-04 | daywork | handedOver | $394k | -$50k | $5,554k | 100 |  |
| 54 | 779 | manager | heavy | ossara-11 | daywork | handedOver | $894k | -$62k | $6,386k | 100 |  |
| 55 | 800 | manager | heavy | ossara-09 | daywork | handedOver | $848k | -$51k | $7,184k | 100 |  |
| 56 | 817 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $5,984k | -$54k | $7,114k | 100 |  |
| 57 | 835 | manager | heavy | ossara-10 | daywork | handedOver | $413k | $219k | $3,166k | 100 | bought a heavy into the fleet; fitted gasDetector to the fleet's arctic; fitted pvt to the fleet's heavy; built the training yard; sponsored rink; sent coldspring-07 to the heavy |
| 58 | 855 | manager | heavy | ossara-09 | daywork | handedOver | $769k | $165k | $3,798k | 100 | fitted ironRoughneck to the fleet's arctic; fitted gasDetector to the fleet's heavy; sponsored fireHall; sent coldspring-05 to the heavy |
| 59 | 874 | manager | heavy | ossara-10 | daywork | handedOver | $597k | $151k | $4,183k | 100 | fitted extraPump to the fleet's arctic; fitted heatedFloor to the fleet's heavy; sponsored bursary; sent frostbank-03 to the arctic |

</details>

