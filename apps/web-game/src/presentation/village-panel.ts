import type { VillageStats } from 'game-core';
import type { ResourceStockView } from '../application/game-session';
import { glyph } from './town-icons';

const adult =
  '<svg viewBox="0 0 28 28" fill="currentColor" aria-hidden="true"><circle cx="14" cy="4.5" r="3.5"/><path d="M11 9h6q3 0 3.5 3l1 5a1.5 1.5 0 0 1-3 .6L17 12v13a1.65 1.65 0 0 1-3.3 0v-6h-.4v6a1.65 1.65 0 0 1-3.3 0V12l-1.5 5.6a1.5 1.5 0 0 1-3-.6l1-5Q7 9 11 9"/></svg>';
const community =
  '<svg viewBox="0 0 32 28" fill="currentColor" aria-hidden="true"><g opacity=".72"><circle cx="6" cy="10" r="3.6"/><circle cx="26" cy="10" r="3.6"/><path d="M0 22v-2q0-7 10-5-3 3-3 7zm32 0v-2q0-7-10-5 3 3 3 7z"/></g><circle cx="16" cy="7" r="5"/><path d="M9 24v-3a7 7 0 0 1 14 0v3z"/></svg>';
function face(score: number) {
  const happy = score >= 70,
    upset = score < 40;
  const mood = happy ? 'happy' : upset ? 'angry' : 'neutral';
  const mouth = happy
    ? 'M7 14Q12 21 17 14'
    : upset
      ? 'M7 18Q12 12 17 18M5 6l4 2m6 0 4-2'
      : 'M8 16h8';
  return `<span class="mood ${mood}" style="--score:${score}%" aria-label="행복도 ${score}%"><svg viewBox="0 0 24 24" fill="currentColor"><circle cx="8" cy="10" r="1.5"/><circle cx="16" cy="10" r="1.5"/><path d="${mouth}" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg></span>`;
}

export function villageHeader(v: VillageStats) {
  const metric = (icon: string, value: number | string, label: string) =>
    `<span class="town-metric" tabindex="0" aria-label="${label} ${value}">${icon}<b>${value}</b><span class="metric-tip" role="tooltip">${label}</span></span>`;
  return (
    metric(glyph.house, v.houses, '주택 수') +
    metric(adult, v.adults, '성인 인구') +
    metric(community, v.population, '전체 인구') +
    metric(face(v.happiness), v.happiness + '%', '마을 행복도')
  );
}

export function villageWarnings(v: VillageStats, active: string) {
  const signal = (key: string, icon: string, count: number, reason: string) => {
    const label = '주민 ' + count + '명' + reason;
    const open = active === 'warn:' + key;
    return count
      ? `<button class="${key}" data-a="warn:${key}" aria-label="${label}" aria-expanded="${open}">${icon}<b>${count}</b>${open ? '<span class="warning-note" role="status">' + label + '</span>' : ''}</button>`
      : '';
  };
  return (
    signal('idle', glyph.people + '<i>◷</i>', v.unassigned, '이 할 일이 없습니다.') +
    signal('home', glyph.house + '<i>∕</i>', v.homeless, '에게 집이 없습니다.')
  );
}

const heading = (title: string, icon: string) =>
  `<div class="village-title">${icon}<h2>${title}</h2><button data-a="close" aria-label="닫기">✕</button></div>`;
