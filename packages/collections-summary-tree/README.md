# @procedures/collections-summary-tree

[![npm](https://img.shields.io/npm/v/@procedures/collections-summary-tree?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/collections-summary-tree)

The summary tree of the entry `/summary-tree` of [`@mark1russell7/collections`](https://www.npmjs.com/package/@mark1russell7/collections) as procedures. A summary tree is a persistent sequence of leaves with a summary of each part. Examples are a rope of text, or a list of numbers with their sum. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the entry and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/collections-summary-tree @procedures/client
```

A host registers the procedures with `createRegistry(collectionsSummaryTreeModule)`, or with `import "@procedures/collections-summary-tree/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 19 procedures in the namespace `collections.summaryTree`, one for each function of the entry but two.

- A tree holds the functions of its spec, so it is not JSON. The procedure `of` keeps the tree in the handle scope of the caller and gives a handle: `{ "handle": "<id>" }`. The kind of the handle is `@mark1russell7/collections#SummaryTreeRecord`.
- The other procedures take the handle in the property `tree`. A procedure that changes a tree gives a new handle, and the first tree does not change. `handle.list` gives the open trees, and `handle.close` closes one.
- A call with no handle scope fails with `NOT_ACCEPTABLE`. An MCP session, a WebSocket connection and a scope in the process keep handles. An HTTP call keeps them until its end.
- The functions of the spec are sub-programs: one call of a pure procedure, as data. For example, `monoid.combine` can call `rational.add`, so each summary is an exact fraction.
- `concat`, `insert` and `splice` take a list of leaves or a handle of a tree. Two trees join only when they have the same spec. Each call of `of` makes a new spec, so a tree joins a tree that comes from it, for example its slice.
- `leaves` gives a list of the leaves. A tree with more than 100,000 leaves is an error.
- A result that is undefined in the function is `null` in JSON. An example is the result of `at` at an index that is not in the tree.

`collectionsSummaryTreeManifest` gives the names, the schemas and the effects of each procedure. `of` writes the handle scope. The other procedures read it, and the changes also write it.

## Example

```ts
import { createRegistry, HandleScope, invokePath, outputValue } from "@procedures/client";
import { collectionsSummaryTreeModule } from "@procedures/collections-summary-tree";
import { rationalModule } from "@procedures/rational";

const registry = createRegistry(collectionsSummaryTreeModule, rationalModule);
const handles = new HandleScope();
const call = async (name: string, input: unknown) =>
  outputValue(await invokePath(["collections", "summaryTree", name], input, { registry, handles }));

// The summary of each part is the exact sum of its leaves
const spec = {
  monoid: {
    empty: { n: "0", d: "1" },
    combine: { $proc: ["rational", "add"], input: { a: { $ref: "left" }, b: { $ref: "right" } }, $when: "$never" },
  },
  measure: { $proc: ["rational", "fromNumber"], input: { value: { $ref: "leaf" } }, $when: "$never" },
};
const tree = await call("of", { spec, leaves: [3, 1, 4, 1, 5] });
const longer = await call("append", { tree, leaves: [9] });
const sum = await call("summary", { tree: longer }); // { n: "23", d: "1" }
await handles.end();
```

## The functions with no procedure

- `splitAt` and `split` give a pair of trees. The generator makes a handle only of a tree at the top of a result. `slice` gives each part as a handle.

Each of the two has an entry in `wraps.unwrapped.json`.

## Update the manifest

After an update of `@mark1russell7/collections`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package collections-summary-tree
```

The command writes `src/manifest.ts`. It also raises the ratchet of the entry in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
