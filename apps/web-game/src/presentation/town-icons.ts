export const glyph = {
  wood: '<svg viewBox="0 0 24 24"><path fill="#996040" d="M2 14L13 6l8 4v6l-10 6-8-2z"/><path fill="#c4854c" d="M2 11l12-8q6-1 6 5l-12 8z"/><g fill="#efbc79" stroke="#865432"><circle cx="5" cy="13" r="3.3"/><circle cx="11" cy="18" r="3.3"/><circle cx="5" cy="13" r="1.3"/><circle cx="11" cy="18" r="1.3"/></g><path stroke="#76482f" stroke-width="1.4" d="M9 12l9-6m-6 9l8-5"/></svg>',
  stone:
    '<svg viewBox="0 0 24 24"><path fill="#657582" d="M1 16l4-9 9-4 7 6 2 8-8 4H6z"/><path fill="#aab9bc" d="M5 7l9-4 4 7-8 3z"/><path fill="#88979f" d="M1 16l4-9 5 6-4 8z"/><path fill="#516471" d="M10 13l8-3-3 11H6z"/></svg>',
  plank:
    '<svg viewBox="0 0 24 24"><path fill="#975c38" d="M1 13L15 5l8 5v5L9 23l-8-5z"/><path fill="#e4af69" d="M1 13l14-8 8 5-14 8zM1 8l14-7 7 4-14 8z"/><path fill="#ac7045" d="M1 8l7 5 14-8v3L8 16l-7-5z"/><path stroke="#87502b" d="M8 10l9-5M10 15l10-6"/></svg>',
  food: '<svg viewBox="0 0 24 24"><path fill="#b87b31" d="M2 11h20q-1 11-10 11T2 11"/><path fill="#f4c057" d="M2 11q0-6 5-6 3-6 8-2 6 0 7 8"/><path fill="#d89532" d="M1 11h22v3H1z"/><path fill="#547d50" d="M12 10q0-8 10-9-1 8-10 9"/></svg>',
  house:
    '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M1 11L12 2l5 4V3h3v6l3 2-2 2-9-7-9 7zm3 2l8-6 8 6v9h-6v-7h-4v7H4z"/></svg>',
  people:
    '<svg viewBox="0 0 24 24"><g fill="#365b50"><circle cx="8" cy="7" r="4"/><circle cx="17" cy="8" r="3.3"/><path d="M1 21v-3a7 6 0 0114 0v3zm15.5 0v-3q0-3-2.5-5 9-2 9 6v2z"/></g></svg>',
  sun: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="6" fill="#dfa13d"/><path stroke="#dfa13d" stroke-width="2" stroke-linecap="round" d="M12 1v2m0 18v2M1 12h2m18 0h2M4 4l2 2m12 12l2 2M4 20l2-2M18 6l2-2"/></svg>',
  hammer:
    '<svg viewBox="0 0 80 80" stroke-linejoin="round">\n<path fill="#ffedbd" d="M8 66h58v6H8zM12 65V49h15v16zm19 0V49h15v16zM12 45V31h15v14z" opacity=".66"/>\n<g transform="rotate(39 42 38)" stroke="#283f37" stroke-width="3"><rect x="35" y="20" width="14" height="56" rx="5" fill="#e6a756"/><path d="M40 32V70" stroke="#ffda8d"/><path fill="#fffae9" d="M15 11h49v17H32l-7 5H12l6-9z"/><path fill="#b3c8be" d="M54 8h13v23H54z"/></g></svg>',
  erase:
    '<svg viewBox="0 0 80 80" stroke-linejoin="round" stroke-linecap="round">\n<path fill="#dd926a" d="M9 55h27v15H9zm32 0h27v15H41zM9 36h13l8 15H9zm44 3h15v12H46z"/>\n<path d="M37 42L14 14M36 16l3 14M22 29L9 25" stroke="#ab4933" stroke-width="4"/>\n<g transform="rotate(39 47 32)" stroke="#283e38" stroke-width="3"><rect x="42" y="20" width="11" height="46" rx="4" fill="#c8894f"/><rect x="24" y="10" width="46" height="22" rx="4" fill="#516561"/><path d="M33 13v16m28-16v16" stroke="#b6c4b8"/></g></svg>',
  eye: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M2 12Q12-4 22 12Q12 28 2 12ZM12 8a4 4 0 100 8 4 4 0 100-8"/></svg>',
  box: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5M12 12v10M7 5l9 5"/></svg>',
  help: '<svg viewBox="0 0 24 24"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M12 2a10 10 0 100 20 10 10 0 100-20M9 9a3 3 0 116 0c0 3-3 2-3 5M12 17v.3"/></svg>',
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
