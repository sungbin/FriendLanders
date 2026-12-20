import { townLighting } from './town-lighting';
import { Mesh, VertexData, ShaderMaterial, Vector2, Vector3, type Scene } from '@babylonjs/core';
import type { GameSession } from '../application/game-session';
type World = ReturnType<GameSession['queryWorld']>;
type Point = [number, number, number];

// Vertices are in tile units. Flatten only the near side, preserving a clear ray to the last playable cell.
const vertexSource = `
precision highp float;
attribute vec3 position;
attribute vec4 color;
uniform mat4 worldViewProjection;
uniform vec2 bounds;
uniform vec3 eye;
uniform float focused;
uniform vec3 mist;
uniform vec3 lightTint;
varying vec3 tint;
void main(){
vec3 p=position;
vec2 delta=p.xz-clamp(p.xz,vec2(0.),bounds);
float d=length(delta);
float front=dot(delta,eye.xz)/max(.001,d);
float slope=eye.y/max(.01,length(eye.xz));
float nearHeight=.08+(p.y-.08)*clamp(.32*slope,.15,.5)-.42*d;
p.y=mix(p.y,nearHeight,smoothstep(-.12,.33,front));
float haze=smoothstep(.55,9.5,d+.25*sin(.8*p.x+.54*p.z));
vec3 rgb=mix(color.rgb*lightTint,mist,haze);
float gray=dot(color.rgb,vec3(.21,.72,.07));
vec3 neutral=mix(vec3(gray*.79+.17)*vec3(1.03,1.,.96),vec3(.76),haze);
tint=mix(rgb,neutral,focused);
gl_Position=worldViewProjection*vec4(p,1.);
}`;
const fragmentSource = `
precision highp float;
varying vec3 tint;
void main(){gl_FragColor=vec4(tint,1.);}`;

