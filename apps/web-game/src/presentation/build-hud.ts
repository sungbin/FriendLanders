export type BuildMode = 'select' | 'facility' | 'road' | 'move';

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
}): { update: (view: BuildHudView) => void } {
  const root = document.createElement('section');
  root.id = 'build-hud';

  const modes: BuildMode[] = ['select', 'facility', 'road', 'move'];
  const modeButtons = modes.map((mode) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = `build-${mode}`;
    button.textContent = modeLabel(mode);
    button.addEventListener('click', () => {
      handlers.onMode(mode);
    });
    return button;
  });

  const rotate = document.createElement('button');
  rotate.type = 'button';
  rotate.id = 'build-rotate';
  rotate.textContent = 'Rotate';
  rotate.addEventListener('click', () => {
    handlers.onRotate();
  });

  const cell = document.createElement('p');
  cell.id = 'build-cell';
  const preview = document.createElement('p');
  preview.id = 'build-preview';
  const notice = document.createElement('p');
  notice.id = 'build-notice';
  const selection = document.createElement('p');
  selection.id = 'build-selection';

  root.append(...modeButtons, rotate, cell, preview, notice, selection);
  document.body.append(root);

  return {
    update(view: BuildHudView): void {
      for (const button of modeButtons) {
        button.setAttribute('aria-pressed', button.id === `build-${view.mode}` ? 'true' : 'false');
      }

      const facilityMode = view.mode === 'facility';
      rotate.disabled = !facilityMode;
      rotate.textContent = facilityMode
        ? `Facing ${facingName(view.rotation)} (${view.rotation}°)`
        : 'Rotate';
      cell.textContent = view.cell;
      preview.textContent = view.preview;
      notice.textContent = view.notice;
      selection.textContent = view.selection;
    },
  };
}

function modeLabel(mode: BuildMode): string {
  if (mode === 'select') {
    return 'Select';
  }

  if (mode === 'facility') {
    return 'Facility';
  }

  if (mode === 'road') {
    return 'Road';
  }

  return 'Move';
}
