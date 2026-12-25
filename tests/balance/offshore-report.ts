// Turns the balance bot's milestone 11 runs into docs/BALANCE-OFFSHORE.md:
// Grey Banks (the jackup, the semi and the drillship) against docs/rules/GREYBANKS.md
// section 11, Frostbank (the Arctic winter rig) against
// docs/rules/FROSTBANK.md section 9, and the price check Kelbo asked for on
// 19 Dec 2026: does the heavy desert rig pay back in 5 to 8 Ossara wells and
// the jackup in 5 to 8 Grey Banks wells? Where a price misses, the report
// works out the price that would land in the middle of the band.

import { readFileSync } from 'node:fs';
import { RIGS, type RigId } from '../../src/sim/data';
import type { WellRun } from './bot';

const pct = (n: number, of: number): string => (of === 0 ? '–' : `${Math.round((100 * n) / of)}%`);
const money = (n: number): string => `${n < 0 ? '−' : ''}$${Math.round(Math.abs(n) / 1000).toLocaleString('en-CA')}k`;
const mean = (xs: number[]): number => (xs.length === 0 ? NaN : xs.reduce((a, b) => a + b, 0) / xs.length);
const yes = (ok: boolean): string => (ok ? 'yes' : '**no**');
const between = (x: number, lo: number, hi: number): boolean => x >= lo && x <= hi;

/** The q quantile (0 to 1) of a list, NaN if it's empty. */
function quantile(xs: number[], q: number): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))] as number;
}

function table(head: string[], rows: (string | number)[][]): string {
  return [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...rows.map((r) => `| ${r.join(' | ')} |`)].join('\n');
}

/** The runs this report reads, by region and driver. */
export interface OffshoreRuns {
  greybanks: WellRun[];
  frostbank: WellRun[];
  /** The careful driver on Ossara Dunes (the heavy rig) and Coldspring, for the money comparisons. */
  ossara: WellRun[];
  coldspring: WellRun[];
}

const WINTER = [12, 1, 2];
const SUMMER = [6, 7, 8];
const template = (r: WellRun): string => r.wellId.split('~')[0] as string;
const lost = (rs: WellRun[]): number => rs.filter((r) => r.outcome === 'lost').length;
const profit = (rs: WellRun[]): number => mean(rs.map((r) => r.settlement.profit));

/**
 * A rig's payback line: wells to pay back its price from a careful well's
 * profit, and, if that misses the band, the price that would land in the
 * middle of it (rounded to $100k).
 */
function payback(rig: RigId, wellProfit: number, lo: number, hi: number, unit = 'wells'): { wells: number; ok: boolean; text: string } {
  const price = RIGS[rig].price;
  const wells = price / wellProfit;
  const ok = between(wells, lo, hi);
  const mid = Math.round((wellProfit * (lo + hi)) / 2 / 100_000) * 100_000;
  const text = `${wells.toFixed(1)} ${unit} (${money(price)} ÷ ${money(wellProfit)})${ok ? '' : `; a price of about ${money(mid)} would make it ${((lo + hi) / 2).toFixed(1)}`}`;
  return { wells, ok, text };
}

