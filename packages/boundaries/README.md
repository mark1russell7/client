# @procedures/boundaries

[![npm](https://img.shields.io/npm/v/@procedures/boundaries?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/boundaries)

The functions of [`@mark1russell7/boundaries`](https://www.npmjs.com/package/@mark1russell7/boundaries) as procedures: the import rules of a workspace for dependency-cruiser, from its package.json files. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/boundaries @procedures/client
```

A host registers the procedures with `createRegistry(boundariesModule)`, or with `import "@procedures/boundaries/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 16 procedures in the namespace `boundaries`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

`boundaries.lockedVersions` reads the versions of a lockfile text. `boundaries.lessStrictPackages` names the versions that a policy does not permit without a vet.

The procedures `boundaries.boundaries`, `boundaries.workspacePackages`, `boundaries.defaultOptions` and `boundaries.parserOptions` read files. The other procedures read nothing and write nothing.

A host with a file root refuses `boundaries.boundaries` and `boundaries.workspacePackages`. Their globs can name a folder outside the root.

`boundariesManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

Each function of the library has a procedure.

## Update the manifest

After an update of `@mark1russell7/boundaries`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package boundaries
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
