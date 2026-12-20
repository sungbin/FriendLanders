import { describe, expect, it } from 'vitest';

import {
  CAMPAIGN_STORAGE_KEY,
  campaignIslandAccess,
  campaignStorageKey,
  campaignWorldEntries,
  emptyCampaignRecord,
  loadCampaignRecord,
  markStageCleared,
  memoryCampaignStorage,
  parseCampaignRecord,
  saveCampaignRecord,
} from './campaign-progress';

describe('campaign progress record', () => {
  it('preserves later clears when an older tab saves and rejects skipped prerequisites', () => {
    const store = memoryCampaignStorage();
    const first = markStageCleared(emptyCampaignRecord(), 'island-1');
    saveCampaignRecord(store, markStageCleared(first, 'island-2'));
    saveCampaignRecord(store, first);
    expect(campaignIslandAccess(loadCampaignRecord(store).record, '3')?.unlocked).toBe(true);
    expect(
      campaignIslandAccess(markStageCleared(emptyCampaignRecord(), 'island-2'), '3')?.unlocked,
    ).toBe(false);
  });
  it('opens only the first island on a fresh record', () => {
    const entries = campaignWorldEntries(emptyCampaignRecord());
    expect(entries.map((entry) => entry.status)).toEqual(['open', 'locked', 'locked']);
    expect(campaignIslandAccess(emptyCampaignRecord(), '2')?.reason).toMatch(/작은 어촌/);
  });

  it('unlocks the next island after a clear and keeps later clears', () => {
    const first = markStageCleared(emptyCampaignRecord(), 'island-1');
    expect(campaignWorldEntries(first).map((entry) => entry.status)).toEqual([
      'cleared',
      'open',
      'locked',
    ]);
    const second = markStageCleared(first, 'island-2');
    expect(campaignIslandAccess(second, '3')?.unlocked).toBe(true);
    expect(markStageCleared(second, 'island-1').cleared).toEqual(['island-1', 'island-2']);
  });

  it('ignores corrupt data and unknown ids without writing the user key', () => {
    expect(parseCampaignRecord('{').record.cleared).toEqual([]);
    expect(
      parseCampaignRecord('{"version":1,"cleared":["island-1","nope"]}').record.cleared,
    ).toEqual(['island-1']);
    const storage = memoryCampaignStorage({
      [CAMPAIGN_STORAGE_KEY]: '{"version":1,"cleared":["island-1"]}',
    });
    expect(loadCampaignRecord(storage).record.cleared).toEqual(['island-1']);
    expect(campaignStorageKey('?campaignStore=test')).toBe('friendlanders.campaign.v1.test');
    expect(campaignStorageKey('')).toBe(CAMPAIGN_STORAGE_KEY);
  });

  it('reports save failure and retries without dropping earlier clears', () => {
    const storage = memoryCampaignStorage();
    const record = markStageCleared(emptyCampaignRecord(), 'island-1');
    expect(saveCampaignRecord(storage, record).ok).toBe(true);
    const failing = {
      getItem: () => storage.getItem(CAMPAIGN_STORAGE_KEY),
      setItem: () => {
        throw new Error('quota');
      },
    };
    expect(saveCampaignRecord(failing, markStageCleared(record, 'island-2')).ok).toBe(false);
    expect(loadCampaignRecord(storage).record.cleared).toEqual(['island-1']);
    expect(saveCampaignRecord(storage, markStageCleared(record, 'island-2')).ok).toBe(true);
    expect(loadCampaignRecord(storage).record.cleared).toEqual(['island-1', 'island-2']);
  });
});
