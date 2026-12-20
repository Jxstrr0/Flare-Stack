// Writes docs/BALANCE-CAREER.md from whole-career runs (career-run.ts).

import type { CareerRun, CareerRunStep } from './career-run';

const k = (dollars: number): string => `${dollars < 0 ? '-' : ''}$${Math.abs(Math.round(dollars / 1000)).toLocaleString('en-CA')}k`;
const RANK_ORDER = ['driller', 'senior', 'toolpush', 'manager'];

function isWell(s: CareerRunStep): boolean {
  return s.kind === 'well' || s.kind === 'legend';
}

/** Wells started in each 365-day career year (year 1 starts on day 0, 1 September). */
export function wellsPerYear(run: CareerRun): number[] {
  const years: number[] = [];
  for (const s of run.steps.filter(isWell)) {
    const y = Math.floor(s.day / 365);
    years[y] = (years[y] ?? 0) + 1;
  }
  return Array.from(years, (n) => n ?? 0);
}

/** The well number and career day each rank came on. */
function promotions(run: CareerRun): Record<string, { well: number; day: number }> {
  const out: Record<string, { well: number; day: number }> = {};
  let wells = 0;
  for (const s of run.steps) {
    if (isWell(s)) wells += 1;
    for (const note of s.notes) {
      const m = /^promoted to (\w+)/.exec(note);
      // A promotion note sits on the well that earned it.
      if (m && m[1]) out[m[1]] = { well: wells, day: Math.round(s.day) };
    }
  }
  return out;
}

/** Each land rig bought and how many of the player's wells its extra profit took to pay its net cost back. */
function rigPaybacks(run: CareerRun): { rig: string; well: number; cost: number; before: number; after: number; payback: number | null }[] {
  const wells = run.steps.filter(isWell);
  const out: ReturnType<typeof rigPaybacks> = [];
  wells.forEach((s, i) => {
    for (const note of s.notes) {
      const m = /^bought (\w+) rig for \$(\d+)k/.exec(note);
      if (!m) continue;
      const avg = (list: CareerRunStep[]): number => (list.length ? list.reduce((sum, w) => sum + w.profit, 0) / list.length : 0);
      const before = avg(wells.slice(Math.max(0, i - 8), i).filter((w) => w.kind === 'well'));
      const after = avg(wells.slice(i, i + 8).filter((w) => w.kind === 'well'));
      const cost = Number(m[2]) * 1000;
      out.push({ rig: m[1] ?? '', well: i + 1, cost, before, after, payback: after > before ? cost / (after - before) : null });
    }
  });
  return out;
}

