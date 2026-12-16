import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

export const testCasePath = '07-test-cases/fg-09-inbound-storage.md';
const caseHeader = [
  'ID',
  'Title',
  'Requirements',
  'Level',
  'Preconditions',
  'Test Data',
  'Steps',
  'Expected',
  'Actual',
  'Status',
  'Automation',
  'Priority',
  'Evidence',
];
const levels = new Set(['Unit', 'Integration', 'Scenario']);
const statuses = new Set(['Not Run', 'Pass', 'Fail', 'Blocked']);
const automation = new Set(['Automated', 'Manual']);
const priorities = new Set(['Critical', 'High', 'Medium', 'Low']);
const requirementId = /^(UR-\d{2}-\d{3}|SR-\d{2}-\d{3})$/;
const testCaseId = /^TC-[A-Z]\d{2}$/;

function cells(line) {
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

function same(row, header) {
  return row.length === header.length && row.every((cell, index) => cell === header[index]);
}

function issue(path, line, code, message) {
  return { severity: 'error', code, path, line, message };
}

export function parseTestCaseDocument(text, path = testCasePath) {
  const cases = [];
  const targets = [];
  const issues = [];
  const seen = new Set();
  const seenTargets = new Set();
  let mode = null;
  const lines = text.split(/\r?\n/);

  for (let index = 0; index < lines.length; index++) {
    const row = cells(lines[index]);
    if (!row) {
      mode = null;
      continue;
    }
    if (same(row, ['Target', 'ID'])) {
      mode = 'target';
      continue;
    }
    if (same(row, caseHeader)) {
      mode = 'case';
      continue;
    }
    if (row.every((cell) => /^:?-+:?$/.test(cell))) continue;
    const line = index + 1;
    if (mode === 'target') {
      if (row.length !== 2 || !['UR', 'SR'].includes(row[0]) || !requirementId.test(row[1])) {
        issues.push(issue(path, line, 'INVALID_TEST_TARGET', row.join(' | ')));
        continue;
      }
      if (seenTargets.has(row[1])) {
        issues.push(issue(path, line, 'DUPLICATE_TEST_TARGET', row[1]));
        continue;
      }
      seenTargets.add(row[1]);
      targets.push({ kind: row[0], id: row[1], line });
      continue;
    }
    if (mode !== 'case') continue;
    if (row.length !== caseHeader.length || row.some((cell) => cell.length === 0)) {
      issues.push(issue(path, line, 'INVALID_TEST_CASE', row[0] || `line ${line}`));
      continue;
    }
    const [
      id,
      title,
      requirements,
      level,
      preconditions,
      testData,
      steps,
      expected,
      actual,
      status,
      automated,
      priority,
      evidence,
    ] = row;
    const requirementIds = requirements
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (
      !testCaseId.test(id) ||
      seen.has(id) ||
      !levels.has(level) ||
      !statuses.has(status) ||
      !automation.has(automated) ||
      !priorities.has(priority) ||
      requirementIds.length === 0 ||
      requirementIds.some((item) => !requirementId.test(item)) ||
      new Set(requirementIds).size !== requirementIds.length
    ) {
      issues.push(
        issue(path, line, seen.has(id) ? 'DUPLICATE_TEST_CASE' : 'INVALID_TEST_CASE', id),
      );
      if (testCaseId.test(id)) seen.add(id);
      continue;
    }
    seen.add(id);
    cases.push({
      id,
      title,
      requirements: requirementIds,
      level,
      preconditions,
      testData,
      steps,
      expected,
      actual,
      status,
      automation: automated,
      priority,
      evidence,
      path,
      line,
    });
  }

  if (!targets.length) {
    issues.push(issue(path, 1, 'MISSING_TEST_TARGET', 'No target requirement table.'));
  }
  if (!cases.length) {
    issues.push(issue(path, 1, 'MISSING_TEST_CASE', 'No test case table.'));
  }
  return { cases, targets, issues };
}

function countStatus(cases, status) {
  return cases.filter((item) => item.status === status).length;
}

export function coverageStats(cases, targets, verifies) {
  const linked = new Set(verifies.map((edge) => edge.source));
  const ofKind = (kind) => targets.filter((target) => target.kind === kind);
  const covered = (kind) => ofKind(kind).filter((target) => linked.has(target.id));
  const uncovered = (kind) => ofKind(kind).filter((target) => !linked.has(target.id));
  const targetUR = ofKind('UR').length;
  const targetSR = ofKind('SR').length;
  const coveredUR = covered('UR').length;
  const coveredSR = covered('SR').length;
  const totalTC = cases.length;
  return {
    targetUR,
    coveredUR,
    uncoveredUR: targetUR - coveredUR,
    uncoveredUrIds: uncovered('UR').map((target) => target.id),
    targetSR,
    coveredSR,
    uncoveredSR: targetSR - coveredSR,
    uncoveredSrIds: uncovered('SR').map((target) => target.id),
    totalTC,
    automatedTC: cases.filter((item) => item.automation === 'Automated').length,
    passedTC: countStatus(cases, 'Pass'),
    failedTC: countStatus(cases, 'Fail'),
    blockedTC: countStatus(cases, 'Blocked'),
    notRunTC: countStatus(cases, 'Not Run'),
    urLinkRate: targetUR === 0 ? 0 : coveredUR / targetUR,
    srLinkRate: targetSR === 0 ? 0 : coveredSR / targetSR,
    passRate: totalTC === 0 ? 0 : countStatus(cases, 'Pass') / totalTC,
  };
}

export function loadTestCases(root) {
  try {
    return parseTestCaseDocument(readFileSync(resolve(root, testCasePath), 'utf8'));
  } catch (error) {
    return {
      cases: [],
      targets: [],
      issues: [issue(testCasePath, 1, 'TEST_CASE_READ_FAILED', error.message)],
    };
  }
}

export function attachTestCases(model, root) {
  const loaded = loadTestCases(root);
  const extra = [...loaded.issues];
  const nodes = new Map(model.nodes.map((node) => [node.id, node]));
  const verifies = [];

  for (const testCase of loaded.cases) {
    for (const id of testCase.requirements) {
      const node = nodes.get(id);
      if (!node || node.withdrawn || !['UR', 'SR'].includes(node.type)) {
        extra.push(
          issue(testCase.path, testCase.line, 'UNKNOWN_TEST_REQUIREMENT', `${testCase.id} → ${id}`),
        );
        continue;
      }
      verifies.push({ source: id, target: testCase.id, type: 'verified_by' });
    }
  }

  for (const target of loaded.targets) {
    const node = nodes.get(target.id);
    if (!node || node.withdrawn || node.type !== target.kind) {
      extra.push(issue(testCasePath, target.line, 'UNKNOWN_TEST_TARGET', target.id));
      continue;
    }
    if (!verifies.some((edge) => edge.source === target.id)) {
      extra.push(issue(testCasePath, target.line, 'UNCOVERED_TEST_TARGET', target.id));
    }
  }

  const issues = [...model.issues, ...extra];
  return {
    ...model,
    issues,
    testCases: loaded.cases,
    testTargets: loaded.targets,
    verifies,
    testStats: coverageStats(loaded.cases, loaded.targets, verifies),
    stats: {
      ...model.stats,
      errors: issues.filter((item) => item.severity === 'error').length,
    },
  };
}

export function renderCoverage(model) {
  const stats = model.testStats;
  const bySource = new Map();
  for (const edge of model.verifies || []) {
    const list = bySource.get(edge.source) || [];
    list.push(edge.target);
    bySource.set(edge.source, list);
  }
  const cases = new Map((model.testCases || []).map((item) => [item.id, item]));
  const lines = [
    '# 입고 공간 예약 커버리지',
    '',
    '연결률은 대상 요구사항에 TC가 하나 이상 연결된 비율이다. 통과율은 TC 실행 상태 중 Pass 비율이다. 연결되어 있어도 Pass가 아니면 검증 완료가 아니다.',
    '',
    '| 지표 | 값 |',
    '| --- | --- |',
    `| Total UR | ${stats.targetUR} |`,
    `| Covered UR | ${stats.coveredUR} |`,
    `| Uncovered UR | ${stats.uncoveredUR} |`,
    `| Total SR | ${stats.targetSR} |`,
    `| Covered SR | ${stats.coveredSR} |`,
    `| Uncovered SR | ${stats.uncoveredSR} |`,
    `| Total TC | ${stats.totalTC} |`,
    `| Automated TC | ${stats.automatedTC} |`,
    `| Passed TC | ${stats.passedTC} |`,
    `| Failed TC | ${stats.failedTC} |`,
    `| Blocked TC | ${stats.blockedTC} |`,
    `| Not Run TC | ${stats.notRunTC} |`,
    '',
    `UR 연결률 ${stats.coveredUR}/${stats.targetUR}. SR 연결률 ${stats.coveredSR}/${stats.targetSR}. 실행 통과율 ${stats.passedTC}/${stats.totalTC}.`,
    '',
    '| UR/SR | 연결 TC | 자동화 | 실행 결과 |',
    '| --- | --- | --- | --- |',
  ];

  for (const target of model.testTargets || []) {
    const ids = bySource.get(target.id) || [];
    if (!ids.length) {
      lines.push(`| ${target.id} | 없음 |  |  |`);
      continue;
    }
    for (const id of ids) {
      const testCase = cases.get(id);
      lines.push(
        `| ${target.id} | ${id} | ${testCase?.automation ?? ''} | ${testCase?.status ?? ''} |`,
      );
    }
  }

  lines.push('', '## 미연결', '');
  const missing = [...stats.uncoveredUrIds, ...stats.uncoveredSrIds];
  lines.push(missing.length ? missing.join(', ') : '없음');
  lines.push('');
  return lines.join('\n');
}
