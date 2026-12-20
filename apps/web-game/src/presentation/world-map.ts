import './world-map.css';
import { CAMPAIGN_MAPS } from '../../../../packages/game-content/src/maps';
import {
  browserCampaignStorage,
  campaignStorageKey,
  campaignWorldEntries,
  loadCampaignRecord,
  type CampaignStageAccess,
} from '../application/campaign-progress';

export const islands = CAMPAIGN_MAPS.map((map) => ({
  id: map.islandId,
  stageId: map.stageId,
  title: map.title,
  detail: map.summary,
}));

function statusLabel(entry: CampaignStageAccess): string {
  if (entry.status === 'locked') return '잠김';
  if (entry.status === 'cleared') return '클리어';
  return '도전 가능';
}

function islandMarkup(entry: CampaignStageAccess, search: string): string {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  params.set('stage', entry.map.islandId);
  const href = '?' + params.toString();
  const label = statusLabel(entry);
  const locked = entry.status === 'locked';
  const previous = CAMPAIGN_MAPS.find((m) => m.stageId === entry.map.prerequisiteStageId);
  const info = locked ? `${previous?.islandId}단계 클리어 후 해금` : label;
  const badge = locked
    ? '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 10V8a6 6 0 1 1 12 0v2h2v12H4V10zm3 0h6V8a3 3 0 1 0-6 0zm2 4v5h2v-5z"/></svg>'
    : entry.cleared
      ? '✓'
      : entry.map.islandId;
  const inner = `<b>${badge}</b><span>${entry.map.title}<small>${info}</small></span>`;
  return locked
    ? `<span class="locked" tabindex="0" role="link" aria-disabled="true" aria-label="${entry.map.title} 잠김. ${info}">${inner}</span>`
    : `<a class="${entry.status}" href="${href}" aria-label="${entry.map.title} ${label}">${inner}</a>`;
}

let lastLockReason: string | null = null;

export function mountWorldMap(options?: { lockReason?: string | null; warning?: string | null }) {
  const search = location.search;
  const loaded = loadCampaignRecord(browserCampaignStorage(), campaignStorageKey(search));
  const warning = options?.warning ?? loaded.warning;
  if (options?.lockReason !== undefined) lastLockReason = options.lockReason;
  const lockReason = options?.lockReason ?? lastLockReason;
  const existing = document.querySelector('main.world-map');
  existing?.remove();
  const map = document.createElement('main');
  map.className = 'world-map';
  map.lang = 'ko';
  const entries = campaignWorldEntries(loaded.record);
  map.innerHTML = `<div class="atlas">
    <h1><small>FRIENDLANDERS</small>스테이지 선택</h1>
    ${entries
      .filter((e) => !e.unlocked)
      .map((e) => `<div class="mist mist-${e.map.islandId}"></div>`)
      .join('')}
    <svg class="routes" viewBox="0 0 1672 941" aria-hidden="true">
      <path class="${entries[1]?.unlocked ? 'lit' : ''}" d="M320 810 C720 808 840 752 836 450"/>
      <path class="${entries[2]?.unlocked ? 'lit' : ''}" d="M836 450 C814 810 1090 818 1350 810"/>
    </svg>
    ${
      lockReason || warning
        ? `<p class="world-map-notice" role="status">${lockReason ?? ''}${
            lockReason && warning ? ' ' : ''
          }${warning ?? ''}</p>`
        : ''
    }
    <nav aria-label="스테이지">${entries.map((entry) => islandMarkup(entry, search)).join('')}</nav></div>`;
  document.title = 'FriendLanders · 스테이지 선택';
  document.body.append(map);

  map.querySelectorAll<HTMLElement>('.locked').forEach((node) => {
    const block = (event: Event) => {
      event.preventDefault();
      event.stopPropagation();
    };
    node.addEventListener('click', block);
    node.addEventListener('keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') block(event);
    });
  });
}

window.addEventListener('pageshow', () => {
  if (document.querySelector('main.world-map')) mountWorldMap();
});
