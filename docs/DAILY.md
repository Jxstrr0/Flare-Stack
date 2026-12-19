# The daily tour

Plan v2.1 puts "a daily tour on a shared seed" in milestone 12. It's one well a
day, the same for every player, scored and kept on the phone.

## The well

- **The day** turns over at midnight Saskatoon time (UTC-6 all year, so it
  never moves with daylight time). `dailyDate()` in `src/game/daily.ts`.
- **Which well**: Monday to Friday, an Esker Plains well (about 10 real
  minutes). Saturday and Sunday, a deeper weekend well from Coldspring
  Foothills (about 20). The wells are taken in turn, so all eight Esker wells
  come round in eight weekdays. The pools are in `src/data/tuning/daily.json`.
- **The seed** is `daily-YYYY-MM-DD`, for both the generated well and the
  tour, so everyone gets the same rock, the same surprises and the same
  weather. The well's id ends `~daily-YYYY-MM-DD`, which is how a save knows
  it holds a daily tour. The save shape doesn't change.
- It's free play on the starter kit, with no career attached. It opens on the
  plan screen like any well. Assists work, and the report marks them, as on
  any well.

## Playing it

The pause card has a **Daily tour** group: today's well, your score if you've
played it, how many days in a row, your best, and one button.

- **Play today's tour**: your own tour is kept (localStorage
  `flarestack.daily.home.v1`) and stays in its save slot untouched, then the
  daily starts. Slots can't be switched during the daily.
- **Back to my own tour** (also New tour, or opening the career): the daily,
  if unfinished, waits in `flarestack.daily.run.v1`, and your tour comes back.
  **Carry on with today's tour** picks the daily up where you left it. It
  can't be started over.
- Once the day has a score, the button offers **Play it again (practice)**.
  A replay never changes the day's score.
- **Share my score** sends one line of text: the day, the score and how it
  went, with the game's address. Nothing about the player.

## The score

From the end-of-well report (`dailyScore()`, numbers in `daily.json`):

| Part | Points |
| --- | --- |
| Well lost | the score is 0 |
| Handed over | +1,000 |
| Against par | +5 for every % under par, −5 for every % over, at most ±300 |
| Budget | +500 × the share of the budget left (minus if over), at most ±300 |
| Kicks | fair −50, write-up −250 each |
| Safety | near miss −10, recordable −100, lost-time −400 each |

The score never goes below 0. The report shows the score box above the money
on a daily well.

## What's kept

`flarestack.daily.v1` keeps each day's first finish (date, template, score,
how it went, assisted) for the last 60 days. Nothing is sent anywhere; the
play counts only note that a daily started or finished, with the score.

There's no shared leaderboard: that needs a server, and adding one is
Kelbo's call (a new outside address in the page policy).
