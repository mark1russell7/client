# @procedures/generators

[![npm](https://img.shields.io/npm/v/@procedures/generators?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/generators)

The functions of [`@mark1russell7/rigor-generators`](https://www.npmjs.com/package/@mark1russell7/rigor-generators) as procedures: seeds, hashes, canonical JSON, distributions and the shrink of a failed point. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/generators @procedures/client
```

A host registers the procedures with `createRegistry(generatorsModule)`, or with `import "@procedures/generators/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 37 procedures in the namespace `generators`, one for each function of the library with JSON inputs and a JSON output. Each procedure has no effects: it reads nothing and writes nothing.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type, for example `DistributionSpec`, has one definition in `$defs`.
- A function parameter is a sub-program: one call of a pure procedure, as data. The `keyOf` of `stablePick` is an example. The function `fails` of `shrinkPointAsync` can give a promise. Its sub-program gives the value.
- A function that gives a function is one procedure with the inputs of the two calls. For example, `generators.mulberry32` takes `{ "seed": 7 }`, makes the generator and calls it one time. `generators.sampler` takes `spec` and `u`.
- The type of the result of `coveringRows` is a generic mapped type. Its schema comes from the constraint of the type: an array of objects.
- A parameter `r` of the type `Random` is a constructed input. Its value is the input of `random`, for example `{ "seed": 7 }`.
- The parameter `value` of `sha256Hex` has the type `string | Uint8Array`. The procedure takes a text or a list of bytes, each an integer from 0 to 255. The inputs `{ "value": "abc" }` and `{ "value": [97, 98, 99] }` give the same hash.

## Constructed inputs

A `Random` is an object with methods, so it is not JSON. The function `random(seed)` makes it from JSON.

- Before each call, the procedure makes a new `Random` with `random(seed)`. Thus two calls with the same seed give the same value.
- The parameter `source` of `random` is a function that gives a function. A sub-program gives only JSON, so the input has no `source`.
- Two functions give a `Random`: `random` and `randomOf`. The field `overlay.constructors` of `wrap.json` names `random`.

```ts
const output = await invokePath(["generators", "latinHypercube"], { n: 5, d: 3, r: { seed: 7 } }, { registry });
```

`generatorsManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { generatorsModule } from "@procedures/generators";

const registry = createRegistry(generatorsModule);
const output = await invokePath(["generators", "deriveSeed"], { seed: 7, label: "run" }, { registry });
const seed = await outputValue(output);
```

## The functions with no procedure

5 functions of the library have no procedure. The manifest gives each with its reason:

| Functions | Reason | The cause |
| --- | --- | --- |
| `random`, `randomOf` | `function-parameter` | The parameter `source` is a function that gives a function. The result is a `Random`, a constructed input of the other procedures. |
| `distributionOf` | `output-not-json` | The result is a `Distribution`: an object with methods. |
| `remainderQuantile` | `input-not-json` | The input `d` is a `Distribution`: an object with methods. |
| `createSha256` | `output-not-json` | The result is a `Sha256`: an object with the methods `update` and `digest`. |

## Update the manifest

After an update of `@mark1russell7/rigor-generators`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package generators
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

The release train starts the root script `release-train:update` after it updates a general package. When the check fails, the script starts `node scripts/wraps.ts generate` for all wraps.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

The programs of the files `wraps.programs.json` use the procedures of the pure wraps, also across libraries. A program is in the package of its root call. The check starts each program two times. The two results must be equal, and equal to the recorded result. An update of a library can change a result on purpose. Then start `node scripts/wraps.ts generate` with no `--package`. Give the reason in the pull request.

## License

MIT
