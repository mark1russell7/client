# @procedures/market

[![npm](https://img.shields.io/npm/v/@procedures/market?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/market)

The functions of [`@mark1russell7/market`](https://www.npmjs.com/package/@mark1russell7/market) as procedures: products, offers, sizes and price history. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/market @procedures/client
```

A host registers the procedures with `createRegistry(marketModule)`, or with `import "@procedures/market/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 33 procedures in the namespace `market`. The other entries of the library have namespaces of their own:

- `market.plan.*` has 4 procedures: the candidates of a buy list, an order in a budget, and a buy plan for a need.
- `market.supplies.*` has 17 procedures: the catalog checks, the food energy and the water of a buy list, and the cost of a food plan.

Each procedure has these rules:

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.
- A callback is a sub-program: one call of a pure procedure as data. For example, the field `max` of `market.supplies.supplyWants` can call `market.supplies.kitMax`.

No procedure reads or writes a file or the network. The procedure `citedSchema` takes a handle of a schema and gives one.

Thus it reads and writes the handle scope of its caller, and the wrap is not pure.

`marketManifest`, `marketPlanManifest` and `marketSuppliesManifest` give the names, the schemas and the effects of each procedure.

## The functions with no procedure

Each function of the library has a procedure.

## Update the manifest

After an update of `@mark1russell7/market`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package market
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