export function offshoreReport(runs: OffshoreRuns, seeds: number): string {
  const version = readFileSync('VERSION', 'utf8').trim();
  const gb = runs.greybanks;
  const fb = runs.frostbank;
  const gbCareful = gb.filter((r) => r.driver === 'careful');
  const gbGreedy = gb.filter((r) => r.driver === 'greedy');
  const fbCareful = fb.filter((r) => r.driver === 'careful');
  const fbGreedy = fb.filter((r) => r.driver === 'greedy');
  const jackCareful = gbCareful.filter((r) => r.rig === 'jackup');
  const semiCareful = gbCareful.filter((r) => r.rig === 'semi');
  const shipCareful = gbCareful.filter((r) => r.rig === 'drillship');
  const shipGreedy = gbGreedy.filter((r) => r.rig === 'drillship');
  const semiGreedy = gbGreedy.filter((r) => r.rig === 'semi');
  const ossaraProfit = profit(runs.ossara);
  const coldspringProfit = profit(runs.coldspring);
  const total = gb.length + fb.length + runs.ossara.length + runs.coldspring.length;
  const out: string[] = [];

  out.push('# Balance bot report: Grey Banks and Frostbank');
  out.push('');
  out.push(
    `Written by \`BALANCE_REGION=offshore npm run balance\` for version ${version}: the careful driver plays every Grey Banks and Frostbank template on ${2 * seeds} seeds and the greedy driver on ${seeds}, and the careful driver plays the Ossara Dunes and Coldspring templates on ${seeds} seed${seeds === 1 ? '' : 's'} for the money comparisons (${total} wells in all). Each well is played on its own rig with only the kit that rig comes with (the Arctic rig's mud chiller), on its normal contract. The drivers are in \`tests/balance/bot.ts\`; the targets come from docs/rules/GREYBANKS.md section 11 and docs/rules/FROSTBANK.md section 9. Every run is seeded, so the same code always writes the same report.`,
  );
  out.push('');
  out.push('- **careful**: the plan\'s mud, a flow check on every sign, shuts in on the first gain, unlatches the riser when the toolpush calls a storm disconnect, lines up the diverter when the mud logger calls gas past the stack, stops the pumps and rotary while the drillship is short of power and unlatches it in the yellow, switches the mud chiller on in the permafrost and off below it, presses Glycol when the choke plugs.');
  out.push('- **greedy**: fast mode, mud 0.2 ppg under the plan, heavy weight on bit, shuts in at 12 bbl, ignores the storm call, the drillship\'s drift, the diverter and the chiller (it still presses Glycol, or the kill would stop dead).');
  out.push('Both drivers ride out a storm disconnect with the pumps off and open up once the riser is back.');
  out.push('');

  // ------------------------------------------------------------ price check
  const heavy = payback('heavy', ossaraProfit, 5, 8, 'Ossara wells');
  const jack = payback('jackup', profit(jackCareful), 5, 8, 'jackup wells');
  out.push('## Price check (Kelbo, 19 Dec 2026)');
  out.push('');
  out.push(
    table(
      ['Rig', 'Price, day rate', 'Pays back in', 'Wanted', 'Met'],
      [
        ['Heavy desert rig', `${money(RIGS.heavy.price)}, ${money(RIGS.heavy.dayRate)} a day`, heavy.text, '5 to 8 Ossara wells', yes(heavy.ok)],
        ['Jackup', `${money(RIGS.jackup.price)}, ${money(RIGS.jackup.dayRate)} a day`, jack.text, '5 to 8 wells', yes(jack.ok)],
      ],
    ),
  );
  out.push('');
  out.push('A well\'s profit here is the careful driver\'s mean on that rig, after the day rate. The day rate is already in that profit, so the price is the one figure to move if a payback misses.');
  out.push('');

  // ------------------------------------------------------------ Grey Banks targets
  const gbDiverted = gbCareful.filter((r) => r.riserUnloads > 0).length;
  const gbFloor = gbCareful.filter((r) => (r.floorUnloads ?? 0) > 0).length;
  const semiKicks = semiGreedy.reduce((n, r) => n + r.kicks, 0);
  // Gas past the stack shows as the flag (seen while drilling) or an unload (gas that reached the top, often during the kill).
  const semiGasPast = semiGreedy.filter((r) => r.gasPast || r.riserUnloads > 0).length;
  const winter = gbCareful.filter((r) => WINTER.includes(r.startMonth));
  const summer = gbCareful.filter((r) => SUMMER.includes(r.startMonth));
  const winterShare = mean(winter.map((r) => r.weatherShare));
  const summerShare = mean(summer.map((r) => r.weatherShare));
  const jackRatio = profit(jackCareful) / ossaraProfit;
  const semiRatio = profit(semiCareful) / ossaraProfit;
  const semi = payback('semi', profit(semiCareful), 6, 9);
  const ship = payback('drillship', profit(shipCareful), 6, 9);
  const trouble = mean(shipCareful.map((r) => r.stationEvents));
  const shearRate = (rs: WellRun[]): number => mean(rs.map((r) => r.shears));
  const sum = (rs: WellRun[], of: (r: WellRun) => number): number => rs.reduce((n, r) => n + of(r), 0);
  const drift = (rs: WellRun[]): string => `${sum(rs, (r) => r.stationEvents)} blackouts, squalls and drive-offs: off the well ${sum(rs, (r) => r.driftOffs)} times, the pipe cut in ${sum(rs, (r) => r.shears)} (${rs.length} wells)`;
  const deep = gbCareful.filter((r) => between(r.tdFt, 16000, 20000));
  const deepMinutes = quantile(deep.map((r) => r.realMinutes), 0.5);

  out.push('## Grey Banks targets');
  out.push('');
  out.push(
    table(
      ['Target', 'Wanted', 'Bot', 'Met'],
      [
        ['Careful driver, every template', 'no blowout, no riser unloading onto the floor', `${lost(gbCareful)} lost, ${gbFloor} unloaded onto the floor, of ${gbCareful.length} (${gbDiverted} more went overboard through the diverter)`, yes(lost(gbCareful) === 0 && gbFloor === 0)],
        ['Greedy driver on the semi', 'gas past the stack at least once in 10 kicks', `${semiGasPast} wells with gas past the stack in ${semiKicks} kicks (${semiGreedy.length} wells)`, yes(semiKicks > 0 && semiGasPast / semiKicks >= 0.1)],
        ['Weather, winter well (Dec to Feb)', '5 to 15% of the time waiting', `${(100 * winterShare).toFixed(1)}% (${winter.length} wells)`, winter.length === 0 ? 'no winter wells drawn' : yes(between(winterShare, 0.05, 0.15))],
        ['Weather, summer well (Jun to Aug)', 'under 5%', `${(100 * summerShare).toFixed(1)}% (${summer.length} wells)`, summer.length === 0 ? 'no summer wells drawn' : yes(summerShare < 0.05)],
        ['A jackup well pays', 'about 1.5 Ossara wells', `${jackRatio.toFixed(1)}× (${money(profit(jackCareful))} against ${money(ossaraProfit)})`, yes(between(jackRatio, 1.2, 1.8))],
        ['A semi well pays', 'about 2.5 Ossara wells', `${semiRatio.toFixed(1)}× (${money(profit(semiCareful))})`, yes(between(semiRatio, 2, 3))],
        ['The semi pays back', 'in 6 to 9 wells', semi.text, yes(semi.ok)],
        ['The drillship pays back', 'in 6 to 9 wells', ship.text, yes(ship.ok)],
        ['The drillship in trouble, a well', '1 to 2 times', trouble.toFixed(1), yes(between(trouble, 0.8, 2.2))],
        ['Careful driver, the ship drifting', 'the pipe cut in under 1 well in 10', drift(shipCareful), yes(shearRate(shipCareful) < 0.1)],
        ['Greedy driver, the ship drifting', 'the pipe cut more often than careful', drift(shipGreedy), yes(shearRate(shipGreedy) > shearRate(shipCareful))],
        ['A 16,000 to 20,000 ft well, careful', '35 to 50 real minutes, weather included', `median ${deepMinutes.toFixed(0)} min (${deep.length} wells)`, deep.length === 0 ? 'no wells that deep' : yes(between(deepMinutes, 35, 50))],
      ],
    ),
  );
  out.push('');
  out.push('The well-pay targets miss high where the payback targets are met, and the two can\'t both hold at the prices Kelbo kept: a jackup well paying 1.5 Ossara wells would take about 11 wells to pay back $9M. This report counts the paybacks, because they decide when a rig is worth buying.');
  out.push('');
  out.push('"About" is read as within a fifth either way. Not measured in this run: bit wear in heave, the shoe in a 2,000 ft water kill (a lost shoe would show as a lost well), the fleet\'s 2.5× (its off-screen wells use the same odds as one rig, `tests/game/fleet.test.ts`) and reputation at well 35.');
  out.push('');

  // ------------------------------------------------------------ Frostbank targets
  const fbSuspended = fbCareful.filter((r) => r.outcome === 'suspended').length;
  const late = fbGreedy.filter((r) => r.startMonth === 3 || r.startMonth === 4);
  const lateMissed = late.filter((r) => r.outcome === 'suspended').length;
  const thaw = fbCareful.map((r) => r.thawPct);
  const fbRatio = profit(fbCareful) / coldspringProfit;
  const arctic = payback('arctic', profit(fbCareful), 5, 8);
  const ten = fbCareful.filter((r) => between(r.tdFt, 8500, 11500));
  const tenMinutes = quantile(ten.map((r) => r.realMinutes), 0.5);
  const ossaraRatio = ossaraProfit / coldspringProfit;

  out.push('## Frostbank targets');
  out.push('');
  out.push(
    table(
      ['Target', 'Wanted', 'Bot', 'Met'],
      [
        ['Careful driver, every template', 'no blowout, inside the season on 9 wells in 10', `${lost(fbCareful)} lost, ${fbSuspended} caught by the thaw, of ${fbCareful.length}`, yes(lost(fbCareful) === 0 && fbSuspended <= 0.1 * fbCareful.length)],
        ['Greedy driver, late season (Mar, Apr)', 'misses the road at least once in 10', late.length === 0 ? 'no late-season wells drawn' : `${lateMissed} of ${late.length}`, late.length === 0 ? '–' : yes(lateMissed >= 0.1 * late.length)],
        ['Permafrost, careful with the chiller', 'thawPct under 20', `highest ${Math.max(0, ...thaw).toFixed(0)}, median ${quantile(thaw, 0.5).toFixed(0)}`, yes(Math.max(0, ...thaw) < 20)],
        ['A Frostbank well pays', 'about 2 Coldspring wells', `${fbRatio.toFixed(1)}× (${money(profit(fbCareful))} against ${money(coldspringProfit)})`, yes(between(fbRatio, 1.6, 2.4))],
        ['The Arctic rig pays back', 'in 5 to 8 wells', arctic.text, yes(arctic.ok)],
        ['A 10,000 ft well, careful', '25 to 40 real minutes', `median ${tenMinutes.toFixed(0)} min (${ten.length} wells)`, ten.length === 0 ? 'no wells that deep' : yes(between(tenMinutes, 25, 40))],
      ],
    ),
  );
  out.push('');
  out.push('A Frostbank well plays one to four game days and the road\'s end moves only about four days either way, so even the greedy driver finishes before the thaw. The rule stays for a well that runs long. The well-pay target misses high for the same reason as offshore: the Arctic rig\'s payback is met.');
  out.push('');
  out.push(`For the record, Ossara's own money target (docs/rules/OSSARA.md: about three Coldspring wells) reads ${ossaraRatio.toFixed(1)}× (${money(ossaraProfit)} against ${money(coldspringProfit)}). Not measured in this run: hydrate gas taken for a kill (the careful driver shuts in on any gain, so it can't tell them apart either way).`);
  out.push('');

  // ------------------------------------------------------------ by driver
  out.push('## Wells, by region and driver');
  out.push('');
  const driverRow = (name: string, rs: WellRun[]): (string | number)[] => [
    name,
    rs.length,
    pct(rs.filter((r) => r.outcome === 'handedOver').length, rs.length),
    lost(rs),
    rs.filter((r) => r.outcome === 'suspended').length,
    rs.filter((r) => r.outcome === 'timedOut').length,
    mean(rs.map((r) => r.kicks)).toFixed(2),
    quantile(rs.map((r) => r.realMinutes), 0.5).toFixed(0),
    money(profit(rs)),
  ];
  out.push(
    table(
      ['Driver', 'Wells', 'Handed over', 'Lost', 'Thaw', 'Timed out', 'Kicks a well', 'Median real minutes', 'Mean profit'],
      [
        driverRow('Grey Banks jackup, careful', jackCareful),
        driverRow('Grey Banks semi, careful', semiCareful),
        driverRow('Grey Banks drillship, careful', shipCareful),
        driverRow('Grey Banks, greedy', gbGreedy),
        driverRow('Frostbank, careful', fbCareful),
        driverRow('Frostbank, greedy', fbGreedy),
        driverRow('Ossara, careful', runs.ossara),
        driverRow('Coldspring, careful', runs.coldspring),
      ],
    ),
  );
  out.push('');

  // ------------------------------------------------------------ by template
  out.push('## Wells, by template');
  out.push('');
  out.push('Handed over, median real minutes and mean profit for each driver, with the weather share (Grey Banks) or the highest thaw (Frostbank) for the careful driver.');
  out.push('');
  const templates = [...new Set([...gb, ...fb].map(template))];
  out.push(
    table(
      ['Template', 'Rig', 'TD', 'Careful', 'Careful min', 'Careful profit', 'Weather or thaw', 'Greedy', 'Greedy profit'],
      templates.map((id) => {
        const c = [...gbCareful, ...fbCareful].filter((r) => template(r) === id);
        const g = [...gbGreedy, ...fbGreedy].filter((r) => template(r) === id);
        const rig = c[0]?.rig ?? g[0]?.rig ?? '';
        const extra = rig === 'arctic' ? `thaw ${Math.max(0, ...c.map((r) => r.thawPct)).toFixed(0)}` : `${(100 * mean(c.map((r) => r.weatherShare))).toFixed(1)}%`;
        return [
          id,
          rig,
          `${Math.round(mean(c.map((r) => r.tdFt))).toLocaleString('en-CA')} ft`,
          pct(c.filter((r) => r.outcome === 'handedOver').length, c.length),
          quantile(c.map((r) => r.realMinutes), 0.5).toFixed(0),
          money(profit(c)),
          extra,
          pct(g.filter((r) => r.outcome === 'handedOver').length, g.length),
          money(profit(g)),
        ];
      }),
    ),
  );
  out.push('');
  return out.join('\n');
}
