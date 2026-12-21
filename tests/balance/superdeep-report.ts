// The super-deep wells' balance report (docs/rules/OSSARA.md, section 11),
// written to docs/BALANCE-SUPERDEEP.md by `BALANCE_REGION=superdeep npm run balance`.

import type { WellRun } from './bot';
import { median, money } from './legends-report';

const template = (r: WellRun): string => r.wellId.split('~')[0] ?? r.wellId;

export function superDeepReport(runs: { carefulWater: WellRun[]; carefulOil: WellRun[]; greedyWater: WellRun[] }, seeds: number): string {
  const groups = [
    ['Careful, water-based mud', runs.carefulWater],
    ['Careful, oil-based mud', runs.carefulOil],
    ['Greedy, water-based mud', runs.greedyWater],
  ] as const;
  const ids = [...new Set(runs.carefulWater.map(template))];
  const lines: string[] = [
    '# Balance: super-deep wells',
    '',
    `Written by \`BALANCE_REGION=superdeep npm run balance\`: ${seeds} seeds a template for each driver, the heavy rig with its autodriller and the high-temperature MWD, the well's first contract. Targets from docs/rules/OSSARA.md, section 11.`,
    '',
    '| Well | Driver | Handed over | Lost returns (wells) | MWD dark (wells) | Kicks, median | Real minutes, median | Profit, median |',
    '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const id of ids) {
    for (const [name, all] of groups) {
      const rs = all.filter((r) => template(r) === id);
      const ok = rs.filter((r) => r.outcome === 'handedOver');
      lines.push(
        `| ${id} | ${name} | ${ok.length} of ${rs.length} | ${rs.filter((r) => r.lossBbl > 1).length} | ${rs.filter((r) => r.mwdDark).length} | ${median(rs.map((r) => r.kicks))} | ${median(rs.map((r) => r.realMinutes)).toFixed(0)} | ${money(median(ok.map((r) => r.settlement.profit)))} |`,
      );
    }
  }
  lines.push('', '## Every run', '', '| Well | Driver | Outcome | Real min | Rig hours | Par hours | Kicks | Lost, bbl | MWD dark | Profit |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const [name, all] of groups) {
    for (const r of all) {
      lines.push(
        `| ${r.wellId} | ${name} | ${r.outcome} | ${r.realMinutes.toFixed(0)} | ${r.hours.toFixed(0)} | ${r.parHours.toFixed(0)} | ${r.kicks} | ${r.lossBbl.toFixed(0)} | ${r.mwdDark ? 'yes' : 'no'} | ${money(r.settlement.profit)} |`,
      );
    }
  }
  return lines.join('\n') + '\n';
}
