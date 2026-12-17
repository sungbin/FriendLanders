import { relative, resolve } from 'node:path';

import {
  Node,
  Project,
  SyntaxKind,
  type CallExpression,
  type Expression,
  type FunctionDeclaration,
  type Node as MorphNode,
  type SourceFile,
  type Symbol,
  type TypeNode,
} from 'ts-morph';

export type Certainty = 'resolved' | 'partial' | 'unknown';

export type TypeResolution = 'resolved' | 'unresolved' | 'external' | 'type-parameter';

export type DeclarationKind =
  | 'interface'
  | 'type-alias'
  | 'class'
  | 'enum'
  | 'module-variable'
  | 'object-literal'
  | 'object-type-literal';

export type TypeAliasShape =
  | 'primitive-alias'
  | 'object-type'
  | 'union-type'
  | 'intersection-type'
  | 'array-type'
  | 'tuple-type'
  | 'literal-type'
  | 'function-type'
  | 'generic-type'
  | 'mapped-type'
  | 'conditional-type'
  | 'uninterpreted';

export type TypeRelation =
  | 'type-reference'
  | 'field-type'
  | 'extends'
  | 'implements'
  | 'generic-argument'
  | 'union-member'
  | 'intersection-member';

export type FunctionTypeRelation =
  | 'parameter-type'
  | 'return-type'
  | 'local-variable-type'
  | 'constructor-call'
  | 'type-assertion'
  | 'function-type-reference';

export type FieldRecord = {
  name: string;
  declaredType: string;
  inferredType: string;
  optional: boolean;
  readonly: boolean;
  static: boolean;
  parameterProperty: boolean;
  method: 'none' | 'signature' | 'implementation';
  methodId: string | null;
  nestedStructureId: string | null;
};

export type DataStructure = {
  id: string;
  name: string;
  kind: DeclarationKind;
  file: string;
  modulePath: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  parentId: string | null;
  scope: string;
  exported: boolean;
  genericParameters: string[];
  fields: FieldRecord[];
  extendsIds: string[];
  implementsIds: string[];
  methodIds: string[];
  typeText: string;
  shape: TypeAliasShape | null;
  bodyShape: TypeAliasShape | null;
  generic: boolean;
  uninterpreted: boolean;
  structureComplete: boolean;
  notes: string[];
};

export type FunctionRecord = {
  id: string;
  name: string;
  kind: 'function' | 'method' | 'constructor' | 'getter' | 'setter' | 'arrow';
  file: string;
  modulePath: string;
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
  parentId: string | null;
  scope: string;
  exported: boolean;
  static: boolean;
  signatureOnly: boolean;
  parameters: {
    name: string;
    declaredType: string;
    inferredType: string;
    optional: boolean;
  }[];
  declaredReturnType: string;
  inferredReturnType: string;
};

export type ModuleVariable = {
  id: string;
  structureId: string;
  name: string;
  file: string;
  modulePath: string;
  keyword: 'const' | 'let' | 'var';
  declaredType: string;
  inferredType: string;
  initializerText: string;
  initializerTruncated: boolean;
  exported: boolean;
  bindingMutable: boolean;
  valueMutable: boolean;
  deepImmutable: boolean;
  referencingFunctionIds: string[];
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
};

export type CallEdge = {
  fromId: string;
  toId: string | null;
  toName: string;
  resolution: 'resolved' | 'external' | 'unknown';
  expression: string;
};

export type TypeDependency = {
  fromId: string;
  toId: string | null;
  toName: string;
  relation: TypeRelation;
  resolution: TypeResolution;
  file: string;
  line: number;
};

export type FunctionTypeEdge = {
  functionId: string;
  structureId: string | null;
  relation: FunctionTypeRelation;
  typeText: string;
  resolution: TypeResolution;
  detail: string;
};

export type StateUse = {
  path: string;
  certainty: Certainty;
};

export type UnknownEffect = {
  expression: string;
  reason: string;
  certainty: 'unknown' | 'partial';
};

export type StateAccessRecord = {
  functionId: string;
  reads: StateUse[];
  writes: StateUse[];
  readModifyWrites: StateUse[];
  unknownSideEffects: UnknownEffect[];
  indirectCalls: { calleeId: string; expression: string }[];
};

export type ModuleDependency = {
  fromFile: string;
  specifier: string;
  resolvedFile: string | null;
  external: boolean;
};

export type ModuleRecord = {
  file: string;
  modulePath: string;
  functionIds: string[];
  dataStructureIds: string[];
  moduleVariableIds: string[];
  imports: ModuleDependency[];
  exports: string[];
};

export type ArchitectureModel = {
  modules: {
    file: string;
    functionIds: string[];
    dataStructureIds: string[];
    moduleVariableIds: string[];
    imports: ModuleDependency[];
    exports: string[];
  }[];
  functions: {
    id: string;
    directFunctionCallIds: string[];
    parameterTypeIds: string[];
    returnTypeIds: string[];
    directReads: StateUse[];
    directWrites: StateUse[];
    directReadModifyWrites: StateUse[];
  }[];
  dataStructures: {
    id: string;
    fieldNames: string[];
    typeDependencyIds: string[];
    referencingFunctionIds: string[];
  }[];
};

export type Analysis = {
  files: string[];
  modules: ModuleRecord[];
  functions: FunctionRecord[];
  callEdges: CallEdge[];
  dataStructures: DataStructure[];
  typeDependencies: TypeDependency[];
  moduleVariables: ModuleVariable[];
  functionTypeEdges: FunctionTypeEdge[];
  stateAccess: StateAccessRecord[];
  moduleDependencies: ModuleDependency[];
  architectureModel: ArchitectureModel;
};

const PRIMITIVE_KINDS = new Set<SyntaxKind>([
  SyntaxKind.StringKeyword,
  SyntaxKind.NumberKeyword,
  SyntaxKind.BooleanKeyword,
  SyntaxKind.BigIntKeyword,
  SyntaxKind.SymbolKeyword,
  SyntaxKind.UndefinedKeyword,
  SyntaxKind.NullKeyword,
]);

const ARRAY_MUTATORS = new Set([
  'push',
  'pop',
  'shift',
  'unshift',
  'splice',
  'sort',
  'reverse',
  'fill',
  'copyWithin',
]);
const MAP_MUTATORS = new Set(['set', 'delete', 'clear']);
const SET_MUTATORS = new Set(['add', 'delete', 'clear']);

type Binding = { path: string; certainty: Certainty };

type ShapeInfo = {
  shape: TypeAliasShape;
  bodyShape: TypeAliasShape | null;
  generic: boolean;
  uninterpreted: boolean;
  structureComplete: boolean;
  notes: string[];
};

export function analyzeRepository(root: string): Analysis {
  const repo = resolve(root);
  const core = new Project({
    tsConfigFilePath: resolve(repo, 'packages/game-core/tsconfig.json'),
    skipFileDependencyResolution: false,
  });
  const web = new Project({
    tsConfigFilePath: resolve(repo, 'apps/web-game/tsconfig.json'),
    skipFileDependencyResolution: false,
  });

  return analyzeProjects([core, web], {
    root: repo,
    scope: (file) => inRepositoryScope(file.getFilePath(), repo),
  });
}

export function analyzeProject(project: Project, root: string): Analysis {
  return analyzeProjects([project], {
    root,
    scope: (file) => !file.isDeclarationFile() && !file.getFilePath().includes('node_modules'),
  });
}

export function analyzeProjects(
  projects: Project[],
  options: { root: string; scope: (file: SourceFile) => boolean },
): Analysis {
  const analyzer = new ArchitectureAnalyzer(options.root, uniqueFiles(projects, options.scope));
  return analyzer.analyze();
}

function inRepositoryScope(filePath: string, root: string): boolean {
  const rel = toPosix(relative(root, filePath));
  if (rel.startsWith('..') || rel.includes('node_modules/')) {
    return false;
  }

  const included =
    rel.startsWith('packages/game-core/src/') || rel.startsWith('apps/web-game/src/');
  if (!included || rel.endsWith('.d.ts') || rel.endsWith('.test.ts')) {
    return false;
  }

  return true;
}

function uniqueFiles(projects: Project[], scope: (file: SourceFile) => boolean): SourceFile[] {
  const seen = new Set<string>();
  const files: SourceFile[] = [];

  for (const project of projects) {
    for (const file of project.getSourceFiles()) {
      const key = toPosix(file.getFilePath());
      if (seen.has(key) || file.isDeclarationFile() || !scope(file)) {
        continue;
      }

      seen.add(key);
      files.push(file);
    }
  }

  return files;
}

