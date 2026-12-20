export const glyph = {
  wood: '<svg viewBox="0 0 24 24"><path fill="#996040" d="M2 14L13 6l8 4v6l-10 6-8-2z"/><path fill="#c4854c" d="M2 11l12-8q6-1 6 5l-12 8z"/><g fill="#efbc79" stroke="#865432"><circle cx="5" cy="13" r="3.3"/><circle cx="11" cy="18" r="3.3"/><circle cx="5" cy="13" r="1.3"/><circle cx="11" cy="18" r="1.3"/></g><path stroke="#76482f" stroke-width="1.4" d="M9 12l9-6m-6 9l8-5"/></svg>',
  stone:
    '<svg viewBox="0 0 24 24"><path fill="#657582" d="M1 16l4-9 9-4 7 6 2 8-8 4H6z"/><path fill="#aab9bc" d="M5 7l9-4 4 7-8 3z"/><path fill="#88979f" d="M1 16l4-9 5 6-4 8z"/><path fill="#516471" d="M10 13l8-3-3 11H6z"/></svg>',
  plank:
    '<svg viewBox="0 0 24 24"><path fill="#975c38" d="M1 13L15 5l8 5v5L9 23l-8-5z"/><path fill="#e4af69" d="M1 13l14-8 8 5-14 8zM1 8l14-7 7 4-14 8z"/><path fill="#ac7045" d="M1 8l7 5 14-8v3L8 16l-7-5z"/><path stroke="#87502b" d="M8 10l9-5M10 15l10-6"/></svg>',
  food: '<svg viewBox="0 0 32 32" aria-hidden="true"><g transform="rotate(-26 16 16)"><path fill="#ad5721" stroke="#8d481b" stroke-width="1.4" d="M1 18C1 10 8 6 16 6S31 10 31 18Q31 25 24 25H8Q1 25 1 18Z"/><path fill="#ed9b36" d="M2 17C2 10 9 6.5 16 6.5S30 10 30 17Q30 22 23 22H9Q2 22 2 17Z"/><path fill="#ffbf58" d="M3 15Q6 6 17 7Q26 7 29 14Q15 10 3 15Z"/><path d="M8 9Q12 11 11 15M14 7Q18 9 18 14M21 8Q25 10 25 15" fill="none" stroke="#fff0b4" stroke-width="3" stroke-linecap="round"/></g></svg>',
  house:
    '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M1 11L12 2l5 4V3h3v6l3 2-2 2-9-7-9 7zm3 2l8-6 8 6v9h-6v-7h-4v7H4z"/></svg>',
  people:
    '<svg viewBox="0 0 24 24"><g fill="#365b50"><circle cx="8" cy="7" r="4"/><circle cx="17" cy="8" r="3.3"/><path d="M1 21v-3a7 6 0 0114 0v3zm15.5 0v-3q0-3-2.5-5 9-2 9 6v2z"/></g></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="#dfa13d"/><path stroke="#dfa13d" stroke-width="2" stroke-linecap="round" d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12l2 2M4 20l2-2M18 6l2-2"/></svg>',
  hammer:
    '<svg viewBox="0 0 80 80" stroke-linejoin="round">\n<path fill="#ffedbd" d="M8 66h58v6H8zM12 65V49h15v16zm19 0V49h15v16zM12 45V31h15v14z" opacity=".66"/>\n<g transform="rotate(39 42 38)" stroke="#283f37" stroke-width="3"><rect x="35" y="20" width="14" height="56" rx="5" fill="#e6a756"/><path d="M40 32V70" stroke="#ffda8d"/><path fill="#fffae9" d="M15 11h49v17H32l-7 5H12l6-9z"/><path fill="#b3c8be" d="M54 8h13v23H54z"/></g></svg>',
  stats:
    '<svg viewBox="0 0 24 24" fill="currentColor"><rect x="2" y="12" width="5" height="9" rx="1.5"/><rect x="10" y="3" width="5" height="18" rx="1.5"/><rect x="18" y="8" width="5" height="13" rx="1.5"/></svg>',
  erase:
    '<svg viewBox="0 0 32 32" fill="currentColor">' +
    [0, 120, 240]
      .map(
        (a) =>
          '<path transform="rotate(' +
          a +
          ' 16 16)" d="M8 10 12 3Q13 1 16 1Q19 1 20 3L23 8 26 6 25 14 17 11 20 10 16 4 11.5 12Z"/>',
      )
      .join('') +
    '</svg>',
  eye: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12Q12-4 22 12Q12 28 2 12ZM12 8a4 4 0 100 8 4 4 0 100-8"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5"/></svg>',
  help: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 2a10 10 0 100 20 10 10 0 100-20M9 9a3 3 0 116 0c0 3-3 2-3 5M12 17v.3"/></svg>',
  progress:
    '<svg viewBox="0 0 32 32" aria-hidden="true"><circle cx="15" cy="16" r="11" fill="none" stroke="currentColor" stroke-width="3"/><path d="m10 16 4 4 9-10" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="3"/></svg>',
  rotate:
    '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M4 10a8 8 0 118 10M4 4v6h6"/></svg>',
  close:
    '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 5l14 14M19 5L5 19"/></svg>',
};
export function hut(roof: string) {
  return (
    '<svg style="width:74px;height:66px" viewBox="0 0 80 70"><ellipse cx="40" cy="61" rx="36" ry="6" fill="#253d3522"/><path fill="#975837" d="M10 30h59v27L50 65 10 56z"/><path fill="#d19862" d="M50 30l10-17 13 16v27l-23 9z"/><path fill="#633e2e" d="M56 61V40l11-4v21z"/><path fill="' +
    roof +
    '" d="M3 31L20 5l41 6-14 29z"/><path stroke="#ffffff33" stroke-width="2" d="M15 32L30 7M26 35L40 9M37 37L50 11"/><path fill="none" stroke="#533c2e" stroke-width="4" d="M46 40l15-27 16 19"/><path fill="#ffe4a3" d="M17 37l7 2v10l-7-2zm12 3l7 2v10l-7-2z"/></svg>'
  );
}
