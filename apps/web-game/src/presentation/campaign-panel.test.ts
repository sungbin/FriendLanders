import { describe, expect, it } from 'vitest';
import type { CampaignView } from 'game-core';

import {
  campaignClearDialogHtml,
  campaignFooterToolsHtml,
  campaignProgressHtml,
} from './campaign-panel';

const view: CampaignView = {
  active: true,
  stageId: 'island-1',
  title: '작은 어촌의 저녁',
  summary: '해안 마을',
  status: 'playing',
  failReason: null,
  required: [
    {
      id: 'hut',
      title: '낚시 오두막 1개 건설',
      kind: 'facility-complete',
      current: 0,
      target: 1,
      done: false,
      state: 'pending',
      progress: 0,
    },
  ],
  optional: [],
  requiredDone: 0,
  requiredTotal: 1,
  nextStageId: 'island-2',
};

describe('campaign panel markup', () => {
  it('keeps mission numbers inside the opened panel and widens when optional goals are absent', () => {
    const html = campaignProgressHtml(view);
    expect(html).toContain('작은 어촌의 저녁');
    expect(html).toContain('낚시 오두막 1개 건설');
    expect(html).toContain('0 / 1');
    expect(html).toContain('wide');
    expect(html).not.toContain('선택 임무');
  });

  it('places progress between help and close, and omits next on the last island', () => {
    const tools = campaignFooterToolsHtml({
      settingsOn: false,
      progressOn: false,
      includeSettings: true,
      includeClose: true,
      helpIcon: '?',
      progressIcon: 'P',
      closeIcon: 'x',
    });
    expect(tools.indexOf('data-a="settings"')).toBeLessThan(tools.indexOf('data-a="progress"'));
    expect(tools.indexOf('data-a="progress"')).toBeLessThan(tools.indexOf('data-a="close"'));
    expect(tools).toContain('title="진행도"');
    expect(
      campaignClearDialogHtml({ title: '숲', nextStageId: null, saveError: null }),
    ).not.toContain('다음 스테이지');
    expect(
      campaignClearDialogHtml({ title: '들판', nextStageId: 'island-3', saveError: '저장 실패' }),
    ).toContain('저장 다시 시도');
  });
});
