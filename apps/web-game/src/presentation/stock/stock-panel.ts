import { sheetHeader, stopMapInput } from '../sheet';
import { STOCK_STATUS_LABEL, type BuildingStock, type StockLine } from './building-stock';

export function mountStockPanel(read: (facilityId: string) => BuildingStock | null): {
  select: (facilityId: string | null) => void;
  refresh: () => void;
} {
  const root = document.createElement('section');
  root.id = 'stock-panel';
  root.className = 'sheet';
  root.hidden = true;
  document.body.append(root);
  stopMapInput(root);
  let facilityId: string | null = null;
  let signature = '';

  const refresh = (): void => {
    const view = facilityId === null ? null : read(facilityId);

    if (view === null) {
      root.hidden = true;
      signature = '';
      root.replaceChildren();
      return;
    }

    root.hidden = false;
    const next = JSON.stringify(view);

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren(sheetHeader('재고'));

    if (view.capacityVolume !== null) {
      root.append(sheetMeter('전체', view.usedVolume, view.capacityVolume));
    }

    if (view.sharedFreeVolume !== undefined) {
      const free = document.createElement('p');
      free.textContent = '공용 입고 여유 ' + view.sharedFreeVolume;
      root.append(free);
    }
    if (view.lines.length === 0) {
      const empty = document.createElement('p');
      empty.textContent = '비어 있음';
      root.append(empty);
      return;
    }

    const list = document.createElement('ul');
    list.className = 'stock-lines';

    for (const line of view.lines) {
      list.append(stockRow(line, view.sharedFreeVolume !== undefined));
    }

    root.append(list);
  };

  return {
    select(next: string | null): void {
      facilityId = next;
      signature = '';
      refresh();
    },
    refresh,
  };
}

function stockRow(line: StockLine, shared: boolean): HTMLLIElement {
  const row = document.createElement('li');
  const title = document.createElement('p');
  title.textContent = `${line.label} ${line.quantity}${line.capacity === null ? '' : ` / ${line.capacity}`}`;
  const status = document.createElement('p');
  status.textContent = STOCK_STATUS_LABEL[line.status];
  row.append(title, status);

  if (line.capacity !== null) {
    row.append(sheetMeter(line.label, line.quantity, line.capacity));
  }

  const detail = document.createElement('p');
  detail.textContent = `예약 ${line.reserved} · 사용 가능 ${line.available} · 운반 중 ${line.inTransit}`;
  if (shared) detail.textContent = '입고 예약 ' + line.reserved + ' · 운반 중 ' + line.inTransit;
  row.append(detail);
  return row;
}

function sheetMeter(label: string, used: number, capacity: number): HTMLElement {
  const meter = document.createElement('div');
  const shown = Math.min(Math.max(used, 0), capacity);
  const ratio = capacity > 0 ? shown / capacity : 0;
  meter.className = 'stock-meter';
  meter.setAttribute('role', 'meter');
  meter.setAttribute('aria-label', label);
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', String(capacity));
  meter.setAttribute('aria-valuenow', String(used));
  const fill = document.createElement('span');
  fill.style.width = `${Math.round(ratio * 100)}%`;
  meter.append(fill);
  return meter;
}