export function careerReport(runs: CareerRun[], maxSteps: number): string {
  const lines: string[] = [];
  const push = (...l: string[]): void => {
    lines.push(...l);
  };
  push(
    '# Balance: a whole career',
    '',
    'Written by `BALANCE_REGION=career npm run balance` (tests/balance/career-run.ts). Do not edit by hand.',
    '',
    `${runs.length} careers, each a careful player from a new Sundog (relief driller, the single, $15k) for up to ${maxSteps} steps or three wells past the finale. The player takes the hardest well its own rig can drill, on whichever contract pays best at par; buys kit in the careful order and the next land rig while keeping a reserve; as Rig manager sends idle fleet rigs board wells, buys the rig the next legend needs into the fleet and sits in it, and takes every legend its rig can drill; then, keeping three reserves back, fits out its stacked fleet rigs, builds the training yard and signs the sponsorships; waits out spring breakup; leaves call-outs to the crew. Every well is played by the balance bot's careful driver.`,
    '',
    '## The careers',
    '',
    '| Career | Steps | Wells | Days | Wells a year (yr 1, 2, 3...) | Driller | Senior | Toolpush | Manager | Legends | Finale | Hands quit | Money at end | Rep |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const run of runs) {
    const p = promotions(run);
    const rank = (r: string): string => (p[r] ? `well ${p[r].well} (day ${p[r].day})` : 'not reached');
    const wells = run.steps.filter(isWell);
    push(
      `| ${run.seed} | ${run.steps.length} | ${wells.length} | ${Math.round(run.end.day)} | ${wellsPerYear(run).join(', ')} | ${RANK_ORDER.map(rank).join(' | ')} | ${Object.keys(run.legends).length} of 6 | ${run.finaleDay === null ? 'no' : `day ${Math.round(run.finaleDay)}`} | ${run.end.hands.movedOn.length} | ${k(run.end.money)} | ${Math.round(run.end.reputation)} |`,
    );
  }
  push('', '## Land rigs: payback', '', 'Net cost (price less the trade-in) over the extra profit a well on the new rig made, comparing the player\u2019s 8 wells before and after the purchase (legends left out).', '');
  push('| Career | Rig | At well | Net cost | Profit a well before | After | Payback, wells |', '| --- | --- | --- | --- | --- | --- | --- |');
  for (const run of runs) {
    for (const r of rigPaybacks(run)) push(`| ${run.seed} | ${r.rig} | ${r.well} | ${k(r.cost)} | ${k(r.before)} | ${k(r.after)} | ${r.payback === null ? 'never' : r.payback.toFixed(1)} |`);
  }
  push(
    '',
    '## Late money',
    '',
    'Where a Rig manager\u2019s money went (late-career update): rigs bought into the fleet, kit fitted to fleet rigs, top-tier kit (managed pressure drilling) on any rig, the training yard, and the yard\u2019s and sponsorships\u2019 day rates. The fleet\u2019s net is what its rigs earned less their stacked days, from Rig manager on.',
    '',
    '| Career | Money at Manager | Fleet rigs | Fleet kit | Top-tier kit | Yard | Company upkeep | Fleet net | Sponsorships at end | Money at end |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  );
  for (const run of runs) {
    const x = run.spent;
    const fleetNet = run.steps.filter((st) => st.rank === 'manager').reduce((sum, st) => sum + st.fleetProfit, 0);
    push(
      `| ${run.seed} | ${x.atManager === null ? 'not reached' : k(x.atManager)} | ${k(x.fleetRigs)} | ${k(x.fleetKit)} | ${k(x.topKit)} | ${k(x.yard)} | ${k(x.upkeep)} | ${k(fleetNet)} | ${run.end.company.sponsors.length} | ${k(run.end.money)} |`,
    );
  }
  push('', '## Legends', '', '| Career | Legend | Handed over on day | Tries |', '| --- | --- | --- | --- |');
  for (const run of runs) {
    const tries = (id: string): number => run.steps.filter((s) => s.kind === 'legend' && s.templateId === id).length;
    const ids = [...new Set(run.steps.filter((s) => s.kind === 'legend').map((s) => s.templateId))];
    for (const id of ids) push(`| ${run.seed} | ${id} | ${run.legends[id] === undefined ? 'not yet' : Math.round(run.legends[id])} | ${tries(id)} |`);
  }
  push('', '## The named hands', '', '| Career | First "trusts" (career day, by hand) | Moved on |', '| --- | --- | --- |');
  for (const run of runs) {
    const trusted = Object.entries(run.trustedDay).map(([name, day]) => `${name} ${Math.round(day)}`).join(', ') || 'none';
    const moved = run.end.hands.movedOn.map((h) => `${h.name} (day ${Math.round(h.day)})`).join(', ') || 'none';
    push(`| ${run.seed} | ${trusted} | ${moved} |`);
  }
  push('', '## Well by well', '');
  for (const run of runs) {
    push(`<details><summary>${run.seed}</summary>`, '', '| # | Day | Rank | Rig | Well | Contract | Outcome | Profit | Fleet | Money | Rep | Notes |', '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
    for (const s of run.steps) {
      push(
        `| ${s.n} | ${Math.round(s.day)} | ${s.rank} | ${s.rig} | ${s.kind === 'well' ? s.templateId : `${s.kind}${s.templateId ? `: ${s.templateId}` : ''}`} | ${s.contract} | ${s.outcome ?? ''} | ${k(s.profit)} | ${s.fleetProfit ? k(s.fleetProfit) : ''} | ${k(s.money)} | ${Math.round(s.reputation)} | ${s.notes.join('; ')} |`,
      );
    }
    push('', '</details>', '');
  }
  return lines.join('\n') + '\n';
}
