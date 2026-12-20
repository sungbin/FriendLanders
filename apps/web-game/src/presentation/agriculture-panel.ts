import type { AgricultureCellView, PlotView } from 'game-core';

import { sheetHeader, sheetLine, stopMapInput } from './sheet';

export function mountAgriculturePanel(actions: {
  enabled: () => boolean;
  crop: () => {
    cropId: string;
    resourceId: string;
    growthGameMinutes: number;
    yieldQuantity: number;
  } | null;
  inspect: (x: number, y: number) => AgricultureCellView;
  canSow: (plotId: string) => boolean;
  canHarvest: (plotId: string) => boolean;
  register: (x: number, y: number) => { ok: boolean; reason?: string };
  sow: (plotId: string) => { ok: boolean; reason?: string };
  harvest: (plotId: string) => { ok: boolean; reason?: string };
}): { selectCell: (cell: { x: number; y: number } | null) => void; refresh: () => void } {
  const root = document.createElement('section');
  root.id = 'agriculture-panel';
  root.className = 'sheet';
  root.hidden = true;
  document.body.append(root);
  stopMapInput(root);
  let cell: { x: number; y: number } | null = null;
  let notice = '';
  let signature = '';

  const refresh = (): void => {
    if (!actions.enabled()) {
      root.hidden = false;

      if (signature !== 'disabled') {
        signature = 'disabled';
        root.replaceChildren(sheetHeader('농장'), sheetLine('이 마을에는 농지가 없습니다.'));
      }

      return;
    }

    root.hidden = false;

    if (cell === null) {
      const prompt = JSON.stringify({ prompt: true, notice });

      if (prompt !== signature) {
        signature = prompt;
        root.replaceChildren(sheetHeader('농장'), sheetLine('농지로 쓸 칸을 선택하세요.'));
      }

      return;
    }

    const looked = actions.inspect(cell.x, cell.y);
    const plot = looked?.plot ?? null;
    const crop = actions.crop();
    const sowReady = plot !== null && actions.canSow(plot.plotId);
    const harvestReady = plot !== null && actions.canHarvest(plot.plotId);
    const next = JSON.stringify({ cell, notice, looked, crop, sowReady, harvestReady });

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren(sheetHeader('농장'));
    const chip = document.createElement('p');
    chip.className = 'status-chip';
    chip.textContent = farmStatus(plot, looked.reason);
    root.append(chip);
    addStat(root, '칸', `${cell.x}, ${cell.y}`);

    const register = document.createElement('button');
    register.type = 'button';
    register.className = 'sheet-action';
    register.textContent = '농지 지정';
    register.disabled = looked?.cultivable !== true;
    register.addEventListener('click', () => {
      if (cell === null || looked?.cultivable !== true) {
        return;
      }

      const result = actions.register(cell.x, cell.y);
      notice = result.ok ? 'registered' : (result.reason ?? 'rejected');
      signature = '';
      refresh();
    });
    root.append(register);

    const plotSection = document.createElement('div');
    plotSection.className = 'agriculture-plot';

    if (plot === null || crop === null) {
      plotSection.append(sheetLine('선택한 농지가 없습니다.'));
    } else {
      writePlot(plotSection, plot, crop);
    }

    const sow = document.createElement('button');
    sow.type = 'button';
    sow.className = 'sheet-action';
    sow.textContent = '파종 및 자동 재파종';
    sow.disabled = !sowReady;
    sow.addEventListener('click', () => {
      if (plot === null || !actions.canSow(plot.plotId)) {
        return;
      }

      const result = actions.sow(plot.plotId);
      notice = result.ok ? 'sowing' : (result.reason ?? 'rejected');
      signature = '';
      refresh();
    });
    const harvest = document.createElement('button');
    harvest.type = 'button';
    harvest.className = 'sheet-action';
    harvest.textContent = '수확';
    harvest.disabled = !harvestReady;
    harvest.addEventListener('click', () => {
      if (plot === null || !actions.canHarvest(plot.plotId)) {
        return;
      }

      const result = actions.harvest(plot.plotId);
      notice = result.ok ? 'harvesting' : (result.reason ?? 'rejected');
      signature = '';
      refresh();
    });
    plotSection.append(sow, harvest);
    root.append(plotSection);

    if (notice !== '') {
      root.append(sheetLine(noticeKorean(notice)));
    }
  };

  return {
    selectCell(next: { x: number; y: number } | null): void {
      cell = next;
      refresh();
    },
    refresh,
  };
}

