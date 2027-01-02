# Where Flare Stack stands

Updated 2 Jan 2027: 1.3.1.0 (a clear view of a blowout; easier to read, quicker to open; a save with impossible well numbers is refused; src/data/news.json lists the releases before it), all twelve milestones done. The game was called Doghouse until 18 Dec 2026 (Kelbo
renamed it for a Steam name clash; entries below keep the names of their day).
The plan of record is "Doghouse build plan v2.1" (v2
plus Kelbo's safety and incidents rule): twelve
milestones in four phases, depth first, so Esker Plains reaches release
quality before a second region is built. Each milestone ends with a release
Kelbo can test on his phone.

## Milestone 1: sim core and portrait gauges (done, 0.1.1.1)

- [x] Repo scaffold: Vite, TypeScript, three, CLAUDE.md rules, the PR check
- [x] Seeded RNG and `src/sim/well.ts` (hydrostatic, ECD, kick and loss tests),
      with unit tests that reproduce Kick's numbers
- [x] The tour sim behind the screen: drilling, connections, bit wear, kicks
      and losses, gas, a simple shut-in, flow checks, bit trips, TD, the crew
      clock and the alarm lamps
- [x] A plain portrait screen: four gauges, five faders, alarm lamps and the
      radio strip driving the sim, no 3D yet; pause cover, units switch
      (oilfield or metric) and autosave with resume
- [x] Line the sim up with plan v2: standpipe pressure formula (2,705 psi
      test), clock speeds per rig state, the eleven-lamp table, pipe and
      annulus volumes, and the kill sheet and MAASP maths as tested formulas
- [x] GitHub Pages deploy and a phone test link: https://flarestack.longlight.games/ (was
      doghouse.longlight.games, which now forwards here)
      (every merge into `main` redeploys it)
- [x] Early studio wire-up: DNS line, Pages domain, release workflow,
      catalogue entry (the rest of the wire-up waits for milestone 7)
- [x] Listed for Longlight Supporters (0.1.1.0, Kelbo, 17 Dec 2026): a card
      on the longlight.games Workbench and a game page; anonymous play counts
      (`src/game/analytics.ts`, Play counts switch on the pause card,
      `doghouse.analytics`) and the page policy opened for them and for
      Cloudflare's visit counter. Cloud saves, Supporter perks and the
      Passport stamp wait for milestones 3 and 7, when there is a save.
