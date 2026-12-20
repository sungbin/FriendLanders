import { cases, names, replay, type Frame, type Scenario } from './eleven-plan';
import { caseIds } from './harness/seeds/fg07-eleven';
import './showcase-eleven.css';

const clock = (minute: number) =>
  [Math.floor(minute / 60), minute % 60].map((n) => String(n).padStart(2, '0')).join(':');
const xy = (x: number, y: number) => `translate(${x * 60 + 30} ${y * 53 + 27})`;
const titles = {
  reserved: '전량 예약',
  start: '가공 시작',
  commit: '생산 완료',
  pickup: '직송 출발',
  deposit: '입고',
};
function label(f: Frame, prev?: Frame) {
  if (f.action) return f.action;
  if (f.events.length)
    return (
      [...new Set(f.events.map((e) => titles[e.kind]))].join(' · ') +
      (f.events.some((e) => e.destination)
        ? ' → ' + names[f.events.find((e) => e.destination)!.destination!]
        : '')
    );
  if (!prev) return '';
  if (f.day !== prev.day) return '자정 · 공간 대기';
  if (f.buildings.length < prev.buildings.length) return '제재소 철거 완료';
  if (f.demolition && !prev.demolition) return '건설공 철거 출발';
  if (f.input && !prev.input && !f.remaining) return '공간 부족 · 생산 대기';
  if (f.carry && !prev.carry) return prev.recovered ? '회수 목재 운반' : '목재 운반';
  if (f.minute === 540 && prev.minute < 540) return '제재소 근무 시작';
  for (const [i, p] of f.people.entries())
    if (p.phase !== prev.people[i]?.phase)
      return p.id + ' · ' + (p.phase === '대기' ? '퇴근 완료' : p.phase);
  return '';
}
const terrain = `<defs>
<pattern id="grass11" width="60" height="53" patternUnits="userSpaceOnUse"><path d="M0 0H60V53H0Z" fill="#bcd89c" stroke="#accd90"/><path d="M8 15l-2-4m4 4 2-3m34 23 2-3" stroke="#8cbb78" stroke-width="2" stroke-linecap="round"/></pattern>
<g id="fir11"><ellipse rx="19" ry="7" cy="6" fill="#659562" opacity=".4"/><path d="M0 6V-24" stroke="#805e39" stroke-width="6"/><path d="M0-53L-20-5Q0 3 20-5Z" fill="#327960"/><path d="M0-53L-15-20Q0-14 15-20Z" fill="#479369"/><path d="M0-53L-10-33H10Z" fill="#71b078"/></g>
</defs><rect width="720" height="424" fill="url(#grass11)"/>
${[
  [12, 45],
  [43, 30],
  [22, 88],
  [691, 58],
  [715, 84],
  [664, 36],
  [688, 413],
  [645, 432],
  [715, 383],
  [167, 419],
  [4, 412],
]
  .map(([x, y]) => `<use href="#fir11" x="${x}" y="${y}"/>`)
  .join('')}`;
