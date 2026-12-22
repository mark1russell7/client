# @procedures/ireko

[![npm](https://img.shields.io/npm/v/@procedures/ireko?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/ireko)

The functions of [`ireko`](https://www.npmjs.com/package/ireko) as procedures. A graph is a tree of nodes with extra edges. The layout gives a box for each node and a route for each edge, and each container has its own strategy. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifests. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/ireko @procedures/client
```

A host registers the procedures with `createRegistry(irekoModule)`, or with `import "@procedures/ireko/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

| Entry of the library | Namespace | Generated procedures |
| --- | --- | --- |
| `.` | `ireko` | 19 |
| `./render` | `ireko.render` | 12 |
| `./svg` | `ireko.svg` | 1 |
| `./text` | `ireko.text` | 2 |
| `./shapes` | `ireko.shapes` | 1 |
| `./strategies/force` | `ireko.strategies` | 2 |

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `ireko.layout` | The boxes, the routes and the issues of a graph. |
| `ireko.grid, .radial, .tree, .layers, .columns` | A container with its strategy, its options and its children. |
| `ireko.strategies.layout` | The layout with an engine that also has the strategy `force`. |
| `ireko.svg.toSVG` | The SVG image of a layout, as a text. |
| `ireko.text.parse, .print` | The graph of a text, and the text of a graph. |
| `ireko.render.interpolate` | The frame at a time between two layouts. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The procedure `ireko.strategies.layout` is written by hand. The library gives an engine as an object with methods, so the procedure makes the engine for each call.

`irekoManifest`, `irekoRenderManifest`, `irekoSvgManifest`, `irekoTextManifest`, `irekoShapesManifest`, `irekoStrategiesForceManifest` give the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { irekoModule } from "@procedures/ireko";

const registry = createRegistry(irekoModule);
const root = { id: "system", layout: "grid", mode: "nested", children: [{ id: "web" }, { id: "api" }] };
const input = { root, edges: [{ source: "web", target: "api" }] };
const layout = await outputValue(await invokePath(["ireko", "layout"], { input }, { registry }));
```

## The functions with no procedure

10 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifests

After an update of `ireko`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package ireko
```

The command writes the manifests. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
