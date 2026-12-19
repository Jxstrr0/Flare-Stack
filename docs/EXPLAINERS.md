# How it really works

Milestone 12 (Kelbo, 19 Dec 2026: "a short 'how it really works' card after
each new hazard"). The first time a player meets a hazard, the end-of-well
report adds a short card on how it works on a real rig. The game already
teaches the buttons; these cards teach the trade behind them.

## When a card shows

`src/game/explainers.ts` watches the tour every frame the clock runs and
notes each hazard whose sign shows. At the end of the well the report shows
a card for each hazard met that this player has never had a card for, in
the order below, at most `maxCards` (3) on one report. The rest wait for a
later well where the hazard comes up again.

| Card | Counts as met when (tuning in `src/data/tuning/explainers.json`) |
| --- | --- |
| Kicks | A kick was shut in |
| Blowouts and the BOP | The well was lost |
| Underground blowouts | Mud went into broken-down rock |
| Lost circulation | `lossBbl` (10 bbl) lost in all, or the LOSS lamp lit |
| Shallow water flows | Water from a shallow water flow in the returns |
| Sour gas (H2S) | H2S reached the lamp's amber (10 ppm) |
| Stuck pipe | The string stuck |
| Salt that moves | Open salt closed in or washed out past 10% |
| Heat at the bottom | The bottom of the hole reached the TEMP lamp's amber (275 °F) |
| Freeze-ups | The floorhand called a freeze-up warning |
| Near misses and stop work | Any crew incident, a near miss included |

The first card is open; the others open with a tap. The words live in the
string table (`explain.*`) and stay real oilfield practice in plain words.

## What is kept

Which cards a player has seen is kept for the player, not the save:
localStorage `flarestack.explained.v1`, a list of card ids. A new career
does not show them again, the same as the toolpush's tips. Preview scenes
(`?scene=`) show the cards but mark nothing. Drawing the same report twice
shows the same cards.

The offshore cards (riser gas, heave) wait for milestone 11's semi-sub work.