- [x] Visit counter (0.1.1.1, Kelbo, 17 Dec 2026): Doghouse's own
      Cloudflare Web Analytics site (Frontier Lab's spot was freed for it);
      the beacon tag sits at the end of `index.html`.

## Milestone 2: first playable tour (done, 0.2.0.0)

- [x] The fluid column (`src/sim/column.ts`): mud, kick fluids and slugs
      moving round the hole, driving the pit, kicks, losses and a
      closed-well shut-in, with sim invariants tested every step
- [x] Forecast and truth: the well file is the forecast, the true rock is
      drawn per seed (Esker Plains ±0.2 ppg, a possible transition zone)
- [x] Intermediate casing on the practice well and leak-off tests, poor
      cement, a shoe that can break down
- [x] The kill sheet (KMW, ICP, FCP, strokes, MAASP; plan v2's worked
      example in the tests), slow pump rates, and both kill methods (wait and
      weight, driller's), with the toolpush coaching the choke
- [x] The Kill tab and full kill sheet, the SPP target band, kick grades on
      the end card, half-percent choke steps
- [x] The guided first tour: a short well where the toolpush stops the clock
      at the first connection, drilling break, flow, kill sheet and dead well;
      a Next well choice on the pause card; trapped pressure called as such
- [x] Free synth sound: alarms, radio click and machinery hum, with Alarms,
      Radio and Machinery sliders on the pause card
- [x] The layout check in the PR check: every screen at 360 × 560, nothing
      clipped at 100%, 150% and 200% text, with the big-text layout; test
      scenes (`?scene=kill`, `killSheet`, `done`) for screens deep in a tour
- [x] The CREW lamp, dark until milestone 6

## Milestone 3: saves (done, 0.3.0.0)

How saves work is in `docs/SAVES.md`.

- [x] The `DOG1:` save code (deflate, base64url, checksum; adapted from
      Lombard): Copy save code, paste and hold to load, forgiving pastes and
      plain error messages
- [x] Save versions with migrations from 0.2.0.0's save, and fixtures in
      `tests/fixtures/saves/`; a save carries its own copy of the well
- [x] Three save slots in IndexedDB (`doghouse`), written at each
      connection, lamp change, pause and hide; the tour being played still
      autosaves to localStorage every 5 seconds; a 0.2.0.0 save becomes
      slot 1; a two-tab guard
- [x] Save safety: backup files (`doghouse-backup-YYYY-MM-DD.txt`, share
      sheet or download) and loading them back, asking the browser to keep
      storage, last backup shown, a reminder after 14 days

## Milestone 4: cab window in 3D (done, 0.4.0.0)

How the 3D rig is built and lit is in `docs/RIG.md`.

- [x] The 3D window behind the cab chips: camera from the driller's seat
      following the top drive, the moving parts (top drive, block, drilling
      line, pipe, slips) driven by the tour
- [x] Quality tiers (Auto, Full, Lite, Flat) and a 30 fps setting on the
      pause card, Auto stepping down under 45 fps; `?perf=1` readout
- [x] The no-3D tier (the flat drawing) and graphics-loss recovery
- [x] The scripted Blender rig and lease (`tools/blender/rig.py`) with baked
      day and night light, packed for the web without extra decoders (the
      page policy stays strict); the Rig bake workflow rebuilds it
- [x] Night, dawn, day and dusk from the real sun at 52 degrees north;
      cloud, falling snow and snow on the ground from the tour's seed
- [x] The floor crew: two floorhands who work each connection, and the
      motorhand
- [x] The blowout scene: the spray, the crew clearing the floor, then the
      fire once everyone is out (tested), the end card waiting for it;
      `?scene=blowout` to watch it
- [x] Phone budget in the PR check: under 50 draw calls and 6k triangles on
      every tier, particle sizes capped, rig pack 0.8 MB on phones
- [x] Frame rate on a real phone: about 60 fps on Kelbo's iPhone in the
      blowout scene, the heaviest one (18 Dec 2026), well over the 30 fps goal
- [ ] Frame rate on a 2021 mid-range Android (the plan's target phone), if
      one turns up

## Milestone 5: plan and report (done, 0.5.0.0)

How the money works is in `docs/ECONOMY.md`.

- [x] The economy sheet (`src/data/tuning/economy.json`): rig time, par,
      daywork, footage and turnkey, starting money, reputation
- [x] The plan rides on the tour (save version 6): contract, bit, casing
      points, par time, rate and budget; par walked foot by foot with the
      sim's own drilling formula
- [x] Kick tolerance for each casing section, from the forecast
- [x] The plan screen before spud: presets, the mud window with the
      forecast's possible error and the possible transition zone, a casing
      marker to drag, bit and contract cards, par time, budget,
      consumables, fee and estimated profit; the guided first tour skips it
- [x] What a well pays (`settle`), for a well handed over, lost or unfinished
- [x] The end-of-well report: profit, the money rows, reputation and why,
      graded kicks, and the drilling curve against par (save version 7 keeps
      the drilling log)
- [x] The share card: the report as a picture to send or save
- [ ] Mud system choice on the plan screen (oil-based mud's gas in solution
      isn't in the sim yet)

Made in Canada (0.5.0.1, Kelbo, 17 Dec 2026): the pause card's studio line
reads "A Longlight Interactive game, made in Canada" with the studio's maple
leaf (`mapleLeaf` in `src/ui/screen.ts`, the same SVG as longlight.games and
the other games). The start screen (19 Dec 2026) carries the same line at its
foot; the Settings page's About tab keeps it too.

## Milestone 6: career v1 and safety on Esker Plains (done, 0.6.0.0)

How the career works is in `docs/CAREER.md`; the wells in `docs/WELLS.md`;
Esker's rules, targets and what was built in `docs/rules/ESKER.md`.

- [x] Well templates: the schema, a checker (`npm run wells`) and eight Esker
      wells, each drawn fresh from a seed; the double rig
- [x] Rig upgrades (PVT, gas detector, iron roughneck, heated floor, extra
      pump, shakers, autodriller), new or second-hand, and what each changes
- [x] Career rules: ranks (relief driller and driller for now), promotion,
      reputation gates on the job board, the bank line, the upgrade and rig
      shop (save version 8 carries the kit, the assists and the career)
- [x] Freeze-ups, shallow water flows and crew incidents: near misses,
      recordables and lost-time incidents rolled per crew task on their own
      seeded stream, the stop-work call and the CREW lamp (save version 9)
- [x] The safety record on the plan screen, the well report and the share
      card, and the incident report card
- [x] Tutorial wells: a dirty hole, a tired bit and losing mud, with tips
      from the toolpush that fade as you learn
- [x] Assists (slower kicks, early calls, a kill coach) on the pause card;
      an assisted well is marked on its report
- [x] The career screen, the job board and the rig shop
- [x] The balance bot: four drivers over 1,000 wells and whole careers
      (`npm run balance`, report in `docs/BALANCE.md`). Its first run moved
      daywork overtime to rig cost and added rig repairs after a blowout
- [x] Targets the bot missed, weighed by Kelbo (18 Dec 2026): greedy crews'
      incidents at 2.8x careful and the beginner's warning sign on 99% of
      wells are fine; kick speed waits for the newcomer playtest; the senior
      bar waits for rank; a lost-time incident stays at -15 reputation. A new
      career now starts with $15k (was $250k) and the extra mud pump costs
      $110k (was $250k)
- [ ] Water from a shallow flow barely changes the mud weight (the hopper
      puts it back): the radio and the washed-out shoe carry it for now

## Milestone 7: sound and the studio (done, 0.7.0.0)

How the sound works is in `docs/SOUND.md`; the voices in `docs/VOICES.md`.

- [x] Crew voices on the radio: the Esker Plains voice pack, recorded with
      ElevenLabs after Kelbo's yes on the quote
- [x] Recorded machinery: diesel, mud pump, rotary, slips and a pipe clank
      (Freesound CC0), laid under the synth alarms
- [x] Offline play: a service worker keeps the game on the phone, a "New
      version ready" bar when an update lands (never on a first visit), and
      a home-screen icon
- [x] Cloud backup: every save slot kept online under a cloud code, restored
      by typing the code on another phone (on since 0.7.0.1, once the saves
      Worker with Doghouse in it was uploaded with Kelbo's yes)
- [x] Longlight Passport stamp from the career, the Supporter check and the
      Support Longlight link (no perks yet: Kelbo picks them)
- [x] The site's side: Doghouse in the saves and account Workers' lists, and
      in the Passport registry (Kelbo.Website PRs 603 and 604). Play counts,
      Web Analytics and the Workbench listing came in 0.1.1
- [x] The saves and account Workers uploaded to Cloudflare with Doghouse in
      them (17 December 2026), and cloud backup switched on

## Milestone 8: Coldspring Foothills (done, 0.8.0.0)

The region's rules are in `docs/rules/COLDSPRING.md`, written first as the
plan asks. The work, in the order it lands:

- [x] Rules page: sour gas, hard dolomite, high pressure, the triple, Senior
      driller, the bot's targets
- [x] Region and triple pad rig data, a third hole size, Senior driller
      playable
- [x] Sour gas (H2S) in the sim: the H2S lamp, masks, the 50 ppm stop,
      scavenger, exposure incidents (save version 11)
- [x] Eight Coldspring well templates, through the template checker (with
      a worst-seed casing section check), sour and hard rock drawn per seed;
      found on the way: KICK stayed lit after a kill (pit totals now zero
      when the well opens up dead) and a red DRAG held the casing job on
      the played clock (DRAG and HOLE rest while running casing)
- [x] The kill sheet the player fills in, from Senior driller (kill mud,
      ICP, FCP and strokes to the bit; the pumps wait until it checks out;
      Kill coach fills it in again)
- [x] H2S siren (synth) and the radio calls as text, plus the crew-on-air
      call and a sour-well briefing; Kelbo said yes to the voice quote and
      the Coldspring voice pack is recorded
- [x] Balance bot run on Coldspring against the targets
      (`docs/BALANCE-COLDSPRING.md`): Coldspring pays half the markup
      (`markupScale`); a shut-in with kick fluid but no pressure gets a kill
      sheet
- [x] Release 0.8.0.0 (18 Dec 2026). It also carries the milestone 10 and
      11 work merged by then (directional and Fireweed wells, pads, region
      music, the crew card); those milestones keep their own releases.

## Milestone 9: full 3D cab with the brake (done, 0.7.1.0)

How the landscape cab works is in `docs/CAB.md`; the hook-load model in
`docs/SIM.md`. Kelbo's call (18 Dec 2026): in the landscape cab the brake
handle drives weight on bit, a setting switches back to the WOB fader, and a
rig with the autodriller holds the weight for you. Portrait keeps the fader.

- [x] Hook load in the sim: string weight in mud, the block, drag, the brake
      letting the block down and the string's stretch turning that into
      weight on bit (save version 10, PR 60)
- [x] Landscape and desktop layout: the weight indicator and brake handle
      under the left hand, the window and gauges in front, the lamp panel,
      faders and buttons under the right hand; the "Weight in the cab"
      setting; the toolpush teaches the brake on the first tour
- [x] The cab in 3D: the chair's view, the brake handle, the joystick, the
      screens, the annunciator and the radio handset; drag to look around,
      tap to lean in
- [x] Keyboard map and gamepad
- [x] Release 0.7.1.0 (18 Dec 2026), the first release named Flare Stack.
      Milestone 9 finished before milestone 8, so it takes a 0.7 number and
      Coldspring Foothills keeps 0.8.0.0. Coldspring's code already on main
      stays out of play until its wells land.

## Milestone 10: Fireweed Basin and Ossara Dunes (done, 0.9.0.0)

The rules pages come first: `docs/rules/FIREWEED.md` and
`docs/rules/OSSARA.md`. Kelbo's call (18 Dec 2026): on horizontal wells
the directional driller calls the slides on the radio and the player
slides (rotary at zero, a Toolface switch) and keeps the bit in the zone.

- [x] Rules pages for Fireweed Basin (horizontals and pads) and Ossara
      Dunes (with Toolpush and crew skill)
- [x] Directional wells in the sim: the well path, TVD and MD, kicks in
      the lateral, torque and drag, hole cleaning by inclination (save
      version 12)
- [x] Sliding and the directional driller: the Toolface switch, the
      section gauge, the DD's calls, in-zone %, the "DD slides for you"
      assist
- [x] Fireweed Basin region and its eight horizontal templates; the plan
      screen, par and the Hole view by true vertical depth
- [x] Pads and walking the triple (save version 13, with the crew's stars)
- [x] Toolpush, crew skill and the Crew card
- [x] Oil-based mud on the plan screen (Kelbo, 18 Dec 2026), salt creep
      and washout, heat and the MWD going dark (save version 14)
- [x] The heavy desert rig and the high-temperature MWD
- [x] Ossara Dunes region and its eight templates
- [ ] The full balance bot run on Fireweed and Ossara (a first probe is in
      `docs/rules/OSSARA.md`): left for after the pause (Kelbo, 18 Dec 2026)
- [x] Release 0.9.0.0 (18 Dec 2026). It also carries the milestone 11 work
      merged by then (the jackup and Grey Banks, save version 15) and the
      new bar gauges; those keep their own releases.

## Milestone 11: Grey Banks and Frostbank (done, 0.10.0.0)

The rules pages come first: `docs/rules/GREYBANKS.md` (the jackup, the
semi-submersible and Rig manager) and `docs/rules/FROSTBANK.md` (the Arctic
winter rig); the region music is planned in `docs/MUSIC.md`. Much of it
builds on milestone 10 (Toolpush, crew skill, the heavy rig, pads), so it
lands after those.

- [x] Rules pages for Grey Banks and Frostbank, and the music plan
- [x] The sea on the jackup: wave height per 6-hour block, the three-day
      outlook on the plan screen, casing points that wait on weather, who
      pays for them, crane lifts, the wait to jack up (save version 15)
- [x] Grey Banks on the jackup: the rig ($9M, $150k a day, from Toolpush)
      and five shelf wells for Skarholt Offshore
- [x] The semi-submersible, part 1: the rig ($18M, $350k a day, Rig
      manager), four deep-water wells (`greybanks-06` to `09`), heave and
      the heave compensator, drilling that waits on weather, the riser in
      the well model, riser margin on the plan screen (no save change).
      Shallow gas is cut: the game starts below the surface casing
- [x] The semi-submersible, part 2: the subsea BOP, gas in the riser and
      the Divert button, the choke line's friction on the kill sheet, the
      emergency disconnect (save version 17)
- [x] Frostbank, part 1: the Arctic winter rig ($4M, $60k a day, Rig
      manager, enclosed: freeze-ups at a quarter of the open rate), six
      wells for Copperline Gas and Skarholt Offshore with permafrost and
      hydrate layers, the ice-road season clock (start dates, the true thaw,
      the softening call, a suspended well and the summer barge), the cold
      rule on outside work, the ice road on the plan screen (save version 18)
- [x] Frostbank, part 2: permafrost thaw and the Chill switch (the casing
      button), hydrate gas into the column, ice in the choke and the Glycol
      button (the flow check button, shut in), cold-gelled mud on a pump
      start (no save change: part 1 keeps their state)
- [x] Rig manager: the rank (turnkey back), the fleet of up to three rigs
      (buy, sell, move between them, send a well off the board to a stacked
      rig), off-screen wells, the stacked rigs' cost and the fleet report
      on the career screen (save version 19)
- [x] Fleet call-outs: take the chair for a fleet rig's kick, or leave it
      to the crew (save version 19: `career.callout`, `tour.chair`)
- [x] The balance bot on Grey Banks and Frostbank (`docs/BALANCE-OFFSHORE.md`,
      `BALANCE_REGION=offshore npm run balance`): the bot unlatches for a
      storm, rides it out pumps off, lines up the diverter, works the Chill
      switch and Glycol. Kelbo's price check: the heavy rig to $3.2M (it paid
      back in 4.7 Ossara wells), the jackup stays $9M (5.4 wells), the
      autodriller to $140k. My own picks eased: a calmer winter sea (11 ft
      midwinter), the crane to 12 ft, jacking 6 hours' wait, at most 36, and
      the semi at half markup (it paid back in 4 wells; now 8)
- [x] The 3D window offshore and in the Arctic: the sea (waves from the
      sim's sea state, the semi's heave), the jackup's hull and legs, the
      semi's deck and columns, the Arctic windwalls and the sky at each
      region's latitude. Not built yet: the supply boat in a crane lift,
      storm spray, the ice road's truck lights
- [x] Region music and the Music slider: ten pieces recorded (Kelbo's yes,
      about 6,900 credits), on the assets host, played once then quiet and
      rarely in the cab (docs/MUSIC.md)
- [x] Release 0.10.0.0 (19 Dec 2026). It also carries the milestone 12
      work merged by then (the daily tour, legend wells and the finale card,
      career calendar and crew personalities, phone buzz, "How it really
      works" cards, save versions 20 and 21), the visual push (rig v2 and crew
      v2 behind `?rig=v2`, the pipe handler, night lighting, rig names and
      paint, photo mode) and the polish (the new start screen, the pause card
      menu, the app icon); those keep their own releases where they have one.

## Between milestones: 0.10.0.1 (19 Dec 2026)

- [x] Fast ×4 speeds up the crew's work too (Kelbo, 19 Dec 2026: "fast 4x
      might be broken when tripping / casing"). It used to change nothing on
      a trip, connection or casing run while still making the crew's tasks
      riskier. Now trips and connections go 960x, casing runs 2,880x (capped
      for phones), and any warning sign still drops to the played clock
- [x] Release 0.10.0.1

## Between milestones: 0.9.1.0 (18 Dec 2026)

Kelbo's calls on the two missed Coldspring targets, and stuck pipe brought
forward from the backlog (Kelbo, 18 Dec 2026).

- [x] Coldspring pace: a 13,000 ft well now has a median of 26 real
      minutes (was 41). The greedy driver's 0.9 H2S exposures were accepted.
      See `docs/BALANCE-COLDSPRING.md`
- [x] Stuck pipe: differential, pack-off and tight salt; jar it, fish it or
      sidetrack (save version 16, `docs/SIM.md`)
- [x] Release 0.9.1.0

## Visual push: rig v2 and crew v2 (in progress)

Kelbo asked for much more real rigs and people (19 Dec 2026): built in
Blender by script, CC0 only, with an automatic pipe handler as an upgrade,
night lighting, a photo mode and rig names and paint. Rig v2 is in
`docs/RIG.md`.

- [x] The Esker single in the rig kit, behind `?rig=v2`
- [x] Crew v2: Rocketbox people (Kelbo's pick), behind `?rig=v2`
- [x] The pipe handler upgrade: faster trips, casing runs and
      connections, fewer floor incidents (PR 116)
- [x] The pipe handler in 3D on rig v2 (catwalk machine, racker in the
      mast, the crew stands clear) with its six recorded sounds
- [x] Night-shift lighting: sodium floods that warm up, beams, the flare
      growing with gas sent to it, frost on the cab glass (PR 118,
      `docs/NIGHT.md`)
- [x] Photo mode: a free camera round the rig, a few sky hours, a shot to
      share with the rig's name stamped on it (PR 128, `docs/PHOTO.md`)
- [x] Rig names and paint: three parts in nine colours plus Longlight
      purple for Supporters (Kelbo, 19 Dec), a name banner on the rail
      (PR 123); kept in the career per rig, save version 20 (PR 131); the
      name on the well report and share card (PR 134). `docs/PAINT.md`
- [x] The double, triple and heavy rigs in the kit, each well on its own rig
- [x] The rotary table: master bushing and three-piece slips set in the bowl
- [x] Rig floor and weather sounds: slips, top drive groan, wind, rain, sleet,
      snow muffling, shaker, flowline, kick hiss and flare roar (`docs/SOUND.md`)
- [x] Floor tools: hand tongs, iron roughneck and elevators at each connection
      and trip stand, with their sounds (`docs/RIG.md`)
- [x] Crew hands-on work: floorhands at the slips, then at the tong handles
- [x] Rig v2 for everyone (Kelbo's phone test, 19 Dec 2026; `?rig=v1` for
      the first rig; packs kept offline once fetched)

## Milestone 12: version 1.0 (done, 1.0.0.0)

Plan v2.1: balance across the whole career, the endgame, a daily tour on a
shared seed, polish, and the question of a public listing. Kelbo said to
finish through the end (19 Dec 2026). The parts that don't wait on
milestone 11 come first.

- [x] Daily tour on a shared seed (`docs/DAILY.md`)
- [x] Endgame picked by Kelbo (19 Dec 2026): legend wells, then a finale.
      Rules page `docs/rules/LEGENDS.md`
- [x] The four land legend wells (Old Nine, Thunderhead Deep, Long Reach,
      Black Dune Deep), with the bot's results in `docs/BALANCE-LEGENDS.md`
- [x] The finale card (`src/ui/finale.ts`, `?scene=finale`); it opens from
      the career once the Legend wells board lands
- [x] The Legend wells board, the legend fee and reputation, and the finale
      opening from the career (save version 21)
- [x] Storm Gate and Last Road, on milestone 11's semi-submersible and
      Arctic rig (PR 146): all six legends in
- [x] Phone buzz on alarms (Kelbo, 19 Dec 2026; Android only)
- [x] Career seasons and spring breakup (Kelbo, 19 Dec 2026). Rules page
      `docs/rules/SEASONS.md`
- [x] Crew personalities: named hands who remember your record (Kelbo,
      19 Dec 2026). Rules page `docs/rules/CREW.md`
- [x] "How it really works" cards after each new hazard (Kelbo,
      19 Dec 2026; `docs/EXPLAINERS.md`). The offshore cards wait for
      milestone 11's semi-submersible
- [x] Life round the lease (Kelbo, 19 Dec 2026; `docs/LEASE.md`): the
      flare's colour and smoke with gas (`docs/NIGHT.md`), mud over the
      shakers, steam and exhaust, heat shimmer in Ossara, lease lights at
      dusk and trucks at crew change, and the shaker camera's monitor in
      the cab (Kelbo's pick)
- [x] Polish pass: every scene loads with no console errors, a Canadian
      spelling sweep of the string table, plus the gauge colours, the
      Between wells screen and phones without hold-to-select or double-tap
      zoom (Kelbo's asks, 19 Dec 2026)
- [x] The balance bot across the whole career (`BALANCE_REGION=career npm
      run balance`, report in `docs/BALANCE-CAREER.md`): a careful player
      from relief driller to the finale. Fixes it led to: the Arctic rig's
      Wait for the ice road (PR 144), a short break between pad wells
      (PR 153) and a dead hung slide called off before the pipe sticks
      (PR 156, what lost Long Reach for $5M a try). Rerun (19 Dec 2026, 3
      careers): Rig manager in 12 to 15 months, all six legends and the
      finale in every career at 3.2 to 3.5 years, 24 to 31 wells a year.
      Reputation and the hands' trust now take longer to earn (a gain is
      scaled down near the top; trust about a season of clean wells).
      Still open: money piling up late (its own thread now), a bare new semi
      on a turnkey well (one lost $8M), fleet rigs that cost more than they
      earn in one career
- [x] Public listing (Kelbo, 19 Dec 2026): on the longlight.games Games page for everyone, third in the order, taking Bump Stop's place. `noindex` is off and `robots.txt` lets search engines in.
- [x] Release 1.0.0.0 (20 Dec 2026)

## After 1.0: six visuals (done, 1.1.0.0)

Kelbo's yes to the coordinator's list of six (20 Dec 2026). Looks only;
none of it changes the well, the money or a save.

- [x] Well control drama: gas cut mud boiling up the master bushing's bore,
      the BOP rams and annular closing on the shaker camera's cellar view
      after a shut-in (`src/render/wellcontrol.ts`)
- [x] The derrickhand on the monkey board during trips by hand, riding the
      escape line in a blowout (`rigkit/kitCrew.ts`)
- [x] Seasonal ground: spring breakup mud and puddles, summer green,
      autumn gold, snow drifting against the rig (`src/render/season.ts`)
- [x] Offshore life: spray on the legs, the supply boat, the crew change
      helicopter, gulls (`src/render/sealife.ts`)
- [x] Rig wear: grime and rust building up with wells, cleaned off when kit
      is fitted (`rigLook.ts` counts, `kitRig.ts` draws)
- [x] Sunrise and sunset sky: golden light, the Belt of Venus, drifting
      clouds and the sun's disc; photo mode's Sunrise and Sunset

## After 1.0: late-career money (done, 1.1.0.0 and 1.2.0.0)

Kelbo's picks (20 Dec 2026): a fleet worth running, top-tier kit with upkeep, and a company legacy. Tuning numbers are my picks, not yet reviewed.

- [x] Fit out fleet rigs from the shop and the Crew card; fleet crews learn a star after clean wells, and their kit works off screen (PR 171, 1.1.0.0)
- [x] Managed pressure drilling: $1.5M, $12k a day upkeep while the rig works; holds bottom-hole pressure on connections and trips (PR 176, 1.1.0.0)
- [x] Every free rig sees a well it can drill; a weather clause on offshore footage and turnkey (the operator pays standby past a day beyond the price's allowance) (PR 179, 1.1.0.0)
- [x] Company legacy: the training yard ($1.2M, $1.5k a day) and three community sponsorships ($2.5k a day each, +1 reputation a well, 20% off every hit); a rig with no work open is cold stacked at 5% (PR 183, save 23, 1.2.0.0)
- [x] Whole-career balance (docs/BALANCE-CAREER.md): the fleet nets +$1.9M to +$3.0M from Rig manager on (it lost $4.1M to $6.1M at 1.0), and the finale comes 2 to 5 months sooner

## After 1.0: quality of life (done, 1.2.0.0)

Kelbo (20 Dec 2026): "add all QOL you think is ideal".

- [x] Skip to the next warning: the speed button's third press runs quiet
      hole at 960x and hands the clock back at the first sign, call, trip,
      casing point or TD (`clock.ts` `skipEnds`; PR 167)
- [x] Fast ×4 with the pipe handler: the drawn top drive and catwalk trough
      hurry with the clock, so connections finish on screen (`speedUp`; PR 167)
- [x] Try a lost well again: the same well and rock from its report; a
      career well comes back as a practice run that pays nothing (save 22;
      PR 173)
- [x] Settings, Display: plain gauge colours, and keeping the screen awake
      while drilling (Screen Wake Lock; PR 170)
- [x] Your runs on this well on the report (`flarestack.history.v1`, not the
      save; PR 175)

## After 1.0: menus scroll smoothly on iPhone (done, 1.2.2.0)

Kelbo (20 Dec 2026): scrolling felt sticky on some menu pages (the career
screen's Rig shop). The 3D window kept drawing behind the career screen, a
well report and an incident card, which keep the clock still but are not
"paused"; it now stops while any menu card is up (`main.ts`, `menuUp`). Each
box that scrolls on its own also keeps a swipe that reaches its end to itself
(`overscroll-behavior: contain` in `style.css`).


## After 1.0: careers stuck at $15,000 (fixed, 1.2.6.0)

Kelbo (20 Dec 2026): played several jobs and still had $15,000. About one
new career in four opened in a "spring breakup" on 1 September of year 1,
so the job board had no land wells and the only thing to play was free play,
which pays nothing into the career. Cause: `breakupWindow` clamped year 1's
March-to-May dates to career day 0, then the yearly spread moved both ends
a few days either side of it. It now keeps them in the past
(`src/game/calendar.ts`, test in `tests/game/calendar.test.ts`). The pause
card also says "free play, not your career" on a free-play well while a
career waits.

## After 1.0: crew pace and records heal (done, 1.2.11.0)

Kelbo (20 Dec 2026): "can we work safety and the 4x speed to be less
punishing?" and "maybe equipment and safety are tied, but there's a base
level effort that controls speed or smth and the 4x is separate?", then
"5 too" (records heal). Fast and Skip now only skip time. The crew's pace
(Careful, Steady, Push) on the pause card's front page sets how long
connections, trips and casing take and the incident risk (`safety.json`
`pace`). Kit still lowers the risk and second-hand kit raises it. Every 3
clean wells in a row win back half the reputation incidents cost and clear
the near misses (`career.json` `safetyHeal`). Save version 25. Details in
docs/CAREER.md and docs/rules/ESKER.md section 4.

## After 1.0: the player's own mud weights (done, 1.2.10.0)

Kelbo (20 Dec 2026): "can i also be able to customize the start weight for
the mud?" Each section on the plan screen has a mud stepper (0.1 ppg, the
rig's range, Auto to go back); the first is the mud in the hole at spud.
Details in docs/ECONOMY.md; save version 24 (`plan.mudPpg`).

## After 1.0: dev mode for playtesting (done, 1.2.9.0)

Kelbo (20 Dec 2026): "a dev mode in the settings for a cash or rep bonus",
and "an unlock all toggle on/off". It sits at the foot of Settings > About,
hidden until the version line there is tapped seven times (or the address
has ?dev=1); "Hide dev mode" puts it away again (src/ui/dev.ts).

- [x] Cash +$10k, +$100k, +$1M, +$10M; reputation +5, +10 (career.json `dev`)
- [x] Unlock all on/off: the gates read rankOf/reputationOf (career.ts), which
      say Rig manager and 100 while it's on; the real rank and reputation are
      never changed, so Off brings the real progress back. Rigs and kit
      bought meanwhile stay bought.
- [x] Honest marks: any use sets `career.dev` for good (optional field, no
      new save version). The career title and every career well's report and
      share card say "Dev mode", and the Passport gets no stamp.

## After 1.0: menu flair (done, 1.2.3.0 to 1.2.14.0)

Kelbo (20 Dec 2026): "add some flair and life into the menus and UI". He
picked "Mix A and C" from three mockups: A's floodlit glass cards with icons
and region colours, plus C's rig in view behind the pause card and between
wells (docs/LOOK.md, "Menu flair").

- [x] Motion (1.2.3.0): cards rise in, menu pages slide, buttons sink and
      catch the light, the report's curve draws itself, profit and money
      count up, a promotion glows; all off with reduce motion
- [x] Lit cards, row icons, region colours, a stamp on a well that went
      well (1.2.4.0)
- [x] The rig in view behind the pause card, a well report and the career
      screen (1.2.5.0)
- [x] Sections (Kelbo: "make sections in the menu so it's not all the same
      font and scrolling long pages"): the career screen in tabs (Overview,
      Shop, Rigs, Crew, Jobs) and a clearer ladder of type in every menu
      (1.2.7.0)
- [x] No flash of the drawn start screen on refresh (Kelbo: "the old main
      menu / start screen flashes on refresh"): where the 3D rig will draw,
      the start screen opens on its night sky and the rig fades in; the
      drawing comes back after 5 s if 3D never draws (1.2.8.0)
- [x] An empty job board always shows a way on (Kelbo: "how to advance from
      here? no work? no skip option?"): under the Jobs tab's empty note,
      breakup's or the ice road's Wait button (the one Overview has) and
      "See the rigs", which opens the Rigs tab (for breakup, the ice road, or
      an offshore rig with too little reputation for any offshore well)
      (1.2.12.0)
- [x] Music downloads each track once (Kelbo, 21 Dec: the tracks were
      fetched again every time a piece looped or came back): the game keeps
      each track it has played in the `flarestack-music` cache and plays it
      from there, and the music pauses while the tab is in the background
      (1.2.21.0). The page also got link-preview tags with `public/og.jpg`,
      the rig at night rendered by the live game
- [x] Menus livened up, second pass (Kelbo, 21 Dec: "liven up the menus a
      bit"): the rig behind the menus moves at 20 frames a second and holds
      still while a card is touched or scrolled (same smoothness as the
      frozen rig on a 4x slowed phone); embers on a promotion; option lists
      with region-ticked labels, a lit chosen option and options coming in
      one by one (1.2.14.0)
- [x] Every gauge on one screen (Kelbo: "can we make better use of this
      space / have more gauges on one page?"; he picked C of three mockups):
      on a tall phone the gauge pages stack, the core four big and the rest
      as small tiles four to a row, so there's nothing to swipe. The status
      line sits right under them and the faders are a little shorter. Short
      phones, the landscape cab and big text keep the swiped pages. The
      layout check now also checks a tall phone (390 x 844) (1.2.13.0)
- [x] Digital screens (Kelbo: "make the drilling screen feel more digital
      when you're watching the screen not the rig"; he picked B of three
      mockups): on the Hole and Kill views the window becomes a dark monitor
      with a grid, scanlines and a slow scan sweep, and the gauges, readouts
      and window buttons switch to dark faces with digital readings and tick
      marks. Back on Rig it all turns warm again (docs/LOOK.md) (1.2.19.0)
- [x] Card pictures (Kelbo, 21 Dec: "can we add some imagery here? and
      maybe to the shop items too like the pipe handler"; then "pics to the
      crew too"): a dusk picture across the top of each rig card (drawn by
      the game's own 3D stage) and each Shop item (our own Blender models),
      and a portrait for each of the 13 named hands, each with a face of
      their own from Rocketbox people (MIT; Kelbo's pick). Lazy WebP, about
      275 kB for all 31 (docs/LOOK.md, "Card pictures") (1.2.24.0)
## After 1.0: weather, cab shake and QOL extras (from 1.2.15.0)

Kelbo, 21 Dec 2026: "add the 3 environment parts, and 3 for QOL too", plus
tactile faders ("easier to move 1-2 ticks in fine increments"; he picked
detents, precision drag and − / + buttons).

- [x] Tactile faders: a drag clicks into whole steps (the arrow keys' steps)
      with a soft click and, on Android, a tiny buzz per step; slide the
      finger off to the side while dragging and the fader moves a quarter as
      far (1.2.15.0)
- [x] Gloves mode (Settings, Display, off by default): faders three to a
      row with − and + buttons, one step a tap, repeating while held; the
      page scrolls if the panel no longer fits (1.2.15.0)
- [x] What's new: after an update the start screen shows a short note of
      what changed since the player's last visit (`src/data/news.json`, at
      most three lines, newest first) until they tap Got it or Continue.
      A brand-new player sees none. Each release that players will notice
      adds its lines there (1.2.16.0)
- [x] Auto-slow (Settings, Game, off by default): Fast and Skip drop back
      to normal speed when the crew starts a connection, a trip or a casing
      run, so the player can watch the work. Fast only skips time, so this
      is for the view, not safety (1.2.16.0)
- [x] Rain and sleet on the cab glass, with wipers: rain days in the warm
      months, sleet near freezing, streaks past the window, drops gathering
      on the glass and a wiper that speeds up with the rain (1.2.26.0)
- [x] Blowing snow, fog and summer lightning: morning fog, snow blowing on
      windy snowy days, storms with lightning and thunder on summer
      evenings; all three thin out how far you can see (1.2.26.0)
- [x] Cab shake (Settings, Display, on by default; always off with reduce
      motion): a rattle near the torque limit, a jolt on a stall or spike,
      a thump when the slips set, with a panel rattle and a short buzz
      (1.2.26.0)
- [x] Sound sync check (Kelbo: "make sure all the sound syncs correctly"):
      thunder waits in the sound engine for its delay, so a pause drops it
      instead of it rolling under the pause card; a torque spike jolts and
      buzzes once until the torque eases off, instead of on every wobble
      past the line (1.2.28.0)
- [x] Acknowledge alarms (Kelbo: "an option to silence or acknowledge an
      alarm"): tap the lamp panel (Z, right stick press). The horn stops, red
      lamps stop flashing but stay lit, repeats of the warning come in
      quietly, and acknowledged warnings stop slowing Fast and Skip, except
      KICK and H2S (docs/SOUND.md). The drilling break now needs the rock to
      change, not just the rate (pushing the brake called one every time),
      and low flow is judged against the rate that cleans the hole the bit is
      in, capped at 90% of the pumps (it was a flat 300 gpm) (1.2.29.0)
- [x] Ready for itch.io (Kelbo picked "everything" from the itch review, 21
      Dec 2026): `npm run itch` makes the zip, cloud backup is Restore only
      there (the storage is shared with every itch game), and the pause
      card's Passport and Support Longlight links are hidden (docs/ITCH.md)
      (1.2.30.0)
- [x] A first tour that teaches (itch review, 21 Dec 2026): on the guided
      well only Shut in carries on past the first kick (tapping the card or
      another control used to let the tour finish without ever shutting
      in), SPP, ECD and WOB read Pump psi, Hole weight and Bit weight, and
      the alarm row and the Kill tab stay hidden until the toolpush brings
      them up (1.2.31.0)
- [x] A kick you feel (itch review, 21 Dec 2026): as a kick grows
      (`kickFeel`, the larger of the extra returns and the pit gain), a low
      rumble rises under the flowline hiss, the cab rumbles, the pit gauge
      shakes and the phone beats like a pulse, faster as it grows; shutting
      in jolts the cab, pushes the view down as the BOP slams and gives the
      phone one hard buzz. All of it stops once the well is shut in, and
      the shake follows the Cab shake switch and reduced motion (1.2.33.0)
- [x] Start screen (itch review, 21 Dec 2026): the flare burns beside the
      derrick behind the title (`flareBurn` in title.json, looks only), the
      shared row is Saves, Settings and Help (a new Help page: four steps
      and the keys, also in the pause menu), the studio name shows once in
      the foot instead of three times, and in landscape the derrick sits
      clear of the tagline (1.2.33.0)

## After 1.0: clearer time controls (1.2.34.0)

Kelbo (21 Dec 2026): "the fast, fast 4x and skip buttons also seem de-synced at times", "can we make the time controls clearer". The button said Fast while a warning sign, a crew warning, shut-in or a kill held the clock at played time. Kelbo picked mockup B (a three-way switch), "small tho, or fading? just not view obstructing".

- [x] Speed switch: 1×, 4× and Skip side by side in the window's bottom right, one lit; it fades back after 4 s untouched and comes up on a tap or keyboard focus (arrow keys move along it). When Fast or Skip is held at 1× the lit segment turns amber and the mode chip says why: "Held 1× · Shoe" (the lamp), "Kick signs", "Crew call", or the rig's own state in amber (shut in, a kill). `speedNow` and `slowingLamp` (clock.ts, alarms.ts) work it out from the same rules as the clock (1.2.34.0)

## After 1.0: crew and steam clean-up (done, 1.2.1.0)

Kelbo (20 Dec 2026, from a phone recording): clean up the crew's moves, and the shaker camera's steam looked janky.

- [x] Shaker camera steam: fades with the pumps instead of switching off and on at each connection, thins out close to the lens, and rises as smaller wisps off the screens
- [x] Crew: the walk and run clips no longer carry the body a metre forward and snap it back each loop (the floorhands' jumping; `stripDrift`), hands turn to face a new way instead of snapping, walk and run in step with how fast they go (slow steps on the ladder), no flash of the rest pose after a look about, and they keep up with the floor work on Fast and Skip

## After 1.0: crew voices and radio timing (1.2.25.0)

Kelbo (21 Dec 2026): the step from the drilling rate jump to the voiced "watch the pit" felt unnatural at times; give different crews some variety in their voices.

- [x] Radio timing: a recorded call keys the radio when its voice is ready, so the click and the words are never apart (the first time a line is said it has to download, which used to leave the click hanging on its own). A line that can't load gets the voiceless click and beeps. A more urgent call fades the one on air and keys up 0.3 s later instead of jump-cutting it. The drilling break, pit gain, flowing and gas pools load as soon as sound starts (audio.json `voice.warm`) (1.2.25.0)
- [x] Two more crews' voices: crews B and C say the same 117 crew lines in other voices. Sundog's own crew keeps the first voices; fleet crews (call-outs, sitting in) and newly hired crews speak as B or C, and a hand who replaces one who quit brings a new voice. Files on the studio's assets host (docs/VOICES.md) (1.2.25.0)

## After 1.0: super-deep wells (1.2.30.0)

Kelbo (21 Dec 2026): "do we have any super-deep wells yet? like in Kazakhstan". We didn't: the deepest was the legend Black Dune Deep at 20,000 ft. Helium wells come next; a northern region, geothermal and multilateral wells are parked.

- [x] Four super-deep Ossara wells, 21,500 to 24,200 ft (6,550 to 7,380 m), reputation 85, on the heavy rig: 330 to over 400 °F at TD, a liner over a 15.4 ppg ramp, sour gas in hard dolomite at the bottom, trips of about a day each way (`docs/rules/OSSARA.md`, section 11)
- [x] Pumping harder cools the bottom of the hole more (past 800 gpm), at the price of a higher ECD
- [x] Water-based mud left standing in a hole over 330 °F gels like Frostbank's cold mud: break circulation easy or use oil-based mud (save version 26)
- [x] The job board and plan screen say "Super-deep"; the plan says how hot the bottom is
- [x] Balance run: `docs/BALANCE-SUPERDEEP.md` (the careful bot breaks circulation easy after a long stop)

## After 1.0: helium wells (1.2.32.0)

Kelbo (21 Dec 2026): "yeah do helium too", after the super-deep wells, in an existing region.

- [x] Three Esker helium wells, 5,600 to 6,600 ft, reputation 30, 40 and 50, on the double, each with a helium and nitrogen sand at the bottom (`docs/rules/ESKER.md`, section 8)
- [x] The gas detector can't see helium: no kick gas, no creeping background, so the pits and a flow check on a break are the warning; the toolpush's briefing says so
- [x] Helium doesn't burn: no flare, and a blowout sprays and vents with no fire; rig repairs are 15% of the rig's price instead of 25% (still a loss)
- [x] The job board and plan screen say "Helium"; the well checker wants a gas zone and nothing sour. No save change
- [x] Balance bot probe: careful 12 of 12 handed over, greedy lost 1, beginner lost 2 (all on `esker-11`)

## Next milestones (plan v2)

**Foundation check:** Kelbo and one newcomer each play a whole tour on their own phones,
and the newcomer catches a kick by their second tour.

**Release**: 12, version 1.0.

## Decided since the plan

- Big files may go on assets.longlight.games, in `flarestack/` (Kelbo,
  18 Dec 2026). The page policy allows that folder; the voice packs still
  ship inside the game, and the region music streams from it (milestone 11).

## Open questions (Kelbo's calls)

- Kick's source code or a recording, to copy its exact formulas into the
  tests (and what standpipe pressure read on a connection)
- Name clash for a later Steam listing (a subtitle would help)

## Tutorial check (1.2.20.0)

Kelbo, 21 Dec 2026: "check the tutorial". The guided first tour, played end
to end as a new player on a 360 x 560 phone, a tall phone and the landscape
cab, after everything that changed since it was built:

- [x] The toolpush's briefing on the guided well no longer asks for the mud
      to be weighted up before the sand (`radio.briefingGuided`): a player
      who did as told never saw the kick, and the flow check, shut-in, kill
      and dead-well moments never came
- [x] The kill sheet moment says to open the choke halfway first, then
      bring the pumps up: pumps first with a shut choke spiked the casing
      past MAASP in seconds and set off "Losing returns"
- [x] The dead-well moment says to bring the pumps, rotary and weight back
      up (shutting in zeroes all three) and to tap Run casing at TD; the TD
      and casing point calls say "tap Run casing" too (the well waited at TD
      on the day rate for a player waiting for the crew to do it)
- [x] The kill rate call gives gpm as well as spm, since the pump fader
      reads gpm (1.2.20.0)
- [x] Three more teaching cards (Kelbo picked A to C of four, 21 Dec 2026),
      all text, no voice: at TD the toolpush stops the clock and rings Run
      casing (`td`, last in the guide's order); on a driller's method kill
      a card rings the Mud fader when the kick is out and the pits need
      weighting up (`weightUp`, outside the order like `brake`); and the
      career screen opens with a short "How the career works" card (jobs,
      Shop/Rigs/Crew, crew pace, spring breakup) until the player taps Got
      it (`flarestack.careerHelp.v1`, kept for the player, not the save)
      (1.2.27.0)


## Calmer crew on the rig floor (1.2.30.0)

Kelbo, 21 Dec 2026: make the crew's movement look much better, with less
movement overall, especially once the iron roughneck and pipe handler are
bought ("much less need for dudes flying across the floor").

- [x] Hands walk only the way they face: they turn on the spot first (the
      people step round), pick up speed and slow down onto their spot
      instead of starting and stopping dead or sliding sideways, and the
      walk clip keeps step with the crew's own eased speed
- [x] Fewer trips across the floor: the floorhands step up to the table as
      the stand is nearly drilled down (there before the slips go in), stay
      at the tong handles for the rest of a connection or trip once the
      tongs come in, and wait a few seconds before walking back. Over the
      same connection and trip they walk about 40% less
- [x] They work (the bent-over clip) only while the slips go in or come out
      and while on the tongs; otherwise they stand by and look about
- [x] With the iron roughneck the floorhand on its side stays back clear of
      its head and the other works the slips; with the pipe handler nobody
      works the table, and nobody steps up for the next connection either
- [x] The derrickhand eases in and out of the walk and the climb too

## After 1.0: louder where it counts (1.2.37.0)

- [x] The blowout roars and burns out loud, with the cab shaking through it; crew voices evened out; the diesel and pump carry on a phone's own speaker; repeated sounds vary (docs/SOUND.md, docs/VOICES.md; audit fixes L1, L8, L11, L13) (1.2.37.0)

## No casing on a flowing well, and the calendar turns the month (1.2.38.0)

From the sim audit of 21 Dec 2026 (Kelbo picked every finding), first batch.

- [x] The crew won't run casing, or hand over at TD, while the well flows or
      KICK is lit: the toolpush says to shut in first. A casing job waiting
      on weather offshore follows the same rule
- [x] The cab's calendar turns the month ("35 January" is gone), and the air
      temperature follows it
- [x] Water on its way up is saved in lots of 5 bbl of pumping instead of one
      entry a second, so a save code no longer balloons on a long water flow

## Release notes in files of their own (1.2.38.0)

- [x] A feature PR adds one note in `docs/next/` instead of editing `VERSION`,
      `news.json` and this file, so merging one no longer puts a conflict in
      the others. `npm run release` collects the notes and raises the version
      once (`docs/next/README.md`)

## Shutting in never skips a job, and kicks show on time after lost mud (1.2.38.0)

From the sim audit of 21 Dec 2026 (Kelbo picked every finding), second batch.

- [x] Shut in and Open up no longer skips a connection or a bit trip: the
      crew finishes the job it was on
- [x] The derrickhand zeroes the pit count once losses have healed, so KICK
      lights on the next kick at its usual gain, not after the old loss
- [x] The floorhand calls a well flowing back hard, so a rig without pit
      sensors hears about a big kick before the next pit reading
- [x] The hook load and the 3D cab follow a connection or trip over the time
      it really takes (pipe handler, crew pace, a hand down, breathing air)

## The rig floor stays in view, and offshore rigs lose the prairie (1.2.39.0)

Kelbo, 21 Dec 2026, from the audit's list: take the prairie off the offshore
rigs, keep the rig floor in view, a smart cab camera, small 3D flaws, shadows,
a landscape for each region, the blowout as a set piece, real offshore decks.

- [x] Offshore, the baked rig's lease (berm, road, poles, guy wires) is
      hidden and the pad is painted as steel deck with a handrail round the
      hull (`setSite` in `rigkit/kitRig.ts`, `site.ts`)
- [x] The seat's view never tilts so far that the floor leaves the window;
      it leans in at connections (not at Fast or Skip, or with reduced motion)
- [x] The shaker camera's picture is about half size until a KICK, GAS, H2S
      or LOSS lamp lights or the BOP closes, never sooner than the lamps
- [x] A thinner beam over the cab's glass, the name sign clear of the window
      post, fog that reaches the rig and the horizon, a softer desert mirage

## Half the first download, and full graphics comes back (1.2.39.0)

- [x] Rig models ship stepped and gzipped (`.glbz`), and the rigs share one textures folder: a first visit is about 4.0 MB, down from 8.4 MB
- [x] The start screen shows a still of a single rig (November to March) until the live one is ready; `node scripts/title-still.mjs` redraws it
- [x] Auto graphics treats a steady 30 fps as a limit, not a slow phone, and tries full quality again a day after dropping to Lite

## A career map, jobs with a twist, and a way out of Esker (1.2.40.0)

- [x] The job board shows the freshest well types first, never one type three
      wells running, and drops the types a rig has outgrown (`docs/CAREER.md`)
- [x] A loaned triple for one Coldspring well after seven wells handed over,
      then every third well until Sundog owns one
- [x] A career map on the Overview tab in place of Still to come
- [x] A leased semi for Storm Gate, the last legend ($6,000,000)
- [x] Jobs with a twist: rush, tight hole, weak rock nearby, no-kick bonus
- [x] Eerie moments on about one quiet well in six (`docs/SIM.md`)
- [x] Crew lines that follow the last well; the daily tour's time to beat and
      paint for days in a row (`docs/DAILY.md`)

## Bigger words, steadier gauges, steering gauges first (1.2.40.0)

- [x] No text in the style sheet is smaller than 12 px at normal text size, and the view tabs and alarm lamps have full 44 px taps
- [x] Rate, returns and pump pressure keep their last drilling reading through a connection (`src/ui/hold.ts`); their trend lines stay flat there. Pit, gas and hole weight are never held
- [x] Gauge pages follow the job (`gaugePages` in `src/ui/view.ts`); the computer cab shows all of them, and its trend panel spans ten minutes
- [x] The career screen's help is one line that opens on a tap

## The floorhand shouts when the well flows hard (1.2.40.0)

- [x] `radio.flowingHard` is voiced in all three casts (DOG-FLOOR-0020, -B, -C; 91 credits)

## Ossara's gravel lease, and frost to the window's edges (1.2.40.0)

- The heavy rig is rebaked (heavy-7fe9f8f3c8e56f07): no more bare ground showing through its pad. The frost pane is sized with the window frame, so leaning in to watch the crew no longer shrinks it.

## A landscape for each region, and a full-screen blowout (1.2.40.0)

- [x] A landscape for each region on land, built in code (`landscape.ts`,
      `landprops.ts`, `landscape.json`; docs/RIG.md, "The land round the lease")
- [x] Shadows under the crew, the floor's machines, the trucks and the top
      drive (`shadows.ts`)
- [x] The blowout as a set piece: full screen with a Skip, tall gas, fire and
      smoke, and an outside view once everyone is off
- [ ] Real offshore decks

## Clearer kills, lessons and plans (1.2.41.0)

From the play audit's list (Kelbo's picks, 21 Dec 2026).

- [x] Back to drilling: once a kick is killed, one tap opens up, puts the
      weight, rotary, pumps and brake back where they were at the shut in
      and shows the rig. An open choke on a flowing well no longer passes
      for a dead one (`gaugesDead`, tour.ts)
- [x] The kill console (`src/ui/killconsole.ts`): pressure against strokes
      with scales, the drillpipe's band to hold, both gauges' traces, the
      shoe's limit and the gas climbing the well. On a short phone it takes
      the gauges' room while the Kill tab is up
- [x] Shorter kills: through a kill the flow check button is Kill rate, then
      Stop pumps, then Shut choke (`killStep`, view.ts); 4× runs the pumping
      while the drillpipe is on schedule (`killOnSchedule`, tour.ts); the
      toolpush calls each drift once, not every few seconds
- [x] The first tour starts with nothing running and teaches the pumps,
      rotary and weight one card at a time with the clock running, then the
      kill in five steps (`src/game/guide.ts`, HANDS_ON). The kill sheet says
      drillpipe and casing in words, with the oilfield short names beside them
- [x] Slide button: on a horizontal well the casing button lights as Slide
      when the directional driller calls one; the crew takes the rotary to
      zero and hands it back after (`crewSliding`, tour.ts)
- [x] Plan screen: mud weights and depths on the chart, what to change when
      kick tolerance is low (`kickHelp`, plan.ts), and no No casing preset
      where the default plan has none
- [x] The first tour's report, and the lessons', offer the career first

## A crew that walks and works like people (1.2.41.0)

- [x] The crew's feet, hips and hands are worked out every frame instead of
  playing a recorded walk (`docs/RIG.md` "How they move"). Not yet checked on
  a real phone.

## Careless trips can kick, fairer casing prices and rig trades (1.2.41.0)

- [x] Sim audit: trips swab and surge (`trip.ts`, `trip.json`; Kelbo picked "Fair"). The plan's mud is safe at Steady and Careful if the forecast holds; Push, light mud or a dirty hole can pull in a kick. The plan screen, the toolpush and the mud logger warn. For a day after a kill the crew pumps the pipe out, so one trip can't kick over and over
- [x] Sim audit: contracts are priced on the operator's own casing plan. An extra string costs Sundog 15% of it on footage and turnkey, and the bonus on daywork
- [x] Sim audit: Careful crew jobs take 10% longer, not 25%, and the plan shows hours and money at the crew's pace
- [x] Sim audit: a rig can be traded down at any balance, and Sundog is paid the difference, so a career can't get stuck

## Fast drivers paid, a smarter Skip and warnings that help (1.2.41.0)

- [x] **Skip** no longer stops for a near miss, only for something the driller has to act on, and says what stopped it
- [x] **Job timers** count the same real time at any frame rate, so a slow phone no longer changes how long the kill and crew jobs take
- [x] **Early bonus:** a clean daywork well pays 60% of the hourly rate for each hour under par, and hours past par are paid at Sundog's cost with no markup; par is the operator's own plan, so an extra casing string never earns one (docs/ECONOMY.md)
- [x] **Starting mud:** the plan's first stepper shows the mud in the hole at spud, says what to weight up to, and warns when a lighter start can't hold the first rock that flows
- [x] **Warnings** name the fix, and are said once while they still hold instead of over and over

## The Frostbank legend bites a careless driller (1.2.41.0)

- [x] Sim audit: the Frostbank legend's frac pressures sit 30% closer to the pore pressure, so light mud on Push loses it and the plan's mud still gets it home

## Kill school (1.2.41.0)

- [x] Kill school (Kelbo's pick PD, 21 Dec 2026): five kicks from an easy oil
      kick to a deep gas one, each a small well of its own on a fixed seed
      (`src/data/tuning/school.json`, `src/game/school.ts`). Bronze for a dead
      well, silver for one with no write-up, gold inside the gold time. A run
      is never saved: the player's own tour waits and comes back. The best
      medal and time stay on the phone (`flarestack.school.v1`)

## A new bit after every casing job (1.2.41.0)

- [x] Sim audit: a casing job puts a new bit on, paid for and counted in par, with the kind picked per section (`plan.bits`, save version 29). Prices follow the operator's own bit, so a slower or dearer pick is Sundog's cost

## The Hole screen's pressure label no longer blinks (1.2.41.0)

- [x] Raised above the bit's label, the pressure label could touch the chips, hide, and come back every third frame; it now moves up only where it clears them
- [x] The Hole labels skip the reduced-motion rule's 0.01 ms transition, which drew them one frame behind

## Balance reports refresh every Sunday (1.2.41.0)

- [x] Sim audit: the balance bot plays all six reports on GitHub every Sunday morning (`balance.yml`, free on this public repo) and opens one PR when a number changed, so `docs/BALANCE*.md` can't go stale

## A working console in the cab (1.2.42.0)

- [x] The 3D cab's console rebuilt: brake lever, joystick, knobs, AUTO button and two monitors with the tour's own numbers (`docs/CAB.md`)
- [x] Portrait can look round too, by dragging the window; the view at rest is unchanged

## A camera that finds the action (1.2.42.0)

- [x] The shaker camera has five views, turns by itself and on a tap (`src/render/shakercam.ts`; Kelbo, 21 Dec 2026)

## The crew put their backs into it (1.2.42.0)

- [x] The crew's effort comes from how fast and how hard their tools move, and
  their feet keep off the floor's edges and rims (`docs/RIG.md` "How they
  move"). Free hands have small jobs of their own between connections. The
  derrickhand has a new way round the mast to the ladder. Not yet checked on a
  real phone.

## Engines that work for a living (1.2.42.0)

The gen sets answer the rig's real power draw (`src/render/engines.ts`, `docs/LEASE.md`). Presentation only.

## Kill mud that holds a barely flowing zone (1.2.42.0)

- [x] The kill sheet covers the rock when the drillpipe gauge reads next to nothing (balance run: one Frostbank well took 90 small kicks in a row at a casing point)
- [x] The balance bot shuts in and kills when casing is refused with the KICK lamp lit

## A top drive, block and drawworks that work like the real thing (1.2.42.0)

- [x] Hoisting and rotating gear rebuilt in the machine paint (`src/render/hoist.ts`, `hoistmotion.ts`): one draw call, driven by the block's height; the baked drawworks and crown sheaves are hidden (`rigkit/hide.ts`). Not yet seen on a real phone.

## A real iron roughneck (1.2.42.0)

- [x] The iron roughneck is modelled on the real pedestal machines, with a folding arm, hoses, jaws, spinner and torque wrench, and works in the real order. It can break a joint out as well.
- [x] New slips that open to take the pipe, hand tongs with jaws that close, and a rotary table with its split bushing. A rig with the roughneck puts its hand tongs away. No change to pay, timing or risk.

## A lighter iron roughneck (1.2.42.0)

- [x] The iron roughneck is drawn with a fifth fewer triangles (about 5,500) and looks the same, so rigs with every upgrade stay closer to the phone budget.

## A loader working the lease, and proper crew trucks (1.2.42.0)

`src/render/loader.ts` and the trucks in `src/render/lease.ts` (`docs/LEASE.md`). Presentation only.

## One worn-paint material for every machine (1.2.42.0)

- [x] One shared material for the machines the game builds (`src/render/machine.ts`): worn paint, bare steel at the edges, grease, rust and snow, in the baked rig's colours and the player's paint. The machines move onto it one by one.

## Real decks on the offshore rigs (1.2.42.0)

- Offshore rigs have a kit style of their own (offshore, tools/blender/rigkit/afloat.py), so the lease is no longer hidden and repainted at sea.

## The rig draws only what's in the window (1.2.42.0)

- [x] The baked rig skips its triangles outside the window (`src/render/rigkit/inview.ts`): 23,000 to 33,000 fewer on every rig on Lite, same picture, same draw calls. Makes room for the new machines. Not yet timed on a real phone.

## Mud and well control gear that moves (1.2.42.0)

- [x] Moving shaker, mud hose, pumps, pits, separator, BOP stack, closing unit and choke manifold (`src/render/gear/`)

## The biggest sim file, split in five (1.2.42.0)

- [x] Sim audit finding 14: `src/sim/tour.ts` went from about 3,000 lines to 2,300. Directional wells, kicks and kills, the crew's warnings and the timed jobs moved word for word to `pathtour.ts`, `killtour.ts`, `crewcalls.ts` and `jobs.ts`. Nothing plays differently: 16 wells came out identical before and after

## Fishing leaves the hole open, and trapped pressure is called right (1.2.42.0)

- [x] A fish or a sidetrack clears tight salt, cuttings and swelling (balance run: one Ossara legend well stuck 14 times on one trip and lost $8.1M)
- [x] Trapped pressure is judged against the open rock that can flow, not the shale at the bit (balance run: one Grey Banks well circulated six extra times, 55 rig hours)

## Every rock has a sweet spot (1.2.42.0)

- [x] **Sweet spot:** each rock has one best weight and one best rotary speed (soft rock light and fast, hard rock heavy and slow). Drilling is quickest just under the edge; past it the rate drops and the bit wears faster (docs/SIM.md, "The sweet spot")
- [x] The Rate line, a rattle, a cab shake and two tips from the toolpush help the driller find it again in each new rock
- [x] The first tour's Rate card teaches it; the weight and rotary the cards ask for stay clear of the chatter
- [x] Par time counts it, and the balance bot's careful driver eases back at the edge

## Casing after a kill (1.2.43.0)

- [x] A dead well reads dead when only the drillpipe shows pressure from heavier mud outside it, and waiting on weather no longer outlasts the pump-out after a kill (balance run: a Grey Banks legend kicked five times in a row on its casing job)

## The PR check draws the heaviest views on Lite (1.2.43.0)

- The PR check now opens the heavy rig with every upgrade (`?scene=fitted`) and a trip by hand (`?scene=handTrip`) with the phone on its side, on Lite, and fails over 150k triangles or 150 draw calls. With every new machine in they read about 138k.

## Photo mode lighter on phones (1.2.43.0)

- [x] The mud and well control gear is only drawn where the rig floor doesn't hide it (`src/render/gear/hidden.ts`)

## Tidier footwork and hands when the crew walks pipe (1.2.43.0)

- [x] Walking pipe by hand: no jump as the hands change from slips to pipe, hands pass in front of the body, no crossed feet, and the derrickhand keeps clear of the ramp's rail (docs/RIG.md)

## The crew moves pipe by hand in the real order (1.2.43.0)

- [x] Trips, connections and casing by hand in their real order on every rig: elevators, tongs, a hand on the pin and the derrickhand's rope (docs/RIG.md)

## The pipe handler works like a real one (1.2.43.0)

- [x] The pipe handler in 3D rebuilt in worn paint: racker, fingers, catwalk machine and one shared pipe model, with every trip, connection and casing run in its real order (docs/RIG.md)

## A mud hose that hangs in a round loop (1.2.43.0)

- The mud hose bends every 0.27 m instead of 0.55 m, so its loop looks round next to the top drive. Same triangles, no extra draw call.

## The floorhand walks round the pipe in the table (1.2.43.0)

- [x] The floorhand keeps clear of the pipe in the slips on trips and casing by hand (docs/RIG.md)

## A leaderboard for the daily tour (1.2.44.0)

- [x] Daily tour leaderboard: typed names, first finish counts, scores finished offline go up later (docs/DAILY.md)

## A fairer Frostbank legend (1.2.44.0)

- [x] The Frostbank legend's window is 20% narrower than the ordinary rock instead of 30% (balance run, 16 seeds a driver: careful, steady and skilled get home 12 or 13 times in 16, up from 6 or 7; reckless 5, up from 0)

## The rigs' steel makes way for the pipe (1.2.45.0)

- All five rigs are rebaked: no girts across the V-door face below the board, the ladder cage the right way round, a plank for the derrickhand, and no fixed drawworks or crown sheaves (the game builds moving ones). Racked pipe and the offshore deck are lighter for phones.

## Rig move day (1.2.45.0)

- [x] Rig move day (`docs/MOVE.md`): a skippable 3D scene as a career well spuds, by road, on foot across a pad, or under tow; whole the first time a rig works in a region, about ten seconds after that

## Continue takes a breath, and the Daily button knows today (1.2.46.0)

- [x] Continue (and a daily part-way through) opens on "Where you left off": the well, the hole so far and the last radio call, with the gauges covered and the clock held
- [x] The pause card shows the hole so far and the last radio call too
- [x] The start screen's Daily tour line says today's score and streak, or that a run is waiting, and rolls over at midnight; yesterday's daily left open makes way for today's

## Crew warnings beat tips (1.2.46.0)

- [x] The radio strip shows a crew warning for its first 12 seconds, over any toolpush tip or routine call, and danger for as long as it is the newest call; the tip comes back after
- [x] The radio log shows the cab clock beside each call
- [x] Mute on the pause card and the Sound tab, kept in settings; moving a slider unmutes

## Rig move day waits for the rig to load (1.2.46.0)

- [x] A rig pack still loading at Spud is waited for on black, up to 20 s, with Skip; before, the scene was left out

## Past wells, and saves an iPhone won't clear (1.2.46.0)

- [x] Past wells on the career Overview: the latest 40 with outcome, contract, profit, reputation, clean kills and incidents, and the career's totals
- [x] In a browser on an iPhone or iPad (which clears a site's storage after 7 days of browsing without a visit), the Saves page explains the Home Screen way and the backup reminder comes after 5 days, not 14
- [x] A cloud copy counts as a backup, so the reminder stays away while Cloud backup is working

## The well plan stays in reach (1.2.46.0)

- [x] The plan screen scrolls inside its card with Spud fixed at the foot, and opens to two columns on a phone held sideways
- [x] The Mud fader marks the plan's mud for the section being drilled (not while shut in, or once a kick needed heavier mud), and the Mud gauge's line says it
- [x] A Well plan page on the pause card: each section's mud and kick tolerance, where you are, the casing point and the numbers at par

## The title menu fits a small phone held sideways (1.2.46.0)

- On a sideways screen about 360 px high the title's buttons show their name on one line, three across; taller screens are unchanged.

## No dead ends between wells (1.2.46.0)

- [x] "Put this job back" on the well plan before spud: the board comes out the same, an unstarted pad is off again and a leased rig's rent comes back
- [x] The New tour page says why a career well can't be started over, and where its button goes on a daily, at Kill school and after a career well
- [x] The end-of-well button names where it leads, and a career well goes straight to the Jobs tab
- [x] A Leaderboard button on a daily tour's report; the Daily tour page redraws itself on a new result or a new day

## Leftovers cleared out (1.2.47.0)

- [x] The first 3D rig (`?rig=v1`, replaced on 19 Dec 2026) is gone, with its pack, its loader, its Blender script and the simpler floor work only it used. The baking steps the rig kit shares are in `tools/blender/lightmap.py`
- [x] Unused functions, strings, styles and tuning numbers are out, and small helpers that had copies are shared

## Faster first load, lighter frames (1.2.47.0)

- [x] The notes inside `src/data/*.json` ("about" entries) are left out of the built game (`dropDataNotes` in vite.config.ts): the code is about 65 kB smaller to download, 10%
- [x] The machines' shared material has a twin for each kind of mesh (`src/render/machine.ts`), so three.js no longer sets it up again several times a frame, and the gauges' trend lines reuse their spacing

## Rig move day has machine sounds (1.2.47.0)

- [x] Rig move day plays machine sounds in step with the picture, on the Machinery slider (`src/audio/movesounds.ts`), from recordings the rig already had

## Saves that won't open no longer stop the game (1.2.47.0)

- [x] Every loaded save gets a trial run on a copy first (`src/ui/trial.ts`); one that throws is refused, and numbers no well could have are refused before that
- [x] A stored save this version can't read is put aside, never written over, and comes back when an update can open it (`src/game/save/aside.ts`)
- [x] A daily result with a date that isn't a real day is dropped (it froze the start), and the leaderboard caps what it draws

## The Hole screen follows a horizontal well (1.2.48.0)

- [x] The Hole view keeps the bit at one height all the way to TD and below the planned depth (`holeViewTopFt` in `src/ui/window.ts`); it used to stop 1,500 ft above the planned bottom
- [x] On a directional well the rock column is a side view: the hole as drilled, a tick at each survey, the target layer and the rock's dip (`holeSection`, `sectionTilt`)

## One answer on mud weight after a bad kill (1.2.48.0)

- [x] Losing mud while a kick needs its weight: the radio and the losses tip say ease the pumps, never cut the weight (`kickNeedsMud` in `src/sim/killtour.ts`)

## Rig move day has its own recordings (1.2.48.0)

- [x] Seven recordings made for rig move day (`public/packs/move/`) in place of the sounds the game was making itself

## Start this well over (1.2.49.0)

- [x] The pause card's **Start this well over** restarts the well in progress on the same seed, kit and crew (`startOver` in `src/game/session.ts`). A career well stays the paid one and the career isn't touched; a call-out starts from when it came in. Not on the daily tour, at Kill school, or once a well is handed over or lost

## The first career wells keep the plain names (1.2.50.0)

- [x] A Relief driller's gauges read Pump psi, Hole weight and Bit weight, as on the guided tour; SPP, ECD and WOB come with the Driller rank (playtest, 25 Dec 2026). A new well opens on the rig when the last one ended on the Kill tab, and the start screen says "1 well"

## One order at a time in a kill (1.2.50.0)

- [x] Kill advice agrees with itself (playtest, 25 Dec 2026): the line under the gauges says "still settling, leave the choke" while the pumps come up (it said close it, and doing so broke the shoe), the strip drops "open the choke" once the drillpipe is back on schedule, the kill mud is the sheet's number everywhere, and nobody asks for pump rate while the pumps come off to weight up or a kick is flowing open. Words and timing only; no recorded line changed.

## The report says what went wrong (1.2.50.0)

- [x] The end-of-well report opens on what went wrong (playtest, 25 Dec 2026): opened up live, never shut in, past what the shoe can take, or shut in late, each with what to do next time (`whyLine`, `src/ui/report.ts`)
- [x] A kick's peak casing pressure is judged against the shoe's limit at that moment, not against the lowest limit later in the kill: heavier mud lowers the limit, so a kill that never went past it could be written up

## The backup reminder waits for a few wells (1.2.51.0)

- [x] The backup reminder waits for three career wells handed over (`reminderWells`), not an hour into any tour, and says "No backup yet" when there has never been one

## The next step in reach on the well report (1.2.52.0)

- [x] The well report scrolls inside its card and the button to go on (Start your career, Drill another, Pick the
  next job) stands still under it, about two screens nearer on a phone. What went wrong stays at the top. Taps in the
  report's first 0.7 s are ignored, so a tap meant for the cab can't close it unread.

## The checks leave the assets host alone (1.2.53.0)

- [x] The layout and 3D window checks no longer load music or voices from the assets host. One layout run was downloading the music 308 times (about 400 MB)

## Downhole tools and an earlier kick warning (1.2.53.0)

- [x] Hybrid bit on the plan screen, for the whole well or one section: $45k, half the wear, no bounce, a little slower in soft rock
- [x] Rotary steerable on horizontal wells: steers itself at 60 rpm or more, rented by Sundog ($30k and $3 a foot), $300k if a sidetrack leaves it behind
- [x] Return flow sensor in the shop ($95k and $2k a day): KICK amber and a radio call after a minute of extra returns; managed pressure drilling has one built in
- [x] Save version 30

## The double gets Fireweed's shallow pads (1.2.54.0)

- [x] Three shallow Fireweed pad templates for the double (`fireweed-09` to
      `11`, reputation 40, 46 and 54): the rig could reach 12,000 ft but had
      nothing past 6,600 (docs/rules/FIREWEED.md section 11). Rig prices
      unchanged
- [x] The shop's rig cards count each rig's own wells by region

## The drillship in 3D (1.2.55.0)

- [x] The drillship's own 3D look: a 226 m ship baked in Blender (the
      drillship style, `docs/RIG.md`), her hull drawn by the game from the same
      outline, and a rig move under her own power (`docs/MOVE.md`).

## Hold a drillship over the well (1.2.55.0)

- [x] The drillship's rules (GREYBANKS.md section 12, save 32): thrusters that
      share the engines with the drilling, blackouts, squalls and drive-offs,
      the watch circle, and an emergency disconnect that is clean in time and
      cuts the pipe when late. Four ultra-deep wells, greybanks-10 to 13.

## A drillship for ultra-deep water (1.2.55.0)

- [x] The drillship is in the shop from Rig manager at $28M and $500k a day,
      and her wells open at reputation 88 to 94. Settled by the balance bot on
      40 careful wells: none lost, $3.6M a well, so she pays back in about 8.
      Trouble comes 1 to 2 times a well, and the pipe was cut once

## No accidental zoom or magnifier on iPhone (1.2.56.0)

- [x] iPhone touch fixes (Kelbo, 25 Dec 2026): no double-tap zoom, no
      magnifier on a tap then a hold, no page bounce. Pinch zoom, text boxes
      and copying are unchanged

## The report says what to beat and what's next (1.3.0.0)

- [x] Under the report's profit (careerview.ts aheadLines), read from the career log, so old careers have it at once and the save doesn't change. Fleet wells, lost wells and practice runs don't set a best

## The career screen at a glance (1.3.0.0)

- [x] Career: fixed header (Back, rank, date, money, tabs) and foot (Choose the next job); only the tab scrolls
- [x] The record as tiles: reputation with the next rank's mark, next-rank progress, safety counts
- [x] Shop lists what's for sale first, then what's already on the rig
- [x] Two-column career tabs on a computer and a phone on its side

## Switches, buttons and lists that look like what they do (1.3.0.0)

- [x] On/off settings are switches; action buttons, pick-one lists and typing boxes each have one look
- [x] The chosen view shows on the digital screens too (it didn't before)
- [x] Kill school opens without the pause card showing behind it, with the same Back arrow and Escape as every page

## The connection chips fit at big text (1.3.0.0)

- [x] Hole view at big text: the clock, Crew clock and mode chips wrap, and Pore and Frac give way to them. `?scene=connection` opens that moment, and the layout check looks at it at every size.

## A Controls tab: your own keys, gamepad menus and two taps instead of a hold (1.3.0.0)

- [x] Settings, Controls: every key can be changed (`src/ui/keys.ts`), with Gloves mode and Weight in the cab moved there; the key caps on the cab follow
- [x] Two taps instead of a hold, for anyone who finds holding hard
- [x] A gamepad moves around the start screen, pause card, plan, career and reports (`src/ui/padmenu.ts`), and a lost one pauses the tour
- [x] Esc goes back from every card that has a Back or Close, and opens the pause card on the plan screen
- [x] Full screen where the browser has it, on the Display tab and a key
- [x] Enter and Space press Flow check and Casing when they have the focus

## The first tour shows where to put each lever (1.3.0.0)

- [x] Hands-on guide steps and kill mud put the dashed line on their fader (guide.ts guideAim, view.ts mudAim). The weight-up card stays until the mud is set right: a tenth of a ppg short, the second circulation never started and nobody said why (play test, 1 Jan 2027)
- [x] Run casing is lit at TD and at a casing point; kill mud level with the pore pressure reads amber, not red

## The toolpush says close enough when it's only close (1.3.0.0)

- [x] The first kill's 4× card has two wordings (Kelbo, 26 Dec 2026): "Right on the line" within 15 psi of the target (`onLinePsi`, guide.json), "Close enough, keep it there" for the rest of the 50 psi allowance. Words only: the allowance, the clock and the grades are the same

## Small fixes to the Kill view, credits and report (1.3.0.0)

- [x] Every button plays the faders' soft click, on the Alarms slider like the panel's other sounds
- [x] Kill view: an empty state in the middle of the glass
- [x] Credits: one line a maker, and ElevenLabs sound effects counted apart from music
- [x] Report side by side: even column tops and a proper gap; the weight dial's needle passes behind its name

## Always know how far to TD and how you're doing against par (1.3.0.0)

- [x] Small lines under the three readouts on a tall phone (view.ts depthNote, rateNote, paceNote), and a line under Depth that fills on the way to TD. Pace reads par's own drilling curve (report.ts paceHours), so it ends where the report's "over par" does. None on the guided tour or a call-out

## The pause card fits, and menus open up sideways (1.3.0.0)

- [x] Pause card: depth bar, one line on the chosen pace, menu pages as tiles two to a row
- [x] The last radio call moves under the menu (it stays over Resume when you come back to the game)
- [x] Phone on its side: pause card in two columns, Settings tabs down the left, New tour and Saves two to a row

## Safer saves, fairer money, no surprises on the panel (1.3.0.0)

- [x] Saves: every rig kit loads (the Arctic rig's was refused), a career counts as progress, and Saves can bring back a tour put aside
- [x] Saves: backups and copied codes made during a daily tour or a Kill school run hold the player's own tour; a full phone no longer loses it
- [x] Saves: a tab that is behind loads the newer save from the start screen, the career screen and a well report
- [x] Cloud backup: looks before it sends, asks when the copy is another phone's, and goes up between wells too
- [x] Restores list each career's wells and money, for the copy and for this phone
- [x] Career: a wait shows and charges its full price, a day's move bills the same as any day, and one offer can't be drilled twice
- [x] Report: weather hours and heavy operator mud count against the operator's par the way they are explained
- [x] Cab: turning the phone keeps the weight on bit, a reload in the first kill no longer starts the levers at nothing, and the first tour keeps its cards after a flow check
- [x] Kill screen: the chart fits a horizontal well, and the open sheet stays above the action buttons
- [x] Phone: a double tap can't buy or hire, cards keep clear of the notch, gloves mode keeps the action buttons in reach
- [x] Lessons and radio: a lesson opens with its own line, and every radio number has its unit
- [x] Speed: old screens and old 3D views are let go, and a first visit downloads the code once

## Sound comes back after a phone call (1.3.0.0)

- [x] Sound: an iPhone's interrupted sound (a call, Siri, an alarm) starts again at the next tap or frame; it used to stay silent until a reload
- [x] Settings, Sound: Play in silent mode, shown only on an iPhone or iPad whose Safari allows it. Off by default
- [x] A start that fails, a start that takes over 12 seconds and a run of broken frames each say what to do (`src/ui/trouble.ts`)

## A Text size setting (1.3.0.0)

- [x] Text size (Settings, Display), on top of the browser's own: the Home Screen app on an iPhone had no way to make the words bigger (`setTextSize` in `src/ui/layout.ts`)

## Two phones saving at once never replace each other's cloud copy (1.3.0.0)

- [x] Cloud backup: each copy says which one it means to replace, so one that landed seconds earlier from another phone is never lost (Kelbo, 26 Dec 2026)

## A kick feels urgent, and the good moments feel good (1.3.0.0)

- [x] Shut in is filled only while there's a kick to shut in (view.ts `alarm`), and the strip holds the crew's shut-in calls over newer chatter. Moments are worked out by src/game/moments.ts and stamped by src/ui/momentstamp.ts; a write-up gets none
- [x] On a phone held sideways the guide's ring round a fader no longer slips behind the buttons (style.css `.fader[data-guide]`)

## A clear view of a blowout (1.3.1.0)

- [x] The red glow and the pulsing Shut in button stop once a well is lost (view.ts `alarm`), so the blowout scene has the window to itself

## Easier to read, quicker to open (1.3.1.0)

- [x] Checked text size, contrast, colour-blind safety, reduced motion and one-handed reach at 360 to 390 px wide. Fixed: gauge names, small red words on a card (`--danger-text`), greyed-out controls, the gauge page dots, the Credits link, the kill chart's numbers, and the clock on a 360 by 560 screen.
- [x] The 3D engine no longer loads before the start screen: `atSea` and `siteOf` moved to `src/render/siteKind.ts`, so the sound code stops pulling three.js in. The start script went from 1.12 MB to 0.83 MB, and the size check now holds it under 0.95 MB.
- [x] The cab glass's frost picture is drawn the first time it frosts, not for every rig.

## A save with impossible well numbers is refused (1.3.1.0)

- [x] Saves: a save whose sea, clock, depths or mud weight no well could have is refused as soon as it is read
