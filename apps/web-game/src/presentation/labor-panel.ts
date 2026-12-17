import { sheetHeader, stopMapInput } from './sheet';

export type LaborPanelSource = {
  facilityId: string;
  facilityKind: string;
  generalTarget: number;
  assignedIds: readonly string[];
  shortage: number;
  availableCount: number;
  queue: readonly { sequence: number; seats: number }[];
} | null;

export type LaborPanelState = {
  visible: boolean;
  facilityId: string;
  kind: string;
  status: string;
  target: string;
  assigned: string;
  shortage: string;
  shortageMarked: boolean;
  available: string;
  residents: readonly { id: string; status: string }[];
  showQueue: boolean;
  queue: readonly { sequence: number; seats: number; label: string }[];
  decreaseEnabled: boolean;
};

const EMPTY_PANEL: LaborPanelState = {
  visible: false,
  facilityId: '',
  kind: '',
  status: '',
  target: '',
  assigned: '',
  shortage: '',
  shortageMarked: false,
  available: '',
  residents: [],
  showQueue: false,
  queue: [],
  decreaseEnabled: false,
};

export function laborCommandNotice(reason: string): string {
  if (reason === 'capacity-exceeded') {
    return 'Capacity exceeded';
  }

  if (reason === 'invalid-target') {
    return 'Invalid target';
  }

  if (reason === 'already-assigned') {
    return 'Already assigned';
  }

  if (reason === 'not-assigned') {
    return 'Not assigned';
  }

  return reason;
}

export function laborPanelState(source: LaborPanelSource): LaborPanelState {
  if (source === null) {
    return EMPTY_PANEL;
  }

  const status =
    source.generalTarget === 0 ? 'Unstaffed' : source.shortage > 0 ? 'Short' : 'Staffed';

  return {
    visible: true,
    facilityId: source.facilityId,
    kind: source.facilityKind,
    status,
    target: `Target ${source.generalTarget}`,
    assigned: `Assigned ${source.assignedIds.length}`,
    shortage: `Shortage ${source.shortage}`,
    shortageMarked: source.shortage > 0,
    available: `Available ${source.availableCount}`,
    residents: source.assignedIds.map((id) => ({ id, status: 'Assigned' })),
    showQueue: source.queue.length > 0,
    queue: source.queue.map((request) => ({
      sequence: request.sequence,
      seats: request.seats,
      label: `Sequence ${request.sequence}, ${request.seats} waiting`,
    })),
    decreaseEnabled: source.generalTarget > 0,
  };
}

export function mountLaborPanel(handlers: {
  onTarget: (facilityId: string, targetCount: number) => void;
}): {
  update: (labor: LaborPanelSource) => void;
  setNotice: (notice: string) => void;
} {
  const root = document.createElement('section');
  root.id = 'labor-panel';
  root.className = 'sheet';
  root.hidden = true;

  const facility = document.createElement('p');
  facility.id = 'labor-facility';
  const kind = document.createElement('p');
  kind.id = 'labor-kind';
  const status = document.createElement('p');
  status.id = 'labor-status';
  const target = document.createElement('p');
  target.id = 'labor-target';
  const assigned = document.createElement('p');
  assigned.id = 'labor-assigned';
  const shortage = document.createElement('p');
  shortage.id = 'labor-shortage';
  const available = document.createElement('p');
  available.id = 'labor-available';
  const controls = document.createElement('div');
  controls.id = 'labor-controls';
  const decrease = document.createElement('button');
  decrease.id = 'labor-decrease';
  decrease.type = 'button';
  decrease.textContent = '-';
  decrease.setAttribute('aria-label', 'Decrease');
  const increase = document.createElement('button');
  increase.id = 'labor-increase';
  increase.type = 'button';
  increase.textContent = '+';
  increase.setAttribute('aria-label', 'Increase');
  controls.append(decrease, increase);
  const residents = document.createElement('ul');
  residents.id = 'labor-residents';
  const queue = document.createElement('div');
  queue.id = 'labor-queue';
  queue.hidden = true;
  const notice = document.createElement('p');
  notice.id = 'labor-notice';

  root.append(
    sheetHeader('일손'),
    facility,
    kind,
    status,
    target,
    assigned,
    shortage,
    available,
    controls,
    residents,
    queue,
    notice,
  );
  document.body.append(root);
  stopMapInput(root);

  let currentId: string | null = null;
  let currentTarget = 0;
  let signature = '';

  root.addEventListener('click', (event) => {
    const button = event.target;

    if (!(button instanceof HTMLButtonElement) || currentId === null || button.disabled) {
      return;
    }

    if (button.id === 'labor-increase') {
      handlers.onTarget(currentId, currentTarget + 1);
      return;
    }

    if (button.id === 'labor-decrease') {
      handlers.onTarget(currentId, currentTarget - 1);
    }
  });

  return {
    update(labor): void {
      const next = JSON.stringify(labor);

      if (next === signature) {
        return;
      }

      signature = next;
      const model = laborPanelState(labor);
      root.hidden = !model.visible;
      currentId = model.visible ? model.facilityId : null;
      currentTarget = labor?.generalTarget ?? 0;
      facility.textContent = model.facilityId;
      kind.textContent = model.kind;
      status.textContent = laborStatusKorean(model.status);
      target.textContent = `목표 ${labor?.generalTarget ?? 0}명`;
      assigned.textContent = `배정 ${labor?.assignedIds.length ?? 0}명`;
      shortage.textContent = `부족 ${labor?.shortage ?? 0}명`;
      shortage.className = model.shortageMarked ? 'is-short' : '';
      available.textContent = `가능 ${labor?.availableCount ?? 0}명`;
      decrease.disabled = !model.decreaseEnabled;
      notice.textContent = '';
      replaceResidents(residents, model.residents);
      replaceQueue(queue, model);
    },
    setNotice(text: string): void {
      notice.textContent = text;
    },
  };
}

function laborStatusKorean(status: string): string {
  if (status === 'Unstaffed') {
    return '일손 없음';
  }

  if (status === 'Short') {
    return '일손 부족';
  }

  if (status === 'Staffed') {
    return '배치됨';
  }

  return status;
}

function replaceResidents(
  list: HTMLElement,
  residents: readonly { id: string; status: string }[],
): void {
  list.replaceChildren();

  for (const resident of residents) {
    const item = document.createElement('li');
    item.textContent = `${resident.id} 배정`;
    list.append(item);
  }
}

function replaceQueue(queue: HTMLElement, model: LaborPanelState): void {
  queue.hidden = !model.showQueue;
  queue.replaceChildren();

  if (!model.showQueue) {
    return;
  }

  const heading = document.createElement('p');
  heading.textContent = '대기';
  queue.append(heading);

  for (const request of model.queue) {
    const line = document.createElement('p');
    line.textContent = request.label;
    queue.append(line);
  }
}
