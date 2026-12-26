# The daily tour

Plan v2.1 puts "a daily tour on a shared seed" in milestone 12. It's one well a
day, the same for every player, scored and kept on the phone.

## The well

- **The day** turns over at midnight Saskatoon time (UTC-6 all year, so it
  never moves with daylight time). `dailyDate()` in `src/game/daily.ts`.
- **Which well**: Monday to Friday, an Esker Plains well (about 10 real
  minutes). Saturday and Sunday, a deeper weekend well from Coldspring
  Foothills (about 20). The wells are taken in turn, so the eight Esker wells
  in the daily pool come round in eight weekdays. The pools are in `src/data/tuning/daily.json`.
- **The seed** is `daily-YYYY-MM-DD`, for both the generated well and the
  tour, so everyone gets the same rock, the same surprises and the same
  weather. The well's id ends `~daily-YYYY-MM-DD`, which is how a save knows
  it holds a daily tour. The save shape doesn't change.
- It's free play on the starter kit, with no career attached. It opens on the
  plan screen like any well. Assists work, and the report marks them, as on
  any well.

## Playing it

The pause card has a **Daily tour** page: today's well, your score if you've
played it, your streak and the paint it earns next, your best score, and one
button.

- **Play today's tour**: your own tour is kept (localStorage
  `flarestack.daily.home.v1`) and stays in its save slot untouched, then the
  daily starts. Slots can't be switched during the daily. A backup or a copied
  save code made during it holds your own tour, and loading a daily's code never
  replaces it. If storage is too full to keep it, it comes back from memory, or
  from its slot after a reload.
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

## The line to beat and the streak

- The plan screen carries the day as its title, says whether this run counts
  or is practice, and gives your time to beat: your fastest finished daily on
  the same well type (a lost well never sets one). The first time round, par
  is the line to beat.
- The report's depth chart draws that run as a dotted line beside yours and
  par. The well types come round about every eight weekdays, and the rock
  differs each time, so it's a guide rather than a race on the same well.
- Days in a row earn rig paint, once and for good: Slough teal at 3 days, Wild
  rose at 7, Saskatoon berry at 14 (`streakDays` in `src/data/rig/paint.json`).
  Looks only. The longest streak is what counts, so a broken one loses nothing.

## The leaderboard

On the Daily tour page, under the button: today's and yesterday's top ten,
and your place among everyone (Kelbo, 22 Dec 2026). The report's score box
says your place too.

- **Joining is a choice.** Nothing is sent until a player types a name and
  taps Join. After that each day's first finish goes up by itself. Practice
  runs never do.
- **What is sent:** the name, the score, whether assists were on, and a random
  key made on the phone (`flarestack.board.v1`). The page says so, and says not
  to use a real name.
- **Names** are typed (Kelbo's pick), 2 to 12 letters, numbers, spaces,
  hyphens or apostrophes. The server refuses rude words. It can't catch
  everything, so a name can be taken down by hand.
- **Assisted runs** share the board and are marked Assisted.
- **Offline:** the score waits on the phone and goes up when the connection or
  the game comes back, as long as its day is still today or yesterday.
- **Updates in the middle of a day** can change the same well a little. The
  board doesn't split by version: the score is measured against par and budget,
  which move with the well.
- **Leave and delete my scores** removes every score from the server, and the
  key from the phone.
- **Made-up scores:** the server keeps one score per player a day, only from 0
  to 1,600, and only for an open day. The game runs on the player's own phone,
  so a determined cheat can still send a score inside those limits.
- The itch.io copy has no leaderboard: every itch game shares one storage area,
  so another game could read the key.

The code is `src/game/board.ts` (this phone's side) and `src/ui/board.ts`. The
server is the scores Worker in Kelbo.Website, `.github/worker/scores.js`, at
`https://scores.longlight.games/v1/flarestack/`. **If the scoring in
`daily.json` changes the highest possible score, change `maxScore` there
first**, or the best runs are refused.

## What's kept

`flarestack.daily.v1` keeps each day's first finish (date, template, score,
how it went, assisted, and its drilling curve in 24 points) for the last 60
days, and your longest streak. It stays on the phone unless the player joins
the leaderboard; the play counts only note that a daily started or finished,
with the score.
