import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { analyzeRepository, type Analysis, type DataStructure } from './analyze.ts';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const output = resolve(root, 'artifacts/static-analysis');
const mermaidIds = new Map<string, string>();

const analysis = analyzeRepository(root);
mkdirSync(output, { recursive: true });

writeJson('modules.json', analysis.modules);
writeJson('functions.json', analysis.functions);
writeJson('call-edges.json', analysis.callEdges);
writeJson('data-structures.json', analysis.dataStructures);
writeJson('type-dependencies.json', analysis.typeDependencies);
writeJson('module-variables.json', analysis.moduleVariables);
writeJson('function-type-edges.json', analysis.functionTypeEdges);
writeJson('state-access.json', analysis.stateAccess);
writeJson('module-dependencies.json', analysis.moduleDependencies);
writeJson('architecture-model.json', analysis.architectureModel);
writeFileSync(resolve(output, 'functions.csv'), functionsCsv(analysis), 'utf8');
writeFileSync(resolve(output, 'call-edges.csv'), callEdgesCsv(analysis), 'utf8');
writeFileSync(resolve(output, 'data-structures.csv'), structuresCsv(analysis), 'utf8');
writeFileSync(resolve(output, 'call-graph.mmd'), callMermaid(analysis), 'utf8');
writeFileSync(resolve(output, 'type-graph.mmd'), typeMermaid(analysis), 'utf8');
writeFileSync(resolve(output, 'summary.md'), summary(analysis), 'utf8');

const counts = summarize(analysis);
console.log(JSON.stringify(counts, null, 2));

