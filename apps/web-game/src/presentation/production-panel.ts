import type { ProductionSiteView } from 'game-core';

export function mountProductionPanel(read: (facilityId: string) => ProductionSiteView | null): {
  select: (facilityId: string | null) => void;
  refresh: () => void;
} {
  const root = document.createElement('section');
  root.id = 'production-panel';
  root.hidden = true;
  document.body.append(root);
  let facilityId: string | null = null;
  let signature = '';

  const refresh = (): void => {
    const view = facilityId === null ? null : read(facilityId);
    root.hidden = view === null;
    const next = JSON.stringify(view);

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren();

    if (view === null) {
      return;
    }

    const lines = [
      view.kind,
      view.jobId,
      view.reason,
      `${view.inputResourceId} ${view.inputDelivered}/${view.inputRequired} carrying ${view.inputCarrying}`,
      `Progress ${Math.round(view.progress * 100)}%`,
      `${view.outputResourceId} ${view.outputStored}/${view.outputCapacity} carrying ${view.outputCarrying}`,
    ];

    for (const line of lines) {
      const row = document.createElement('p');
      row.textContent = line;
      root.append(row);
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
