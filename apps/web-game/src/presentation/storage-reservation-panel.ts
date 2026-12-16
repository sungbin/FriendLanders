export type StorageReservationSlotView = {
  slotId: string;
  resourceId: string | null;
  quantity: number;
  capacityVolume: number;
  storedVolume: number;
  reservedIncomingVolume: number;
  availableIncomingVolume: number;
};

export type StorageReservationHaulView = {
  residentId: string;
  phase: string;
  carrying: boolean;
  haulTaskId: string | null;
  reservationId: string | null;
};

export type StorageReservationView = {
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
  root.hidden = true;
  document.body.append(root);
  let signature = '';

  const refresh = (): void => {
    if (!actions.enabled()) {
      root.hidden = true;
      return;
    }

    root.hidden = false;
    const view = actions.inspect();
    const next = JSON.stringify(view);

    if (next === signature) {
      return;
    }

    signature = next;
    root.replaceChildren();
    addLine(root, 'Inbound reservation');

    for (const slot of view.slots) {
      addLine(root, slot.slotId);
      addLine(root, `Kind ${slot.resourceId ?? 'empty'} x${slot.quantity}`);
      addLine(root, `Capacity ${slot.capacityVolume}`);
      addLine(root, `Stored volume ${slot.storedVolume}`);
      addLine(root, `Reserved volume ${slot.reservedIncomingVolume}`);
      addLine(root, `Open volume ${slot.availableIncomingVolume}`);
    }

    for (const haul of view.hauls) {
      addLine(root, `${haul.residentId} ${haul.phase} carry ${haul.carrying ? 'yes' : 'no'}`);
      addLine(root, `Haul ${haul.haulTaskId ?? 'none'} hold ${haul.reservationId ?? 'none'}`);
    }

    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = 'Free one stored unit';
    button.addEventListener('click', () => {
      actions.freeStored();
      signature = '';
      refresh();
    });
    root.append(button);
  };

  return { refresh };
}

function addLine(root: HTMLElement, text: string): void {
  const line = document.createElement('p');
  line.textContent = text;
  root.append(line);
}
