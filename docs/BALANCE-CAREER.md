# Balance: a whole career

Written by `BALANCE_REGION=career npm run balance` (tests/balance/career-run.ts). Do not edit by hand.

3 careers, each a careful player from a new Sundog (relief driller, the single, $15k) for up to 200 steps or three wells past the finale. The player takes the hardest well its own rig can drill, on whichever contract pays best at par; buys kit in the careful order and the next land rig while keeping a reserve; as Rig manager sends idle fleet rigs board wells, buys the rig the next legend needs into the fleet and sits in it, and takes every legend its rig can drill; then, keeping three reserves back, fits out its stacked fleet rigs, builds the training yard and signs the sponsorships; waits out spring breakup; leaves call-outs to the crew. Every well is played by the balance bot's careful driver.

## The careers

| Career | Steps | Wells | Days | Wells a year (yr 1, 2, 3...) | Driller | Senior | Toolpush | Manager | Legends | Finale | Hands quit | Money at end | Rep |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | 46 | 45 | 675 | 27, 18 | well 3 (day 25) | well 8 (day 88) | well 16 (day 192) | well 26 (day 344) | 6 of 6 | day 635 | 0 | $2,385k | 100 |
| whole-1 | 49 | 48 | 685 | 26, 22 | well 3 (day 24) | well 8 (day 94) | well 21 (day 312) | well 31 (day 401) | 6 of 6 | day 644 | 0 | $6,068k | 100 |
| whole-2 | 51 | 50 | 758 | 27, 22, 1 | well 3 (day 27) | well 8 (day 95) | well 16 (day 257) | well 26 (day 358) | 6 of 6 | day 713 | 0 | $9,402k | 100 |

## Land rigs: payback

Net cost (price less the trade-in) over the extra profit a well on the new rig made, comparing the player’s 8 wells before and after the purchase (legends left out).

| Career | Rig | At well | Net cost | Profit a well before | After | Payback, wells |
| --- | --- | --- | --- | --- | --- | --- |
| whole-0 | double | 15 | $143k | $85k | $192k | 1.3 |
| whole-0 | triple | 22 | $695k | $168k | $250k | 8.5 |
| whole-0 | heavy | 30 | $2,363k | $250k | $827k | 4.1 |
| whole-1 | double | 17 | $143k | $87k | $152k | 2.2 |
| whole-1 | triple | 26 | $765k | $151k | $260k | 7.0 |
| whole-1 | heavy | 35 | $2,418k | $245k | $535k | 8.3 |
| whole-2 | triple | 25 | $765k | $150k | $384k | 3.3 |
| whole-2 | heavy | 31 | $2,363k | $197k | $677k | 4.9 |

## Late money

Where a Rig manager’s money went (late-career update): rigs bought into the fleet, kit fitted to fleet rigs, top-tier kit (managed pressure drilling) on any rig, the training yard, and the yard’s and sponsorships’ day rates. The fleet’s net is what its rigs earned less their stacked days, from Rig manager on.

| Career | Money at Manager | Fleet rigs | Fleet kit | Top-tier kit | Yard | Company upkeep | Fleet net | Sponsorships at end | Money at end |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| whole-0 | $1,594k | $7,200k | $280k | $1,880k | $1,200k | $11k | $2,327k | 0 | $2,385k |
| whole-1 | $2,398k | $7,200k | $230k | $1,880k | $1,200k | $269k | $859k | 3 | $6,068k |
| whole-2 | $941k | $7,200k | $230k | $1,880k | $1,200k | $287k | $1,696k | 3 | $9,402k |

## Legends

| Career | Legend | Handed over on day | Tries |
| --- | --- | --- | --- |
| whole-0 | legend-esker | 373 | 1 |
| whole-0 | legend-coldspring | 389 | 1 |
| whole-0 | legend-fireweed | 407 | 1 |
| whole-0 | legend-ossara | 426 | 1 |
| whole-0 | legend-frostbank | 495 | 1 |
| whole-0 | legend-greybanks | 635 | 1 |
| whole-1 | legend-esker | 438 | 1 |
| whole-1 | legend-coldspring | 460 | 1 |
| whole-1 | legend-fireweed | 472 | 1 |
| whole-1 | legend-ossara | 490 | 1 |
| whole-1 | legend-frostbank | 525 | 1 |
| whole-1 | legend-greybanks | 644 | 1 |
| whole-2 | legend-esker | 395 | 1 |
| whole-2 | legend-coldspring | 417 | 1 |
| whole-2 | legend-fireweed | 431 | 1 |
| whole-2 | legend-ossara | 447 | 1 |
| whole-2 | legend-frostbank | 537 | 1 |
| whole-2 | legend-greybanks | 713 | 1 |