class ArchitectureAnalyzer {
  private readonly structures: DataStructure[] = [];
  private readonly functions: FunctionRecord[] = [];
  private readonly moduleVariables: ModuleVariable[] = [];
  private readonly callEdges: CallEdge[] = [];
  private readonly typeEdges: TypeDependency[] = [];
  private readonly functionTypeEdges: FunctionTypeEdge[] = [];
  private readonly stateAccess: StateAccessRecord[] = [];
  private readonly modules: ModuleRecord[] = [];
  private readonly structureAt = new Map<string, string>();
  private readonly structureNodes = new Map<string, MorphNode>();
  private readonly functionAt = new Map<string, string>();
  private readonly functionNodes = new Map<string, FunctionLike>();
  private readonly variableAt = new Map<string, ModuleVariable>();
  private readonly seenTypeEdges = new Set<string>();
  private readonly seenFunctionTypeEdges = new Set<string>();
  private readonly root: string;
  private readonly files: SourceFile[];

  constructor(root: string, files: SourceFile[]) {
    this.root = root;
    this.files = files;
  }

  analyze(): Analysis {
    for (const file of this.files) {
      this.collectModule(file);
    }

    for (const structure of this.structures) {
      const node = this.structureNodes.get(structure.id);
      if (node !== undefined) {
        this.relateStructure(structure, node);
      }
    }

    for (const record of this.functions) {
      const node = this.functionNodes.get(record.id);
      if (node === undefined) {
        continue;
      }

      this.relateFunction(record, node);
      if (!record.signatureOnly) {
        this.collectCalls(record, node);
        this.collectState(record, node);
      }
    }

    this.linkReferences();

    return {
      files: this.files.map((file) => this.rel(file)).sort(),
      modules: [...this.modules].sort((a, b) => a.file.localeCompare(b.file)),
      functions: [...this.functions].sort((a, b) => a.id.localeCompare(b.id)),
      callEdges: this.callEdges,
      dataStructures: [...this.structures].sort((a, b) => a.id.localeCompare(b.id)),
      typeDependencies: this.typeEdges,
      moduleVariables: [...this.moduleVariables].sort((a, b) => a.id.localeCompare(b.id)),
      functionTypeEdges: this.functionTypeEdges,
      stateAccess: this.stateAccess,
      moduleDependencies: this.modules.flatMap((module) => module.imports),
      architectureModel: this.architectureModel(),
    };
  }

  private collectModule(file: SourceFile): void {
    const filePath = this.rel(file);
    const moduleVariables = file
      .getVariableStatements()
      .filter((statement) => Node.isSourceFile(statement.getParent()))
      .flatMap((statement) => statement.getDeclarations());

    for (const declaration of file.getInterfaces()) {
      this.addStructureTree(declaration);
    }

    for (const declaration of file.getTypeAliases()) {
      this.addStructureTree(declaration);
    }

    for (const declaration of file.getClasses()) {
      this.addStructureTree(declaration);
    }

    for (const declaration of file.getEnums()) {
      this.addStructureTree(declaration);
    }

    for (const declaration of moduleVariables) {
      this.addModuleVariable(declaration);
    }

    this.collectFunctions(file);

    const dependencies = file.getImportDeclarations().map((declaration) => {
      const resolved = declaration.getModuleSpecifierSourceFile();
      const resolvedFile =
        resolved !== undefined && !resolved.isDeclarationFile() ? this.rel(resolved) : null;
      return {
        fromFile: filePath,
        specifier: declaration.getModuleSpecifierValue(),
        resolvedFile,
        external: resolvedFile === null || resolvedFile.includes('node_modules'),
      };
    });

    this.modules.push({
      file: filePath,
      modulePath: filePath,
      functionIds: [],
      dataStructureIds: [],
      moduleVariableIds: moduleVariables.map((declaration) => this.location(declaration)),
      imports: dependencies,
      exports: file
        .getExportSymbols()
        .map((symbol) => symbol.getName())
        .sort(),
    });
  }

  private addStructureTree(node: MorphNode): void {
    if (
      Node.isInterfaceDeclaration(node) ||
      Node.isTypeAliasDeclaration(node) ||
      Node.isClassDeclaration(node) ||
      Node.isEnumDeclaration(node)
    ) {
      this.addNamedStructure(node);
    }
  }

  private addNamedStructure(
    node:
      | import('ts-morph').InterfaceDeclaration
      | import('ts-morph').TypeAliasDeclaration
      | import('ts-morph').ClassDeclaration
      | import('ts-morph').EnumDeclaration,
  ): void {
    const name = node.getName() ?? '(anonymous)';
    const kind: DeclarationKind = Node.isInterfaceDeclaration(node)
      ? 'interface'
      : Node.isTypeAliasDeclaration(node)
        ? 'type-alias'
        : Node.isClassDeclaration(node)
          ? 'class'
          : 'enum';
    const genericParameters = typeParameterNames(node);
    const shape = Node.isTypeAliasDeclaration(node)
      ? classifyTypeAlias(node.getTypeNode(), genericParameters.length > 0)
      : null;
    const fields = this.fieldsOf(node, name);
    const notes = [...(shape?.notes ?? [])];
    let structureComplete = shape?.structureComplete ?? !hasIndexSignature(node);
    const uninterpreted = shape?.uninterpreted ?? false;

    if (shape?.shape === 'union-type' && Node.isTypeAliasDeclaration(node)) {
      const extracted = commonUnionFields(node.getTypeNode());
      fields.push(...extracted.fields.map((field) => this.finishField(field)));
      notes.push(...extracted.notes);
      structureComplete = false;
    }

    if (hasIndexSignature(node)) {
      notes.push('An index signature is present, so the named fields are not the whole value.');
      structureComplete = false;
    }

    const record = this.makeStructure({
      node,
      name,
      kind,
      parentId: this.parentDeclarationId(node),
      genericParameters,
      fields,
      typeText: Node.isTypeAliasDeclaration(node) ? node.getTypeNode().getText() : name,
      shape: shape?.shape ?? null,
      bodyShape: shape?.bodyShape ?? null,
      generic: genericParameters.length > 0,
      uninterpreted,
      structureComplete,
      notes,
      methodIds: fields.flatMap((field) => (field.methodId === null ? [] : [field.methodId])),
    });

    if (Node.isTypeAliasDeclaration(node) && shape?.shape === 'union-type') {
      record.structureComplete = false;
    }
  }

  private addModuleVariable(declaration: import('ts-morph').VariableDeclaration): void {
    const name = declaration.getName();
    const keyword = variableKeyword(declaration);
    const initializer = declaration.getInitializer();
    const declaredType = declaration.getTypeNode()?.getText() ?? '';
    const inferredType = safeTypeText(declaration);
    const fields: FieldRecord[] = [];
    const notes: string[] = [];
    let structureComplete = true;

    if (initializer !== undefined && Node.isObjectLiteralExpression(initializer)) {
      const extracted = this.objectLiteralFields(
        initializer,
        name,
        identifier('ds', declaration.getSourceFile(), this.root, declaration, name),
      );
      fields.push(...extracted.fields);
      notes.push(...extracted.notes);
      structureComplete = extracted.complete;
    } else if (initializer !== undefined && Node.isArrayLiteralExpression(initializer)) {
      notes.push('Array elements were not turned into data structures.');
      structureComplete = false;
    } else if (
      declaration.getTypeNode() !== undefined &&
      Node.isTypeLiteral(declaration.getTypeNode())
    ) {
      const typeNode = declaration.getTypeNode();
      if (typeNode !== undefined && Node.isTypeLiteral(typeNode)) {
        fields.push(
          ...this.typeLiteralFields(
            typeNode,
            name,
            identifier('ds', declaration.getSourceFile(), this.root, declaration, name),
          ),
        );
      }
    }

    const primitive = isPrimitiveText(inferredType);
    const record = this.makeStructure({
      node: declaration,
      name,
      kind: 'module-variable',
      parentId: null,
      genericParameters: [],
      fields,
      typeText: declaredType || inferredType,
      shape: null,
      bodyShape: null,
      generic: false,
      uninterpreted: false,
      structureComplete,
      notes,
      methodIds: fields.flatMap((field) => (field.methodId === null ? [] : [field.methodId])),
    });

    const initializerText = initializer?.getText() ?? '';
    const variable: ModuleVariable = {
      id: `var:${record.id}`,
      structureId: record.id,
      name,
      file: record.file,
      modulePath: record.modulePath,
      keyword,
      declaredType,
      inferredType,
      initializerText: initializerText.slice(0, 240),
      initializerTruncated: initializerText.length > 240,
      exported: record.exported,
      bindingMutable: keyword !== 'const',
      valueMutable: !primitive,
      deepImmutable: false,
      referencingFunctionIds: [],
      startLine: record.startLine,
      startColumn: record.startColumn,
      endLine: record.endLine,
      endColumn: record.endColumn,
    };
    this.moduleVariables.push(variable);
    this.variableAt.set(this.location(declaration), variable);
    if (!primitive) {
      record.notes.push(
        'A const binding does not make the inner object immutable. deepImmutable stays false.',
      );
    }
  }

