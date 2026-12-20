import { CAMPAIGN_MAPS } from '../../../../packages/game-content/src/maps';
import type { CampaignGoalView, CampaignView } from 'game-core';

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function stateLabel(goal: CampaignGoalView): string {
  if (goal.state === 'done') return '완료';
  if (goal.state === 'holding') return '유지 중';
  if (goal.state === 'failed') return '실패';
  return '진행 중';
}

function goalHtml(goal: CampaignGoalView): string {
  const surviving = goal.kind === 'no-starvation';
  const value = surviving ? '아사 ' + goal.current + '명' : goal.current + ' / ' + goal.target;
  const icon = surviving
    ? 'M12 2 3 6v6q0 6 9 10 9-4 9-10V6Z M8 12l3 3 5-6'
    : goal.kind === 'grill-fish'
      ? 'M2 6v12l6-5q7 7 14-1-7-8-14-1Z M17 11v1'
      : goal.title.includes('모닥불')
        ? 'M12 2Q14 7 9 11L7 7Q0 20 12 21Q24 20 17 9L16 13Z'
        : 'M2 11 12 3 22 11M5 9v12h14V9M10 21v-7h4v7';
  return `<li class="campaign-goal ${goal.state}">
 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="${goal.done ? 'M4 12l5 5L20 6' : icon}"/></svg>
 <div><b>${escapeHtml(goal.title)}</b>
 <div class="mission-track"><i style="width:${Math.round(goal.progress * 100)}%"></i></div></div>
 <small>${stateLabel(goal)}<strong>${value}</strong></small></li>`;
}

export function campaignProgressHtml(view: CampaignView): string {
  if (!view.active) return '';
  const group = (name: string, goals: readonly CampaignGoalView[]) =>
    `<section class="mission-list"><h3>${name}<span>${goals.filter((g) => g.done).length} / ${goals.length}</span></h3><ul>${goals.map(goalHtml).join('')}</ul></section>`;
  return `<div class="campaign-progress-card ${view.optional.length ? '' : 'wide'}" role="region" aria-label="진행도">
 <button class="close" data-a="progress-close" aria-label="닫기">✕</button>
 <section class="campaign-intro"><div class="mission-land" data-island="${escapeHtml(view.stageId)}"></div>
 <small>STAGE 0${escapeHtml(view.stageId.split('-').at(-1) ?? '')}</small>
 <h2>${escapeHtml(view.title)}</h2><p>${escapeHtml(view.summary)}</p></section>
 ${group('필수 임무', view.required)}
 ${view.optional.length ? group('선택 임무', view.optional) : ''}</div>`;
}

export function campaignClearDialogHtml(options: {
  title: string;
  nextStageId: string | null;
  saveError: string | null;
}): string {
  const next = CAMPAIGN_MAPS.find((m) => m.stageId === options.nextStageId);
  const island = CAMPAIGN_MAPS.find((m) => m.title === options.title);
  return `<div class="campaign-dialog" role="dialog" aria-modal="true" aria-label="스테이지 클리어">
 <div class="campaign-dialog-card">
 <div class="mission-land" data-island="${island?.stageId ?? ''}"><span>★</span></div>
 <small>${escapeHtml(options.title)}</small><h2>스테이지 클리어!</h2>
 ${
   options.saveError
     ? `<p class="campaign-save-error">${escapeHtml(options.saveError)}</p><button data-a="campaign-save-retry">저장 다시 시도</button>`
     : `<p>${next ? escapeHtml(next.title) + ' 스테이지가 열렸습니다.' : '모든 스테이지를 완료했습니다.'}</p>`
 }
 <div class="campaign-dialog-actions">
 ${next && !options.saveError ? '<button data-a="campaign-next">다음 스테이지　→</button>' : ''}
 <button data-a="campaign-world">월드맵</button><button data-a="campaign-continue">계속 플레이</button>
 </div></div></div>`;
}

export function campaignFailDialogHtml(reason: string): string {
  return (
    '<div class="campaign-dialog" role="dialog" aria-modal="true" aria-label="도전 실패">' +
    '<div class="campaign-dialog-card"><h2>도전 실패</h2><p>' +
    escapeHtml(reason) +
    '</p><div class="campaign-dialog-actions">' +
    '<button data-a="campaign-retry">재도전</button>' +
    '<button data-a="campaign-world">월드맵</button>' +
    '</div></div></div>'
  );
}

export function campaignFooterToolsHtml(options: {
  settingsOn: boolean;
  progressOn: boolean;
  includeSettings: boolean;
  includeClose: boolean;
  helpIcon: string;
  progressIcon: string;
  closeIcon: string;
}): string {
  const button = (action: string, label: string, icon: string, on: boolean) =>
    '<button class="rail-btn' +
    (on ? ' on' : '') +
    '" data-a="' +
    action +
    '" title="' +
    label +
    '" aria-label="' +
    label +
    '">' +
    icon +
    '</button>';
  return (
    (options.includeSettings
      ? button('settings', '조작 안내', options.helpIcon, options.settingsOn)
      : '') +
    button('progress', '진행도', options.progressIcon, options.progressOn) +
    (options.includeClose ? button('close', '닫기', options.closeIcon, false) : '')
  );
}
