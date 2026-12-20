// Village 11 issues commands between ticks. Use the same replay and verdicts as the viewer.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { get, root } from './validate.mjs';
const file = 'apps/web-game/src/dev/harness/seeds/fg07-eleven.ts';
const plan = 'apps/web-game/src/dev/eleven-plan.ts';
export function handles(seed) {
  return seed?.world?.module === file;
}
export async function run({ d, cases, build, recordedAt }) {
  const require = createRequire(import.meta.url);
  const { createServer } = await import(
    pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] })).href
  );
  const vite = await createServer({
    root,
    configFile: false,
    server: { middlewareMode: true, watch: null, hmr: false },
    optimizeDeps: { noDiscovery: true },
    resolve: { alias: { 'game-core': resolve(root, 'packages/game-core/src/index.ts') } },
  });
  try {
    const seeds = await vite.ssrLoadModule('/' + file);
    // The runner fingerprints the harness and core, but the shared plan lives outside the harness.
    const signature =
      'inputs-sha256:' +
      createHash('sha256')
        .update(build)
        .update(readFileSync(resolve(root, plan)))
        .digest('hex');
    return cases.map((c) => {
      const [b] = c.bindings;
      const seed = get(d.seeds, b.seedId, b.seedVersion);
      const source = seeds[seed.world.export];
      assert.equal(source.id, seed.id);
      assert.equal(source.version, seed.version);
      assert.equal(source.caseId, c.id);
      assert.equal(source.mode, b.bindingId);
      const observations = source.observe();
      const outcomes = b.assertionRefs.map(({ assertionId, version }) => {
        const { rule } = get(d.assertions, assertionId, version);
        assert.equal(rule.kind, 'WORLD_CHECK');
        assert(Object.hasOwn(observations, rule.checkId), 'Unknown village check ' + rule.checkId);
        const { pass, actual, evidence } = observations[rule.checkId];
        assert(typeof pass === 'boolean' && actual && evidence.length);
        return {
          assertionId,
          verdict: pass ? 'PASS' : 'FAIL',
          actual,
          evidence: [seed.id + ' v' + seed.version + ' · ' + plan, ...evidence],
        };
      });
      return {
        caseId: c.id,
        caseVersion: c.version,
        bindingId: b.bindingId,
        build: signature,
        recordedAt,
        outcomes,
      };
    });
  } finally {
    await vite.close();
  }
}
