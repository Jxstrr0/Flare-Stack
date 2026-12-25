# Grey Banks: rules page

Plan v2.1 asks for each region's signature troubles to be written down as
formulas and tuning rows before they are built. This is Grey Banks', for
milestone 11, with the two offshore rigs and the **Rig manager** rank that
opens deep water. Frostbank, the other milestone 11 region, has its own
page (`docs/rules/FROSTBANK.md`), and the region music is in
`docs/MUSIC.md`. The numbers are starting values: the balance bot
(`npm run balance`) settles them against the targets in section 11.

Grey Banks is a cold northern sea: wells of 12,000 to 22,000 ft for
Skarholt Offshore, from a **jackup** standing on the seabed in shallow
water, or a **semi-submersible** floating over deeper water with its
blowout preventer on the seabed. The troubles are **heave**, **gas in the
riser**, **weather days** and **very expensive mistakes** (plan v2.1). Crew
incidents, freeze-ups and the CREW lamp work as on Esker Plains
(`docs/rules/ESKER.md`), with a wet, windy deck instead of a prairie lease.

All game-time durations below are game seconds, minutes or hours. Depths
are ft measured from the rotary table (RKB), pressures psi, mud weights
ppg, wave heights ft, temperatures °F.

## 1. The region

| Tuning (`regions.json`, `greyBanks`) | Value | Why |
| --- | --- | --- |
| `depthFt` | 12,000 to 28,000 | plan v2.1, Regions, to 22,000; deeper with the drillship (section 12) |
| `offsetPpg` | 0.5 | plan v2.1: Coldspring Foothills and Grey Banks ±0.5 |
| `transitionChance` | 0.4 | as Coldspring: a flagged transition zone is often real |
| `tempGradientPer100Ft` | 1.0, counted from the seabed (below) | plan v2.1: Grey Banks 1.0 |
| `seabedF` | 38 | cold bottom water |
| `climate.monthMeanF` Jan to Dec | 34, 33, 35, 39, 44, 49, 53, 54, 50, 45, 40, 36 | a raw maritime climate: rarely very cold, never warm |
| `climate.daySpreadF` | 5 | |
| `climate.swingF` | 3 | the sea keeps day and night alike |
| `sea.monthMeanHsFt` Jan to Dec | 11, 10.5, 10, 8.5, 7, 6, 5, 6, 7.5, 9, 10.5, 11 | significant wave height: a winter sea about 3.3 m, a summer one about 1.5 m (was 13 ft in midwinter; the balance run, 19 Dec 2026, had winter wells waiting 30% of the time) |
| `sea.spread` | 0.35 | how far a 6-hour block may sit from the month's mean (section 3) |
| `sea.persistence` | 0.8 | storms last a day or two, not one block |
| `latitudeDeg` | 60 | for the 3D sky: short winter days |
| `shallowWater.chance` | 0 | (shallow gas instead, section 7) |

Offshore the sea replaces rock at the top of the well, so the rock is
weaker near surface than on land: Grey Banks templates carry fracture
gradients that start low under the seabed (about 11 ppg at 1,500 ft below
it) and a narrow window in the shallow section. That is template data, not
a new rule.

**Temperature.** On land the well starts at 50 °F at surface (plan v2.1).
Offshore it starts at the seabed:

```
mudlineFt = airGapFt + waterDepthFt                      (RKB to seabed)
T(TVD)    = seabedF + gradient × (TVD − mudlineFt) / 100  (below the seabed)
```

