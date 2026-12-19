// The legend wells' balance report (docs/rules/LEGENDS.md, section 7),
// written to docs/BALANCE-LEGENDS.md by `BALANCE_REGION=legends npm run balance`.

import type { WellRun } from './bot';

export interface LegendRuns {
  id: string;
  careful: WellRun[];
  greedy: WellRun[];
  /** The region's hardest regular template, careful, on the same seeds and contract: what a normal well pays. */
  normal: WellRun[];
}

const median = (xs: number[]): number => {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
};
const money = (x: number): string => `${x < 0 ? '-' : ''}$${Math.round(Math.abs(x) / 1000).toLocaleString('en-CA')}k`;
const handed = (runs: WellRun[]): number => runs.filter((r) => r.outcome === 'handedOver').length;

export function legendsReport(legends: LegendRuns[], seeds: number, feeScale: number): string {
  const lines: string[] = [
    '# Balance: legend wells',
    '',
    `Written by \`BALANCE_REGION=legends npm run balance\`: ${seeds} seeds a driver, turnkey, the region's usual kit (Old Nine on the bare single). Targets from docs/rules/LEGENDS.md, section 7.`,
    '',
    `"Pays" is the careful driver's median turnkey profit with the legend fee (x${feeScale}), against the region's hardest regular well on the same seeds and contract.`,
    '',
    '| Well | Careful handed over (target 3 of 5 or better) | Greedy handed over (target under 1 in 5) | Careful real minutes, median (target 30 to 50) | Pays, legend vs normal (target 2x or more) |',
    '| --- | --- | --- | --- | --- |',
  ];
  for (const l of legends) {
    const ok = l.careful.filter((r) => r.outcome === 'handedOver');
    // The legend fee scales the fee; the costs stay what they were.
    const legendPay = median(ok.map((r) => r.settlement.profit + r.settlement.fee * (feeScale - 1)));
    const normalPay = median(l.normal.filter((r) => r.outcome === 'handedOver').map((r) => r.settlement.profit));
    lines.push(
      `| ${l.id} | ${handed(l.careful)} of ${l.careful.length} | ${handed(l.greedy)} of ${l.greedy.length} | ${median(l.careful.map((r) => r.realMinutes)).toFixed(0)} | ${money(legendPay)} vs ${money(normalPay)} |`,
    );
  }
  lines.push(
    '',
    '## Every run',
    '',
    '| Well | Driver | Seed | Outcome | Real min | Rig hours | Kicks | Biggest kick, bbl | Near miss / recordable / lost time | Profit before the legend fee |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const l of legends) {
    for (const [driver, runs] of [
      ['careful', l.careful],
      ['greedy', l.greedy],
    ] as const) {
      runs.forEach((r, i) => {
        const biggest = r.kickBbl.length ? Math.max(...r.kickBbl).toFixed(1) : '-';
        lines.push(
          `| ${l.id} | ${driver} | bal-${i} | ${r.outcome} | ${r.realMinutes.toFixed(0)} | ${r.hours.toFixed(0)} | ${r.kicks} | ${biggest} | ${r.nearMisses} / ${r.recordables} / ${r.lostTime} | ${money(r.settlement.profit)} |`,
        );
      });
    }
  }
  return `${lines.join('\n')}\n`;
}
