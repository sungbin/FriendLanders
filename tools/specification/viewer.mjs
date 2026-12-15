import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { run } from './traceability.mjs';
import { readCatalog, enrich } from './requirements-map.mjs';

// Generate an offline viewer from the current Markdown, not a stale JSON file.
try {
  const root = resolve(process.argv[2] || 'specifications');
  const output = resolve(process.argv[3] || 'generated/traceability.html');
  const model = run(root, resolve(dirname(output), 'traceability.json'));
  if (model.stats.errors)
    throw new Error(
      'Specification validation failed; HTML not regenerated. Any previous HTML is stale.',
    );
  const template = readFileSync(new URL('./viewer-template.html', import.meta.url), 'utf8');
  const json = JSON.stringify(
    enrich(
      { ...model, nodes: model.nodes.filter((n) => n.type !== 'SR') },
      readCatalog(readFileSync(resolve(root, '01-domain-analysis/feature-catalog.md'), 'utf8')),
    ),
  )
    .replaceAll('<', '\\u003c')
    .replaceAll('\u2028', '\\u2028')
    .replaceAll('\u2029', '\\u2029');
  if (!template.includes('__TRACEABILITY_DATA__')) throw new Error('Missing data marker.');
  mkdirSync(dirname(output), { recursive: true });
  writeFileSync(
    output,
    template.replace('__TRACEABILITY_DATA__', () => json),
    'utf8',
  );
  console.log(`Viewer generated: ${output}`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
