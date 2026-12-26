# Balance bot report: Grey Banks and Frostbank

Written by `BALANCE_REGION=offshore npm run balance` for version 1.2.54.0: the careful driver plays every Grey Banks and Frostbank template on 10 seeds and the greedy driver on 5, and the careful driver plays the Ossara Dunes and Coldspring templates on 5 seeds for the money comparisons (385 wells in all). Each well is played on its own rig with only the kit that rig comes with (the Arctic rig's mud chiller), on its normal contract. The drivers are in `tests/balance/bot.ts`; the targets come from docs/rules/GREYBANKS.md section 11 and docs/rules/FROSTBANK.md section 9. Every run is seeded, so the same code always writes the same report.

- **careful**: the plan's mud, a flow check on every sign, shuts in on the first gain, unlatches the riser when the toolpush calls a storm disconnect, lines up the diverter when the mud logger calls gas past the stack, stops the pumps and rotary while the drillship is short of power and unlatches it in the yellow, switches the mud chiller on in the permafrost and off below it, presses Glycol when the choke plugs.
- **greedy**: fast mode, mud 0.2 ppg under the plan, heavy weight on bit, shuts in at 12 bbl, ignores the storm call, the drillship's drift, the diverter and the chiller (it still presses Glycol, or the kill would stop dead).
Both drivers ride out a storm disconnect with the pumps off and open up once the riser is back.

## Price check (Kelbo, 19 Dec 2026)

| Rig | Price, day rate | Pays back in | Wanted | Met |
| --- | --- | --- | --- | --- |
| Heavy desert rig | $3,200k, $48k a day | 4.8 Ossara wells ($3,200k ÷ $664k); a price of about $4,300k would make it 6.5 | 5 to 8 Ossara wells | **no** |
| Jackup | $9,000k, $150k a day | 6.1 jackup wells ($9,000k ÷ $1,478k) | 5 to 8 wells | yes |

A well's profit here is the careful driver's mean on that rig, after the day rate. The day rate is already in that profit, so the price is the one figure to move if a payback misses.

## Grey Banks targets

| Target | Wanted | Bot | Met |
| --- | --- | --- | --- |
| Careful driver, every template | no blowout, no riser unloading onto the floor | 0 lost, 0 unloaded onto the floor, of 130 (24 more went overboard through the diverter) | yes |
| Greedy driver on the semi | gas past the stack at least once in 10 kicks | 13 wells with gas past the stack in 51 kicks (20 wells) | yes |
| Weather, winter well (Dec to Feb) | 5 to 15% of the time waiting | 13.7% (33 wells) | yes |
| Weather, summer well (Jun to Aug) | under 5% | 0.0% (37 wells) | yes |
| A jackup well pays | about 1.5 Ossara wells | 2.2× ($1,478k against $664k) | **no** |
| A semi well pays | about 2.5 Ossara wells | 2.9× ($1,948k) | yes |
| The semi pays back | in 6 to 9 wells | 9.2 wells ($18,000k ÷ $1,948k); a price of about $14,600k would make it 7.5 | **no** |
| The drillship pays back | in 6 to 9 wells | 7.8 wells ($28,000k ÷ $3,592k) | yes |
| The drillship in trouble, a well | 1 to 2 times | 1.4 | yes |
| Careful driver, the ship drifting | the pipe cut in under 1 well in 10 | 58 blackouts, squalls and drive-offs: off the well 6 times, the pipe cut in 1 (40 wells) | yes |
| Greedy driver, the ship drifting | the pipe cut more often than careful | 14 blackouts, squalls and drive-offs: off the well 1 times, the pipe cut in 1 (20 wells) | yes |
| A 16,000 to 20,000 ft well, careful | 35 to 50 real minutes, weather included | median 32 min (43 wells) | **no** |

The well-pay targets miss high where the payback targets are met, and the two can't both hold at the prices Kelbo kept: a jackup well paying 1.5 Ossara wells would take about 11 wells to pay back $9M. This report counts the paybacks, because they decide when a rig is worth buying.

"About" is read as within a fifth either way. Not measured in this run: bit wear in heave, the shoe in a 2,000 ft water kill (a lost shoe would show as a lost well), the fleet's 2.5× (its off-screen wells use the same odds as one rig, `tests/game/fleet.test.ts`) and reputation at well 35.

## Frostbank targets

| Target | Wanted | Bot | Met |
| --- | --- | --- | --- |
| Careful driver, every template | no blowout, inside the season on 9 wells in 10 | 0 lost, 0 caught by the thaw, of 60 | yes |
| Greedy driver, late season (Mar, Apr) | misses the road at least once in 10 | 0 of 21 | **no** |
| Permafrost, careful with the chiller | thawPct under 20 | highest 0, median 0 | yes |
| A Frostbank well pays | about 2 Coldspring wells | 3.0× ($447k against $151k) | **no** |
| The Arctic rig pays back | in 5 to 8 wells | 8.9 wells ($4,000k ÷ $447k); a price of about $2,900k would make it 6.5 | **no** |
| A 10,000 ft well, careful | 25 to 40 real minutes | median 20 min (21 wells) | **no** |

A Frostbank well plays one to four game days and the road's end moves only about four days either way, so even the greedy driver finishes before the thaw. The rule stays for a well that runs long. The well-pay target misses high for the same reason as offshore: the Arctic rig's payback is met.

For the record, Ossara's own money target (docs/rules/OSSARA.md: about three Coldspring wells) reads 4.4× ($664k against $151k). Not measured in this run: hydrate gas taken for a kill (the careful driver shuts in on any gain, so it can't tell them apart either way).

