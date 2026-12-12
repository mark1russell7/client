# @procedures/optional-read

[![npm](https://img.shields.io/npm/v/@procedures/optional-read?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/optional-read)

The typed reads of the entry `/read` of [`@mark1russell7/optional`](https://www.npmjs.com/package/@mark1russell7/optional) as procedures. A read examines an unknown value, for example a parsed JSON body. It gives the value of the correct type, or no value. A decoder gives a `Result` with the path of the bad field. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the entry and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/optional-read @procedures/client
```

A host registers the procedures with `createRegistry(optionalReadModule)`, or with `import "@procedures/optional-read/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 25 procedures in the namespace `optional.read`, one for each function of the entry with JSON inputs and a JSON output. Each procedure has no effects: it reads nothing and writes nothing.

- The input is an object with one property for each parameter of the function, by its name. For example, `optional.read.textOf` takes `{ "value": { "id": "a1" }, "key": "id" }`.
- A read gives `null` when the function gives `undefined`, as a call over HTTP gives it.
- A decoder gives `{ "tag": "ok", "value": ... }` or `{ "tag": "err", "error": { "path": [...], "expected": ..., "found": ... } }`.
- The reader of `optional.read.readArray` and `optional.read.arrayOf` is a sub-program: one call of a pure procedure, as data. It reads the item as `{ "$ref": "value" }`.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.

`optionalReadManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { optionalReadModule } from "@procedures/optional-read";

const registry = createRegistry(optionalReadModule);
const output = await invokePath(["optional", "read", "numberOf"], { value: { durationMs: 2500 }, key: "durationMs" }, { registry });
const value = await outputValue(output);
```

## The functions with no procedure

5 functions of the entry have no procedure. The manifest gives each with its reason:

| Functions | Reason | The cause |
| --- | --- | --- |
| `decoderOf`, `decodeArray`, `decodeFields`, `decodeOneOf`, `decodeOptional` | `output-not-json` | The function gives a `Decoder`, which is a function. A procedure gives JSON. |

The decoders that these functions make for one type have a procedure: `decodeText`, `decodeNumber`, `decodeBoolean`, `decodeTime`, `decodeHttpTime` and `decodeRecord`.

## Update the manifest

After an update of `@mark1russell7/optional`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package optional-read
```

The command writes `src/manifest.ts`. It also raises the ratchet of the entry in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry in `wraps.unwrapped.json`.

The entry `/schema` of the library has no wrap yet. Its check of a value gives a function, so it needs a different form.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of `wraps.programs.json` uses a procedure of the wrap.

The program `duration-field-of-an-unknown-record` reads a number from a record with `optional.read.numberOf`. Then `optional` and `quantity` give its text. The check starts each program two times. The two results must be equal, and equal to the recorded result.

## License

MIT
