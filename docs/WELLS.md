# Wells: templates, the generator and the checker

Plan v2's well content pipeline: wells are data, checked like code.

1. **Schema.** `WellSpec` in `src/sim/data.ts`: rock layers with forecast pore
   and fracture pressure, permeability, the fluid each holds and any hazard
   (`shallowWater`, see `docs/rules/ESKER.md`); the region, rig, operator and
   lease; the surface shoe and casing points; the flagged possible
   transition zone; the contracts on offer; the start date.
2. **Templates.** `src/data/templates/<region>/*.json`, about eight a region.
   A template is a well with a `vary` block and casing written as "above
   layer n". `generateWell(template, seed)` (`src/sim/templates.ts`) scales
   every depth by one factor, nudges each layer boundary and each layer's
   pressures, and picks the month, day and lease. The same seed always gives
   the same well. The save keeps the generated well, so changing a template
   never changes a well in progress.
3. **Checker.** `src/sim/wellcheck.ts`, limits in
   `src/data/tuning/wells.json`: layers from the surface, touching, past TD;
   the mud window open by 0.5 ppg plus the region's band each side; the shoe
   and casing points out of permeable rock; the starting mud and the
   default plan's mud drillable; TD inside the region's range and the rig's
   reach; operators from `docs/NAMES.md` only. Every hand-made well, every
   template and 50 wells from each template are checked in the PR check
   (`tests/wells/wells.test.ts`; `npm run wells` runs just that).
   Coldspring adds two checks: a sour layer must be a permeable gas layer
   (`sour` 0.1 to 5 ppm a gas unit), `hard` stays 1 to 2, and, because its
   regions.json entry has `sectionCheck`, every casing section must survive
   the worst seed: the shoe at its weakest (forecast less the ±0.5 ppg band
   and the worst poor cement job, 1.0 ppg) and every open rock below it
   must still hold mud for the worst true pore under it (forecast plus the
   band, plus the biggest transition rise, 1.5 ppg, for rock below a flagged
   band), with 0.3 ppg to spare for the kill. That is why `coldspring-03` to
   `coldspring-08` set their intermediate casing in a tight anhydrite.
4. **Proof by bot**: the target is that the careful driver finishes every
   template over 50 seeds with no blowout. `npm run balance` reports it region
   by region (`BALANCE_REGION`; Fireweed has no run of its own yet); the PR
   check plays only a short smoke run.

## The Esker Plains templates

| Id | Operator | Rig | TD (ft) | What it teaches |
| --- | --- | --- | --- | --- |
| esker-01 | Gullwing | single | 2,400 | shallow water under the shoe, an easy oil sand |
| esker-02 | Red Coulee | single | 3,500 | a gas sand that wants a weight-up |
| esker-03 | Gullwing | single | 4,200 | hard anhydrite and dolomite: bit choice |
| esker-04 | Copperline | single | 5,000 | intermediate casing, a possible transition zone, deep gas |
| esker-05 | Red Coulee | single | 5,600 | a depleted sand that breaks down under heavy mud (summer) |
| esker-06 | Gullwing | double | 6,500 | deep oil: shallow water, hard rock, casing above deep gas |
| esker-07 | Copperline | double | 6,600 | two casing strings, a transition zone, winter only |
| esker-08 | Red Coulee | single | 3,000 | two shallow water sands under a shallow shoe, winter |
| esker-09 | Copperline | single | 5,600 | helium: no gas reading, no flare, watch the pits (reputation 30) |
| esker-10 | Gullwing | double | 6,400 | helium under an oil sand (reputation 40) |
| esker-11 | Copperline | double | 6,600 | helium in the heaviest sand, a transition flagged above it (reputation 50) |

## The Coldspring Foothills templates

All on the triple, with the shared foothills column above 7,600 ft (a
shallow water sand, coal, a sweet gas sand, the Mississippian limestone) and
from `coldspring-03` on the intermediate casing in an anhydrite. `sour` and `hard` are drawn per
seed from the ranges in each template (after everything else, so Esker
seeds still make the same wells). Rules: `docs/rules/COLDSPRING.md`.

