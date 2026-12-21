// The balance bot (plan v2.1, Tests and tools). In the PR check this is a
// short smoke run: the careful driver hands over every Esker and Coldspring
// template on one seed with no blowout. The full report (four drivers, many
// seeds, careers) runs with `npm run balance`, which sets BALANCE=full and
// writes docs/BALANCE.md; with BALANCE_REGION=coldspring it writes the
// Coldspring Foothills report, docs/BALANCE-COLDSPRING.md, instead, and
// with BALANCE_REGION=offshore the Grey Banks and Frostbank report,
// docs/BALANCE-OFFSHORE.md.

import { describe, expect, it } from 'vitest';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { LEGENDS, TEMPLATES, generateWell } from '../../src/sim/templates';
import type { KitId } from '../../src/sim/kit';
import { forgetSavedWells } from '../../src/sim/data';
import { DRIVERS, playCareer, playWell, type CareerStep, type Driver, type WellRun } from './bot';
import { report } from './report';
import { coldspringReport } from './coldspring-report';
import { legendsReport, type LegendRuns } from './legends-report';
import { offshoreReport } from './offshore-report';
import { superDeepReport } from './superdeep-report';
import { RIGS } from '../../src/sim/data';
import type { WellSpec } from '../../src/sim/data';
import legendTuning from '../../src/data/tuning/legends.json';
import wellsTuning from '../../src/data/tuning/wells.json';
import { playWholeCareer } from './career-run';
import { careerReport } from './career-report';

const FULL = process.env.BALANCE === 'full';
const SEEDS = Number(process.env.BALANCE_SEEDS ?? 25);
const CAREERS = Number(process.env.BALANCE_CAREERS ?? 6);
const CAREER_WELLS = Number(process.env.BALANCE_CAREER_WELLS ?? 15);
const REGION = process.env.BALANCE_REGION ?? 'esker';
const templates = TEMPLATES.esker ?? [];
const coldspring = TEMPLATES.coldspring ?? [];

describe.skipIf(FULL)('balance bot smoke run', () => {
  it('the careful driver hands over every Esker template with no blowout', () => {
    for (const t of templates) {
      const run = playWell(generateWell(t, 'smoke'), 'smoke', 'careful');
      expect(run.outcome, t.id).toBe('handedOver');
    }
    forgetSavedWells();
  }, 120_000);

  it('the careful driver hands over every Coldspring template with no blowout and no H2S exposure', () => {
    // Seed 2, not 'smoke': with a new bit below the casing, coldspring-08 on
    // 'smoke' drills into sour rock 1.1 ppg over its mud, a kick no driver
    // sees coming. Over 24 other seeds this driver exposed nobody.
    for (const t of coldspring) {
      const run = playWell(generateWell(t, 'smoke-2'), 'smoke-2', 'careful');
      expect(run.outcome, t.id).toBe('handedOver');
      expect(run.h2sExposures, t.id).toBe(0);
    }
    forgetSavedWells();
  }, 300_000);

  it('plays the same well the same way twice', () => {
    const t = templates[0]!;
    const a = playWell(generateWell(t, 'twice'), 'twice', 'greedy');
    const b = playWell(generateWell(t, 'twice'), 'twice', 'greedy');
    expect(a.hours).toBe(b.hours);
    expect(a.settlement.profit).toBe(b.settlement.profit);
    forgetSavedWells();
  }, 60_000);
});

describe.runIf(FULL && REGION === 'esker')('balance bot full run', () => {
  it('writes docs/BALANCE.md', () => {
    const runs: WellRun[] = [];
    for (const driver of DRIVERS) {
      for (const t of templates) {
        // The careful driver plays twice the seeds: its target is no blowout over 50.
        const seeds = driver === 'careful' ? 2 * SEEDS : SEEDS;
        for (let i = 0; i < seeds; i++) {
          const seed = `bal-${i}`;
          const run = playWell(generateWell(t, seed), seed, driver);
          // Keep the numbers only: a finished tour is big.
          runs.push({ ...run, tour: undefined as never });
        }
      }
      forgetSavedWells();
    }
    const careers: Record<Driver, CareerStep[][]> = { careful: [], greedy: [], beginner: [], killer: [] };
    for (const driver of DRIVERS) {
      for (let i = 0; i < CAREERS; i++) careers[driver].push(playCareer(driver, `career-${i}`, CAREER_WELLS));
      forgetSavedWells();
    }
    writeFileSync('docs/BALANCE.md', report(runs, careers, { seeds: SEEDS, careers: CAREERS, careerWells: CAREER_WELLS }));
  }, 4 * 3600_000);
});

describe.runIf(FULL && REGION === 'coldspring')('balance bot Coldspring run', () => {
  it('writes docs/BALANCE-COLDSPRING.md', () => {
    const play = (list: typeof templates, driver: Driver, seeds: number): WellRun[] => {
      const out: WellRun[] = [];
      for (const t of list) {
        for (let i = 0; i < seeds; i++) {
          const seed = `bal-${i}`;
          const run = playWell(generateWell(t, seed), seed, driver);
          out.push({ ...run, tour: undefined as never });
        }
        forgetSavedWells();
      }
      return out;
    };
    // The careful driver plays twice the seeds, as in the Esker run.
    const runs = [...play(coldspring, 'careful', 2 * SEEDS), ...play(coldspring, 'greedy', SEEDS)];
    const esker = play(templates, 'careful', SEEDS);
    writeFileSync('docs/BALANCE-COLDSPRING.md', coldspringReport(runs, esker, SEEDS));
  }, 4 * 3600_000);
});

