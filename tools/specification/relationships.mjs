import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
export const relationPath = 'traceability/relationships.json';
const types = new Set(['depends_on', 'constrained_by', 'coordinated_with']);
// Keep semantic links separate from F–UR coverage edges and counts.
export function validateRelations(model, rows) {
  const counts = new Map(),
    index = new Map(),
    ids = new Set(),
    pairs = new Set(),
    relations = [],
    issues = [];
  for (const n of model.nodes) {
    counts.set(n.id, (counts.get(n.id) || 0) + 1);
    index.set(n.id, n);
  }
  const valid = (id) => typeof id === 'string' && counts.get(id) === 1 && !index.get(id)?.withdrawn;
  const fail = (code, message) =>
    issues.push({ severity: 'error', code, path: relationPath, line: 1, message });
  if (!Array.isArray(rows)) {
    fail('INVALID_RELATION_FILE', 'Expected array of semantic relationships.');
    return { relations, issues };
  }
  for (const [i, r] of rows.entries()) {
    const label = `record ${i + 1} (${r?.id ?? 'unknown'})`;
    if (
      !r ||
      typeof r !== 'object' ||
      !/^REL-\d{3,}$/.test(r.id ?? '') ||
      !types.has(r.type) ||
      !['CORE', 'DEFERRED'].includes(r.scope) ||
      r.status !== 'derived' ||
      typeof r.reason !== 'string' ||
      !r.reason.trim() ||
      !Array.isArray(r.evidence) ||
      !r.evidence.length
    ) {
      fail('INVALID_RELATION', label);
      continue;
    }
    if (ids.has(r.id)) {
      fail('DUPLICATE_RELATION_ID', label);
      continue;
    }
    ids.add(r.id);
    if (
      !valid(r.source) ||
      !valid(r.target) ||
      r.source === r.target ||
      index.get(r.source).type !== index.get(r.target).type ||
      !['F', 'UR'].includes(index.get(r.source).type)
    ) {
      fail('INVALID_RELATION_ENDPOINT', `${label}: ${r.source} → ${r.target}`);
      continue;
    }
    if (
      r.evidence.some((id) => !valid(id) || index.get(id).type !== 'UR') ||
      new Set(r.evidence).size !== r.evidence.length
    ) {
      fail('INVALID_RELATION_EVIDENCE', label);
      continue;
    }
    const endpoints =
      r.type === 'coordinated_with' ? [r.source, r.target].sort() : [r.source, r.target];
    const key = JSON.stringify([r.type, ...endpoints]);
    if (pairs.has(key)) {
      fail('DUPLICATE_RELATION', label);
      continue;
    }
    pairs.add(key);
    if (
      r.scope === 'CORE' &&
      [r.source, r.target, ...r.evidence].some(
        (id) => index.get(id).type === 'UR' && index.get(id).priority === 'DEFERRED',
      )
    ) {
      fail('RELATION_SCOPE_CONFLICT', `${label}: CORE relationship references a DEFERRED UR`);
      continue;
    }
    relations.push(r);
  }
  return { relations, issues };
}
export function attachRelations(model, root) {
  let checked;
  try {
    checked = validateRelations(
      model,
      JSON.parse(readFileSync(resolve(root, relationPath), 'utf8')),
    );
  } catch (e) {
    checked = {
      relations: [],
      issues: [
        {
          severity: 'error',
          code: 'RELATION_READ_FAILED',
          path: relationPath,
          line: 1,
          message: e.message,
        },
      ],
    };
  }
  model.semanticRelations = checked.relations;
  model.issues.push(...checked.issues);
  model.stats.errors = model.issues.filter((i) => i.severity === 'error').length;
  model.stats.warnings = model.issues.filter((i) => i.severity === 'warning').length;
  return model;
}
