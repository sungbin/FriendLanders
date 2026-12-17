import type { ProductionSiteView } from 'game-core';

import { sheetHeader, sheetLine, stopMapInput } from './sheet';

export function mountProductionPanel(read: (facilityId: string) => ProductionSiteView | null): {
  select: (facilityId: string | null) => void;
  refresh: () => void;
} {
  const root = document.createElement('section');
  root.id = 'production-panel';
  root.className = 'sheet';
  document.body.append(root);
  stopMapInput(root);
  let facilityId: string | null = null;
  let signature = '';

  const refresh = (): void => {
    const view = facilityId === null ? null : read(facilityId);
    root.hidden = false;
    const next = JSON.stringify(view);

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren(sheetHeader('생산'));

    if (view === null) {
      root.append(sheetLine('생산 시설을 선택하세요.'));
      return;
    }

    const lines = [
      view.kind,
      view.jobId,
      view.reason,
      `재료 ${view.inputResourceId} ${view.inputDelivered}/${view.inputRequired}`,
      `진행 ${Math.round(view.progress * 100)}%`,
      `생산 ${view.outputResourceId} ${view.outputStored}/${view.outputCapacity}`,
    ];

    for (const line of lines) {
      root.append(sheetLine(line));
    }
  };

  return {
    select(next: string | null): void {
      facilityId = next;
      refresh();
    },
    refresh,
  };
}
