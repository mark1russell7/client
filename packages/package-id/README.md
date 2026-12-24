# @procedures/package-id

[![npm](https://img.shields.io/npm/v/@procedures/package-id?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/package-id)

The functions of [`@mark1russell7/package-id`](https://www.npmjs.com/package/@mark1russell7/package-id) as procedures: package URLs, version ranges and version order. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/package-id @procedures/client
```

A host registers the procedures with `createRegistry(packageIdModule)`, or with `import "@procedures/package-id/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 26 procedures in the namespace `packageId`. It also has 7 procedures in the namespace `packageId.lockfile`, from the entry `/lockfile` of the library.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.
- A `Map` is a list of its entries in JSON, and a `Set` is a list of its values. An example is the result of `packageId.lockfile.parsePnpmLock`.

The procedures `packageId.lockfile.*` read a `pnpm-lock.yaml` as text. `closureChange` gives the packages that a new lockfile adds, removes or changes for a list of importers.

Each procedure has no effects: it reads nothing and writes nothing.

`packageIdManifest` and `packageIdLockfileManifest` give the names, the schemas and the effects of each procedure.

## The functions with no procedure

Each function of the library has a procedure.

## Update the manifest

After an update of `@mark1russell7/package-id`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package package-id
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
