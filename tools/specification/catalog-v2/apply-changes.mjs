import assert from 'node:assert/strict';
import {
  readFileSync,
  writeFileSync,
  existsSync,
  cpSync,
  mkdtempSync,
  rmSync,
  unlinkSync,
  mkdirSync,
} from 'node:fs';
import { join, resolve, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { generate } from '../requirements-map.mjs';
import { cells } from '../traceability.mjs';
import { testMap } from './test-map.mjs';
const caseFile = /^test-catalog-v2\/fg-\d{2}\/cases\.json$/;
const json = (x) => JSON.stringify(x, null, 2) + '\n';
const read = (p) => readFileSync(p, 'utf8');
const parse = (p) => JSON.parse(read(p).replace(/^\uFEFF/, ''));
function replaceCell(line, n, value) {
  const col = n.type === 'F' ? 2 : 1;
  const bars = [...line.matchAll(/(?<!\\)\|/g)].map((m) => m.index);
  const a = bars[col] + 1,
    b = bars[col + 1];
  const old = line.slice(a, b);
  const next =
    line.slice(0, a) +
    old.match(/^\s*/)[0] +
    value.replaceAll('|', '\\|') +
    old.match(/\s*$/)[0] +
    line.slice(b);
  const expected = cells(line);
  expected[col] = value;
  assert.deepEqual(cells(next), expected, 'Markdown cell mismatch ' + n.id);
  return next;
}
export function applyChanges(project, changes, apply = false) {
  assert(Array.isArray(changes) && changes.length, 'Empty changes');
  const tmp = mkdtempSync(join(tmpdir(), 'fg09-changes-'));
  try {
    const root = join(tmp, 'specifications'),
      out = join(tmp, 'generated/requirements-map.html');
    cpSync(join(project, 'specifications'), root, { recursive: true });
    const original = new Map();
    const snapshot = (name) =>
      original.set(name, existsSync(join(root, name)) ? read(join(root, name)) : null);
    const model = generate(root, out);
    assert.equal(model.stats.errors, 0, 'Invalid source requirements');
    const map = testMap(root, model);
    for (const source of new Set(map.items.map((item) => item.path))) {
      snapshot(source);
      snapshot(source.replace(/cases\.json$/, 'impact.json'));
    }
    const buckets = new Map();
    const dirty = new Set();
    function bucket(source) {
      assert(caseFile.test(source), 'Conflict ' + source);
      if (!buckets.has(source)) buckets.set(source, parse(join(root, source)));
      return buckets.get(source);
    }
    const edits = new Map(),
      seen = new Set(),
      files = new Set(),
      affected = new Map();
    function impact(id, reason) {
      if (!affected.has(id)) affected.set(id, []);
      affected.get(id).push(reason);
    }
    for (const { id, field, source, line, version, before, after } of changes) {
      assert(
        typeof id === 'string' &&
          typeof field === 'string' &&
          typeof after === 'string' &&
          after.trim() === after &&
          after.length &&
          before !== after,
        'Invalid edit ' + id,
      );
      const key = id + '.' + field;
      assert(!seen.has(key), 'Duplicate ' + key);
      seen.add(key);
      const c = map.items.find((x) => x.id === id);
      if (c) {
        assert(
          source === c.path &&
            caseFile.test(source) &&
            ['action', 'title'].includes(field) &&
            version === c.version &&
            before === c[field],
          'Conflict ' + key,
        );
        if (!edits.has(id)) {
          const item = structuredClone(bucket(source).find((x) => x.id === id && x.version === version));
          assert(item, 'Conflict ' + key);
          item.version++;
          edits.set(id, item);
          bucket(source).push(item);
          dirty.add(source);
        }
        edits.get(id)[field] = after;
        impact(id, key);
      } else {
        const n = model.nodes.find((x) => x.id === id);
        assert(
          n &&
            Object.hasOwn(map.links, id) &&
            ['F', 'UR', 'SR'].includes(n.type) &&
            field === (n.type === 'F' ? 'description' : 'text') &&
            n.path === source &&
            n.line === line &&
            n[field] === before &&
            !/[\r\n]/.test(after),
          'Conflict ' + key,
        );
        if (!original.has(n.path)) snapshot(n.path);
        const file = join(root, n.path),
          lines = read(file).split('\n');
        lines[line - 1] = replaceCell(lines[line - 1], n, after);
        writeFileSync(file, lines.join('\n'));
        files.add(n.path);
        for (const link of map.links[id]) impact(link.id, id + ' · ' + link.via.join(', '));
      }
    }
    for (const source of dirty) {
      writeFileSync(join(root, source), json(buckets.get(source)));
      files.add(source);
    }
    const report = {
      changed: [...seen],
      affected: [...affected].map(([id, reasons]) => ({ id, reasons })),
    };
    const owners = new Map();
    for (const row of report.affected) {
      const item = map.items.find((entry) => entry.id === row.id);
      assert(item, 'Affected case missing ' + row.id);
      const dir = item.path.replace(/cases\.json$/, '');
      if (!owners.has(dir)) owners.set(dir, []);
      owners.get(dir).push(row);
    }
    assert(owners.size, 'Affected case missing');
    if (owners.size === 1) {
      const log = [...owners.keys()][0] + 'impact.json';
      writeFileSync(join(root, log), json(report));
      files.add(log);
    } else {
      for (const [dir, rows] of owners) {
        const ids = new Set(rows.map((row) => row.id));
        const changed = report.changed.filter((key) => {
          const id = key.slice(0, key.indexOf('.'));
          return ids.has(id) || rows.some((row) => row.reasons.some((reason) => reason.startsWith(id + ' ')));
        });
        const log = dir + 'impact.json';
        writeFileSync(join(root, log), json({ changed, affected: rows }));
        files.add(log);
      }
    }
    for (const source of new Set(map.items.map((item) => item.path.replace(/cases\.json$/, 'impact.json')))) {
      const dir = source.replace(/impact\.json$/, '');
      if (owners.has(dir) || original.get(source) == null) continue;
      const stale = join(root, source);
      if (existsSync(stale)) unlinkSync(stale);
      files.add(source);
    }
    const updated = generate(root, out);
    assert.equal(updated.stats.errors, 0);
    const latest = testMap(root, updated);
    for (const { id, field, after } of changes)
      assert.equal([...latest.items, ...updated.nodes].find((x) => x.id === id)[field], after);
    if (apply) {
      const writes = [];
      for (const name of [
        ...Array.from(files, (x) => 'specifications/' + x),
        'generated/requirements-map.html',
        'generated/traceability.html',
        'generated/traceability.json',
      ]) {
        const path = join(project, name);
        const from = join(tmp, name);
        writes.push({
          path,
          old: existsSync(path) ? read(path) : null,
          next: existsSync(from) ? read(from) : null,
        });
      }
      for (const [name, content] of original) {
        const path = join(project, 'specifications', name);
        assert.equal(
          (existsSync(path) ? read(path) : null) === content,
          true,
          'Source changed during validation ' + name,
        );
      }
      const done = [];
      try {
        for (const w of writes) {
          mkdirSync(dirname(w.path), { recursive: true });
          done.push(w);
          if (w.next === null) {
            if (existsSync(w.path)) unlinkSync(w.path);
          } else writeFileSync(w.path, w.next);
        }
      } catch (e) {
        for (const w of done.reverse())
          if (w.old !== null) writeFileSync(w.path, w.old);
          else if (existsSync(w.path)) unlinkSync(w.path);
        throw e;
      }
    }
    return report;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}
if (resolve(process.argv[1] ?? '') === fileURLToPath(import.meta.url)) {
  try {
    const [file, flag, ...rest] = process.argv.slice(2);
    assert(
      file && (!flag || flag === '--apply') && !rest.length,
      'usage: node tools/specification/catalog-v2/apply-changes.mjs changes.json [--apply]',
    );
    const report = applyChanges(
      fileURLToPath(new URL('../../../', import.meta.url)),
      parse(file),
      !!flag,
    );
    console.log(
      flag ? '원본 반영 완료' : '미리보기 · 원본 변경 없음',
      report.affected.length + ' TC',
    );
    for (const row of report.affected) console.log(row.id, row.reasons.join(' / '));
  } catch (e) {
    console.error(e.message);
    process.exitCode = 1;
  }
}
