# @procedures/highways

[![npm](https://img.shields.io/npm/v/@procedures/highways?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/highways)

The functions of [`@mark1russell7/highways`](https://www.npmjs.com/package/@mark1russell7/highways) as procedures. The library routes the edges of a graph around its boxes. The edges of one group can share a way, as the lanes of a highway do. The library also has curves, zoom levels and measures of the routes. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifest. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/highways @procedures/client
```

A host registers the procedures with `createRegistry(highwaysModule)`, or with `import "@procedures/highways/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 568 generated procedures in the namespace `highways`.

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `highways.route` | The route of each edge of a graph, with the strategy of a key. |
| `highways.strategies` | The strategies with their keys, their options and their default values. |
| `highways.routePortfolio` | The best result of several strategies, with the trace of the pick. |
| `highways.roundedCurve, .toSvgPath` | The curve of a route, and its SVG text. |
| `highways.measureQuality` | The ink, the crossings, the bends and the clearance of the routes. |
| `highways.laneRoutes` | One lane for each edge of a shared way. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The procedures `highways.route` and `highways.strategies` are written by hand. The library gives a strategy as an object with a method, so a call names it by its key.

`highwaysManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { highwaysModule } from "@procedures/highways";

const registry = createRegistry(highwaysModule);
const graph = {
  nodes: [
    { id: "a", box: { x: 0, y: 0, w: 80, h: 40 } },
    { id: "b", box: { x: 240, y: 120, w: 80, h: 40 } },
  ],
  edges: [{ id: "ab", source: { node: "a" }, target: { node: "b" } }],
};
const { routes } = await outputValue(await invokePath(["highways", "route"], { graph, strategy: "router/corners" }, { registry }));
```

## The functions with no procedure

108 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifest

After an update of `@mark1russell7/highways`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package highways
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
