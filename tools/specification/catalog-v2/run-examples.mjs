import { cli } from './run.mjs';
import { root, load } from './validate.mjs';
import { fromSample } from './import-scene.mjs';
import assert from 'node:assert/strict';
import ts from 'typescript';
import { readFileSync } from 'node:fs';
process.chdir(root);
const d = load();
function tokens(file) {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    true,
    ts.LanguageVariant.Standard,
    readFileSync(file, 'utf8'),
  );
  const out = [];
  while (scanner.scan() !== ts.SyntaxKind.EndOfFileToken)
    if (scanner.getTokenText() !== ',') out.push(scanner.getTokenText());
  return out;
}
if (process.env.SAMPLE_SCENE)
  assert.deepEqual(
    fromSample(process.env.SAMPLE_SCENE),
    d.seeds.find((s) => s.world === null),
  );
if (process.env.SAMPLE_WORLD)
  assert.deepEqual(
    tokens(process.env.SAMPLE_WORLD),
    tokens(d.seeds.find((s) => s.world).world.module),
  );
await cli(['examples', ...process.argv.slice(2)]);
