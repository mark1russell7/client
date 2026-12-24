# @procedures/collections-testing

[![npm](https://img.shields.io/npm/v/@procedures/collections-testing?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/collections-testing)

The checks of the entry `/testing` of [`@mark1russell7/collections`](https://www.npmjs.com/package/@mark1russell7/collections) as procedures. The entry has the checks of a contract suite: a deep equality of JSON values, the text of a value, and two checks that throw. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the entry and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/collections-testing @procedures/client
```

A host registers the procedures with `createRegistry(collectionsTestingModule)`, or with `import "@procedures/collections-testing/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The procedures are in the namespace `collections.testing`. They have no effects.

- `show` gives the text of a value for a message.
- `same` fails when two values are not deeply equal. The order of the keys of an object has no weight. The order of the items of an array has weight. `holds` fails when a condition is false. The message of the error is the message of the check of the home, so a program can stop at the first check that fails.

The comparison with no error is `collections.deepEq` of [`@procedures/collections`](../client-collections/README.md).

`collectionsTestingManifest` gives the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { collectionsTestingModule } from "@procedures/collections-testing";

const registry = createRegistry(collectionsTestingModule);
const call = async (name: string, input: unknown) => outputValue(await invokePath(["collections", "testing", name], input, { registry }));

await call("show", { value: { a: 1, b: [2] } }); // {"a":1,"b":[2]}
await call("same", { actual: [1, 2], expected: [2, 1], what: "the order" }); // fails: the order: expected [2,1], got [1,2]
```

## Update the manifest

After an update of `@mark1russell7/collections`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package collections-testing
```

The command writes `src/manifest.ts`. It also raises the ratchet of the entry in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
