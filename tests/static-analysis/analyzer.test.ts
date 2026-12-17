import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { Project, ModuleKind, ModuleResolutionKind, ScriptTarget } from 'ts-morph';
import { describe, expect, it } from 'vitest';

import {
  analyzeProject,
  type DataStructure,
  type StateAccessRecord,
} from '../../tools/static-analysis/analyze.ts';

const fixtures = join(dirname(fileURLToPath(import.meta.url)), 'fixtures');

function project() {
  const created = new Project({
    compilerOptions: {
      strict: true,
      target: ScriptTarget.ESNext,
      module: ModuleKind.ESNext,
      moduleResolution: ModuleResolutionKind.Bundler,
      noEmit: true,
    },
    skipAddingFilesFromTsConfig: true,
  });
  created.addSourceFilesAtPaths(join(fixtures, '*.ts'));
  return analyzeProject(created, fixtures);
}

function structure(structures: DataStructure[], file: string, name: string): DataStructure {
  const found = structures.find((item) => item.file.endsWith(file) && item.name === name);
  if (found === undefined) {
    throw new Error(`Missing structure ${file} ${name}`);
  }

  return found;
}

function access(records: StateAccessRecord[], name: string): StateAccessRecord {
  const found = records.find((item) => item.functionId.endsWith(`:${name}`));
  if (found === undefined) {
    throw new Error(`Missing state access ${name}`);
  }

  return found;
}

