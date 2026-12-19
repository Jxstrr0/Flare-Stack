# Balance bot report: Grey Banks and Frostbank

Written by `BALANCE_REGION=offshore npm run balance` for version 0.9.1.0: the careful driver plays every Grey Banks and Frostbank template on 10 seeds and the greedy driver on 5, and the careful driver plays the Ossara Dunes and Coldspring templates on 5 seeds for the money comparisons (305 wells in all). Each well is played on its own rig with only the kit that rig comes with (the Arctic rig's mud chiller), on its normal contract. The drivers are in `tests/balance/bot.ts`; the targets come from docs/rules/GREYBANKS.md section 11 and docs/rules/FROSTBANK.md section 9. Every run is seeded, so the same code always writes the same report.

- **careful**: the plan's mud, a flow check on every sign, shuts in on the first gain, unlatches the riser when the toolpush calls a storm disconnect, lines up the diverter when the mud logger calls gas past the stack, switches the mud chiller on in the permafrost and off below it, presses Glycol when the choke plugs.
- **greedy**: fast mode, mud 0.2 ppg under the plan, heavy weight on bit, shuts in at 12 bbl, ignores the storm call, the diverter and the chiller (it still presses Glycol, or the kill would stop dead).
Both drivers ride out a storm disconnect with the pumps off and open up once the riser is back.

## Price check (Kelbo, 19 Dec 2026)

| Rig | Price, day rate | Pays back in | Wanted | Met |
| --- | --- | --- | --- | --- |
| Heavy desert rig | $3,200k, $48k a day | 5.8 Ossara wells ($3,200k ÷ $549k) | 5 to 8 Ossara wells | yes |
| Jackup | $9,000k, $150k a day | 5.4 jackup wells ($9,000k ÷ $1,673k) | 5 to 8 wells | yes |

A well's profit here is the careful driver's mean on that rig, after the day rate. The day rate is already in that profit, so the price is the one figure to move if a payback misses.

## Grey Banks targets

| Target | Wanted | Bot | Met |
| --- | --- | --- | --- |
| Careful driver, every template | no blowout, no riser unloading onto the floor | 0 lost, 0 unloaded onto the floor, of 90 (11 more went overboard through the diverter) | yes |
| Greedy driver on the semi | gas past the stack at least once in 10 kicks | 7 wells with gas past the stack in 30 kicks (20 wells) | yes |
| Weather, winter well (Dec to Feb) | 5 to 15% of the time waiting | 11.6% (23 wells) | yes |
| Weather, summer well (Jun to Aug) | under 5% | 0.0% (26 wells) | yes |
| A jackup well pays | about 1.5 Ossara wells | 3.0× ($1,673k against $549k) | **no** |
| A semi well pays | about 2.5 Ossara wells | 4.0× ($2,201k) | **no** |
| The semi pays back | in 6 to 9 wells | 8.2 wells ($18,000k ÷ $2,201k) | yes |
| A 16,000 to 20,000 ft well, careful | 35 to 50 real minutes, weather included | median 41 min (42 wells) | yes |

The well-pay targets miss high where the payback targets are met, and the two can't both hold at the prices Kelbo kept: a jackup well paying 1.5 Ossara wells would take about 11 wells to pay back $9M. This report counts the paybacks, because they decide when a rig is worth buying.

"About" is read as within a fifth either way. Not measured in this run: bit wear in heave, the shoe in a 2,000 ft water kill (a lost shoe would show as a lost well), the fleet's 2.5× (its off-screen wells use the same odds as one rig, `tests/game/fleet.test.ts`) and reputation at well 35.

## Frostbank targets

| Target | Wanted | Bot | Met |
| --- | --- | --- | --- |
| Careful driver, every template | no blowout, inside the season on 9 wells in 10 | 0 lost, 0 caught by the thaw, of 60 | yes |
| Greedy driver, late season (Mar, Apr) | misses the road at least once in 10 | 0 of 21 | **no** |
| Permafrost, careful with the chiller | thawPct under 20 | highest 0, median 0 | yes |
| A Frostbank well pays | about 2 Coldspring wells | 3.1× ($572k against $184k) | **no** |
| The Arctic rig pays back | in 5 to 8 wells | 7.0 wells ($4,000k ÷ $572k) | yes |
| A 10,000 ft well, careful | 25 to 40 real minutes | median 27 min (21 wells) | yes |

A Frostbank well plays one to four game days and the road's end moves only about four days either way, so even the greedy driver finishes before the thaw. The rule stays for a well that runs long. The well-pay target misses high for the same reason as offshore: the Arctic rig's payback is met.

For the record, Ossara's own money target (docs/rules/OSSARA.md: about three Coldspring wells) reads 3.0× ($549k against $184k). Not measured in this run: hydrate gas taken for a kill (the careful driver shuts in on any gain, so it can't tell them apart either way).

