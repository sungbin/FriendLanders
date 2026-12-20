import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const dir = 'specifications/test-catalog-v2';
function history() {
  return readdirSync(dir)
    .filter((f) => /^fg-\d+$/.test(f))
    .map((f) => [
      f,
      createHash('sha256')
        .update(readFileSync(dir + '/' + f + '/results.json'))
        .digest('hex'),
    ]);
}
const before = history();
const steps = [
  ['core', 'node_modules/typescript/bin/tsc -p packages/game-core'],
  ['web', 'node_modules/typescript/bin/tsc -p apps/web-game'],
  ['vitest', 'node_modules/vitest/vitest.mjs run --maxWorkers=1 --no-isolate'],
  [
    'map-tests',
    '--test --test-concurrency=1 tools/specification/requirements-map.test.mjs tools/specification/catalog-v2/*.test.mjs',
  ],
  ['requirements', '--test tools/specification/system-requirements.test.mjs'],
  ['production', 'tools/specification/catalog-v2/production-audit.mjs'],
  ['validate', 'tools/specification/catalog-v2/run.mjs --all --validate'],
  ['strict', 'tools/specification/catalog-v2/run.mjs --all --strict'],
  ['browser', 'tools/specification/town-browser.mjs'],
  ['map', 'tools/specification/requirements-map.mjs'],
  ['dashboard', 'tools/specification/progress-browser.mjs'],
];
const report = { started: new Date().toISOString(), steps: [], catalogs: {}, pending: [] };
for (const [name, command] of steps) {
  const start = Date.now();
  let r, output;
  const retries = [];
  for (let attempt = 1; attempt <= 3; attempt++) {
    r = spawnSync(process.execPath, command.split(' '), {
      encoding: 'utf8',
      windowsHide: true,
      timeout: 300000,
      maxBuffer: 16 * 1024 * 1024,
      env: { ...process.env, NO_COLOR: '1' },
    });
    output = [r.stdout, r.stderr, r.error?.message].filter(Boolean).join('\n').trim();
    // A completed strict run can exit 1 for manual checks. Earlier recovered
    // file locks on stderr must never replace a full result or retry a failed TC.
    if (name === 'strict' && (before.every(([group]) => output.split(/\r?\n/).some(line => line.startsWith(group + ' {'))) || /^CASE-.* FAIL\b/m.test(output))) break;
    if (!r.status || !/\bEBUSY\b|os error 32/.test(output) || attempt === 3) break;
    console.log(name, 'locked, retry', attempt);
    retries.push({ exit: r.status, output });
    await new Promise((resolve) => setTimeout(resolve, attempt * 1500));
  }
  report.steps.push({ name, command, exit: r.status, ms: Date.now() - start, retries, output });
  if (name === 'strict') {
    for (const line of output.split(/\r?\n/)) {
      const group = line.match(/^(fg-\d+) (\{.*\})$/);
      if (group) report.catalogs[group[1]] = JSON.parse(group[2]);
      if (/^CASE-\S+ NOT_RUN$/.test(line)) report.pending.push(line.split(' ')[0]);
    }
  }
  console.log(name, r.status, output.slice(r.status === 0 ? -330 : -1550));
  if (r.status !== 0) process.exitCode = 1;
}
report.totals = { cases: 0, bindings: 0, PASS: 0, FAIL: 0, PARTIAL: 0, NOT_RUN: 0 };
for (const group of Object.values(report.catalogs)) {
  for (const key of Object.keys(report.totals))
    report.totals[key] += group[key] ?? group.counts[key];
}
report.complete = before.length > 0 && before.every(([name]) => report.catalogs[name]);
if (!report.complete) {
  report.totals = null;
  process.exitCode = 1;
}
console.log(report.totals ?? 'Incomplete catalog run');
report.historyUnchanged = JSON.stringify(before) === JSON.stringify(history());
if (!report.historyUnchanged) process.exitCode = 1;
report.finished = new Date().toISOString();
const file = 'generated/regression-' + report.started.replaceAll(':', '-') + '.json';
writeFileSync(file, JSON.stringify(report, null, 2) + '\n', { flag: 'wx' });
console.log(file, 'historyUnchanged', report.historyUnchanged, report.pending);