  private fieldsOf(
    node:
      | import('ts-morph').InterfaceDeclaration
      | import('ts-morph').TypeAliasDeclaration
      | import('ts-morph').ClassDeclaration
      | import('ts-morph').EnumDeclaration,
    parentName: string,
  ): FieldRecord[] {
    const ownerId = identifier('ds', node.getSourceFile(), this.root, node, parentName);

    if (Node.isEnumDeclaration(node)) {
      return node.getMembers().map((member) =>
        this.finishField({
          name: member.getName(),
          declaredType: parentName,
          inferredType: String(member.getValue() ?? ''),
          optional: false,
          readonly: true,
          static: false,
          parameterProperty: false,
          method: 'none',
          methodId: null,
          nestedStructureId: null,
        }),
      );
    }

    if (Node.isTypeAliasDeclaration(node)) {
      const typeNode = unwrapType(node.getTypeNode());
      if (typeNode !== undefined && Node.isTypeLiteral(typeNode)) {
        return this.typeLiteralFields(typeNode, parentName, ownerId);
      }

      if (typeNode !== undefined && Node.isIntersectionTypeNode(typeNode)) {
        return typeNode
          .getTypeNodes()
          .filter((member) => Node.isTypeLiteral(unwrapType(member) ?? member))
          .flatMap((member) => {
            const literal = unwrapType(member);
            return literal !== undefined && Node.isTypeLiteral(literal)
              ? this.typeLiteralFields(literal, parentName, ownerId)
              : [];
          });
      }

      return [];
    }

    const fields: FieldRecord[] = [];
    const parameterNames = new Set<string>();

    if (Node.isClassDeclaration(node)) {
      for (const constructor of node.getConstructors()) {
        for (const parameter of constructor.getParameters()) {
          if (!parameter.isParameterProperty()) {
            continue;
          }

          parameterNames.add(parameter.getName());
          fields.push(
            this.finishField({
              name: parameter.getName(),
              declaredType: parameter.getTypeNode()?.getText() ?? '',
              inferredType: safeTypeText(parameter),
              optional: parameter.hasQuestionToken(),
              readonly: parameter.isReadonly(),
              static: false,
              parameterProperty: true,
              method: 'none',
              methodId: null,
              nestedStructureId: this.nestedTypeLiteral(
                parameter.getTypeNode(),
                `${parentName}.${parameter.getName()}`,
                ownerId,
              ),
            }),
          );
        }
      }

      for (const property of node.getProperties()) {
        if (parameterNames.has(property.getName())) {
          continue;
        }

        fields.push(this.propertyField(property, parentName, ownerId));
      }

      for (const method of node.getMethods()) {
        fields.push(this.methodField(method, false));
      }

      return fields;
    }

    for (const property of node.getProperties()) {
      fields.push(this.propertyField(property, parentName, ownerId));
    }

    for (const method of node.getMethods()) {
      fields.push(this.methodField(method, true));
    }

    return fields;
  }

  private propertyField(
    property: import('ts-morph').PropertySignature | import('ts-morph').PropertyDeclaration,
    parentName: string,
    parentLocation: string,
  ): FieldRecord {
    const typeNode = property.getTypeNode();
    return this.finishField({
      name: property.getName(),
      declaredType: typeNode?.getText() ?? '',
      inferredType: safeTypeText(property),
      optional: property.hasQuestionToken(),
      readonly: property.isReadonly(),
      static: Node.isPropertyDeclaration(property) ? property.isStatic() : false,
      parameterProperty: false,
      method: 'none',
      methodId: null,
      nestedStructureId: this.nestedTypeLiteral(
        typeNode,
        `${parentName}.${property.getName()}`,
        parentLocation,
      ),
    });
  }

  private methodField(
    method: import('ts-morph').MethodDeclaration | import('ts-morph').MethodSignature,
    signature: boolean,
  ): FieldRecord {
    const methodId = this.functionIdentifier(method, method.getName());
    return this.finishField({
      name: method.getName(),
      declaredType:
        'getReturnTypeNode' in method && typeof method.getReturnTypeNode === 'function'
          ? (method.getReturnTypeNode()?.getText() ?? '')
          : safeTypeText(method),
      inferredType: safeTypeText(method),
      optional: method.hasQuestionToken(),
      readonly: false,
      static: Node.isMethodDeclaration(method) ? method.isStatic() : false,
      parameterProperty: false,
      method: signature ? 'signature' : 'implementation',
      methodId,
      nestedStructureId: null,
    });
  }

  private typeLiteralFields(
    node: import('ts-morph').TypeLiteralNode,
    parentName: string,
    ownerId: string,
  ): FieldRecord[] {
    const fields: FieldRecord[] = [];

    for (const member of node.getMembers()) {
      if (Node.isPropertySignature(member)) {
        fields.push(this.propertyField(member, parentName, ownerId));
      } else if (Node.isMethodSignature(member)) {
        fields.push(this.methodField(member, true));
      } else if (Node.isIndexSignatureDeclaration(member)) {
        fields.push(
          this.finishField({
            name: '[index]',
            declaredType: member.getTypeNode()?.getText() ?? '',
            inferredType: safeTypeText(member),
            optional: false,
            readonly: member.isReadonly(),
            static: false,
            parameterProperty: false,
            method: 'none',
            methodId: null,
            nestedStructureId: null,
          }),
        );
      }
    }

    return fields;
  }

  private objectLiteralFields(
    literal: import('ts-morph').ObjectLiteralExpression,
    parentName: string,
    parentLocation: string,
  ): { fields: FieldRecord[]; notes: string[]; complete: boolean } {
    const fields: FieldRecord[] = [];
    const notes: string[] = [];
    let complete = true;

    for (const property of literal.getProperties()) {
      if (Node.isSpreadAssignment(property)) {
        notes.push('A spread property was not expanded.');
        complete = false;
        continue;
      }

      if (Node.isShorthandPropertyAssignment(property)) {
        fields.push(
          this.finishField({
            name: property.getName(),
            declaredType: '',
            inferredType: safeTypeText(property),
            optional: false,
            readonly: false,
            static: false,
            parameterProperty: false,
            method: 'none',
            methodId: null,
            nestedStructureId: null,
          }),
        );
        continue;
      }

      if (!Node.isPropertyAssignment(property) && !Node.isMethodDeclaration(property)) {
        notes.push('A property initializer was not interpreted.');
        complete = false;
        continue;
      }

      const propertyName = property.getName();
      const initializer = Node.isPropertyAssignment(property)
        ? property.getInitializer()
        : undefined;
      let nestedStructureId: string | null = null;
      if (initializer !== undefined && Node.isObjectLiteralExpression(initializer)) {
        nestedStructureId = this.makeStructure({
          node: initializer,
          name: `${parentName}.${propertyName}`,
          kind: 'object-literal',
          parentId: parentLocation,
          genericParameters: [],
          fields: [],
          typeText: initializer.getText().slice(0, 240),
          shape: 'object-type',
          bodyShape: null,
          generic: false,
          uninterpreted: false,
          structureComplete: true,
          notes: [],
          methodIds: [],
        }).id;
        const nested = this.objectLiteralFields(
          initializer,
          `${parentName}.${propertyName}`,
          nestedStructureId,
        );
        const nestedRecord = this.structures.find((item) => item.id === nestedStructureId);
        if (nestedRecord !== undefined) {
          nestedRecord.fields = nested.fields;
          nestedRecord.notes.push(...nested.notes);
          nestedRecord.structureComplete = nested.complete;
        }
      }

      fields.push(
        this.finishField({
          name: propertyName,
          declaredType: '',
          inferredType: safeTypeText(property),
          optional: false,
          readonly: false,
          static: false,
          parameterProperty: false,
          method: Node.isMethodDeclaration(property) ? 'implementation' : 'none',
          methodId: Node.isMethodDeclaration(property)
            ? this.functionIdentifier(property, propertyName)
            : null,
          nestedStructureId,
        }),
      );
    }

    return { fields, notes, complete };
  }