## Wells, by region and driver

| Driver | Wells | Handed over | Lost | Thaw | Timed out | Kicks a well | Median real minutes | Mean profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Grey Banks jackup, careful | 50 | 100% | 0 | 0 | 0 | 0.80 | 25 | $1,673k |
| Grey Banks semi, careful | 40 | 100% | 0 | 0 | 0 | 0.57 | 29 | $2,201k |
| Grey Banks, greedy | 45 | 100% | 0 | 0 | 0 | 1.56 | 47 | $1,876k |
| Frostbank, careful | 60 | 98% | 0 | 0 | 1 | 1.25 | 29 | $572k |
| Frostbank, greedy | 30 | 100% | 0 | 0 | 0 | 0.83 | 27 | $520k |
| Ossara, careful | 40 | 100% | 0 | 0 | 0 | 0.65 | 36 | $549k |
| Coldspring, careful | 40 | 100% | 0 | 0 | 0 | 0.97 | 29 | $184k |

## Wells, by template

Handed over, median real minutes and mean profit for each driver, with the weather share (Grey Banks) or the highest thaw (Frostbank) for the careful driver.

| Template | Rig | TD | Careful | Careful min | Careful profit | Weather or thaw | Greedy | Greedy profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| greybanks-01 | jackup | 13,415 ft | 100% | 21 | $1,305k | 2.8% | 100% | $1,268k |
| greybanks-02 | jackup | 14,973 ft | 100% | 25 | $1,457k | 11.1% | 100% | $1,341k |
| greybanks-03 | jackup | 13,855 ft | 100% | 35 | $1,439k | 1.6% | 100% | $1,418k |
| greybanks-04 | jackup | 14,491 ft | 100% | 23 | $1,391k | 5.8% | 100% | $1,471k |
| greybanks-05 | jackup | 16,527 ft | 100% | 70 | $2,775k | 6.3% | 100% | $2,673k |
| greybanks-06 | semi | 15,794 ft | 100% | 24 | $1,706k | 8.9% | 100% | $1,857k |
| greybanks-07 | semi | 17,085 ft | 100% | 26 | $1,993k | 2.6% | 100% | $1,681k |
| greybanks-08 | semi | 18,089 ft | 100% | 35 | $1,885k | 3.7% | 100% | $1,930k |
| greybanks-09 | semi | 18,909 ft | 100% | 37 | $3,220k | 2.8% | 100% | $3,242k |
| frostbank-01 | arctic | 7,140 ft | 100% | 14 | $234k | thaw 0 | 100% | $202k |
| frostbank-02 | arctic | 8,460 ft | 100% | 18 | $316k | thaw 0 | 100% | $260k |
| frostbank-03 | arctic | 10,034 ft | 100% | 28 | $603k | thaw 0 | 100% | $568k |
| frostbank-04 | arctic | 11,464 ft | 100% | 32 | $738k | thaw 0 | 100% | $670k |
| frostbank-05 | arctic | 12,377 ft | 100% | 39 | $791k | thaw 0 | 100% | $727k |
| frostbank-06 | arctic | 13,187 ft | 90% | 39 | $751k | thaw 0 | 100% | $693k |
