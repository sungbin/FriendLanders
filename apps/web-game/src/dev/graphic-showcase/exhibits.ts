import { campfireModel } from '../../presentation/models/campfire';
import { fishingGear } from '../../presentation/models/fishing';
import { carryFish } from '../../presentation/models/catch';
import { townCapacity, townDisplayCapacity } from '../../application/storage-settings';
import { bayCount } from '../../presentation/stock/packing';
import { distribute } from './facts';
import { attachNursery } from './nursery';
import { seatedMeal, reap } from './resident-poses';
import { buildings } from './catalog';
import {
  TransformNode,
  MeshBuilder,
  Color3,
  StandardMaterial,
  type Scene,
  type Mesh,
} from '@babylonjs/core';
import {
  residentFigureHeight,
  sampleAppearance,
  type Appearance,
  type WorkRole,
} from '../../presentation/models/resident-assets';
import { attachProp, hasProp } from '../../presentation/models/scenery-props';
import { attachStructure } from '../../presentation/models/facility-model';
import { attachRoad } from '../../presentation/models/road-tile';
import { attachNatural } from '../../presentation/models/natural-marker';
import {
  applyBuildingStock,
  renderPackedStock,
  loadStackModels,
} from '../../presentation/models/stack-assets';
import { loadBuildingModels } from '../../presentation/models/building-assets';
import { syncCropModel, type CropVisual } from '../../presentation/crop-visual';
import { syncTreeModel } from '../../presentation/tree-visual';
import { attachResourceToken } from '../../presentation/models/stored-piles';
import { TERRAIN_TOP, type EntityLayout } from '../../presentation/world-layout';
import { PALETTE } from '../../presentation/palette';
import type { ModelContext } from '../../presentation/models/parts';
import type { StockLine } from '../../presentation/stock/building-stock';
import { stockStage } from '../../presentation/stock/stock-stage';
import type { GroupId } from './catalog';
import { TABS } from './catalog';
import {
  fruitSupported,
  stockSlots,
  STACK_GOODS,
  STACK_QUANTITIES,
  stackCaption,
  STORAGE_SLOT_CAPACITY,
  TREE_SPECIES,
  TREE_STAGES,
} from './facts';
import { placeCells } from './layout';

export type Figure = Appearance['figure'];
export type Station = {
  name: string;
  root: TransformNode;
  setStock?: (quantity: number, filter: string, warehouseTotal: number) => void;
  update?: (figure: Figure, time: number) => void;
};

const work: [
  string,
  Appearance['outfit'],
  Appearance['animation'],
  Appearance['heldProp'],
  string,
  number,
][] = [
  ['벌목', 'lumberjack', 'chop-tree', 'axe', 'pine', 0.65],
  ['채석', 'quarry-worker', 'mine-rock', 'pickaxe', 'rock', 0.6],
  ['건설', 'builder', 'hammer', 'hammer', 'log-pile', 0.55],
  ['파종', 'farmer', 'sow-seeds', 'seed-bag', 'field-tilled', 0.78],
  ['수확', 'farmer', 'harvest-with-sickle', 'sickle', 'wheat-mature', 0.4],
  ['제재', 'sawmill', 'sawmill-work', 'plank', 'log-pile', 0.66],
  ['식재', 'forester', 'plant-sapling', null, 'pine-sapling', 0.34],
  ['낚시', 'fisher', 'idle', null, 'water', 1],
  ['철거 · 망치', 'builder', 'hammer', 'hammer', 'rock', 0.48],
];
const stages: [string, CropVisual['phase'], number][] = [
  ['경작지', 'empty', 0],
  ['발아', 'growing', 0.2],
  ['성장', 'growing', 0.7],
  ['성숙', 'mature', 1],
];

const outfits: [string, WorkRole | null][] = [
  ['기본 외형', null],
  ['건축가', 'builder'],
  ['농부', 'farmer'],
  ['벌목꾼', 'lumberjack'],
  ['채석공', 'quarry-worker'],
  ['제재공', 'sawmill'],
  ['임업인', 'forester'],
  ['낚시꾼', 'fisher'],
  ['운반자 · 미지원', null],
];

type Kit = {
  scene: Scene;
  ctx: ModelContext;
  material: (color: string) => StandardMaterial;
};

