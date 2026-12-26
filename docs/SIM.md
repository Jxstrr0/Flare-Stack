# How the sim works

The sim is one pure, seeded model of the well in `src/sim/`. The screens only
read it and send it inputs. Every number it uses lives in
`src/data/tuning/*.json`, and every formula has a unit test in `tests/sim/`.

## Random numbers (`rng.ts`)

sfc32 seeded by cyrb128, one named stream per system (`rock`, `kick`, `gas`,
`noise`, `radio`, `bit`, `weather`, `incident`, `steer`, `sea`, `stuck`). A well's seed plus a stream name gives that stream,
so the same seed always plays the same well, and extra draws in one system
never change another. Each stream's state is four numbers, saved with the game.

## Pressure (`well.ts`)

| What | Formula | Notes |
| --- | --- | --- |
| Hydrostatic | `P = 0.052 × MW × TVD` | psi, from ppg and ft |
| Annular friction | `APL = kHole × MW × (Q/1000)^1.8 × MD/1000` | kHole 1.6 for an 8.75 in hole; zero with pumps off |
| ECD | `ECD = MW + APL / (0.052 × TVD)` | 11.3 ppg at 850 gpm and 4,500 ft gives 11.56, inside Kick's 11.49 to 11.62 |
| Influx | `q = cPerm × underbalance × open ft / 1000` | bbl/min; cPerm 0.0005 (tight sand) to 0.004 (fractured carbonate) |
| Losses | `q = cLoss × psi over fracture × weak ft / 1000` | plan v2; cLoss by rock (0.001 tight to 0.02 fractured carbonate), weak ft at most 100 |
| Standpipe | `SPP = P_string + P_bit + APL` | plan v2; 2,705 psi at 11.3 ppg, 850 gpm, 4,500 ft, inside Kick's 2,188 to 3,211; zero with pumps off |
| String friction | `P_string = kPipe × MW × (Q/1000)^1.8 × MD/1000` | kPipe 20 for 5 in pipe |
| Bit nozzles | `P_bit = MW × Q² / (12031 × TFA²)` | TFA 0.6 sq in |
| Pipe capacity | `C = ID² / 1029.4` | bbl/ft; 5 in pipe (4.276 in ID) holds 142 bbl at 8,000 ft, 1,421 strokes at 0.1 bbl a stroke |
| Annulus capacity | `C = (Dhole² − OD²) / 1029.4` | bbl/ft; 8.75 in hole round 5 in pipe holds 401 bbl at 8,000 ft |
| Kill mud | `KMW = MW + SIDPP / (0.052 × TVD)` | mixed rounded up to 0.1 ppg (11.22 is mixed as 11.3) |
| ICP | `ICP = SIDPP + P_SCR` | 300 + 600 = 900 psi in plan v2's example |
| FCP | `FCP = P_SCR × KMW / MW` | 600 × 11.3 / 10.5 = 646 psi |
| MAASP | `MAASP = (EMW_LOT − MW) × 0.052 × TVD_shoe` | 13.5 ppg leak-off, 10.5 ppg mud, 3,500 ft shoe: 546 psi |
| Differential sticking | still over 2 min, over 300 psi against open permeable rock | |

`readOpenHole` reads every open layer (below the casing shoe, above the bit)
against the pressure in the hole, which the fluid column gives at any depth:
light kick fluid, kill mud and pressure held at the surface all make it
differ with depth. Each layer's kick side is read at its deepest open point
and its fracture side at whichever end is worse (with pressure on the
casing, that is the top, just under the shoe). It returns each layer's gap
to pore and fracture pressure, the total influx and losses, and the
tightest margins either side.

## The fluid column (`column.ts`)

Plan v2's well model: the drill string (filled from the top) and the annulus
(filled from the bit up) are stacks of slugs, each a fluid (mud, gas, oil or
water) with a volume and a density. Positions come from stacking volumes by
each column's capacity in bbl per ft.

| What | How |
| --- | --- |
| Pumping | Pit mud goes in at the top of the string; the same volume leaves the bit into the bottom of the annulus; whatever no longer fits leaves the top of the annulus |
| Pressure at a depth | Surface pressure + the weight of every slug above (0.052 x density x height) + a share of the annular friction by depth |
| Gas | Absolute pressure x volume stays the same (Boyle), so gas grows as it rises; with the pumps off it migrates up about 1,000 ft per game hour |
| Losses | Mud leaves at the losing depth; with the pumps off the level in the annulus falls, which lowers bottomhole pressure |
| Closed well | With the BOP shut, fluid only leaves through the choke. The well is slightly springy (each bbl squeezed in raises the pressure by 1 / (compressibility x liquid volume), about 1,500 psi per bbl in a 4,800 ft single-rig hole), and much softer with gas in it. The surface pressure is solved each step so that what comes in matches what the choke lets out |
| Choke | `P = MW x Q^2 / (12031 x A^2)`, the nozzle formula; the open area is 2 sq in x opening squared, so the fader is fine near closed |

Neighbouring mud slugs within 0.02 ppg are blended, and a stack never holds
more than 40 slugs. Plan v2's worked example volumes (142 bbl in 8,000 ft of
5 in pipe, 401 bbl of annulus) are tests.

## Forecast and truth (`truth.ts`)

The well file is the forecast: what the offset wells say each layer's pore
and fracture pressure will be. The plan screen, the ECD gauge's band, its
colour, the helper line ("ECD 11.62, forecast window 11.0 to 12.5: safe"),
the hole view and the toolpush's calls all show the forecast. The sim
drills the truth, drawn once from the seed's `rock` stream when the tour
starts and kept in the tour state, so a saved well never changes:

