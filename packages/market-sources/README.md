# @procedures/market-sources

[![npm](https://img.shields.io/npm/v/@procedures/market-sources?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/market-sources)

The functions of [`@mark1russell7/market-sources`](https://www.npmjs.com/package/@mark1russell7/market-sources) as procedures. The library reads the answers of seller and price services: Azure, plan lists of cloud providers, average consumer prices, Best Buy, Digi-Key, eBay and Kroger. It gives them as the offers of the package `@procedures/market`. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes the manifest. Thus a generated procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/market-sources @procedures/client
```

A host registers the procedures with `createRegistry(marketSourcesModule)`, or with `import "@procedures/market-sources/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 41 generated procedures in the namespace `market.sources`.

A generated procedure has no effects: it reads nothing and writes nothing. The three procedures `azurePrices`, `plans` and `blsAverages` read the network.

| Procedure | What it gives |
| --- | --- |
| `market.sources.azurePrices` | The prices of Azure services for a filter, from the public price service. |
| `market.sources.plans` | The plans of Linode or Vultr with the price of each region. |
| `market.sources.blsAverages` | The average consumer prices of food items in the United States. |
| `market.sources.blsRequest, .azurePricesUrl` | A request as data, for a host with its own HTTP client. |
| `market.sources.parseEbaySearch, .parseBestBuyProducts` | The offers in an answer of a seller. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- The three network procedures are written by hand. The input names your application in `userAgent`, and no input takes a host or a key.
- One request is in progress for each host, with a rest between two requests. `createMarketSourcesModule({ fetch, pace })` takes the `fetch` and the pace of the host.
- The statistics service permits 25 queries in a day. The gate stops at 20, and then the answer has `retryAt`.
- Each answer has the `terms` of its source. Read them before you keep or show the data.

`marketSourcesManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { marketSourcesModule } from "@procedures/market-sources";

const registry = createRegistry(marketSourcesModule);
const input = { filter: { serviceName: "Virtual Machines", armRegionName: "eastus" }, userAgent: "my-app/1.0 (me@example.org)" };
const prices = await outputValue(await invokePath(["market", "sources", "azurePrices"], input, { registry }));
```

## The functions with no procedure

8 functions have no generated procedure. JSON cannot carry a function, a class instance or an object with methods. The file `wraps.unwrapped.json` gives the reason for each one.

The clients of Azure, BLS and the plan lists have a hand-written procedure. The clients of Best Buy, Digi-Key, eBay and Kroger have none, because each one needs a key. Send their requests in your host, and give each answer to its parser.

## Update the manifest

After an update of `@mark1russell7/market-sources`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package market-sources
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
