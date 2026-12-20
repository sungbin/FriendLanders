import { expect, it } from 'vitest';
import { cancelTargets, createPlay } from 'game-core';
import { opening } from '../apps/web-game/src/dev/eleven-plan';

it('protects the last finished workshop across batch and pending demolition requests', () => {
  const stage = opening('remove').stage;
  const second = {
    id: 'builders-2',
    kind: 'builders-workshop',
    anchor: { x: 6, y: 6 },
    rotation: 0 as const,
  };
  const a = { type: 'facility', id: 'builders', x: 9, y: 6 };
  const b = { type: 'facility', id: second.id, ...second.anchor };
  const single = createPlay(stage, { playId: 'one' });
  expect(cancelTargets(single, [a]) === null).toBe(true);
  const pair = createPlay(
    { ...stage, initialFacilities: [...stage.initialFacilities, second] },
    { playId: 'two' },
  );
  expect(cancelTargets(pair, [a, b]) === null).toBe(true);
  expect(pair.constructionProgress.demolitions ?? []).toEqual([]);
  const pending = cancelTargets(pair, [b]);
  expect(pending?.constructionProgress.demolitions).toHaveLength(1);
  expect(cancelTargets(pending!, [a]) === null).toBe(true);
  expect(pending!.constructionProgress.demolitions?.map((job) => job.targetId)).toEqual([b.id]);
});