## Wells, by region and driver

| Driver | Wells | Handed over | Lost | Thaw | Timed out | Kicks a well | Median real minutes | Mean profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Grey Banks jackup, careful | 50 | 100% | 0 | 0 | 0 | 0.94 | 20 | $1,478k |
| Grey Banks semi, careful | 40 | 100% | 0 | 0 | 0 | 0.68 | 24 | $1,948k |
| Grey Banks drillship, careful | 40 | 100% | 0 | 0 | 0 | 1.38 | 47 | $3,592k |
| Grey Banks, greedy | 65 | 100% | 0 | 0 | 0 | 2.34 | 33 | $2,396k |
| Frostbank, careful | 60 | 100% | 0 | 0 | 0 | 0.40 | 22 | $447k |
| Frostbank, greedy | 30 | 100% | 0 | 0 | 0 | 1.03 | 15 | $489k |
| Ossara, careful | 60 | 98% | 1 | 0 | 0 | 1.10 | 34 | $664k |
| Coldspring, careful | 40 | 100% | 0 | 0 | 0 | 0.93 | 27 | $151k |

## Wells, by template

Handed over, median real minutes and mean profit for each driver, with the weather share (Grey Banks) or the highest thaw (Frostbank) for the careful driver.

| Template | Rig | TD | Careful | Careful min | Careful profit | Weather or thaw | Greedy | Greedy profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| greybanks-01 | jackup | 13,415 ft | 100% | 17 | $1,319k | 3.7% | 100% | $1,056k |
| greybanks-02 | jackup | 14,973 ft | 100% | 20 | $1,410k | 12.5% | 100% | $1,402k |
| greybanks-03 | jackup | 13,855 ft | 100% | 30 | $1,223k | 1.9% | 100% | $1,362k |
| greybanks-04 | jackup | 14,491 ft | 100% | 18 | $1,388k | 6.6% | 100% | $1,399k |
| greybanks-05 | jackup | 16,527 ft | 100% | 57 | $2,050k | 4.4% | 100% | $2,306k |
| greybanks-06 | semi | 15,794 ft | 100% | 23 | $1,574k | 11.3% | 100% | $1,694k |
| greybanks-07 | semi | 17,085 ft | 100% | 23 | $1,576k | 2.5% | 100% | $1,546k |
| greybanks-08 | semi | 18,089 ft | 100% | 29 | $1,749k | 4.1% | 100% | $1,518k |
| greybanks-09 | semi | 18,909 ft | 100% | 32 | $2,895k | 4.9% | 100% | $3,182k |
| greybanks-10 | drillship | 20,530 ft | 100% | 26 | $2,211k | 2.5% | 100% | $2,850k |
| greybanks-11 | drillship | 22,419 ft | 100% | 32 | $2,714k | 6.2% | 100% | $2,789k |
| greybanks-12 | drillship | 24,845 ft | 100% | 62 | $4,475k | 2.3% | 100% | $4,146k |
| greybanks-13 | drillship | 26,459 ft | 100% | 58 | $4,968k | 5.7% | 100% | $5,892k |
| frostbank-01 | arctic | 7,140 ft | 100% | 12 | $212k | thaw 0 | 100% | $223k |
| frostbank-02 | arctic | 8,460 ft | 100% | 15 | $238k | thaw 0 | 100% | $244k |
| frostbank-03 | arctic | 10,034 ft | 100% | 21 | $494k | thaw 0 | 100% | $559k |
| frostbank-04 | arctic | 11,464 ft | 100% | 23 | $539k | thaw 0 | 100% | $579k |
| frostbank-05 | arctic | 12,377 ft | 100% | 33 | $631k | thaw 0 | 100% | $704k |
| frostbank-06 | arctic | 13,187 ft | 100% | 30 | $570k | thaw 0 | 100% | $626k |
