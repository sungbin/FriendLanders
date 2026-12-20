import { createPlay, dayPhase, MVP_STAGE, storageCapacityVolume } from 'game-core';
import { describe, expect, it } from 'vitest';

import productDocument from '../../../../packages/game-content/src/town-balance.json';
import { loadTownBalanceDocument, productTownBalance, resolveTownBalance } from './town-balance';
import { townStage } from './town';

function clockMinute(value: string) {
  const [hours, minutes] = value.split(':').map(Number);
  return hours! * 60 + minutes!;
}

describe('product town-balance.json', () => {
  it('loads the product JSON through the same resolver the town play uses', () => {
    const before = JSON.stringify(loadTownBalanceDocument());
    const resolved = resolveTownBalance(loadTownBalanceDocument(), 'mvp-single-city');
    const stage = townStage(MVP_STAGE, false);
    const play = createPlay(stage, { playId: 'balance-product' });

    expect(resolved.schemaVersion).toBe(productDocument.schemaVersion);
    expect(resolved.realSecondsPerDay).toBe(productDocument.defaults.realSecondsPerDay);
    expect(resolved.ticksPerDay).toBe(productDocument.defaults.ticksPerDay);
    expect(resolved.workStartMinute).toBe(clockMinute(productDocument.defaults.workStart));
    expect(resolved.workEndMinute).toBe(clockMinute(productDocument.defaults.workEnd));
    expect(resolved.sleepStartMinute).toBe(clockMinute(productDocument.defaults.sleepStart));
    expect(resolved.sleepEndMinute).toBe(clockMinute(productDocument.defaults.sleepEnd));
    expect(resolved.storage.sharedCapacityVolume).toBe(
      productDocument.defaults.storage.sharedCapacityVolume,
    );
    expect(resolved.storage.slotCount).toBe(productDocument.defaults.storage.slotCount);
    expect(stage.realSecondsPerDay).toBe(productDocument.defaults.realSecondsPerDay);
    expect(stage.storageCatalog[0]?.sharedCapacityVolume).toBe(
      productDocument.defaults.storage.sharedCapacityVolume,
    );
    expect(storageCapacityVolume(play, 'storage-1')).toBe(
      productDocument.defaults.storage.sharedCapacityVolume,
    );
    expect(dayPhase(play.stage, resolved.workStartMinute)).toBe('work');
    expect(JSON.stringify(loadTownBalanceDocument())).toBe(before);
  });

  it('keeps village-nine meal quantity while inheriting the other food defaults', () => {
    const resolved = productTownBalance('village-nine');
    expect(resolved.food.mealQuantity).toBe(
      productDocument.stages['village-nine'].food.mealQuantity,
    );
    expect(resolved.food.satietyGameMinutes.wheat).toBe(
      productDocument.defaults.food.satietyGameMinutes.wheat,
    );
    expect(resolved.storage.sharedCapacityVolume).toBe(
      productDocument.defaults.storage.sharedCapacityVolume,
    );
    expect(resolved.realSecondsPerDay).toBe(productDocument.defaults.realSecondsPerDay);
  });

  it('does not apply town JSON onto the independent MVP fixture', () => {
    expect(MVP_STAGE.storageCatalog[0]?.sharedCapacityVolume).toBeUndefined();
    expect(MVP_STAGE.storageCatalog[0]?.slotCount).toBe(3);
    const play = createPlay(MVP_STAGE, { playId: 'mvp-untouched' });
    expect(storageCapacityVolume(play, 'storage-1')).toBe(120);
  });

  it('records the current product warehouse and day length from the JSON file', () => {
    expect(productDocument.defaults.realSecondsPerDay).toBe(60);
    expect(productDocument.defaults.storage.sharedCapacityVolume).toBe(240);
    expect(productDocument.defaults.workStart).toBe('08:00');
    expect(productDocument.defaults.workEnd).toBe('17:00');
    expect(productDocument.defaults.sleepStart).toBe('23:00');
    expect(productDocument.defaults.sleepEnd).toBe('08:00');
  });
});
