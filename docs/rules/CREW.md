# Crew personalities: rules page

Kelbo asked for this on 19 Dec 2026: named hands who remember your record,
and who may quit after a bad incident. The disaster rule stands: nobody is
ever hurt on screen. This page comes before the code. The numbers are
starting values.

## 1. Who the crew are

Sundog's hands already have names and voices (`docs/VOICES.md`):

- Gord Brandvold, the toolpush
- Noor Haddad, the mud logger
- Shay Lindqvist, the derrickhand
- Mitch Kowalczyk, the floorhand

Each gets a **trust** in the driller, from 0 to 100, starting at 50, and
one **trait** that leans their work a little:

| Hand | Trait | What it does |
| --- | --- | --- |
| Gord | Steady | While trust is 60 or more, his crew's warning calls (pit gain, gas) come a little sooner (more time to act) |
| Noor | Sharp eyes | While trust is 60 or more, the gas readout updates a little more often without a gas detector |
| Shay | Feel for the bit | While trust is 60 or more, a worn bit is called a little earlier |
| Mitch | Keen | Connections a touch quicker, near misses a touch likelier, whatever his trust |

The effects are small, 10% or so. They reward a good record without making
a bad one hopeless.

## 2. What they remember

Trust moves at the end of every career well:

| What happened | Trust |
| --- | --- |
| A clean well handed over (no recordable, no lost-time incident) | +2 |
| A kick killed cleanly | +1 |
| A near miss | 0 (reporting it is right) |
| A recordable | -8 for everyone, -15 for the hand it happened to |
| An H2S exposure | -10 |
| A lost-time incident | -15 for everyone, -25 for the hand it happened to |
| A well lost | -20 |
| Stop work ignored (the crew called it and the driller drilled on) | -6 |

Trust starts at 50 (Steady) and reads "Trusts you" from 80, so it takes
about a season of clean wells to earn: 15 quiet ones, or around 10 with a
kick killed cleanly on each (19 Dec 2026: at +4 a clean well, +3 a kick
and 70 for Trusts, every hand trusted the driller by career day 40, which
left nothing to earn).

The hands say what they think, in text only (no new voice lines: Kelbo's
modest-voice rule): one of them on the plan screen, in turn, and all four on
the Crew tab. Each role has its own lines, picked by how the player's last
well went, the worst thing first: lost, someone hurt, a legend handed over, a
kick killed cleanly, money lost, or a clean well, where trust picks the tone
(`lastWellFor` and `lineFor` in `src/game/hands.ts`; Kelbo, 21 Dec 2026).

A **Crew card** on the career screen shows each hand's name, trait, trust as
a word (Wary, Steady, Trusts you) and their last line. Trust is never only
a colour.

## 3. Quitting

- After a **lost-time incident or a lost well**, any hand whose trust is
  under 25 may quit: a 50% roll, drawn from the career's seed. The
  dispatcher, Bev Szabo, says so on the career screen, in text.
- **Gord never quits.** He is the voice that teaches the game.
- A new hand takes the place: a new name from a list in the string table,
  trust 40, no trait. They speak in **text only** on the radio strip (a
  role without a voice still gets every call written out). If Kelbo wants
  the new hands voiced, that is an ElevenLabs batch with its own quote.
- A hand who quits is listed on the Crew card under "Moved on", with the
  well it happened after. Nothing more is said about them.

## 4. Save

`career.hands`: for each role, the name key, trust, trait and the career
day they joined, plus the list who moved on. The tour keeps
`crew.traits`, the traits working when it started, so a reload plays the
same. That is a career shape change:
save version 21 (swapped with rig names and paint, which took 20), together with the legend wells and the calendar (agreed
between the threads, 19 Dec 2026). Older careers start with the four named
hands at trust 50.

## As built (19 Dec 2026)

- `finishWell` hands the well to `afterWell` (`src/game/hands.ts`) with the
  tour's incidents, so the hand whose task it was takes the extra cost. An
  H2S exposure counts once, as an exposure, and a well with one is not a
  clean well. A suspended Frostbank well is neither clean nor lost.
- Trust moves before the quit roll, so a hand who drops under 25 at this
  well may go at this well.
- "Stop work ignored" is not counted: the sim keeps no record of a stop-work
  call the driller drilled through. It can come later.
- The traits working when a tour starts go on the tour (`tour.crew.traits`,
  save 21), so a reload plays the same. Their sizes are in
  `src/data/tuning/hands.json` (`traits`): Gord's warning calls at 0.9 of
  the usual line, Noor's gas read 0.9 as far apart without a detector, Shay's
  worn bit called at 1.1 of the usual bit life, Mitch's connections 0.9 as
  long and near misses 1.1 as likely. A call-out, free play and the daily
  have none.
- The hands' line is said on the plan screen, under the safety record, one
  hand per well in turn (text only). The career screen's **The hands**
  section lists each hand with trust as a word (Wary in amber too), trait
  (or "once they trust you more", or none for a new hand), their line, and
  who has moved on with the date. A quit is said in the last well's line.

## 5. Who builds what

The milestone 12 thread builds this page, `src/game/hands.ts` (pure: trust,
quitting, the lines), the strings, the Crew card and save 21. The hooks in
`career.ts` (`finishWell`) and the career screen wait for milestone 11's
Rig manager PR, by agreement.

## 6. Targets for the balance bot

| Target | Value |
| --- | --- |
| Careful driver | no hand quits in a 30-well career |
| Greedy driver | about one hand quits in a 30-well career |
| Trust | a careful driver's hands reach "Trusts you" within 10 wells |

## Picks for Kelbo to check

- The four traits and their small effects
- Gord never quits
- New hands speak in text only (no new voice spend)
- Quitting only after a lost-time incident or a lost well, and only with trust under 25
