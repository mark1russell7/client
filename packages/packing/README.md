# @procedures/packing

[![npm](https://img.shields.io/npm/v/@procedures/packing?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/packing)

The functions of [`@mark1russell7/packing`](https://www.npmjs.com/package/@mark1russell7/packing) as procedures. The library places boxes in a container. It has rows, a skyline, shelves, maximal rectangles, treemaps and masonry columns. It also has the checks and the measures of a placement. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifest. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/packing @procedures/client
```

A host registers the procedures with `createRegistry(packingModule)`, or with `import "@procedures/packing/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 125 generated procedures in the namespace `packing`.

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `packing.packDefault` | The place of each box, with the default strategy. |
| `packing.packWith` | The place of each box, with the strategy of an id and its options. |
| `packing.strategies` | The strategies with their default options, or only those that support an input. |
| `packing.checkHard, .hardBreaks` | The hard rules that a placement breaks. |
| `packing.measure` | The measures of a placement, for example the fill and the balance. |
| `packing.packFrames` | A placement and each frame of its run. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The procedure `packing.strategies` is written by hand. The library gives a strategy as an object with a method.

`packingManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { packingModule } from "@procedures/packing";

const registry = createRegistry(packingModule);
const input = { items: [{ id: "a", w: 30, h: 10 }, { id: "b", w: 20, h: 20 }], container: { fixed: "width", w: 50 } };
const output = await outputValue(await invokePath(["packing", "packWith"], { id: "skyline", input }, { registry }));
```

## The functions with no procedure

23 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifest

After an update of `@mark1russell7/packing`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package packing
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
