import { execFileSync } from 'node:child_process';
import { readFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
import assert from 'node:assert/strict';
import { root, get } from './validate.mjs';

export function runVitest(cases, assertions, build) {
  // Retry only collection/startup file locks. Completed assertion failures are never retried.
  for (let attempt = 0; ; attempt++) {
    try {
      return runOnce(cases, assertions, build);
    } catch (error) {
      if (attempt >= 2 || !error.collectionLock) throw error;
      console.warn('Vitest collection locked, retrying group', attempt + 1, error.message);
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000 * (attempt + 1));
    }
  }
}
function collectionError(error) {
  if (/\bEBUSY\b|os error 32/.test(error.message)) error.collectionLock = true;
  return error;
}
function runOnce(cases, assertions, build) {
  const jobs = [];
  for (const c of cases)
    for (const b of c.bindings) {
      const rules = b.assertionRefs.map((a) => get(assertions, a.assertionId, a.version));
      if (!rules.some((a) => a.rule.kind === 'VITEST')) continue;
      assert(
        !b.seedId && rules.every((a) => a.rule.kind === 'VITEST'),
        'Vitest requires an isolated binding with its own fixture',
      );
      jobs.push({ c, b, rules });
    }
  if (!jobs.length) return [];
  const files = [...new Set(jobs.flatMap((j) => j.rules.map((a) => a.rule.file)))];
  const dir = mkdtempSync(join(tmpdir(), 'catalog-vitest-'));
  try {
    const report = join(dir, 'result.json');
    let failure;
    try {
      execFileSync(
        process.execPath,
        [
          join(root, 'node_modules/vitest/vitest.mjs'),
          'run',
          process.platform === 'win32' ? '--maxWorkers=1' : '--maxWorkers=3',
          '--reporter=json',
          '--outputFile=' + report,
          ...files,
        ],
        { cwd: root, encoding: 'utf8' },
      );
    } catch (e) {
      failure = e;
    }
    let data;
    try {
      data = JSON.parse(readFileSync(report, 'utf8'));
    } catch (error) {
      throw collectionError(failure ?? error);
    }
    // Show collection errors before trying to bind individual test titles.
    for (const suite of data.testResults) {
      if (suite.status === 'failed' && !suite.assertionResults.length && suite.message)
        throw collectionError(new Error(suite.name + ' ' + suite.message));
    }
    const stamp = new Date().toISOString();
    const hash = createHash('sha256').update(build).update(JSON.stringify(jobs));
    for (const file of files) hash.update(readFileSync(join(root, file)));
    const signature = 'vitest-sha256:' + hash.digest('hex');
    const runs = jobs.map(({ c, b, rules }) => ({
      id: ['RUN', c.id, b.bindingId.toUpperCase().replaceAll('_', '-'), Date.parse(stamp)].join(
        '-',
      ),
      caseId: c.id,
      caseVersion: c.version,
      bindingId: b.bindingId,
      recordedAt: stamp,
      build: signature,
      outcomes: rules.map(({ id, rule }) => {
        const hits = data.testResults
          .filter((t) => resolve(root, t.name) === resolve(root, rule.file))
          .flatMap((t) => t.assertionResults)
          .filter((t) => t.title === rule.testName);
        assert.equal(hits.length, 1, 'Missing or ambiguous Vitest title ' + rule.testName);
        const hit = hits[0];
        return {
          assertionId: id,
          verdict: hit.status === 'passed' ? 'PASS' : hit.status === 'failed' ? 'FAIL' : 'NOT_RUN',
          actual: hit.status + ' ' + hit.fullName + ' ' + hit.failureMessages.join(' '),
          evidence: [rule.file + '#' + rule.testName],
        };
      }),
    }));
    if (failure && !runs.some((r) => r.outcomes.some((o) => o.verdict === 'FAIL'))) throw failure;
    return runs;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
