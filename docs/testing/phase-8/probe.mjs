import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { testMap } from '../../../tools/specification/catalog-v2/test-map.mjs';
const require = createRequire(import.meta.url);
const { createServer } = await import(
  pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] })).href
);
const vite = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: { 'game-core': resolve('packages/game-core/src/index.ts') } },
});
try {
  const core = await vite.ssrLoadModule('/packages/game-core/src/index.ts');
  const seeds = await vite.ssrLoadModule('/apps/web-game/src/dev/harness/seeds/fg09-hauls.ts');
  const { chooseStorage } = await vite.ssrLoadModule(
    '/packages/game-core/src/logistics/storage-target.ts',
  );
  const { edibleSupply } = await vite.ssrLoadModule('/packages/game-core/src/food/sources.ts');
  const ok = (r) => {
    if (!r.ok) throw Error(r.reason);
    return r.state;
  };
  const play = (d) => core.createPlay(d, { playId: 'phase8' });
  const model = JSON.parse(readFileSync('generated/traceability.json', 'utf8'));
  const pending = testMap('specifications', model).items.filter((c) => c.status === 'NOT_RUN');
  console.log(
    'NOT_RUN',
    pending.map((c) => c.legacy),
  );
  const q = play({ ...seeds.queue.createStage(), initialOutputBuffer: [] });
  console.log(
    'P1',
    q.stage.productionCatalog[0].outputCapacity,
    q.economy.storage.map((f) => f.facilityId),
    chooseStorage(q, q.residents[0], 'plank', new Set()),
  );
  let s = ok(core.setWorkerTarget(play(seeds.buffer.createStage()), 'mill-1', 2));
  const seen = new Set();
  let maxTasks = 0,
    maxCarries = 0;
  for (let i = 0; i < 300; i++) {
    s = ok(core.advance(s, 100));
    maxTasks = Math.max(maxTasks, s.production.tasks.length);
    maxCarries = Math.max(maxCarries, s.production.carries.length);
    for (const t of s.production.tasks) seen.add(t.id);
    if (i === 29) {
      const owner = s.production.carries[0]?.residentId;
      const task = s.production.tasks.find((t) => t.residentId === owner);
      if (!task || !owner) throw Error('no active carrier');
      const paused = ok(core.pause(s));
      const changed = core.reassignHaulWorker(
        paused,
        task.id,
        owner === 'resident-1' ? 'resident-2' : 'resident-1',
      );
      console.log('P2', task.id, owner, changed.ok, changed.reason);
    }
  }
  console.log(
    'P3',
    maxTasks,
    maxCarries,
    [...seen],
    core.storedQuantity(s, 'plank'),
    core.totalQuantity(s, 'plank'),
  );
  const base = play(seeds.recovery.createStage());
  const food = { resourceId: 'food', quantity: 1 };
  console.log(
    'P4',
    edibleSupply({
      ...base,
      logistics: { ...base.logistics, carries: [{ ...food, residentId: 'resident-1' }] },
    }),
    edibleSupply({
      ...base,
      economy: { ...base.economy, recoveries: [{ ...food, id: 'r', x: 1, y: 1 }] },
    }),
    edibleSupply({
      ...base,
      production: { ...base.production, outputBuffer: [{ ...food, facilityId: 'mill-1' }] },
    }),
  );
} finally {
  await vite.close();
}