// Show the recorded trip (including its last approach) even when seeking to pickup.
function paths(frames: Frame[], index: number) {
  const f = frames[index]!;
  return f.people
    .map((p, k) => {
      const load = p.load ?? frames[index - 1]?.people[k]?.load;
      if (!load) return '';
      let a = index,
        b = index;
      while (a > 0 && frames[a - 1]!.people[k]?.load === load) a--;
      while (b < frames.length - 1 && frames[b]!.people[k]?.load === load) b++;
      const points = frames
        .slice(a, b + 1)
        .map((row) => {
          const r = row.people[k]!;
          return [r.x * 60 + 30, r.y * 53 + 27].join(',');
        })
        .join(' ');
      const colour = load === 'wood' ? '#934522' : '#164f96';
      return (
        '<polyline points="' +
        points +
        '" fill="none" stroke="#fffbe8" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/><polyline points="' +
        points +
        '" fill="none" stroke="' +
        colour +
        '" stroke-width="4" stroke-dasharray="6 5" stroke-linecap="round"/>'
      );
    })
    .join('');
}
function buildings(f: Frame) {
  return f.buildings
    .map((b) => {
      const mill = b.id === 'mill-1',
        store = b.id === 'storage-1';
      const stock = store
        ? '목재 ' + f.wood + ' · 판자 ' + f.stored
        : b.id === 'builders'
          ? '건설공 C'
          : '판자 ' + (mill ? f.local : f.spare) + ' / ' + f.capacity;
      const roof = mill ? '#bd542c' : store ? '#345d75' : '#437868';
      return `<g transform="${xy(b.anchor.x, b.anchor.y)}"><ellipse cy="17" rx="41" ry="10" fill="#719764" opacity=".55"/>
 <rect x="-30" y="-21" width="60" height="41" fill="#ffe0ab" stroke="#764c32" stroke-width="2"/>
 <path d="M-30 14H30M-29 -10H30" stroke="#ae774c" stroke-width="4"/>
 <path d="M-36 -13L-19 -40H19L36 -13Z" fill="${roof}" stroke="#294f44" stroke-width="2"/>
 <path d="M-24 -31H24M-30 -22H30" stroke="white" opacity=".23" stroke-width="2"/>
 <rect x="-10" y="-6" width="20" height="26" fill="#643e2d"/><path d="M-9-5L9 18M-9 18L9-5" stroke="#c38c58" stroke-width="3"/>
 <g transform="translate(${mill ? -90 : 88},0)"><rect x="-52" y="-32" width="104" height="46" rx="9" fill="${f.destination === b.id ? '#194e88' : '#173f38'}"/><text y="-14" fill="white">${names[b.id]}</text><text y="4" fill="#ffdf92">${stock}</text></g></g>`;
    })
    .join('');
}
function people(f: Frame) {
  return f.people
    .map(
      (p, i) => `<g transform="${xy(p.x, p.y)}">
 <ellipse rx="13" ry="5" cy="6" fill="#32583c" opacity=".45"/>
 <rect x="-9" y="-13" width="18" height="19" rx="6" fill="${['#b24026', '#345bc3', '#86448f'][i]}" stroke="white" stroke-width="2"/>
 <circle cy="-17" r="9" fill="#ffc980" stroke="#5a432d" stroke-width="2"/><path d="M-12-19H12M-7-22H7" stroke="#704323" stroke-width="5"/>
 <text y="1" fill="white">${p.id}</text>
 ${p.load ? `<rect x="-24" y="-49" width="48" height="21" rx="6" fill="#fff2c5"/><text x="0" y="-34" fill="#563812">${p.load === 'wood' ? '목재' : '판자'} ${p.quantity}</text>` : ''}</g>`,
    )
    .join('');
}
export function startVillageEleven() {
  document.title = '11번 마을 · 제재소 검증';
  const app = document.createElement('main');
  app.id = 'village-eleven';
  document.body.append(app);
  const modes: Scenario[] = ['route', 'space', 'blocked', 'relief', 'vacant', 'remove'];
  app.innerHTML = `<header><div><small>FRIENDLANDERS　 /　 VILLAGE 11</small><h1>제재소의 하루</h1></div><nav>${modes.map((m, i) => `<button data-mode="${m}">0${i + 1}　${cases[m][0]}</button>`).join('')}<button data-mode="long">07　3일차 공간 회복</button></nav></header>
 <section><article><div class="intro"><strong></strong><span></span></div>
 <svg viewBox="0 0 720 424" role="img" aria-label="시설 위치와 작업자 이동">${terrain}<g id="sites11"></g><g id="paths11"></g><g id="crew11"></g></svg>
 <div class="strip"><b></b><small><i></i> 목재 경로　<i></i> 판자 경로</small><span></span></div>
 <input aria-label="관찰 시점" type="range" min="0" step="1">
 <div class="controls"><button data-act="reset">처음</button><button data-act="prev">이전 사건</button><button data-act="play">재생</button><button data-act="next">다음 사건</button><select aria-label="재생 속도"><option value=".25">0.25×</option><option value="1" selected>1×</option><option value="2">2×</option><option value="4">4×</option></select><select aria-label="사건 이동"></select></div></article>
 <aside><div class="panel"><h2>현재 상태 <small id="tc11"></small></h2><div id="stats11"></div></div><div class="panel"><h2>전체 기록 판정 <span></span></h2><div id="checks11"></div><small>항목을 누르면 해당 시점으로 이동합니다.</small></div></aside></section>`;
  function el<T extends HTMLElement = HTMLElement>(q: string) {
    return app.querySelector<T>(q)!;
  }
  const range = el<HTMLInputElement>('input'),
    speed = el<HTMLSelectElement>('select'),
    jump = el<HTMLSelectElement>('select:last-child');
  const play = el('button[data-act=play]');
  let frames: Frame[] = [],
    marks: number[] = [],
    at = 0,
    playing = false,
    last = 0,
    previous = -1;
  function setPlay(on: boolean) {
    playing = on;
    play.textContent = on ? '일시정지' : '재생';
    last = performance.now();
  }
  function show() {
    const index = Math.floor(at);
    if (index === previous) return;
    const f = frames[index]!;
    const prev = frames[previous];
    if (
      !prev ||
      prev.buildings.length !== f.buildings.length ||
      prev.wood !== f.wood ||
      prev.local !== f.local ||
      prev.spare !== f.spare ||
      prev.stored !== f.stored ||
      prev.destination !== f.destination
    )
      el('#sites11').innerHTML = buildings(f);
    el('#paths11').innerHTML = paths(frames, index);
    previous = index;
    range.value = String(index);
    el('#crew11').innerHTML = people(f);
    const current = marks.filter((n) => n <= index).at(-1) ?? 0;
    jump.value = String(current);
    el('.strip b').textContent =
      f.day +
      '일차 ' +
      clock(f.minute) +
      '　' +
      (f.buildings.some((b) => b.id === 'mill-1')
        ? f.shift === 'work'
          ? '근무'
          : '비근무'
        : '철거 완료');
    el('.strip span').textContent = f.people.map((p) => p.id + ' ' + p.phase).join('　');
    const rows = [
      ['제재소 배정', f.worker ?? '—', f.remaining ? '진행 ' + f.progress + '%' : ''],
      [
        '완료 회차',
        f.commits + '회',
        f.remaining
          ? f.people.some((p) => p.id === f.worker && p.phase === '근무')
            ? '가공 중'
            : '인계 대기'
          : '',
      ],
      ['목재', '창고 ' + f.wood + ' · 투입 ' + f.input, '회수 ' + f.recovered],
      [
        '판자',
        f.buildings.some((b) => b.id === 'mill-1')
          ? '제재소 ' + f.local + '/' + f.capacity
          : '철거 완료',
        '작업장 ' + f.spare + '/' + f.capacity,
      ],
      ['창고 판자', f.stored + '개', '여유 ' + f.free + '칸'],
      ['입고 예약', f.reserved + '개', names[f.destination ?? ''] ?? ''],
      [
        '운반 중',
        (f.people.some((p) => p.load === 'plank') ? '판자 ' : f.carry ? '목재 ' : '') +
          f.carry +
          '개',
        '미발송 ' + f.pending,
      ],
      ['전체 보유', '목재 ' + f.woodTotal, '판자 ' + f.plankTotal],
    ];
    el('#stats11').innerHTML =
      rows
        .map((r) => '<div>' + r.map((v) => '<span>' + v + '</span>').join('') + '</div>')
        .join('') +
      '<small>예약 ID　' +
      (f.held.join(' · ') || '—') +
      '</small>';
  }
  function seek(index: number) {
    setPlay(false);
    at = index;
    show();
  }
  function load(selected: Scenario | 'long') {
    const long = selected === 'long';
    const mode = selected === 'long' ? 'space' : selected;
    el('#tc11').textContent = long ? '장기 회귀 · 별도 검사' : caseIds[mode];
    const result = replay(mode, long);
    frames = result.frames;
    previous = -1;

    app
      .querySelectorAll<HTMLButtonElement>('nav button')
      .forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === selected)));
    el('.intro strong').textContent = '09:00 – 17:00';
    el('.intro span').textContent = long
      ? '이틀간 공간 부족 유지 후 3일차 정오에 창고 판자 1개 사용'
      : cases[mode][1]!;
    range.max = String(frames.length - 1);
    jump.replaceChildren();
    marks = [];
    frames.forEach((f, i) => {
      const title = i === frames.length - 1 ? '관찰 종료' : label(f, frames[i - 1]);
      if (title) {
        marks.push(i);
        jump.add(new Option(f.day + '일차 ' + clock(f.minute) + '　' + title, String(i)));
      }
    });
    el('h2 span').textContent =
      result.checks.filter((c) => c.pass).length + ' / ' + result.checks.length;
    el('#checks11').innerHTML = result.checks
      .map(
        (c) =>
          `<button data-index="${c.index}"><b class="${c.pass ? 'ok' : 'fail'}">${c.pass ? 'PASS' : 'FAIL'}</b> ${c.label}</button>`,
      )
      .join('');
    seek(0);
  }
  app.onclick = (e) => {
    const b = (e.target as Element).closest('button');
    if (!b) return;
    const { mode, act, index } = b.dataset;
    if (mode) load(mode as Scenario | 'long');
    if (index) seek(Number(index));
    if (act === 'reset') seek(0);
    if (act === 'prev') seek(marks.filter((m) => m < Math.floor(at)).at(-1) ?? 0);
    if (act === 'next') seek(marks.find((m) => m > at) ?? frames.length - 1);
    if (act === 'play') {
      if (at >= frames.length - 1) at = 0;
      setPlay(!playing);
    }
  };
  range.oninput = () => seek(range.valueAsNumber);
  jump.onchange = () => seek(Number(jump.value));
  function tick(now: number) {
    if (playing) {
      at = Math.min(frames.length - 1, at + (Math.max(0, now - last) * Number(speed.value)) / 25);
      last = now;
      show();
      if (at === frames.length - 1) setPlay(false);
    }
    if (app.isConnected) requestAnimationFrame(tick);
  }
  const params = new URLSearchParams(location.search);
  const selected = params.get('mode');
  const index = Number(params.get('frame'));
  load(selected === 'long' ? 'long' : (modes.find((m) => m === selected) ?? 'route'));
  if (Number.isSafeInteger(index) && index > 0 && index < frames.length) seek(index);
  requestAnimationFrame(tick);
}