- Each layer's true pore and fracture pressure is the forecast plus its own
  offset, up to the region's band (Esker Plains ±0.2 ppg, `regions.json`).
- A well file can flag a possible transition zone. In a quarter of wells
  (Esker Plains) one really is there, inside the flagged band: pore pressure
  climbs 0.5 to 1.5 ppg over 200 to 500 ft and stays up below; fracture
  pressure climbs half as much. The climb is cut into 50 ft steps.
- However the draw falls, the true window stays at least 0.8 ppg open.

The truth shows through as it does on a rig: kicks and losses come from it;
the drilling rate feels the true overbalance (a drilling break); background
gas creeps up, by as much as 80 units, where the mud only just holds the
true pore pressure of the rock at the bit, whatever the rock; connection gas
reads that same overbalance as well as the open sands'. The leak-off test
measures the shoe's true strength.

## Casing and the leak-off test

A well file lists its casing points (`casingPoints`); the surface casing
(`shoeFt`) is set and tested before the tour. At a casing point drilling
stops (`casingPoint`) until the driller presses Run casing. The crew trips
out, runs the casing, cements it and trips back in with a new bit, the kind
the plan picked for that section (`plan.bits`) (`casing`): 1 game hour
per 1,000 ft for the trip, 2 for the casing, 6 for the cement, on a 1,440x
crew clock. It costs $30 a foot and a $40,000 cement job (`casing.json`),
paid once even if a shut-in interrupts it. The crew won't start it, or hand
the well over at TD, while the well flows with the pumps off or KICK is lit:
the toolpush says to shut in first.

The new shoe really holds the true fracture pressure of the rock there, less
0.4 to 1.0 ppg if the cement job was poor (a 15% seeded chance). After
10 ft of new hole the crew runs a leak-off test (`leakOff`, 30 game minutes),
which reveals that strength. MAASP comes from the test result, and from the
forecast fracture pressure at the shoe until the test is run. Pressure past
what the shoe holds breaks it down: from then on it holds 0.6 ppg less, takes
mud three times as easily, and the toolpush says what it will hold now.

At TD, Run casing hands the well over (production casing is the next
crew's job).

## Kills (`kill.ts`)

**Slow pump rate.** The crew takes the slow circulating pressure (P_SCR) at
30 strokes a minute (0.1 bbl a stroke, 126 gpm) when the tour starts, and
again on the next connection after every 500 ft or a 0.2 ppg mud change. It
is the standpipe pressure at that rate with the well open: friction down the
string, across the bit and up the annulus.

**Kill sheet.** Filled in once the shut-in pressures settle: SIDPP, SICP, the
kick size (what came in since the well was last opened up), kill mud
(`KMW = MW + SIDPP / (0.052 x TVD)`, mixed rounded up to 0.1), ICP
(`SIDPP + P_SCR`), FCP (`P_SCR x KMW / MW`), strokes to the bit and from the
bit to surface, and MAASP with the old and the kill mud. With gas in the
hole, migration keeps the gauges climbing (about a mud column's weight per
1,000 ft an hour), so the reading is taken once they only climb at that pace.

From Senior driller (without the Kill coach assist) the driller works out
four lines themselves: kill mud, ICP, FCP and strokes to the bit. The screen
sends `sheetYours` with the inputs, so the toolpush hands the sheet over
instead of reading out the kill mud, and `checkKillSheet` marks what the
player typed against the toolpush's working (tolerances in `well.json`
`kill.sheetCheck`); its only change to the tour is the toolpush's answer on
the radio. Until the sheet checks out the session holds the pumps at zero,
so the kill can't start on a sheet the player hasn't got right. What they
typed isn't saved: after a reload they check it again.

A shut-in that reads under `deadWithinPsi` on both gauges still gets a kill
sheet when there's at least `kickInHoleBbl` (drilling.json) of kick fluid in
the hole: a zone a hair over the mud flows slowly when open but barely shows
shut in, so the crew circulates the influx out on mud mixed up to the next
0.1 ppg. Mud already on a 0.1 step is mixed one step heavier when that zone
needs it: the same mud again would only let it flow each time the well opened. The well only counts as dead, and opening up only zeroes the pit
totals, once the kick fluid is under that line too. (The balance bot found a
Coldspring well that crept in while casing was run, was shut in, called dead
and opened again over and over.)

**Running a kill.** The driller does it with the faders: pumps at the kill
rate, choke holding the drillpipe gauge on the schedule. The mud says which
method it is when the pumps come on:

- Wait and weight (pits already at kill weight): drillpipe falls in a
  straight line from ICP to FCP over the strokes to the bit, then holds FCP
  until kill mud is back at surface.
- Driller's method (old mud): hold ICP for a whole circulation to get the
  kick out; stop, weight up, and the second circulation runs on the wait and
  weight schedule.

When kill mud is round the toolpush says to stop and read. Both gauges under
5 psi with nothing left in the hole is a dead well. If both gauges still
read but the drillpipe's mud already holds the heaviest open rock that can
flow (within `kill.trappedMarginPpg`), the choke was shut on the pumps' friction:
the toolpush calls it trapped pressure and says to bleed it off, and once
bled it stays off. If only the drillpipe reads, that is heavier mud outside the
pipe pushing back up it, which no choke can bleed: that counts as dead too, as
long as the mud in the pipe holds the rock. Otherwise the formation is still winning: a new kill
sheet goes up and the kill runs again.

