import { testMap } from './catalog-v2/test-map.mjs';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cells, run } from './traceability.mjs';

const catalogPath = '01-domain-analysis/feature-catalog.md';
export function readCatalog(text) {
  const categories = [],
    groups = [],
    seen = new Set();
  let table = null,
    fence = null;
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const marker = lines[i].match(/^\s*(`{3,}|~{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1][0] === fence[0] && marker[1].length >= fence.length) fence = null;
      continue;
    }
    if (fence) continue;
    const row = cells(lines[i]);
    if (!row) {
      table = null;
      continue;
    }
    if (row[0] === 'ID') {
      table = row[1] === '상위 범주' ? 'CAT' : row[1] === 'Feature Group' ? 'FG' : null;
      continue;
    }
    if (!table || !row[0] || row[0] === '---' || !row[0].startsWith(table + '-')) continue;
    const id = row[0];
    if (
      !new RegExp('^' + table + '-\\d{2}$').test(id) ||
      seen.has(id) ||
      row.length !== (table === 'CAT' ? 4 : 5) ||
      !row[1]
    )
      throw Error(`Invalid catalog row ${i + 1}: ${id}`);
    seen.add(id);
    const base = { id, type: table, name: row[1], path: catalogPath, line: i + 1 };
    if (table === 'CAT')
      categories.push({ ...base, description: row[2], declaredCount: Number(row[3]) });
    else
      groups.push({
        ...base,
        category: row[2],
        section: row[3] === '—' ? '' : row[3],
        description: row[4],
      });
  }
  if (!categories.length || !groups.length) throw Error('Catalog has no CAT or FG definitions.');
  for (const g of groups)
    if (!categories.some((c) => c.id === g.category))
      throw Error(`${g.id}: unknown category ${g.category}`);
  for (const c of categories)
    if (c.declaredCount !== groups.filter((g) => g.category === c.id).length)
      throw Error(`${c.id}: declared FG count differs from catalog rows.`);
  return { categories, groups };
}
export function enrich(model, catalog) {
  const known = new Set(catalog.groups.map((g) => g.id));
  for (const n of model.nodes)
    if (!known.has(n.group)) throw Error(`${n.id}: unknown FG ${n.group}`);
  return {
    ...model,
    catalog: {
      categories: catalog.categories,
      groups: catalog.groups.map((g) => ({
        ...g,
        imported: model.nodes.some((n) => n.group === g.id && n.type === 'F'),
      })),
    },
  };
}
// Diagnostics are linked by exact source location, never by guessing an ID from a message.
// Invalid or ambiguous nodes are excluded from the diagnostic map, not from the raw JSON.
export function diagnosticMap(model, catalog) {
  const known = new Set(catalog.groups.map((g) => g.id));
  const counts = new Map();
  for (const n of model.nodes) counts.set(n.id, (counts.get(n.id) || 0) + 1);
  const nodes = model.nodes.filter((n) => known.has(n.group) && counts.get(n.id) === 1);
  const ids = new Set(nodes.map((n) => n.id));
  const locations = new Map();
  for (const n of model.nodes) {
    const key = JSON.stringify([n.path, n.line]);
    const a = locations.get(key) || [];
    a.push(n);
    locations.set(key, a);
  }
  const seen = new Set();
  const edges = model.edges.filter((e) => {
    const key = JSON.stringify([e.source, e.target, e.type]);
    if (!ids.has(e.source) || !ids.has(e.target) || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  const issues = model.issues.map((i) => {
    const matches = locations.get(JSON.stringify([i.path, i.line])) || [];
    return {
      ...i,
      targetId: matches.length === 1 && ids.has(matches[0].id) ? matches[0].id : null,
    };
  });
  const semanticRelations = (model.semanticRelations || []).filter(
    (r) => ids.has(r.source) && ids.has(r.target) && r.evidence.every((id) => ids.has(id)),
  );
  const srEdges = (model.srEdges || []).filter((e) => ids.has(e.source) && ids.has(e.target));
  return enrich(
    {
      ...model,
      nodes,
      edges,
      srEdges,
      issues,
      semanticRelations,
      diagnostic: {
        partial: model.stats.errors > 0,
        excludedNodes: model.nodes.length - nodes.length,
        excludedEdges: model.edges.length - edges.length,
      },
    },
    catalog,
  );
}
function render(template, model) {
  if (!template.includes('__TRACEABILITY_DATA__')) throw Error('Missing template data marker.');
  return template.replace('__TRACEABILITY_DATA__', () =>
    JSON.stringify(model)
      .replaceAll('<', '\\u003c')
      .replaceAll('\u2028', '\\u2028')
      .replaceAll('\u2029', '\\u2029'),
  );
}
// Audit annotations are a dated human review, independent of current TC results.
export function auditNotes(root) {
  const file = resolve(root, 'test-catalog-v2/CORE-COVERAGE-AUDIT.md');
  const tags = {};
  if (!existsSync(file)) return { tags, date: null };
  const text = readFileSync(file, 'utf8');
  for (const line of text.split(/\r?\n/)) {
    const parts = line.split('|').map((v) => v.trim());
    if (!/^(UR|SR)-\d{2}-\d{3}$/.test(parts[1] ?? '')) continue;
    const code = parts.at(-2);
    if (/^[A-H](?:\+[A-H])*$/.test(code)) tags[parts[1]] = code.split('+');
  }
  return { tags, date: text.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? null };
}
export function generate(root, output) {
  const catalog = readCatalog(readFileSync(resolve(root, catalogPath), 'utf8'));
  const folder = dirname(output);
  const model = run(root, resolve(folder, 'traceability.json'));
  const data = diagnosticMap(model, catalog);
  const tests = testMap(root, data);
  const map = render(readFileSync(new URL('./requirements-map.html', import.meta.url), 'utf8'), {
    ...data,
    tests,
    audit: auditNotes(root),
  });
  mkdirSync(folder, { recursive: true });
  if (!model.stats.errors) {
    const explorer = render(
      readFileSync(new URL('./viewer-template.html', import.meta.url), 'utf8'),
      { ...data, nodes: data.nodes.filter((n) => n.type !== 'SR') },
    );
    writeFileSync(resolve(folder, 'traceability.html'), explorer, 'utf8');
  } else console.error('Validation failed: diagnostic map regenerated; explorer not refreshed.');
  writeFileSync(output, map, 'utf8');
  const catalogErrors = tests.diagnostics.filter((item) => item.severity === 'error');
  for (const item of catalogErrors) console.error(`[${item.code}] ${item.message}`);
  const loaded = tests.groups.filter((group) => group.present && !group.failed);
  console.log(
    `Map generated: ${output} (${catalog.categories.length} CAT, ${catalog.groups.length} FG; ${data.catalog.groups.filter((g) => g.imported).length} imported; catalogs ${loaded.length}, catalog errors ${catalogErrors.length})`,
  );
  return { ...data, tests };
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const data = generate(
      resolve(process.argv[2] || 'specifications'),
      resolve(process.argv[3] || 'generated/requirements-map.html'),
    );
    process.exitCode =
      data.stats.errors || data.tests.diagnostics.some((item) => item.severity === 'error') ? 1 : 0;
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