| Id | Operator | TD (ft) | Needs rep | What it teaches |
| --- | --- | --- | --- | --- |
| coldspring-01 | Copperline | 10,800 | 40 | a mildly sour limestone, normal pressure: the H2S lamp and Treat mud |
| coldspring-02 | Red Coulee | 11,500 | 42 | a hard, sour dolomite: bit choice |
| coldspring-03 | Gullwing | 12,200 | 48 | a flagged transition zone over sour dolomite gas |
| coldspring-04 | Copperline | 12,800 | 52 | two sour zones, one each side of the casing: scavenger running out |
| coldspring-05 | Red Coulee | 13,500 | 56 | a transition into 13.6 ppg sour gas: the 10k BOP |
| coldspring-06 | Copperline | 14,200 | 60 | sweet but 14.5 ppg under the hardest rock: tricone, mud weight, kill sheet |
| coldspring-07 | Gullwing | 14,800 | 64 | the sourest gas (2 to 4 ppm a unit): treat before the zone |
| coldspring-08 | Copperline | 15,200 | 70 | two casing strings over a transition and deep 14.4 ppg gas, winter only |

## The Fireweed Basin templates

All horizontals, `fireweed-01` to `08` on the triple and `09` to `11` on the
double: a vertical hole to the kickoff, an 8° per
100 ft curve, then a lateral along one target shale (`target: true`, the
only layer on the well that flows from shale). The intermediate casing goes
above the limestone over the target; the generator draws the lateral length
last (so other seeds still make the same wells), then sets the kickoff to
land on the target's centre line and TD to the end of the lateral. The
checker adds: a target only on a directional well, exactly one, a gas
layer 20 to 80 ft thick, the landing inside it, the build rate 4 to 12° per
100 ft, the lateral inside the region's range, TD where the path ends; and
every depth check (region depth, layers, transition band, casing sections)
goes by TVD. Rules: `docs/rules/FIREWEED.md`.

| Id | Operator | TD (ft, along the hole) | Lateral (ft) | Target TVD, thickness, pore | Needs rep | What it teaches |
| --- | --- | --- | --- | --- | --- | --- |
| fireweed-01 | Copperline | 12,310 | 4,000 to 5,000 | 6,900 ft, 60 ft, 10.2 ppg | 45 | the DD's calls and sliding, summer, normal pressure |
| fireweed-02 | Red Coulee | 14,110 | 5,000 to 6,500 | 7,200 ft, 50 ft, 10.8 ppg | 48 | the bread-and-butter well: drag starts to tell near TD |
| fireweed-03 | Copperline | 15,410 | 6,000 to 7,500 | 7,500 ft, 40 ft, 11.2 ppg | 52 | a flagged transition over the target in the curve |
| fireweed-04 | Red Coulee | 14,410 | 5,000 to 7,000 | 7,000 ft, 50 ft, 10.6 ppg | 50 | winter, shallow water under the surface shoe |
| fireweed-05 | Red Coulee | 16,710 | 7,000 to 8,500 | 7,800 ft, 40 ft, 11.4 ppg | 56 | hard limestone above the curve: bit wear; turnkey on offer |
| fireweed-06 | Copperline | 18,410 | 8,000 to 10,000 | 8,000 ft, 36 ft, 11.6 ppg | 60 | the long lateral: weight transfer, cleaning, the triple's reach |
| fireweed-07 | Red Coulee | 16,610 | 6,000 to 8,000 | 8,200 ft, 30 ft, 12.4 ppg | 65 | a thin, hot zone under a transition: every slide counts |
| fireweed-08 | Copperline | 18,010 | 9,000 to 10,000 | 7,600 ft, 44 ft, 11.0 ppg | 70 | footage or turnkey only, for the best crews |
| fireweed-09 | Copperline | 8,710 | 3,000 to 4,000 | 4,300 ft, 60 ft, 10.0 ppg | 40 | the double's first pad: a gentle curve and a short lateral |
| fireweed-10 | Red Coulee | 10,210 | 4,000 to 5,000 | 4,800 ft, 50 ft, 10.4 ppg | 46 | shallow water, then shallow gas: two casing strings |
| fireweed-11 | Copperline | 11,510 | 5,000 to 5,800 | 5,300 ft, 44 ft, 10.8 ppg | 54 | the double's reach: a flagged transition in the curve, hard limestone |

The last three are in the list first (`TEMPLATES` in `src/sim/templates.ts`),
as the region's easiest. TD in the table is the template's own; each seed scales depths by up to 3%
and draws its own lateral, so TD moves with it.

## The Ossara Dunes templates

