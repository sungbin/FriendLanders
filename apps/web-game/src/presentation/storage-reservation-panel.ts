import { sheetHeader, sheetLine, stopMapInput } from './sheet';

export type StorageReservationSlotView = {
  slotId: string;
  resourceId: string | null;
  quantity: number;
  capacityVolume: number | null;
  storedVolume: number;
  reservedIncomingVolume: number;
  availableIncomingVolume: number | null;
};

export type StorageReservationHaulView = {
  residentId: string | null;
  phase: string;
  status: string;
  carrying: boolean;
  haulTaskId: string | null;
  queueSequence: number | null;
  resourceId: string | null;
  quantity: number | null;
  reservationId: string | null;
};

export type StorageReservationView = {
  shared?: readonly {
    facilityId: string;
    capacityVolume: number;
    availableIncomingVolume: number;
  }[];
  slots: readonly StorageReservationSlotView[];
  hauls: readonly StorageReservationHaulView[];
};

export function mountStorageReservationPanel(actions: {
  enabled: () => boolean;
  inspect: () => StorageReservationView;
  freeStored: () => void;
}): { refresh: () => void } {
  const root = document.createElement('section');
  root.id = 'storage-reservation-panel';
  root.className = 'sheet';
  document.body.append(root);
  stopMapInput(root);
  let signature = '';

  const refresh = (): void => {
    root.hidden = false;
    const view = actions.inspect();
    const next = JSON.stringify({ view, free: actions.enabled() });

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren(sheetHeader('저장'));

    for (const store of view.shared ?? [])
      root.append(
        sheetLine(
          store.facilityId +
            ' · 공용 용량 ' +
            store.capacityVolume +
            ' · 입고 여유 ' +
            store.availableIncomingVolume,
        ),
      );
    const occupied = view.slots.filter((slot) => slot.resourceId !== null && slot.quantity > 0);

    if (occupied.length === 0) {
      root.append(sheetLine('보관 중인 자원이 없습니다.'));
    }

    for (const slot of occupied) {
      const row = document.createElement('p');
      row.className = 'stat-row';
      const name = document.createElement('span');
      name.textContent = storedLabel(slot.resourceId ?? '');
      const count = document.createElement('strong');
      count.textContent = String(slot.quantity);
      row.append(name, count);
      root.append(row);
    }

    for (const haul of view.hauls) {
      const who = haul.residentId ?? '주민 대기';
      const goods =
        haul.resourceId === null ? '' : ` · ${storedLabel(haul.resourceId)} ${haul.quantity ?? 0}`;
      root.append(sheetLine(`${who}${goods}`));
    }

    if (actions.enabled()) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'sheet-action';
      button.textContent = '보관 하나 비우기';
      button.addEventListener('click', () => {
        actions.freeStored();
        signature = '';
        refresh();
      });
      root.append(button);
    }
  };

  return { refresh };
}

function storedLabel(id: string): string {
  if (id === 'wood') {
    return '목재';
  }

  if (id === 'stone') {
    return '석재';
  }

  if (id === 'food') {
    return '식량';
  }

  if (id === 'plank') {
    return '판자';
  }

  if (id === 'wheat') {
    return '밀';
  }

  if (id === 'carrot') {
    return '당근';
  }

  if (id === 'apple') {
    return '사과';
  }

  return id;
}
