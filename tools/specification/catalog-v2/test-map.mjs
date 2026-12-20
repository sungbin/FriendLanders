import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { catalogNames, caseStatus, currentCases } from './status.mjs';

const files = ['cases', 'seeds', 'assertions', 'defects', 'results'];

function readJson(file) {
  return JSON.parse(readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
}
function tally(cases) {
  const counts = {};
  for (const item of cases) counts[item.status] = (counts[item.status] ?? 0) + 1;
  return counts;
}
function modes(cases) {
  const counts = {};
  for (const item of cases) counts[item.mode] = (counts[item.mode] ?? 0) + 1;
  return counts;
}

export function testMap(root, model) {
  const diagnostics = [];
  const base = resolve(root, 'test-catalog-v2');
  const nodes = new Map((model.nodes ?? []).map((node) => [node.id, node]));
  const strictReq = !model.stats?.errors;
  const items = [];
  const links = {};
  const globalIds = new Map();
  const loaded = [];
  function diagnostic(severity, code, group, message, extra = {}) {
    diagnostics.push({ severity, code, group, message, ...extra });
  }
  function claim(id, group, file) {
    const prev = globalIds.get(id);
    if (!prev) {
      globalIds.set(id, { group, file });
      return 'ok';
    }
    if (prev.group === group) return 'same';
    diagnostic(
      'error',
      'DUPLICATE_ID',
      group,
      id + ' is in ' + group + ' ' + file + ' and ' + prev.group + ' ' + prev.file,
    );
    return 'dup';
  }

  for (const name of catalogNames(base)) {
    const group = name.toUpperCase();
    const folder = resolve(base, name);
    const source = 'test-catalog-v2/' + name + '/cases.json';
    let data;
    try {
      data = {};
      for (const key of files) {
        const parsed = readJson(resolve(folder, key + '.json'));
        if (!Array.isArray(parsed)) throw Error(key + '.json must be an array');
        data[key] = parsed;
      }
    } catch (error) {
      diagnostic('error', 'CATALOG_READ', group, name + ': ' + error.message);
      loaded.push({ id: group, folder: name, failed: true, impact: null });
      continue;
    }
    const seen = new Set();
    function note(id, suffix, file) {
      if (typeof id !== 'string') return;
      const key = file + ':' + id + suffix;
      if (seen.has(key))
        diagnostic(
          'error',
          'DUPLICATE_ID',
          group,
          id + suffix + ' duplicated in ' + file + '.json',
        );
      seen.add(key);
    }
    for (const file of ['cases', 'seeds', 'assertions'])
      for (const row of data[file]) note(row?.id, '@' + row?.version, file);
    for (const file of ['defects', 'results'])
      for (const row of data[file]) {
        note(row?.id, '', file);
        if (typeof row?.id === 'string') claim(row.id, group, file + '.json');
      }
    for (const file of ['seeds', 'assertions'])
      for (const row of data[file])
        if (typeof row?.id === 'string') claim(row.id, group, file + '.json');

    let legacy = new Map();
    const migration = resolve(folder, 'migration.json');
    if (existsSync(migration)) {
      try {
        const rows = readJson(migration);
        if (!Array.isArray(rows)) throw Error('migration.json must be an array');
        legacy = new Map(rows.map((row) => [row.caseId, row.legacyId]));
      } catch (error) {
        diagnostic('error', 'MIGRATION', group, error.message);
      }
    }
    let reviewed = {};
    const reviewFile = resolve(folder, 'reviewed-actions.json');
    if (existsSync(reviewFile)) {
      try {
        const parsed = readJson(reviewFile);
        if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed))
          throw Error('reviewed-actions.json must be an object');
        reviewed = parsed;
      } catch (error) {
        diagnostic('error', 'REVIEW', group, error.message);
      }
    }
    let impact = null;
    const impactFile = resolve(folder, 'impact.json');
    if (existsSync(impactFile)) {
      try {
        const parsed = readJson(impactFile);
        if (!parsed || !Array.isArray(parsed.changed) || !Array.isArray(parsed.affected))
          throw Error('impact.json shape');
        impact = parsed;
      } catch (error) {
        diagnostic('error', 'IMPACT', group, error.message);
      }
    }

    const usable = [];
    for (const row of data.cases) {
      if (!row || typeof row.id !== 'string' || !Number.isInteger(row.version) || row.version < 1) {
        diagnostic('error', 'MALFORMED_CASE', group, 'Invalid case identity in ' + name);
        continue;
      }
      usable.push(row);
    }
    for (const row of currentCases(usable)) {
      if (claim(row.id, group, 'cases.json') === 'dup') continue;
      const requirements = Array.isArray(row.requirements) ? row.requirements : [];
      const bindingsIn = Array.isArray(row.bindings) ? row.bindings : [];
      const defectRefs = Array.isArray(row.defectRefs) ? row.defectRefs : [];
      const broken = [];
      const paths = new Map();
      const primary = new Set();
      const direct = new Set();
      function add(id, via) {
        if (typeof id !== 'string' || !id) return;
        if (!paths.has(id)) paths.set(id, new Set());
        paths.get(id).add(via);
      }
      add(group, '카탈로그');
      for (const req of requirements) {
        if (!req || typeof req.id !== 'string') {
          diagnostic(
            'error',
            'MALFORMED_REQUIREMENT',
            group,
            row.id + ' has an invalid requirement',
          );
          broken.push('requirement');
          continue;
        }
        if (strictReq && !nodes.has(req.id))
          diagnostic(
            'error',
            'UNKNOWN_REQUIREMENT',
            group,
            row.id + ' references missing ' + req.id,
            {
              caseId: row.id,
              requirementId: req.id,
            },
          );
        direct.add(req.id);
        primary.add(req.id);
        add(req.id, '직접 · ' + req.coverage);
        if (req.id.startsWith('SR-'))
          for (const edge of model.srEdges ?? [])
            if (edge.source === req.id) add(edge.target, req.id);
      }
      for (const edge of model.edges ?? [])
        if (paths.has(edge.source)) {
          add(edge.target, edge.source);
          if (primary.has(edge.source)) primary.add(edge.target);
        }
      for (const [key, reasons] of paths)
        (links[key] ??= []).push({
          id: row.id,
          primary: primary.has(key),
          direct: direct.has(key),
          via: [...reasons],
        });

      const bindings = bindingsIn.map((binding) => {
        const seed = binding?.seedId
          ? data.seeds.find(
              (item) => item.id === binding.seedId && item.version === binding.seedVersion,
            )
          : null;
        if (binding?.seedId && !seed) {
          diagnostic('error', 'UNKNOWN_SEED', group, row.id + ' missing seed ' + binding.seedId, {
            caseId: row.id,
          });
          broken.push('seed:' + binding.seedId);
        }
        const history = data.results.filter(
          (result) =>
            result.caseId === row.id &&
            result.caseVersion === row.version &&
            result.bindingId === binding?.bindingId,
        );
        const run = history.sort(
          (left, right) => Date.parse(right.recordedAt) - Date.parse(left.recordedAt),
        )[0];
        const checks = (Array.isArray(binding?.assertionRefs) ? binding.assertionRefs : []).map(
          (ref) => {
            const rule = data.assertions.find(
              (item) => item.id === ref?.assertionId && item.version === ref?.version,
            );
            if (!rule) {
              diagnostic(
                'error',
                'UNKNOWN_ASSERTION',
                group,
                row.id + ' missing assertion ' + ref?.assertionId,
                { caseId: row.id },
              );
              broken.push('assertion:' + ref?.assertionId);
              return { id: ref?.assertionId, version: ref?.version, missing: true };
            }
            const outcome = run?.outcomes?.find((item) => item.assertionId === ref.assertionId);
            if (run && !outcome) {
              diagnostic(
                'error',
                'INCOMPLETE_RESULT',
                group,
                (run.id ?? row.id) + ' missing outcome ' + ref.assertionId,
                { caseId: row.id },
              );
              broken.push('result:' + (run.id ?? ''));
            }
            return { ...rule, outcome };
          },
        );
        return {
          bindingId: binding?.bindingId,
          seed: seed ?? null,
          checks,
          recordedAt: run?.recordedAt,
          runId: run?.id,
          build: run?.build,
        };
      });
      const older = data.results.some(
        (result) => result.caseId === row.id && result.caseVersion !== row.version,
      );
      const stale = older && bindings.some((binding) => !binding.recordedAt);
      if (stale)
        diagnostic(
          'info',
          'STALE_RESULT',
          group,
          row.id + ' v' + row.version + ' has only older results',
          {
            caseId: row.id,
          },
        );
      const votes = bindings.flatMap((binding) =>
        binding.checks.map((check) =>
          check.missing ? 'UNOBSERVABLE' : (check.outcome?.verdict ?? 'NOT_RUN'),
        ),
      );
      if (broken.some((item) => item.startsWith('seed:') || item.startsWith('result:')))
        votes.push('UNOBSERVABLE');
      const issues = defectRefs.map((id) => {
        const issue = data.defects.find((item) => item.id === id);
        if (!issue) {
          diagnostic('error', 'UNKNOWN_DEFECT', group, row.id + ' missing defect ' + id, {
            caseId: row.id,
          });
          broken.push('defect:' + id);
          return { id, missing: true };
        }
        return issue;
      });
      const versions = usable.filter((item) => item.id === row.id);
      const first = versions.reduce((left, right) => (left.version < right.version ? left : right));
      let approved = first;
      if (reviewed[row.id] != null) {
        approved = versions.find((item) => item.version === reviewed[row.id]) ?? null;
        if (!approved)
          diagnostic(
            'error',
            'UNKNOWN_REVIEW',
            group,
            row.id + ' reviewed version ' + reviewed[row.id] + ' is missing',
            { caseId: row.id },
          );
      }
      const kinds = bindings.flatMap((binding) =>
        binding.checks.map((check) => check.rule?.kind).filter(Boolean),
      );
      const manual = kinds.length > 0 && kinds.every((kind) => kind === 'MANUAL');
      const mode = !kinds.length
        ? 'UNKNOWN'
        : manual
          ? 'MANUAL'
          : kinds.some((kind) => kind === 'MANUAL')
            ? 'MIXED'
            : 'AUTO';
      items.push({
        ...row,
        requirements,
        defectRefs,
        purpose: Array.isArray(row.purpose) ? row.purpose : [],
        target: Array.isArray(row.target) ? row.target : [],
        group,
        path: source,
        issues,
        legacy: legacy.get(row.id),
        bindings,
        status: caseStatus(votes),
        stale,
        broken,
        mode,
        actionReview:
          approved && (manual || approved.action === row.action) ? 'CURRENT' : 'PENDING',
      });
    }
    loaded.push({ id: group, folder: name, failed: false, impact });
  }

  const byId = new Map(items.map((item) => [item.id, item]));
  const summaries = {};
  function requirementSummary(id, rows) {
    const cases = rows.map((row) => byId.get(row.id)).filter(Boolean);
    const coverages = { DIRECT: 0, PARTIAL: 0, REFERENCE: 0 };
    for (const row of rows) {
      if (!row.direct) continue;
      const coverage = byId.get(row.id)?.requirements.find((req) => req.id === id)?.coverage;
      if (Object.hasOwn(coverages, coverage)) coverages[coverage] += 1;
    }
    const direct = rows.filter((row) => row.direct).length;
    let link = 'NONE';
    if (rows.length) {
      if (!direct) link = rows.some((row) => row.primary) ? 'INHERITED' : 'INDIRECT';
      else if (coverages.DIRECT) link = 'DIRECT';
      else if (coverages.PARTIAL) link = 'PARTIAL';
      else if (coverages.REFERENCE) link = 'REFERENCE';
      else link = 'INDIRECT';
    }
    const counts = tally(cases);
    return {
      kind: 'requirement',
      external: cases.filter((item) => item.group !== nodes.get(id)?.group && nodes.get(id)?.group)
        .length,
      total: rows.length,
      direct,
      primary: rows.filter((row) => row.primary).length,
      indirect: rows.length - direct,
      link,
      coverages,
      counts,
      passRate: cases.length ? Math.round(((counts.PASS ?? 0) / cases.length) * 100) : null,
    };
  }
  function groupSummary(id, folder, present, failed, cases) {
    const owned = (model.nodes ?? []).filter(
      (node) => node.group === id && ['F', 'UR', 'SR'].includes(node.type) && !node.withdrawn,
    );
    const related = new Set(owned.flatMap((node) => (links[node.id] ?? []).map((row) => row.id)));
    const external = items.filter((item) => item.group !== id && related.has(item.id));
    const counts = tally(cases);
    return {
      externalIds: external.map((item) => item.id),
      externalCounts: tally(external),
      relatedTotal: cases.length + external.length,
      kind: 'catalog',
      id,
      folder,
      present,
      failed,
      empty: present && !failed && cases.length === 0,
      total: cases.length,
      counts,
      passRate: cases.length ? Math.round(((counts.PASS ?? 0) / cases.length) * 100) : null,
      broken: cases.filter((item) => item.broken.length).length,
      reviewPending: cases.filter((item) => item.actionReview === 'PENDING').length,
      stale: cases.filter((item) => item.stale).length,
      modes: modes(cases),
      uncovered: owned.filter((node) => !links[node.id]?.length).map((node) => node.id),
    };
  }

  const catalogGroups = model.catalog?.groups ?? [];
  const knownGroups = new Set(catalogGroups.map((group) => group.id));
  for (const entry of loaded) {
    summaries[entry.id] = groupSummary(
      entry.id,
      entry.folder,
      true,
      entry.failed,
      items.filter((item) => item.group === entry.id),
    );
    if (catalogGroups.length && !knownGroups.has(entry.id))
      diagnostic(
        'info',
        'UNLISTED_GROUP',
        entry.id,
        entry.id + ' catalog is not in the feature catalog',
      );
  }
  for (const group of catalogGroups)
    if (!summaries[group.id])
      summaries[group.id] = groupSummary(group.id, group.id.toLowerCase(), false, false, []);
  for (const [id, rows] of Object.entries(links))
    if (summaries[id]?.kind !== 'catalog') summaries[id] = requirementSummary(id, rows);
  for (const node of model.nodes ?? [])
    if (['F', 'UR', 'SR'].includes(node.type) && !node.withdrawn && !summaries[node.id])
      summaries[node.id] = requirementSummary(node.id, []);

  const impacts = loaded.map((entry) => entry.impact).filter(Boolean);
  let impact = null;
  if (impacts.length === 1) impact = impacts[0];
  else if (impacts.length > 1) {
    const changed = [];
    const seen = new Set();
    for (const entry of impacts)
      for (const key of entry.changed)
        if (!seen.has(key)) {
          seen.add(key);
          changed.push(key);
        }
    impact = { changed, affected: impacts.flatMap((entry) => entry.affected) };
  }
  return {
    items,
    links,
    impact,
    summaries,
    diagnostics,
    groups: Object.values(summaries).filter((summary) => summary.kind === 'catalog'),
  };
}
export { currentCases };
