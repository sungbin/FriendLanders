import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { attachRelations } from './relationships.mjs';
import { attachSR, loadSR } from './system-requirements.mjs';
import { attachTestCases } from './test-cases.mjs';

const F = /^F-\d{2}-\d{2}$/;
const UR = /^UR-\d{2}-\d{3}$/;
const normalize = (s) => s.trim().replace(/^`([^`]+)`$/, '$1');
// Specification grammar: one physical line per table row; escaped pipes are supported.
export function cells(line) {
  const s = line.trim();
  if (!s.startsWith('|') || !s.endsWith('|')) return null;
  const out = [];
  let part = '';
  for (let i = 1; i < s.length - 1; i++) {
    if (s[i] === '\\' && s[i + 1] === '|') {
      part += '|';
      i++;
    } else if (s[i] === '|') {
      out.push(part.trim());
      part = '';
    } else part += s[i];
  }
  return [...out, part.trim()];
}
const headers = {
  feature: ['ID', 'Feature', '분석 범위'],
  ur: ['ID', '사용자 요구사항', 'Feature', 'Priority', '근거 및 상태'],
  withdrawn: ['ID', '이전 내용', '처리'],
};
export function parse(text, path, kind) {
  const nodes = [],
    issues = [];
  let group = null,
    fence = null,
    definitionTables = 0;
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const issue = (code, line, message) =>
    issues.push({ severity: 'error', code, path, line, message });
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i],
      marker = line.match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;
    const heading = line.match(/^#{1,6}\s+.*?\b(FG-\d{2})\b/);
    if (heading) group = heading[1];
    const h = cells(line),
      sep = cells(lines[i + 1] || '');
    if (!h || !sep || !sep.every((s) => /^:?-{3,}:?$/.test(s))) continue;
    const type = Object.keys(headers).find((k) => JSON.stringify(h) === JSON.stringify(headers[k]));
    if (!type || (kind === 'feature' ? type !== 'feature' : type === 'feature')) {
      if (h[0] === 'ID' && /^(F-|UR-)/.test(cells(lines[i + 2] || '')?.[0] || '') && !type)
        issue('UNSUPPORTED_TABLE', i + 1, 'Definition table does not match standard schema.');
      continue;
    }
    if (type !== 'withdrawn') definitionTables++;
    i += 2;
    for (; i < lines.length; i++) {
      const row = cells(lines[i]);
      if (!row) break;
      if (row.length !== h.length) {
        issue('COLUMN_COUNT', i + 1, 'Incorrect column count.');
        continue;
      }
      const id = normalize(row[0]);
      if (!(type === 'feature' ? F : UR).test(id)) {
        issue('INVALID_ID', i + 1, `Invalid ${type} ID: ${id}`);
        continue;
      }
      if (!group) issue('MISSING_GROUP', i + 1, `${id} has no FG heading.`);
      const base = { id, group, path, line: i + 1 };
      if (type === 'feature') nodes.push({ ...base, type: 'F', name: row[1], description: row[2] });
      else if (type === 'withdrawn')
        nodes.push({
          ...base,
          type: 'UR',
          text: row[1],
          status: row[2],
          withdrawn: true,
          features: [],
          priority: null,
        });
      else {
        const features = row[2].split(',').map(normalize).filter(Boolean);
        if (!['CORE', 'DEFERRED', 'TBD'].includes(row[3]))
          issue('INVALID_PRIORITY', i + 1, `${id}: ${row[3]}`);
        if (!features.length) issue('MISSING_FEATURE', i + 1, `${id} has no Feature reference.`);
        if (new Set(features).size !== features.length)
          issue('DUPLICATE_REFERENCE', i + 1, `${id} repeats a Feature reference.`);
        if (!row[1]) issue('EMPTY_TEXT', i + 1, `${id} has no requirement text.`);
        nodes.push({
          ...base,
          type: 'UR',
          text: row[1],
          features,
          priority: row[3],
          status: row[4],
          withdrawn: false,
        });
      }
    }
    i--;
  }
  if (
    !definitionTables ||
    !nodes.some((n) => (kind === 'feature' ? n.type === 'F' : n.type === 'UR' && !n.withdrawn))
  )
    issue('NO_DEFINITIONS', 1, 'No active definitions found for this source.');
  if (fence) issue('UNCLOSED_FENCE', lines.length, 'Unclosed code fence.');
  return { nodes, issues };
}
export function build(sources) {
  const parsed = sources.map((s) => parse(s.text, s.path, s.kind));
  const nodes = parsed.flatMap((p) => p.nodes),
    issues = parsed.flatMap((p) => p.issues),
    index = new Map(),
    edges = [];
  const add = (severity, code, node, message) =>
    issues.push({ severity, code, path: node.path, line: node.line, message });
  for (const n of nodes) {
    if (index.has(n.id))
      add(
        'error',
        'DUPLICATE_ID',
        n,
        `${n.id} also defined at ${index.get(n.id).path}:${index.get(n.id).line}`,
      );
    else index.set(n.id, n);
  }
  const features = nodes.filter((n) => n.type === 'F'),
    active = nodes.filter((n) => n.type === 'UR' && !n.withdrawn),
    withdrawn = nodes.filter((n) => n.withdrawn);
  for (const n of active)
    for (const f of new Set(n.features)) {
      if (!F.test(f) || index.get(f)?.type !== 'F')
        add('error', 'UNKNOWN_FEATURE', n, `${n.id} -> ${f}`);
      else edges.push({ source: n.id, target: f, type: 'refines', status: 'proposed' });
    }
  const covered = new Set(edges.map((e) => e.target));
  for (const f of features)
    if (!covered.has(f.id))
      add(
        'warning',
        'UNLINKED_FEATURE',
        f,
        `${f.id} has no active UR reference; review candidate, not necessarily a defect.`,
      );
  const stats = {
    features: features.length,
    activeUR: active.length,
    withdrawnUR: withdrawn.length,
    edges: edges.length,
    coveredFeatures: covered.size,
    unclassified: active.filter((n) => n.priority === 'TBD').length,
    errors: issues.filter((i) => i.severity === 'error').length,
    warnings: issues.filter((i) => i.severity === 'warning').length,
  };
  return {
    schemaVersion: 1,
    scope: 'All CAT / FG; mappings are proposed, not approved',
    stats,
    nodes,
    edges,
    issues,
  };
}
// Explicit manifest: incomplete source sets fail rather than silently reducing coverage.
export const manifest = [
  ['01-domain-analysis/cat-01-session-progression.md', 'feature', ['13', '15']],
  ['01-domain-analysis/cat-02-in-game-foundation.md', 'feature', ['01', '02', '14', '16']],
  [
    '01-domain-analysis/cat-03-gameplay-simulation.md',
    'feature',
    ['03', '04', '05', '06', '07', '08', '09', '10', '11', '12'],
  ],
  ['01-domain-analysis/hero-system-analysis.md', 'feature', ['17']],
  ['01-domain-analysis/world-expansion-analysis.md', 'feature', ['18', '19']],
  ['02-user-requirements/cat-01-user-requirements.md', 'ur', ['13', '15']],
  ['02-user-requirements/cat-02-user-requirements.md', 'ur', ['01', '02', '14', '16']],
  ['02-user-requirements/cat-03-a-user-requirements.md', 'ur', ['03', '07', '08', '09']],
  ['02-user-requirements/cat-03-b-user-requirements.md', 'ur', ['04', '11']],
  ['02-user-requirements/cat-03-c-user-requirements.md', 'ur', ['05', '06', '10', '12']],
  ['02-user-requirements/cat-03-d-user-requirements.md', 'ur', ['17']],
  ['02-user-requirements/cat-03-e-user-requirements.md', 'ur', ['18', '19']],
];
export function loadSources(root) {
  return manifest.map(([path, kind, groups]) => ({
    path,
    kind,
    groups: groups.map((g) => 'FG-' + g),
    text: readFileSync(resolve(root, path), 'utf8'),
  }));
}
export function buildFull(sources) {
  const model = build(sources);
  for (const [path, kind, groups] of manifest) {
    const expected = groups.map((g) => 'FG-' + g);
    const ns = model.nodes.filter((n) => n.path === path && !n.withdrawn);
    for (const group of expected)
      if (!ns.some((n) => n.group === group))
        model.issues.push({
          severity: 'error',
          code: 'MISSING_GROUP_DEFINITION',
          path,
          line: 1,
          message: `${group}: no active ${kind} definitions`,
        });
    for (const n of model.nodes.filter((n) => n.path === path))
      if (!expected.includes(n.group))
        model.issues.push({
          severity: 'error',
          code: 'UNEXPECTED_GROUP',
          path,
          line: n.line,
          message: `${n.id}: unexpected group ${n.group}`,
        });
  }
  model.stats.errors = model.issues.filter((i) => i.severity === 'error').length;
  return model;
}
export function run(root, output) {
  const model = attachTestCases(
    attachSR(attachRelations(buildFull(loadSources(root)), root), loadSR(root)),
    root,
  );
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(output, JSON.stringify(model, null, 2) + '\n');
  console.log(JSON.stringify({ ...model.stats, sr: model.srStats }, null, 2));
  for (const i of model.issues)
    console.log(`${i.severity.toUpperCase()} ${i.code} ${i.path}:${i.line} ${i.message}`);
  return model;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const m = run(
      resolve(process.argv[2] || 'specifications'),
      resolve(process.argv[3] || 'generated/traceability.json'),
    );
    process.exitCode = m.stats.errors ? 1 : 0;
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
