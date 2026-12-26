# The career

Plan v2.1, Career and Ranks. The rules are pure functions in
`src/game/career.ts`; numbers are in `src/data/tuning/career.json`,
`economy.json` (money, bank line, reputation), `rigs.json` (rig prices) and
`src/data/upgrades.json` (upgrade prices and effects). What each upgrade does
in the well model is in `src/sim/kit.ts`.

## A career

One save slot holds one career: Sundog's money, reputation (0 to 100), the
player's rank, the rig and its kit, the safety record and a log of every
well. A new career has $15k (enough for the first upgrade after two or three
wells; Kelbo, 18 Dec 2026), reputation 20, a relief driller and the
single rig (valued at $300k).

## After each well (`finishWell`)

- Money: the well's profit (`settle()` in `src/game/economy.ts`). Below zero
  is the bank line: 0.05% a day interest on what Sundog owed going into the
  well, for the well's days plus one day to move the rig.
- Reputation: the settlement's lines (clean well, under par, kicks) plus −3
  for each recordable and −15 for each lost-time incident. A gain comes
  harder near the top: it is scaled by (100 − reputation) / 80, never under
  a quarter of it or under 1 (`reputation.topTaper`, `topTaperFloor`), and
  the career screen says how much the top held back. Losses count in full
  (19 Dec 2026; before this a careful career hit 100 by well 19).
