import test from 'node:test';
import assert from 'node:assert/strict';
import { openCatalog } from './run.mjs';
import { run } from './fg-07-adapter.mjs';

test('village 11 bindings replay independently in either order and reject mismatched checks', async () => {
  const { d } = await openCatalog('fg-07');
  const bindings = d.cases
    .filter((c) => c.id.startsWith('CASE-FG07-V11-') && c.version === 1)
    .flatMap((c) => c.bindings.map((b) => ({ ...c, bindings: [b] })));
  assert.equal(bindings.length, 6);
  const execute = (cases) => run({ d, cases, build: 'replay', recordedAt: '2026-12-19T00:00:00Z' });
  const forward = await execute(bindings);
  assert.deepEqual(await execute([...bindings].reverse()), [...forward].reverse());
  for (const row of forward) {
    assert.equal(row.outcomes.length, 2);
    assert.ok(row.outcomes.every((o) => o.verdict === 'PASS'));
  }
  const bad = structuredClone(bindings[0]);
  bad.bindings[0].assertionRefs[0].assertionId = 'ASSERT-FG07-V11-VACANT';
  await assert.rejects(execute([bad]), /Unknown village check/);
});