**Coaching.** The toolpush watches the casing as the pumps come up (it
should hold near SICP), then the pump rate (within 15% of 30 spm) and the
drillpipe gauge (within 50 psi of the schedule), every 2 game minutes at
most. Waiting on kill mud, when migrating gas has pushed the drillpipe 100
psi past its reading, the call is to bleed a little through the choke (the
volumetric method, run on the drillpipe gauge).

**Kick report.** Each kick records its size at shut-in, the shut-in
pressures, the casing pressure and MAASP when they came closest,
the method, when the well was dead and whether it was opened up live. Plan
v2's grading: under 10 bbl, under MAASP and killed is good; over 25 bbl,
past MAASP or opened live is a write-up; anything else is fair.
A kick nobody shuts in counts too (Kelbo, 21 Dec 2026): once the pit gauge
reaches the red KICK lamp with the well open, it goes on the record as a
write-up with its biggest gain, and the toolpush says so. Shutting in while
it's still coming replaces that with the shut-in's own record and grade.

**The column during a kill.** Oil or water that trickles in while the pumps
run mixes into the mud going past (cut mud). When the stack of slugs is
full, the neighbouring pair whose blend changes least (volume times change
in weight) is blended, and a blend with mud in it is mud, so the kill mud
front stays sharp and a sliver of oil never passes for a big kick.

## Swab and surge (`trip.ts`)

Pulling the string out of the hole sucks at the rock (swab); running it back
in pushes on it (surge). On a bit trip, and while the string is pulled at the
start of a casing job, the pressure at the bottom moves by

```
psi = k x MW x pipe speed x TVD / 1000 / (hole - pipe OD)
```

- The pipe speed is the crew's pace. Push pulls 1.8 times as hard as Steady,
  Careful 0.6 times.
- It is strongest with the bit on bottom and gone with it at surface. Running
  in pushes 0.7 as hard as pulling out sucks.
- A dirty hole makes it worse (up to 2.5 times). Managed pressure drilling
  holds back 70%.
- Depth is TVD: counted along the hole, every long lateral would swab itself
  in on the plan's own mud.

At Steady on 12 ppg mud it is worth about 0.17 ppg. The plan's mud is about
0.3 ppg over the forecast, so it is safe at Steady or Careful if the forecast
holds. Push takes about 0.3 ppg or more in heavy mud, and lighter mud has less
to give (Kelbo, 21 Dec 2026: "Fair: careless trips bite"). The plan screen
says which sections are too thin at the crew's pace, the toolpush says it
again before the pipe moves, and the mud logger calls it at 2 bbl, when the
hole stops taking its fill. For a day after a kick is killed, and
until new hole is drilled, the crew pumps the pipe out, which doesn't swab: kill mud only just balances the rock, and
the same trip would kick again and again. Numbers in `trip.json`.

## Hook load and the brake (`hookload.ts`)

The weight indicator reads the hook load: everything hanging from the
travelling block. Weight on bit is what the block lets down onto the bit, so
`WOB = off-bottom weight - hook load`, which is how a driller reads it.
Numbers are in `hookload.json`.

| What | Formula | Notes |
| --- | --- | --- |
| Buoyancy | `BF = 1 - MW / 65.5` | 0.847 in 10 ppg mud |
| Tube weight | `3.4 x pi/4 x (OD^2 - ID^2)` lb/ft | drill pipe x 1.08 for tool joints: 4.5 in pipe 16.2 lb/ft, 6.25 in collars 90.8 |
| String in mud | `(collars + pipe) x BF` | collars at the bottom (780 ft on the single, 930 on the double, 900 ft of 8 in on the triple), sized so the rig's top weight on bit stays inside 85% of their weight in mud |
| Hook load | block + string in mud - WOB | picking up adds the drag; sliding down without turning takes off 80% of it; in the slips the hook holds only the block (12 klb single, 35 double) |
| Stretch | `k = E x A / L` | klb per ft of block travel; 3,000 ft of 4.5 in pipe is 44 klb a foot |
| Brake feed | `60 ft/min x release^2` | release 0 is the brake set, 1 fully off; a quarter off is 225 ft/hr |
| Weight under the brake | `dW/dt = k x (feed - ROP)` | solved each step with the drilling rate at the new weight, so it is steady at any stiffness |

**The brake** (the landscape cab, `inputs.brakeRelease`) lets the block down;
the weight follows. Off bottom the block comes down at the feed until the
bit tags bottom; on bottom the weight builds when the block comes down faster
than the bit drills and drills off when it comes down slower. Held still, the
weight settles where the drilling rate matches the feed, so hard rock stacks
more weight for the same handle, and a drilling break drills the weight off.
The weight can't pass what the string weighs in mud. Past the rig's top
weight on bit the bit founders (it drills no faster) and wears 0.1% a foot
per 10 klb over, and the floorhand calls it.

**The sweet spot** (Kelbo, 21 Dec 2026; `bitEdge` in `drilling.ts`, numbers in
`drilling.json` edge). Each rock has its own best weight and best rotary,
`edgeWob` and `edgeRpm` in `rock.json`, as shares of the rig's top: soft rock
wants the bit light and fast, hard rock heavy and slow. From 70% of both edges
the bit cuts better and better, up to 30% more right on them. Past either one
the extra is wasted, the bit chatters, the rate falls (70% of itself for a
whole edge over, never under 40%) and the bit wears faster (an autodriller
takes half of that out). `edgeNow(state)` tells the screens: the Rate gauge's
bar fills to this rock's best and goes amber past it, the bit rattles in the
machinery sound, the cab shakes, and two toolpush tips (`pastWeight`,
`pastRotary`) say which fader to ease. Riding the edge drills about as fast as
full faders used to; full faders now do about as well as a careful driver.
Sliding has no spot, and the brake works on the plain rate, so weight past an
edge doesn't run away from a steady handle. Par's expert stays at 95% of each
edge or 40 klb and 180 rpm, whichever is less, which moved par by under 3%.

