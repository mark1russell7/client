# @procedures/strategy-space

[![npm](https://img.shields.io/npm/v/@procedures/strategy-space?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/strategy-space)

The functions of [`@mark1russell7/strategy-space`](https://www.npmjs.com/package/@mark1russell7/strategy-space) as procedures. They give the checks, counts, grids, seeded samples and config ids of a strategy space, and the sweeps of declared options. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/strategy-space @procedures/client
```

A host registers the procedures with `createRegistry(strategySpaceModule)`, or with `import "@procedures/strategy-space/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 37 procedures in the namespace `strategy.space`, one for each function of the library with JSON inputs and a JSON output. Each procedure has no effects: it reads nothing and writes nothing.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- A `bigint` count, for example the size of a space, is its decimal string in JSON.

`strategySpaceManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { strategySpaceModule } from "@procedures/strategy-space";

const registry = createRegistry(strategySpaceModule);
const space = { schema: "strategy-space/1", engine: "pack", version: "1", stages: [{ name: "order", options: [{ id: "area", params: [] }] }] };
const output = await invokePath(["strategy", "space", "enumerateSpace"], { space, options: { mode: "grid", levels: 1 } }, { registry });
const value = await outputValue(output);
```

## The functions with no procedure

- `listOptions` gives `ListItem<S>` of its type parameter `S`. That type maps itself at each level of a list option, so the generator finds no end.
- `saltelliDesign` waits for the library. The field `design` of its result has no description there.

## Update the manifest

After an update of `@mark1russell7/strategy-space`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package strategy-space
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

## License

MIT
