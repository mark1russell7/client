# @procedures/render-dsl

[![npm](https://img.shields.io/npm/v/@procedures/render-dsl?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/render-dsl)

The functions of [`@mark1russell7/render-dsl`](https://www.npmjs.com/package/@mark1russell7/render-dsl) as procedures. The library is the expression language of render. An expression is a JSON document, and it has a text form, for example `box.width * 2`. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifest. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/render-dsl @procedures/client
```

A host registers the procedures with `createRegistry(renderDslModule)`, or with `import "@procedures/render-dsl/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 14 generated procedures in the namespace `render.dsl`.

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `render.dsl.evaluate` | The value of a formula, or its problems as data. |
| `render.dsl.parseExpr, .formatExpr` | The document of a text, and the text of a document. |
| `render.dsl.checkExpr, .isExpr` | The problems of a document, and the test of a value. |
| `render.dsl.app, .ref, .lit, .record` | The documents of an operation, a path, a value and an object. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The procedure `render.dsl.evaluate` is written by hand. An operation of the library is a function, so the procedure uses the standard operations of `@mark1russell7/coeval`. The signs `+`, `-`, `*` and `/` are the operations `add`, `sub`, `mul` and `div`.

`renderDslManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { renderDslModule } from "@procedures/render-dsl";

const registry = createRegistry(renderDslModule);
const input = { text: "box.width * 2", world: { box: { width: 21 } } };
const answer = await outputValue(await invokePath(["render", "dsl", "evaluate"], input, { registry }));
// => { ok: true, value: 42, issues: [], expr: { ... } }
```

## The functions with no procedure

7 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifest

After an update of `@mark1russell7/render-dsl`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package render-dsl
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
