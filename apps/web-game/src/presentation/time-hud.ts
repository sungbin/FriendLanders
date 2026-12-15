export type TimeHudView = {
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
  const root = document.createElement('section');
  root.id = 'time-hud';

  const clock = document.createElement('p');
  clock.id = 'time-clock';

  const status = document.createElement('p');
  status.id = 'time-status';

  const pauseButton = document.createElement('button');
  pauseButton.id = 'time-pause';
  pauseButton.type = 'button';
  pauseButton.addEventListener('click', () => {
    if (pauseButton.dataset['paused'] === 'true') {
      handlers.onResume();
      return;
    }

    handlers.onPause();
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

  root.append(clock, status, pauseButton, speeds);
  document.body.append(root);

  return {
    update(view: TimeHudView): void {
      clock.textContent = view.label;
      status.textContent = view.paused ? 'Paused' : 'Running';
      pauseButton.textContent = view.paused ? 'Resume' : 'Pause';
      pauseButton.dataset['paused'] = view.paused ? 'true' : 'false';

      for (const button of speedButtons) {
        button.setAttribute(
          'aria-pressed',
          button.dataset['speed'] === String(view.speed) ? 'true' : 'false',
        );
      }
    },
  };
}