Deep vertical wells on the heavy desert rig for Ossara National Oil. Each
has normal pressure down to a weak limestone over the salt, a salt 2,000 to
4,500 ft thick, an anhydrite under it where the intermediate casing goes
(`casingAboveLayer` points at the layer below the anhydrite, so the shoe
lands just under the salt's base), then a ramp into 14 to 15 ppg shale and
gas zones under it. Where the offsets flag a possible transition zone, the
deep zones are forecast lighter (14.3 ppg) so the worst seed still kills.
Some run hotter or cooler than the region (`tempGradientPer100Ft`). Rules:
`docs/rules/OSSARA.md`.

| Id | TD (ft) | Salt (ft) | Gradient (° per 100 ft) | Deepest pay | Needs rep | What it teaches |
| --- | --- | --- | --- | --- | --- | --- |
| ossara-01 | 15,600 | 5,000 to 7,000 | 1.1 | 15.2 ppg gas sand | 60 | the salt and the ramp under it, gently |
| ossara-02 | 16,500 | 5,500 to 8,000 | 1.2 | 15.4 ppg gas limestone | 62 | two pays under a long pressured shale |
| ossara-03 | 17,000 | 6,000 to 9,000 | 1.2 | 14.3 ppg sand, transition flagged | 64 | the pressure under the salt as a surprise |
| ossara-04 | 17,500 | 4,500 to 8,500 | 1.15 | 15.4 ppg gas dolomite | 66 | the thick salt: washout, and why oil-based mud |
| ossara-05 | 18,000 | 6,000 to 8,500 | 1.4 | 15.5 ppg gas limestone | 68 | heat: long trips and the MWD |
| ossara-06 | 18,500 | 5,000 to 8,000 | 1.2 | 14.4 ppg sand, transition flagged | 70 | the narrow window |
| ossara-07 | 18,900 | 6,500 to 9,500 | 1.25 | 15.5 ppg gas dolomite | 72 | deep and warm, two gas zones |
| ossara-08 | 19,400 | 7,000 to 10,500 | 1.4 | 14.4 ppg sand, transition flagged | 75 | the deepest and hottest: the high-temperature MWD |
| ossara-09 | 21,500 | 7,000 to 10,500 | 1.3 | 15.8 ppg sour gas dolomite, under a liner | 85 | super-deep, gently: long trips, a liner, sour gas at the bottom |
| ossara-10 | 22,500 | 7,200 to 11,000 | 1.4 | 15.8 ppg sour dolomite, transition flagged above | 85 | hot enough that water-based mud gels on a trip |
| ossara-11 | 23,500 | 7,000 to 11,500 | 1.45 | 15.8 ppg sour dolomite | 85 | pump harder to cool, and watch the ECD |
| ossara-12 | 24,200 | 7,400 to 11,600 | 1.5 | 15.8 ppg sourest dolomite | 85 | the deepest well Sundog drills, over 400 °F |

The last four are **super-deep** (TD 21,000 ft or deeper, `wells.json`
`superDeepFt`; `docs/rules/OSSARA.md`, section 11): two casing strings below
the surface shoe (under the salt, then a liner over the 15.4 ppg ramp), and
they vary their depth only ±1.2% so the deepest seed stays inside the heavy
rig's 25,000 ft.

## The Relief driller's lesson wells

Plan v2, Teaching and assists: after the guided first tour, three short
Esker wells each teach one thing, with the toolpush on the radio
(`src/game/tips.ts`). They are hand-made `WellSpec`s with a `tutorial` block
(the lesson, and a part-worn bit or a dirty hole to start on); where the
faders start is in `src/data/tuning/tutorial.json`. Next well walks a new
player through them in order, then on to the practice well.

| Id | Lesson | How it bites |
| --- | --- | --- |
| cleanHole | hole cleaning and the pumps | starts with a cuttings bed (Drag red) and the pumps at 180 gpm, too slow to drill |
| bitTrip | bit wear and trips | the bit starts at 40% life and light weight on bit makes the PDC bounce on dolomite |
| losses | losses | 10.2 ppg mud from the last job breaks a vuggy dolomite at 10.0; the checker lets this one well start over the weakest rock |

The toolpush's tips fade as the player answers them: in full with a ring on
the control the first time, a short line the next, then nothing. A sign left
unanswered brings the tip back a step. What the player knows is kept in
`localStorage` (`flarestack.tips.v1`), not in the save.