  private nestedTypeLiteral(
    typeNode: TypeNode | undefined,
    name: string,
    parentLocation: string,
  ): string | null {
    const unwrapped = unwrapType(typeNode);
    if (unwrapped === undefined || !Node.isTypeLiteral(unwrapped)) {
      return null;
    }

    const created = this.makeStructure({
      node: unwrapped,
      name,
      kind: 'object-type-literal',
      parentId: parentLocation,
      genericParameters: [],
      fields: this.typeLiteralFields(
        unwrapped,
        name,
        identifier('ds', unwrapped.getSourceFile(), this.root, unwrapped, name),
      ),
      typeText: unwrapped.getText(),
      shape: 'object-type',
      bodyShape: null,
      generic: false,
      uninterpreted: false,
      structureComplete: true,
      notes: [],
      methodIds: [],
    });
    return created.id;
  }

  private makeStructure(input: {
    node: MorphNode;
    name: string;
    kind: DeclarationKind;
    parentId: string | null;
    genericParameters: string[];
    fields: FieldRecord[];
    typeText: string;
    shape: TypeAliasShape | null;
    bodyShape: TypeAliasShape | null;
    generic: boolean;
    uninterpreted: boolean;
    structureComplete: boolean;
    notes: string[];
    methodIds: string[];
  }): DataStructure {
    const file = input.node.getSourceFile();
    const span = spanOf(input.node);
    const record: DataStructure = {
      id: identifier('ds', file, this.root, input.node, input.name),
      name: input.name,
      kind: input.kind,
      file: this.rel(file),
      modulePath: this.rel(file),
      ...span,
      parentId: input.parentId,
      scope: input.parentId ?? 'module',
      exported: nodeExported(input.node),
      genericParameters: input.genericParameters,
      fields: input.fields,
      extendsIds: [],
      implementsIds: [],
      methodIds: input.methodIds,
      typeText: clip(input.typeText, 1000),
      shape: input.shape,
      bodyShape: input.bodyShape,
      generic: input.generic,
      uninterpreted: input.uninterpreted,
      structureComplete: input.structureComplete,
      notes: input.notes,
    };
    this.structures.push(record);
    this.structureAt.set(this.location(input.node), record.id);
    this.structureNodes.set(record.id, input.node);
    return record;
  }

  private finishField(field: FieldRecord): FieldRecord {
    return {
      ...field,
      declaredType: clip(field.declaredType, 500),
      inferredType: clip(field.inferredType, 500),
    };
  }

  private collectFunctions(file: SourceFile): void {
    file.forEachDescendant((node) => {
      if (Node.isFunctionDeclaration(node)) {
        this.addFunction(
          node,
          node.getName() ?? '(anonymous)',
          'function',
          node.getBody() === undefined,
        );
        return;
      }

      if (Node.isMethodDeclaration(node)) {
        this.addFunction(node, node.getName(), 'method', false);
        return;
      }

      if (Node.isConstructorDeclaration(node)) {
        this.addFunction(node, 'constructor', 'constructor', node.getBody() === undefined);
        return;
      }

      if (Node.isGetAccessorDeclaration(node)) {
        this.addFunction(node, node.getName(), 'getter', false);
        return;
      }

      if (Node.isSetAccessorDeclaration(node)) {
        this.addFunction(node, node.getName(), 'setter', false);
        return;
      }

      if (Node.isMethodSignature(node)) {
        this.addFunction(node, node.getName(), 'method', true);
        return;
      }

      if (Node.isVariableDeclaration(node)) {
        const initializer = node.getInitializer();
        if (
          initializer !== undefined &&
          (Node.isArrowFunction(initializer) || Node.isFunctionExpression(initializer))
        ) {
          this.addFunction(initializer, node.getName(), 'arrow', false);
          this.functionAt.set(
            this.location(node),
            this.functionIdentifier(initializer, node.getName()),
          );
        }
      }
    });
  }

  private addFunction(
    node: MorphNode,
    name: string,
    kind: FunctionRecord['kind'],
    signatureOnly: boolean,
  ): void {
    if (!isFunctionLike(node) && !Node.isMethodSignature(node)) {
      return;
    }

    const file = node.getSourceFile();
    const parameters = node.getParameters().map((parameter) => ({
      name: parameter.getName(),
      declaredType: parameter.getTypeNode()?.getText() ?? '',
      inferredType: clip(safeTypeText(parameter), 500),
      optional: parameter.hasQuestionToken(),
    }));
    const record: FunctionRecord = {
      id: this.functionIdentifier(node, name),
      name,
      kind,
      file: this.rel(file),
      modulePath: this.rel(file),
      ...spanOf(node),
      parentId: this.parentDeclarationId(node),
      scope: this.parentDeclarationId(node) ?? 'module',
      exported: nodeExported(node),
      static: 'isStatic' in node && typeof node.isStatic === 'function' ? node.isStatic() : false,
      signatureOnly,
      parameters,
      declaredReturnType:
        'getReturnTypeNode' in node && typeof node.getReturnTypeNode === 'function'
          ? (node.getReturnTypeNode()?.getText() ?? '')
          : '',
      inferredReturnType: clip(safeReturnText(node), 500),
    };
    this.functions.push(record);
    this.functionAt.set(this.location(node), record.id);
    if (isFunctionLike(node)) {
      this.functionNodes.set(record.id, node);
    }
  }

  private parentDeclarationId(node: MorphNode): string | null {
    const parent = node.getFirstAncestor(
      (ancestor) =>
        Node.isClassDeclaration(ancestor) ||
        Node.isInterfaceDeclaration(ancestor) ||
        Node.isEnumDeclaration(ancestor),
    );
    if (
      parent === undefined ||
      (!Node.isClassDeclaration(parent) &&
        !Node.isInterfaceDeclaration(parent) &&
        !Node.isEnumDeclaration(parent))
    ) {
      return null;
    }

    return identifier(
      'ds',
      parent.getSourceFile(),
      this.root,
      parent,
      parent.getName() ?? '(anonymous)',
    );
  }

  private relateStructure(structure: DataStructure, node: MorphNode): void {
    if (Node.isInterfaceDeclaration(node)) {
      for (const clause of node.getExtends()) {
        this.heritage(structure, clause, 'extends');
      }
    }

    if (Node.isClassDeclaration(node)) {
      const extended = node.getExtends();
      if (extended !== undefined) {
        this.heritage(structure, extended, 'extends');
      }

      for (const clause of node.getImplements()) {
        this.heritage(structure, clause, 'implements');
      }
    }

    if (Node.isTypeAliasDeclaration(node)) {
      this.walkType(node.getTypeNode(), 'type-reference', structure.id);
    }

    if (Node.isInterfaceDeclaration(node) || Node.isClassDeclaration(node)) {
      for (const field of structure.fields) {
        const property = Node.isInterfaceDeclaration(node)
          ? node.getProperty(field.name)
          : node.getProperty(field.name);
        const typeNode = property?.getTypeNode();
        if (typeNode !== undefined) {
          this.walkType(typeNode, 'field-type', structure.id);
        }
      }
    }
  }

  private heritage(
    structure: DataStructure,
    clause: import('ts-morph').ExpressionWithTypeArguments,
    relation: 'extends' | 'implements',
  ): void {
    const target = this.resolveExpression(clause.getExpression());
    this.emitTypeEdge(structure.id, target, relation, clause.getExpression().getText(), clause);
    if (target.structureId !== null && relation === 'extends') {
      structure.extendsIds.push(target.structureId);
    }

    if (target.structureId !== null && relation === 'implements') {
      structure.implementsIds.push(target.structureId);
    }

    for (const argument of clause.getTypeArguments()) {
      this.walkType(argument, 'generic-argument', structure.id);
    }
  }

  private walkType(node: TypeNode | undefined, relation: TypeRelation, fromId: string): void {
    const current = unwrapType(node);
    if (current === undefined) {
      return;
    }

    if (Node.isUnionTypeNode(current)) {
      for (const member of current.getTypeNodes()) {
        this.walkType(member, 'union-member', fromId);
      }
      return;
    }

    if (Node.isIntersectionTypeNode(current)) {
      for (const member of current.getTypeNodes()) {
        this.walkType(member, 'intersection-member', fromId);
      }
      return;
    }

    if (Node.isArrayTypeNode(current)) {
      this.walkType(current.getElementTypeNode(), relation, fromId);
      return;
    }

    if (Node.isTupleTypeNode(current)) {
      for (const element of current.getElements()) {
        const elementType = Node.isNamedTupleMember(element) ? element.getTypeNode() : element;
        if (Node.isTypeNode(elementType)) {
          this.walkType(elementType, relation, fromId);
        }
      }
      return;
    }

    if (Node.isTypeLiteral(current)) {
      const nestedId = this.structureAt.get(this.location(current)) ?? null;
      if (nestedId !== null) {
        this.emitTypeEdge(
          fromId,
          { structureId: nestedId, name: current.getText().slice(0, 80), resolution: 'resolved' },
          relation,
          current.getText(),
          current,
        );
      }

      for (const member of current.getMembers()) {
        if (Node.isPropertySignature(member) || Node.isMethodSignature(member)) {
          this.walkType(member.getTypeNode(), 'field-type', nestedId ?? fromId);
        }
      }
      return;
    }

    if (Node.isFunctionTypeNode(current) || Node.isConstructorTypeNode(current)) {
      for (const parameter of current.getParameters()) {
        this.walkType(parameter.getTypeNode(), relation, fromId);
      }
      this.walkType(current.getReturnTypeNode(), relation, fromId);
      return;
    }

    if (Node.isTypeReference(current)) {
      const resolved = this.resolveTypeReference(current);
      this.emitTypeEdge(fromId, resolved, relation, current.getText(), current);
      for (const argument of current.getTypeArguments()) {
        this.walkType(argument, 'generic-argument', fromId);
      }
      return;
    }
  }