export function createKit(scene: Scene): Kit {
  const mats = new Map<string, StandardMaterial>();
  function material(color: string) {
    let m = mats.get(color);
    if (!m) {
      m = new StandardMaterial(color, scene);
      m.diffuseColor = Color3.FromHexString(color).scale(0.43);
      m.specularColor = Color3.Black();
      mats.set(color, m);
    }
    return m;
  }
  const ctx: ModelContext = {
    scene,
    material,
    cast: (mesh) => {
      mesh.isPickable = true;
    },
    receive: false,
  };
  return { scene, ctx, material };
}

function tile(kit: Kit, name: string, x: number, z: number, diameter: number) {
  const root = new TransformNode(name, kit.scene);
  root.position.set(x, 0, z);
  for (const [y, color] of [
    [-0.105, '#ac956f'],
    [-0.045, '#99be73'],
  ] as const) {
    const base = MeshBuilder.CreateCylinder(
      'base',
      { diameter, height: 0.09, tessellation: 48 },
      kit.scene,
    );
    base.parent = root;
    base.position.y = y;
    base.material = kit.material(color);
  }
  return root;
}

function cellsOf(id: GroupId, count: number) {
  const tab = TABS.find((item) => item.id === id)!;
  return { tab, cells: placeCells(count, tab.layout) };
}

function actor(kit: Kit, root: TransformNode, x = 0, z = 0.08) {
  const person = new TransformNode('actor', kit.scene);
  person.parent = root;
  person.position.set(x, 0, z);
  person.rotation.y = 2.13;
  return person;
}

function pose(person: TransformNode, state: Appearance, time: number) {
  poseAt(person, state, time, true);
}

function poseAt(person: TransformNode, state: Appearance, time: number, loop: boolean) {
  if (person.metadata?.figure !== state.figure || person.metadata?.outfit !== state.outfit) {
    sampleAppearance(person, state, 0);
    for (const mesh of person.getChildMeshes()) mesh.isPickable = true;
  }
  const clip = person.metadata.groups[0];
  const seconds = (clip.to - clip.from) / clip.targetedAnimations[0].animation.framePerSecond;
  const phase =
    seconds > 0 ? (loop ? (time / seconds) % 1 : Math.min(1, Math.max(0, time / seconds))) : 0;
  sampleAppearance(person, state, phase);
}

function namedNode(root: TransformNode, suffix: string) {
  return root
    .getDescendants(false)
    .find((node) => node.name.endsWith('/' + suffix) || node.name.endsWith(suffix));
}

function carryBone(person: TransformNode) {
  const log = namedNode(person, 'carried-log');
  if (log instanceof TransformNode) return log;
  const grip = namedNode(person, 'grip-R');
  if (grip instanceof TransformNode) return grip;
  return person;
}

function clearChildren(node: TransformNode) {
  for (const child of [...node.getChildren()]) child.dispose();
}

function attachHeldModel(kit: Kit, parent: TransformNode, id: string, width: number) {
  if (!hasProp(id) || width <= 0) return false;
  const holder = new TransformNode(parent.name + ':' + id, kit.scene);
  holder.parent = parent;
  if (!attachProp(kit.ctx, holder, id, width, 0)) {
    holder.dispose();
    return false;
  }
  const pivot = holder.getChildren()[0];
  if (pivot instanceof TransformNode) {
    pivot.computeWorldMatrix(true);
    const bounds = pivot.getHierarchyBoundingVectors(true);
    pivot.position.y -= (bounds.min.y + bounds.max.y) / 2;
  }
  return true;
}

function adultState(
  figure: Figure,
  outfit: Appearance['outfit'],
  animation: Appearance['animation'],
  heldProp: Appearance['heldProp'],
): Appearance {
  if (figure === 'child') return { figure, outfit: null, animation: 'idle', heldProp: null };
  return { figure, outfit, animation, heldProp };
}

function hideSources(scene: Scene) {
  for (const mesh of scene.meshes)
    if (mesh.isEnabled() && mesh.parent === null) mesh.isVisible = false;
}

let buildingsReady: Promise<void> | null = null;
export function loadBuildings(scene: Scene) {
  buildingsReady ??= Promise.all([loadBuildingModels(scene), loadStackModels(scene)]).then(() => {
    hideSources(scene);
  });
  return buildingsReady;
}