- Records heal (Kelbo, 20 Dec 2026; `career.json` `safetyHeal`,
  `healRecord()`): every 3 wells in a row handed over with no recordable or
  lost-time incident win back half the reputation incidents have cost and not
  yet won back (at least 1, untapered, as it was the career's already) and
  clear the near misses off the safety record. A recordable or worse starts
  the streak again; a lost well with no incident neither counts nor breaks
  it. The career screen names the heal; the plan screen's safety line shows
  the streak. Near misses never cost reputation.
- Crew pace (Kelbo, 20 Dec 2026; `safety.json` `pace`, pause card): Careful
  makes connections, trips and casing runs ×1.1 as long (×1.25 before the sim audit of 21 Dec 2026) at ×0.5 the
  incident risk; Push ×0.75 as long at ×2. Steady changes nothing. The speed
  button (Fast, Skip) only skips time and never changes the risk. The plan screen shows the
  hours and the money at the pace picked.
- Promotion: wells handed over at TD count toward the next rank; a lost-time
  incident starts the count again. Relief driller → Driller after 3 wells.
  Driller → Senior driller needs 5 more and reputation 40 (plan v2.1's "8
  wells" counts from the start). Senior driller came with Coldspring
  Foothills (milestone 8). Senior driller → Toolpush (milestone 10) needs 7
  more wells, reputation 70 and a kick killed cleanly. Toolpush → Rig
  manager (milestone 11) needs 10 more wells and reputation 70. A Toolpush
  takes daywork and footage; a Rig manager takes turnkey again (plan v2.1)
  and runs a fleet of up to three rigs (`src/game/fleet.ts`, rules in
  `docs/rules/GREYBANKS.md` section 9).

## The crew (Toolpush and up)

Sundog's crew has 1 to 5 stars (`career.crew`; numbers in `crew.json`,
sums in `src/sim/crewskill.ts`). Until Toolpush every tour plays a 3-star
crew, which changes nothing (`crewStarsFor`). From Toolpush the tour gets
the career crew's stars (`tour.crew.stars`), and each star over 3 makes
connections 8% quicker, incidents 15% rarer (after every other multiplier),
the pit gain and gas calls 15% sooner, and adds $1,500 a day to the rig's
day rate (each star under 3: the reverse, and $1,000 a day less). The crew
gains a star after 5 clean wells together (no recordable or worse, handed
over), up to 5, and loses one at a lost-time incident. The **Crew card**
on the career screen shows the crew and three crews for hire
(`crewHires`, drawn from the career's seed and well count); hiring one
(`hireCrew`, two taps) takes the rig move day (billed like any other,
`afterMoveDay`) and starts its clean-well
count at 0.

## The job board (`jobBoard`)

Three different wells from every region's templates the career can take
(a Coldspring well needs the triple, so the foothills open with it): the
rig must be at least the template's rig and reach its deepest seed, and the
reputation must meet the template's `needs`. Contracts are cut to what the
rank may take (relief: daywork; driller and senior: daywork and footage). Past −$500k
only the three shallowest templates on daywork are offered. The board is
drawn from the career's seed and well count, so it is the same after a
reload.

The board moves on with the player (Kelbo, 21 Dec 2026; numbers in
`career.json` `board`):

- **No type three times running.** A type drilled on both of the last two
  wells is left off, unless it's the only work the rig has. One drilled on
  either of them comes up only when fresher types run short.
- **Outgrown wells go.** A type needing a rig two or more styles smaller than
  any Sundog owns (single wells for a triple) only fills a short board.
- **One of its own.** Every board has a well of the kind the player's rig was
  built for, when one is open.
- **The loaned triple.** After seven wells handed over, a driller or higher
  with no triple sees a Coldspring well on a triple lent by the operator
  (`loanOffer`): daywork only, and it waits on the board until it's drilled.
  Another comes three wells after the last, until Sundog has a triple of its
  own; owning one is what opens footage pay, Fireweed's long laterals and Coldspring
  wells back to back. The rig comes with its own kit, plus Sundog's kit that
  travels. Losing the well costs the insurance excess (`economy.json`
  `loanExcessShare` of the rig's price) in place of the usual repairs. In the
  whole-career bot the careful driver now leaves Esker at well 8 and buys the
  triple at about wells 28 to 35; rig prices are unchanged.

`lockedTemplates` says what each closed well needs, for the career map.

Each offer shows its par hours and what each contract should make at par
(the plan screen's own estimate, on the well's default plan), then one line
on what to watch for: up to two risks read from the forecast
(`src/game/risks.ts`; Kelbo, 21 Dec 2026). It never uses the true rock, so it
gives nothing away the plan screen wouldn't. A legend well that can be taken
shows the same two lines.

| Template | Needs |
| --- | --- |
| esker-01, 02, 08 | nothing |
| esker-03 | reputation 24 |
| esker-04 | reputation 28 |
| esker-05 | reputation 32 |
| esker-06 | the double, reputation 36 |
| esker-07 | the double, reputation 44 |
| fireweed-09, 10, 11 | the double, reputation 40, 46, 54 |

A well from a single's template drilled on the double uses the double
(`wellForOffer`).

### Jobs with a twist

From Driller, about one offer in three carries one special term (Kelbo,
21 Dec 2026; `src/game/twists.ts`, numbers in `career.json` `twists`). It is
drawn from the well's seed, and its dollars are a share of what the well
should make at par, fixed when it is offered. The offer, the plan screen and
the first radio call say it; the report has a line for it.

| Term | What it asks | Met | Missed |
| --- | --- | --- | --- |
| Rush job | Hand over within 1.1 x par hours. The toolpush calls the last fifth and the end; the pause card counts down. Never offshore or on the ice road. | +35% | late: -20% |
| Tight hole | The mud logger doesn't call the rock ahead or a drilling break. Pit, gas and loss calls stay. | +20% | |
| Trouble next door | One layer fractures 0.6 ppg over the planned mud. The forecast shows it. Vertical wells only. | +30% | |
| No-kick bonus | No kick on the well's record. | +20% | |

A well that isn't handed over pays nothing on its term. Pads, loaned rigs,
legend wells and wells sent to a fleet rig have none.

## Pads (Fireweed Basin)

A job from a region in `career.json` `pads.regions` (Fireweed) is a pad:
2 to 4 wells (drawn per offer from its own stream, so other boards come out
as before) from one template, each with its own seed (`<pad seed>-<n>`),
report and pay. Taking the first well takes the pad (`takePad`): until it
ends, the board is only the pad's next well. Between pad wells the rig walks
`walkHours` (3) in place of the rig move day, and every pad well after the
first pays the operator's `bonusDollars` ($30,000), in the career log's
profit. A lost well ends the pad. Walking away between wells (`quitPad`,
two taps on the career screen) costs `quitReputation` (5).

## The shop

- Upgrades (`buyKit`) cost the plan's prices, or 60% second-hand. Money on
  hand only, never the bank line. Second-hand kit can be replaced with new.
- Rigs (`buyRig`): from Driller, the double ($600k) for Esker's deep and
  helium wells and Fireweed's shallow pads; from Senior driller,
  the triple pad rig ($1.2M) for Coldspring Foothills; from Toolpush, the
  heavy desert rig ($3.2M) for Ossara Dunes. The old rig is traded
  in for half of what was spent on it (its price plus its rig kit); kit
  marked "rig" goes with it, kit that travels comes along. The triple and
  the heavy rig come with their own autodriller, new (`comesWith` in
  `rigs.json`). A trade down pays Sundog what is left of the trade-in, and
  goes through at any balance: it is the way out for a career in debt on an
  offshore or Arctic rig with no well on the board (`canTradeDown`).
- Each rig in the shop says what wells were made for it, by region, counted
  from the templates (`rigWork` in `src/ui/careerview.ts`).
- Some kit fits only the big rigs (`rigs` in `upgrades.json`): the shop
  doesn't offer it on a smaller one, and `buyKit` refuses it (`'rig'`).

| Upgrade | Price | Kind | Effect |
| --- | --- | --- | --- |
| Electronic pit sensors | $40k | travels | live pit gauge, 5 bbl alarm |
| Gas detector | $60k | travels | gas units live |
| Return flow sensor | $95k + $2k a day upkeep | rig | KICK amber once the well gives back 0.4 bbl/min more than the pumps put in for a minute, usually before the pits show it |
| Iron roughneck | $120k | rig | connections take half the time, half the connection incidents |
| Automatic pipe handler | $130k | rig | trips and casing runs ×0.75, connections ×0.85, trip and casing incidents ×0.4 |
| Heated floor | $70k | rig | freeze-ups build half as fast, half the slips |
| Extra mud pump | $110k | rig | pump range top ×1.5 |
| Better shakers | $80k | rig | mud creeps 0.03 ppg per 1,000 ft, not 0.08 |
| Autodriller | $140k (Kelbo, 19 Dec 2026) | rig | bit bounce chips half as fast |
| High-temperature MWD | $120k | rig (triple and heavy only) | the MWD keeps working to 350 °F instead of 300 °F |
| Managed pressure drilling | $1.5M (plan v2.1) + $12k a day upkeep | rig (triple, heavy, jackup, semi) | holds bottom-hole pressure through connections and trips; live pit, KICK amber at 2 bbl |

**Top-tier kit and upkeep** (late-career update, after 1.0). Kit with an
`upkeepPerDay` in `upgrades.json` costs Sundog that much a day while its rig
works: added to "Running the rig" on every well it drills, on any contract,
played (`src/sim/tour.ts` step 12, `kitUpkeepPerDay`) or off screen
(`offScreenProfit` in `src/game/fleet.ts`). A stacked rig pays none. The
shop shows the upkeep on the item. The plan screen's par estimate doesn't
include it.

- **Return flow sensor** (`flowSensor`, Kelbo, 25 Dec 2026): a meter on the
  flowline sets the returns against the pumps. More than `overBblPerMin`
  (0.4) over the pumps for `overSeconds` (60) in a row lights KICK amber and
  the mud logger says so. It only notices sooner: the flow check, the
  shut-in and the kill stay the driller's, and a seep slower than that still
  only shows in the pits. In bot runs the mean kick came out 0.3 to 0.8 bbl
  smaller than with the pit sensors and gas detector alone (2 to 6 wells
  each). Managed pressure drilling has the same meter built in. Price,
  upkeep and thresholds are my picks, not yet reviewed.
- **Managed pressure drilling** (`mpd`): a rotating control device seals
  the annulus and an automatic choke holds surface back-pressure. On a
  connection or a trip the choke holds back the annular friction the pumps
  were giving at the pump fader's rate (`holdShare` 1), so a sand the mud
  only holds while circulating doesn't flow when the pumps stop. Its
  Coriolis flow meter makes the pit read live (as PVT does) and lights KICK
  amber at 2 bbl (`warnGainBbl`) instead of 5. Off screen it shortens a
  fleet well x0.98, halves kick write-ups and halves the blowout chance
  (`fleet.json`). Price from the plan; upkeep, hold share and alarm are my
  picks, not yet reviewed.

## The company (Rig manager)

Late-career update, after 1.0 (`src/game/company.ts`, numbers in
`career.json` `company`, saved as `career.company`, save version 23). Once
the rigs are bought, money still has somewhere to go. Both parts cost every
career day that passes, wells, lulls and waits alike (`passDays` in
`career.ts`, the same place the fleet's stacked days are paid).

| | Price | A day | What it does |
| --- | --- | --- | --- |
| Training yard | $1.2M, once | $1.5k | New crews for hire and new fleet rigs' crews come a star better (up to 5); a crew earns a star after 4 clean wells together instead of 5; a named hand who joins starts 15 trust higher |
| Esker Plains minor hockey | none | $2.5k | +1 reputation a well handed over (before the taper), 20% off every reputation hit |
| Coldspring volunteer fire hall | none | $2.5k | the same |
| Fireweed Basin apprentice bursary | none | $2.5k | the same |

- A sponsorship needs a month of its day rate on hand to sign, so it never
  signs Sundog into the bank line. Stopping one is free and gives nothing
  back. The sign-up gives no reputation by itself, so signing and stopping
  can't be farmed.
- The cushion (Kelbo's pick, 20 Dec 2026, for when reputation is at the
  top) cuts every loss, the player's wells and the fleet's net change:
  three sponsorships take 60% off. The career line says how much it
  softened ("The sponsorships softened the hit").
- All the numbers are my picks, not yet reviewed by Kelbo.

## In the session (`src/game/session.ts`)

- `startCareer(session, seed)` starts a career; `session.career` is null in
  free play (the guided, practice and tutorial wells).
- `takeOffer(session, offer)` makes the offer's well on Sundog's rig with the
  kit Sundog owns and opens the plan screen. Kit bought during a well goes on
  the rig for the next one.
- `payCareerWell(session)` pays a finished (handed over or lost) well into
  the career once and returns what changed.
- `buyKitFor` and `buyRigFor` run the shop on the session's career.
- The assists live in the settings (`settings.assists`); `setAssists` copies
  them onto the tour when it is made or loaded and on every change.

Free play runs on the free-play rig: pit sensors and a gas detector, so the
gauges read live as they always have. A new career's rig has neither: the
derrickhand calls the pit every 15 game minutes, rounded to 5 bbl, and the
mud hand reads the gas as often, until Sundog buys the kit.

## The career screen (`src/ui/career.ts`, words in `careerview.ts`)

- Opened from the pause card's **Career** button. Before a career it says
  what one is and offers **Start a career**; the tour on screen carries on as
  free play, and the career begins with its first well off the board.
- Shows Sundog's money (amber on the bank line, red past it), reputation,
  how far the next promotion is, the safety record, what the last well did
  (a promotion stands out), the career map and the job board.
- **The career map** (Overview tab, `src/ui/careermap.ts`; Kelbo, 21 Dec 2026)
  took the place of the "Still to come" list. A sketch of Tallgrass and the
  fields past it, with a pin for each of the six regions in the order they
  open, and the finale. Tapping one says what the region throws at you, the
  rig and reputation it needs, how many of its well types are open, the wells
  handed over there and its legend. It opens on the next goal: the first
  region not open yet, then the first legend not done. The road is solid as
  far as the regions run open. It only shows the way; wells and legends are
  still taken on the Jobs tab.
- **Take this well** runs `takeOffer` and opens the plan screen. Part-way
  through a career well the board is for the next one (no Take buttons), and
  the pause card's New tour page has no other well to pick. **Start this well
  over** on the pause card (`startOver`; Kelbo, 24 Dec 2026) is the only way
  back: the same well, seed, kit and crew from the plan screen, still the paid
  well. The career isn't touched, because a well only reaches it when it ends.
  There's no going back part of the way, and none at all once the well is
  handed over or lost: a lost one can only be tried again as a practice run.
- A career well is paid in (`payCareerWell`) the moment it is handed over or
  lost; **Drill another** on its report goes back to the career screen.
  Free play (the guided, lesson and practice wells) keeps the career but is
  never paid into it.
- The office talks: the dispatcher when the board opens, on a promotion and
  after a lost-time incident; the company man at spud on footage or
  turnkey, and at the end of a clean or written-up well.
- **Between wells** (Kelbo, 19 Dec 2026): between wells the screen is one stop,
  under a "Between wells" kicker: the last well's result and a button to the
  next job stay on top, over five tabs. Overview has money, reputation, what
  the fleet did, promotion, safety, the date, the crew's days off, the map
  and the past wells. Shop sells the kit, Rigs has the rigs (with Name and
  paint) and the Fleet and Company cards, Crew has the hands and the Crew card, and Jobs
  has the Legend wells and the job board.
- **Rig shop**: on the Shop tab every upgrade with its new and
  second-hand price (`buyKitFor`), on the Rigs tab the other rig with the
  trade-in worked out (`buyRigFor`). Each buy takes two taps ("Tap again to pay"),
  so a stray tap never spends money; an unaffordable button still answers
  with why. Money on hand only, never the bank line. Kit bought mid-well goes
  on the next well; a rig move waits until the well on hand is finished. The
  dispatcher calls in a rig move.
