# @procedures/collections-graph

[![npm](https://img.shields.io/npm/v/@procedures/collections-graph?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/collections-graph)

The graph functions of the entry `/graph` of [`@mark1russell7/collections`](https://www.npmjs.com/package/@mark1russell7/collections) as procedures. They give shortest paths, alternative paths, critical paths and schedules of tasks. They also give strongly connected components, the minimum hitting set, the reliability of a network and the order of stops with time windows. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the entry and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/collections-graph @procedures/client
```

A host registers the procedures with `createRegistry(collectionsGraphModule)`, or with `import "@procedures/collections-graph/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 17 procedures in the namespace `collections.graph`, one for each function of the entry. Each procedure has no effects: it reads nothing and writes nothing.

JSON has no number that is not finite. So `Infinity`, `-Infinity` and `NaN` are the strings `"Infinity"`, `"-Infinity"` and `"NaN"` in each input and output. For example, with no time windows, the field `slack` of each visit of `stopOrder` is `"Infinity"`. The field `nonFinite` of the overlay in `wrap.json` sets this codec.

- The input is an object with one property for each parameter of the function, by its name. For example, `collections.graph.shortestPath` takes `{ "edges": [{ "from": "a", "to": "b", "weight": 2 }], "from": "a", "to": "b" }`.
- A `Map` in an output is a list of `[key, value]` entries, and a `Set` is a list.
- An `Int32Array` in an output is a list of numbers, for example the field `of` of `strongComponentsCompact`. An `ArrayLike` in an input is a list, for example the fields `start` and `targets` of `strongComponentsCompact`.
- The output of `strongComponentsCompact` is an input of `componentHeights` and `cyclicComponents`. The first gives the order of a schedule, and the second gives the components with a cycle.
- `reachableCompact` gives a list with 1 for each node that a set of nodes reaches, and 0 for each other node. `postorder` gives a node after the nodes that it reaches.
- A property whose value can be undefined can be absent, for example the field `resource` of a task of `listSchedule` with no resource.
- A function in an input is a sub-program: one call of a pure procedure, as data. For example, each operation of the `ring` of `twoTerminalReliability` can call a procedure of `@procedures/rational`, so the reliability is an exact fraction.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.

`collectionsGraphManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { collectionsGraphModule } from "@procedures/collections-graph";

const registry = createRegistry(collectionsGraphModule);
const edges = [
  { from: "a", to: "b", weight: 2 },
  { from: "b", to: "c", weight: 1 },
  { from: "a", to: "c", weight: 4 },
];
const output = await invokePath(["collections", "graph", "shortestPath"], { edges, from: "a", to: "c" }, { registry });
const path = await outputValue(output);
```

## The functions with no procedure

Each function of the entry has a procedure. The manifest has no exemption.

## Update the manifest

After an update of `@mark1russell7/collections`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package collections-graph
```

The command writes `src/manifest.ts`. It also raises the ratchet of the entry in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry in `wraps.unwrapped.json`.

The entry `/summary-tree` has its procedures in [`@procedures/collections-summary-tree`](../collections-summary-tree). The other entries of the library, for example `/layers`, have no wrap yet.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

The program `shortest-route-by-great-circle-distance` gives the shortest route from Boston to Washington. `geo` gives the distance of each road in kilometres, and `collections.graph.shortestPath` gives the path. The check starts each program two times. The two results must be equal, and equal to the recorded result.

## License

MIT
