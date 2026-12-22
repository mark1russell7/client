# @procedures/vex-domains

[![npm](https://img.shields.io/npm/v/@procedures/vex-domains?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/vex-domains)

The functions of the root entry of [`@mark1russell7/vex-domains`](https://www.npmjs.com/package/@mark1russell7/vex-domains) as procedures. The procedure `vex.domains.schemaOf` gives the field paths of a list of JSON documents, with the kinds of each field and its count of documents. A Vex formula calculates the schema. The procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/vex-domains @procedures/client
```

A host registers the procedures with `createRegistry(vexDomainsModule)`, or with `import "@procedures/vex-domains/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 1 procedure in the namespace `vex.domains`. It has no effects: it reads nothing and writes nothing.

- The input of `schemaOf` is `{ docs }`, a list of JSON values. The procedure skips a document that is not an object.
- The output is a list of records `{ path, kinds, count }`, in the order of the first occurrence of each path.

The other exports of the root entry are domains, classes and constants of Vex. They are not functions, so they have no procedure. The entry `./quantity` is in `@procedures/vex-domains-quantity`.

`vexDomainsManifest` gives the name, the schemas and the effects of the procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { vexDomainsModule } from "@procedures/vex-domains";

const registry = createRegistry(vexDomainsModule);
const output = await invokePath(["vex", "domains", "schemaOf"], { docs: [{ id: 1 }, { id: "2" }] }, { registry });
const value = await outputValue(output);
```

## Update the manifest

After an update of `@mark1russell7/vex-domains`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package vex-domains
```

The command writes `src/manifest.ts`. It also raises the ratchet of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls. Each function with no procedure needs an entry with an item id in `wraps.unwrapped.json`.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So `node scripts/wraps.ts check` also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of a `wraps.programs.json` uses a procedure of the wrap. The file can be in a different wrap package.

## License

MIT
