import { stockSlots } from './facts';
import { describe, expect, it } from 'vitest';

import { buildings, GROUP_IDS, TABS, tabById, tabDesc } from './catalog';
import {
  fruitSupported,
  LOAD_COUNTS,
  loadCaption,
  loadStage,
  RESOURCE_IDS,
  STACK_GOODS,
  STACK_QUANTITIES,
  stackCaption,
  STORAGE_SLOT_CAPACITY,
  TREE_SPECIES,
} from './facts';
import { fitTop, placeCells } from './layout';

describe('graphic showcase catalog', () => {
  it('registers every group with layout, resident, and playback flags', () => {
    expect(GROUP_IDS).toEqual([
      'G01',
      'G02',
      'G03',
      'G04',
      'G05',
      'G06',
      'G07',
      'G08',
      'G09',
      'G10',
    ]);
    expect(TABS).toHaveLength(10);
    for (const tab of TABS) {
      expect(tab.title.length).toBeGreaterThan(0);
      expect(tab.desc.length).toBeGreaterThan(0);
      expect(tab.layout.cols).toBeGreaterThan(0);
      expect(tab.layout.rows).toBeGreaterThan(0);
    }
    expect(tabById('G07').id).toBe('G07');
    expect(tabById('nope').id).toBe('G03');
    expect(tabById(null).resident).toBe(true);
    expect(TABS.find((tab) => tab.id === 'G03')?.playing).toBe(true);
    expect(TABS.find((tab) => tab.id === 'G07')?.playing).toBe(false);
    expect(tabDesc(TABS[0]!, 'child')).toContain('어린이');
  });

  it('places every station of a group on the shared grid', () => {
    const cells = placeCells(9, TABS[2]!.layout);
    expect(cells).toHaveLength(9);
    expect(new Set(cells.map((cell) => cell.x + ':' + cell.z)).size).toBe(9);
    expect(placeCells(6, TABS[1]!.layout)).toHaveLength(6);
    expect(placeCells(30, TABS[5]!.layout)).toHaveLength(30);
    expect(TABS[5]!.layout.cols).toBe(5);
    expect(TABS[5]!.layout.rows).toBe(6);
    expect(fitTop(cells, TABS[2]!.layout, 1200, 700, 1)).toBeGreaterThan(1);
  });

  it('keeps actual resource ids, storage capacity, and fruit species', () => {
    expect(RESOURCE_IDS).toEqual(['wood', 'stone', 'food']);
    expect(STORAGE_SLOT_CAPACITY).toBe(40);
    expect(LOAD_COUNTS.map((quantity) => loadStage(quantity))).toEqual([1, 1, 1, 1]);
    expect(loadCaption('wood', 9)).toBe('목재 · 9개 · 1단계');
    expect(TREE_SPECIES.map((species) => species.id)).toEqual(['pine', 'birch', 'fruit']);
    expect(fruitSupported('pine')).toBe(false);
    expect(fruitSupported('birch')).toBe(false);
    expect(fruitSupported('fruit')).toBe(true);
  });

  it('maps warehouse stack quantities onto empty and four authored tiers', () => {
    expect(STACK_GOODS.map((item) => item.id)).toEqual([
      'wood',
      'plank',
      'stone',
      'wheat',
      'carrot',
      'apple',
    ]);
    expect(STACK_QUANTITIES.map((quantity) => loadStage(quantity))).toEqual([0, 1, 2, 3, 4]);
    expect(stackCaption('원목', 0)).toBe('원목 · 빈 상태');
    expect(stackCaption('사과', 40)).toBe('사과 · 4단계');
  });
});

it('G05 fits all buildings and both state examples, including the 2×3 forestry office', () => {
  const { cols, rows } = tabById('G05').layout;
  expect(buildings['forestry-office']).toEqual(['임업소', 2, 3]);
  expect(cols * rows).toBeGreaterThanOrEqual(Object.keys(buildings).length + 4);
});

it('limits filtering to the warehouse and leaves nursery beds independent of stock', () => {
  for (const id of ['apple', 'plank']) {
    expect(stockSlots('storage', id)).toEqual([[id, 'stored']]);
    expect(stockSlots('test-mill', id)).toEqual([
      ['wood', 'input'],
      ['plank', 'output'],
    ]);
    expect(stockSlots('forestry-office', id)).toEqual([]);
    expect(stockSlots('simple-facility', id)).toEqual([]);
  }
  expect(stockSlots('storage', 'all')).toHaveLength(6);
});