function lot(kind: string, role: EntityLayout['role'], width: number, depth: number): EntityLayout {
  const cells = [];
  for (let y = 0; y < depth; y += 1) for (let x = 0; x < width; x += 1) cells.push({ x, y });
  return {
    name: kind,
    role,
    kind,
    x: 0,
    y: 0,
    cells,
    cellSize: 1,
    worldX: 0,
    worldZ: 0,
    rotation: 0,
    yaw: 0,
    links: null,
  };
}

function fisherStation(
  kit: Kit,
  root: TransformNode,
  name: string,
  action: 'idle' | 'cast' | 'carry',
): Station {
  const cast = action === 'cast';
  const person = actor(kit, root, cast ? -0.56 : 0, cast ? 0.34 : 0.05);
  if (cast) {
    const pond = MeshBuilder.CreateCylinder(
      'pond',
      { diameter: 0.84, height: 0.016, tessellation: 12 },
      kit.scene,
    );
    pond.parent = root;
    pond.position.set(0.4, 0, -0.27);
    pond.material = kit.material('#50baba');
  }
  return {
    name,
    root,
    update(figure, time) {
      const adult = figure !== 'child';
      if (person.metadata?.figure !== figure) {
        person.metadata?.fishingKit?.dispose();
        person.metadata?.catchBox?.dispose();
      }
      const loaded = adult && action === 'carry';
      pose(
        person,
        {
          figure,
          outfit: adult ? 'fisher' : null,
          animation: loaded ? 'walk' : 'idle',
          heldProp: null,
        },
        time,
      );
      person.metadata.activity = adult && cast ? { castProgress: (time % 4) / 4 } : undefined;
      fishingGear(kit.ctx, person, residentFigureHeight(figure), adult, cast ? 2.13 : undefined);
      carryFish(kit.ctx, person, loaded);
    },
  };
}

function createG01(kit: Kit): Station[] {
  const { tab, cells } = cellsOf('G01', outfits.length);
  return outfits.map(([name, outfit], i) => {
    const cell = cells[i]!;
    const root = tile(kit, name, cell.x, cell.z, tab.layout.tile);
    if (outfit === 'fisher') return fisherStation(kit, root, name, 'idle');
    const person = actor(kit, root, 0, 0.05);
    return {
      name,
      root,
      update(figure, time) {
        const blocked = name.startsWith('운반자') || (figure === 'child' && outfit !== null);
        pose(
          person,
          {
            figure,
            outfit: blocked ? null : outfit,
            animation: 'idle',
            heldProp: null,
          },
          time,
        );
      },
    };
  });
}

function createG02(kit: Kit): Station[] {
  const items: [string, Appearance['animation'] | 'seated-meal' | null][] = [
    ['대기', 'idle'],
    ['걷기', 'walk'],
    ['달리기 · 미지원', null],
    ['앉아서 식사', 'seated-meal'],
    ['휴식 · 미지원', null],
    ['수면', 'outdoor-sleep'],
  ];
  const { tab, cells } = cellsOf('G02', items.length);
  return items.map(([name, action], i) => {
    const cell = cells[i]!;
    const root = tile(kit, name, cell.x, cell.z, tab.layout.tile);
    const person = actor(kit, root, 0, 0.05);
    const meal = action === 'seated-meal' ? seatedMeal(person, kit.material) : null;
    const animation = action === 'seated-meal' || !action ? 'idle' : action;
    return {
      name,
      root,
      update(figure, time) {
        pose(person, { figure, outfit: null, animation, heldProp: null }, meal ? 0 : time);
        meal?.(time, figure === 'child');
      },
    };
  });
}

function createG03(kit: Kit): Station[] {
  const { tab, cells } = cellsOf('G03', work.length);
  return work.map(([name, outfit, animation, heldProp, id, size], i) => {
    const cell = cells[i]!;
    const root = tile(kit, name, cell.x, cell.z, tab.layout.tile);
    if (outfit === 'fisher') return fisherStation(kit, root, name, 'cast');
    const person = new TransformNode('actor', kit.scene),
      target = new TransformNode('target', kit.scene);
    person.parent = target.parent = root;
    person.position.set(-0.28, 0, 0.18);
    person.rotation.y = 2.13;
    const harvest = animation === 'harvest-with-sickle' ? reap(person) : null;
    if (harvest) {
      person.rotation.y = 1.84;
      target.position.set(0.22, 0, 0.04);
    } else target.position.set(0.32, 0, -0.17);
    if (!attachProp(kit.ctx, target, id, size, 0)) throw Error(id);
    return {
      name,
      root,
      update(figure, time) {
        const state: Appearance =
          figure === 'child'
            ? { figure, outfit: null, animation: 'idle', heldProp: null }
            : { figure, outfit, animation, heldProp };
        if (harvest && figure !== 'child') {
          pose(person, { ...state, animation: 'idle' }, 0);
          harvest(time);
        } else pose(person, state, time);
      },
    };
  });
}

