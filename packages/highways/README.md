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

The package has 789 generated procedures and 4 hand-written procedures in the namespace `highways`.

Each procedure has no effects: it reads nothing and writes nothing.

| Procedure | What it gives |
| --- | --- |
| `highways.route` | The route of each edge of a graph, with the strategy of a key. |
| `highways.strategies` | The strategies with their keys, their options and their default values. |
| `highways.families` | The families of generated boards, with their dimensions. |
| `highways.board` | The board of a family, a seed and the values of the dimensions. Its graph goes to `highways.route`. |
| `highways.routePortfolio` | The best result of several strategies, with the trace of the pick. |
| `highways.roundedCurve, .toSvgPath` | The curve of a route, and its SVG text. |
| `highways.measureQuality` | The ink, the crossings, the bends and the clearance of the routes. |
| `highways.laneRoutes` | One lane for each edge of a shared way. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The first four procedures are written by hand. The library gives a strategy and a family as objects with methods, so a call names them.
- A refused input gives the error `VALIDATION_ERROR` with the path of the field, for example `graph.nodes[2].box.w` or `options.margin`. The text names no id of the graph.

### Each strategy has a key

`highways.route` takes each key of `highways.strategies`. A strategy of the step `group`, `room` or `curve` gives no routes. Then a second strategy carries it, and the field `carrier` of the list names that one.

| Step | Carrier | What the result adds |
| --- | --- | --- |
| `group` | `router/sections` | The zoom levels of the groups. |
| `room` | `whole/pipeline` | `board`: the graph with its moved boxes. |
| `curve` | `router/corners` | `curves`: the segments of the curve of each route. |

An option that takes a strategy takes its key. The options of that strategy go into the option next to it:

```json
{ "strategy": "router/sections", "options": { "group": "group/kd", "groupOptions": { "cap": 4 } } }
```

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

## Traces and metrics

Each call of a hand-written procedure gives an internal span, one point of the histogram `highways.call.duration` in seconds, and one log record for a failure. `@procedures/client` adds the span of the caller and the histogram `rpc.client.call.duration`. The signals go through `@opentelemetry/api`: with no provider, each call is a no-op.

| Attribute of the span | Value |
| --- | --- |
| `highways.strategy` | The key of the strategy. |
| `highways.boxes`, `highways.edges` | The count of the boxes and of the edges of the graph. |
| `highways.routes` | The count of the routes of the result. |
| `highways.family` | The name of the family of a generated board. |

No signal holds an id of the graph. The library itself has no telemetry.

## The speed of a call

The command `bench/route-gate.ts` times `highways.route` against the router of the library. It uses a graph with 10 boxes and one with 40 boxes. A call can take at most 1.5 times the time of the library. `@mark1russell7/rigor-bench` gives the verdict, with a second run of the library as the noise.

The command reads a clock, so start it on a computer with no other work. Build the package and its dependencies first. Then use this command in `packages/highways`:

```bash
node --import tsx bench/route-gate.ts
```

With `--times 2`, each call routes the graph two times, and the command must fail. The tests of the package give the gate made-up times. In CI, one test also reads the clock, and it fails only when a call is too slow. A read with too much noise writes a warning into the summary of the job. No workflow starts the command yet.

## The functions with no procedure

142 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

## Update the manifest

After an update of `@mark1russell7/highways`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package highways
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