## The named hands

| Career | First "trusts" (career day, by hand) | Moved on |
| --- | --- | --- |
| whole-0 | gord 192, noor 192, shay 192, mitch 192 | none |
| whole-1 | gord 312, noor 312, shay 312, mitch 339 | none |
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
| 12 | 145 | senior | single | esker-04 | footage | handedOver | $95k |  | $299k | 61 | bought flowSensor |
| 13 | 161 | senior | single | esker-02 | daywork | handedOver | $27k |  | $216k | 64 | bought extraPump |
| 14 | 172 | senior | triple | coldspring-02 | daywork | handedOver | $127k |  | $343k | 66 |  |
| 15 | 185 | senior | double | fireweed-10 | footage | handedOver | $152k |  | $353k | 69 | bought double rig for $143k |
| 16 | 192 | toolpush | double | fireweed-10 | footage | handedOver | $155k |  | $538k | 71 | promoted to toolpush |
| 17 | 204 | toolpush | double | breakup: breakup, 56 days |  |  | $0k |  | $356k | 71 | bought heatedFloor |
| 18 | 260 | toolpush | triple | coldspring-07 | daywork | handedOver | $178k |  | $454k | 74 | bought shakers |
| 19 | 277 | toolpush | double | fireweed-11 | footage | handedOver | $194k |  | $527k | 77 | bought ironRoughneck |
| 20 | 284 | toolpush | double | fireweed-11 | footage | handedOver | $198k |  | $755k | 79 |  |
| 21 | 291 | toolpush | double | fireweed-11 | footage | handedOver | $142k |  | $928k | 80 |  |
| 22 | 298 | toolpush | double | fireweed-11 | footage | handedOver | $200k |  | $1,158k | 82 |  |
| 23 | 309 | toolpush | triple | fireweed-06 | daywork | handedOver | $319k |  | $642k | 84 | bought autodriller; bought triple rig for $695k |
| 24 | 316 | toolpush | triple | fireweed-06 | daywork | handedOver | $160k |  | $832k | 86 |  |
| 25 | 324 | toolpush | triple | fireweed-06 | daywork | handedOver | $313k |  | $1,175k | 88 |  |
| 26 | 331 | toolpush | triple | fireweed-06 | daywork | handedOver | $327k |  | $1,533k | 90 |  |
| 27 | 344 | manager | triple | coldspring-06 | daywork | handedOver | $131k |  | $1,594k | 92 | bought heatedFloor; promoted to manager |
| 28 | 359 | manager | single | legend: legend-esker | turnkey | handedOver | $216k |  | $1,730k | 95 | bought shakers |
| 29 | 373 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,103k |  | $2,713k | 98 | bought ironRoughneck |
| 30 | 389 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,131k |  | $3,749k | 100 | bought flowSensor |
| 31 | 407 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,423k |  | $2,699k | 100 | bought extraPump; bought heavy rig for $2363k |
| 32 | 426 | manager | heavy | ossara-02 | daywork | handedOver | $578k |  | $3,207k | 100 | bought heatedFloor |
| 33 | 438 | manager | heavy | ossara-09 | daywork | handedOver | $1,063k |  | $4,190k | 100 | bought shakers |
| 34 | 458 | manager | heavy | ossara-10 | daywork | handedOver | $1,188k |  | $5,258k | 100 | bought ironRoughneck |
| 35 | 478 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,529k |  | $2,682k | 100 | bought flowSensor; bought a arctic into the fleet; sat in the arctic; sent coldspring-05 to the heavy |
| 36 | 496 | manager | heavy | ossara-09 | daywork | handedOver | $827k | $432k | $3,991k | 100 | left a call-out to the crew; bought shakers; sat in the fleet's heavy (nothing for the arctic); sent frostbank-05 to the arctic |
| 37 | 516 | manager | heavy | ossara-10 | daywork | handedOver | $867k | $438k | $5,186k | 100 | bought extraPump; sent frostbank-05 to the arctic |
| 38 | 534 | manager | heavy | ossara-10 | daywork | handedOver | $438k | $143k | $5,648k | 100 | bought hiTempMwd; sent frostbank-01 to the arctic |
| 39 | 555 | manager | heavy | ossara-07 | daywork | handedOver | $402k | $279k | $4,829k | 100 | bought mpd; sent frostbank-02 to the arctic |
| 40 | 569 | manager | heavy | ossara-06 | daywork | handedOver | $723k | $261k | $5,813k | 100 | sent frostbank-02 to the arctic |
| 41 | 587 | manager | heavy | ossara-04 | daywork | handedOver | $472k | -$52k | $6,233k | 100 |  |
| 42 | 604 | manager | heavy | ossara-07 | daywork | handedOver | $396k | -$39k | $6,589k | 97 |  |
| 43 | 617 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $4,188k | -$53k | $4,725k | 100 |  |
| 44 | 635 | manager | heavy | ossara-06 | daywork | handedOver | $430k | $203k | $2,098k | 100 | bought a heavy into the fleet; fitted gasDetector to the fleet's arctic; sent coldspring-04 to the heavy |
| 45 | 653 | manager | heavy | ossara-03 | daywork | handedOver | $457k | $427k | $2,822k | 100 | fitted ironRoughneck to the fleet's arctic; fitted pvt to the fleet's heavy; sent ossara-01 to the heavy |
| 46 | 668 | manager | heavy | fireweed-08 | turnkey | handedOver | $641k | $287k | $2,385k | 100 | fitted flowSensor to the fleet's arctic; fitted gasDetector to the fleet's heavy; built the training yard; sent ossara-04 to the heavy |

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
| 10 | 118 | senior | single | esker-04 | footage | handedOver | $77k |  | $284k | 46 |  |
| 11 | 132 | senior | triple | coldspring-02 | daywork | handedOver | $135k |  | $299k | 49 | bought ironRoughneck |
| 12 | 148 | senior | single | esker-02 | daywork | handedOver | $24k |  | $183k | 53 | bought autodriller |
| 13 | 161 | senior | single | esker-04 | footage | handedOver | $96k |  | $278k | 57 |  |
| 14 | 177 | senior | triple | coldspring-05 | daywork | handedOver | $147k |  | $330k | 59 | bought flowSensor |
| 15 | 194 | senior | single | esker-04 | footage | handedOver | $90k |  | $310k | 61 | bought extraPump |
| 16 | 207 | senior | single | breakup: breakup, 57 days |  |  | $0k |  | $241k | 61 |  |
| 17 | 264 | senior | single | esker-05 | footage | handedOver | $112k |  | $353k | 64 |  |
| 18 | 278 | senior | double | fireweed-11 | footage | handedOver | $166k |  | $376k | 67 | bought double rig for $143k |
| 19 | 285 | senior | double | fireweed-11 | footage | handedOver | $162k |  | $568k | 71 |  |
| 20 | 291 | senior | double | fireweed-11 | footage | handedOver | $164k |  | $762k | 73 |  |
| 21 | 298 | senior | double | fireweed-11 | footage | handedOver | $164k |  | $957k | 75 |  |
| 22 | 312 | toolpush | triple | coldspring-04 | daywork | handedOver | $97k |  | $984k | 77 | bought heatedFloor; promoted to toolpush |
| 23 | 326 | toolpush | double | fireweed-10 | footage | handedOver | $154k |  | $1,058k | 79 | bought shakers |
| 24 | 333 | toolpush | double | fireweed-10 | footage | handedOver | $153k |  | $1,241k | 81 |  |
| 25 | 339 | toolpush | double | fireweed-10 | footage | handedOver | $153k |  | $1,424k | 83 |  |
| 26 | 346 | toolpush | double | fireweed-10 | footage | handedOver | $158k |  | $1,612k | 85 |  |
| 27 | 361 | toolpush | triple | fireweed-06 | daywork | handedOver | $350k |  | $1,077k | 87 | bought ironRoughneck; bought triple rig for $765k |
| 28 | 368 | toolpush | triple | fireweed-06 | daywork | handedOver | $311k |  | $1,418k | 89 |  |
| 29 | 375 | toolpush | triple | fireweed-06 | daywork | handedOver | $309k |  | $1,757k | 91 |  |
| 30 | 389 | toolpush | triple | fireweed-03 | daywork | handedOver | $193k |  | $1,880k | 92 | bought heatedFloor |
| 31 | 395 | toolpush | triple | fireweed-03 | daywork | handedOver | $231k |  | $2,141k | 94 |  |
| 32 | 401 | manager | triple | fireweed-03 | daywork | handedOver | $227k |  | $2,398k | 96 | promoted to manager |
| 33 | 408 | manager | triple | fireweed-03 | daywork | handedOver | $197k |  | $2,626k | 98 |  |
| 34 | 425 | manager | single | legend: legend-esker | turnkey | handedOver | $171k |  | $2,716k | 100 | bought shakers |
| 35 | 438 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,165k |  | $3,762k | 100 | bought ironRoughneck |
| 36 | 460 | manager | heavy | legend: legend-fireweed | turnkey | handedOver | $1,709k |  | $2,958k | 100 | bought flowSensor; bought heavy rig for $2418k |
| 37 | 472 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,317k |  | $4,204k | 100 | bought heatedFloor |
| 38 | 490 | manager | heavy | ossara-10 | daywork | handedOver | $1,313k |  | $5,437k | 100 | bought shakers |
| 39 | 510 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,354k |  | $2,661k | 100 | bought ironRoughneck; bought a arctic into the fleet; sat in the arctic; sent coldspring-08 to the heavy |
| 40 | 525 | manager | arctic | frostbank-04 | turnkey | handedOver | $394k | $139k | $3,459k | 100 | left a call-out to the crew; bought shakers; sent coldspring-05 to the heavy |
| 41 | 540 | manager | arctic | frostbank-05 | daywork | handedOver | $756k | $119k | $4,214k | 100 | bought ironRoughneck; sent coldspring-03 to the heavy |
| 42 | 554 | manager | arctic | frostbank-02 | daywork | handedOver | $273k |  | $4,392k | 100 | bought flowSensor; sent ossara-10 to the heavy |
| 43 | 568 | manager | arctic | frostbank-06 | turnkey | handedOver | -$63k | $385k | $5,100k | 100 | left a call-out to the crew; bought extraPump; sent ossara-02 to the heavy |
| 44 | 586 | manager | heavy | ossara-11 | daywork | handedOver | $934k | -$54k | $5,977k | 100 | sat in the fleet's heavy (nothing for the arctic) |
| 45 | 604 | manager | heavy | ossara-10 | daywork | handedOver | $867k | -$64k | $6,685k | 100 | bought flowSensor |
| 46 | 625 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $9,858k | -$56k | $10,377k | 100 | bought extraPump |
| 47 | 644 | manager | heavy | ossara-07 | daywork | handedOver | $546k | -$37k | $6,217k | 100 | bought hiTempMwd; bought a heavy into the fleet; fitted gasDetector to the fleet's arctic; fitted pvt to the fleet's heavy; built the training yard; sponsored rink; sent coldspring-02 to the heavy |
| 48 | 656 | manager | heavy | ossara-08 | daywork | handedOver | $660k | $344k | $5,698k | 100 | left a call-out to the crew; bought mpd; fitted gasDetector to the fleet's heavy; sponsored fireHall; sent ossara-01 to the heavy |
| 49 | 672 | manager | heavy | ossara-04 | daywork | handedOver | $474k | $82k | $6,068k | 100 | fitted heatedFloor to the fleet's heavy; sponsored bursary; sent coldspring-01 to the heavy |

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
| 12 | 144 | senior | single | esker-04 | footage | handedOver | $96k |  | $257k | 62 | bought flowSensor |
| 13 | 158 | senior | single | esker-02 | footage | handedOver | $30k |  | $177k | 65 | bought extraPump |
| 14 | 172 | senior | triple | coldspring-02 | daywork | handedOver | $130k |  | $307k | 65 |  |
| 15 | 187 | senior | single | esker-04 | footage | handedOver | $120k |  | $427k | 68 |  |
| 16 | 201 | senior | double | breakup: breakup, 56 days |  |  | $0k |  | $173k | 68 | bought double rig for $143k |
| 17 | 257 | toolpush | double | esker-11 | footage | handedOver | $70k |  | $243k | 70 | promoted to toolpush |
| 18 | 270 | toolpush | double | fireweed-11 | footage | handedOver | $157k |  | $400k | 72 |  |
| 19 | 277 | toolpush | double | fireweed-11 | footage | handedOver | $164k |  | $594k | 74 |  |
| 20 | 283 | toolpush | double | fireweed-11 | footage | handedOver | $166k |  | $790k | 76 |  |
| 21 | 289 | toolpush | double | fireweed-11 | footage | handedOver | $148k |  | $968k | 79 |  |
| 22 | 301 | toolpush | triple | coldspring-05 | daywork | handedOver | $97k |  | $996k | 80 | bought heatedFloor |
| 23 | 316 | toolpush | double | fireweed-10 | footage | handedOver | $154k |  | $1,070k | 82 | bought shakers |
| 24 | 321 | toolpush | double | fireweed-10 | footage | handedOver | $156k |  | $1,256k | 84 |  |
| 25 | 327 | toolpush | double | fireweed-10 | footage | handedOver | $154k |  | $1,441k | 88 |  |
| 26 | 340 | toolpush | triple | coldspring-07 | footage | handedOver | $183k |  | $738k | 89 | bought ironRoughneck; bought triple rig for $765k |
| 27 | 358 | manager | triple | fireweed-07 | daywork | handedOver | $273k |  | $941k | 91 | bought heatedFloor; promoted to manager |
| 28 | 364 | manager | triple | fireweed-07 | daywork | handedOver | $219k |  | $1,190k | 93 |  |
| 29 | 380 | manager | single | legend: legend-esker | turnkey | handedOver | $286k |  | $1,396k | 97 | bought shakers |
| 30 | 395 | manager | triple | legend: legend-coldspring | turnkey | handedOver | $1,113k |  | $2,390k | 100 | bought ironRoughneck |
| 31 | 417 | manager | triple | legend: legend-fireweed | turnkey | handedOver | $1,181k |  | $3,475k | 100 | bought flowSensor |
| 32 | 431 | manager | heavy | legend: legend-ossara | turnkey | handedOver | $1,101k |  | $2,104k | 100 | bought extraPump; bought heavy rig for $2363k |
| 33 | 447 | manager | heavy | ossara-10 | daywork | handedOver | $862k |  | $2,896k | 100 | bought heatedFloor |
| 34 | 465 | manager | heavy | ossara-09 | daywork | handedOver | $841k |  | $3,657k | 100 | bought shakers |
| 35 | 482 | manager | heavy | ossara-10 | daywork | handedOver | $857k |  | $4,394k | 90 | bought ironRoughneck |
| 36 | 500 | manager | heavy | ossara-09 | daywork | handedOver | $809k |  | $5,108k | 92 | bought flowSensor |
| 37 | 518 | manager | arctic | legend: legend-frostbank | turnkey | handedOver | $1,502k | $139k | $2,629k | 95 | bought extraPump; bought a arctic into the fleet; sat in the arctic; sent esker-09 to the heavy |
| 38 | 537 | manager | arctic | frostbank-06 | turnkey | handedOver | $369k | $340k | $3,257k | 96 | bought shakers; sent coldspring-08 to the heavy |
| 39 | 551 | manager | arctic | frostbank-04 | turnkey | handedOver | $327k | $356k | $3,820k | 86 | bought ironRoughneck; sent ossara-01 to the heavy |
| 40 | 568 | manager | arctic | frostbank-03 | daywork | handedOver | $381k | $233k | $4,339k | 88 | bought flowSensor; sent ossara-07 to the heavy |
| 41 | 582 | manager | arctic | frostbank-01 | daywork | handedOver | $147k | $383k | $4,759k | 89 | bought extraPump; sent ossara-02 to the heavy |
| 42 | 598 | manager | heavy | ossara-10 | daywork | handedOver | $470k | -$57k | $5,168k | 100 | sat in the fleet's heavy (nothing for the arctic) |
| 43 | 617 | manager | heavy | ossara-06 | daywork | handedOver | $792k | -$42k | $5,798k | 100 | bought hiTempMwd |
| 44 | 631 | manager | heavy | ossara-11 | daywork | handedOver | $822k | -$65k | $5,055k | 100 | bought mpd |
| 45 | 653 | manager | heavy | ossara-12 | daywork | handedOver | $940k | -$52k | $5,944k | 100 |  |
| 46 | 670 | manager | heavy | ossara-08 | daywork | handedOver | $528k | -$41k | $6,431k | 100 |  |
| 47 | 684 | manager | heavy | ossara-07 | daywork | handedOver | $492k | -$37k | $6,886k | 100 |  |
| 48 | 696 | manager | semi | legend: legend-greybanks | turnkey | handedOver | $11,203k | -$50k | $12,039k | 100 |  |
| 49 | 713 | manager | heavy | ossara-05 | daywork | handedOver | $453k | -$50k | $7,876k | 100 | bought a heavy into the fleet; fitted gasDetector to the fleet's arctic; fitted pvt to the fleet's heavy; built the training yard; sponsored rink; sent ossara-04 to the heavy |
| 50 | 729 | manager | heavy | ossara-01 | daywork | handedOver | $397k | $96k | $8,549k | 100 | left a call-out to the crew; fitted gasDetector to the fleet's heavy; sponsored fireHall; sent coldspring-03 to the heavy |
| 51 | 743 | manager | heavy | ossara-07 | daywork | handedOver | $514k | $543k | $9,402k | 100 | fitted heatedFloor to the fleet's heavy; sponsored bursary; sent ossara-06 to the heavy |

</details>