function createG04(kit: Kit): Station[] {
  const items: {
    name: string;
    outfit: WorkRole;
    animation: Appearance['animation'];
    heldProp: Appearance['heldProp'];
    token: string | null;
    sapling: boolean;
    adultOnly: boolean;
  }[] = [
    {
      name: '생선 운반',
      outfit: 'fisher',
      animation: 'walk',
      heldProp: null,
      token: null,
      sapling: false,
      adultOnly: true,
    },
    {
      name: '원목 운반',
      outfit: 'lumberjack',
      animation: 'carry-walk',
      heldProp: 'log',
      token: null,
      sapling: false,
      adultOnly: true,
    },
    {
      name: '석재 운반',
      outfit: 'quarry-worker',
      animation: 'carry-walk',
      heldProp: null,
      token: 'stone',
      sapling: false,
      adultOnly: true,
    },
    {
      name: '식량 운반',
      outfit: 'farmer',
      animation: 'carry-walk',
      heldProp: null,
      token: 'food',
      sapling: false,
      adultOnly: true,
    },
    {
      name: '판재 운반',
      outfit: 'sawmill',
      animation: 'carry-walk',
      heldProp: 'plank',
      token: null,
      sapling: false,
      adultOnly: true,
    },
    {
      name: '묘목 운반 · carry-sapling',
      outfit: 'forester',
      animation: 'carry-sapling',
      heldProp: null,
      token: null,
      sapling: true,
      adultOnly: true,
    },
    {
      name: '집기 · pick-up',
      outfit: 'lumberjack',
      animation: 'pick-up',
      heldProp: 'log',
      token: null,
      sapling: false,
      adultOnly: true,
    },
    {
      name: '내려놓기 · put-down',
      outfit: 'lumberjack',
      animation: 'put-down',
      heldProp: 'log',
      token: null,
      sapling: false,
      adultOnly: true,
    },
    {
      name: '빈손 이동',
      outfit: 'lumberjack',
      animation: 'walk',
      heldProp: null,
      token: null,
      sapling: false,
      adultOnly: false,
    },
  ];
  const { tab, cells } = cellsOf('G04', items.length);
  return items.map((item, i) => {
    const cell = cells[i]!;
    const root = tile(kit, item.name, cell.x, cell.z, tab.layout.tile);
    if (item.outfit === 'fisher') return fisherStation(kit, root, item.name, 'carry');
    const person = actor(kit, root, 0, 0.05);
    const hold = new TransformNode(item.name + '-hold', kit.scene);
    hold.parent = person;
    let tokens: Mesh[] = [];
    let holdKey = '';
    return {
      name: item.name,
      root,
      update(figure, time) {
        const childWalk = figure === 'child' && !item.adultOnly;
        const unsupported = figure === 'child' && item.adultOnly;
        pose(
          person,
          unsupported
            ? { figure, outfit: null, animation: 'idle', heldProp: null }
            : childWalk
              ? { figure, outfit: null, animation: 'walk', heldProp: null }
              : adultState(figure, item.outfit, item.animation, item.heldProp),
          time,
        );
        hold.parent = carryBone(person);
        hold.position.setAll(0);
        hold.rotation.setAll(0);
        const key =
          figure + ':' + (unsupported ? '' : (item.token ?? (item.sapling ? 'sapling' : '')));
        if (holdKey !== key) {
          for (const mesh of tokens) mesh.dispose();
          tokens = [];
          clearChildren(hold);
          holdKey = key;
          if (!unsupported && item.token)
            tokens = attachResourceToken(kit.ctx, hold, item.name + '-token', item.token, {
              x: 0,
              y: 0.02,
              z: 0.02,
              scale: 3.6,
            });
          if (!unsupported && item.sapling)
            attachHeldModel(kit, hold, hasProp('root-ball') ? 'root-ball' : 'pine-sapling', 0.46);
        }
        hold.setEnabled(!unsupported && (item.token !== null || item.sapling));
        for (const mesh of tokens) mesh.setEnabled(!unsupported && item.token !== null);
      },
    };
  });
}

