import { it, expect } from 'vitest';
import {
  createPlay,
  MVP_STAGE,
  queryFacilityLabor,
  setWorkerTarget,
  storedQuantity,
  totalQuantity,
} from 'game-core';
import { slot } from '../apps/web-game/src/dev/harness/seeds/fg09';
import { resourceHudEntries } from '../apps/web-game/src/presentation/resource-hud';

function opening() {
  return createPlay(MVP_STAGE, { playId: 'opening' });
}
it('E09 starts without gathering sources and counts only initial storage', () => {
  const s = opening();
  expect(s.logistics.sources).toEqual([]);
  expect(s.economy.storage.map((f) => f.facilityId)).toEqual(['storage-1']);
  expect(
    s.stage.resourceCatalog.map(({ id }) => [id, storedQuantity(s, id), totalQuantity(s, id)]),
  ).toEqual([
    ['wood', 24, 24],
    ['stone', 16, 16],
    ['food', 8, 8],
  ]);
});
it('projects opening stock into labeled HUD rows', () => {
  const s = opening();
  expect(
    resourceHudEntries(
      s.stage.resourceCatalog.map(({ id }) => ({ id, quantity: storedQuantity(s, id) })),
    ),
  ).toEqual([
    { id: 'wood', label: 'Wood', quantity: 24 },
    { id: 'stone', label: 'Stone', quantity: 16 },
    { id: 'food', label: 'Food', quantity: 8 },
  ]);
});
it('E06 assigns the sole worker once and releases the assignment', () => {
  const stage = slot.createStage();
  let s = createPlay(
    {
      ...stage,
      initialFacilities: [
        ...(stage.initialFacilities ?? []),
        { id: 'second', kind: 'test-gather', anchor: { x: 1, y: 1 }, rotation: 0 },
      ],
    },
    { playId: 'one' },
  );
  function set(id: string, target: number) {
    const r = setWorkerTarget(s, id, target);
    if (!r.ok) throw Error(r.reason);
    s = r.state;
  }
  const assigned = () =>
    ['gather-1', 'second'].map((id) => queryFacilityLabor(s, id)?.generalAssignedIds);
  set('gather-1', 1);
  set('second', 1);
  expect(assigned()).toEqual([['resident-1'], []]);
  set('second', 0);
  set('gather-1', 0);
  expect(assigned()).toEqual([[], []]);
});
