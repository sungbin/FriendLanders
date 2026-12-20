import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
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
  // Isolate batch size and local capacity. No new supply orders or consumers.
  const { cycle } = await vite.ssrLoadModule(
    '/apps/web-game/src/dev/harness/seeds/fg07-production.ts',
  );
  const core = await vite.ssrLoadModule('/packages/game-core/src/index.ts');
  const { chooseStorage } = await vite.ssrLoadModule(
    '/packages/game-core/src/logistics/storage-target.ts',
  );
  for (const [name, capacity, batch, wood] of [
    ['external-only', 1, 2, 1],
    ['local-control', 2, 2, 1],
    ['spare-room', 4, 1, 2],
  ]) {
    const stage = cycle.createStage();
    const recipe = {
      ...stage.productionCatalog[0],
      outputCapacity: capacity,
      outputs: [{ resourceId: 'plank', quantity: batch }],
    };
    const state = cycle.setup(
      core.createPlay(
        {
          ...stage,
          initialStorage: [{ ...stage.initialStorage[0], quantity: wood }],
          productionCatalog: [recipe],
        },
        { playId: name },
      ),
    );
    const eligible = chooseStorage(state, state.residents[0], 'plank', new Set(['mill-1']));
    const slot = core.inboundCapacity(state, 'storage-1', 'storage-1:slot-2');
    const { result, events } = core.advanceWithProductionTrace(state, 30000);
    if (!result.ok) throw Error(result.reason);
    const end = cycle.sample(result.state);
    const sequence = events.map((e) => e.kind);
    if (eligible?.facilityId !== 'storage-1' || slot.availableIncomingVolume < batch)
      throw Error('Invalid warehouse fixture');
    const commits = sequence.flatMap((e, i) => (e === 'commit' ? [i] : []));
    const pickup = sequence.indexOf('pickup');
    const ok =
      name === 'spare-room'
        ? commits.length === 2 && pickup < 0 && end.buffer === 2 && end.storedPlank === 0
        : commits.length === 1 &&
          end.wood === 0 &&
          end.plank === batch &&
          (name === 'external-only'
            ? end.storedPlank === batch &&
              sequence.join(',') === 'reserved,reserved,start,commit,pickup,deposit,pickup,deposit'
            : end.buffer === batch && pickup < 0);
    const requirement = name === 'spare-room' ? 'SR-09-003' : 'SR-07-004';
    console.log(
      JSON.stringify({
        name,
        requirement,
        verdict: ok ? 'PASS' : 'FAIL',
        capacity,
        batch,
        wood,
        eligible: eligible.facilityId,
        free: slot.availableIncomingVolume,
        end,
        sequence,
      }),
    );
    if (!ok) process.exitCode = 1;
  }
} finally {
  await vite.close();
}
