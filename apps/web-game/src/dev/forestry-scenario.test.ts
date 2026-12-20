import {
  advance,
  createPlay,
  fellTree,
  pickFruit,
  plantTree,
  queryForestryCell,
  totalQuantity,
} from 'game-core';
import { describe, expect, it } from 'vitest';

import { forestryScenarioStage } from './forestry-scenario';

describe('forestry scenario', () => {
  it('starts with the quantities and species the Chrome check compares', () => {
    const state = createPlay(forestryScenarioStage(), { playId: 'dev' });
    expect(state.stage.treeCatalog.map((species) => species.speciesId)).toEqual(['pine', 'fruit']);
    expect(state.stage.treeCatalog[0]?.growthGameMinutes).toBe(60);
    expect(state.stage.treeCatalog[1]?.fruitRegenGameMinutes).toBe(state.stage.ticksPerDay);
    expect(state.stage.cropCatalog).toEqual([]);
    expect(totalQuantity(state, 'wood')).toBe(0);
    expect(totalQuantity(state, 'food')).toBe(0);
    expect(totalQuantity(state, 'stone')).toBe(1);
    expect(state.residents.map((resident) => resident.id)).toEqual(['resident-1', 'hero-1']);
    expect(state.time.minuteOfDay).toBe(8 * 60);
  });

  // The direct plant command is still not the forestry office.
  // v0.2 keeps that plant unit through 17:00, so these advances now reach a mature tree.
  // The office redesign remains a later phase.
  it('eats fruit on site for several days and can fell while the next fruit is growing', () => {
    let state = createPlay(forestryScenarioStage(), { playId: 'days' });
    state = plantTree(state, { x: 10, y: 8, speciesId: 'fruit' }).state;
    state = advance(state, 20_000).state;
    state = advance(state, 20_000).state;
    state = advance(state, 3_000).state;
    const treeId = state.forestry.trees[0]?.id ?? '';
    const grown = queryForestryCell(state, 10, 8);

    expect(
      grown.tree?.phase,
      JSON.stringify({
        day: state.time.day,
        minute: state.time.minuteOfDay,
        tree: grown.tree,
        task: grown.task,
        residents: state.residents.map((resident) => ({
          id: resident.id,
          status: resident.status,
          cell: resident.cell,
        })),
      }),
    ).toBe('mature');
    expect(
      state.food.residents.find((r) => r.residentId === 'resident-1')!.lastMealAt,
    ).toBeGreaterThan(480);
    expect(fellTree(state, treeId).ok).toBe(true);

    for (let cycle = 0; cycle < 4; cycle += 1) {
      const last = state.food.residents.find((r) => r.residentId === 'resident-1')!.lastMealAt;
      expect(pickFruit(state, treeId).ok).toBe(false);
      expect(totalQuantity(state, 'food')).toBe(0);
      expect(state.forestry.carries).toEqual([]);
      const hauled = queryForestryCell(state, 10, 8);
      expect(hauled.task, `cycle ${cycle} haul still on the cell`).toBeNull();
      expect(fellTree(state, treeId).ok, `cycle ${cycle} fell while fruit regrows`).toBe(true);
      expect(hauled.tree?.fruitReady, `cycle ${cycle} still ready`).toBe(false);
      for (
        let step = 0;
        step < 60 &&
        state.food.residents.find((r) => r.residentId === 'resident-1')?.lastMealAt === last;
        step++
      )
        state = advance(state, 5000).state;
      expect(
        state.food.residents.find((r) => r.residentId === 'resident-1')!.lastMealAt,
      ).toBeGreaterThanOrEqual(last + 1440);
    }

    expect(state.residents.map((resident) => resident.id)).toEqual(['resident-1']);
    expect(state.food.deceased).toEqual([
      expect.objectContaining({ residentId: 'hero-1', cause: 'starvation' }),
    ]);
    const next = queryForestryCell(state, 10, 8);
    expect(next.tree?.fruitReady).toBe(false);
    expect(pickFruit(state, treeId).ok).toBe(false);
  });
});
