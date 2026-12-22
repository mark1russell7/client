# @procedures/layout-contract

[![npm](https://img.shields.io/npm/v/@procedures/layout-contract?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/layout-contract)

The functions of [`@mark1russell7/layout-contract`](https://www.npmjs.com/package/@mark1russell7/layout-contract) as procedures. The library is the shared contract of layout engines. It has the geometry of points, boxes, polygons and paths, and the input, the output and the record of a layout as data. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifests. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/layout-contract @procedures/client
```

A host registers the procedures with `createRegistry(layoutContractModule)`, or with `import "@procedures/layout-contract/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Entry of the library | Namespace | Generated procedures |
| --- | --- | --- |
| `.` | `layout` | 234 |
| `./text` | `layout.text` | 3 |

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `layout.checkInput, .documentHash` | The problems of a layout input, and its hash. |
| `layout.countOverlaps, .countOutside` | The number of boxes that break a hard rule. |
| `layout.pathOf, .samplePath, .toSvgPath` | The path of a route, its points and its SVG text. |
| `layout.hilbertIndex, .hilbertCell` | The place of a cell on a Hilbert curve, and the cell of a place. |
| `layout.composeTransforms3, .transformPoint3` | The transforms of a point in three dimensions. |
| `layout.text.layout` | The lines and the box of a text, from the width of each character. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The procedure `layout.text.layout` is written by hand. It has no option for justified lines, hyphens or a character set.

`layoutContractManifest` and `layoutContractTextManifest` give the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { layoutContractModule } from "@procedures/layout-contract";

const registry = createRegistry(layoutContractModule);
const input = { text: "a label of two lines", advances: { other: 8 }, options: { lineHeight: 16, wrapWidth: 90 } };
const label = await outputValue(await invokePath(["layout", "text", "layout"], input, { registry }));
```

## The functions with no procedure

15 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifests

After an update of `@mark1russell7/layout-contract`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package layout-contract
```

The command writes the manifests. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
