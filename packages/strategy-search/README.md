# @procedures/strategy-search

[![npm](https://img.shields.io/npm/v/@procedures/strategy-search?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/strategy-search)

The functions of [`@mark1russell7/strategy-search`](https://www.npmjs.com/package/@mark1russell7/strategy-search) as procedures. They give Pareto dominance and ranks, the checks of objectives and options, and the runs of a search over a strategy space. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a generated procedure cannot drift from its function. Three streaming procedures are written by hand. They use the generated procedures.

## Install

```bash
pnpm add @procedures/strategy-search @procedures/client
```

A host registers the procedures with `createRegistry(strategySearchModule)`, or with `import "@procedures/strategy-search/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 13 procedures in the namespace `strategy.search`. 10 are generated, one for each function of the library with JSON inputs and a JSON output. 3 are streams of a search. Each procedure has no effects: it reads nothing and writes nothing.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- A function parameter is a sub-program: one call of a pure procedure, with `"$when": "$never"`. For example, the `evaluate` option of `sweep` is `{ "$proc": ["my", "measure"], "input": { "config": { "$ref": "config" } }, "$when": "$never" }`.
- `sweep`, `evolve` and `greedy` give the full record of the run in one result.

`strategySearchManifest` gives the names, the schemas and the effects of each generated procedure.

## The streams of a search

A run can have many rows. These procedures take the input of the run with one result, and they give its record in parts.

| Procedure | First items | Last item |
| --- | --- | --- |
| `strategy.search.sweepStream` | `{ "kind": "row", "row": ..., "config": ... }`, one for each row | `{ "kind": "end", "run": ... }`, the record with no `rows` and no `configs` |
| `strategy.search.evolveStream` | the same form, with the `generation` of each row | the same form |
| `strategy.search.greedyStream` | `{ "kind": "pick", "pick": ... }`, one for each pick | `{ "kind": "end", "run": ... }`, the record with no `picks` |

Each stream uses the procedure with one result through `ctx.client`, so the search stays in the library. The functions of the library give the record only at the end of a run. Thus the first item comes after the run ends, and the stream shows no progress during the run.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { strategySearchModule } from "@procedures/strategy-search";

const registry = createRegistry(strategySearchModule);
const output = await invokePath(["strategy", "search", "paretoRanks"], { points: [[3, 5], [1, 7], [4, 6]], goals: ["min", "min"] }, { registry });
const value = await outputValue(output);
```

## The functions with no procedure

Each function of the home has a procedure. `crowdingDistances` gives `Infinity` to each of the two ends of each objective. JSON has no number that is not finite, so the procedure gives the string `"Infinity"`. The field `nonFinite` of the overlay in `wrap.json` sets this codec for each number of the manifest.

## Update the manifest

After an update of `@mark1russell7/strategy-search`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package strategy-search
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

## License

MIT
