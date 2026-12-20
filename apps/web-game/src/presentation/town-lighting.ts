import {
  Color3,
  GlowLayer,
  type DirectionalLight,
  type HemisphericLight,
  Scene,
} from '@babylonjs/core';
import { lightCycle } from './light-cycle';
import type { GameSession } from '../application/game-session';

const rgb = Color3.FromHexString;
const palette = [
  {
    sun: rgb('#fff4e0'),
    sky: rgb('#f4f0e6'),
    land: rgb('#ffffff'),
    fog: rgb('#c5ddd4'),
    ambient: 0.55,
    direct: 0.95,
  },
  {
    sun: rgb('#ffc691'),
    sky: rgb('#aea6d5'),
    land: rgb('#b5a8c4'),
    fog: rgb('#aaa6cb'),
    ambient: 0.56,
    direct: 0.66,
  },
  {
    sun: rgb('#ff9544'),
    sky: rgb('#ffc098'),
    land: rgb('#ffae73'),
    fog: rgb('#e49368'),
    ambient: 0.64,
    direct: 0.88,
  },
  {
    sun: rgb('#88a1ee'),
    sky: rgb('#697fc8'),
    land: rgb('#424e88'),
    fog: rgb('#494b80'),
    ambient: 0.41,
    direct: 0.22,
  },
] as const;

export function townLighting(scene: Scene, get: () => GameSession, focused: () => boolean) {
  const sun = scene.getLightByName('sun') as DirectionalLight;
  const fill = scene.getLightByName('fill') as HemisphericLight;
  const glow = new GlowLayer('lanterns', scene, { mainTextureRatio: 0.5, blurKernelSize: 28 });
  glow.isEnabled = false;
  const fog = new Color3(),
    land = new Color3();
  scene.fogMode = Scene.FOGMODE_LINEAR;
  scene.fogStart = -180;
  let previous = '';
  function update() {
    const { time, stage } = get().readState();
    const focus = focused();
    const id = time.minuteOfDay + ':' + focus + ':' + stage.stageId;
    if (id === previous) return;
    previous = id;
    const { dawn, dusk, night } = lightCycle(time.minuteOfDay, stage.daylight, stage.ticksPerDay);
    const weights = focus ? [1, 0, 0, 0] : [1 - dawn - dusk - night, dawn, dusk, night];
    const mix = (key: 'sun' | 'sky' | 'fog' | 'land', out: Color3) => {
      out.set(0, 0, 0);
      palette.forEach((p, i) => p[key].scaleAndAddToRef(weights[i]!, out));
    };
    mix('sun', sun.diffuse);
    mix('sky', fill.diffuse);
    mix('fog', fog);
    mix('land', land);
    sun.intensity = palette.reduce((v, p, i) => v + p.direct * weights[i]!, 0);
    fill.intensity = palette.reduce((v, p, i) => v + p.ambient * weights[i]!, 0);
    glow.intensity = focus ? 0 : night * 2.8 + dusk * 0.83 + dawn * 0.65;
    glow.isEnabled = glow.intensity > 0.005;
    if (focus) fog.set(0.76, 0.76, 0.76);
    // Keep haze on the distant ridges at night without tinting nearby buildings.
    const haze = focus ? 0 : 0.14 * dusk + 0.12 * dawn;
    scene.fogColor.copyFrom(fog);
    scene.fogEnd = 200 / Math.max(haze, 0.00001) - 180;
    scene.clearColor.set(fog.r, fog.g, fog.b, 1);
  }
  return { update, fog, land };
}
