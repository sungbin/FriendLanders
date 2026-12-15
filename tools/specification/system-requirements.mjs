import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { cells } from './traceability.mjs';
const folder = '03-system-requirements',
  sr = /^SR-\d{2}-\d{3}$/,
  ur = /^UR-\d{2}-\d{3}$/;
const scope = {
  '01': ['13', '15'],
  '02': ['01', '02', '14', '16'],
  '03-a': ['03', '07', '08', '09'],
  '03-b': ['04', '11'],
  '03-c': ['05', '06', '10', '12'],
  '03-d': ['17'],
  '03-e': ['18', '19'],
  '03-operations': ['03', '04', '06', '07', '08', '09'],
  '03-residents': ['05', '10', '11'],
  '03-governance': ['12'],
  '03-heroes': ['17'],
};
const headers = {
  sr: ['ID', '시스템 요구사항', 'UR 참조', 'Priority', '상태'],
  direct: ['UR', 'SR 처리', '근거'],
  withdrawn: ['ID', '이전 내용', '처리'],
};
const norm = (s) => s.trim().replace(/^`([^`]+)`$/, '$1');
export function loadSR(root) {
  let files;
  try {
    files = readdirSync(resolve(root, folder));
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
  return files
    .filter((f) => /^cat-.*-system-requirements\.md$/.test(f))
    .sort()
    .map((f) => ({
      path: folder + '/' + f,
      groups: (scope[f.slice(4, -23)] || []).map((g) => 'FG-' + g),
      text: readFileSync(resolve(root, folder, f), 'utf8'),
    }));
}
export function attachSR(model, sources) {
  const nodes = [],
    edges = [],
    issues = [],
    review = {},
    direct = [],
    index = new Map(model.nodes.map((n) => [n.id, n])),
    counts = new Map();
  for (const n of model.nodes) counts.set(n.id, (counts.get(n.id) || 0) + 1);
  const add = (severity, code, n, message) =>
    issues.push({ severity, code, path: n.path, line: n.line, message });
  for (const { path, groups, text } of sources) {
    let group = null,
      fence = null,
      definitions = 0;
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
    const loc = (i) => ({ path, line: i + 1 });
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i],
        marker = l.match(/^\s*(`{3,}|~{3,})/);
      if (marker) {
        if (!fence) fence = marker[1];
        else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
        continue;
      }
      if (fence) continue;
      const heading = l.match(/^#{1,6}\s+.*?\b(FG-\d{2})\b/);
      if (heading) {
        group = heading[1];
        if (!groups.includes(group))
          add('error', 'INVALID_SR_GROUP', loc(i), `${group}: unexpected SR FG`);
        continue;
      }
      const status = l.match(/^- SR review:\s*(.*)$/);
      if (status) {
        if (!groups.includes(group) || !['draft', 'reviewed'].includes(status[1]) || review[group])
          add('error', 'INVALID_SR_REVIEW', loc(i), `${group}: invalid or duplicate review status`);
        else review[group] = status[1];
        continue;
      }
      const h = cells(l),
        sep = cells(lines[i + 1] || '');
      if (!h || !sep || !sep.every((s) => /^:?-{3,}:?$/.test(s))) continue;
      const kind = Object.keys(headers).find(
        (k) => JSON.stringify(h) === JSON.stringify(headers[k]),
      );
      if (!kind) {
        if (h[0] === 'ID' && /^SR-/.test(cells(lines[i + 2] || '')?.[0] || ''))
          add('error', 'UNSUPPORTED_SR_TABLE', loc(i), 'SR table schema mismatch');
        continue;
      }
      definitions++;
      i += 2;
      for (; i < lines.length; i++) {
        const row = cells(lines[i]);
        if (!row) break;
        const base = { ...loc(i), group };
        if (row.length !== h.length) {
          add('error', 'SR_COLUMN_COUNT', base, 'Incorrect SR table column count');
          continue;
        }
        if (!groups.includes(group)) {
          add('error', 'INVALID_SR_GROUP', base, 'SR definition outside expected FG');
          continue;
        }
        const id = norm(row[0]);
        if (kind === 'direct') {
          if (!ur.test(id) || row[1] !== 'DIRECT' || !row[2])
            add('error', 'INVALID_SR_DIRECT', base, `${id}: expected DIRECT and reason`);
          else direct.push({ ...base, id, reason: row[2] });
          continue;
        }
        if (!sr.test(id)) {
          add('error', 'INVALID_SR_ID', base, `Invalid SR ID: ${id}`);
          continue;
        }
        const n = {
          ...base,
          id,
          type: 'SR',
          text: row[1],
          withdrawn: kind === 'withdrawn',
          urs: kind === 'sr' ? row[2].split(',').map(norm).filter(Boolean) : [],
          priority: kind === 'sr' ? row[3] : null,
          status: kind === 'sr' ? row[4] : row[2],
        };
        nodes.push(n);
        if (!n.text || !n.status) add('error', 'EMPTY_SR_TEXT', n, `${id}: empty text or status`);
        if (!n.withdrawn) {
          if (!['CORE', 'DEFERRED', 'TBD'].includes(n.priority))
            add('error', 'INVALID_SR_PRIORITY', n, `${id}: ${n.priority}`);
          if (!/^(Draft|Reviewed)(;|$)/.test(n.status))
            add('error', 'INVALID_SR_STATUS', n, `${id}: ${n.status}`);
          if (!n.urs.length) add('warning', 'UNLINKED_SR', n, `${id}: no UR basis`);
          if (new Set(n.urs).size !== n.urs.length)
            add('error', 'DUPLICATE_SR_REFERENCE', n, `${id}: duplicate UR reference`);
        }
      }
      i--;
    }
    if (!definitions)
      add('error', 'NO_SR_DEFINITIONS', { path, line: 1 }, 'No SR or DIRECT definition table');
    if (fence)
      add('error', 'UNCLOSED_SR_FENCE', { path, line: lines.length }, 'Unclosed code fence');
  }
  for (const n of nodes) {
    counts.set(n.id, (counts.get(n.id) || 0) + 1);
    if (index.has(n.id)) add('error', 'DUPLICATE_SR_ID', n, `${n.id}: duplicate identifier`);
    else index.set(n.id, n);
    if (!review[n.group])
      add('error', 'MISSING_SR_REVIEW', n, `${n.group}: missing SR review status`);
  }
  const validUR = (id) =>
    ur.test(id) && counts.get(id) === 1 && index.get(id)?.type === 'UR' && !index.get(id).withdrawn;
  for (const n of nodes.filter((n) => !n.withdrawn)) {
    const refs = [];
    for (const id of new Set(n.urs)) {
      if (!validUR(id)) {
        add(
          'error',
          'INVALID_SR_UR_REFERENCE',
          n,
          `${n.id} -> ${id}: unknown, ambiguous or withdrawn UR`,
        );
        continue;
      }
      refs.push(index.get(id));
      if (counts.get(n.id) === 1)
        edges.push({ source: n.id, target: id, type: 'refines', status: 'draft' });
      if (n.priority === 'DEFERRED' && index.get(id).priority === 'CORE')
        add('warning', 'SR_PRIORITY_CONFLICT', n, `${n.id}: DEFERRED SR references CORE ${id}`);
    }
    if (n.priority === 'CORE' && refs.length && refs.every((u) => u.priority === 'DEFERRED'))
      add('warning', 'SR_PRIORITY_CONFLICT', n, `${n.id}: CORE SR has only DEFERRED UR basis`);
  }
  const linked = new Set(edges.map((e) => e.target)),
    directSet = new Set(),
    validDirect = [];
  for (const d of direct) {
    if (
      !validUR(d.id) ||
      index.get(d.id).group !== d.group ||
      !review[d.group] ||
      linked.has(d.id) ||
      directSet.has(d.id)
    ) {
      add('error', 'INVALID_SR_DIRECT', d, `${d.id}: invalid, duplicate, or already linked DIRECT`);
      continue;
    }
    directSet.add(d.id);
    validDirect.push(d);
  }
  const activeUR = model.nodes.filter((n) => n.type === 'UR' && !n.withdrawn),
    core = activeUR.filter((n) => n.priority === 'CORE');
  for (const u of core)
    if (review[u.group] === 'reviewed' && !linked.has(u.id) && !directSet.has(u.id))
      add(
        'warning',
        'UNLINKED_CORE_UR',
        u,
        `${u.id}: reviewed FG has no SR reference or DIRECT decision`,
      );
  const allIssues = [...model.issues, ...issues],
    activeSR = nodes.filter((n) => !n.withdrawn);
  return {
    ...model,
    schemaVersion: 2,
    nodes: [...model.nodes, ...nodes],
    srEdges: edges,
    srReview: review,
    srDirect: validDirect,
    srStats: {
      activeSR: activeSR.length,
      withdrawnSR: nodes.length - activeSR.length,
      edges: edges.length,
      linkedUR: linked.size,
      linkedCoreUR: core.filter((u) => linked.has(u.id)).length,
      coreUR: core.length,
      directUR: validDirect.length,
      reviewedFG: Object.values(review).filter((v) => v === 'reviewed').length,
    },
    issues: allIssues,
    stats: {
      ...model.stats,
      errors: allIssues.filter((i) => i.severity === 'error').length,
      warnings: allIssues.filter((i) => i.severity === 'warning').length,
    },
  };
}
