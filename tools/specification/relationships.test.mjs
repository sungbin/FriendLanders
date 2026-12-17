import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildFull, loadSources } from './traceability.mjs';
import { validateRelations, attachRelations } from './relationships.mjs';
const root = fileURLToPath(new URL('../../specifications/', import.meta.url));
const base = () => buildFull(loadSources(root));
const rows = JSON.parse(
  readFileSync(
    new URL('../../specifications/traceability/relationships.json', import.meta.url),
    'utf8',
  ),
);
test('semantic relations: 30 F-F, 16 UR-UR; 248 refines edges remain unchanged', () => {
  const m = attachRelations(base(), root);
  assert.equal(m.semanticRelations.length, 46);
  assert.equal(m.semanticRelations.filter((r) => r.source.startsWith('F-')).length, 30);
  assert.equal(m.semanticRelations.filter((r) => r.source.startsWith('UR-')).length, 16);
  assert.ok(
    ['REL-055', 'REL-056', 'REL-057'].every((id) => m.semanticRelations.some((r) => r.id === id)),
  );
  assert.equal(m.stats.edges, 248);
  assert.equal(m.stats.coveredFeatures, 88);
  assert.equal(m.stats.errors, 0);
});
const check = (r, code) =>
  assert.ok(validateRelations(base(), r).issues.some((i) => i.code === code));
test('invalid endpoint, mixed types and withdrawn endpoints rejected', () => {
  for (const target of ['F-99-99', 'UR-15-003', 'UR-04-001', rows[0].source])
    check([{ ...rows[0], target }], 'INVALID_RELATION_ENDPOINT');
});
test('invalid or withdrawn evidence rejected', () => {
  for (const id of ['UR-99-999', 'UR-15-003', 'F-04-03'])
    check([{ ...rows[0], evidence: [id] }], 'INVALID_RELATION_EVIDENCE');
});
test('duplicate ID and duplicate semantic link rejected', () => {
  check([rows[0], rows[0]], 'DUPLICATE_RELATION_ID');
  check([rows[0], { ...rows[0], id: 'REL-999' }], 'DUPLICATE_RELATION');
});
test('CORE relation cannot require deferred UR evidence', () =>
  check([{ ...rows[0], evidence: ['UR-19-013'] }], 'RELATION_SCOPE_CONFLICT'));
test('invalid data shape and unknown relation type rejected', () => {
  check({}, 'INVALID_RELATION_FILE');
  check([{ ...rows[0], type: 'unknown' }], 'INVALID_RELATION');
});