function writeJson(name: string, value: unknown): void {
  writeFileSync(resolve(output, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function summarize(model: Analysis) {
  const kinds: Record<string, number> = {};
  for (const structure of model.dataStructures) {
    kinds[structure.kind] = (kinds[structure.kind] ?? 0) + 1;
  }

  const shapes: Record<string, number> = {};
  for (const structure of model.dataStructures) {
    if (structure.kind === 'type-alias' && structure.shape !== null) {
      shapes[structure.shape] = (shapes[structure.shape] ?? 0) + 1;
    }
  }

  const reads = model.stateAccess.reduce((sum, item) => sum + item.reads.length, 0);
  const writes = model.stateAccess.reduce((sum, item) => sum + item.writes.length, 0);
  const readModifyWrites = model.stateAccess.reduce(
    (sum, item) => sum + item.readModifyWrites.length,
    0,
  );
  const unknownEffects = model.stateAccess.reduce(
    (sum, item) => sum + item.unknownSideEffects.length,
    0,
  );
  const accesses = model.stateAccess.flatMap((item) => [
    ...item.reads,
    ...item.writes,
    ...item.readModifyWrites,
  ]);
  const partialAccess = accesses.filter((access) => access.certainty === 'partial').length;
  const unknownAccess = accesses.filter((access) => access.certainty === 'unknown').length;
  const typeRelations = [...model.typeDependencies, ...model.functionTypeEdges];
  const unresolvedTypes = typeRelations.filter((edge) => edge.resolution === 'unresolved').length;
  const externalTypes = typeRelations.filter((edge) => edge.resolution === 'external').length;
  const typeParameterEdges = typeRelations.filter(
    (edge) => edge.resolution === 'type-parameter',
  ).length;
  const incompleteStructures = model.dataStructures.filter(
    (structure) => structure.uninterpreted || !structure.structureComplete,
  ).length;

  return {
    files: model.files.length,
    functions: model.functions.length,
    dataStructures: model.dataStructures.length,
    kinds,
    shapes,
    callEdges: model.callEdges.length,
    resolvedCallEdges: model.callEdges.filter((edge) => edge.resolution === 'resolved').length,
    typeEdges: model.typeDependencies.length,
    functionTypeEdges: model.functionTypeEdges.length,
    reads,
    writes,
    readModifyWrites,
    unknownEffects,
    partialAccess,
    unknownAccess,
    unresolvedTypes,
    externalTypes,
    typeParameterEdges,
    externalCalls: model.callEdges.filter((edge) => edge.resolution === 'external').length,
    unknownCalls: model.callEdges.filter((edge) => edge.resolution === 'unknown').length,
    incompleteStructures,
  };
}

function summary(model: Analysis): string {
  const counts = summarize(model);
  const kindLines = Object.entries(counts.kinds)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([kind, count]) => `| ${kind} | ${count} |`)
    .join('\n');
  const shapeLines = Object.entries(counts.shapes)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([shape, count]) => `| ${shape} | ${count} |`)
    .join('\n');

  return `# Static architecture summary

Analyzed TypeScript sources under \`packages/game-core/src\` and \`apps/web-game/src\`. Test files are not included. Product code was not executed.

## Counts

| Item | Count |
| --- | ---: |
| Files | ${counts.files} |
| Functions | ${counts.functions} |
| Data structures | ${counts.dataStructures} |
| Call edges | ${counts.callEdges} |
| Resolved call edges | ${counts.resolvedCallEdges} |
| Type dependency edges | ${counts.typeEdges} |
| Function–type edges | ${counts.functionTypeEdges} |
| Direct reads | ${counts.reads} |
| Direct writes | ${counts.writes} |
| Direct read-modify-writes | ${counts.readModifyWrites} |
| Unknown side effects | ${counts.unknownEffects} |
| Partial state accesses | ${counts.partialAccess} |
| Unknown state accesses | ${counts.unknownAccess} |
| Unresolved type edges | ${counts.unresolvedTypes} |
| External type edges | ${counts.externalTypes} |
| Type-parameter edges | ${counts.typeParameterEdges} |
| External calls | ${counts.externalCalls} |
| Unknown calls | ${counts.unknownCalls} |
| Incomplete or uninterpreted structures | ${counts.incompleteStructures} |

## Data structure kinds

| Kind | Count |
| --- | ---: |
${kindLines}

Interface and enum declarations are collected when the source declares them. This tree declares neither. The fixture tests cover both.

## Type alias shapes

| Shape | Count |
| --- | ---: |
${shapeLines}

## How to read the output

Run \`pnpm analyze:architecture\` from the repository root. The command writes this directory.

- \`functions.json\`, \`call-edges.json\`, \`functions.csv\`, and \`call-edges.csv\` are the function and call graph.
- \`data-structures.json\` and \`data-structures.csv\` are the structure catalog.
- \`type-dependencies.json\` links structures. Union members are not expanded into a reconstructed object.
- \`function-type-edges.json\` links functions to types. These are type relations, not runtime reads or writes.
- \`state-access.json\` records direct reads, writes, and read-modify-writes. Indirect effects stay on the called function.
- \`module-variables.json\` lists module bindings. \`deepImmutable\` is false for objects even when the binding is const.
- \`architecture-model.json\` groups each module's functions, structures, variables, imports, and exports.
- \`call-graph.mmd\` and \`type-graph.mmd\` are Mermaid views. Large graphs keep the first 400 edges and say so in the file.

## Limits

The analysis uses the AST and TypeChecker only. It does not run the game.

A name is resolved through import aliases to a declaration position, so two types with the same name stay distinct. Recursive and circular types produce a direct edge and are not expanded forever.

Union fields are only the fields shared by every inline object member. Mapped, conditional, indexed, and other unreduced forms are marked uninterpreted.

State access is intra-procedural. A const alias of a local or module binding is followed. A dynamic index is partial. An unresolved call that receives an object is an unknown side effect, not a confirmed write. Array, map, and set mutations are recorded only when the receiver type is that collection. Function names alone do not prove a write.

Module \`const\` does not mean the inner object is immutable.
`;
}

function functionsCsv(model: Analysis): string {
  return csv([
    ['id', 'name', 'kind', 'file', 'exported', 'signatureOnly', 'line'],
    ...model.functions.map((item) => [
      item.id,
      item.name,
      item.kind,
      item.file,
      String(item.exported),
      String(item.signatureOnly),
      String(item.startLine),
    ]),
  ]);
}

function callEdgesCsv(model: Analysis): string {
  return csv([
    ['fromId', 'toId', 'toName', 'resolution', 'expression'],
    ...model.callEdges.map((edge) => [
      edge.fromId,
      edge.toId ?? '',
      edge.toName,
      edge.resolution,
      edge.expression,
    ]),
  ]);
}

function structuresCsv(model: Analysis): string {
  return csv([
    ['id', 'name', 'kind', 'shape', 'file', 'exported', 'structureComplete', 'uninterpreted'],
    ...model.dataStructures.map((structure: DataStructure) => [
      structure.id,
      structure.name,
      structure.kind,
      structure.shape ?? '',
      structure.file,
      String(structure.exported),
      String(structure.structureComplete),
      String(structure.uninterpreted),
    ]),
  ]);
}

function callMermaid(model: Analysis): string {
  const edges = model.callEdges.filter(
    (edge) => edge.resolution === 'resolved' && edge.toId !== null && edge.fromId !== edge.toId,
  );
  const crossFile = edges.filter((edge) => fileOf(edge.fromId) !== fileOf(edge.toId ?? ''));
  return mermaid('flowchart LR', crossFile.length > 0 ? crossFile : edges, (edge) => {
    const from = edge.fromId;
    const to = edge.toId ?? edge.toName;
    return `  ${mid(from)}["${label(from)}"] --> ${mid(to)}["${label(to)}"]`;
  });
}

function typeMermaid(model: Analysis): string {
  const edges = model.typeDependencies.filter(
    (edge) =>
      edge.toId !== null &&
      edge.resolution === 'resolved' &&
      (edge.relation === 'extends' ||
        edge.relation === 'implements' ||
        edge.relation === 'field-type'),
  );
  return mermaid('flowchart LR', edges, (edge) => {
    const to = edge.toId ?? edge.toName;
    return `  ${mid(edge.fromId)}["${label(edge.fromId)}"] -->|${edge.relation}| ${mid(to)}["${label(to)}"]`;
  });
}

function mermaid<T>(header: string, edges: T[], line: (edge: T) => string): string {
  mermaidIds.clear();
  const limited = edges.slice(0, 400);
  const note =
    edges.length > limited.length
      ? `\n%% Showing 400 of ${edges.length} edges. The JSON files contain the full graph.\n`
      : '\n';
  return `${header}${note}${limited.map(line).join('\n')}\n`;
}

function fileOf(id: string): string {
  const [, file = ''] = id.split(':');
  return file;
}

function label(id: string): string {
  const name = id.split(':').at(-1) ?? id;
  return name.replaceAll('"', "'").replaceAll('[', '(').replaceAll(']', ')');
}

function mid(id: string): string {
  const existing = mermaidIds.get(id);
  if (existing !== undefined) {
    return existing;
  }

  const next = `n${mermaidIds.size}`;
  mermaidIds.set(id, next);
  return next;
}

function csv(rows: string[][]): string {
  return `${rows.map((row) => row.map(cell).join(',')).join('\n')}\n`;
}

function cell(value: string): string {
  return `"${value.replaceAll('"', '""')}"`;
}
