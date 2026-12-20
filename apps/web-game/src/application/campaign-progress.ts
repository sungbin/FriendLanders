import {
  CAMPAIGN_MAPS,
  campaignMapByIslandId,
  campaignMapByStageId,
  type CampaignMap,
} from '../../../../packages/game-content/src/maps';

export const CAMPAIGN_STORAGE_KEY = 'friendlanders.campaign.v1';
export const CAMPAIGN_TEST_STORAGE_KEY = 'friendlanders.campaign.v1.test';
export const CAMPAIGN_RECORD_VERSION = 1;

export type CampaignRecord = {
  version: typeof CAMPAIGN_RECORD_VERSION;
  cleared: readonly string[];
};

export type CampaignStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type CampaignLoadResult = {
  record: CampaignRecord;
  warning: string | null;
};

export type CampaignSaveResult = { ok: true } | { ok: false; reason: string };

export type CampaignStageAccess = {
  map: CampaignMap;
  unlocked: boolean;
  cleared: boolean;
  status: 'locked' | 'open' | 'cleared';
  reason: string | null;
};

const KNOWN_STAGE_IDS = new Set(CAMPAIGN_MAPS.map((map) => map.stageId));

export function emptyCampaignRecord(): CampaignRecord {
  return { version: CAMPAIGN_RECORD_VERSION, cleared: [] };
}

export function campaignStorageKey(search = ''): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return params.get('campaignStore') === 'test' ? CAMPAIGN_TEST_STORAGE_KEY : CAMPAIGN_STORAGE_KEY;
}

export function browserCampaignStorage(): CampaignStorage | null {
  try {
    if (typeof localStorage === 'undefined') return null;
    return localStorage;
  } catch {
    return null;
  }
}

function knownCleared(ids: readonly unknown[]): string[] {
  const seen = new Set<string>();
  const cleared: string[] = [];
  for (const id of ids) {
    if (typeof id !== 'string' || !KNOWN_STAGE_IDS.has(id) || seen.has(id)) continue;
    seen.add(id);
    cleared.push(id);
  }
  return cleared;
}

export function parseCampaignRecord(raw: string | null): CampaignLoadResult {
  if (raw === null || raw === '') {
    return { record: emptyCampaignRecord(), warning: null };
  }

  try {
    const parsed = JSON.parse(raw) as { version?: unknown; cleared?: unknown };
    if (parsed.version !== CAMPAIGN_RECORD_VERSION || !Array.isArray(parsed.cleared)) {
      return {
        record: emptyCampaignRecord(),
        warning: '캠페인 기록을 읽지 못해 처음부터 다시 표시합니다.',
      };
    }
    const cleared = knownCleared(parsed.cleared);
    const dropped = parsed.cleared.length !== cleared.length;
    return {
      record: { version: CAMPAIGN_RECORD_VERSION, cleared },
      warning: dropped ? '알 수 없는 스테이지 기록은 무시했습니다.' : null,
    };
  } catch {
    return {
      record: emptyCampaignRecord(),
      warning: '캠페인 기록이 손상되어 처음부터 다시 표시합니다.',
    };
  }
}

export function loadCampaignRecord(
  storage: CampaignStorage | null,
  key = CAMPAIGN_STORAGE_KEY,
): CampaignLoadResult {
  if (storage === null) {
    return {
      record: emptyCampaignRecord(),
      warning: '캠페인 기록을 저장할 수 없습니다.',
    };
  }
  try {
    return parseCampaignRecord(storage.getItem(key));
  } catch {
    return {
      record: emptyCampaignRecord(),
      warning: '캠페인 기록을 읽지 못했습니다.',
    };
  }
}

export function saveCampaignRecord(
  storage: CampaignStorage | null,
  record: CampaignRecord,
  key = CAMPAIGN_STORAGE_KEY,
): CampaignSaveResult {
  if (storage === null) {
    return { ok: false, reason: '캠페인 기록을 저장할 수 없습니다.' };
  }
  try {
    const previous = parseCampaignRecord(storage.getItem(key)).record;
    storage.setItem(
      key,
      JSON.stringify({
        version: CAMPAIGN_RECORD_VERSION,
        cleared: knownCleared([...previous.cleared, ...record.cleared]),
      }),
    );
    return { ok: true };
  } catch {
    return { ok: false, reason: '캠페인 기록 저장에 실패했습니다. 다시 시도해 주세요.' };
  }
}

export function markStageCleared(record: CampaignRecord, stageId: string): CampaignRecord {
  if (!KNOWN_STAGE_IDS.has(stageId) || record.cleared.includes(stageId)) return record;
  return { version: CAMPAIGN_RECORD_VERSION, cleared: [...record.cleared, stageId] };
}

export function isStageCleared(record: CampaignRecord, stageId: string): boolean {
  return record.cleared.includes(stageId);
}

export function isStageUnlocked(record: CampaignRecord, stageId: string): boolean {
  const map = campaignMapByStageId(stageId);
  if (map === undefined) return false;
  if (map.prerequisiteStageId === null) return true;
  return (
    record.cleared.includes(map.prerequisiteStageId) &&
    isStageUnlocked(record, map.prerequisiteStageId)
  );
}

export function campaignStageAccess(record: CampaignRecord, stageId: string): CampaignStageAccess {
  const map = campaignMapByStageId(stageId);
  if (map === undefined) {
    throw new RangeError(`Unknown campaign stage ${stageId}.`);
  }
  const cleared = isStageCleared(record, stageId);
  const unlocked = isStageUnlocked(record, stageId);
  if (!unlocked) {
    const previous = campaignMapByStageId(map.prerequisiteStageId ?? '');
    return {
      map,
      unlocked: false,
      cleared: false,
      status: 'locked',
      reason: previous
        ? `${previous.title}을 먼저 클리어해야 합니다.`
        : '이전 스테이지를 먼저 클리어해야 합니다.',
    };
  }
  return {
    map,
    unlocked: true,
    cleared,
    status: cleared ? 'cleared' : 'open',
    reason: null,
  };
}

export function campaignIslandAccess(
  record: CampaignRecord,
  islandId: string | null,
): CampaignStageAccess | undefined {
  const map = campaignMapByIslandId(islandId);
  return map === undefined ? undefined : campaignStageAccess(record, map.stageId);
}

export function campaignWorldEntries(record: CampaignRecord): readonly CampaignStageAccess[] {
  return CAMPAIGN_MAPS.map((map) => campaignStageAccess(record, map.stageId));
}

export function villageUnsavedWarning(): string {
  return '현재 마을은 저장되지 않습니다. 이동하면 이번 플레이는 사라집니다.';
}

export function memoryCampaignStorage(initial: Record<string, string> = {}): CampaignStorage {
  const data = { ...initial };
  return {
    getItem(key) {
      return Object.prototype.hasOwnProperty.call(data, key) ? (data[key] ?? null) : null;
    },
    setItem(key, value) {
      data[key] = value;
    },
  };
}
