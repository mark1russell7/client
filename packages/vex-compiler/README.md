# @procedures/vex-compiler

[![npm](https://img.shields.io/npm/v/@procedures/vex-compiler?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/vex-compiler)

The module printer of [`@mark1russell7/vex-compiler`](https://www.npmjs.com/package/@mark1russell7/vex-compiler) as procedures. A formula that is the same for each run of a program can be a file of code. These procedures print it as an ES module that needs no library at run time. Each procedure is a typed call, an MCP tool and a CLI command.

## Install

```bash
pnpm add @procedures/vex-compiler @procedures/client
```

A host registers the procedures with `createRegistry(vexCompilerModule)`, or with `import "@procedures/vex-compiler/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

Each procedure has no effects: it gives the source as a text, and it writes no file.

| Procedure | What it gives |
| --- | --- |
| `vex.compiler.emitModule` | The source of the module of one formula, or the reason that it has none. |
| `vex.compiler.emitSheetModule` | The source of the module of the formula columns of a sheet, or the reason that it has none. |

- The two procedures are written by hand. A domain of the library holds functions, so their input names the domains (`Num`, `Bool`, `Text`, `Json`), as [`@procedures/vex`](../vex) does.
- The schema gives the kind of each field: `number`, `string`, `boolean`, or `{ "list": "number" }` for a list.
- A print is a step of a build. Keep the source, and do not print it for each request.

`vexCompilerManifest` gives the functions of the library and the reason that each one has no generated procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { vexCompilerModule } from "@procedures/vex-compiler";

const registry = createRegistry(vexCompilerModule);
const program = { tag: "app", op: "add", args: [{ tag: "ref", path: ["n"] }, { tag: "lit", value: 1 }] };
const schema = { fields: { n: "number" } };
const output = await invokePath(["vex", "compiler", "emitModule"], { program, schema }, { registry });
const { ok, source } = await outputValue(output);
```

## The functions with no procedure

The 3 functions of the entry `./module` have no generated procedure, because each one takes functions. The hand-written procedures cover `emitModule` and `emitSheetModule`. The functions of the root entry give a program that runs, which JSON cannot carry. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifest

After an update of `@mark1russell7/vex-compiler`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package vex-compiler
```

The command writes `src/manifest.ts`. CI starts `node scripts/wraps.ts check`. The check fails when the library has a new function with no procedure and no decision.

## License

MIT