export function statsPanel(v: VillageStats, tab: string) {
  const entries = [
    {
      id: 'housing',
      label: '거주지',
      icon: glyph.house,
      score: v.happinessCategories.housing,
      rows: [
        ['주택', v.houses + '채'],
        ['거주 정원', v.housingCapacity + '명'],
        ['거주 중', v.housed + '명'],
        ['집 없음', v.homeless + '명'],
      ],
    },
    {
      id: 'people',
      label: '인구 구성',
      icon: glyph.people,
      score: v.happinessCategories.population,
      rows: [
        ['전체 주민', v.population + '명'],
        ['어린이', v.children + '명'],
        ['성인', v.adults + '명'],
        ['노인', v.elderly + '명'],
      ],
    },
    {
      id: 'food',
      label: '포만감',
      icon: glyph.food,
      score: v.happinessCategories.satiety,
      rows: [
        ['평균 포만감', v.averageSatiety + '%'],
        ['포만', v.satiated + '명'],
        ['배고픔', v.hungry + '명'],
        ['굶주림', v.starving + '명'],
      ],
    },
  ];
  const selected = entries.find((item) => item.id === tab) ?? entries[0]!;
  return (
    heading('마을 통계', glyph.stats) +
    `<div class="wellbeing">${face(v.happiness)}<div>마을 행복도<strong>${v.happiness}%</strong></div><div>평균 건강<strong>${v.averageHealth}<small> / 100</small></strong></div></div>
 <div class="village-tabs">${entries.map((item) => `<button data-a="stats:${item.id}" aria-pressed="${item === selected}"><span>${item.icon}${item.label}</span><strong>${item.score}%</strong><span class="score-line"><span style="width:${item.score}%"></span></span></button>`).join('')}</div>
 <dl class="village-facts">${selected.rows.map(([label, value]) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl>`
  );
}

const art: Record<string, string> = {
  wood: glyph.wood,
  stone: glyph.stone,
  plank: glyph.plank,
  food: glyph.food,
  wheat:
    '<path d="M5 23 19 5" stroke="#925d22" stroke-width="1.6"/><g fill="#edb235" stroke="#b4751b" stroke-width=".5"><path d="M16 9Q15 3 22 1Q23 8 16 9M13 13Q8 10 12 4Q16 7 13 13M9 18Q4 15 7 9Q11 13 9 18M13 13Q16 9 22 11Q19 16 13 13M9 18Q13 14 18 17Q13 21 9 18"/></g>',
  carrot:
    '<path d="M15 10 14 2l3 4 5-4-2 6 4 1-7 3" fill="#538749"/><path fill="#e98536" d="M1 23Q5 8 11 7Q17 7 18 13Q15 19 1 23"/><path d="m8 10 3 3m-5 1 2 2" stroke="#ffd187" stroke-width="1.5"/>',
  apple:
    '<path fill="#d85640" d="M12 7C-2 1 1 24 10 22L12 21C22 27 28 2 12 7"/><path fill="#548852" d="M12 7Q12 0 21 1Q19 7 12 7"/><path d="M12 8 10 2" stroke="#684326" stroke-width="2"/><path d="M6 13q0-3 3-3" fill="none" stroke="#ffc4a2" stroke-width="2"/>',
  fish: '<path d="M1 5 7 10Q17 2 23 12Q16 22 7 14L1 19Z" fill="#5c90ac"/><path d="M8 14Q15 17 23 12Q16 22 8 14" fill="#acd5de"/><circle cx="18" cy="11" r="1.4" fill="#203f47"/>',
};
export function stockPanel(stock: readonly ResourceStockView[], tab: string) {
  const tabs = { all: '전체', food: '식량', raw: '원자재', processed: '가공품' };
  const cards = stock
    .filter((item) => tab === 'all' || tab === item.category)
    .map((item) => {
      const icon = art[item.id] ?? glyph.box;
      const title = item.title.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
      return `<div class="stock-item">${icon.startsWith('<svg') ? icon : '<svg viewBox="0 0 24 24">' + icon + '</svg>'}<strong>${item.quantity.toLocaleString('ko-KR')}</strong><span>${title}</span></div>`;
    })
    .join('');
  return (
    heading('자원', glyph.box) +
    `<div class="stock-tabs">${Object.entries(tabs)
      .map(
        ([id, label]) =>
          `<button data-a="stock:${id}" aria-pressed="${id === tab}">${label}</button>`,
      )
      .join('')}</div><div class="stock-grid">${cards || '<p>이 분류에 자원이 없습니다.</p>'}</div>`
  );
}
