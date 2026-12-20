import { createPlay, MVP_STAGE, totalQuantity } from 'game-core';
import { describe, expect, it } from 'vitest';

import { campaignStage, openingTownStage } from './campaign';
import { GameSession } from './game-session';
import { restoreTownPlay, productTownBalance } from './town-balance';
import { townStage } from './town';
import { showcaseMorningStage } from '../dev/showcase-morning';

describe('village query surface', () => {
  it('keeps MVP and village-nine births off and enables campaign births', () => {
    expect(townStage(MVP_STAGE, false).birthChancePerDay).toBe(0);
    expect(townStage(showcaseMorningStage(), true).birthChancePerDay).toBe(0);
    expect(openingTownStage(null).birthChancePerDay).toBe(0);
    expect(campaignStage('island-1').birthChancePerDay).toBe(0.2);
    expect(campaignStage('island-1').adultAtMinute).toBe(2880);
    expect(
      campaignStage('island-1').residents.every((resident) => (resident.bornAtMinute ?? 0) < 0),
    ).toBe(true);
  });

  it('exposes stock categories without counting reservations twice', () => {
    const session = GameSession.newPlay('stock', townStage(MVP_STAGE, false));
    const all = session.queryStock('all');
    const food = session.queryStock('food');
    const raw = session.queryStock('raw');
    const processed = session.queryStock('processed');

    expect(all.map((item) => item.id)).toEqual(session.queryResources().map((item) => item.id));
    expect(food.every((item) => item.category === 'food')).toBe(true);
    expect(raw.map((item) => item.id)).toEqual(['wood', 'stone']);
    expect(processed.map((item) => item.id)).toEqual(['plank']);
    expect(all.find((item) => item.id === 'wood')).toMatchObject({
      title: '목재',
      category: 'raw',
      quantity: totalQuantity(session.readState(), 'wood'),
    });
    expect(food.length + raw.length + processed.length).toBe(all.length);
  });

  it('restores missing health and reports village stats from the session', () => {
    const session = GameSession.newPlay('stats', campaignStage('island-1'));
    const stats = session.queryVillageStats();
    expect(stats.population).toBe(3);
    expect(stats.adults).toBe(3);
    expect(session.queryHappiness().overall).toBe(stats.happiness);
    expect(session.queryHealth()).toEqual(
      expect.arrayContaining([expect.objectContaining({ health: 100 })]),
    );

    const saved = { ...session.readState() };
    delete (saved as { health?: unknown }).health;
    const restored = restoreTownPlay(saved, productTownBalance('island-1'));
    expect(restored.health?.residents).toHaveLength(3);
    expect(restored.health?.residents.every((record) => record.health === 100)).toBe(true);
    expect(
      createPlay(campaignStage('island-1'), { playId: 'fresh' }).health?.residents,
    ).toHaveLength(3);
  });
});
