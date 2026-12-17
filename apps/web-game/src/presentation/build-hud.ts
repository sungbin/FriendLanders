export type BuildMode = 'select' | 'facility' | 'road' | 'move';

export type DockCategory = 'housing' | 'production' | 'agriculture' | 'storage' | 'road';

export type BuildHudView = {
  mode: BuildMode;
  rotation: 0 | 90 | 180 | 270;
  cell: string;
  preview: string;
  notice: string;
  selection: string;
  facilityId: string | null;
  orderId: string | null;
  residentId: string | null;
  hovered: { x: number; y: number } | null;
  /** Cell chosen with Select. Hover does not change it. */
  selectedCell: { x: number; y: number } | null;
};

/** Door side of a facility preview. Yaw 0 faces grid south, then clockwise. */
export function facingName(rotation: BuildHudView['rotation']): string {
  if (rotation === 0) {
    return 'south';
  }

  if (rotation === 90) {
    return 'west';
  }

  if (rotation === 180) {
    return 'north';
  }

  return 'east';
}

export function mountBuildHud(handlers: {
  onMode: (mode: BuildMode) => void;
  onRotate: () => void;
  onDock: (category: DockCategory | null) => void;
}): { update: (view: BuildHudView) => void; closeDock: () => void } {
  const root = document.createElement('nav');
  root.id = 'build-hud';

  const tools = document.createElement('div');
  tools.id = 'build-tools';
  const select = toolButton('build-select', '선택', 'utility');
  const move = toolButton('build-move', '이동', 'utility');
  const rotate = toolButton('build-rotate', '방향', 'utility');
  select.addEventListener('click', () => {
    setDock(null);
    handlers.onMode('select');
  });
  move.addEventListener('click', () => {
    setDock(null);
    handlers.onMode('move');
  });
  rotate.addEventListener('click', () => {
    handlers.onRotate();
  });
  tools.append(select, move, rotate);

  const dock = document.createElement('div');
  dock.id = 'build-dock';
  const housing = dockButton('build-facility', '주택', houseIcon());
  const production = dockButton('build-production', '생산', millIcon());
  const agriculture = dockButton('build-agriculture', '농업', sproutIcon());
  const storage = dockButton('build-storage', '저장', crateIcon());
  const road = dockButton('build-road', '도로', roadIcon());
  const dockButtons = [
    { button: housing, category: 'housing' as const, mode: 'facility' as const },
    { button: production, category: 'production' as const, mode: 'select' as const },
    { button: agriculture, category: 'agriculture' as const, mode: 'select' as const },
    { button: storage, category: 'storage' as const, mode: 'select' as const },
    { button: road, category: 'road' as const, mode: 'road' as const },
  ];

  for (const item of dockButtons) {
    item.button.addEventListener('click', () => {
      if (current === item.category) {
        closeDock();
        return;
      }

      setDock(item.category);
      handlers.onMode(item.mode);
    });
    dock.append(item.button);
  }

  const readout = document.createElement('section');
  readout.id = 'build-readout';
  readout.className = 'sheet';
  const readoutHead = document.createElement('header');
  readoutHead.className = 'sheet-head';
  const readoutTitle = document.createElement('h2');
  readoutTitle.id = 'build-readout-title';
  readoutTitle.className = 'sheet-title';
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'card-close';
  close.setAttribute('aria-label', '닫기');
  close.textContent = '×';
  close.addEventListener('click', () => {
    closeDock();
  });
  readoutHead.append(readoutTitle, close);
  const cell = document.createElement('p');
  cell.id = 'build-cell';
  const preview = document.createElement('p');
  preview.id = 'build-preview';
  const notice = document.createElement('p');
  notice.id = 'build-notice';
  const selection = document.createElement('p');
  selection.id = 'build-selection';
  readout.append(readoutHead, cell, preview, notice, selection);

  root.append(tools, dock);
  document.body.append(root, readout);

  let current: DockCategory | null = null;

  function setDock(category: DockCategory | null): void {
    current = category;
    handlers.onDock(category);
    paintDock();
  }

  function closeDock(): void {
    setDock(null);
    handlers.onMode('select');
  }

  function paintDock(): void {
    for (const item of dockButtons) {
      item.button.setAttribute('aria-pressed', item.category === current ? 'true' : 'false');
    }
  }

  return {
    update(view: BuildHudView): void {
      select.setAttribute(
        'aria-pressed',
        view.mode === 'select' && current === null ? 'true' : 'false',
      );
      move.setAttribute('aria-pressed', view.mode === 'move' ? 'true' : 'false');
      rotate.disabled = view.mode !== 'facility';
      rotate.textContent = '';
      rotate.append(
        document.createTextNode(view.mode === 'facility' ? facingKorean(view.rotation) : '방향'),
      );
      readoutTitle.textContent = view.mode === 'road' ? '도로' : '주택';
      cell.textContent = view.mode === 'facility' || view.mode === 'road' ? view.cell : '';
      preview.textContent =
        view.mode === 'facility' || view.mode === 'road' ? previewKorean(view.preview) : '';
      notice.textContent = noticeKorean(view.notice);
      selection.textContent =
        view.selection === 'Selection: none' ? '' : selectionKorean(view.selection);
    },
    closeDock,
  };
}