async function createG05(kit: Kit): Promise<Station[]> {
  const items: {
    name: string;
    kind: string;
    role: EntityLayout['role'];
    w: number;
    d: number;
    empty?: boolean;
  }[] = [
    ...Object.entries(buildings).map(([kind, [name, w, d]]) => ({
      kind,
      name,
      w,
      d,
      role: 'facility' as const,
    })),
    { name: '모닥불 · 꺼짐', kind: 'campfire', role: 'facility', w: 1, d: 1, empty: true },
    { name: '모닥불 · 불멍', kind: 'campfire', role: 'facility', w: 1, d: 1 },
    { name: '건설 중 · 주문 비계', kind: 'simple-facility', role: 'order', w: 2, d: 1 },
    {
      name: '제재소 · 빈 상태',
      kind: 'test-mill',
      role: 'facility',
      w: 2,
      d: 2,
      empty: true,
    },
  ];
  const { tab, cells } = cellsOf('G05', items.length);
  return Promise.all(
    items.map(async (item, i) => {
      const cell = cells[i]!;
      const root = tile(kit, item.name, cell.x, cell.z, tab.layout.tile);
      const model = new TransformNode(item.kind, kit.scene);
      model.parent = root;
      model.scaling.setAll(0.72);
      if (item.kind === 'campfire') {
        model.scaling.setAll(1.65);
        campfireModel(kit.ctx, model).setEnabled(!item.empty);
        return { name: item.name, root };
      }
      if (item.kind === 'forestry-office') {
        await attachNursery(model);
        return { name: item.name, root };
      }
      attachStructure(kit.ctx, model, lot(item.kind, item.role, item.w, item.d), null, 1);
      function setStock(quantity: number, filter: string, warehouseTotal: number) {
        const lines: StockLine[] = [];
        if (!item.empty && item.role === 'facility') {
          const slots = stockSlots(item.kind, filter);
          for (const [index, [id, role]] of slots.entries()) {
            const capacity =
              role === 'stored' ? townCapacity : townDisplayCapacity(item.kind, id, role);
            const amount =
              role === 'stored'
                ? distribute(warehouseTotal, index, slots.length)
                : capacity === null
                  ? quantity
                  : Math.floor((warehouseTotal * capacity) / townCapacity);
            lines.push(line(id, amount, capacity, role));
          }
        }
        applyBuildingStock(model, lines);
      }
      return { name: item.name, root, setStock };
    }),
  );
}

function line(
  resourceId: string,
  quantity: number,
  capacity: number | null,
  role: StockLine['role'],
): StockLine {
  return {
    resourceId,
    role,
    label: resourceId,
    quantity,
    reserved: 0,
    available: quantity,
    inTransit: 0,
    capacity,
    stage: stockStage(quantity, capacity),
    status: 'ok',
    modelId: resourceId,
  };
}

export function mixedExhibits(kit: Kit): Station[] {
  const cases: [string, Record<string, number>][] = [
    ['원목 ' + STORAGE_SLOT_CAPACITY, { wood: STORAGE_SLOT_CAPACITY }],
    ['당근 5 · 밀 5', { carrot: 5, wheat: 5 }],
    ['당근 15 · 밀 15', { carrot: 15, wheat: 15 }],
    ['원목 · 석재 · 사과 각 10', { wood: 10, stone: 10, apple: 10 }],
    ['6종 혼합 · 68개', { wood: 14, stone: 8, plank: 9, carrot: 12, wheat: 18, apple: 7 }],
    [
      '만재 · ' + townCapacity + '개',
      Object.fromEntries(
        STACK_GOODS.map(({ id }, i) => [id, distribute(townCapacity, i, STACK_GOODS.length)]),
      ),
    ],
    ['출고 전 · 85개', { wood: 35, plank: 30, apple: 20 }],
    ['원목 30개 출고 · 55개', { wood: 5, plank: 30, apple: 20 }],
    ['판재 30개 출고 · 25개', { wood: 5, apple: 20 }],
  ];
  return cases.map(([name, amounts], i) => {
    const root = tile(kit, name, ((i % 3) - 1) * 6.4, (1 - Math.floor(i / 3)) * 5.65, 4);
    const single =
      i < 4 && Object.values(amounts).reduce((n, v) => n + v, 0) <= STORAGE_SLOT_CAPACITY;
    const slots = Array.from({ length: single ? 1 : bayCount }, (_, k) => {
      const slot = new TransformNode('bay-' + k, kit.scene);
      slot.parent = root;
      if (single) {
        slot.scaling.setAll(1.9);
        slot.position.y = 0.02;
      } else slot.position.set(((k % 3) - 1) * 1.06, 0.01, k < 3 ? 0.56 : -0.56);
      const base = MeshBuilder.CreateBox('bay', { width: 1, height: 0.04, depth: 1 }, kit.scene);
      base.parent = slot;
      base.position.y = -0.008;
      base.material = kit.material('#c4a77d');
      return slot;
    });
    renderPackedStock(
      slots,
      Object.entries(amounts).map(([id, q]) => line(id, q, townCapacity, 'stored')),
      single ? STORAGE_SLOT_CAPACITY : townCapacity,
    );
    return { root, name };
  });
}