So a 20,000 ft well in 1,200 ft of water is 225 °F at the bottom, under the
MWD's limit, with the bottom water cooling the riser's mud on the way up
(the flowline reads 20 °F under a land well's).

The operator is Skarholt Offshore (`docs/NAMES.md`). A jackup job needs a
Toolpush (plan v2.1: Toolpush unlocks "heavy and offshore rigs"); a
semi-submersible job needs a Rig manager ("Arctic and deepwater").

## 2. The two offshore rigs

| Tuning (`rigs.json`) | `jackup` | `semi` | Plan v2.1 |
| --- | --- | --- | --- |
| `maxDepthFt` | 25,000 | 30,000 | 25,000 / 30,000 ft |
| `hookLoadKlb` | 1,000 | 1,250 | 1,000 / 1,250 klb |
| `pumps` | 3 | 4 | 3 / 4 pumps |
| `gpm` | 0 to 1,300 | 0 to 1,400 | 600 to 1,300 / 700 to 1,600 drilling |
| `wobKlb` | 0 to 90 | 0 to 90 | |
| `rpm` | 0 to 180 | 0 to 180 | |
| `mudPpg` | 9.0 to 18.0 | 9.0 to 18.0 | |
| `standFt` | 93 | 93 | ~93 ft |
| `connectionMinutes` | 3 | 3 | top drive |
| `surfaceHoleIn`, `intermediateHoleIn`, `holeIn` | 17.5, 12.25, 8.5 | 17.5, 12.25, 8.5 | |
| `pipeOdIn` / `pipeIdIn` | 5.5 / 4.778 | 5.5 / 4.778 | as the heavy rig |
| `bopPsi` | 15,000 | 15,000 | BOP on deck / subsea BOP |
| `bop` | `surface` | `subsea` | |
| `waterDepthFt` | 100 to 400 | 800 to 3,000 | jackup "shallow water" |
| `airGapFt` | 100 | 80 | deck to sea |
| `dayRate` | $150,000 | $350,000 | plan v2.1: rig time up to $350k (semi-sub) a day |
| `price` | $9,000,000 | $18,000,000 | game money, traded in like the triple |
| `comesWith` | `autodriller`, `ironRoughneck`, `pvt`, `gasDetector` | the same (its heave compensator is part of the rig) | offshore rigs come fitted out |
| `rank` | Toolpush | Rig manager | |

**The jackup** stands on three legs on the seabed. Once it is jacked up the
drilling is like land: the BOP is on the deck, there is no heave, and its
troubles are getting there and getting things aboard (section 4).

**The semi-submersible** floats on anchors. Its BOP sits on the seabed and
a **riser** (a 21 in pipe, 19.5 in inside) carries the mud back up to the
rig. Two thin pipes run beside the riser, the **choke line** and the
**kill line** (3 in inside), so that the well can be circulated with the
BOP shut (section 6). The rig rises and falls with the swell (section 5).

Each gets its own `hookload.json` row. Their 3D look (section 10) has
its own offshore bake.

## 3. The sea

The sea has its own seeded stream (`sea`), so a well's weather is the same
on every replay. The sea state is drawn per 6-hour block, carrying on from
the block before:

```
x_k  = persistence × x_(k−1) + √(1 − persistence²) × spread × N(0, 1)
Hs_k = monthMeanHsFt[month] × exp(x_k)                     (significant wave height, ft)
```

Hs moves smoothly between blocks over the first hour of each. With a
January mean of 11 ft, about one block in 23 is over 20 ft and about one in
500 over 30 ft.

**The forecast.** The plan screen and the radio show a three-day weather
outlook. The first 24 hours are the truth (the stream is drawn ahead at
spud); after that, each block's centre is the truth blurred by a fixed draw
(`forecastSigma` 0.15 on day 2, 0.25 on day 3) and shown as a band
(`± 30%` on day 2, `± 50%` on day 3), the same forecast-and-truth idea as
the rock. The formulas are in `src/sim/sea.ts`, the rigs' numbers in
`src/data/tuning/sea.json`.

| Operation | Allowed up to Hs | Rig | Why |
| --- | --- | --- | --- |
| Drilling, tripping, circulating | 20 ft | semi | the heave compensator's stroke |
| Running casing, cementing, the BOP test | 13 ft | semi | long strings hanging off the rig |
| Crane lifts (casing and mud aboard) | 12 ft | both | the supply boat alongside |
| Jacking up or down, moving | 8 ft, for 6 hours | jackup | legs landing on the seabed |
| Staying latched to the BOP | 30 ft | semi | over this the riser must come off (section 6) |

Starting values in `src/data/tuning/sea.json` `limitsFt` (they belong to
the rigs, so they sit with the heave numbers rather than the region).

## 4. Weather days

When the sea is over an operation's limit, the crew **waits on weather**:
the toolpush calls it on the radio, the drilling stops with the bit off
bottom and the pumps circulating slowly, and the clock runs at the crew's
speed (`time.json` `crew.waitOnWeather`, 1,440×: a day in a minute) until
the forecast block is back under the limit. Kicks, losses and the rest of
the sim still run during the wait; a warning sign drops the clock to the
played speed as always.

Who pays for a weather day (`economy.json` `weather`):

| Contract | Weather hours |
| --- | --- |
| Daywork | the operator pays the rig cost with no markup (`standbyShare` 1.0) and the hours don't count against par or the budget |
| Footage | Sundog pays up to the weather clause (below); the footage price allows for the month's expected weather |
| Turnkey | Sundog pays up to the weather clause; the price allows for it the same way |

```
expected weather share  = the share of the month's blocks over the drilling limit, from the month's mean and spread
footage and turnkey price × (1 + expected weather share)
```

So a summer footage well is cheaper and riskier than it looks, and a winter
one pays more for the time the sea will take.

**The weather clause** (late-career update, 20 Dec 2026). On footage and
turnkey, Sundog carries the weather the price allowed for (par hours × the
expected share) plus `carryHours` (24) more. Past that, the operator pays
the standby at the rig's cost × `standbyShare`, the same as daywork
(`src/game/economy.ts` `weatherStandby`, for played and off-screen wells
alike; the report shows it as "Weather standby, operator paid").

```
standby = max(0, weather hours − (par hours × expected share + carryHours)) × rig cost an hour × standbyShare
```

*Why:* a December semi's price allows about 4% weather, but one long storm
can hold a well for half its time. Without the clause the whole-career run
lost $8.1M on one turnkey well (a $24M price), and a test well lost $11M.
Kicks, slow drilling and trips stay Sundog's risk on turnkey.

**Casing points wait for the sea.** Casing can't come aboard over the crane
limit or be run over the casing limit, so reaching a casing point in a
storm means a weather wait. The plan screen's outlook lets the player time
it: drill slower, or circulate the hole clean while the sea drops.

**The jackup's move.** The rig move day (`career.json` `rigMoveDays`)
becomes, for a jackup, the move plus the wait for 6 hours of sea under the
jacking limit, at most 36 hours (`jackMaxHours`; past that Skarholt takes
over the standby), at `moveShare` (0.5) of the day rate, paid by Sundog
when the well is done. The plan screen shows the wait to expect in the
well's month (the mean of 200 fixed draws): next to nothing in summer,
about a day in December.

*As built (18 Dec 2026):* the first numbers (6 ft for 24 hours, no cap) had
a winter jackup waiting a month to move, $2.25M of standby. The jackup
stops for nothing else but crane work, so on its wells only casing points
wait on weather, and its footage price allows for the crane's share
(`sea.json` `pricing`: the month's share over 10 ft × 0.2, about a fifth
of a well being crane work).

**Crane lifts.** Every casing job and every 300 bbl of new mud brings a
crane lift, a new crew task (`craneLift`, rolling `struckByLoad` or
`pinchedHand`, iron roughneck no help). Its incident chance is
`× (1 + Hs / 10)`: a lift at 9 ft is nearly twice as risky as one in a calm.

## 5. Heave (the semi-submersible)

The rig rises and falls with the swell. Its heave (crest to trough, ft) is
a fraction of the wave height, `heave = raoHeave × Hs` (`raoHeave` 0.35: an
11 ft January sea heaves the rig about 3.9 ft), on a `heavePeriodS` (12 s)
cycle.

**The heave compensator** (standard on the semi) holds the
string still while drilling, but not perfectly:

```
WOB swing     = ± compResidual × heave            (compResidual 0.8 klb per ft: ±3.1 klb in a January sea)
bit wear      × (1 + heaveWear × heave)           (heaveWear 0.03 per ft)
```

The weight indicator and dial show the swing. Holding weight inside a band
is harder, and a PDC bit at light weight in a big swell chips (the bounce
rule, `drilling.json`).

**Surge and swab on connections.** With the string in the slips it moves
with the rig, so every swell pushes it down and pulls it up the hole:

```
pipeSpeedFtPerMin = π × heave / heavePeriodS × 60
surgePsi          = surgeK × MW × pipeSpeedFtPerMin × MD / 1000 / (holeIn − pipeOdIn)
```

with `surgeK` 0.014: about ±50 psi at 15,000 ft in a January sea. Bottomhole
pressure swings by that amount every 12 seconds while the slips are set. In
a narrow window that is enough to swab in a little gas or break down a weak
shoe, so in a big sea the connection gas lamp tells the truth.

**Above the drilling limit** the compensator runs out of stroke: the crew
waits on weather (section 4). Reduced motion stops the camera's heave, as
plan v2.1 says; the gauges still show it.

*As built (19 Dec 2026):* heave, the WOB swing, the wear and the surge on
connections are in `tour.ts` (from `sea.ts`), on the semi only (the jackup
stands on the seabed). Over 20 ft the bit comes off bottom by itself: the
toolpush calls the wait, the mode reads "Weather wait", the clock runs at
the crew's weather-wait speed, and when the sea drops back under the limit
he sends the bit back to bottom. Pumps and rotary stay the driller's, so
the hole is still circulated. The PDC bounce rule is the one already in
`drilling.json`; heave doesn't add a new one.

## 6. The riser, the subsea BOP and gas in the riser

*As built (19 Dec 2026, save version 17; `src/sim/riser.ts`):*

- **The riser in the column.** Latched with the BOP open, the annulus
  above the seabed is the riser's (`Geometry.riser`), so bottoms up on the
  semi takes far longer. Shutting in cuts the riser off: its contents come
  out of the column and the annulus above the seabed becomes the choke
  line (0.0087 bbl/ft), full of the riser's mud. Opening up puts the riser
  back, refilled with the pits' mud (the crew circulates it with the
  booster line while the BOP is shut, so the riser never holds old light
  mud over a kill).
