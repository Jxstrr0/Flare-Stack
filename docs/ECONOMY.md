# Economy: plans, contracts, par and profit

Milestone 5's money model, in plain words. Every number lives in
`src/data/tuning/economy.json`; this note says what the numbers mean.

## The plan

Before spud the player picks a **plan** (`src/sim/plan.ts`): the contract,
the bit and where to set casing. `makePlan` works out par, the rate and the
budget from those choices, and the plan rides on the tour as `tour.plan`
(save version 6). A well file lists the contracts it offers (`contracts`,
daywork if it says nothing).

The **plan screen** (`src/ui/plan.ts`, words and numbers in
`src/ui/planview.ts`) opens a new tour on any well but the guided first
tour, before the clock starts. It shows the mud window with the forecast's
possible error and any possible transition zone, a casing marker to drag,
each section's mud and kick tolerance, bit and contract cards, and the par
numbers. Spud starts the tour again from the same seed on the chosen plan,
so the rock is the same rock the forecast described.

**Mud weights** (Kelbo, 20 Dec 2026): each section has a stepper that sets
its mud in 0.1 ppg steps inside the rig's mud range (`PlanChoices.mudPpg`,
null for the plan's own pick, `plannedMudPpg`); Auto puts the plan's pick
back. The chart's mud line, kick tolerance and the section warnings
(heavier than the weakest rock; lighter than the forecast pore) follow it.
The first stepper is the mud in the hole at spud (`startMudOf`), and its
section's line says what to weight up to on the way down; a
weight-up past the well's own starting mud is charged at spud like any
other. Later picks are the plan: the driller weights up on the mud fader.
Par drills and costs the picks; footage and turnkey are still priced on the
operator's own mud (as with oil-based mud), so heavy picks can't pad a fee. On daywork the hours paid at the full rate, and
the early bonus, stop at par on the operator's own mud when the picks are slower.

## Rig time

Sundog's own cost of running the rig is the day rate in `rigs.json`, per game
hour, times `rigTime.scale`. Game hours are short, so the scale lifts rig time
to about half the cost of a par well, which is the plan's target.

## Par

Par is the rig time an expert crew needs for the plan. `parFor` walks the
hole in 10 ft steps with the sim's own drilling formula: the expert drills at
40 klb and 180 rpm, makes a connection every stand, trips for a new bit when
the old one is down to 20% life, runs and cements each casing string and does
the leak-off test below the new shoe, and never loses time to trouble. Par
also prices the bits, the mud weight-ups and the casing. `parFor(...).curve`
gives depth against hours, for the well report's "you against par" line.

## Contracts

| Contract | Sundog is paid | Who pays bits, mud and casing | Lost well |
| --- | --- | --- | --- |
| Daywork | each hour at the rig cost + 25% up to par, then at rig cost; plus a 10% bonus and the early bonus at TD under budget | the operator, against a budget of par cost + 20% | hours still paid, no bonuses |
| Footage | a price per foot, set so a par well pays par cost + 25% | Sundog | nothing |
| Turnkey | par cost + 30%, once, at handover | Sundog | nothing |

Any lost well also costs Sundog the rig repairs after the blowout's fire:
a quarter of the rig's price (`blowout.repairShare`), on every contract. A
helium well's blowout doesn't burn, so its repairs are 15%
(`ventRepairShare`), and on a loaned rig Sundog pays the insurance excess,
10% (`loanExcessShare`).

The price follows the **operator's own plan**: the well file's casing,
water-based mud and its own mud weights. Casing past that is the player's
choice (`contracts.extraCasingShare`, 0.15): on footage and turnkey the
operator pays the extra string back at cost less 15%, with no markup; on
daywork the budget and par hours stay on the operator's plan with no slack
(`dayworkParHours`), which costs both bonuses. So a safer hole costs part
of the profit, and the plan screen says how much. Before the sim audit
(21 Dec 2026) every extra string raised the price by more than it cost. A
plan with less casing than the operator's is still priced lower.