describe('static architecture fixtures', () => {
  const analysis = project();

  it('extracts interface fields, nested objects, and method signatures', () => {
    const resident = structure(analysis.dataStructures, 'types-a.ts', 'Resident');
    const home = resident.fields.find((field) => field.name === 'home');
    const id = resident.fields.find((field) => field.name === 'id');
    const name = resident.fields.find((field) => field.name === 'name');
    expect(id).toMatchObject({ readonly: true, optional: false });
    expect(name).toMatchObject({ optional: true });
    expect(home?.nestedStructureId).toBeTruthy();
    const nested = analysis.dataStructures.find((item) => item.id === home?.nestedStructureId);
    expect(nested?.fields.map((field) => field.name).sort()).toEqual(['x', 'y']);

    const worker = structure(analysis.dataStructures, 'types-a.ts', 'Worker');
    expect(worker.fields.find((field) => field.name === 'work')?.method).toBe('signature');
    const crew = structure(analysis.dataStructures, 'types-a.ts', 'Crew');
    const implementation = crew.fields.find((field) => field.name === 'work');
    expect(implementation?.method).toBe('implementation');
    expect(
      analysis.functions.find((item) => item.id === implementation?.methodId)?.signatureOnly,
    ).toBe(false);
  });

  it('classifies aliases without treating a union as a full object', () => {
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Id').shape).toBe('primitive-alias');
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Point').shape).toBe('object-type');
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Ids').shape).toBe('array-type');
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Pair').shape).toBe('tuple-type');
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Flag').shape).toBe('literal-type');
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Getter').shape).toBe('function-type');
    const box = structure(analysis.dataStructures, 'types-a.ts', 'Box');
    expect(box.shape).toBe('generic-type');
    expect(box.genericParameters).toEqual(['T']);
    expect(box.bodyShape).toBe('object-type');
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Flags').shape).toBe('mapped-type');
    expect(structure(analysis.dataStructures, 'types-a.ts', 'Flags').uninterpreted).toBe(true);
    expect(structure(analysis.dataStructures, 'types-a.ts', 'NameOf').uninterpreted).toBe(true);
    const common = structure(analysis.dataStructures, 'types-a.ts', 'Common');
    expect(common.fields.map((field) => field.name)).toEqual(['id']);
    expect(common.structureComplete).toBe(false);
    const labeled = structure(analysis.dataStructures, 'types-a.ts', 'Labeled');
    expect(labeled.structureComplete).toBe(false);
    expect(labeled.fields.map((field) => field.name)).toContain('label');
    expect(labeled.fields.map((field) => field.name)).not.toContain('x');
  });

  it('keeps inheritance, parameter properties, enums, and distinct same names', () => {
    const animal = structure(analysis.dataStructures, 'types-a.ts', 'Animal');
    const dog = structure(analysis.dataStructures, 'types-a.ts', 'Dog');
    const named = structure(analysis.dataStructures, 'types-a.ts', 'Named');
    expect(dog.extendsIds).toContain(animal.id);
    expect(dog.implementsIds).toContain(named.id);
    expect(animal.fields.find((field) => field.name === 'species')).toMatchObject({
      parameterProperty: true,
      readonly: true,
    });
    const phase = structure(analysis.dataStructures, 'types-a.ts', 'Phase');
    expect(phase.kind).toBe('enum');
    expect(phase.fields.map((field) => field.name).sort()).toEqual(['Rest', 'Work']);

    const residents = analysis.dataStructures.filter(
      (item) => item.kind === 'interface' && item.name === 'Resident',
    );
    expect(new Set(residents.map((item) => item.file)).size).toBe(2);
    const importedRename = analysis.functions.find(
      (item) => item.file.endsWith('types-b.ts') && item.name === 'rename',
    );
    const aliasEdge = analysis.functionTypeEdges.find(
      (edge) =>
        edge.functionId === importedRename?.id &&
        edge.detail === 'person' &&
        edge.relation === 'parameter-type',
    );
    expect(aliasEdge?.structureId).toBe(
      structure(analysis.dataStructures, 'types-a.ts', 'Resident').id,
    );
    expect(aliasEdge?.structureId).not.toBe(
      structure(analysis.dataStructures, 'types-b.ts', 'Resident').id,
    );
  });

  it('links a recursive type once and connects function types', () => {
    const tree = structure(analysis.dataStructures, 'types-a.ts', 'Tree');
    const self = analysis.typeDependencies.filter(
      (edge) => edge.fromId === tree.id && edge.toId === tree.id,
    );
    expect(self.length).toBeGreaterThan(0);
    expect(self.length).toBeLessThan(5);

    const rename = analysis.functions.find(
      (item) => item.file.endsWith('types-a.ts') && item.name === 'rename',
    );
    expect(rename?.parameters.map((parameter) => parameter.name)).toEqual(['person', 'next']);
    const parameterEdges = analysis.functionTypeEdges.filter(
      (edge) => edge.functionId === rename?.id && edge.relation === 'parameter-type',
    );
    expect(parameterEdges.some((edge) => edge.structureId === tree.id)).toBe(false);
    expect(
      parameterEdges.some(
        (edge) =>
          edge.structureId === structure(analysis.dataStructures, 'types-a.ts', 'Resident').id,
      ),
    ).toBe(true);
    expect(
      analysis.functionTypeEdges.some(
        (edge) => edge.functionId === rename?.id && edge.relation === 'return-type',
      ),
    ).toBe(true);
    expect(
      analysis.functionTypeEdges.some(
        (edge) =>
          edge.relation === 'constructor-call' &&
          edge.structureId === structure(analysis.dataStructures, 'types-a.ts', 'Dog').id,
      ),
    ).toBe(true);
    expect(
      analysis.functionTypeEdges.some(
        (edge) =>
          edge.relation === 'type-assertion' &&
          edge.structureId === structure(analysis.dataStructures, 'types-a.ts', 'Resident').id,
      ),
    ).toBe(true);
    expect(
      analysis.functionTypeEdges.some((edge) => edge.relation === 'function-type-reference'),
    ).toBe(true);
    expect(analysis.functionTypeEdges.some((edge) => edge.relation === 'local-variable-type')).toBe(
      true,
    );
    expect(
      analysis.dataStructures.some(
        (item) => item.kind === 'object-literal' && item.name === 'temp',
      ),
    ).toBe(false);
  });

  it('separates direct reads, writes, aliases, collections, and unknown effects', () => {
    expect(access(analysis.stateAccess, 'readStock').reads.map((item) => item.path)).toContain(
      'stock.wood',
    );
    expect(access(analysis.stateAccess, 'writeStock').writes).toContainEqual({
      path: 'stock.wood',
      certainty: 'resolved',
    });
    const bump = access(analysis.stateAccess, 'bump');
    expect(bump.readModifyWrites.map((item) => item.path).sort()).toEqual([
      'counter',
      'items',
      'lookup',
    ]);
    expect(access(analysis.stateAccess, 'throughAlias').writes).toContainEqual({
      path: 'stock.wood',
      certainty: 'resolved',
    });
    const dynamic = access(analysis.stateAccess, 'dynamic');
    expect(dynamic.writes[0]?.path).toContain('[index]');
    expect(dynamic.writes[0]?.certainty).toBe('partial');
    const unknown = access(analysis.stateAccess, 'unknownCall');
    expect(unknown.unknownSideEffects.length).toBeGreaterThan(0);
    expect(
      unknown.writes.some((item) => item.certainty === 'resolved' && item.path.includes('box')),
    ).toBe(false);
    const indirect = access(analysis.stateAccess, 'indirect');
    expect(indirect.writes.map((item) => item.path)).not.toContain('person.name');
    expect(indirect.indirectCalls.length).toBeGreaterThan(0);

    const stock = analysis.moduleVariables.find((item) => item.name === 'stock');
    expect(stock?.keyword).toBe('const');
    expect(stock?.deepImmutable).toBe(false);
    expect(stock?.referencingFunctionIds.some((id) => id.endsWith(':readStock'))).toBe(true);
    const frozen = analysis.moduleVariables.find((item) => item.name === 'frozenNote');
    expect(frozen?.deepImmutable).toBe(false);
  });
});
