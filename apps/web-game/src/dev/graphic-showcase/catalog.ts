import { townCapacity } from '../../application/storage-settings';
import { bayCount } from '../../presentation/stock/packing';
import { STACK_QUANTITIES } from './facts';
import type { BuildingModel } from '../../presentation/models/building-assets';

export const buildings = {
  'simple-facility': ['주택', 2, 1],
  storage: ['창고', 2, 2],
  farm: ['농장', 2, 2],
  'forestry-office': ['임업소', 2, 3],
  quarry: ['채석장', 2, 2],
  'builders-workshop': ['건축소', 2, 2],
  'test-gather': ['벌목소', 2, 2],
  'test-mill': ['제재소', 2, 2],
} satisfies Record<
  Exclude<BuildingModel, 'simple-facility-construction'>,
  [string, number, number]
>;

import type { LayoutSpec } from './layout';

export type GroupId = 'G01' | 'G02' | 'G03' | 'G04' | 'G05' | 'G06' | 'G07' | 'G08' | 'G09' | 'G10';

export type TabDef = {
  id: GroupId;
  title: string;
  desc: string;
  childDesc?: string;
  resident: boolean;
  playing: boolean;
  layout: LayoutSpec;
  beta: number;
  heavy: boolean;
  status: string;
};

const grid = (cols: number, rows: number, dx: number, dz: number, tile: number): LayoutSpec => ({
  kind: 'grid',
  cols,
  rows,
  dx,
  dz,
  tile,
});

export const TABS: readonly TabDef[] = [
  {
    id: 'G01',
    title: '주민 외형',
    desc: '기본 외형과 직업별 복장을 확인합니다. 운반자 전용 복장은 없습니다.',
    childDesc: '어린이는 성인 작업복을 입지 않습니다. 직업 복장은 미지원입니다.',
    resident: true,
    playing: true,
    layout: grid(5, 2, 2.55, 3.48, 1.88),
    beta: 0.82,
    heavy: false,
    status: '기본 외형과 직업 복장',
  },
  {
    id: 'G02',
    title: '주민 생활',
    desc: '대기·걷기·앉아서 식사·수면을 확인합니다. 달리기와 휴식 전용 동작은 없습니다.',
    childDesc: '어린이의 대기·걷기·앉아서 식사·수면을 확인합니다.',
    resident: true,
    playing: true,
    layout: grid(3, 2, 2.7, 3.5, 1.88),
    beta: 0.82,
    heavy: false,
    status: '생활 동작',
  },
  {
    id: 'G03',
    title: '작업 행동',
    desc: '작업복과 도구를 함께 확인하세요. 철거는 건설 망치 동작을 공유합니다.',
    childDesc: '어린이는 작업복과 작업 동작이 없어 기본 자세만 표시합니다.',
    resident: true,
    playing: true,
    layout: grid(5, 2, 2.55, 3.48, 1.88),
    beta: 0.82,
    heavy: false,
    status: '작업 동작',
  },
  {
    id: 'G04',
    title: '운반 행동',
    desc: '원목·석재·식량·판재·생선·묘목 운반과 집기·내려놓기·빈손 이동을 확인합니다.',
    childDesc: '어린이는 운반 동작이 없어 빈손 이동만 지원합니다.',
    resident: true,
    playing: true,
    layout: grid(5, 2, 2.55, 3.48, 1.88),
    beta: 0.82,
    heavy: false,
    status: '운반 동작',
  },
  {
    id: 'G05',
    title: '건축물',
    desc: '창고는 총용량을 기준으로 차례대로 채웁니다. 임업소 안의 묘목은 파종·성장·완료 각 2개로 고정됩니다.',
    resident: false,
    playing: false,
    layout: grid(6, 2, 3.5, 4.85, 2.85),
    beta: 0.78,
    heavy: true,
    status: '창고 공용 용량 ' + townCapacity + ' · 표시 ' + bayCount + '칸',
  },
  {
    id: 'G06',
    title: '자원',
    desc:
      '원목·판재·석재·밀·당근·사과를 빈 상태와 1~4단계로 비교합니다. 한 칸의 예시 수량은 ' +
      STACK_QUANTITIES.join('·') +
      '입니다.',
    resident: false,
    playing: false,
    layout: { kind: 'stages', cols: 5, rows: 6, dx: 7.4, dz: 5.6, tile: 2.05 },
    beta: 0.78,
    heavy: true,
    status: '6종 × 5단계',
  },
  {
    id: 'G07',
    title: '농업',
    desc: '밀과 당근의 경작지부터 성숙까지 네 가지 외형을 비교하세요.',
    resident: false,
    playing: false,
    layout: { kind: 'stages', cols: 4, rows: 2, dx: 2.55, dz: 3.48, tile: 1.88 },
    beta: 0.78,
    heavy: false,
    status: '2종 × 4단계',
  },
  {
    id: 'G08',
    title: '임업',
    desc: '소나무·자작나무·과일나무의 묘목·성장·성목을 비교합니다. 열매는 과일나무만 지원합니다.',
    resident: false,
    playing: false,
    layout: { kind: 'stages', cols: 4, rows: 3, dx: 3.15, dz: 3.7, tile: 1.88 },
    beta: 0.78,
    heavy: false,
    status: '수종과 성장 단계',
  },
  {
    id: 'G09',
    title: '지형·환경',
    desc: '도로 연결, 물 지형, 자연 표식, 지형 색과 조명을 확인합니다. 해안 전용 모델은 없습니다.',
    resident: false,
    playing: false,
    layout: { kind: 'scenes', cols: 2, rows: 2, dx: 4.6, dz: 4.5, tile: 3.6 },
    beta: 0.86,
    heavy: false,
    status: '지형과 환경',
  },
  {
    id: 'G10',
    title: '복합 행동',
    desc: '벌목·수확·건설·귀가 장면이 결과물과 입고까지 이어지도록 반복 재생합니다.',
    childDesc: '어린이는 작업·운반 장면이 미지원이고 귀가·입장·취침만 지원합니다.',
    resident: true,
    playing: true,
    layout: { kind: 'scenes', cols: 2, rows: 2, dx: 5.1, dz: 4.9, tile: 4.1 },
    beta: 0.84,
    heavy: true,
    status: '복합 장면',
  },
];

export const GROUP_IDS = TABS.map((tab) => tab.id);

export function tabById(id: string | null): TabDef {
  return TABS.find((tab) => tab.id === id) ?? TABS[2]!;
}

export function tabDesc(tab: TabDef, figure: 'man' | 'woman' | 'child'): string {
  return figure === 'child' && tab.childDesc ? tab.childDesc : tab.desc;
}
