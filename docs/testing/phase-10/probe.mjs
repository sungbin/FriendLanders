import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
const require = createRequire(import.meta.url);
const { createServer } = await import(
  pathToFileURL(require.resolve('vite', { paths: [require.resolve('vitest')] })).href
);
const v = await createServer({
  configFile: false,
  server: { middlewareMode: true, watch: null, hmr: false },
  optimizeDeps: { noDiscovery: true },
  resolve: { alias: { 'game-core': resolve('packages/game-core/src/index.ts') } },
});
try {
  const g = await v.ssrLoadModule('/packages/game-core/src/index.ts');
  const { interrupt, queue } = await v.ssrLoadModule(
    '/apps/web-game/src/dev/harness/seeds/fg09-hauls.ts',
  );
  const { slot } = await v.ssrLoadModule('/apps/web-game/src/dev/harness/seeds/fg09.ts');
  const ok = (r) => {
    if (!r.ok) throw Error(r.reason);
    return r.state;
  };
  const play = (d) => g.createPlay(d, { playId: 'probe10' });
  const step = (s, t) => ok(g.advance(s, t));
  const staff = (s, f, n) => ok(g.setWorkerTarget(s, f, n));
  for (const [seed, id, res] of [
    [slot, 'gather-1', 'wood'],
    [interrupt, 'mill-1', 'plank'],
  ]) {
    const snap = (s) => [
      s.economy.inboundReservations.length,
      s.production.carries.length + s.logistics.carries.length,
      g.storedQuantity(s, res),
    ];
    let s = staff(play(seed.createStage()), id, 1);
    for (let i = 0; i < 300; i++) {
      s = step(s, 10);
      if (s.economy.inboundReservations.length) {
        const t = staff(s, id, 0);
        console.log(id, 'before/now/20s', snap(s), snap(t), snap(step(t, 20000)));
        break;
      }
    }
  }
  let s = staff(
    staff(play({ ...queue.createStage(), initialStorage: [] }), 'mill-1', 1),
    'mill-2',
    1,
  );
  let last = '';
  for (let i = 0; i < 400; i++) {
    if (i === 150)
      s = ok(
        g.consumeStored(s, {
          facilityId: 'storage-1',
          slotId: 'storage-1:slot-1',
          resourceId: 'plank',
          quantity: 1,
        }),
      );
    s = step(s, 100);
    const line = JSON.stringify([
      s.production.outputBuffer.length,
      s.production.carries.length,
      s.economy.inboundReservations.length,
      s.economy.inboundWaits.length,
      g.storedQuantity(s, 'plank'),
      g.totalQuantity(s, 'plank'),
    ]);
    if (last !== line) console.log(i, line);
    last = line;
  }
} finally {
  await v.close();
}
