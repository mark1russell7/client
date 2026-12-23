# @procedures/ste-lint

[![npm](https://img.shields.io/npm/v/@procedures/ste-lint?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/ste-lint)

The functions of [`@mark1russell7/ste-lint`](https://www.npmjs.com/package/@mark1russell7/ste-lint) as procedures: the lint of prose, its configuration, its dictionary and its reports. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/ste-lint @procedures/client
```

A host registers the procedures with `createRegistry(steLintModule)`, or with `import "@procedures/ste-lint/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 16 procedures in the namespace `steLint`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

The procedures `steLint.findConfigFile`, `steLint.loadConfig` and `steLint.loadDictionary` read files. The other procedures read nothing and write nothing.

- A host with a file root refuses `steLint.findConfigFile` and `steLint.loadConfig`. They can read a folder outside the root.
- `steLint.loadDictionary` and `steLint.parseDictionary` give a handle of the dictionary, which the procedures `steLint.dictionary.*` use.

`steLintManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

| Function | Reason |
| --- | --- |
| `buildLexicon` | Its result holds a class instance. `steLint.lintText` makes the lexicon from a configuration. |
| `getRule` | Its result is a rule with the method `check`. |
| `runCli` | It needs functions for its output. |

The entries `./core` and `./code` have only functions of the root entry.

## Update the manifest

After an update of `@mark1russell7/ste-lint`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package ste-lint
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
