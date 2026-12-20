import assert from 'node:assert/strict';
import {
  mkdirSync,
  readFileSync,
  readdirSync,
  existsSync,
  renameSync,
  writeFileSync,
  unlinkSync,
} from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { root, base, validate, get } from './validate.mjs';
import { currentCases, caseStatus, catalogNames, catalogDirName as fg } from './status.mjs';
import { spawnSync } from 'node:child_process';
import { runVitest } from './vitest-binding.mjs';
import { checkScene, checkWorld } from './seed-checks.mjs';

const keys = ['cases', 'assertions', 'seeds', 'defects', 'results'];
const json = (p) => JSON.parse(readFileSync(p, 'utf8').replace(/^\uFEFF/, ''));
export const catalogRoot = join(root, base);
export function groups(folder = catalogRoot) {
  return catalogNames(folder);
}
export function init(name, folder = catalogRoot) {
  assert(fg.test(name), 'Expected fg-NN');
  const dir = join(folder, name);
  mkdirSync(dir);
  for (const k of keys) writeFileSync(join(dir, k + '.json'), '[]\n', { flag: 'wx' });
  return dir;
}
export async function openCatalog(name, folder = catalogRoot) {
  assert(name === 'examples' || fg.test(name), 'Expected fg-NN or examples');
  const dir = join(folder, name);
  const read = (k) => json(join(dir, k + '.json'));
  const d = validate(Object.fromEntries(keys.map((k) => [k, read(k)])));
  for (const c of d.cases)
    for (const b of c.bindings) {
      const kinds = b.assertionRefs.map(
        (a) => get(d.assertions, a.assertionId, a.version).rule.kind,
      );
      if (kinds.includes('VITEST'))
        assert(
          !b.seedId && kinds.every((k) => k === 'VITEST'),
          'Vitest requires an isolated binding: ' + c.id,
        );
    }
  const reviewed = existsSync(join(dir, 'reviewed-actions.json')) ? read('reviewed-actions') : {};
  for (const [id, v] of Object.entries(reviewed)) get(d.cases, id, v);
  const url = new URL('./' + name + '-adapter.mjs', import.meta.url);
  const adapter = existsSync(url) ? await import(url.href) : null;
  await adapter?.audit?.({ d, read });
  return { name, dir, d, reviewed, adapter };
}
export function checkIds(catalogs) {
  const seen = new Map();
  for (const { name, d } of catalogs)
    for (const key of keys)
      for (const { id } of d[key]) {
        assert(
          !seen.has(id) || seen.get(id) === name,
          'Duplicate ' + id + ' in ' + name + ' and ' + seen.get(id),
        );
        seen.set(id, name);
      }
}
function fingerprint(d) {
  const hash = createHash('sha256').update(JSON.stringify([d.cases, d.assertions, d.seeds]));
  for (const folder of [
    'packages/game-core/src',
    'apps/web-game/src/dev/harness',
    'tools/specification/catalog-v2',
  ]) {
    for (const file of readdirSync(join(root, folder), { recursive: true })
      .filter((f) => /\.(ts|mjs)$/.test(f))
      .sort()) {
      hash
        .update(folder + '/' + file.replaceAll('\\', '/'))
        .update(readFileSync(join(root, folder, file)));
    }
  }
  return 'catalog-sha256:' + hash.digest('hex');
}
export function resultsFor(cases, runs) {
  const expected = new Set(
    cases.flatMap((c) => c.bindings.map((b) => [c.id, c.version, b.bindingId].join('/'))),
  );
  for (const r of runs)
    assert(
      expected.delete([r.caseId, r.caseVersion, r.bindingId].join('/')),
      'Unexpected or duplicate binding ' + r.id,
    );
  assert.equal(expected.size, 0, 'Missing binding ' + [...expected].join(', '));
  return cases.map((c) => {
    const own = runs.filter((r) => r.caseId === c.id);
    return {
      id: c.id,
      version: c.version,
      status: caseStatus(own.flatMap((r) => r.outcomes.map((o) => o.verdict))),
    };
  });
}
export async function execute(catalog, { caseId } = {}) {
  const { d, reviewed, adapter, name } = catalog;
  const latest = currentCases(d.cases);
  const cases = latest.filter((c) => c.state === 'READY' && (!caseId || caseId === c.id));
  if (caseId) assert(cases.length, 'No READY case ' + caseId);
  const build = fingerprint(d),
    recordedAt = new Date().toISOString();
  const runs = [],
    special = [],
    vitest = [];
  for (const c of cases) {
    const first = Math.min(...d.cases.filter((t) => t.id === c.id).map((t) => t.version));
    const approved = get(d.cases, c.id, reviewed[c.id] ?? first);
    for (const b of c.bindings) {
      const seed = b.seedId ? get(d.seeds, b.seedId, b.seedVersion) : null;
      const checks = b.assertionRefs.map((a) => ({
        id: a.assertionId,
        ...get(d.assertions, a.assertionId, a.version).rule,
      }));
      const single = { ...c, bindings: [b] };
      const manual = checks.every((a) => a.kind === 'MANUAL');
      let outcomes;
      const hash = createHash('sha256').update(build);
      function read(file) {
        const bytes = readFileSync(join(root, file));
        hash.update(bytes);
        return bytes;
      }
      if (!manual && approved.action !== c.action) {
        outcomes = checks.map((a) => ({
          assertionId: a.id,
          verdict: 'BLOCKED',
          actual: 'Action changed, automation review required: ' + c.id,
          evidence: [],
        }));
      } else if (manual) {
        outcomes = checks.map((a) => ({
          assertionId: a.id,
          verdict: 'NOT_RUN',
          actual: '수동 확인 대기',
          evidence: [],
        }));
      } else if (checks[0]?.kind === 'BROWSER') {
        const file = 'tools/specification/town-browser.mjs';
        const { id, probe } = checks[0];
        read(file);
        for (const path of readdirSync(join(root, 'apps/web-game/src'), { recursive: true })
          .filter((f) => /\.(css|ts)$/.test(f) && !f.endsWith('.test.ts'))
          .sort())
          read(join('apps/web-game/src', path));
        const result = spawnSync(process.execPath, [file, probe], {
          cwd: root,
          encoding: 'utf8',
          windowsHide: true,
          timeout: 110000,
        });
        if (result.error) throw result.error;
        const message = result.stdout.split(/\r?\n/).find((line) => /^(PASS|FAIL) /.test(line));
        if (!message || (result.status !== 0 && !message.startsWith('FAIL ')))
          throw Error('Browser unavailable: ' + result.stdout + result.stderr);
        outcomes = [
          {
            assertionId: id,
            verdict: result.status === 0 && message.startsWith('PASS ') ? 'PASS' : 'FAIL',
            actual: message,
            evidence: [file + '#' + probe],
          },
        ];
      } else if (checks.some((a) => a.kind === 'VITEST')) {
        vitest.push(single);
        continue;
      } else if (adapter?.handles(seed)) {
        special.push(single);
        continue;
      } else {
        assert(seed, 'Unsupported binding ' + c.id);
        outcomes = seed.world
          ? await checkWorld(seed, checks, read)
          : checkScene(seed, checks, read);
      }
      runs.push({
        caseId: c.id,
        caseVersion: c.version,
        bindingId: b.bindingId,
        recordedAt,
        build: 'inputs-sha256:' + hash.digest('hex'),
        outcomes,
      });
    }
  }
  if (special.length) runs.push(...(await adapter.run({ d, cases: special, build, recordedAt })));
  runs.push(...runVitest(vitest, d.assertions, build));
  for (const r of runs) r.id = 'RUN-' + r.caseId + '-' + randomUUID().toUpperCase();
  const statuses = resultsFor(cases, runs);
  validate({ ...d, results: [...d.results, ...runs] });
  const counts = { PASS: 0, PARTIAL: 0, NOT_RUN: 0, FAIL: 0 };
  for (const { status } of statuses) counts[status] = (counts[status] ?? 0) + 1;
  return {
    name,
    runs,
    statuses,
    counts,
    excluded: latest.filter((c) => c.state !== 'READY').length,
  };
}
export function append(catalog, runs) {
  if (!runs.length) return;
  const { d, dir } = catalog;
  const updated = { ...d, results: [...d.results, ...runs] };
  validate(updated);
  const file = join(dir, 'results.json'),
    temp = file + '.' + randomUUID() + '.tmp';
  try {
    writeFileSync(temp, JSON.stringify(updated.results, null, 2) + '\n', { flag: 'wx' });
    for (const k of keys)
      assert.deepEqual(json(join(dir, k + '.json')), d[k], 'Catalog changed during run: ' + k);
    renameSync(temp, file);
  } finally {
    if (existsSync(temp)) unlinkSync(temp);
  }
}
export async function cli(args) {
  try {
    process.chdir(root);
    const [name, ...options] = args;
    if (name === '--init') {
      assert.equal(options.length, 1, '--init fg-NN');
      console.log(init(options[0].toLowerCase()));
      return;
    }
    if (name === '--list') {
      console.log(groups().join('\n'));
      return;
    }
    const opts = {};
    for (let i = 0; i < options.length; i++) {
      const arg = options[i];
      if (arg === '--case') {
        opts.caseId = options[++i];
        assert(opts.caseId?.startsWith('CASE-'), 'Expected CASE id');
      } else if (['--record', '--strict', '--validate'].includes(arg)) opts[arg.slice(2)] = true;
      else throw Error('Unknown option ' + arg);
    }
    assert(!(opts.validate && (opts.record || opts.caseId || opts.strict)), 'Use --validate alone');
    assert(!(name === '--all' && opts.caseId), 'Select a group for --case');
    const names = name === '--all' ? groups() : [name?.toLowerCase()];
    assert(
      names.length && names[0],
      'Usage: node tools/specification/catalog-v2/run.mjs fg-NN|examples|--all|--list [--validate | --case CASE-ID --record --strict]',
    );
    const catalogs = await Promise.all(names.map((n) => openCatalog(n)));
    checkIds(catalogs);
    const completed = [];
    for (const cat of catalogs) {
      if (opts.validate) {
        console.log(cat.name, 'validated', currentCases(cat.d.cases).length);
        continue;
      }
      const result = await execute(cat, opts);
      const { runs, statuses, counts, excluded } = result;
      console.log(
        cat.name,
        JSON.stringify({
          cases: statuses.length,
          excluded,
          bindings: runs.length,
          outcomes: runs.flatMap((r) => r.outcomes).length,
          counts,
        }),
      );
      for (const row of statuses)
        if (row.status !== 'PASS' || opts.caseId) console.log(row.id, row.status);
      for (const r of runs)
        for (const o of r.outcomes)
          if (opts.caseId || !['PASS', 'NOT_RUN'].includes(o.verdict))
            console.log(r.caseId, r.bindingId, o.assertionId, o.verdict, o.actual);
      if (
        statuses.some((r) => !['PASS', 'PARTIAL', 'NOT_RUN'].includes(r.status)) ||
        (opts.strict && (!statuses.length || counts.PASS !== statuses.length))
      )
        process.exitCode = 1;
      completed.push({ cat, runs });
    }
    if (opts.record) for (const { cat, runs } of completed) append(cat, runs);
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url))
  await cli(process.argv.slice(2));
