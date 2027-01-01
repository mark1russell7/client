# @procedures/coeval

[![npm](https://img.shields.io/npm/v/@procedures/coeval?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/coeval)

The functions of [`@mark1russell7/coeval`](https://www.npmjs.com/package/@mark1russell7/coeval) as procedures. The library is the kernel of a declarative language: a program is a JSON document. It has the parser and the printer of the text form, and the types. It has queries as data, and the versions of a document. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifests. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/coeval @procedures/client
```

A host registers the procedures with `createRegistry(coevalModule)`, or with `import "@procedures/coeval/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Entry of the library | Namespace | Generated procedures |
| --- | --- | --- |
| `.` | `coeval` | 124 |
| `./layers` | `coeval.layers` | 3 |
| `./query` | `coeval.query` | 35 |
| `./versions` | `coeval.versions` | 30 |

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `coeval.formula.evaluate` | The value of a formula, for example `price * (1 + rate)`, or its error as data. |
| `coeval.formula.check` | The problems of a formula and the names that it reads. |
| `coeval.parse, .print` | The document of a text, and the text of a document, for the syntax that you give. |
| `coeval.typeFromSamples, .typeText` | The type of sample values, and the text of a type. |
| `coeval.domainModule, .domainContentId` | The source of the module of a domain from its definition as data, and the content id of the definition. No procedure starts the source. |
| `coeval.query.parseSql, .printSql, .printPipeline` | A query as data, from and to its text forms. No procedure starts a query. |
| `coeval.query.parseCypher, .checkCypher, .printCypher` | A query as data, from and to Cypher, and the problems of its names against a catalog. |
| `coeval.versions.decide, .replayAt, .undo` | The versions, the proposals and the edit history of a document. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The two procedures `coeval.formula.*` are written by hand. A machine of the library holds functions, so they use the standard machine.

`coevalManifest`, `coevalLayersManifest`, `coevalQueryManifest`, `coevalVersionsManifest` give the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { coevalModule } from "@procedures/coeval";

const registry = createRegistry(coevalModule);
const input = { text: "price * (1 + rate)", names: { price: 4, rate: 0.5 } };
const answer = await outputValue(await invokePath(["coeval", "formula", "evaluate"], input, { registry }));
// => { ok: true, value: 6, doc: { ... } }
```

## The functions with no procedure

57 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifests

After an update of `@mark1russell7/coeval`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package coeval
```

The command writes the manifests. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
