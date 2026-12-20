import { mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { pathToFileURL } from 'node:url';
import assert from 'node:assert/strict';

// Exercise the generated offline map without modifying it or sharing a Chrome profile.
function exercise() {
  const q = (s) => document.querySelector(s);
  const click = (s) => {
    const el = q(s);
    if (!el) throw Error('Missing ' + s);
    el.click();
  };
  const verify = (value, label) => {
    if (!value) throw Error(label);
  };
  const summary = () =>
    Array.from(document.querySelectorAll('#metrics strong'), (el) => el.innerText);
  const filter = (id) => click('#progressFilters [data-filter="' + id + '"]');
  const rows = () => document.querySelectorAll('#progressList button').length;
  try {
    click('#showProgress');
    const active = summary();
    verify(
      q('#progressDesk').open && rows() === 13 && active[0] === '13 / 13',
      'active scope ' + active,
    );
    const count = (s) => Number(s.split(' / ')[0]);
    filter('missing');
    verify(rows() + count(active[2]) === 226 + 2, 'direct count');
    const missing = rows();
    filter('unproven');
    verify(rows() + count(active[3]) === 226 + 2, 'PASS count');
    filter('E');
    const implementation = rows();
    filter('F');
    const planning = rows();
    verify(implementation && planning, 'audit missing');
    filter('PASS');
    verify(rows() === count(active[1]), 'pass list');
    filter('NOT_RUN');
    verify(q('#progressList [data-case="CASE-FG14-SLEEP"]'), 'manual filter');
    click('#progressList [data-case="CASE-FG14-SLEEP"]');
    verify(
      q('#tcDesk').open && q('#tcBody').innerText.includes('CASE-FG14-SLEEP'),
      'case navigation',
    );
    click('#tcClose');
    click('#showProgress');
    filter('overview');
    click('[data-focus="FG-05"]');
    verify(q('#progressGroup').value === 'FG-05', 'focus');
    const change = (id, v) => {
      q(id).value = v;
      q(id).dispatchEvent(new Event('change'));
    };
    change('#progressScope', 'all');
    filter('overview');
    verify(
      rows() === 18 && document.querySelectorAll('#progressList .held').length === 6,
      'held groups',
    );
    const all = summary();
    verify(all[2].endsWith(' / 312'), 'all CORE');
    change('#progressScope', 'active');
    filter('missing');
    const first = q('#progressList [data-result]').dataset.result;
    click('#progressList [data-result]');
    verify(
      !q('#progressDesk').open && q('#inspector').innerText.includes(first),
      'requirement navigation ' + first,
    );
    document.body.textContent =
      'MAP_OK ' + JSON.stringify({ active, all, missing, implementation, planning });
  } catch (e) {
    document.body.textContent = 'MAP_ERROR ' + e.message;
  }
}
const dir = mkdtempSync(join(tmpdir(), 'friend-map-'));
try {
  const file = join(dir, 'check.html');
  const html = readFileSync('generated/requirements-map.html', 'utf8');
  writeFileSync(
    file,
    html.replace('</body>', () => '<script>(' + exercise.toString() + ')()</script></body>'),
  );
  const dom = execFileSync(
    process.env.CHROME_PATH ?? 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    [
      '--headless',
      '--disable-background-networking',
      '--user-data-dir=' + join(dir, 'profile'),
      '--dump-dom',
      pathToFileURL(file).href,
    ],
    {
      encoding: 'utf8',
      windowsHide: true,
      maxBuffer: 50000000,
      timeout: 60000,
      stdio: ['ignore', 'pipe', 'ignore'],
    },
  );
  const status = dom.match(/<body[^>]*>(MAP_[^<]+)/)?.[1] ?? 'Missing dashboard report';
  console.log(status);
  assert.ok(status.startsWith('MAP_OK '));
} finally {
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
