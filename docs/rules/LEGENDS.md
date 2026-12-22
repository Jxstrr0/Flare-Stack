# Legend wells and the finale: rules page

Kelbo picked the endgame for 1.0 on 19 Dec 2026: **legend wells, then a
finale**. Each region gets one hand-made hardest well. Hand over all six and
Sundog's story gets its ending, with the credits. Then the career carries on.

As with each region, this page comes before the code. The numbers are
starting values: the balance bot settles them (section 7).

## 1. What a legend well is

- **One per region, six in all**, each the hardest well its region has: the
  region's signature trouble turned up as far as it fairly goes, with no new
  systems. Each is a template like any other, in
  `src/data/templates/legend/`, flagged `"legend": true`.
- **Hand-made and fixed.** The forecast is the same for every player and
  every attempt (`vary` all zero, a fixed month). The true rock is still
  drawn from the attempt's seed, inside the region's spread
  (`offsetPpg`, `transitionChance`), so knowing the forecast never takes the
  danger out.
- **Turnkey only**, the Rig manager's contract: a big fee, and the overruns
  are Sundog's. A legend pays well and costs reputation if it goes wrong,
  like any well.
- **On the job board for a Rig manager**, in a section of its own,
  "Legend wells", above the regular offers. Each needs the region's rig: the
  rig Sundog owns, or one of the fleet. A legend that's been handed over
  shows a tick; one still to do shows what it needs.
- **Try again as often as it takes.** A lost legend well goes back on the
  board. Only handing it over counts. A legend can't be skipped by a fleet
  rig drilling it off screen: the Rig manager takes the chair for it.
- **Marked everywhere.** The plan screen and the report carry a "Legend
  well" kicker, the share card a Legend chip, and the radio has the company
  man's one-line introduction (text, no new voice: Kelbo's modest-voice
  rule).

## 2. The six wells

Names are checked against the studio catalogue's taken list (19 Dec 2026).
The operators are the career's own.

| Well | Region and rig | Operator | What makes it the hardest |
| --- | --- | --- | --- |
| **Old Nine** | Esker Plains, the single | Gullwing Petroleum | Bare starter single in a January cold snap: shallow water flows in three sands, freeze-ups all tour, a transition zone that's real, and a narrow window at the bottom. The kit Sundog owns doesn't go: it's the single as it came. |
| **Thunderhead Deep** | Coldspring Foothills, the triple | Red Coulee Resources | 16,000 ft, the deepest the foothills allow. The sourest gas in the game, hard dolomite above a high-pressure zone, and a window under 0.6 ppg wide at the bottom. |
| **Long Reach** | Fireweed Basin, the triple | Copperline Gas | A 10,000 ft lateral, the longest the basin allows, in a 30 ft zone, with the shale overpressured above the curve. Torque and drag at the rig's limit. |
| **Black Dune Deep** | Ossara Dunes, the heavy desert rig | Ossara National Oil | 20,000 ft under the thickest salt (4,200 ft), pressure under the salt that reads high, and bottom-hole heat past the standard MWD. |
| **Storm Gate** | Grey Banks, the semi-submersible | Skarholt Offshore | Deep water in winter: shallow gas, gas in the riser, the narrowest riser margin, and storms that force a disconnect. |
| **Last Road** | Frostbank, the Arctic rig | Skarholt Offshore | Started late, so the ice road may close before TD. Hydrates, permafrost and cold-gelled mud. |

Storm Gate and Last Road use milestone 11's semi-submersible and Arctic rig,
so they come once those land. The other four can be built now.

## As built (19 Dec 2026)

- The four land legends are `legend-esker`, `legend-coldspring`,
  `legend-fireweed` and `legend-ossara` in `src/data/templates/legend/`,
  listed in `LEGENDS` (`src/sim/templates.ts`), apart from `TEMPLATES` so
  the regular board never offers them. Their names are in the string table
  (`legend.<id>`), and a legend well's name on every screen is its own
  ("Old Nine, Gullwing Petroleum").
- Each stays inside its region's depth and lateral limits, so the well
  checker holds them to the same rules as every other well: the worst seed
  can still be drilled. That's why Thunderhead Deep is 16,000 ft, Long Reach
  10,000 ft and Black Dune Deep 20,000 ft, not the deeper first ideas.
- A flagged transition zone is always real on a legend (`transitionChance`
  1), and the forecast is the same every attempt (`vary` all zero).
- Thunderhead Deep, Black Dune Deep and Storm Gate play their quiet
  drilling at 2.5x (Last Road 2x) and cap a kill circulation at a few real
  minutes (3 on Thunderhead and Last Road, 2 on Black Dune and Storm Gate):
  a well's own `quietDrillingScale` and `killCirculationMaxRealMinutes`
  override its region's. Without that they played 70 to 90 minutes.
- Waiting on weather to run casing offshore, the clock no longer drops to
  played speed for a DRAG reading (`warningSign(state, false)` in
  `clock.ts`): nobody can work the pipe then, and on Storm Gate it held the
  clock at 1x for 15 real minutes of storm with nothing to do. Any other
  sign still brings the clock back.
- The bot drills each legend with the kit a player who got that far would
  have (`botKit` in legends.json): the pit sensors and gas detector go with
  Sundog from rig to rig, so Storm Gate gets them as well as shakers.