**The fader** (portrait, and anyone who switches it on) sets the weight
straight, as before. A connection, flow check, shut-in or trip leaves the bit
5 ft off bottom with no weight on it.

The weight indicator through a connection: picking up (heavy, with drag),
in the slips (the block alone), then slacking off. On a trip the string
shortens on the way out and grows on the way back in, over the time this trip
really takes (`jobDone` in `crew.ts`: the pipe handler, the crew's pace). At its deepest the
single nears its 150 klb hook load when picking up with drag.

## Directional wells (`path.ts`)

A well with a `path` in its file (`kopFt`, `burPer100Ft`, `lateralFt`) goes
straight down to the kickoff point, builds angle round a curve to 90 degrees
and runs a lateral along its target zone (the layer marked `target`). The
rules are `docs/rules/FIREWEED.md`; the numbers are in `path.json`. A well
without a path stays vertical, with TVD equal to measured depth (MD) as before.

| What | Formula | Notes |
| --- | --- | --- |
| Curve radius | `R = 5,729.6 / BUR` | 8 degrees per 100 ft: 716 ft |
| Curve length | `90 / BUR x 100` | 1,125 ft of hole from KOP to landing |
| Landing TVD | `KOP + R` | KOP 7,264 ft at 8 degrees: 7,980 ft |
| Drilled path | average angle | a survey station every 93 ft (a stand); the path between stations is straight in TVD for the angle between them |
| Bit on a motor | `rotary + 0.25 rev/gal x gpm` | the motor turns the bit from the flow, so the bit drills with the rotary at zero |
| Slide | 10 degrees per 100 ft, +/-15% per slide | the rotary at zero with the motor drilling builds angle; each slide draws its own yield from the `steer` stream |
| Rotating | holds angle | over 60 degrees it drops 0.3 degrees per 100 ft |
| Dip | `layer TVD = TVD - departure x tan(dip)` | each lateral's rock tilts up to 0.6 degrees, drawn from the seed (none on a forecast well) |
| Soft-string drag | `F = mu x side load` | mu 0.2 in casing, 0.3 open hole in water-based mud, plus up to 50% more with a cuttings bed; side load is the string's weight in mud times sin(inclination) |
| Rotating drag | 10% of `F` | turning the pipe frees most of the axial drag; sliding feels all of it |
| Weight at the bit | `set weight - drag` | sliding in the lateral loses weight to drag; picking up reads the drag heavy on the weight indicator, slacking off light |
| Torque | `F x pipe radius + bit torque` | bit torque `0.25 x WOB x bit diameter / 36` kft-lb; over the rig's limit (30 kft-lb; the heavy rig 50) the top drive stalls until the torque at the set rotary is back under 90% of it |
| Hole cleaning | minimum annular velocity by angle | 120 ft/min vertical, 200 at 30 degrees, 180 at 60 and over; past 30 degrees the pipe must turn at 100 rpm or more to stir the bed, and sliding leaves 2% of a bed per 100 ft |

**Pressures use TVD, friction and volumes use MD.** Hydrostatic head adds up
the vertical height of each slug in the string and the annulus along the
path, so mud along the lateral weighs nothing extra; the ECD is the bottom
hole pressure over 0.052 x TVD. Pipe, hole and gas volumes run the full
measured length. Gas migrates at its speed times cos(inclination): along a
lateral it barely moves. Only the 500 ft of target zone nearest the bit
counts as open to flow, so a long lateral doesn't kick harder for its length.

**The horizontal kill schedule** (`horizontalSchedule` in `kill.ts`): kill
mud weight uses the bit's TVD. The drillpipe pressure falls with the TVD
the kill mud has reached, not its MD, and the circulating friction grows with
MD: `P(m) = SIDPP x (1 - TVD(m) / TVD_bit) + SCR + (FCP - SCR) x m / MD_bit`.
It drops fast in the curve and flattens along the lateral; the kill sheet
has a row at the start, the KOP and the landing (where they are above the
bit) and the bit, and the pressure target runs straight between rows.

**The directional driller** (`directionalDriller` in `pathtour.ts`, sums in
`path.ts`, numbers under `dd` in `path.json`) speaks on the radio as "DD"
from the kickoff point:

- In the curve, once a stand, he calls the slide that lands the hole flat on
  the zone's centre line: `BUR needed = 5,729.6 x (1 - sin inc) / TVD to go`,
  `slide ft = stand ft x BUR needed / 10`, rounded to 5 ft. Behind the build,
  the whole stand; on the line, rotate.
- At 88 degrees he calls the landing, in the zone or not.
- In the lateral he reads the gamma 50 ft behind the bit, carries the hole on
  at its angle 100 ft past the bit, and when that leaves the middle half of
  the zone calls a slide (10 to 60 ft) that turns it back toward the centre
  over 200 ft: `wanted inc = 90 - dip + atan(offset / 200)`. He waits 60 ft
  after a slide before the next call.
- Slid feet on the called toolface count off the call ("That's the slide");
  10 ft on the wrong toolface, or 15 ft with no slide called, gets a word, and
  so does a slide where under 30% of the set weight reaches the bit.
- A slide that stays hung up like that for 10 minutes (`giveUpSeconds`) he
  calls off: rotate ahead and he makes it up further on. A dead one (the
  pipe not moving at all) he calls off sooner, once it has sat still as long
  as the toolpush's sticking call (`well.json` `sticking.stillMinutes`).

A **rotary steerable** (`plan.steering`, `toolTurn` and `steerableTurn`)
replaces the slides: the same two sums, the curve's needed build and the
lateral's wanted inclination, turn the hole while the string rotates at 60
rpm or more. Its rental adds up in `tour.path.toolDollars`.

The **Toolface** switch is an action (`act(state, 'toolface')`, the TF gauge
on the section page, H on a keyboard, the left stick press on a gamepad) or
`inputs.toolface` for bots. The **DD slides for you** assist takes each called
slide for the player: rotary to zero and the called toolface until the call's
feet are done, then the player's rotary again.

## Salt and heat (`salt.ts`, `heat.ts`)

Open salt below the shoe creeps in unless the mud holds it (14.5 ppg at
200 °F, 0.02 ppg more a degree) or the pipe reams it (60 rpm or more with the
pumps on); `tour.salt.tightPct` comes off HOLE % and adds drag, and the
floorhand calls it tight on the connection past 10%. Drilling salt in
water-based mud washes it out (`washoutPct`): the mud slows there and the
cement over it is likelier to be poor. Casing over the salt ends both.

`tour.heat.bottomF` is the bottom of the hole: it cools toward the
circulating temperature with the pumps on (half-life half an hour) and heats
back to the static temperature with them off (two hours). Over the MWD's
rating (300 °F) the tool goes dark until it is 10 °F under again: no section
gauge, no new DD calls, drilling breaks called a bottoms-up late. Air over
104 °F puts the crew on the heat rule. Rules: docs/rules/OSSARA.md, sections 3
and 4.

## The sea offshore (`sea.ts`, `seatour.ts`)

A well on an offshore rig (`rigs.json` `offshore`) in a region with a sea
(`regions.json` `sea`, Grey Banks) carries `tour.sea`: the significant wave
height per 6-hour block from its own `sea` stream, drawn three days ahead
for the outlook (the formulas are on `docs/rules/GREYBANKS.md`, section 3).
On land `tour.sea` is null and nothing below happens.

- **Casing waits for the sea.** `act('runCasing')` asks `casingMayStart`:
  over the crane or casing limit the crew waits on weather
  (`sea.waitingFor = 'casing'`, the toolpush says how long the outlook
  gives it, the clock runs 1,440x). `updateSea` starts the casing job by
  itself once the sea drops; anything that changes the mode (a shut-in)
  ends the wait. The wait's seconds are kept for the pay (`waitSeconds`).
- **Crane lifts.** The casing job and every 300 bbl of new mud bring a
  `craneLift` crew task, its chance × (1 + Hs / 10).
- **The cold seabed.** Below the mudline the rock warms from the seabed's
  temperature, not the air's (`wellTempF`).
- **Pay** (`economy.ts`): on daywork the operator pays weather hours at cost
  (`economy.json` `weather.standbyShare`), outside par, the budget and the
  bonus. The jackup's wait to jack up on a new location
  (`jackupMoveWait`, at most 36 hours, half the day rate) is paid by Sundog
  when the well is done, in `finishWell`.
- **Heave (the semi and the drillship).** `heaveNowFt` is the rig's
  `raoHeave × Hs`, 0 on the jackup. While drilling, weight at the bit swings by
  `wobSwingKlb(heave)` on a 12 s sine and bit wear is multiplied by
  `heaveWearFactor`; while the slips are set the surge (`surgeAt`) is
  added to the annular friction, so bottomhole pressure rocks with the sea.
- **Drilling waits for the sea (the semi).** Over the semi's drilling limit
  `updateSea` sets `sea.waitingFor = 'drill'`: weight on bit is held at
  zero, the clock runs at the crew's weather-wait speed and the mode reads
  "Weather wait". A mode change ends the wait; so does the sea dropping
  back under the limit.
- **Station-keeping (the drillship, `station.ts`, `tour.station`).**
  `updateStation` runs before `updateRiser`: the event (its own `station`
  stream), the shortfall of thrust, the drift. Outside the green the weight
  on bit is held at zero; at the limit still latched (`pastLimit`)
  `updateRiser` bends the riser. `act('disconnect')` goes to
  `beginDisconnect`, which picks the storm's hour, the four-minute hang-off
  or the shear. `timeScale` gives a drifting ship `time.shutIn`.
- **The riser.** `riserOf(well, rig)` gives a subsea-BOP rig's riser (from
  the seabed up, `riserAnnulusBblPerFt`); the column and the hole volumes
  use it (`annulusBblBetween`, `annulusBblPerFtAt` in `column.ts`).
