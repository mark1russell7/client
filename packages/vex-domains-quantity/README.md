# @procedures/vex-domains-quantity

[![npm](https://img.shields.io/npm/v/@procedures/vex-domains-quantity?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/vex-domains-quantity)

The functions of the entry `./quantity` of [`@mark1russell7/vex-domains`](https://www.npmjs.com/package/@mark1russell7/vex-domains) as procedures. The procedure `vex.domains.quantity.isQuantityValue` tells if a value is a quantity of the quantity domain of Vex. A quantity has a finite `value` and a canonical `unit`. The procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/vex-domains-quantity @procedures/client
```

A host registers the procedures with `createRegistry(vexDomainsQuantityModule)`, or with `import "@procedures/vex-domains-quantity/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 1 procedure in the namespace `vex.domains.quantity`. It has no effects: it reads nothing and writes nothing.

- The input is `{ u }`, with a JSON value of each kind.
- The output is `true` when the value is a quantity of the domain, for example `{ "value": 155, "unit": "mm" }`.

The domain `QuantityDomain` is not a function, so it has no procedure. The procedures of `@procedures/quantity` do the unit arithmetic.

`vexDomainsQuantityManifest` gives the name, the schemas and the effects of the procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { vexDomainsQuantityModule } from "@procedures/vex-domains-quantity";

const registry = createRegistry(vexDomainsQuantityModule);
const output = await invokePath(["vex", "domains", "quantity", "isQuantityValue"], { u: { value: 155, unit: "mm" } }, { registry });
const value = await outputValue(output);
```

## Update the manifest

After an update of `@mark1russell7/vex-domains`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package vex-domains-quantity
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

## License

MIT
