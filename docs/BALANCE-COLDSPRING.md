# Balance bot report: Coldspring Foothills

Written by `BALANCE_REGION=coldspring npm run balance` for version 1.2.56.0: the careful driver plays every Coldspring template on 20 seeds and the greedy driver on 10 (240 wells), and the careful driver plays the Esker templates on 10 seeds for the money comparison (110 wells). The drivers are in `tests/balance/bot.ts` and the targets come from docs/rules/COLDSPRING.md section 8. Every run is seeded, so the same code always writes the same report. The bot fills no kill sheet: it plays as the toolpush filling it in (the Kill coach's way), and it plays on a bare triple.

- **careful**: the plan's mud, a flow check on every sign, shuts in on the first gain or the KICK lamp, treats the mud as soon as the H2S lamp asks, normal speed.
- **greedy**: fast mode, mud 0.2 ppg under the plan, heavy weight on bit, shuts in at 12 bbl, treats the mud only once drilling has stopped at 50 ppm.

## Targets

| Target | Wanted | Bot | Met |
| --- | --- | --- | --- |
| Careful driver, every template | no blowout, no H2S exposure | 0 lost, 1 exposed, 0 timed out, of 160 | **no** |
| Greedy driver, H2S exposures | at least 1 in 20 sour wells | 1.1 in 20 (4 in 70 sour wells) | yes |
| Careful driver treats before the 50 ppm stop | on at least 4 of 5 sour wells | 100% of 140 | yes |
| A Coldspring well pays | 2 to 4 Esker wells | 2.9× (careful mean $156k against $54k) | yes |
| The triple pays back | in 5 to 8 Coldspring wells | 7.7 wells ($1200k ÷ $156k) | yes |
| A 13,000 ft well, careful | 25 to 40 real minutes, nearer 25 (Kelbo, 18 Dec 2026) | median 23 min, 36% of 56 in the band | **no** |

Kick speed is left until the newcomer playtest (Kelbo, 18 Dec 2026) and reputation is the Esker report's career run.

## Where a 13,000 ft well's time goes

Mean real minutes for the careful driver's 56 wells from 12,000 to 14,000 ft, by what the rig was doing. Shut in is split into reading the pressures, waiting on kill mud and circulating the kill.

| Part | Mean real minutes |
| --- | --- |
| drilling | 10.9 |
| killCirculating | 5.7 |
| casing | 3.1 |
| connection | 2.0 |
| shutInReading | 0.8 |
| shutInWaiting | 0.8 |
| trip | 0.7 |
| leakOff | 0.1 |
| flowCheck | 0.1 |

## Wells, by driver

| Driver | Wells | Handed over | Lost | Timed out | Kicks a well | 50 ppm stops | H2S exposures | Median real minutes | Mean profit |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| careful | 160 | 100% | 0 | 0 | 0.91 | 82 | 1 | 24 | $156k |
| greedy | 80 | 94% | 5 | 0 | 1.84 | 77 | 4 | 22 | $138k |
| careful, Esker | 110 | 99% | 1 | 0 | 0.25 | 0 | 0 | 10 | $54k |

## Wells, by template

Handed over, median real minutes, mean profit and the highest H2S reading for each driver.

| Template | TD | Careful | Careful min | Careful profit | Careful peak ppm | Greedy | Greedy profit | Greedy peak ppm |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| coldspring-01 | 10,780 ft | 100% | 15 | $117k | 70 | 90% | $84k | 196 |
| coldspring-02 | 11,538 ft | 100% | 17 | $131k | 71 | 90% | $100k | 164 |
| coldspring-03 | 12,066 ft | 100% | 24 | $120k | 61 | 90% | $96k | 86 |
| coldspring-04 | 12,733 ft | 100% | 23 | $154k | 58 | 90% | $119k | 1480 |
| coldspring-05 | 13,555 ft | 100% | 29 | $131k | 72 | 100% | $136k | 951 |
| coldspring-06 | 14,143 ft | 100% | 28 | $192k | 0 | 100% | $189k | 0 |
| coldspring-07 | 14,788 ft | 100% | 33 | $163k | 155 | 100% | $170k | 2317 |
| coldspring-08 | 15,172 ft | 100% | 40 | $243k | 835 | 90% | $213k | 1466 |