- **The subsea BOP (`riser.ts`, `tour.riser`).** `act('shutIn')` on the semi
  cuts the riser off (`isolateRiser`): the annulus above the seabed becomes
  the choke line (`riserShape`), and gas above the seabed becomes riser gas
  that rises and unloads on its own (`updateRiser`). `act('openUp')` puts
  the riser back (`reconnectRiser`). Choke line friction (`chokeLineFrictionPsi`)
  goes into the closed-well solve and in full into the pressure below the
  seabed; the kill sheet carries `clfPsi` and `startCasingPsi`, and a slower
  `scrSpm` when it must (`killRateShare`). `act('divert')` lines up the
  diverter; `act('disconnect')` starts the emergency disconnect
  (`riser.eds`: unlatching, off, relatching), during which there are no
  pumps, the choke is shut and `openUp` is refused.

## Frostbank (`arctic.ts`, `arctictour.ts`, `tour.arctic`)

Rules: `docs/rules/FROSTBANK.md`. Pure formulas in `arctic.ts` (numbers in
`arctic.json`); the tour's Arctic state and its step functions in
`arctictour.ts`, null on every rig but the Arctic one.

- **The ice road.** `updateArctic` runs the cold rule and the softening
  call; past the true deadline (`roadGone`) the well is suspended (`strand`,
  mode `done`, `arctic.stranded`), unless it is shut in.