  private relateFunction(record: FunctionRecord, node: FunctionLike): void {
    for (const parameter of node.getParameters()) {
      this.relateFunctionType(
        record.id,
        parameter.getTypeNode(),
        'parameter-type',
        parameter.getName(),
      );
    }

    const returnNode =
      'getReturnTypeNode' in node && typeof node.getReturnTypeNode === 'function'
        ? node.getReturnTypeNode()
        : undefined;
    this.relateFunctionType(record.id, returnNode, 'return-type', 'return');

    if (Node.isMethodSignature(node)) {
      return;
    }

    node.forEachDescendant((child, traversal) => {
      if (child !== node && isFunctionLike(child)) {
        traversal.skip();
        return;
      }

      if (Node.isVariableDeclaration(child)) {
        const initializer = child.getInitializer();
        if (
          initializer === undefined ||
          (!Node.isArrowFunction(initializer) && !Node.isFunctionExpression(initializer))
        ) {
          this.relateFunctionType(
            record.id,
            child.getTypeNode(),
            'local-variable-type',
            child.getName(),
          );
        }
      }

      if (Node.isAsExpression(child)) {
        this.relateFunctionType(record.id, child.getTypeNode(), 'type-assertion', child.getText());
      }

      if (Node.isNewExpression(child)) {
        const expression = child.getExpression();
        const resolved =
          expression === undefined
            ? { structureId: null, name: 'new', resolution: 'unknown' as const }
            : this.resolveExpression(expression);
        this.functionTypeEdges.push({
          functionId: record.id,
          structureId: resolved.structureId,
          relation: 'constructor-call',
          typeText: clip(child.getText(), 200),
          resolution: resolved.resolution,
          detail: resolved.name,
        });
      }
    });
  }

  private relateFunctionType(
    functionId: string,
    typeNode: TypeNode | undefined,
    relation: FunctionTypeRelation,
    detail: string,
  ): void {
    const current = unwrapType(typeNode);
    if (current === undefined) {
      return;
    }

    if (Node.isUnionTypeNode(current) || Node.isIntersectionTypeNode(current)) {
      for (const member of current.getTypeNodes()) {
        this.relateFunctionType(functionId, member, relation, detail);
      }
      return;
    }

    if (Node.isArrayTypeNode(current)) {
      this.relateFunctionType(functionId, current.getElementTypeNode(), relation, detail);
      return;
    }

    if (
      !Node.isTypeReference(current) &&
      !Node.isFunctionTypeNode(current) &&
      !Node.isTypeLiteral(current)
    ) {
      return;
    }

    if (Node.isTypeReference(current)) {
      const resolved = this.resolveTypeReference(current);
      this.emitFunctionTypeEdge(functionId, resolved, relation, current.getText(), detail);
      const target =
        resolved.structureId === null
          ? undefined
          : this.structures.find((item) => item.id === resolved.structureId);
      if (target?.shape === 'function-type' || target?.bodyShape === 'function-type') {
        this.emitFunctionTypeEdge(
          functionId,
          resolved,
          'function-type-reference',
          current.getText(),
          detail,
        );
      }

      for (const argument of current.getTypeArguments()) {
        this.relateFunctionType(functionId, argument, relation, `${detail} generic argument`);
      }
      return;
    }

    if (Node.isFunctionTypeNode(current)) {
      this.emitFunctionTypeEdge(
        functionId,
        { structureId: null, name: current.getText(), resolution: 'unresolved' },
        'function-type-reference',
        current.getText(),
        detail,
      );
      for (const parameter of current.getParameters()) {
        this.relateFunctionType(functionId, parameter.getTypeNode(), relation, detail);
      }
      this.relateFunctionType(functionId, current.getReturnTypeNode(), relation, detail);
      return;
    }

    const nestedId = this.structureAt.get(this.location(current)) ?? null;
    this.emitFunctionTypeEdge(
      functionId,
      {
        structureId: nestedId,
        name: current.getText(),
        resolution: nestedId === null ? 'unresolved' : 'resolved',
      },
      relation,
      current.getText(),
      detail,
    );
  }

  private collectCalls(record: FunctionRecord, node: FunctionLike): void {
    walkNodes(node, (child) => {
      if (!Node.isCallExpression(child) && !Node.isNewExpression(child)) {
        return;
      }

      const expression = child.getExpression();
      if (expression === undefined) {
        this.callEdges.push({
          fromId: record.id,
          toId: null,
          toName: '(unknown)',
          resolution: 'unknown',
          expression: clip(child.getText(), 160),
        });
        return;
      }

      const resolved = resolveCallTarget(expression, this.functionAt, this.location.bind(this));
      this.callEdges.push({
        fromId: record.id,
        toId: resolved.id,
        toName: resolved.name,
        resolution: resolved.resolution,
        expression: clip(expression.getText(), 160),
      });
    });
  }

  private collectState(record: FunctionRecord, node: FunctionLike): void {
    const locals = new Map<string, Binding>();
    const file = node.getSourceFile();

    for (const variable of this.moduleVariables.filter((item) => item.file === this.rel(file))) {
      locals.set(variable.name, { path: variable.name, certainty: 'resolved' });
    }

    for (const parameter of node.getParameters()) {
      locals.set(parameter.getName(), { path: parameter.getName(), certainty: 'resolved' });
    }

    const reads = new Map<string, StateUse>();
    const writes = new Map<string, StateUse>();
    const readModifyWrites = new Map<string, StateUse>();
    const unknownSideEffects: UnknownEffect[] = [];
    const indirectCalls: { calleeId: string; expression: string }[] = [];

    const remember = (bucket: Map<string, StateUse>, use: StateUse) => {
      bucket.set(`${use.path}|${use.certainty}`, use);
      const root = accessRoot(use.path);
      const variable = this.moduleVariables.find(
        (item) => item.file === this.rel(file) && item.name === root,
      );
      if (variable !== undefined && !variable.referencingFunctionIds.includes(record.id)) {
        variable.referencingFunctionIds.push(record.id);
      }
    };

    const visit = (current: MorphNode): void => {
      if (current !== node && isFunctionLike(current)) {
        return;
      }

      if (Node.isVariableDeclaration(current)) {
        const initializer = current.getInitializer();
        if (initializer !== undefined) {
          visit(initializer);
        }

        const keyword = variableKeyword(current);
        const described =
          initializer === undefined ? undefined : describeExpression(initializer, locals);
        if (described !== undefined && described.certainty !== 'unknown') {
          locals.set(current.getName(), {
            path: described.path,
            certainty: keyword === 'const' ? described.certainty : 'partial',
          });
        } else {
          locals.set(current.getName(), { path: current.getName(), certainty: 'resolved' });
        }
        return;
      }

      if (Node.isBinaryExpression(current) && isAssignment(current.getOperatorToken().getKind())) {
        const target = describeExpression(current.getLeft(), locals);
        visit(current.getRight());
        if (target !== undefined) {
          const compound = current.getOperatorToken().getKind() !== SyntaxKind.EqualsToken;
          remember(compound ? readModifyWrites : writes, target);
        }
        return;
      }

      if (
        (Node.isPrefixUnaryExpression(current) || Node.isPostfixUnaryExpression(current)) &&
        (current.getOperatorToken() === SyntaxKind.PlusPlusToken ||
          current.getOperatorToken() === SyntaxKind.MinusMinusToken)
      ) {
        const target = describeExpression(current.getOperand(), locals);
        if (target !== undefined) {
          remember(readModifyWrites, target);
        }
        return;
      }

      if (Node.isDeleteExpression(current)) {
        const target = describeExpression(current.getExpression(), locals);
        if (target !== undefined) {
          remember(writes, { ...target, certainty: worse(target.certainty, 'partial') });
        }
        return;
      }

      if (Node.isCallExpression(current) || Node.isNewExpression(current)) {
        this.noteCallEffect(
          current,
          locals,
          unknownSideEffects,
          indirectCalls,
          remember,
          readModifyWrites,
        );
        for (const argument of current.getArguments()) {
          visit(argument);
        }
        return;
      }

      if (Node.isPropertyAccessExpression(current) || Node.isElementAccessExpression(current)) {
        const described = describeExpression(current, locals);
        if (described !== undefined) {
          remember(reads, described);
        }
        return;
      }

      if (Node.isIdentifier(current)) {
        const binding = locals.get(current.getText());
        const symbol = unwrapSymbol(current.getSymbol());
        const declaration = symbol?.getDeclarations()[0];
        if (
          declaration !== undefined &&
          Node.isVariableDeclaration(declaration) &&
          this.variableAt.has(this.location(declaration)) &&
          binding !== undefined
        ) {
          remember(reads, binding);
        }
        return;
      }

      current.forEachChild((child) => {
        visit(child);
      });
    };

    if (!Node.isMethodSignature(node)) {
      const body =
        'getBody' in node && typeof node.getBody === 'function' ? node.getBody() : undefined;
      if (body !== undefined) {
        visit(body);
      }
    }

    this.stateAccess.push({
      functionId: record.id,
      reads: [...reads.values()],
      writes: [...writes.values()],
      readModifyWrites: [...readModifyWrites.values()],
      unknownSideEffects,
      indirectCalls,
    });
  }

