import { createPlay, MVP_STAGE, storageCapacityVolume } from 'game-core';
import { describe, expect, it } from 'vitest';

import productDocument from '../../../../packages/game-content/src/town-balance.json';
import {
  loadTownBalanceDocument,
  resolveTownBalance,
  restoreTownPlay,
  TownBalanceError,
} from './town-balance';
import { townStage } from './town';

function cloneProduct(): Record<string, unknown> {
  return JSON.parse(JSON.stringify(productDocument)) as Record<string, unknown>;
}

describe('injected town balance values', () => {
  it('rejects a missing required default without reading a second loader', () => {
    const document = cloneProduct();
    const defaults = document.defaults as Record<string, unknown>;
    delete defaults.realSecondsPerDay;
    expect(() => resolveTownBalance(document, 'mvp-single-city')).toThrow(TownBalanceError);
    try {
      resolveTownBalance(document, 'mvp-single-city');
    } catch (error) {
      expect(error).toBeInstanceOf(TownBalanceError);
      expect(
        (error as TownBalanceError).issues.some((issue) =>
          issue.path.includes('realSecondsPerDay'),
        ),
      ).toBe(true);
    }
  });

  it('rejects a wrong type, an unknown key, and an out-of-range clock', () => {
    const typed = cloneProduct();
    (typed.defaults as Record<string, unknown>).gameMinutesPerCell = '15';
    expect(() => resolveTownBalance(typed, 'mvp-single-city')).toThrow(/gameMinutesPerCell/);

    const unknown = cloneProduct();
    (unknown.defaults as Record<string, unknown>).happiness = 1;
    expect(() => resolveTownBalance(unknown, 'mvp-single-city')).toThrow(/happiness/);

    const clock = cloneProduct();
    (clock.defaults as Record<string, unknown>).workStart = '8:00';
    expect(() => resolveTownBalance(clock, 'mvp-single-city')).toThrow(/workStart/);
  });

  it('rejects overlapping work and sleep windows and a day that is not 1440 ticks', () => {
    const overlap = cloneProduct();
    (overlap.defaults as Record<string, unknown>).workEnd = '23:30';
    expect(() => resolveTownBalance(overlap, 'mvp-single-city')).toThrow(/overlap|sleepStart/);

    const ticks = cloneProduct();
    (ticks.defaults as Record<string, unknown>).ticksPerDay = 1000;
    expect(() => resolveTownBalance(ticks, 'mvp-single-city')).toThrow(/ticksPerDay/);
  });

  it('rejects a mill buffer smaller than one production output', () => {
    expect(() =>
      resolveTownBalance(loadTownBalanceDocument(), 'mvp-single-city', {
        facilities: { 'test-mill': { outputResourceId: 'plank', outputCapacity: 0 } },
      }),
    ).toThrow(/outputCapacity/);
  });

  it('applies injected slot count, crop yield, tree wood, and food research onto the play stage', () => {
    const stage = townStage(MVP_STAGE, false, {
      storage: { slotCount: 7 },
      crops: { grain: { growthGameMinutes: 90, yieldQuantity: 2 } },
      trees: {
        pine: {
          growthGameMinutes: 20,
          woodQuantity: 3,
          fruitQuantity: 0,
          fruitRegenGameMinutes: 0,
        },
      },
      life: { foodResearchMinutes: 7 },
    });
    const play = createPlay(stage, { playId: 'stage-keys' });
    expect(play.stage.storageCatalog[0]?.slotCount).toBe(7);
    expect(play.stage.cropCatalog.find((crop) => crop.cropId === 'grain')?.yieldQuantity).toBe(2);
    expect(play.stage.treeCatalog.find((tree) => tree.speciesId === 'pine')?.woodQuantity).toBe(3);
    expect(play.stage.lifeFoodResearchMinutes).toBe(7);
  });

  it('treats an allowed zero as a present value rather than a missing key', () => {
    const resolved = resolveTownBalance(loadTownBalanceDocument(), 'mvp-single-city', {
      life: { wanderRadius: 0 },
      fieldTillGameMinutes: 0,
    });
    expect(resolved.life.wanderRadius).toBe(0);
    expect(resolved.fieldTillGameMinutes).toBe(0);
    expect(resolved.life.wanderWaitMinutes).toBe(
      resolveTownBalance(loadTownBalanceDocument(), 'mvp-single-city').life.wanderWaitMinutes,
    );
  });

  it('applies a stage override and keeps unspecified defaults', () => {
    const document = cloneProduct();
    document.stages = {
      'mvp-single-city': { storage: { sharedCapacityVolume: 301 } },
      'village-nine': { food: { mealQuantity: 1 } },
    };
    const town = resolveTownBalance(document, 'mvp-single-city');
    const nine = resolveTownBalance(document, 'village-nine');
    const defaults = resolveTownBalance(cloneProduct(), 'mvp-single-city');
    expect(town.storage.sharedCapacityVolume).toBe(301);
    expect(town.storage.slotCount).toBe(defaults.storage.slotCount);
    expect(town.realSecondsPerDay).toBe(defaults.realSecondsPerDay);
    expect(nine.storage.sharedCapacityVolume).toBe(defaults.storage.sharedCapacityVolume);
    expect(nine.food.satietyGameMinutes.apple).toBe(defaults.food.satietyGameMinutes.apple);
  });

  it('lets a caller override win over defaults and stage values', () => {
    const defaults = resolveTownBalance(loadTownBalanceDocument(), 'mvp-single-city');
    const stage = townStage(MVP_STAGE, false, {
      realSecondsPerDay: 30,
      storage: { sharedCapacityVolume: 480 },
    });
    expect(stage.realSecondsPerDay).toBe(30);
    expect(stage.gameMinutesPerCell).toBe(defaults.gameMinutesPerCell);
    expect(stage.storageCatalog[0]?.sharedCapacityVolume).toBe(480);
    const play = createPlay(stage, { playId: 'override-capacity' });
    expect(storageCapacityVolume(play, 'storage-1')).toBe(480);
  });

  it('keeps two plays independent when only one override changes', () => {
    const defaults = resolveTownBalance(loadTownBalanceDocument(), 'mvp-single-city');
    const first = createPlay(townStage(MVP_STAGE, false), { playId: 'play-a' });
    const second = createPlay(
      townStage(MVP_STAGE, false, { storage: { sharedCapacityVolume: 301 } }),
      { playId: 'play-b' },
    );
    expect(storageCapacityVolume(first, 'storage-1')).toBe(defaults.storage.sharedCapacityVolume);
    expect(storageCapacityVolume(second, 'storage-1')).toBe(301);
    expect(first.stage.realSecondsPerDay).toBe(defaults.realSecondsPerDay);
    expect(second.stage.realSecondsPerDay).toBe(defaults.realSecondsPerDay);
  });

  it('restores a save with its own capacity and fills only a missing shared field', () => {
    const defaults = resolveTownBalance(loadTownBalanceDocument(), 'mvp-single-city');
    const saved = createPlay(
      townStage(MVP_STAGE, false, { storage: { sharedCapacityVolume: 301 } }),
      { playId: 'saved-capacity' },
    );
    const restored = restoreTownPlay(saved, defaults);
    expect(storageCapacityVolume(restored, 'storage-1')).toBe(301);
    expect(restored.stage.storageCatalog[0]?.sharedCapacityVolume).toBe(301);

    const legacy = {
      ...saved,
      stage: {
        ...saved.stage,
        storageCatalog: saved.stage.storageCatalog.map((storage) => {
          const next = { ...storage };
          delete next.sharedCapacityVolume;
          return next;
        }),
      },
      economy: {
        ...saved.economy,
        storage: saved.economy.storage.map((facility) => ({
          facilityId: facility.facilityId,
          slots: facility.slots,
        })),
      },
    };
    const filled = restoreTownPlay(legacy, defaults);
    expect(filled.economy.storage[0]?.capacityVolume).toBe(defaults.storage.sharedCapacityVolume);
    expect(
      filled.economy.storage[0]?.slots.find((slot) => slot.resourceId === 'wood')?.quantity,
    ).toBe(24);
  });
});
