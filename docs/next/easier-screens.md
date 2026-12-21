# bigger words, steadier gauges, steering gauges first

## What's new

- Rate, returns and pump pressure hold steady, dimmed, while the crew adds a stand, so the lines show real changes.
- Steering a well? Zone, toolface and DD now sit beside the pit on the first page. A computer shows every gauge at once.
- Small words are bigger, and the speed switch stays readable without covering the view.

## Status

- [x] No text in the style sheet is smaller than 12 px at normal text size, and the view tabs and alarm lamps have full 44 px taps
- [x] Rate, returns and pump pressure keep their last drilling reading through a connection (`src/ui/hold.ts`); their trend lines stay flat there. Pit, gas and hole weight are never held
- [x] Gauge pages follow the job (`gaugePages` in `src/ui/view.ts`); the computer cab shows all of them, and its trend panel spans ten minutes
- [x] The career screen's help is one line that opens on a tap
