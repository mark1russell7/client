# @procedures/stack-setup

[![npm](https://img.shields.io/npm/v/@procedures/stack-setup?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/stack-setup)

The functions of [`@mark1russell7/stack-setup`](https://www.npmjs.com/package/@mark1russell7/stack-setup) as procedures: the setup inside a host, from the records of a system stack. They give the shell script of a host, the faults of a setup layer and the order of its profiles. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes the manifests. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/stack-setup @procedures/client
```

A host registers the procedures with `createRegistry(stackSetupModule)`, or with `import "@procedures/stack-setup/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 28 procedures in the namespace `stack.setup`, and one in `stack.setup.schema`. Each procedure has no effects: it reads nothing and writes nothing. No procedure starts a script on a host.

| Procedure | What it gives |
| --- | --- |
| `stack.setup.setupScript` | The POSIX shell script of one host, or the faults of the gate. |
| `stack.setup.checkSetup` | The faults of a layer against its stack. |
| `stack.setup.profileOrder` | The profiles of one host, in the order of the needs. |
| `stack.setup.installAnswer` | The answer file of the installer of a host. |
| `stack.setup.schema.parseSetup` | The layer from a JSON record, or each fault of its form. |

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. A named type has one definition in `$defs`.
- A script holds the names of its variables, but not their values. The procedure `installAnswer` takes the values of the variables, and its answer file holds them. Keep its input and its output out of a log.

`stackSetupManifest` and `stackSetupSchemaManifest` give the names, the schemas and the effects of each procedure.

## Example

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { stackSetupModule } from "@procedures/stack-setup";

const layer = {
  schema: "setup/1",
  profiles: [{ name: "base", part: "host-a", hosts: ["host-a"], steps: [{ kind: "package", id: "packages", manager: "apt", names: ["curl"] }] }],
};
const stack = { schema: "stack/1", parts: [{ id: "host-a", kind: "host", name: "The host" }] };

const registry = createRegistry(stackSetupModule);
const output = await invokePath(["stack", "setup", "setupScript"], { layer, stack, host: "host-a" }, { registry });
const script = await outputValue(output);
```

## The functions with no procedure

Each function of the root entry and of the entry `./schema` has a procedure. The entry `./add-on` has no procedures: its function gives an object with methods, and JSON cannot carry them.

## Update the manifests

After an update of `@mark1russell7/stack-setup`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package stack-setup
```

The command writes `src/manifest.ts` and `src/manifests/schema.ts`. It also raises the ratchets of the library in `wraps.coverage.json`. CI starts `node scripts/wraps.ts check`. The check fails when a manifest is not current, or when the count of the functions with a procedure falls.

## The gate of a pure wrap

The wrap is pure: its `wrap.json` has `"pure": true`. So the check also examines these conditions:

- Each procedure has no effects.
- The field `client.browser` lists `.`, `./module` and `./register`.
- A program of `wraps.programs.json` uses a procedure of the wrap.

## License

MIT