- **Permafrost.** `updateGround` moves the flowline (`mudF`) toward 28 °F
  (Chill on) or 45 °F while the pumps run, builds `thawPct` while the
  permafrost is open hole, calls it at 25% and settles the ground at 50%
  (a re-level stop). Thaw widens the hole (`thawCleaningFactor` in
  `cleaningVelocity`) and weakens a shoe set across it (`thawCementFactor`
  in `setShoe`). Chilled mud multiplies annular friction (`chillFriction`).
- **Hydrates.** `updateGround` returns gas lots (cuttings gas at the bit,
  wall gas at each open hydrate's middle); `step` squeezes each to the
  pressure there and adds it to the column (`addAtBottom`, or
  `addAtDepth` in `column.ts`, which splits a slug at that depth).
- **The choke.** Shut in, `chokeWithPlug` shrinks the asked-for opening by
  `plugPct`; `updateChoke` grows the plug while gas leaves the choke under
  32 °F air and clears it while glycol goes in (`act('glycol')`).
- **Cold gel.** `updateGel` counts the pumps-off time and, on the next start,
  adds the gel's psi to annular friction, fading over one string volume
  (halved by a slow start).

## Stuck pipe (`stuck.ts`)

Kelbo's danger of 18 Dec 2026. Every game minute the string can stick three
ways, rolled on its own `stuck` stream (numbers in `stuck.json`):

- **Differential:** the driller has left the pipe still while drilling
  (rotary stopped, not sliding) past 2 minutes with more than 300 psi of
  overbalance against open permeable rock (the toolpush's "keep it turning"
  call). The chance grows with the overbalance. The crew's connections and
  flow checks don't count.
- **Pack-off:** HOLE % under 80 while the pipe moves on a connection or a
  trip, or with the pumps off: cuttings or swelling shale pack round the
  collars. The dirtier the hole, the likelier.
- **Salt:** open salt closed in past 30% (`salt.ts`), on a connection or a
  trip.

Stuck, the toolpush says which and where, DRAG goes red (without slowing the
clock), the rotary and the weight stay at zero and nothing drills; a
connection or trip waits; the pumps still run, so a kick can still be shut in
and killed. The casing button becomes **Jar it**: each hit takes 10 game
minutes and frees the pipe with the kind's chance (differential 15%,
pack-off 25%, salt 30%), fading as e^(−hours stuck / 6). The bit trip button
becomes **Fish it** (held): back off and fish, 12 hours plus 2 for every
1,000 ft at the crew's casing pace, $40,000 of tools, and a 65% chance the
fish comes out. If it doesn't, the crew leaves it, sets a whipstock and
drills round it: 18 hours plus 400 ft at 25 ft/hr, $180,000 for the string
left in the hole and the whipstock, and a new bit. Either way the hole is
left clean and open: washing over the fish clears it, and a sidetrack is new
hole. These costs go in the
well's Other line. Never on the guided or lesson wells, and not while shut
in, running casing or at TD. Tour shape: `tour.stuck` (save 16).

## Eerie moments (`eerie.ts`)

Most Esker wells never kick, so about one job-board or daily well in six
carries an eerie moment (Kelbo, 21 Dec 2026; numbers in `eerie.json`). Which
one, and the depth it waits for (35 to 80% of the way down), come from the
tour's seed on a stream of its own, so nothing else on the well shifts. It
starts only while drilling on a well with no kick so far, and it never decides
a well. Its radio lines hand the clock back from Skip.

- **Strange gas:** three equal gas peaks ten minutes apart from rock that
  can't flow. The gas is on the gauge (55 units a peak); the pits stay steady.
  Never on a helium well.
- **Old mine:** Esker, above 3,600 ft. The bit drops, the pits lose 12 bbl in a
  minute, and wood comes over the shakers. The derrickhand then zeroes the count, as
  after any cured loss, so a later kick still shows.
- **Light on the horizon:** land rigs, from 22:00 to 04:00. A glow far past the
  lease grows, turns out to be another rig's flare, and goes out about an hour
  later (`farLight()`, drawn by `src/render/night.ts`; `?scene=eerie&at=1`).

Lesson, legend and free-play wells have none.

## Known simplifications

- Stuck pipe has no spotting fluid, no free-point log and no backing off
  by hand: jarring and fishing are single rolls, and the sidetrack is a timed
  job that leaves the hole depth as it was (the redrilled section's time
  and cost stand in for it).

- Directional wells bend in one plane (no azimuth or turn), and the curve
  starts at the kickoff point on every well.
- A lateral's dip tilts the rock the bit is in, not the pressure layers: pore
  and frac pressures still go by TVD in flat layers.
- A target shale with a `cPerm` can flow like permeable rock (it is
  fractured, which is why it is the target); other shales can't.
