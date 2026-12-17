# Static architecture summary

Analyzed TypeScript sources under `packages/game-core/src` and `apps/web-game/src`. Test files are not included. Product code was not executed.

## Counts

| Item | Count |
| --- | ---: |
| Files | 122 |
| Functions | 939 |
| Data structures | 280 |
| Call edges | 4021 |
| Resolved call edges | 1952 |
| Type dependency edges | 260 |
| Function–type edges | 1837 |
| Direct reads | 2911 |
| Direct writes | 425 |
| Direct read-modify-writes | 175 |
| Unknown side effects | 286 |
| Partial state accesses | 104 |
| Unknown state accesses | 125 |
| Unresolved type edges | 113 |
| External type edges | 332 |
| Type-parameter edges | 0 |
| External calls | 2013 |
| Unknown calls | 56 |
| Incomplete or uninterpreted structures | 50 |

## Data structure kinds

| Kind | Count |
| --- | ---: |
| class | 5 |
| module-variable | 43 |
| object-literal | 13 |
| object-type-literal | 5 |
| type-alias | 214 |

Interface and enum declarations are collected when the source declares them. This tree declares neither. The fixture tests cover both.

## Type alias shapes

| Shape | Count |
| --- | ---: |
| intersection-type | 1 |
| object-type | 166 |
| union-type | 47 |

## How to read the output

Run `pnpm analyze:architecture` from the repository root. The command writes this directory.

- `functions.json`, `call-edges.json`, `functions.csv`, and `call-edges.csv` are the function and call graph.
- `data-structures.json` and `data-structures.csv` are the structure catalog.
- `type-dependencies.json` links structures. Union members are not expanded into a reconstructed object.
- `function-type-edges.json` links functions to types. These are type relations, not runtime reads or writes.
- `state-access.json` records direct reads, writes, and read-modify-writes. Indirect effects stay on the called function.
- `module-variables.json` lists module bindings. `deepImmutable` is false for objects even when the binding is const.
- `architecture-model.json` groups each module's functions, structures, variables, imports, and exports.
- `call-graph.mmd` and `type-graph.mmd` are Mermaid views. Large graphs keep the first 400 edges and say so in the file.

## Limits

The analysis uses the AST and TypeChecker only. It does not run the game.

A name is resolved through import aliases to a declaration position, so two types with the same name stay distinct. Recursive and circular types produce a direct edge and are not expanded forever.

Union fields are only the fields shared by every inline object member. Mapped, conditional, indexed, and other unreduced forms are marked uninterpreted.

State access is intra-procedural. A const alias of a local or module binding is followed. A dynamic index is partial. An unresolved call that receives an object is an unknown side effect, not a confirmed write. Array, map, and set mutations are recorded only when the receiver type is that collection. Function names alone do not prove a write.

Module `const` does not mean the inner object is immutable.
