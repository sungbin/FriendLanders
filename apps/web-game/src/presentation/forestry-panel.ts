import type { ForestryCellView, TreeDefinition } from 'game-core';

import { sheetHeader, stopMapInput } from './sheet';

export function mountForestryPanel(actions: {
  enabled: () => boolean;
  species: () => readonly TreeDefinition[];
  inspect: (x: number, y: number) => ForestryCellView;
  canPlant: (x: number, y: number, speciesId: string) => boolean;
  canFell: (treeId: string) => boolean;
  canPick: (treeId: string) => boolean;
  plant: (x: number, y: number, speciesId: string) => { ok: boolean; reason?: string };
  fell: (treeId: string) => { ok: boolean; reason?: string };
  pick: (treeId: string) => { ok: boolean; reason?: string };
}): { selectCell: (cell: { x: number; y: number } | null) => void; refresh: () => void } {
  const root = document.createElement('section');
  root.id = 'forestry-panel';
  root.className = 'sheet';
  root.hidden = true;
  document.body.append(root);
  stopMapInput(root);
  let cell: { x: number; y: number } | null = null;
  let notice = '';
  let signature = '';

  const refresh = (): void => {
    if (!actions.enabled() || cell === null) {
      root.hidden = true;
      return;
    }

    root.hidden = false;
    const looked = actions.inspect(cell.x, cell.y);
    const catalog = actions.species();
    const tree = looked.tree;
    const next = JSON.stringify({
      cell,
      notice,
      looked,
      catalog: catalog.map((item) => item.speciesId),
    });

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren(sheetHeader('숲'));
    addLine(root, `칸 ${cell.x}, ${cell.y}`);
    addLine(root, looked.reason);

    for (const species of catalog) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sheet-action';
      button.textContent = `${species.speciesId} 심기`;
      button.disabled = !actions.canPlant(cell.x, cell.y, species.speciesId);
      button.addEventListener('click', () => {
        if (cell === null) {
          return;
        }

        const result = actions.plant(cell.x, cell.y, species.speciesId);
        notice = result.ok ? '심기를 시작했습니다.' : (result.reason ?? '지금은 할 수 없습니다.');
        signature = '';
        refresh();
      });
      root.append(button);
    }

    if (tree === null) {
      addLine(root, '나무가 없습니다.');
    } else {
      addLine(root, `Tree ${tree.treeId}`);
      addLine(root, tree.speciesId);
      addLine(root, tree.phase);
      const meter = document.createElement('div');
      meter.className = 'forestry-meter';
      const fill = document.createElement('span');
      fill.style.width = `${Math.round(tree.progress * 100)}%`;
      meter.append(fill);
      root.append(meter);
      addLine(root, `Remaining ${tree.remainingGameMinutes}`);
      addLine(root, `Wood ${tree.expectedWood}`);
      addLine(
        root,
        tree.fruitResourceId === null
          ? 'No fruit'
          : tree.fruitReady
            ? 'Fruit ready'
            : `Fruit in ${tree.fruitRemainingGameMinutes ?? 0}`,
      );
    }

    if (looked.task !== null) {
      addLine(root, `Task ${looked.task.taskId}`);
      addLine(root, `Source ${looked.tree?.treeId ?? 'ground'}`);
      addLine(root, taskStatus(looked.task));
      addLine(root, `Worker ${looked.task.residentId ?? 'none'}`);
      addLine(root, `Queue ${looked.task.queueSequence ?? 'none'}`);
      addLine(root, `Slot ${looked.task.destinationSlotId ?? 'none'}`);
    }

    if (looked.yieldQuantity > 0) {
      addLine(
        root,
        `Pile ${looked.yieldId ?? ''} ${looked.yieldResourceId ?? ''} ${looked.yieldQuantity}`,
      );
    }

    const fell = document.createElement('button');
    fell.type = 'button';
    fell.className = 'sheet-action';
    fell.textContent = '벌목';
    fell.disabled = tree === null || !actions.canFell(tree.treeId);
    fell.addEventListener('click', () => {
      if (tree === null) {
        return;
      }

      const result = actions.fell(tree.treeId);
      notice = result.ok ? '벌목을 시작했습니다.' : (result.reason ?? '지금은 할 수 없습니다.');
      signature = '';
      refresh();
    });
    root.append(fell);

    const pick = document.createElement('button');
    pick.type = 'button';
    pick.className = 'sheet-action';
    pick.textContent = '열매 수확';
    pick.disabled = tree === null || !actions.canPick(tree.treeId);
    pick.addEventListener('click', () => {
      if (tree === null) {
        return;
      }

      const result = actions.pick(tree.treeId);
      notice = result.ok
        ? '열매 수확을 시작했습니다.'
        : (result.reason ?? '지금은 할 수 없습니다.');
      signature = '';
      refresh();
    });
    root.append(pick);

    if (notice !== '') {
      addLine(root, notice);
    }
  };

  return {
    selectCell(next) {
      cell = next;
      signature = '';
      refresh();
    },
    refresh,
  };
}

function taskStatus(task: {
  carrying: boolean;
  inboundReserved: boolean;
  waitingReason: 'storage' | 'worker' | null;
  residentId: string | null;
}): string {
  if (task.carrying) {
    return 'Carrying';
  }

  if (task.inboundReserved) {
    return 'Inbound capacity reserved';
  }

  if (task.waitingReason === 'storage') {
    return 'Waiting for storage';
  }

  if (task.residentId === null) {
    return 'Waiting for worker';
  }

  return 'Assigned';
}

function addLine(parent: HTMLElement, text: string): void {
  const line = document.createElement('p');
  line.textContent = text;
  parent.append(line);
}
