import type { GameSession } from '../application/game-session';
import { nextTen, tenCase, tenStats } from './showcase-ten';
export function mountTen(get: () => GameSession) {
  const panel = document.createElement('section');
  panel.id = 'ten-review';
  panel.style.cssText =
    'position:absolute;left:14px;top:76px;background:#fff9e9f5;padding:12px 15px;border-radius:14px;box-shadow:0 4px 16px #41311825;pointer-events:auto;max-width:260px;line-height:1.8;font-size:13px';
  panel.innerHTML =
    '<details open><summary style="cursor:pointer;color:#35624a;font-size:15px">10 · 마을의 하루</summary><select aria-label="검증 장면" style="font:inherit;border:1px solid #dbcfae;border-radius:7px;background:#fffdf5;width:100%;margin-top:6px;padding:4px"><option value="daily">생산과 퇴근</option><option value="full">창고 만재</option><option value="cancel">자재 운반 중 건설 취소</option><option value="night">늦은 귀가와 야외 취침</option></select><div style="white-space:pre-line;margin:6px 0"></div><button>다음 시점</button> <button>처음부터</button></details>';
  document.querySelector('#town')!.append(panel);
  const [step, reset] = panel.querySelectorAll('button');
  step!.onclick = (e) => {
    e.stopPropagation();
    const game = get();
    game.pause(performance.now());
    game.replaceState(nextTen(game.readState()));
  };
  const select = panel.querySelector('select')!;
  const restart = () => {
    const game = get();
    game.pause(performance.now());
    game.replaceState(tenCase(select.value));
  };
  select.onchange = restart;
  reset!.onclick = (e) => {
    e.stopPropagation();
    restart();
  };
  panel.addEventListener('click', (e) => e.stopPropagation());
  panel.onpointerdown = (e) => e.stopPropagation();
  const labels: Record<string, string> = {
    ready: '이식 가능',
    growing: '성장 중',
    empty: '빈 화분',
  };
  const output = panel.querySelector('div')!;
  let previous = '';
  return () => {
    const s = get().readState(),
      v = tenStats(s);
    const text =
      select.value === 'night'
        ? [
            '실내 취침 ' + s.life.residents.filter((r) => r.kind === 'indoor-sleep').length + '명',
            '야외 취침 ' + s.life.residents.filter((r) => r.kind === 'outdoor-sleep').length + '명',
            '귀가 중 ' + s.life.residents.filter((r) => r.kind === 'return').length + '명',
          ].join('\n')
        : select.value === 'full'
          ? [
              '창고  ' + (v.wood + v.plank + v.food + v.stone) + ' / 160',
              '남은 암석 ' + (s.logistics.sources.find((t) => t.kind === 'rock')?.quantity ?? 0),
              '입고 예약 ' + s.economy.inboundReservations.length + '건',
            ].join('\n')
          : select.value === 'cancel'
            ? [
                '자재 운반 ' + s.constructionProgress.carries.length + '건',
                '현장 회수 대기 ' + s.economy.recoveries.reduce((q, r) => q + r.quantity, 0) + '개',
                '창고 목재 ' + v.wood + '개',
              ].join('\n')
            : [
                '도로 ' + v.roads + '  ·  건설 대기 ' + v.sites + '  ·  작업 ' + v.units.length,
                '창고   목재 ' + v.wood + '  판자 ' + v.plank + '  석재 ' + v.stone,
                '식량 ' + v.food + '  ·  수확 가능 ' + v.grain + '칸',
                '묘목   ' + v.pots.map((p) => labels[p]).join(' / '),
                '운반 중 ' + v.carried + '  ·  식재 ' + v.trees + '  ·  수면 ' + v.sleep + '명',
              ].join('\n');
    if (previous !== text) {
      output.textContent = text;
      previous = text;
    }
  };
}
