import { describeCamera, type MapCameraPose, type MapCameraRig } from '../presentation/map-camera';

export type CameraPresets = {
  original: MapCameraPose;
  village: MapCameraPose;
  low: MapCameraPose;
  overview: MapCameraPose;
};

/** Dev comparison for the showcase village. Product pages never mount this. */
export function mountCameraSettings(
  rig: MapCameraRig,
  presets: CameraPresets,
): { sync: () => void } {
  const root = document.createElement('aside');
  root.id = 'camera-settings';
  const heading = document.createElement('strong');
  heading.textContent = 'Camera Settings';
  const hide = document.createElement('button');
  hide.type = 'button';
  hide.textContent = 'Hide';
  const header = document.createElement('div');
  header.className = 'camera-settings-header';
  header.append(heading, hide);
  const note = document.createElement('p');
  note.textContent =
    'WASD moves the view. Right drag turns and tilts it. Middle drag pans. Q and E turn 90°. Home restores this opening view. Facility Rotate turns a building.';
  const presetRow = document.createElement('div');
  presetRow.className = 'camera-settings-row';
  const presetButtons = (
    [
      ['Original', presets.original],
      ['Village', presets.village],
      ['Low Angle', presets.low],
      ['Overview', presets.overview],
    ] as const
  ).map(([label, pose]) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      rig.applyPose(pose);
      sync();
    });
    return button;
  });
  presetRow.append(...presetButtons);
  const headingSlider = slider('Horizontal', -180, 180, 1, (value) => {
    rig.setHeadingDegrees(value);
  });
  const depressionSlider = slider('Depression', 20, 80, 1, (value) => {
    rig.setDepression(value);
  });
  const zoomSlider = slider('Zoom', 0.6, 3.2, 0.01, (value) => {
    rig.setMagnification(value);
  });
  const projectionRow = document.createElement('div');
  projectionRow.className = 'camera-settings-row';
  const perspective = projectionButton('Perspective', 'perspective');
  const orthographic = projectionButton('Orthographic', 'orthographic');
  projectionRow.append(perspective, orthographic);
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.textContent = 'Reset Camera';
  reset.addEventListener('click', () => {
    rig.restore();
  });
  const readout = document.createElement('textarea');
  readout.readOnly = true;
  readout.rows = 7;
  readout.spellcheck = false;
  const copy = document.createElement('button');
  copy.type = 'button';
  copy.textContent = 'Copy';
  copy.addEventListener('click', () => {
    const text = readout.value;
    void navigator.clipboard?.writeText(text).then(
      () => {
        copy.textContent = 'Copied';
      },
      () => {
        readout.focus();
        readout.select();
      },
    );
  });
  root.append(
    header,
    note,
    presetRow,
    headingSlider.root,
    depressionSlider.root,
    zoomSlider.root,
    projectionRow,
    reset,
    readout,
    copy,
  );
  document.body.append(root);
  root.dataset['collapsed'] = 'true';
  hide.textContent = 'Camera';
  hide.addEventListener('click', () => {
    const collapsed = root.dataset.collapsed === 'true';
    root.dataset.collapsed = collapsed ? 'false' : 'true';
    hide.textContent = collapsed ? 'Hide' : 'Camera';
  });

  function projectionButton(
    label: string,
    projection: 'perspective' | 'orthographic',
  ): HTMLButtonElement {
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = label;
    button.addEventListener('click', () => {
      rig.setProjection(projection);
      sync();
    });
    return button;
  }

  function sync(): void {
    const view = rig.readout();
    headingSlider.write(wrapDegrees(view.alphaDegrees));
    depressionSlider.write(view.depression);
    zoomSlider.write(view.magnification);
    perspective.setAttribute('aria-pressed', view.projection === 'perspective' ? 'true' : 'false');
    orthographic.setAttribute(
      'aria-pressed',
      view.projection === 'orthographic' ? 'true' : 'false',
    );
    const text = describeCamera({
      alpha: view.alpha,
      beta: view.beta,
      viewHeight: view.viewHeight,
      projection: view.projection,
      targetX: view.targetX,
      targetZ: view.targetZ,
    });

    if (readout.value !== text) {
      readout.value = text;
      copy.textContent = 'Copy';
    }
  }

  sync();
  return { sync };
}

function slider(
  label: string,
  min: number,
  max: number,
  step: number,
  onInput: (value: number) => void,
): { root: HTMLLabelElement; write: (value: number) => void } {
  const root = document.createElement('label');
  const name = document.createElement('span');
  name.textContent = label;
  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  const output = document.createElement('output');
  input.addEventListener('input', () => {
    onInput(Number(input.value));
    output.textContent = input.value;
  });
  root.append(name, input, output);

  return {
    root,
    write: (value) => {
      const shown = step < 1 ? value.toFixed(2) : String(Math.round(value));
      output.textContent = shown;

      if (document.activeElement === input) {
        return;
      }

      input.value = shown;
    },
  };
}

function wrapDegrees(degrees: number): number {
  const turn = 360;
  let wrapped = degrees % turn;

  if (wrapped > 180) {
    wrapped -= turn;
  }

  if (wrapped < -180) {
    wrapped += turn;
  }

  return wrapped;
}