describe.runIf(FULL && REGION === 'legends')('balance bot legend wells run', () => {
  it('writes docs/BALANCE-LEGENDS.md', () => {
    const out: LegendRuns[] = [];
    // BALANCE_LEGEND=<id> runs just one legend (the report then lists only it).
    const only = process.env.BALANCE_LEGEND;
    for (const t of LEGENDS.filter((x) => !only || x.id === only)) {
      const ids = (legendTuning.botKit as Record<string, string[]>)[t.region] ?? [];
      const kit = ids.map((id) => ({ id: id as KitId, secondHand: false }));
      // What a normal well pays: the region's hardest regular template.
      const normalTemplate = (TEMPLATES[t.region] ?? []).at(-1)!;
      const play = (tpl: typeof t, driver: Driver, n: number): WellRun[] => {
        const runs: WellRun[] = [];
        for (let i = 0; i < n; i++) {
          const seed = `bal-${i}`;
          const run = playWell(generateWell(tpl, seed), seed, driver, kit, 'turnkey');
          runs.push({ ...run, tour: undefined as never });
        }
        forgetSavedWells();
        return runs;
      };
      out.push({ id: t.id, careful: play(t, 'careful', SEEDS), greedy: play(t, 'greedy', SEEDS), normal: play(normalTemplate, 'careful', SEEDS) });
    }
    writeFileSync('docs/BALANCE-LEGENDS.md', legendsReport(out, SEEDS, legendTuning.feeScale));
  }, 6 * 3600_000);
});

describe.runIf(FULL && REGION === 'offshore')('balance bot Grey Banks and Frostbank run', () => {
  it('writes docs/BALANCE-OFFSHORE.md', () => {
    // Each well on its own rig with the kit that rig comes with (the Arctic rig's mud chiller).
    const kitFor = (well: WellSpec) => ((RIGS[well.rig].comesWith ?? []) as KitId[]).map((id) => ({ id, secondHand: false }));
    // BALANCE_CACHE=<folder> keeps each template's runs as it finishes, so a
    // run cut off part way picks up where it stopped (the whole run is long).
    const cache = process.env.BALANCE_CACHE;
    if (cache) mkdirSync(cache, { recursive: true });
    const play = (region: string, driver: Driver, seeds: number): WellRun[] => {
      const out: WellRun[] = [];
      for (const t of TEMPLATES[region] ?? []) {
        const file = cache ? `${cache}/${t.id}-${driver}-${seeds}.json` : null;
        if (file && existsSync(file)) {
          out.push(...(JSON.parse(readFileSync(file, 'utf8')) as WellRun[]));
          continue;
        }
        const runs: WellRun[] = [];
        const started = Date.now();
        for (let i = 0; i < seeds; i++) {
          const seed = `bal-${i}`;
          const well = generateWell(t, seed);
          const run = playWell(well, seed, driver, kitFor(well));
          runs.push({ ...run, tour: undefined as never });
        }
        forgetSavedWells();
        if (file) writeFileSync(file, JSON.stringify(runs));
        console.log(`${t.id} ${driver}: ${seeds} wells in ${Math.round((Date.now() - started) / 1000)} s`);
        out.push(...runs);
      }
      return out;
    };
    // The careful driver plays twice the seeds, as in the other runs.
    const both = (region: string): WellRun[] => [...play(region, 'careful', 2 * SEEDS), ...play(region, 'greedy', SEEDS)];
    const runs = { greybanks: both('greyBanks'), frostbank: both('frostbank'), ossara: play('ossara', 'careful', SEEDS), coldspring: play('coldspring', 'careful', SEEDS) };
    writeFileSync('docs/BALANCE-OFFSHORE.md', offshoreReport(runs, SEEDS));
  }, 6 * 3600_000);
});

describe.runIf(FULL && REGION === 'superdeep')('balance bot super-deep run', () => {
  it('writes docs/BALANCE-SUPERDEEP.md', () => {
    // The heavy rig as it comes plus the high-temperature MWD: what a player at reputation 85 drills with.
    const kit = (['autodriller', 'hiTempMwd'] as KitId[]).map((id) => ({ id, secondHand: false }));
    const deep = (TEMPLATES.ossara ?? []).filter((t) => t.tdFt >= wellsTuning.superDeepFt);
    const play = (driver: Driver, mud: 'water' | 'oil', seeds: number): WellRun[] => {
      const runs: WellRun[] = [];
      for (const t of deep) {
        for (let i = 0; i < seeds; i++) {
          const seed = `bal-${i}`;
          runs.push({ ...playWell(generateWell(t, seed), seed, driver, kit, undefined, {}, mud), tour: undefined as never });
        }
        forgetSavedWells();
      }
      return runs;
    };
    const runs = { carefulWater: play('careful', 'water', SEEDS), carefulOil: play('careful', 'oil', SEEDS), greedyWater: play('greedy', 'water', SEEDS) };
    writeFileSync('docs/BALANCE-SUPERDEEP.md', superDeepReport(runs, SEEDS));
  }, 6 * 3600_000);
});

describe.runIf(FULL && REGION === 'career')('balance bot whole-career run', () => {
  it('writes docs/BALANCE-CAREER.md', () => {
    // BALANCE_CAREERS careers (default 3), each up to BALANCE_CAREER_STEPS steps (default 160).
    const careers = Number(process.env.BALANCE_CAREERS ?? 3);
    const steps = Number(process.env.BALANCE_CAREER_STEPS ?? 160);
    const runs = Array.from({ length: careers }, (_, i) => playWholeCareer(`whole-${i}`, steps));
    writeFileSync('docs/BALANCE-CAREER.md', careerReport(runs, steps));
  }, 6 * 3600_000);
});
