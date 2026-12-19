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
| Gord | Steady | While trust is 60 or more, his crew's stop-work calls come a little sooner (more time to act) |
| Noor | Sharp eyes | While trust is 60 or more, the gas readout updates a little more often without a gas detector |
| Shay | Feel for the bit | While trust is 60 or more, a worn bit is called a little earlier |
| Mitch | Keen | Connections a touch quicker, near misses a touch likelier, whatever his trust |

The effects are small, 10% or so. They reward a good record without making
a bad one hopeless.

## 2. What they remember

Trust moves at the end of every career well:

| What happened | Trust |
| --- | --- |
| A clean well handed over (no recordable, no lost-time incident) | +4 |
| A kick killed cleanly | +3 |
| A near miss | 0 (reporting it is right) |
| A recordable | -8 for everyone, -15 for the hand it happened to |
| An H2S exposure | -10 |
| A lost-time incident | -15 for everyone, -25 for the hand it happened to |
| A well lost | -20 |
| Stop work ignored (the crew called it and the driller drilled on) | -6 |

The hands say what they think, in text on the radio strip at the start of
each well (no new voice lines: Kelbo's modest-voice rule). For example,
"Mitch: Four clean ones running. Let's not jinx it." or "Noor: After last
time, I'm watching the gas like a hawk."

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
