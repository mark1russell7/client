# @procedures/quantity

[![npm](https://img.shields.io/npm/v/@procedures/quantity?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/quantity)

The functions of [`@mark1russell7/quantity`](https://www.npmjs.com/package/@mark1russell7/quantity) as procedures: amounts in typed units, the conversions between units, sums and means, and the text of an amount. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function. Only the three procedures of the schemas are written by hand.

## Install

```bash
pnpm add @procedures/quantity @procedures/client
```

A host registers the procedures with `createRegistry(quantityModule)`, or with `import "@procedures/quantity/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 35 procedures in the namespace `quantity`, one for each function of the library with JSON inputs and a JSON output. It also has 3 procedures in the namespace `quantity.schema`. Each procedure has no effects: it reads nothing and writes nothing.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- A `Quantity` is `{ value, unit }`, for example `{ "value": 1500, "unit": "ms" }`.
- An exact factor is a `bigint` in the library. A procedure gives it as a decimal string.
- `quantity.multiplyUnits` and `quantity.divideUnits` cancel the units that two amounts share: `USD/wk` times `wk` is `USD`.
- A count of decimal places (`decimals` or `digits`) is a whole number, and 100 at most. Another count gives `VALIDATION_ERROR` before the function starts.
- A negative `decimals` of `quantity.round` rounds to tens or hundreds. The least is -100.
- A conversion between two units of different kinds throws an error. The procedure `whyNotConvertible` gives the reason as text.

`quantityManifest` gives the names, the schemas and the effects of each procedure.

## The schemas

The entry `/schema` of the library gives Zod schemas. These procedures give the JSON Schema of draft 2020-12 of the same schemas. The input `kinds` limits the units, for example to `time`.

| Procedure | The schema accepts |
| --- | --- |
| `quantity.schema.unitSchema` | A canonical unit. |
| `quantity.schema.quantitySchema` | An amount with its unit. The options `positive` and `nonnegative` limit the amount. |
| `quantity.schema.extentSchema` | An amount with its unit, or `infinite` for no limit. |

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { quantityModule } from "@procedures/quantity";

const registry = createRegistry(quantityModule);
const output = await invokePath(["quantity", "convert"], { amount: { value: 1500, unit: "ms" }, to: "s" }, { registry });
const value = await outputValue(output);
```

## The functions with no procedure

4 functions and one namespace of the library have no procedure:

| Function | The cause |
| --- | --- |
| `unitSystem` | The result holds `lookupAtom`, a function. |
| `rationals` | It is a namespace of the functions of `@mark1russell7/rational`. Each one has its procedure under `rational`. |
| `multiply`, `divide` | The library does not describe the fields `value` and `unit` of the result. The two functions wait for that text. |
| `isQuantitySchema` of `/schema` | The input is a Zod schema, an object with methods. |

## Update the manifest

After an update of `@mark1russell7/quantity`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package quantity
```

The command writes `src/manifest.ts` and the files of `src/manifests`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

The release train starts the root script `release-train:update` after it updates a general package. When the check fails, the script starts `node scripts/wraps.ts generate` for all wraps.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

The programs of the files `wraps.programs.json` use the procedures of the pure wraps, also across libraries. A program is in the package of its root call. The check starts each program two times. The two results must be equal, and equal to the recorded result.

## License

MIT
