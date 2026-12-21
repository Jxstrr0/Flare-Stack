// Runs the balance bot's full report (plan v2.1, Tests and tools) and
// writes docs/BALANCE.md. Plain Node: it runs the bot's test file with
// BALANCE=full. Takes a while (about 20 minutes); the PR check runs only
// the short smoke run. All six reports run every Sunday on GitHub and come as
// one PR when a number changed (.github/workflows/balance.yml).
//
//   npm run balance                      25 seeds a driver (50 careful)
//   BALANCE_SEEDS=5 npm run balance      a quick look
//   BALANCE_REGION=coldspring npm run balance
//                                        Coldspring Foothills instead:
//                                        docs/BALANCE-COLDSPRING.md
//   BALANCE_REGION=legends npm run balance
//                                        the legend wells: docs/BALANCE-LEGENDS.md
//   BALANCE_REGION=career npm run balance
//                                        whole careers, relief driller to the
//                                        finale: docs/BALANCE-CAREER.md
//   BALANCE_REGION=offshore npm run balance
//                                        Grey Banks and Frostbank, plus the
//                                        heavy rig and jackup price check:
//                                        docs/BALANCE-OFFSHORE.md
//   BALANCE_REGION=superdeep npm run balance
//                                        Ossara's super-deep wells, water- and
//                                        oil-based mud: docs/BALANCE-SUPERDEEP.md

import { spawnSync } from 'node:child_process';

const result = spawnSync('npx', ['vitest', 'run', 'tests/balance/balance.test.ts'], {
  stdio: 'inherit',
  env: { ...process.env, BALANCE: 'full' },
});
const FILES = { superdeep: 'docs/BALANCE-SUPERDEEP.md', coldspring: 'docs/BALANCE-COLDSPRING.md', legends: 'docs/BALANCE-LEGENDS.md', offshore: 'docs/BALANCE-OFFSHORE.md', career: 'docs/BALANCE-CAREER.md' };
const file = FILES[process.env.BALANCE_REGION] ?? 'docs/BALANCE.md';
if (result.status === 0) console.log(`Balance report written to ${file}`);
process.exit(result.status ?? 1);
