export type TimeHudView = {
  day: number;
  hour: number;
  minute: number;
  label: string;
  paused: boolean;
  speed: number;
};

export type TimeHudHandlers = {
  speeds: readonly number[];
  onPause: () => void;
  onResume: () => void;
  onSpeed: (speed: number) => void;
};

export function mountTimeHud(handlers: TimeHudHandlers): {
  update: (view: TimeHudView) => void;
} {
  const stack = document.createElement('div');
  stack.id = 'clock-stack';

  const brand = document.createElement('div');
  brand.id = 'brand';
  const mark = document.createElement('span');
  mark.className = 'brand-mark';
  mark.append(brandIcon());
  const name = document.createElement('span');
  name.textContent = 'FriendLanders';
  brand.append(mark, name);

  const root = document.createElement('section');
  root.id = 'time-hud';
  root.className = 'sheet';

  const clock = document.createElement('p');
  clock.id = 'time-clock';

  const controls = document.createElement('div');
  controls.id = 'time-controls';

  const pauseButton = iconButton('time-pause', '일시정지', pauseIcon());
  pauseButton.addEventListener('click', () => {
    handlers.onPause();
  });
  const playButton = iconButton('time-play', '재생', playIcon());
  playButton.addEventListener('click', () => {
    handlers.onResume();
  });

  const speeds = document.createElement('div');
  speeds.id = 'time-speeds';
  const speedButtons = handlers.speeds.map((speed) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset['speed'] = String(speed);
    button.textContent = `${speed}x`;
    button.addEventListener('click', () => {
      handlers.onSpeed(speed);
    });
    speeds.append(button);
    return button;
  });

  controls.append(pauseButton, playButton, speeds);
  root.append(clock, controls);
  stack.append(brand, root);
  document.body.append(stack);

  return {
    update(view: TimeHudView): void {
      const hour = String(view.hour).padStart(2, '0');
      const minute = String(view.minute).padStart(2, '0');
      clock.textContent = `${view.day}일차 · ${hour}:${minute}`;
      pauseButton.setAttribute('aria-pressed', view.paused ? 'true' : 'false');
      playButton.setAttribute('aria-pressed', view.paused ? 'false' : 'true');

      for (const button of speedButtons) {
        button.setAttribute(
          'aria-pressed',
          button.dataset['speed'] === String(view.speed) ? 'true' : 'false',
        );
      }
    },
  };
}

function iconButton(id: string, label: string, icon: SVGSVGElement): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.id = id;
  button.className = 'time-icon';
  button.setAttribute('aria-label', label);
  button.append(icon);
  return button;
}

function brandIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', { d: 'M6 16 L16 7 L26 16 V25 H6 Z', fill: '#f4d27a' });
  shape(icon, 'path', { d: 'M13 25 V18 H19 V25', fill: '#c9844a' });
  shape(icon, 'path', {
    d: 'M20 12c2-3 5-3 6-1-2 0-3 2-3 3 2 0 3-1 4-2-1 3-4 4-7 2z',
    fill: '#7dae55',
  });
  return icon;
}

function pauseIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'rect', {
    x: '10',
    y: '8',
    width: '4',
    height: '16',
    rx: '1.5',
    fill: 'currentColor',
  });
  shape(icon, 'rect', {
    x: '18',
    y: '8',
    width: '4',
    height: '16',
    rx: '1.5',
    fill: 'currentColor',
  });
  return icon;
}

function playIcon(): SVGSVGElement {
  const icon = svg();
  shape(icon, 'path', { d: 'M12 8 L24 16 L12 24 Z', fill: 'currentColor' });
  return icon;
}

function svg(): SVGSVGElement {
  const element = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  element.setAttribute('viewBox', '0 0 32 32');
  element.setAttribute('aria-hidden', 'true');
  return element;
}

function shape(
  parent: SVGSVGElement,
  tag: 'path' | 'rect',
  attributes: Record<string, string>,
): void {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);

  for (const [key, value] of Object.entries(attributes)) {
    element.setAttribute(key, value);
  }

  parent.append(element);
}