- **Gas past the stack.** Gas above the seabed at the shut-in is tracked on
  its own: it rises at `riserGasRiseFtPerMin` (60 game ft a minute) and
  grows by Boyle's law at the riser's pressure. The mud logger calls it at
  once ("Gas past the stack!"), the flow check button turns into
  **Divert**, and the shut-in clock stays at 10x until it's out. Over 10 bbl
  within 1,000 ft of the top it unloads: the riser's mud above it is lost
  (paid as new mud, in the report's Other), and without the diverter it is
  a crew task roll at 8 times the chance (`riserUnload`, "hit by mud and
  gas from the rotary table"). Less than that just breaks out at the bell
  nipple.
- **Choke line friction.** While pumping with the BOP shut, CLF is added
  in full to everything below the seabed (a share of it up the line). The
  kill sheet shows CLF at the kill rate and "Casing as pumps come up"
  (SICP − CLF), and the toolpush says both after the shut-in read and
  coaches the start-up against it. When CLF at the slow rate would be more
  than SICP, the sheet slows the kill until they match (never below half
  the slow rate; `minKillRateShare`), and ICP, FCP and the strokes' time
  follow the slower rate.
- **The emergency disconnect.** When the sea now or in the next forecast
  block is over the latch limit (30 ft), the toolpush calls it and the flow
  check button turns into **Unlatch** (held). It shuts the well in, hangs
  off and unlatches over `disconnectHours` (1); the riser's mud is lost
  overboard. With the riser off the pumps and choke are out of reach and
  the clock runs at the weather pace. The BOP holds the bottomhole pressure
  as it was, so no kick comes in under it, but any gas already in the hole
  keeps migrating, and the gauges show it after re-latching
  (`relatchHours`, 4, once the sea is back under the drilling limit). Still
  latched when the sea passes the limit an hour or more after the call:
  the riser bends (5% of the rig's price, reputation −10, "Bent riser" on
  the report) and the stack lets go of it. A storm that comes up too fast
  to call just gets the riser off, with no damage.

The semi's wells (`greybanks-06` to `09`, Rig manager, reputation 85 to
92) sit in 800 to 3,000 ft of water. Their surface casing is set under the
seabed, not under the rig floor, so the template checker allows a shoe up
to 2,500 ft below the mudline on offshore wells
(`wells.json` `offshoreShoeMaxBelowSeabedFt`) instead of the land range.

On the semi, the hole from the seabed up is the riser. The sim's column
(`src/sim/column.ts`) gains its shape:

```
annulus capacity above mudlineFt = riser (0.3695 bbl/ft for 19.5 in) − pipe displacement
annulus capacity below mudlineFt = the hole's, as now
choke line                       = a third column of mudlineFt ft at 0.0087 bbl/ft (3 in inside)
```

Slugs carry on moving through the change of size, so bottoms-up takes
longer and a gas bubble slows as it enters the riser.

**Shutting in closes the BOP at the seabed, not at the rig.** Everything in
the hole below the BOP is shut in as on land. Anything already above it, in
the riser, is open to the air: a gas slug that got past the BOP before the
shut-in keeps rising, expanding with nothing to hold it (Boyle's law at the
riser's own pressure), and throws the riser's mud up through the rotary
table when it nears the surface.

```
riser gas in the riser at shut-in → it keeps migrating and expanding
riser unloading when riser gas within 1,000 ft of surface exceeds unloadBbl (10 bbl)
```

**The diverter.** A new button, **Divert**, sends whatever comes up the
riser overboard through the diverter lines instead of onto the floor. The
mud thrown overboard is lost from the pits (paid for as new mud). Riser gas
that unloads without the diverter shut is a crew task roll at
`× riserUnload` (8) and an incident report "mud and gas on the rig floor";
nobody is hurt on screen, as the safety rule says, and the Divert button is
the fix. The radio calls gas in the riser ("gas past the stack") as soon as
there is any above the BOP after a shut-in.

So the lesson offshore is the same as on land, only sharper: shut in
early, before the gas gets past the stack.

**The choke line.** With the BOP shut, the kill goes up the choke line, not
the riser. Its friction adds to bottomhole pressure while circulating:

```
CLF = k_cl × MW × (Q / 1000)^1.8 × mudlineFt / 1000          (k_cl 110, scaled from k_pipe's 20 for the thinner line)
BHP while killing = the column + the choke's pressure + CLF
```

The crew measures the choke line friction with the slow circulating rates
(it goes on the kill sheet as **CLF**). Bringing the pumps up to the kill
rate, the driller holds the casing gauge at `SICP − CLF`, not at SICP; the
toolpush coaches it. In the deepest water CLF can be bigger than a small kick's SICP: then even
the choke wide open over-pressures the hole, and a slower kill rate is the
only way to keep the shoe whole. When gas reaches the thin choke line it
races up it and the casing pressure drops sharply as its hydrostatic goes:
the column already gives that, once the choke line is a column of its own.

**Riser margin.** If the riser comes off, the mud between the seabed and the
rig is replaced by seawater, and the well loses that much hydrostatic:

```
BHP with the riser off  = 0.052 × (8.6 × waterDepthFt + MW × (TVD − mudlineFt))
riser margin            = the mud weight that keeps BHP with the riser off over the true pore pressure
```

The plan screen shows, for each section, whether the planned mud has riser
margin. Most deep sections won't; that is normal offshore and only matters
when the riser comes off.

**Emergency disconnect.** When the forecast block is over the latch limit
(30 ft), the toolpush calls it a few hours ahead: the crew hangs the pipe
off on the BOP rams, shuts the BOP and unlatches the riser (a **Disconnect**
the player confirms; 1 game hour). The riser's mud is lost overboard. The
well waits on the seabed with the BOP shut: if the mud had no riser margin,
the open hole goes underbalanced and a kick comes in under the shut BOP,
contained but waiting. Re-latching after the storm takes `relatchHours`
(4) and refills the riser with new mud; the shut-in pressures on the gauges
then show whether a kill comes first. Not disconnecting in time bends the
riser: `riserDamageShare` (0.05) of the rig's price and a reputation hit
(`riserDamage`, −10).

## 7. Shallow gas

*As built (19 Dec 2026): cut.* Every well in the game picks up below the
surface casing (the top hole is the crew's, before the tour starts), so
there is no section of the well where the player could meet shallow gas.
Building it would mean playing the top hole too. The rules below stay as
the plan in case that ever changes; no template carries `shallowGas`.

The top hole on both rigs is drilled before there is a BOP: the jackup
drills it on a diverter, the semi drills it with no riser at all, the mud
going out on the seabed. A Grey Banks template may carry a **shallow gas
sand** (`shallowGas` in the template, chance per seed) in that section.

| Rig | What happens | What the player does |
| --- | --- | --- |
| jackup | gas comes up the conductor; it can't be shut in (the rock would break) | **Divert**, and pump heavy mud at the top of the pump range until it dies (pressure in the sand falls as it drains; `drainHalfLifeMin` 20) |
| semi | the gas boils up at the seabed under the rig | the ROV camera shows it; pump heavy mud, or **pull off location** on the anchors and spud again 200 ft away (the top hole's time is lost, the well is safe) |

The template checker makes sure the surface casing is set below the shallow
gas on every seed.

## 8. Very expensive mistakes

The day rates already make time expensive. On top:

- A blowout offshore costs the repairs (`blowout.repairShare` of the rig's
  price, as everywhere) plus a spill clean-up (`offshore.spillDollars`,
  $2,000,000) and twice the reputation hit (−60). *The clean-up and the
  doubled hit aren't built: today a blowout offshore costs the same as on
  land.*
- A bent riser (section 6) and a lost shallow-gas top hole cost what they
  cost in time and money; the well report lists each.
- The incident report and the share card show the costs as they are.

## 9. Rig manager

Rank 5. `career.json` already has a line (10 wells as a Toolpush and
reputation 70, counted since the last promotion; a lost-time incident
starts the count again). `playableRanks` gains `manager`. A Rig manager:

- takes **turnkey** contracts again (the Toolpush gives them up,
  `docs/rules/OSSARA.md` section 6);
- may own the semi-submersible and the Arctic winter rig, and sees deep
  water and Frostbank wells;
- runs a **fleet** of up to three rigs;
- still takes the chair for the hard tours (plan v2.1).

**The fleet.** Sundog may own `fleetSlots` rigs: two at promotion, three
once the career has 40 wells and reputation 85 (plan v2.1's Rig manager
row). Each rig keeps its own rig kit and crew (crew stars from
`docs/rules/OSSARA.md`); kit marked "travels" moves with the player's rig.
On the job board each offer can go to any idle rig that can drill it.

The player drills one well at a time, on the rig they are sitting in.
While they do, each other rig with a job works its well **off screen**,
run by its toolpush, and its result comes in when the player's well ends
(one off-screen well per played well):

```
hours         = par × exp(N(offscreenTimeMu, offscreenTimeSigma))       (mu 0.15 + 0.05 × (3 − stars), sigma 0.15)
trouble       ~ kicksPerWell and stuckPerWell from the template, × (1 + 0.15 × (3 − stars))
incidents     = the crew tasks of a par well, rolled on the career's fleet stream with the safety rates
blowout       = blowoutPerWell (1 in 400) × (1 + 0.5 × (3 − stars))
money         = settle() on those hours, as for a played well
reputation    = half of what a played well would earn or lose
```

The results are shown on a **fleet report** card between wells, and they
count in Sundog's safety record. An idle rig costs `stackedShare` (0.2) of
its day rate for the days the player's well takes, or `coldStackedShare`
(0.05) while no work it could drill is open: **cold stacked**, crew sent
home, rig laid up (an Arctic rig out of the ice-road season, a land rig in
breakup; late-career update, 20 Dec 2026, my pick). Before, an Arctic rig
kept after its legend cost about $180k a well all summer.

**Taking the chair.** When an off-screen well rolls a kick, the toolpush
calls the player out: between wells, a **call-out** offers to play that
well's hard tour, starting with the well just shut in on that rig (the
same start as the `?scene=kill` test scene, on that well and depth). The
player runs the kill; its result replaces the roll. Turning down the
call-out leaves it to the roll, with the crew's stars.

**As built** (`src/game/fleet.ts`, numbers in `fleet.json`):

- Every rig Sundog owns has a number that never changes (`rigUid`); the
  Fleet card on the career screen lists them: "Rig 1: Jackup, you're sitting
  in this one", "Rig 2: Heavy desert rig, drilling Ossara National Oil 15-04
  on daywork", "Rig 3: Triple rig, stacked".
- A fleet rig is bought outright from the rig shop (**Add to fleet**, no
  trade-in), comes with its built-in kit and a new 3-star crew, and sells
  for half what was spent on it. **Move here** swaps seats with a stacked
  rig between wells (each keeps its rig kit and crew; kit that travels
  goes with the player; a rig move day). Not on a pad.
- The board shows one more offer a fleet rig, from every template any of
  Sundog's rigs can drill. An offer the player's rig can't drill says so;
  each stacked rig that can drill it gets a **Send rig N** button, usable
  mid-well. The toolpush takes it on whichever offered contract pays best
  at par. Pads aren't sent (they're drilled from the chair).
- Every free rig (the player's and each stacked fleet rig) sees at least
  one well it can drill, when one is open (late-career update, 20 Dec
  2026): if the drawn board has none for it, one more is drawn for it
  from its own stream (`<seed>:<board>:board:<rig number>`). An offshore
  or Arctic rig drills only its own few templates, so a random board left
  a semi stacked about two wells in three, at $70k a day, and the
  whole-career run's fleet lost up to $1.6M a well.
- Off-screen wells: as the formula above, with a kick a well at 30%
  (written up one time in four), 8 hours for a kick, a blowout losing the
  well at half its hours, recordable 10% and lost-time 2% a well (times the
  crew's incident factor), money as `settle()` works it at those hours with
  par's bits, mud and casing. Offshore the month's weather share is added
  and paid as for a played well. An off-screen Arctic well always makes
  the ice road (its toolpush moves on when the road is short). Off-screen
  wells don't count toward the player's promotion, but do count toward the
  third slot's 40 wells and in the safety record.
- The fleet report is a list under the job board after each well, one
  line a rig.
- **Call-outs.** Half the kicks an off-screen well rolls (`calloutShare`
  0.5, one call-out at a time) call the player out instead. The rig keeps
  its well, and the career screen shows an amber **Call-out: rig N** card
  above everything: **Take the chair** or **Leave it to the crew**. Taking
  a well off the board leaves it to the crew too.
  - The chair starts as the toolpush's radio call, not mid-shut-in (a
    change from the rules above: catching the kick is half the job). The
    tour is that rig's well cut down to the kill: 60 ft above one of its
    fluid sands (drawn), mud 0.4 ppg under the sand's pore pressure, the
    casing above already set, the rock as forecast, TD 300 ft past the
    sand's top, on that rig with its kit and crew. No plan screen.
  - The well goes back to the crew when the player opens up dead with the
    kick out (or, if they weighted up and no kick came, at the short TD).
    The tour settles as **handed back**: daywork and footage pay as played,
    no turnkey price and no daywork bonus (those belong to the whole well);
    reputation is the kick's grade and any incidents. The report says
    "Kick killed, well handed back" and shows no par.
  - The rest of the well is rolled for the crew with no second kick and no
    blowout, and the two go in the log as one off-screen well marked as the
    chair's. A blowout in the chair loses the well. Left to the crew, the
    well is rolled with the kick it took. Neither moves the career day.
  - Tuning in `fleet.json` (`calloutShare`, `chairAboveFt`,
    `chairMudUnderPpg`, `chairPastFt`); code in `src/game/fleet.ts`
    (`chairWell`, `leaveCallout`, `finishCallout`), `takeChair` in
    `src/sim/tour.ts`, `takeChairFor` and `payChair` in
    `src/game/session.ts`. Test scene: `?scene=fleet` (the card).
- **Fitting out a fleet rig** (late-career update, after 1.0). The shop
  and the Crew card have a **Fitting out** row of buttons while Sundog has
  a stacked fleet rig: the player's own rig, then each stacked one. Picking
  a fleet rig makes the shop buy kit for that rig (same prices and rules,
  `outfitFleetRig`, money on hand) and the Crew card hire for it from its
  own draw of crews (`fleetHires`, `hireFleetCrew`; no day passes, as the
  player doesn't move). A rig that is drilling can't be fitted out. Each
  rig's card lists its kit.
  - **Kit works off screen** (`offScreenKit`, `fleet.json` `kitHours`,
    `kitIncidents`, `kitWriteUps`, my picks): iron roughneck x0.96 of the
    hours, pipe handler x0.94, autodriller x0.98, extra pump x0.97,
    shakers x0.98; recordable and lost-time chances x0.8 for the iron
    roughneck, x0.7 for the pipe handler, x0.85 for the heated floor
    (second-hand: no safety help, safety.json's x1.25 cancels it); a kick
    is written up x0.6 as often with PVT, x0.8 with the gas detector. A
    fully kitted rig drills about 15% faster than a bare one and has
    about half the incidents.
  - **Fleet crews learn** as the player's does (`crewAfterWell` in
    `career.ts`): a star after five clean wells together, one lost at a
    lost-time incident. The fleet report says when.
  - Kit that travels bought for a fleet rig stays with that rig while the
    player sits elsewhere; moving onto it, the player's own copy stays on
    the rig they leave, so a swap never loses kit.

## 10. The 3D window

- The sea instead of the lease: a moving water surface and a horizon, the
  supply boat alongside in a crane lift, spray in a storm. The semi's
  camera rises and falls with the heave (not with reduced motion).
- Day and night at latitude 60 (`latitudeDeg`): winter days about six
  hours long.
- The blowout scene offshore: the spray, the crew clearing the floor to the
  lifeboats, then the fire, as on land.
- The phone budget is every rig's: 150 draw calls, and 400k triangles on
  Full or 150k on Lite (`docs/RIG.md`).

**As built** (`src/render/sea.ts`, `src/render/site.ts`, numbers in
`render.json` `sea` and `site`):

- The sea is a 1.2 km water plane the rig's air gap below the floor (100 ft
  on the jackup, 80 on the semi), with four long-crested waves summed in
  its shader, crest to trough the sim's significant wave height. It picks
  up some of the horizon's colour, so it reads by day and goes dark at
  night; the sky's lower half matches it far out. The prairie is hidden.
- The deck is a bake of its own (`docs/RIG.md`, the offshore style): cranes,
  accommodation with the helideck on its roof, pipe deck, lifeboats and a
  burner boom.
- The jackup: a grey hull under the deck and three yellow lattice legs
  standing 42 m over it. The semi: a deeper deck box on four red columns
  braced above the water. The drillship: a ship's hull, dark blue over a red
  bottom, its bow raked and flared, under a deck of its own (section 12).
- The semi's heave moves the sea past the rig (an 11-second swell, the
  sim's heave as its height); the rig and the view stay put. Nothing moves
  with reduced motion.
- Day length follows `latitudeDeg` (60).
- Offshore the scene uses fewer draw calls than the land rig and about 15k
  triangles, inside the render check's budget (it now opens both rigs).
- Not built yet: the supply boat coming alongside in a crane lift (it stands
  off the rig).

## 11. Targets for the balance bot

| Target | Value |
| --- | --- |
| Careful driver | finishes every Grey Banks template over 50 seeds with no blowout and no riser unloading |
| Greedy driver | gets gas past the stack at least once in 10 kicks on the semi |
| Weather | a winter Grey Banks well spends 5 to 15% of its time waiting on weather; a summer one under 5% |
| Heave | a careful driver on the semi keeps the bit within 10% of par wear in a winter sea |
| Deep water | a careful driver's kill in 2,000 ft of water keeps the shoe whole with the CLF rule |
| Fleet | a three-rig fleet with 3-star crews earns about 2.5 times one rig's profit over 20 wells |
| Money | a jackup well pays about 1.5 Ossara wells' profit and the jackup pays back in 5 to 8 wells; a semi well pays about 2.5 and the semi pays back in 6 to 9; the drillship pays back in 6 to 9 |
| Drillship | a blackout, squall or drive-off 1 to 2 times a well; a careful driver cuts the pipe in under 1 well in 10, a greedy one more often |
| Reputation | Rig manager by about well 35 for a careful player |
| Time | an 18,000 ft offshore well plays in 35 to 50 real minutes for a careful driver, weather waits included |

As run (19 Dec 2026, `docs/BALANCE-OFFSHORE.md`): everything the bot can
measure is met except the well-pay ratios (a jackup well pays about 3
Ossara wells, a semi well about 4). Those can't hold with the paybacks at
the kept prices, and the paybacks win. To get there the winter sea came down
to 11 ft, the crane limit went to 12 ft, jacking waits 6 hours (at most 36),
and the semi works at half markup (`rigs.json` `markupScale`).

## 12. The drillship and ultra-deep water

The rig above the semi (Kelbo, 25 Dec 2026): a ship with a derrick
amidships that works in 5,000 to 10,500 ft of water, too deep for anchors.
Thrusters hold it over the well, and the play is what happens when they
can't.

| Tuning (`rigs.json`, `sea.json`) | `drillship` | `semi`, for comparison |
| --- | --- | --- |
| `maxDepthFt` | 35,000 | 30,000 |
| `hookLoadKlb` | 2,000 | 1,250 |
| `pumps`, `gpm` | 5, 0 to 1,500 | 4, 0 to 1,400 |
| `waterDepthFt` | 4,000 to 12,000 | 800 to 3,000 |
| `airGapFt` | 90 | 80 |
| `chokeLineIdIn` | 4.5 in | 3 in |
| `dayRate` | $500,000 | $350,000 |
| `price` | $28,000,000 | $18,000,000 |
| Limits: drill, casing, crane, latched | 18, 13, 12, 28 ft | 20, 13, 12, 30 ft |
| `raoHeave` | 0.4 | 0.35 |

**The wells.** `greybanks-10` to `13`, Rig manager, reputation 88 to 94:
5,000 to 10,500 ft of water, TD 20,500 to 26,500 ft. The job board and the
plan screen call them "Ultra-deep water" (`wells.json` `ultraDeepWaterFt`).
They aren't super-deep: that label counts rock, not sea.

**The choke line.** Through the semi's 3 in line, 10,000 ft of water would
put thousands of psi on the shoe in a kill. Friction goes with the inside
diameter to the power `lineExponent` (4.8), so the ship's 4.5 in line
gives about a seventh of it.

### Holding the well

Everything is a share of the thrusters' full push:

```
the sea asks for   demandBase (0.15) + (Hs / 34)^2 + a squall's push
the engines give   the share of the engines running − the drilling's load
drilling's load    0.10 × rpm / top rpm + 0.20 × gpm / top gpm
short of it        the ship leaves the well at 160 ft a minute for a whole share, eased into over a minute
power to spare     it comes back at 40 ft a minute
```

On a quiet day the thrusters hold through any sea the ship may stay latched
in, drilling flat out. Three things upset that, 3 hours and then 9 more on
average of drilling with the riser on after the last (`gapHours`,
`meanHours`; about one or two a well), from their own seeded stream:

| Event | What happens | What helps |
| --- | --- | --- |
| Blackout (45%) | part of the power plant trips, leaving 5 to 32% of the engines; they come back in three stages over 10 to 22 minutes | pumps and rotary back: the thrusters get their share |
| Squall (35%) | wind and current push with 0.55 to 0.85 for 15 to 35 minutes | the same |
| Drive-off (20%) | a bad position fix: the ship drives itself off, 2 to 4 minutes, until it is taken by hand | nothing but the disconnect; more power doesn't stop it |

### The watch circle

The riser leans by the angle, so the rings are shares of the water depth
and deeper water gives more time:

| Ring | At | In 6,000 ft | What it means |
| --- | --- | --- | --- |
| Yellow | 2% | 120 ft | the bit comes off bottom by itself; unlatch now and it's clean |
| Red | 5% | 300 ft | no time to hang off: unlatching cuts the pipe |
| Limit | 8% | 480 ft | the riser can take no more |

While the ship is moving off, the clock drops to a shut-in's pace (10x)
whatever the speed button says. The flow check button turns into
**Unlatch** (held), and in the red into **Cut and go**.

- **Unlatched in time:** the well is shut in, the pipe hung off on the rams
  and the riser let go in `hangOffMinutes` (4).
- **In the red**, or if the ship gets there while hanging off: the shear
  rams cut the pipe in `shearSeconds` (45). $600,000 for the pipe and tools,
  and 18 more hours to fish it out before drilling starts again.
- **Never unlatched:** at the limit the riser bends (5% of the ship's
  price, reputation −10, as section 6) and the stack lets go by itself.

Either way the riser's mud is lost overboard, the BOP keeps the well shut
in on the seabed, and the riser goes back on (`relatchHours`) once the ship
is home and the event is over. No casing is started while the ship is in
trouble: the rams can't cut casing.

The bridge is a voice of its own on the radio ("Bridge"), text only. The
panel has a watch circle over the cab window: the rings, the ship as a
dot, how far off, and on a tall screen the engines' share.

In the 3D window she is a rig kit style of her own (`docs/RIG.md`), and between
wells she sails there herself, with no tugs (`docs/MOVE.md`).

## 13. Save

Grey Banks and the fleet were planned as save version 14; the jackup's
sea lands as version 15 (milestone 10's salt and heat took 14 first) and
the semi and the fleet take the next free numbers. The saved well gains the rig's `bop` kind, `waterDepthFt` and
`airGapFt`, and any shallow gas sand. The tour gains `tour.sea` (the
current block, the stream's carry-over value and the outlook), the heave,
the riser state (latched, disconnected, re-latching), the diverter, and the
choke line's slugs. The career gains the fleet (each rig with its kit,
crew and job), the off-screen wells in progress and any call-out waiting.
A version 13 save is a land well with one rig, so it loads with no sea, no
riser and a fleet of one. The drillship's `tour.station` came with version 32.

## Picks for Kelbo to check

Every number above is my pick unless it says "plan v2.1". The ones that
change how the game feels: the jackup's $9M and the semi's $18M (game
money); the sea's monthly wave heights and the weather limits (20 ft to
drill, 13 ft for casing, 12 ft for the crane, 30 ft to stay latched, 8 ft
for 6 hours to jack up, at most 36 hours' wait; all eased on 19 Dec 2026
after the balance run, `docs/BALANCE-OFFSHORE.md`); daywork paying weather
hours at cost; the riser unloading rule and the Divert button; pulling off
location as the semi's answer to shallow gas; the spill cost and the
doubled reputation hit offshore; the fleet's off-screen roll and the
call-out; the third fleet slot at 40 wells and reputation 85 (plan v2.1's
Rig manager row, read as the fleet's growth since Rig manager is the top
rank); the 3D look (since redone with its own offshore bake); all of the
drillship's numbers in section 12, above all the $36M, the $500,000 a day
and how often something upsets it.