  private noteCallEffect(
    call: CallExpression | import('ts-morph').NewExpression,
    locals: Map<string, Binding>,
    unknownSideEffects: UnknownEffect[],
    indirectCalls: { calleeId: string; expression: string }[],
    remember: (bucket: Map<string, StateUse>, use: StateUse) => void,
    readModifyWrites: Map<string, StateUse>,
  ): void {
    const expression = call.getExpression();
    if (expression === undefined) {
      return;
    }

    const resolved = resolveCallTarget(expression, this.functionAt, this.location.bind(this));
    if (resolved.resolution === 'resolved' && resolved.id !== null) {
      indirectCalls.push({ calleeId: resolved.id, expression: clip(expression.getText(), 160) });
    }

    const unwrapped = unwrapExpression(expression);
    if (Node.isPropertyAccessExpression(unwrapped)) {
      const method = unwrapped.getName();
      const receiver = unwrapped.getExpression();
      const kind = collectionKind(receiver);
      const mutates =
        (kind === 'array' && ARRAY_MUTATORS.has(method)) ||
        (kind === 'map' && MAP_MUTATORS.has(method)) ||
        (kind === 'set' && SET_MUTATORS.has(method));
      if (mutates) {
        const described = describeExpression(receiver, locals);
        if (described !== undefined) {
          remember(readModifyWrites, described);
        }
        return;
      }

      if (
        kind === 'unknown' &&
        (ARRAY_MUTATORS.has(method) || MAP_MUTATORS.has(method) || SET_MUTATORS.has(method))
      ) {
        unknownSideEffects.push({
          expression: clip(call.getText(), 160),
          reason:
            'The receiver type is not a confirmed array, map, or set, so the method name was not treated as a write.',
          certainty: 'unknown',
        });
      }
    }

    if (resolved.resolution === 'resolved') {
      return;
    }

    const objectArgument = call.getArguments().some((argument) => passesObject(argument));
    if (objectArgument) {
      unknownSideEffects.push({
        expression: clip(call.getText(), 160),
        reason:
          'An object is passed to an unresolved or external call. Its effects were not inlined.',
        certainty: 'unknown',
      });
    }
  }

  private linkReferences(): void {
    for (const access of this.stateAccess) {
      const owner = this.functions.find((item) => item.id === access.functionId);
      for (const use of [...access.reads, ...access.writes, ...access.readModifyWrites]) {
        const rootName = accessRoot(use.path);
        const variable = this.moduleVariables.find(
          (item) => item.file === owner?.file && item.name === rootName,
        );
        if (
          variable !== undefined &&
          !variable.referencingFunctionIds.includes(access.functionId)
        ) {
          variable.referencingFunctionIds.push(access.functionId);
        }
      }
    }

    for (const module of this.modules) {
      module.functionIds = this.functions
        .filter((item) => item.file === module.file)
        .map((item) => item.id);
      module.dataStructureIds = this.structures
        .filter((item) => item.file === module.file)
        .map((item) => item.id);
      module.moduleVariableIds = this.moduleVariables
        .filter((item) => item.file === module.file)
        .map((item) => item.id);
    }
  }

  private architectureModel(): ArchitectureModel {
    const references = new Map<string, string[]>();
    for (const edge of this.functionTypeEdges) {
      if (edge.structureId === null) {
        continue;
      }

      const list = references.get(edge.structureId) ?? [];
      if (!list.includes(edge.functionId)) {
        list.push(edge.functionId);
      }
      references.set(edge.structureId, list);
    }

    for (const variable of this.moduleVariables) {
      if (variable.structureId === null) {
        continue;
      }

      const list = references.get(variable.structureId) ?? [];
      for (const functionId of variable.referencingFunctionIds) {
        if (!list.includes(functionId)) {
          list.push(functionId);
        }
      }
      references.set(variable.structureId, list);
    }

    return {
      modules: this.modules.map((module) => ({
        file: module.file,
        functionIds: module.functionIds,
        dataStructureIds: module.dataStructureIds,
        moduleVariableIds: module.moduleVariableIds,
        imports: module.imports,
        exports: module.exports,
      })),
      functions: this.functions.map((record) => {
        const access = this.stateAccess.find((item) => item.functionId === record.id);
        return {
          id: record.id,
          directFunctionCallIds: this.callEdges.flatMap((edge) =>
            edge.fromId === record.id && edge.resolution === 'resolved' && edge.toId !== null
              ? [edge.toId]
              : [],
          ),
          parameterTypeIds: uniqueIds(
            this.functionTypeEdges.flatMap((edge) =>
              edge.functionId === record.id &&
              edge.relation === 'parameter-type' &&
              edge.structureId !== null
                ? [edge.structureId]
                : [],
            ),
          ),
          returnTypeIds: uniqueIds(
            this.functionTypeEdges.flatMap((edge) =>
              edge.functionId === record.id &&
              edge.relation === 'return-type' &&
              edge.structureId !== null
                ? [edge.structureId]
                : [],
            ),
          ),
          directReads: access?.reads ?? [],
          directWrites: access?.writes ?? [],
          directReadModifyWrites: access?.readModifyWrites ?? [],
        };
      }),
      dataStructures: this.structures.map((structure) => ({
        id: structure.id,
        fieldNames: structure.fields.map((field) => field.name),
        typeDependencyIds: this.typeEdges.flatMap((edge) =>
          edge.fromId === structure.id && edge.toId !== null ? [edge.toId] : [],
        ),
        referencingFunctionIds: references.get(structure.id) ?? [],
      })),
    };
  }

  private resolveTypeReference(node: import('ts-morph').TypeReferenceNode): ResolvedType {
    const symbol = unwrapSymbol(node.getTypeName().getSymbol() ?? safeAliasSymbol(node));
    return this.resolveSymbol(symbol, node.getTypeName().getText());
  }

  private resolveExpression(expression: Expression): ResolvedType {
    return this.resolveSymbol(unwrapSymbol(expression.getSymbol()), expression.getText());
  }

  private resolveSymbol(symbol: Symbol | undefined, fallbackName: string): ResolvedType {
    if (symbol === undefined) {
      return { structureId: null, name: fallbackName, resolution: 'unresolved' };
    }

    const declaration = symbol.getDeclarations()[0];
    if (declaration === undefined) {
      return { structureId: null, name: symbol.getName(), resolution: 'unresolved' };
    }

    if (Node.isTypeParameterDeclaration(declaration)) {
      return { structureId: null, name: symbol.getName(), resolution: 'type-parameter' };
    }

    const structureId = this.structureAt.get(this.location(declaration)) ?? null;
    if (structureId !== null) {
      return { structureId, name: symbol.getName(), resolution: 'resolved' };
    }

    const filePath = declaration.getSourceFile().getFilePath();
    if (filePath.includes('node_modules') || declaration.getSourceFile().isDeclarationFile()) {
      return { structureId: null, name: symbol.getName(), resolution: 'external' };
    }

    return { structureId: null, name: symbol.getName(), resolution: 'unresolved' };
  }