export function landscapeData(view: Pick<World, 'width' | 'height' | 'cells'>) {
  const W = view.width,
    H = view.height;
  let seed = 143;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const { sin, cos, max, min } = Math;
  const p: number[] = [],
    idx: number[] = [],
    colors: number[] = [];
  const cells = new Map(view.cells.map((c) => [c.y * W + c.x, c.terrainKind]));
  function dist(x: number, z: number) {
    return Math.hypot(max(-x, x - W, 0), max(-z, z - H, 0));
  }
  function edge(x: number, z: number) {
    const a = min(W - 1, max(0, Math.floor(x))),
      b = min(H - 1, max(0, Math.floor(z)));
    return cells.get(b * W + a);
  }
  function height(x: number, z: number) {
    const d = dist(x, z);
    const ridge =
      0.5 +
      0.23 * sin(x * 0.84 + z * 0.27) +
      0.19 * cos(z * 0.96 - x * 0.34) +
      0.08 * cos(z * 1.6 + x);
    const rise = max(0, min(1, (d - 1.1 + 0.7 * sin(0.75 * x + 0.53 * z)) / 3.8));
    return 0.08 + min(1, d) * (0.06 + 0.43 * ridge) + rise * (1.1 + 5.9 * ridge * ridge);
  }
  function tri(a: Point, b: Point, c: Point, col: number, shade = 1) {
    const n = p.length / 3;
    idx.push(n, n + 1, n + 2);
    for (const [x, y, z] of [a, b, c]) {
      p.push(x, y, z);
      let base = col;
      if (dist(x, z) === 0) {
        const kind = edge(x, z);
        base = kind === 'water' ? 0x5491bb : kind === 'restricted' ? 0xbe9e65 : 0x8fa969;
      }
      colors.push(
        (((base >> 16) & 255) * shade) / 255,
        (((base >> 8) & 255) * shade) / 255,
        ((base & 255) * shade) / 255,
        1,
      );
    }
  }
  function cone(
    x: number,
    y: number,
    z: number,
    r: number,
    h: number,
    base: number,
    taper: number,
    n = 7,
  ) {
    const offset = rand() * 6;
    const pt = (i: number, t: number): Point => [
      x + cos(offset + (i * 6.283185) / n) * r * t,
      y + (t === 1 ? 0 : h),
      z + sin(offset + (i * 6.283185) / n) * r * t,
    ];
    for (let i = 0; i < n; i++) {
      const a = pt(i, 1),
        b = pt(i + 1, 1),
        c = pt(i, taper),
        d = pt(i + 1, taper),
        l = 0.87 + 0.17 * cos(offset + (i * 6.283185) / n + 2);
      tri(a, b, c, base, l);
      tri(b, c, d, base, l);
      tri(c, d, [x, y + h, z], base, 1.12);
    }
  }
  function tree(x: number, z: number, h: number) {
    const y = height(x, z) - 0.13;
    cone(x, y, z, h * 0.067, h * 0.67, 0x76533e, 0.73, 5);
    const base = [0x38654e, 0x497652, 0x557c48, 0x346559, 0x698841][Math.floor(rand() * 5)]!;
    if (rand() < 0.28) {
      const tone = rand() < 0.15 ? 0xc59043 : 0x789747;
      cone(x, y + h * 0.32, z, h * 0.29, h * 0.39, tone, 0.85);
      cone(x, y + h * 0.69, z, h * 0.25, h * 0.25, tone, 0.38);
    } else
      for (let i = 0; i < 3; i++)
        cone(
          x,
          y + h * (0.18 + i * 0.2),
          z,
          h * (0.31 - 0.047 * i),
          h * 0.44,
          base + i * 0x080804,
          0.09,
        );
  }
  const grid = (x: number, z: number): Point => [x, height(x, z), z];
  for (let x = -12; x < W + 12; x++)
    for (let z = -12; z < H + 12; z++) {
      if (x >= 0 && x < W && z >= 0 && z < H) continue;
      const X = x + 0.18 + rand() * 0.64,
        Z = z + 0.18 + rand() * 0.64,
        d = dist(X, Z),
        a = grid(x, z),
        b = grid(x + 1, z),
        c = grid(x + 1, z + 1),
        f = grid(x, z + 1);
      const rock = height(X, Z) > 1.35;
      const base = d < 1 ? 0x8fa966 : rock ? 0x788478 : 0x769456;
      tri(a, b, c, base, 0.94 + 0.11 * rand());
      tri(a, c, f, base, 0.94 + 0.12 * rand());
      if (d > 10) continue;
      // Leave irregular meadow pockets between clusters at the forest edge.
      const clearing = Math.sin(X * 1.13 + Z * 0.61) + 0.65 * Math.cos(Z * 1.42 - X * 0.51);
      if (d < 1.12 + clearing * 0.82 && clearing > -0.36) continue;
      const y = height(X, Z);
      if (rock && rand() < 0.58) {
        const h = 0.8 + rand() * 1.85,
          r = min(d * 0.7, 0.65 + rand() * 0.88);
        cone(X, y - 1.7, Z, r, h + 1.7, 0x687571, 0.78, 6);
        cone(X, y + h - 0.03, Z, r * 0.78, 0.16, 0x86965e, 0.87, 6);
      } else if (d > 0.39 && rand() < 0.56 + 0.25 * sin(x * 0.83 + z * 0.65))
        tree(X, Z, (1.1 + rand() * 1.65) * min(1, d * 0.92));
      else if (rand() < 0.28)
        cone(
          X,
          y - 0.23,
          Z,
          min(d * 0.8, 0.28 + rand() * 0.46),
          0.34 + rand() * 0.5,
          0x87918a,
          0.55,
          6,
        );
      else if (d < 2.7)
        for (let j = 0; j < 4; j++) {
          const u = X + rand() * 0.32 - 0.16,
            v = Z + rand() * 0.32 - 0.16;
          cone(
            u,
            height(u, v) - 0.08,
            v,
            min(dist(u, v), 0.12 + rand() * 0.32),
            0.17 + rand() * 0.41,
            0x648443,
            0.35,
            5,
          );
        }
    }
  const data = new VertexData();
  data.positions = p;
  data.indices = idx;
  data.colors = colors;
  return data;
}
export function addLandscape(
  scene: Scene,
  view: World,
  inFocus: () => boolean,
  get: () => GameSession,
) {
  const lighting = townLighting(scene, get, inFocus);
  const mesh = new Mesh('outer-landscape', scene);
  landscapeData(view).applyToMesh(mesh);
  mesh.scaling.setAll(view.cellSize);
  mesh.isPickable = false;
  const m = new ShaderMaterial(
    'woodland',
    scene,
    { vertexSource, fragmentSource },
    {
      attributes: ['position', 'color'],
      uniforms: ['worldViewProjection', 'bounds', 'eye', 'focused', 'mist', 'lightTint'],
    },
  );
  m.backFaceCulling = false;
  mesh.material = m;
  m.setVector2('bounds', new Vector2(view.width, view.height));
  const eye = new Vector3();
  scene.onBeforeRenderObservable.add(() => {
    scene.activeCamera?.getForwardRay().direction.scaleToRef(-1, eye);
    m.setVector3('eye', eye);
    m.setFloat('focused', inFocus() ? 1 : 0);
    lighting.update();
    m.setColor3('mist', lighting.fog);
    m.setColor3('lightTint', lighting.land);
  });
}
