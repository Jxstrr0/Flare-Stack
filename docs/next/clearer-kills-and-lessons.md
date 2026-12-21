# clearer kills, lessons and plans

## What's new

- The Kill screen is a console: pressures traced as you pump, one-tap Kill rate, 4× while you hold the line, and one tap back to drilling.
- The first tour hands you the pumps, rotary and weight one at a time, then the kill one step at a time.
- Horizontal wells get a Slide button, and the well plan's chart has mud weights, depths and advice on kick tolerance.

## Status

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