function createG06(kit: Kit): Station[] {
  const items = STACK_GOODS.flatMap((goods) =>
    STACK_QUANTITIES.map((quantity) => ({ goods, quantity })),
  );
  const { tab, cells } = cellsOf('G06', items.length);
  return items.map((item, i) => {
    const cell = cells[i]!;
    const name = stackCaption(item.goods.label, item.quantity);
    const root = tile(kit, name, cell.x, cell.z, tab.layout.tile);
    const pivot = new TransformNode('stack', kit.scene);
    pivot.parent = root;
    pivot.position.set(0, 0.02, 0);
    pivot.rotation.y = Math.PI;
    pivot.scaling.setAll(1.55);
    const slot = new TransformNode(item.goods.slot, kit.scene);
    slot.parent = pivot;
    renderPackedStock(
      [slot],
      [line(item.goods.id, item.quantity, STORAGE_SLOT_CAPACITY, 'stored')],
      STORAGE_SLOT_CAPACITY,
    );
    return { name, root };
  });
}

function createG07(kit: Kit): Station[] {
  return ['grain', 'carrot'].flatMap((cropId, row) =>
    stages.map(([stage, phase, progress], col) => {
      const name = (row ? '당근' : '밀') + ' · ' + stage,
        root = tile(
          kit,
          name,
          (((row * 4 + col) % 4) - 1.5) * 2.55,
          (0.5 - Math.floor((row * 4 + col) / 4)) * 3.48,
          1.88,
        ),
        plot = new TransformNode('plot', kit.scene);
      plot.parent = root;
      plot.scaling.setAll(1.42);
      plot.position.y = -TERRAIN_TOP * 1.42;
      syncCropModel(kit.ctx, plot, {
        cropId,
        phase,
        progress,
        yieldQuantity: 0,
        yieldResourceId: null,
      });
      return { name, root };
    }),
  );
}

function createG08(kit: Kit): Station[] {
  const items = TREE_SPECIES.flatMap((species) => TREE_STAGES.map((stage) => ({ species, stage })));
  const { tab, cells } = cellsOf('G08', items.length);
  return items.map((item, i) => {
    const cell = cells[i]!;
    const unsupported = item.stage.id === 'fruit' && !fruitSupported(item.species.id);
    const name = item.species.label + ' · ' + item.stage.label + (unsupported ? ' · 미지원' : '');
    const root = tile(kit, name, cell.x, cell.z, tab.layout.tile);
    if (!unsupported) {
      const tree = new TransformNode('tree', kit.scene);
      tree.parent = root;
      tree.scaling.setAll(1.7);
      syncTreeModel(kit.ctx, tree, {
        speciesId: item.species.id,
        phase: item.stage.phase,
        progress: item.stage.progress,
        fruitReady: item.stage.fruitReady,
        fruitResourceId: item.species.fruitResourceId,
      });
    }
    return { name, root };
  });
}

function pad(kit: Kit, parent: TransformNode, x: number, z: number, color: string, y = 0.04) {
  const mesh = MeshBuilder.CreateBox('cell', { width: 0.96, depth: 0.96, height: 0.08 }, kit.scene);
  mesh.parent = parent;
  mesh.position.set(x, y, z);
  mesh.material = kit.material(color);
  mesh.isPickable = true;
  return mesh;
}

