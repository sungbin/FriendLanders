import { it, expect } from 'vitest';
import { villageHeader, villageWarnings, stockPanel, statsPanel } from './village-panel';
import type { VillageStats } from 'game-core';

it('labels each village metric separately', () => {
  const html = villageHeader(stats);
  expect(html.match(/role="tooltip"/g)).toHaveLength(4);
  for (const label of ['주택 수', '성인 인구', '전체 인구', '마을 행복도'])
    expect(html).toContain('>' + label + '<');
});
const stats: VillageStats = {
  houses: 0,
  adults: 3,
  children: 0,
  elderly: 0,
  population: 3,
  housingCapacity: 0,
  housed: 0,
  homeless: 3,
  unassigned: 2,
  satiated: 3,
  hungry: 0,
  starving: 0,
  averageSatiety: 100,
  averageHealth: 100,
  happiness: 65,
  happinessCategories: { housing: 0, population: 100, satiety: 100 },
};
it.each([
  [39, 'angry'],
  [40, 'neutral'],
  [69, 'neutral'],
  [70, 'happy'],
] as const)('shows the face at %i', (happiness, face) =>
  expect(villageHeader({ ...stats, happiness })).toContain('mood ' + face),
);
it('only shows the selected warning and removes resolved warnings', () => {
  const html = villageWarnings(stats, 'warn:idle');
  expect(html).toContain('주민 2명이 할 일이 없습니다.');
  expect(html).not.toContain('data-a="stats"');
  expect(villageWarnings({ ...stats, homeless: 0, unassigned: 0 }, 'warn:home')).toBe('');
});
it('switches between category details', () => {
  expect(statsPanel(stats, 'food')).toContain('굶주림');
  expect(statsPanel(stats, 'people')).toContain('어린이');
  expect(statsPanel(stats, 'housing')).toContain('거주 정원');
});
it('filters resource cards without showing logistics', () => {
  const html = stockPanel(
    [
      { id: 'wood', quantity: 24, title: '목재', category: 'raw' },
      { id: 'fish', quantity: 1, title: '생선', category: 'food' },
    ],
    'raw',
  );
  expect(html).toContain('목재');
  expect(html).not.toMatch(/생선|입고|창고/);
});