- The bot's results are in `docs/BALANCE-LEGENDS.md`.
- The board (`legendBoard` in `src/game/career.ts`) sits above the regular
  offers on the career screen for a Rig manager, hidden while a pad is on.
  A legend needs the rig the player sits in (a fleet rig can't drill one
  off screen), or the bank line paid down, since it's turnkey only. Old
  Nine is `"bare": true`: it goes on the single as it came, with none of
  Sundog's kit, whatever Sundog owns. Each try is seeded from the career's
  well count, so the rock is new and the forecast is the same.
- The legend fee is in the plan's turnkey price (`makePlan`), and the
  reputation is a line of its own on the report ("A legend well handed
  over"). The plan screen and the report say "Legend well" up front.
- The finale opens over the career screen the first time it opens after
  the last legend is handed over (`finaleDue`), and counts as seen once
  closed. "Watch the finale again" stays on the career screen after that,
  and the start screen's Credits link opens the credits step on its own.
- All six are built, so the finale comes after the sixth. **Storm Gate**
  (`legend-greybanks`) is 19,800 ft from the semi in 3,000 ft of January
  sea, the deepest water the semi works: shallow gas just under the
  conductor, a flagged transition at 11,000 to 12,000 ft that is always
  real, and a gas sand near TD in a window under 2 ppg wide. **Last Road**
  (`legend-frostbank`) is 13,800 ft, the Arctic rig's full reach, with two
  hydrate layers and an always-real transition at 9,400 to 10,200 ft. Its
  template says `lateStart`, so its start date is always late, with the
  least road any Frostbank offer has: `slackMin` times par
  (`drawStartDay`'s `alwaysLate`). Its window is 20% narrower than ordinary
  Frostbank rock (Kelbo, 21 Dec 2026; at 30% good play lost it as often as
  not, at 10% almost never). Both need the player to sit in that rig,
  or for Storm Gate to lease one.
- **Leasing the semi** (Kelbo, 21 Dec 2026). The first five legends fell
  within months of each other and Storm Gate about 400 to 700 days later,
  spent saving $18M for a rig needed once. A Rig manager with no semi can now
  lease one for that well: `legends.json` `lease`, $6M up front, two taps.
  The rent is gone whatever the well does, each new try pays it again, and a
  lost well costs the insurance excess in place of the usual repairs. The rig
  comes with its own kit plus Sundog's kit that travels. Buying one still
  opens Grey Banks' deep-water wells.
- A template's pressures below a flagged transition are written before the
  rise: the well checker adds up to 1.5 ppg below the band's top, so the
  forecast there leaves room for it.
- Where the bot stands (19 Dec run on 0.10.0.0's main, 5 seeds each): the
  careful driver meets every target on all six (4 or 5 of 5 handed over,
  38 to 50 real minutes, 2x the pay or more). The greedy driver hands over
  more than 1 in 5 on every legend (2 of 5 on Old Nine, 4 or 5 of 5 on the
  rest), though on Coldspring every greedy well loses money. That one is
  Kelbo's call: either the legends need a sharper edge for a hand who
  drives hard, or the target is the wrong one for wells that are hard
  because they are long. The whole-career run (docs/BALANCE-CAREER.md)
  plays the legends inside a career.

## 3. The finale

When the sixth legend is handed over, after its report, the **finale card**
opens:

1. **Sundog's story, in a few lines**: from one starter single in Tallgrass
   to a fleet working six regions. The lines change with the career: the
   rig it started on, the years it took (game calendar), how many wells.
2. **The career in numbers**: wells drilled, feet drilled, kicks killed,
   the longest run without a lost-time incident, wells handed over clean,
   and the six legend wells with the date each was handed over.
3. **The credits**: Longlight Interactive, Kelbo, and the outside work the
   game uses (the voices, music, sounds and models, summarised from
   `CREDITS.md`). They scroll gently, or step by tap with reduced motion.
4. **Keep drilling**: back to the job board. The career goes on as before,
   with the legend board all ticked.

The finale plays once on its own. The career screen keeps a "Watch the
finale again" button after that. The music under it is the menu piece
already recorded (no new spend). The Longlight Passport stamp gains a
Legends count and a finale mark.

## 4. Tuning rows

`src/data/tuning/legends.json`: the six template ids in board order, the
rank that opens the board (`manager`), the fee multiplier over a normal
turnkey price (starting at 1.5), the reputation on handing one over (+10)
and on losing one (the usual loss), and how long the credits take.

## 5. Save

The career gains `legends` (the legend template ids handed over, each with
its game date) and `finaleSeen`. That's a career shape change: save version
21, after milestone 11's 17 to 19 and rig names and paint's 20 (agreed
between the threads, 19 Dec 2026). Older careers start with no legends.

## 6. Who builds what

The milestone 12 thread builds this page, the legend templates, the
`legends.json` row, the finale card, the strings and save 21. The job board
section and the turnkey price live in milestone 11's files (`career.ts`,
`careerview.ts`, `plan.ts`): agreed by message before either thread changes
them.

## 7. Targets for the balance bot

| Target | Value |
| --- | --- |
| Careful driver | hands over each legend on at least 3 of 5 seeds, on the rig it needs with the region's usual kit |
| Greedy driver | hands over each legend on fewer than 1 in 5 seeds |
| Time | each legend plays in 30 to 50 real minutes for a careful driver |
| Money | a legend handed over pays at least twice a normal well of its region |

## Picks for Kelbo to check

- The six names, wells and what makes each one hard
- Turnkey only, fee 1.5 times a normal turnkey price, +10 reputation
- Old Nine on the bare single (no kit), as a test of the basics
- The finale's four parts and the replay button