function toolButton(id: string, label: string, kind: 'utility'): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  button.className = kind;
  button.textContent = label;
  return button;
}

function dockButton(id: string, label: string, icon: SVGSVGElement): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  button.className = 'dock-button';
  const caption = document.createElement('span');
  caption.textContent = label;
  button.append(icon, caption);
  return button;
}

function facingKorean(rotation: BuildHudView['rotation']): string {
  if (rotation === 0) {
    return '남';
  }

  if (rotation === 90) {
    return '서';
  }

  if (rotation === 180) {
    return '북';
  }

  return '동';
}

function previewKorean(preview: string): string {
  if (preview === 'Preview -' || preview === '') {
    return '칸 위에 올려 위치를 확인하세요.';
  }

  if (preview.startsWith('Preview ok')) {
    return '여기에 놓을 수 있습니다.';
  }

  if (preview.startsWith('Preview rejected')) {
    return '여기에는 놓을 수 없습니다.';
  }

  return preview;
}

function noticeKorean(notice: string): string {
  if (notice === 'None' || notice === '') {
    return '';
  }

  if (notice === 'Placed ConstructionOrder') {
    return '건설을 시작했습니다.';
  }

  if (notice === 'Placed Road') {
    return '도로를 놓았습니다.';
  }

  if (notice === 'Select a resident') {
    return '주민을 먼저 선택하세요.';
  }

  if (notice === 'Destination set') {
    return '목적지를 정했습니다.';
  }

  if (notice.startsWith('Rejected:')) {
    return '놓을 수 없습니다.';
  }

  if (notice.startsWith('Resident ')) {
    return `주민 ${notice.slice('Resident '.length)}`;
  }

  return notice;
}

function selectionKorean(selection: string): string {
  if (selection.startsWith('Selection: FacilityInstance')) {
    return '건물을 선택했습니다.';
  }

  if (selection.startsWith('Selection: ConstructionOrder')) {
    return selection.replace('Selection: ConstructionOrder', '건설');
  }

  if (selection === 'Selection: Road') {
    return '도로를 선택했습니다.';
  }

  return selection;
}

function houseIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', { d: 'M5 15 L16 6 L27 15 V27 H19 V19 H13 V27 H5 Z', fill: 'currentColor' });
  return icon;
}

function millIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', { d: 'M5 27 V14 H20 V27 Z M20 18 H27 V27 H20 Z', fill: 'currentColor' });
  shape(icon, 'path', { d: 'M9 27 V20 H15 V27 Z', fill: '#fffaf4' });
  return icon;
}

function sproutIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', {
    d: 'M15 18 C9 17 6 12 7 8 C13 8 16 12 15 18 Z M17 16 C23 15 28 12 28 7 C21 7 17 11 17 16 Z',
    fill: 'currentColor',
  });
  shape(icon, 'path', {
    d: 'M16 27 V14',
    fill: 'none',
    stroke: 'currentColor',
    'stroke-width': '2.6',
    'stroke-linecap': 'round',
  });
  return icon;
}

function crateIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', { d: 'M6 13 L16 8 L26 13 L16 18 Z', fill: 'currentColor' });
  shape(icon, 'path', { d: 'M6 13 V23 L16 28 V18 Z', fill: 'currentColor', opacity: '0.72' });
  shape(icon, 'path', { d: 'M26 13 V23 L16 28 V18 Z', fill: 'currentColor', opacity: '0.5' });
  return icon;
}

function roadIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', { d: 'M12 5 H18 L24 27 H8 Z', fill: 'currentColor' });
  shape(icon, 'path', {
    d: 'M14 11 H18 M13.2 17 H18.8 M12.4 23 H19.6',
    fill: 'none',
    stroke: '#fffaf4',
    'stroke-width': '2',
    'stroke-linecap': 'round',
  });
  return icon;
}

function svg(): SVGSVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('viewBox', '0 0 32 32');
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function shape(parent: SVGSVGElement, tag: 'path', attributes: Record<string, string>): void {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);

  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }

  parent.append(element);
}