  private emitTypeEdge(
    fromId: string,
    target: ResolvedType,
    relation: TypeRelation,
    typeText: string,
    node: MorphNode,
  ): void {
    if (
      target.resolution === 'type-parameter' &&
      target.structureId === null &&
      relation === 'type-reference'
    ) {
      return;
    }

    const key = `${fromId}|${relation}|${target.structureId ?? target.name}|${target.resolution}`;
    if (this.seenTypeEdges.has(key)) {
      return;
    }

    this.seenTypeEdges.add(key);
    const position = node.getSourceFile().getLineAndColumnAtPos(node.getStart(false));
    this.typeEdges.push({
      fromId,
      toId: target.structureId,
      toName: target.name || typeText,
      relation,
      resolution: target.resolution,
      file: this.rel(node.getSourceFile()),
      line: position.line,
    });
  }

  private emitFunctionTypeEdge(
    functionId: string,
    target: ResolvedType,
    relation: FunctionTypeRelation,
    typeText: string,
    detail: string,
  ): void {
    if (target.resolution === 'type-parameter') {
      return;
    }

    const key = `${functionId}|${relation}|${target.structureId ?? typeText}|${detail}`;
    if (this.seenFunctionTypeEdges.has(key)) {
      return;
    }

    this.seenFunctionTypeEdges.add(key);
    this.functionTypeEdges.push({
      functionId,
      structureId: target.structureId,
      relation,
      typeText: clip(typeText, 300),
      resolution: target.resolution,
      detail,
    });
  }

  private functionIdentifier(node: MorphNode, name: string): string {
    return identifier('fn', node.getSourceFile(), this.root, node, name);
  }

  private location(node: MorphNode): string {
    return `${this.rel(node.getSourceFile())}:${node.getStart(false)}`;
  }

  private rel(file: SourceFile): string {
    return toPosix(relative(this.root, file.getFilePath()));
  }
}

type ResolvedType = {
  structureId: string | null;
  name: string;
  resolution: TypeResolution;
};

type FunctionLike =
  | FunctionDeclaration
  | import('ts-morph').MethodDeclaration
  | import('ts-morph').ConstructorDeclaration
  | import('ts-morph').GetAccessorDeclaration
  | import('ts-morph').SetAccessorDeclaration
  | import('ts-morph').MethodSignature
  | import('ts-morph').ArrowFunction
  | import('ts-morph').FunctionExpression;

function isFunctionLike(node: MorphNode): node is FunctionLike {
  return (
    Node.isFunctionDeclaration(node) ||
    Node.isMethodDeclaration(node) ||
    Node.isConstructorDeclaration(node) ||
    Node.isGetAccessorDeclaration(node) ||
    Node.isSetAccessorDeclaration(node) ||
    Node.isMethodSignature(node) ||
    Node.isArrowFunction(node) ||
    Node.isFunctionExpression(node)
  );
}

function identifier(
  prefix: string,
  file: SourceFile,
  root: string,
  node: MorphNode,
  name: string,
): string {
  const position = file.getLineAndColumnAtPos(node.getStart(false));
  const filePath =
    root === '' ? toPosix(file.getFilePath()) : toPosix(relative(root, file.getFilePath()));
  return `${prefix}:${filePath}:${position.line}:${position.column}:${name}`;
}

function spanOf(node: MorphNode): {
  startLine: number;
  startColumn: number;
  endLine: number;
  endColumn: number;
} {
  const file = node.getSourceFile();
  const start = file.getLineAndColumnAtPos(node.getStart(false));
  const end = file.getLineAndColumnAtPos(Math.max(node.getStart(false), node.getEnd() - 1));
  return {
    startLine: start.line,
    startColumn: start.column,
    endLine: end.line,
    endColumn: end.column,
  };
}

function nodeExported(node: MorphNode): boolean {
  let current: MorphNode | undefined = node;
  while (current !== undefined && !Node.isSourceFile(current)) {
    if (
      'isExported' in current &&
      typeof current.isExported === 'function' &&
      current.isExported()
    ) {
      return true;
    }

    current = current.getParent();
  }

  return false;
}

function classifyTypeAlias(typeNode: TypeNode | undefined, generic: boolean): ShapeInfo {
  const node = unwrapType(typeNode);
  const notes: string[] = [];
  if (node === undefined) {
    return {
      shape: 'uninterpreted',
      bodyShape: null,
      generic,
      uninterpreted: true,
      structureComplete: false,
      notes: ['The type alias has no type node.'],
    };
  }

  const body = classifyBody(node, notes);
  if (generic) {
    notes.push('Type parameters were kept. The alias was not expanded for every argument.');
  }

  return {
    shape: generic ? 'generic-type' : body.shape,
    bodyShape: generic ? body.shape : null,
    generic,
    uninterpreted: body.uninterpreted,
    structureComplete: body.structureComplete && !generic,
    notes,
  };
}

function classifyBody(
  node: TypeNode,
  notes: string[],
): { shape: TypeAliasShape; uninterpreted: boolean; structureComplete: boolean } {
  if (PRIMITIVE_KINDS.has(node.getKind())) {
    return { shape: 'primitive-alias', uninterpreted: false, structureComplete: true };
  }

  if (Node.isLiteralTypeNode(node)) {
    return { shape: 'literal-type', uninterpreted: false, structureComplete: true };
  }

  if (Node.isTypeLiteral(node)) {
    return { shape: 'object-type', uninterpreted: false, structureComplete: true };
  }

  if (Node.isUnionTypeNode(node)) {
    const extracted = commonUnionFields(node);
    notes.push(...extracted.notes);
    return { shape: 'union-type', uninterpreted: false, structureComplete: false };
  }

  if (Node.isIntersectionTypeNode(node)) {
    const hasReference = node.getTypeNodes().some((member) => {
      const unwrapped = unwrapType(member);
      return unwrapped !== undefined && Node.isTypeReference(unwrapped);
    });
    if (hasReference) {
      notes.push('Intersection members that are type references were linked, not inlined.');
    }
    return { shape: 'intersection-type', uninterpreted: false, structureComplete: !hasReference };
  }

  if (Node.isArrayTypeNode(node)) {
    return { shape: 'array-type', uninterpreted: false, structureComplete: true };
  }

  if (Node.isTupleTypeNode(node)) {
    return { shape: 'tuple-type', uninterpreted: false, structureComplete: true };
  }

  if (Node.isFunctionTypeNode(node) || Node.isConstructorTypeNode(node)) {
    return { shape: 'function-type', uninterpreted: false, structureComplete: true };
  }

  if (Node.isMappedTypeNode(node)) {
    notes.push('The mapped type was classified and not expanded.');
    return { shape: 'mapped-type', uninterpreted: true, structureComplete: false };
  }

  if (Node.isConditionalTypeNode(node)) {
    notes.push('The conditional type was classified and not reduced.');
    return { shape: 'conditional-type', uninterpreted: true, structureComplete: false };
  }

  notes.push(`The type form ${node.getKindName()} was not fully interpreted.`);
  return { shape: 'uninterpreted', uninterpreted: true, structureComplete: false };
}

function commonUnionFields(node: TypeNode | undefined): {
  fields: FieldRecord[];
  notes: string[];
} {
  const unwrapped = unwrapType(node);
  if (unwrapped === undefined || !Node.isUnionTypeNode(unwrapped)) {
    return { fields: [], notes: [] };
  }

  const members = unwrapped.getTypeNodes().map((member) => unwrapType(member) ?? member);
  const literals = members.filter((member) => Node.isTypeLiteral(member));
  if (literals.length !== members.length || literals.length === 0) {
    return {
      fields: [],
      notes: [
        'The union is not only object literals. Common fields were not inferred by expanding references.',
      ],
    };
  }

  const nameSets = literals.map(
    (literal) =>
      new Set(
        literal
          .getMembers()
          .filter((member) => Node.isPropertySignature(member))
          .map((member) => member.getName()),
      ),
  );
  const [first, ...rest] = nameSets;
  const shared = [...(first ?? [])].filter((name) => rest.every((set) => set.has(name)));
  return {
    fields: shared.map((name) => ({
      name,
      declaredType: literals
        .map((literal) => literal.getProperty(name)?.getTypeNode()?.getText() ?? '')
        .join(' | '),
      inferredType: '',
      optional: false,
      readonly: false,
      static: false,
      parameterProperty: false,
      method: 'none' as const,
      methodId: null,
      nestedStructureId: null,
    })),
    notes: [
      'Only fields present on every object member were extracted. The union was not fully reconstructed.',
    ],
  };
}

function unwrapType(node: TypeNode | undefined): TypeNode | undefined {
  let current = node;
  while (
    current !== undefined &&
    (Node.isParenthesizedTypeNode(current) || Node.isTypeOperatorTypeNode(current))
  ) {
    current = current.getTypeNode();
  }

  return current;
}

function unwrapSymbol(symbol: Symbol | undefined): Symbol | undefined {
  let current = symbol;
  const seen = new Set<Symbol>();

  while (current !== undefined && !seen.has(current)) {
    seen.add(current);
    const aliased = current.getAliasedSymbol();
    if (aliased === undefined) {
      break;
    }

    current = aliased;
  }

  return current;
}