function createG09(kit: Kit): Station[] {
  const names = ['도로 연결', '물 지형 · 해안 미지원', '자연 경관', '지형과 조명'];
  const { tab, cells } = cellsOf('G09', names.length);
  return names.map((name, i) => {
    const cell = cells[i]!;
    const root = tile(kit, name, cell.x, cell.z, tab.layout.tile);
    if (i === 0) {
      const roads = [
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
        { x: -1, y: 0 },
        { x: 0, y: -1 },
        { x: 1, y: 1 },
      ];
      for (const road of roads) {
        const node = new TransformNode('road', kit.scene);
        node.parent = root;
        node.position.set(road.x * 0.7, 0, road.y * 0.7);
        const links = {
          east: roads.some((item) => item.x === road.x + 1 && item.y === road.y),
          west: roads.some((item) => item.x === road.x - 1 && item.y === road.y),
          north: roads.some((item) => item.x === road.x && item.y === road.y + 1),
          south: roads.some((item) => item.x === road.x && item.y === road.y - 1),
        };
        attachRoad(kit.ctx, node, { ...lot('road', 'road', 1, 1), links, cellSize: 0.7 }, null, 1);
      }
    } else if (i === 1) {
      for (let x = -1; x <= 1; x += 1)
        for (let z = -1; z <= 1; z += 1)
          pad(kit, root, x * 0.7, z * 0.7, x >= 0 ? PALETTE.water : PALETTE.grass);
    } else if (i === 2) {
      const kinds = [
        ['timber', -0.9, 0.4],
        ['rock', 0.9, 0.35],
        ['unspecified', 0, -0.7],
      ] as const;
      for (const [kind, x, z] of kinds) {
        const node = new TransformNode(kind, kit.scene);
        node.parent = root;
        node.position.set(x, 0, z);
        attachNatural(kit.ctx, node, { ...lot(kind, 'natural', 1, 1), kind }, null, 1);
      }
      const pine = new TransformNode('pine', kit.scene);
      pine.parent = root;
      pine.position.set(-0.15, 0, 0.85);
      attachProp(kit.ctx, pine, 'pine', 0.9, 0);
    } else {
      const kinds = [
        [PALETTE.grass, -0.7, 0.5],
        [PALETTE.grassAlt, 0.2, 0.5],
        [PALETTE.water, -0.7, -0.4],
        [PALETTE.restricted, 0.2, -0.4],
        [PALETTE.unknownTerrain, 1.05, 0.05],
      ] as const;
      for (const [color, x, z] of kinds) pad(kit, root, x, z, color);
    }
    return { name, root };
  });
}

