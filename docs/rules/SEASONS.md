# Career seasons: rules page

Kelbo asked for this on 19 Dec 2026: the career calendar runs through the
seasons, with spring breakup when the land rigs go quiet, tied to the
weather. This page comes before the code, as with each region. The numbers
are starting values.

## 1. The career calendar

- **A real date.** The career already counts days (`career.day`, the days
  behind "days since the last lost-time incident"). The calendar turns that
  count into a date: day 0 is **1 September, year 1**, the start of the
  Tallgrass drilling year. Before the first winter, the starter single gets a
  few easy autumn wells. The date shows on the career screen ("12 March,
  year 2") and on each well's report.
- **Time between wells.** Today a well moves the calendar by its rig days
  plus a one-day rig move, about 3 days for an Esker well. At that pace a
  year would take more than 100 wells, so a player would never see a
  season turn. A **lull between jobs** of 8 to 14 days is added after every
  well: the crew's days off, and waiting on the operator's next licence.
  It costs nothing and is drawn from the career's seed. Then **a career
  year is about 24 wells** (Kelbo, 19 Dec 2026), and a career to Rig
  manager sees two or three springs. Between a pad's wells the rig just
  walks over and the licence is already in hand, so the lull is the crew's
  short days off, 3 to 5 days (Kelbo, 19 Dec 2026). Without it Fireweed
  pads ran back to back and a year on them reached 40 wells.
- **The well's month is the calendar's.** A well taken off the board starts
  on the career's date, so its weather, its freeze-ups, its sea (Grey Banks)
  and its ice road (Frostbank) are the season's. Today each template draws
  a month from its own list.

## 2. What each season brings

| Season | Dates | What changes |
| --- | --- | --- |
| Autumn | Sep to Nov | Every land region works. Mild, then the first frosts. |
| Winter | Dec to mid-Mar | Esker's winter wells (shallow water, freeze-ups) come onto the board. Coldspring's chinooks. The Frostbank ice road opens in January. Grey Banks storms. |
| **Spring breakup** | **15 Mar to 15 May** (±7 days a year) | The frost comes out of the ground and the road bans go on: **no land wells in Tallgrass** (Esker, Coldspring, Fireweed). |
| Summer | mid-May to Aug | Land work comes back. Hot days in Ossara. Calm seas offshore. |

- **The board follows the season.** It offers templates whose months include
  the career's month. If that leaves fewer than the board's offers, it adds
  templates one month either side, then two, so the board is never thin.
  That keeps Esker workable all year: its few summer templates fill out with
  the shoulder months.
- **Breakup dates move a little each year** (±7 days, drawn from the
  career's seed). The dispatcher calls it a week ahead on the career screen:
  "Road bans go on about 15 March."

## 3. Spring breakup

When breakup starts with the rig between wells, the land offers leave the
board. What Sundog can do depends on its rig:

- **Work somewhere else.** A heavy desert rig goes to Ossara, a jackup or
  semi stays offshore, and the Arctic rig keeps to Frostbank's ice road
  while it lasts. A fleet (milestone 11) parks its land rigs and keeps the
  rest working.
- **Wait it out.** A **Wait out breakup** button on the career screen moves
  the calendar to the day the bans come off. Sundog pays standby: 10% of
  the rig's day rate for each day (the crew kept on, the yard, the
  insurance). About $70k on the starter single, $190k on the triple. It
  shows on the button before you tap it.
- **A well in progress finishes.** Breakup never stops a tour part-way. A
  pad in progress finishes its wells too, because the rig is already on
  location.

Breakup is something to plan around, not a punishment. A good autumn and
winter leave the money to wait it out, and a Rig manager with a fleet keeps
earning through it.

## 4. Save

The calendar needs only `career.day`, which every save already has. The
breakup state and the lull come from the date and the career's seed. The
one new field is `career.waitedBreakup`, the last year the player waited
one out, so the button shows only once a spring. That is a career shape
change: save version 21 (swapped with rig names and paint, which took 20), together with the legend wells and the crew
(agreed between the threads, 19 Dec 2026).

## As built (19 Dec 2026)

- `finishWell` adds the lull after every well: 8 to 14 days, or 3 to 5
  days for a pad's walk to its next well (`padLullDays`). The well's own days (and bank line interest) end on the day it
  finished; the lull is free, and the fleet's rigs keep working through it.
  The log, the safety record and the legend ticks carry the day the well
  finished.
- The board (`jobBoard`) draws from the templates whose months take in the
  career's month, then a month either side, up to three, and from every
  workable template if even that is short. Land regions under breakup are
  off it, and so are land legends.
- A well taken off the board starts on the career's date (`wellForOffer`),
  so its weather, freeze-ups, Grey Banks sea and Frostbank road are the
  season's. A legend keeps its own hand-made month.
- Frostbank wells are on the board only on dates an offer could start: after
  the forecast opening (plus the clamp), with at least `slackMin` times the
  well's par days of forecast road left (less the clamp).
- The career screen shows the date ("Today is 12 March, year 2."), the
  dispatcher's call a week before breakup, and during it the bans' end and
  the Wait out breakup button (two taps, like a purchase). Waiting pays
  standby on the rig the player sits in, plus what the days cost anyway:
  stacked rigs, the company's day rate, and bank line interest if Sundog
  owes. The button's price is all of it (`WaitCost`), and the fleet works meanwhile.
- The Arctic rig has the same kind of wait the rest of the year. When the
  player sits in it and no Frostbank well can start (the road is shut, or
  too little of it is left), the career screen says when it opens and shows
  **Wait for the ice road** (`iceRoadWait`, `waitForIceRoad`): the calendar
  moves to the next season's first offer day (the forecast opening plus the
  clamp), at the same standby share. With reputation too low for any
  Frostbank well there is no wait to buy: the screen names what they need. Without it a player in the Arctic rig
  in summer had an empty board and, with the fleet's rigs out working,
  nothing to do: their wells only come in when the player's own well ends.
  The whole-career balance run found this (19 Dec 2026).

## 5. Who builds what

The milestone 12 thread builds this page, `src/game/calendar.ts` (pure: the
date, the season, the breakup window, the lull) and its tests. The board
filter, the well's start date and the Wait out breakup button live in
`career.ts`, `careerview.ts` and `plan.ts`.

## 6. Targets for the balance bot

| Target | Value |
| --- | --- |
| Board size | never fewer offers than today, in any month, at any rank |
| A career year | 20 to 28 wells for a careful driver |
| Waiting out breakup | under 3 average wells' profit on the starter single, under 2 on the triple |

## Picks for Kelbo to check

- Day 0 is 1 September, year 1
- A free 8 to 14 day lull between wells, so a career year is about 24 wells
  (Kelbo picked 24, 19 Dec 2026), and 3 to 5 days between a pad's wells
- Breakup from 15 March to 15 May, ±7 days a year, with no land wells in Tallgrass
- Standby at 10% of the day rate while waiting it out
