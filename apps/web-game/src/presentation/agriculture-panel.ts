import type { AgricultureCellView, PlotView } from 'game-core';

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
  root.hidden = true;
  document.body.append(root);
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
    const plot = looked?.plot ?? null;
    const crop = actions.crop();
    const sowReady = plot !== null && actions.canSow(plot.plotId);
    const harvestReady = plot !== null && actions.canHarvest(plot.plotId);
    const next = JSON.stringify({ cell, notice, looked, crop, sowReady, harvestReady });

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren();
    addHeading(root, 'Agriculture');
    addLine(root, `Cell ${cell.x}, ${cell.y}`);
    addLine(root, looked.reason);

    const register = document.createElement('button');
    register.type = 'button';
    register.textContent = 'Register';
    register.disabled = looked?.cultivable !== true;
    register.addEventListener('click', () => {
      if (cell === null || looked?.cultivable !== true) {
        return;
      }

      const result = actions.register(cell.x, cell.y);
      notice = result.ok ? 'Registered' : (result.reason ?? 'Rejected');
      signature = '';
      refresh();
    });
    root.append(register);

    const plotSection = document.createElement('div');
    plotSection.className = 'agriculture-plot';
    addHeading(plotSection, 'Selected plot');

    if (plot === null || crop === null) {
      addLine(plotSection, 'No plot selected');
    } else {
      writePlot(plotSection, plot, crop);
    }

    const sow = document.createElement('button');
    sow.type = 'button';
    sow.textContent = 'Sow';
    sow.disabled = !sowReady;
    sow.addEventListener('click', () => {
      if (plot === null || !actions.canSow(plot.plotId)) {
        return;
      }

      const result = actions.sow(plot.plotId);
      notice = result.ok ? 'Sowing' : (result.reason ?? 'Rejected');
      signature = '';
      refresh();
    });
    const harvest = document.createElement('button');
    harvest.type = 'button';
    harvest.textContent = 'Harvest';
    harvest.disabled = !harvestReady;
    harvest.addEventListener('click', () => {
      if (plot === null || !actions.canHarvest(plot.plotId)) {
        return;
      }

      const result = actions.harvest(plot.plotId);
      notice = result.ok ? 'Harvesting' : (result.reason ?? 'Rejected');
      signature = '';
      refresh();
    });
    plotSection.append(sow, harvest);
    root.append(plotSection);

    if (notice !== '') {
      addLine(root, notice);
    }
  };

  for (const type of ['pointerdown', 'pointerup', 'pointermove', 'wheel', 'click', 'contextmenu']) {
    root.addEventListener(type, (event) => {
      event.stopPropagation();
    });
  }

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
  addLine(root, plot.plotId);
  addLine(root, `Crop ${planted ? plot.cropId : crop.cropId}`);
  addLine(root, `Status ${plotStatus(plot)}`);
  addLine(root, `Growth ${Math.round(plot.progress * 100)}%`);
  root.append(meter(plot.progress));
  addLine(root, `Remaining ${remainingLabel(plot.remainingGameMinutes)}`);
  addLine(root, `Expected yield ${expected ?? '—'} ${resourceId}`);
  addLine(
    root,
    plot.yieldQuantity > 0
      ? `Field yield ${plot.yieldQuantity} ${plot.yieldResourceId ?? ''}`
      : 'Field yield 0',
  );
  addLine(root, reservationLabel(plot));
}

function plotStatus(plot: PlotView): string {
  if (plot.phase === 'empty' && plot.yieldQuantity > 0) {
    return 'Harvested';
  }

  if (plot.phase === 'growing') {
    return 'Growing';
  }

  if (plot.phase === 'mature') {
    return 'Mature';
  }

  return 'Empty';
}

function remainingLabel(minutes: number | null): string {
  return minutes === null ? '—' : `${minutes} min`;
}

function reservationLabel(plot: PlotView): string {
  const task = plot.task;

  if (task === null) {
    return 'No reservation';
  }

  const who = task.residentId ?? 'waiting for a resident';

  if (task.phase === 'awaiting-storage') {
    return `Waiting for storage (${who})`;
  }

  if (task.phase === 'to-storage') {
    return `Carrying to storage (${who})`;
  }

  return task.purpose === 'sow' ? `Sowing (${who})` : `Harvesting (${who})`;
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

function addHeading(root: HTMLElement, text: string): void {
  const heading = document.createElement('h2');
  heading.textContent = text;
  root.append(heading);
}

function addLine(root: HTMLElement, text: string): void {
  const row = document.createElement('p');
  row.textContent = text;
  root.append(row);
}
