# @procedures/optional-schema

[![npm](https://img.shields.io/npm/v/@procedures/optional-schema?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/optional-schema)

The entry `/schema` of [`@mark1russell7/optional`](https://www.npmjs.com/package/@mark1russell7/optional) as procedures. The entry checks a value against a JSON Schema of draft 2020-12. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the entry and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/optional-schema @procedures/client
```

A host registers the procedures with `createRegistry(optionalSchemaModule)`, or with `import "@procedures/optional-schema/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 3 procedures in the namespace `optional.schema`. Each procedure has no effects: it reads nothing and writes nothing.

- `optional.schema.pointerText` gives the JSON Pointer of a path, for example the path of an error of `optional.read`.
- `optional.schema.checkSchema` checks one value against a schema in one call. It gives the value, the problems of the schema or the errors of the value. For a schema or a value of a different person, set `patterns` to `linear`. Set the limits `maxDepth`, `maxSteps` and `maxErrors` too. With `errors: "first"`, the check stops at the first bad field.
- `optional.schema.schemaDecoder` is one procedure with the inputs of two calls. It makes a decoder from a checker, and it decodes the input `value`. The checker is a sub-program: one call of a pure procedure, as data. It reads the value as `{ "$ref": "value" }`.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.

`optionalSchemaManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { optionalSchemaModule } from "@procedures/optional-schema";

const registry = createRegistry(optionalSchemaModule);
const output = await invokePath(["optional", "schema", "pointerText"], { path: ["items", 0, "id"] }, { registry });
const pointer = await outputValue(output); // "/items/0/id"
```

## The function with no procedure

`schemaChecker` gives a checker, and a checker is a function. JSON cannot carry it. The entry in `wraps.unwrapped.json` holds the decision. `optional.schema.checkSchema` gives the result of the check in one call.

## Update the manifest

After an update of `@mark1russell7/optional`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package optional-schema
```

The command writes `src/manifest.ts`. It also raises the ratchet of the entry in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry in `wraps.unwrapped.json`.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

The program `json-pointer-of-the-first-bad-item` of `packages/optional` decodes a list with `optional.read`. Then `optional.schema.pointerText` gives the JSON Pointer of the bad item. The check starts each program two times. The two results must be equal, and equal to the recorded result.

## License

MIT