- Oil-based mud (a plan pick where the region offers it) lowers open-hole
  friction, stops shale swelling and salt washout, and costs more. It
  doesn't hide gas the way real oil mud can (gas dissolving in the oil and
  coming out near the surface).
- Kick fluid comes in at the bit, whichever layer it is from, as one slug of
  whichever fluid most of it is. Gas moves with the mud while pumping (no
  slip) and migrates at a fixed speed with the pumps off.
- The string never U-tubes: heavier mud in the string with the pumps off
  just reads zero on the drillpipe gauge.
- The annulus uses the size of the hole the bit is in all the way up (no
  casing inside diameter above the shoe): each casing's inside is close to
  the next hole size down. kHole 1.6 and kPipe 20 were set for an 8.75 in
  hole and 5 in pipe and are used as they are on the single rig.
- The single and the double drill one size below the surface shoe. The
  triple (milestone 8) drills 12.25 in until its first planned casing is set,
  then 8.75 in (`holeInFor` in `plan.ts`): the casing job leaves the smaller
  annulus full of pit mud. Running casing doesn't change the string: the bit
  goes back in as it came out.
- Uses the browser's `Math.pow`, `Math.exp` and `Math.log`. They can differ in
  the last digit between browsers, which doesn't matter for saves (they store
  state, not replays). If shared replays or daily seeds ever need identical
  runs on every device, port Season Ticket's `det.ts`.

## A tour (`tour.ts`)

One tour on one well lives in a single plain object, `TourState`: depths,
bit, mud, pit, kick and gas parcels, money, the radio log, and each random
stream's position. It has a `version` number and survives `JSON.stringify`
and back, so a tour can be saved mid-way and carry on exactly (Kelbo: a tour
resumes where it stopped, no rewinding, though a well can be started over). `step(state, inputs, dt)` moves it
forward up to one game second; `act(state, button)` presses a button;
`state.live` holds the readings the screen shows.

`tour.ts` keeps the state, `step`, `act` and the drilling itself. Four parts
of a tour live next to it: `pathtour.ts` (directional wells and the DD's
calls), `killtour.ts` (kick records, the kill sheet, the kill and its
coaching), `crewcalls.ts` (the crew's routine warnings) and `jobs.ts` (the
timed jobs: connections, flow checks, trips, casing, the leak-off test).

Each step, in order:

1. The rig state overrides the faders (pumps and rotary off on a connection,
   a flow check or a trip; off bottom when shut in).
2. The hopper mixes the pits toward the mud fader's weight, about 0.1 ppg
   per 10 minutes per pump, pumping or not. The hole only gets the new
   weight as it is pumped round.
3. The pumps push pit mud down the string; the same volume leaves the bit
   into the annulus.
4. With the pumps off, gas migrates up through the mud.
5. The surface. Open, whatever no longer fits flows out to the pits (gas
   leaves at the shakers). Shut in, the closed well is solved: fluid only
   leaves through the choke, and the casing pressure is whatever squeezes
   the well enough for the choke to pass what comes in.
6. The pressure at every depth from the column, and `readOpenHole`.
7. Kicks come in at the bit as a slug of gas, oil or water; losses leave at
   the weak point. Mud going into broken rock while the well kicks builds
   toward an underground blowout.
8. Drilling: the rate model, bit wear (with PDC bounce in dolomite), drilled
   solids creeping the pit weight up (0.08 ppg per 1,000 ft), a cuttings bed
   if the flow is too low, new-rock calls, the mud logger's look-ahead,
   and the stops: connections, casing points, the leak-off test after a new
   shoe, and TD. New hole and new pipe fill with mud.
9. Hole condition: open shale swells about 1% an hour in water-based mud;
   good flow with the pipe turning cleans out the cuttings bed.
10. Gas units: background wander, creep where the true overbalance at the
    bit is thin, connection gas (a thin pumps-off
    overbalance gives a spike a bottoms-up after the connection) and kick
    gas as it leaves the hole.
11. The pit gauge reads the true gain (what came out less what was pumped)
    every 30 s with electronic sensors (or managed pressure drilling).
    Without them the derrickhand calls the level every 15 game minutes, to
    the nearest 5 bbl (`upgrades.json` `pvt`). Once a loss of 2 bbl or more has
    stopped for 5 minutes of pumping, the derrickhand zeroes the count where
    it stopped, so the next kick shows at once (`zeroCuredLosses`). The
    floorhand calls a well that gives back over 4 bbl a minute more than the
    pumps put in for 45 s, whatever the pit gauge last read.
12. The rig's day rate runs.
13. The drillpipe gauge: pump pressure while pumping, SIDPP with the pumps
    off and the well shut in. It follows the true pressure about 1 game
    second per 1,000 ft late, so a choke move shows up a moment later.
14. Readings for the screen, timed modes, blowout checks and the crew's
    radio calls.

Shut in, the pressures count as settled once the drillpipe gauge moves less
than 3 psi a minute for 30 game seconds (or after 20 minutes, since migrating
gas keeps them creeping). Then SIDPP, SICP and kill mud weight are read.

A shut-in never skips a job. A connection or bit trip it stops is kept
(`shutIn.job`), and the crew picks it up where it was once the well is open;
a shut-in on an automatic flow check still leads to its connection. A casing
job goes back to its casing point, already paid for, and a leak-off test
starts again.