function createG10(kit: Kit): Station[] {
  const names = ['벌목 후 운반', '수확 후 운반', '자재 공급과 건설', '귀가와 취침'];
  const { tab, cells } = cellsOf('G10', names.length);
  return names.map((name, i) => {
    const cell = cells[i]!;
    const root = tile(kit, name, cell.x, cell.z, tab.layout.tile);
    const person = actor(kit, root, -1.15, 0.35);
    const left = new TransformNode('left', kit.scene);
    const right = new TransformNode('right', kit.scene);
    left.parent = right.parent = root;
    left.position.set(-1.15, 0, -0.55);
    right.position.set(1.2, 0, -0.45);
    if (i === 0) {
      attachProp(kit.ctx, left, 'pine', 0.95, 0);
      attachStructure(kit.ctx, right, lot('storage', 'facility', 2, 2), null, 1);
      right.scaling.setAll(0.62);
    } else if (i === 1) {
      const plot = new TransformNode('plot', kit.scene);
      plot.parent = left;
      plot.scaling.setAll(1.35);
      syncCropModel(kit.ctx, plot, {
        cropId: 'grain',
        phase: 'mature',
        progress: 1,
        yieldQuantity: 0,
        yieldResourceId: null,
      });
      attachStructure(kit.ctx, right, lot('storage', 'facility', 2, 2), null, 1);
      right.scaling.setAll(0.62);
    } else if (i === 2) {
      attachProp(kit.ctx, left, 'log-pile', 0.72, 0);
      attachStructure(kit.ctx, right, lot('simple-facility', 'order', 2, 1), null, 1);
      right.scaling.setAll(0.85);
    } else {
      attachProp(kit.ctx, left, 'pine', 0.7, 0);
      attachStructure(kit.ctx, right, lot('simple-facility', 'facility', 2, 1), null, 1);
      right.scaling.setAll(0.9);
    }
    let tokens: Mesh[] = [];
    let tokenKey = '';
    return {
      name,
      root,
      update(figure, time) {
        const cycle = 8;
        const t = (((time % cycle) + cycle) % cycle) / cycle;
        const childBlocked = figure === 'child' && i < 3;
        let animation: Appearance['animation'] = 'idle';
        let outfit: Appearance['outfit'] = null;
        let heldProp: Appearance['heldProp'] = null;
        let token: string | null = null;
        let x = -1.15;
        if (childBlocked) {
          animation = 'idle';
        } else if (i === 3) {
          outfit = null;
          if (t < 0.62) {
            animation = 'walk';
            x = -1.15 + (2.15 * t) / 0.62;
          } else {
            animation = 'outdoor-sleep';
            x = 1.0;
          }
        } else if (i === 0) {
          outfit = 'lumberjack';
          if (t < 0.32) animation = 'chop-tree';
          else if (t < 0.46) {
            animation = 'pick-up';
            heldProp = 'log';
          } else if (t < 0.82) {
            animation = 'carry-walk';
            heldProp = 'log';
            x = -1.15 + (2.15 * (t - 0.46)) / 0.36;
          } else {
            animation = 'put-down';
            heldProp = t < 0.94 ? 'log' : null;
            x = 1.0;
          }
        } else if (i === 1) {
          outfit = 'farmer';
          if (t < 0.32) {
            animation = 'harvest-with-sickle';
            heldProp = 'sickle';
          } else if (t < 0.46) animation = 'pick-up';
          else if (t < 0.82) {
            animation = 'carry-walk';
            token = 'food';
            x = -1.15 + (2.15 * (t - 0.46)) / 0.36;
          } else {
            animation = 'put-down';
            token = t < 0.94 ? 'food' : null;
            x = 1.0;
          }
        } else {
          outfit = 'builder';
          if (t < 0.16) {
            animation = 'pick-up';
            heldProp = 'log';
          } else if (t < 0.52) {
            animation = 'carry-walk';
            heldProp = 'log';
            x = -1.15 + (2.15 * (t - 0.16)) / 0.36;
          } else if (t < 0.66) {
            animation = 'put-down';
            heldProp = t < 0.6 ? 'log' : null;
            x = 1.0;
          } else {
            animation = 'hammer';
            heldProp = 'hammer';
            x = 1.0;
          }
        }
        person.position.x = x;
        pose(
          person,
          childBlocked
            ? { figure, outfit: null, animation: 'idle', heldProp: null }
            : {
                figure,
                outfit: figure === 'child' ? null : outfit,
                animation:
                  figure === 'child' && animation !== 'walk' && animation !== 'outdoor-sleep'
                    ? animation === 'idle'
                      ? 'idle'
                      : 'walk'
                    : animation,
                heldProp: figure === 'child' ? null : heldProp,
              },
          time,
        );
        const key = figure + ':' + (token ?? '');
        if (tokenKey !== key) {
          for (const mesh of tokens) mesh.dispose();
          tokens = [];
          tokenKey = key;
          if (token)
            tokens = attachResourceToken(kit.ctx, person, name + '-token', token, {
              x: 0.18,
              y: 0.46,
              z: 0.3,
              scale: 1.8,
            });
        }
        for (const mesh of tokens) mesh.setEnabled(token !== null && !childBlocked);
      },
    };
  });
}

export async function createGroup(kit: Kit, id: GroupId): Promise<Station[]> {
  if (id === 'G05' || id === 'G06' || id === 'G10') await loadBuildings(kit.scene);
  if (id === 'G01') return createG01(kit);
  if (id === 'G02') return createG02(kit);
  if (id === 'G03') return createG03(kit);
  if (id === 'G04') return createG04(kit);
  if (id === 'G05') return createG05(kit);
  if (id === 'G06') return createG06(kit);
  if (id === 'G07') return createG07(kit);
  if (id === 'G08') return createG08(kit);
  if (id === 'G09') return createG09(kit);
  return createG10(kit);
}

/** Kept so existing G03/G07 callers still receive both groups. */
export function exhibits(scene: Scene) {
  const kit = createKit(scene);
  return { G03: createG03(kit), G07: createG07(kit) };
}