The overtime rule and the repairs came from the balance bot (17 Dec 2026,
`docs/BALANCE.md`): when every slow hour paid the marked-up rate, a
beginner who took kicks and ran twice par earned more than a careful
driller, and a blowout on daywork cost nothing.

**The early bonus** (Kelbo, 21 Dec 2026: pay fast drivers). Daywork used to
pay a slow driver more than a fast one, because each hour saved gave up its
markup. Now a clean daywork well (at TD, under budget, no lost-time incident)
pays `earlyShare` (60%) of the hourly rate for each hour under par, and hours
past par earn no markup. An hour saved is worth about a third of what it is
worth on footage. Hours waiting on weather don't count, here or on the report's
par line and stamp. `dayworkPay` works it
out for played wells, the fleet's off-screen ones and the plan's estimate.

Daywork is the safe one and earns least; turnkey earns most and pays nothing
for a lost well; footage sits between. Footage and turnkey pay for speed and
punish trouble. Every contract makes money on a par well (a test checks it).

Two picks on the plan screen are Sundog's own bet and never move the
operator's price or budget (Kelbo, 25 Dec 2026). A **hybrid bit** ($45,000,
against $18,000 for a PDC) wears half as fast, so it pays where it saves a
bit trip: seven of the deep Coldspring, Fireweed and Ossara wells at par, by
$70k to $300k, and costs $25k to $110k elsewhere. A **rotary steerable** on a
horizontal well is rented (docs/rules/FIREWEED.md, section 3).

A region can thin the margin: `markupScale` in `src/data/regions.json`
multiplies all three markups and both daywork bonuses. Coldspring Foothills
uses 0.5. Its deep wells on the triple run up four or five times Esker's rig
time, so at full markup a careful Coldspring well paid about six Esker wells.
At half markup it pays about three, and the triple pays for itself in about
seven wells, as the rules page asks (docs/rules/COLDSPRING.md section 8,
`docs/BALANCE-COLDSPRING.md`).

A rig can thin it too: `markupScale` in `src/data/rigs.json`, multiplied
with the region's. The semi-sub uses 0.5. Its day rate ($350,000) is more
than twice the jackup's, so at full markup a careful semi well paid about
eight Ossara wells and the $18M semi paid for itself in four
(`docs/BALANCE-OFFSHORE.md`).

The guided first well's budget is twice par (`budgetSlack`), so the COST lamp
stays dark while a new driller learns.

## What a finished well pays

`settle(tour)` in `src/game/economy.ts` gives the fee, the bonuses, the costs
(rig, repairs, bits, mud, casing, other), who paid the consumables, the profit and the
reputation change with its reasons. It works for a well that is lost or still
drilling too. The well report reads it, and the career adds it to Sundog's money.

## Reputation

Starts at 20. A clean well (no kick written up) +4, under par +2, a kick
killed cleanly +3 (once a well), a kick never shut in −3, a kick over 25 bbl −5, a blowout −30. A recordable costs −3, a lost-time
incident −15 and an H2S exposure −10. A lateral 90% or more in zone earns +2
and one under 70% costs −3. A bent riser costs −10, and an ice road season
missed −8. All in `economy.json` `reputation`.

## Kick tolerance

For each casing section, the largest gas kick that can be shut in and
circulated out without passing MAASP at the shoe, worked from the forecast:

- MAASP = (shoe fracture gradient − mud weight) × 0.052 × shoe depth
- the kick comes from the section's worst pore pressure (forecast plus the
  region's possible error) or, if the planned mud already covers that,
  0.5 ppg over the mud
- the gas column that fits = (MAASP − kick intensity × 0.052 × kick depth) ÷
  (mud gradient − gas gradient), turned into barrels with the annulus around
  the drill pipe and shrunk as the gas expands on its way up to the shoe

Under 10 bbl shows amber; zero (red) means the section can't take a kick.
Oil-based mud (gas dissolving in the mud) and the bottom-hole assembly's
smaller annulus aren't modelled yet.
