# @procedures/vex

[![npm](https://img.shields.io/npm/v/@procedures/vex?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/vex)

The functions of [`@mark1russell7/vex`](https://www.npmjs.com/package/@mark1russell7/vex) as procedures. A Vex formula is data: it gives a value at each record of a collection, as a formula of a spreadsheet does. The procedures build a formula, read it from its text, check it, evaluate it, and query a list of records with it. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifests. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/vex @procedures/client
```

A host registers the procedures with `createRegistry(vexModule)`, or with `import "@procedures/vex/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Entry of the library | Namespace | Generated procedures |
| --- | --- | --- |
| `.` | `vex` | 85 |
| `./query` | `vex.query` | 8 |

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `vex.app, vex.ref, vex.lit` | The parts of a formula: an op with its arguments, a field and a literal. |
| `vex.parse, vex.serialize` | The formula of a text, and the text of a formula. |
| `vex.toDocument, vex.fromDocument` | The document of a formula that a store keeps, and the formula of a document. |
| `vex.deps` | The fields that a formula reads. |
| `vex.evaluate` | The value or the error of a formula at each key of a space. |
| `vex.query.compileView` | The formula of a view: search words, facets and a formula. |
| `vex.query.matchView` | The records that a view matches, and the counts of its facets. |
| `vex.query.sortIds` | The ids of the records in the order of a sort. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The procedures `vex.evaluate`, `vex.query.matchView` and `vex.query.sortIds` are written by hand. A domain and a space of the library hold functions, so their input names the domains (`Num`, `Bool`, `Text`, `Json`) and gives the space as data.

`vexManifest` and `vexQueryManifest` give the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { vexModule } from "@procedures/vex";

const registry = createRegistry(vexModule);
const program = { tag: "app", op: "add", args: [{ tag: "ref", path: ["n"] }, { tag: "lit", value: 1 }] };
const space = { kind: "array", records: [{ n: 2 }, { n: 5 }] };
const output = await invokePath(["vex", "evaluate"], { program, space }, { registry });
const { results } = await outputValue(output);
```

## The functions with no procedure

23 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifests

After an update of `@mark1russell7/vex`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package vex
```

The command writes the manifests. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