The well is lost (a blowout, plan v2) if surface pressure passes the rig's
BOP rating (3,000 psi on the single), if an open well gives back more than
80 bbl (from where any healed losses stopped), or if 150 bbl goes into broken rock while the well kicks below it.
Nobody is hurt: the crew gets off the rig and the well is gone.

## Clock (`clock.ts`)

Game seconds per real second, by rig state (plan v2):

| Rig state | Speed |
| --- | --- |
| Drilling, circulating | 60x (a 12-hour tour in about 12 real minutes) |
| Fast (4× on the switch) | 240x, back to 60x on any early sign or a crew warning call in the last 5 game minutes. Crew work goes 4x too (trips and connections 960x, casing capped at 2,880x). Time only: since 1.2.11.0 it never changes the crew's risk; the crew's pace (Careful, Steady, Push) does |
| Skip (the switch's third segment) | Quiet drilling at 960x (a 12-hour tour in under a minute); Fast everywhere else, crew risk included. Turns itself off at the first warning sign, a warning or danger call (never a near miss: there's nothing to do about one), a call from the directional driller (unless the crew takes the slides), a guide moment or incident card, or a casing point or TD, and the mode chip says why for ten seconds (`skipStop`). It runs on through trips, casing jobs and leak-off tests. Never comes back on a reload. The 3D view's top drive and pipe handler hurry by the same factor as Fast and Skip (`speedUp`), the top drive up to `rig.hurryMax` |
| Routine connection, trip, leak-off test (crew clock) | 240x |
| Running and cementing casing (crew clock) | 1,440x: about 15 game hours in 40 real seconds |
| Waiting on weather offshore (crew clock) | 1,440x: a day in a minute |
| Played connection (a warning sign showed) | 15x, but the job itself at 60x (`jobSecondsPerRealSecond`): a 4-minute connection plays in 4 real seconds on any frame rate |
| Flow check | 15x, the check itself at 60x: 5 real seconds |
| Shut in, pressures building | 10x |
| Shut in, pressures read, waiting on kill mud | 60x (10x if SHOE lights) |
| Circulating a kill | 30x: plan v2's 181-minute kill in 6 real minutes |

A warning sign is a lamp that slows the clock, a pit gain, gas coming up, or
flow with the pumps off; a trip, a casing job or a leak-off test drops to 60x
on one. However fast the clock
runs, the sim steps at most one game second at a time, so speed never changes
the well. Pausing is the screen's job. Every speed is in
`src/data/tuning/time.json`.

## Lamps (`alarms.ts`)

Plan v2's twelve lamps, thresholds in `src/data/tuning/alarms.json`:

| Lamp | Amber | Red | Slows the clock |
| --- | --- | --- | --- |
| KICK | 5 bbl gain, flow on a flow check, or a return flow sensor reading 0.4 bbl/min over the pumps for a minute | 10 bbl gain | yes |
| GAS | 50 units over background | 200 over | yes |
| H2S | 10 ppm | 15 ppm | yes (no sour gas in Esker Plains) |
| LOSS | 5 bbl an hour lost | 20 bbl an hour | yes |
| SHOE | casing pressure 80% of MAASP | 95% | yes |
| DRAG | 20% | 30% | at red |
| HOLE | 60% | 40% | no |
| BIT | 25% life left | 10% | no |
| CREW | a freeze-up or steaming, or a hand down after a recordable | a stop-work | for a freeze-up warning |
| TEMP | 275 °F | 300 °F | no |
| COST | 90% of budget | 100% | no |
| BOP | white while the BOP is closed (a status) | | no |

The first nine sit on the main panel, in one row; TEMP, COST and BOP are a swipe away,
with a narrow marker at the end of the main row that lights for them. Amber
lamps carry a dot and red ones a triangle and flash, so colour is never the
only signal.

## The practice well

`src/data/wells/practice.json`: an Esker Plains vertical well from the
surface shoe at 450 ft to 4,800 ft on the single rig. Intermediate casing
goes in at 2,950 ft, just above a gas sand at 3,050 ft that wants more mud
than the 10.2 ppg start, so a deep shut-in no longer breaks down the shallow
shoe (whose shale takes only 12.4). The offset wells flag a possible
transition zone between 3,300 and 3,700 ft; the pay sand at 4,600 ft wants
about 11.5 if there isn't one. Drilled at steady settings, casing job
included, it takes about 11 real minutes; with 11.5 ppg mud and nobody
watching, the wells that hide a transition zone blow out, so the player has
to read the gas.

## The guided first tour

`src/data/wells/first.json`: where every new player starts (plan v2,
"Teaching and assists"). Drilled out of the surface shoe at 1,400 ft to
2,100 ft, it has one light-oil sand at 1,800 to 1,880 ft with a 10.0 ppg
pore pressure against the 9.5 ppg start mud. `truthIsForecast` makes the
rock exactly as forecast, so the lesson is the same on every seed.

The toolpush has a card for each step in `GUIDE_ORDER`
(`src/game/guide.ts`), from the pumps and the rotary through the first
connection, the drilling break and the flow to the kill, one move at a time.
The clock stops under a card, except on the hands-on steps (`HANDS_ON`),
where it runs until the player has done it. Once the kill is on schedule he
says "Right on the line" within `onLinePsi` (15 psi) of the target and "Close
enough" for the rest of the 50 psi allowance (Kelbo, 26 Dec 2026). A flow check there sees flow
(about 0.5 bbl in its 15 minutes); shut in near 3 bbl, SIDPP is about 47 psi and the kill mud
10.0 ppg, one circulation by wait and weight. After the guided tour the next
well is the practice well; the pause card's Next well choice brings it back.