function writePlot(
  root: HTMLElement,
  plot: PlotView,
  crop: { cropId: string; resourceId: string; growthGameMinutes: number; yieldQuantity: number },
): void {
  const planted = plot.cropId !== null;
  const expected = planted ? plot.expectedYield : crop.yieldQuantity;
  const resourceId = planted ? (plot.resourceId ?? crop.resourceId) : crop.resourceId;
  addStat(root, '작물', planted ? (plot.cropId ?? crop.cropId) : crop.cropId);
  addStat(root, '작업', reservationLabel(plot));
  addStat(root, '성장', `${Math.round(plot.progress * 100)}%`);
  root.append(meter(plot.progress));
  addStat(root, '남은 시간', remainingLabel(plot.remainingGameMinutes));
  addStat(root, '예상 수확', `${expected ?? '—'} ${resourceId}`);
  addStat(
    root,
    '보관량',
    plot.yieldQuantity > 0 ? `${plot.yieldQuantity} ${plot.yieldResourceId ?? ''}` : '0',
  );
}

function farmStatus(plot: PlotView | null, reason: string): string {
  if (plot === null) {
    return reason === '' ? '칸을 확인하는 중' : '농지 없음';
  }

  if (plot.phase === 'empty' && plot.yieldQuantity > 0) {
    return '수확 중';
  }

  if (plot.phase === 'growing') {
    return '성장 중';
  }

  if (plot.phase === 'mature') {
    return '수확 가능';
  }

  return '비어 있음';
}

function remainingLabel(minutes: number | null): string {
  return minutes === null ? '—' : `${minutes}분`;
}

function reservationLabel(plot: PlotView): string {
  const task = plot.task;

  if (task === null) {
    return '없음';
  }

  const who = task.residentId ?? '주민 대기';

  if (task.phase === 'awaiting-storage') {
    return `창고 대기 · ${who}`;
  }

  if (task.phase === 'to-storage') {
    return `운반 중 · ${who}`;
  }

  return task.purpose === 'sow' ? `파종 · ${who}` : `수확 · ${who}`;
}

function noticeKorean(notice: string): string {
  if (notice === 'registered') {
    return '농지로 지정했습니다.';
  }

  if (notice === 'sowing') {
    return '수확물이 입고되면 다시 파종합니다.';
  }

  if (notice === 'harvesting') {
    return '수확을 시작했습니다.';
  }

  if (notice === 'rejected') {
    return '지금은 할 수 없습니다.';
  }

  return notice;
}

function addStat(root: HTMLElement, label: string, value: string): void {
  const row = document.createElement('p');
  row.className = 'stat-row';
  const name = document.createElement('span');
  name.textContent = label;
  const strong = document.createElement('strong');
  strong.textContent = value;
  row.append(name, strong);
  root.append(row);
}

function meter(progress: number): HTMLElement {
  const bar = document.createElement('div');
  bar.className = 'agriculture-meter';
  bar.setAttribute('role', 'progressbar');
  bar.setAttribute('aria-valuemin', '0');
  bar.setAttribute('aria-valuemax', '100');
  bar.setAttribute('aria-valuenow', String(Math.round(progress * 100)));
  const fill = document.createElement('span');
  fill.style.width = `${Math.max(0, Math.min(1, progress)) * 100}%`;
  bar.append(fill);
  return bar;
}