function safeAliasSymbol(node: MorphNode): Symbol | undefined {
  try {
    return node.getType().getAliasSymbol();
  } catch {
    return undefined;
  }
}

function safeTypeText(node: MorphNode): string {
  try {
    return node.getType().getText(node);
  } catch {
    return '';
  }
}

function safeReturnText(node: MorphNode): string {
  if (!('getSignature' in node) || typeof node.getSignature !== 'function') {
    return '';
  }

  try {
    return node.getSignature().getReturnType().getText(node);
  } catch {
    return '';
  }
}

function typeParameterNames(node: MorphNode): string[] {
  if (!('getTypeParameters' in node) || typeof node.getTypeParameters !== 'function') {
    return [];
  }

  return node.getTypeParameters().map((parameter) => parameter.getName());
}

function hasIndexSignature(node: MorphNode): boolean {
  if (!('getIndexSignatures' in node) || typeof node.getIndexSignatures !== 'function') {
    return false;
  }

  return node.getIndexSignatures().length > 0;
}

function variableKeyword(
  declaration: import('ts-morph').VariableDeclaration,
): 'const' | 'let' | 'var' {
  const list = declaration.getParent();
  if (!Node.isVariableDeclarationList(list)) {
    return 'const';
  }

  if (list.getDeclarationKind() === 'let') {
    return 'let';
  }

  if (list.getDeclarationKind() === 'var') {
    return 'var';
  }

  return 'const';
}

function unwrapExpression(expression: Expression): Expression {
  let current = expression;
  while (
    Node.isParenthesizedExpression(current) ||
    Node.isAsExpression(current) ||
    Node.isSatisfiesExpression(current) ||
    Node.isNonNullExpression(current)
  ) {
    current = current.getExpression();
  }

  return current;
}

function describeExpression(
  expression: Expression,
  locals: Map<string, Binding>,
): StateUse | undefined {
  const current = unwrapExpression(expression);

  if (Node.isThisExpression(current)) {
    return { path: 'this', certainty: 'resolved' };
  }

  if (Node.isIdentifier(current)) {
    return locals.get(current.getText()) ?? { path: current.getText(), certainty: 'resolved' };
  }

  if (Node.isPropertyAccessExpression(current)) {
    const base = describeExpression(current.getExpression(), locals);
    if (base === undefined) {
      return { path: current.getText(), certainty: 'unknown' };
    }

    return { path: `${base.path}.${current.getName()}`, certainty: base.certainty };
  }

  if (Node.isElementAccessExpression(current)) {
    const base = describeExpression(current.getExpression(), locals);
    const argument = current.getArgumentExpression();
    const dynamic =
      argument === undefined ||
      (!Node.isStringLiteral(argument) && !Node.isNumericLiteral(argument));
    const index = argument?.getText() ?? '?';
    return {
      path: `${base?.path ?? current.getExpression().getText()}[${index}]`,
      certainty: dynamic ? 'partial' : worse(base?.certainty ?? 'resolved', 'resolved'),
    };
  }

  if (Node.isCallExpression(current) || Node.isNewExpression(current)) {
    return { path: clip(current.getText(), 80), certainty: 'unknown' };
  }

  return { path: clip(current.getText(), 80), certainty: 'unknown' };
}

function collectionKind(expression: Expression): 'array' | 'map' | 'set' | 'unknown' {
  try {
    const type = expression.getType();
    if (type.isArray()) {
      return 'array';
    }

    const name = (type.getSymbol() ?? type.getAliasSymbol())?.getName() ?? '';
    if (name === 'Map' || name === 'ReadonlyMap') {
      return 'map';
    }

    if (name === 'Set' || name === 'ReadonlySet') {
      return 'set';
    }

    const text = type.getText();
    if (text.startsWith('Map<') || text.startsWith('ReadonlyMap<')) {
      return 'map';
    }

    if (text.startsWith('Set<') || text.startsWith('ReadonlySet<')) {
      return 'set';
    }
  } catch {
    return 'unknown';
  }

  return 'unknown';
}

function passesObject(expression: Expression): boolean {
  try {
    const type = expression.getType();
    if (type.isArray() || type.isObject()) {
      const text = type.getText();
      if (text === 'string' || text === 'number' || text === 'boolean' || text === 'bigint') {
        return false;
      }

      return !type.getCallSignatures().length || type.getProperties().length > 0;
    }
  } catch {
    return false;
  }

  return false;
}

function resolveCallTarget(
  expression: Expression,
  functionAt: Map<string, string>,
  location: (node: MorphNode) => string,
): { id: string | null; name: string; resolution: 'resolved' | 'external' | 'unknown' } {
  const unwrapped = unwrapExpression(expression);
  const symbol = unwrapSymbol(unwrapped.getSymbol());
  if (symbol === undefined) {
    return { id: null, name: clip(expression.getText(), 120), resolution: 'unknown' };
  }

  const declaration = symbol.getDeclarations()[0];
  if (declaration === undefined) {
    return { id: null, name: symbol.getName(), resolution: 'unknown' };
  }

  const direct = functionAt.get(location(declaration));
  if (direct !== undefined) {
    return { id: direct, name: symbol.getName(), resolution: 'resolved' };
  }

  if (Node.isVariableDeclaration(declaration)) {
    const initializer = declaration.getInitializer();
    if (initializer !== undefined) {
      const fromInitializer = functionAt.get(location(initializer));
      if (fromInitializer !== undefined) {
        return { id: fromInitializer, name: declaration.getName(), resolution: 'resolved' };
      }
    }
  }

  if (Node.isClassDeclaration(declaration)) {
    const constructor = declaration.getConstructors().find((item) => item.getBody() !== undefined);
    if (constructor !== undefined) {
      const constructorId = functionAt.get(location(constructor));
      if (constructorId !== undefined) {
        return {
          id: constructorId,
          name: declaration.getName() ?? 'constructor',
          resolution: 'resolved',
        };
      }
    }
  }

  if (
    declaration.getSourceFile().isDeclarationFile() ||
    declaration.getSourceFile().getFilePath().includes('node_modules')
  ) {
    return { id: null, name: symbol.getName(), resolution: 'external' };
  }

  return { id: null, name: symbol.getName(), resolution: 'unknown' };
}

function walkNodes(root: MorphNode, visit: (node: MorphNode) => void): void {
  const walk = (node: MorphNode): void => {
    if (node !== root && isFunctionLike(node)) {
      return;
    }

    visit(node);
    node.forEachChild((child) => {
      walk(child);
    });
  };

  root.forEachChild((child) => {
    walk(child);
  });
}

function isAssignment(kind: SyntaxKind): boolean {
  return (
    kind === SyntaxKind.EqualsToken ||
    kind === SyntaxKind.PlusEqualsToken ||
    kind === SyntaxKind.MinusEqualsToken ||
    kind === SyntaxKind.AsteriskEqualsToken ||
    kind === SyntaxKind.SlashEqualsToken ||
    kind === SyntaxKind.PercentEqualsToken ||
    kind === SyntaxKind.AmpersandEqualsToken ||
    kind === SyntaxKind.BarEqualsToken ||
    kind === SyntaxKind.CaretEqualsToken ||
    kind === SyntaxKind.LessThanLessThanEqualsToken ||
    kind === SyntaxKind.GreaterThanGreaterThanEqualsToken ||
    kind === SyntaxKind.GreaterThanGreaterThanGreaterThanEqualsToken ||
    kind === SyntaxKind.AsteriskAsteriskEqualsToken ||
    kind === SyntaxKind.BarBarEqualsToken ||
    kind === SyntaxKind.AmpersandAmpersandEqualsToken ||
    kind === SyntaxKind.QuestionQuestionEqualsToken
  );
}

function worse(left: Certainty, right: Certainty): Certainty {
  const rank: Record<Certainty, number> = { resolved: 0, partial: 1, unknown: 2 };
  return rank[left] >= rank[right] ? left : right;
}

function isPrimitiveText(text: string): boolean {
  return (
    text === 'string' ||
    text === 'number' ||
    text === 'boolean' ||
    text === 'bigint' ||
    text === 'symbol' ||
    text === 'null' ||
    text === 'undefined' ||
    text === 'void'
  );
}

function accessRoot(path: string): string {
  return path.split(/[.[\]\\]/)[0] ?? '';
}

function clip(text: string, max: number): string {
  return text.length <= max ? text : `${text.slice(0, max)}…`;
}

function uniqueIds(ids: string[]): string[] {
  return [...new Set(ids)];
}

function toPosix(filePath: string): string {
  return filePath.replaceAll('\\', '/');
}
