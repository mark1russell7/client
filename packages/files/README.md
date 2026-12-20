# @procedures/files

[![npm](https://img.shields.io/npm/v/@procedures/files?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/files)

The functions of [`@mark1russell7/files`](https://www.npmjs.com/package/@mark1russell7/files) as procedures: paths, glob matching, file walks and URL paths. Each procedure is a typed call, an MCP tool and a CLI command.

No procedure is written by hand. The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function.

## Install

```bash
pnpm add @procedures/files @procedures/client
```

A host registers the procedures with `createRegistry(filesModule)`, or with `import "@procedures/files/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 20 procedures in the namespace `files`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

Most procedures have no effects. These procedures have one:

| Procedure | Effect | Under a host root |
| --- | --- | --- |
| `findUp` | It reads the disk. | The host refuses it: the search goes up to parent folders. |
| `findFiles`, `findFilesAsync`, `findEntries`, `findEntriesAsync` | They read the disk. | The host refuses them: the folders are fields of `options`. |
| `expandHome`, `resolvePath` | They read the home folder. | No change. |

`filesManifest` gives the names, the schemas and the effects of each procedure.

## The functions with no procedure

5 functions of the library have no procedure. The manifest gives each one with its reason:

| Function | Reason | The cause |
| --- | --- | --- |
| `compileIgnore` | `output-not-json` | The result is a list of rules, and each rule holds a RegExp. |
| `globToRegExp` | `output-not-json` | The result is a RegExp. |
| `isIgnored` | `input-not-json` | It needs the rules of compileIgnore, and each rule holds a RegExp. |
| `isIgnoredPath` | `input-not-json` | It needs the rules of compileIgnore, and each rule holds a RegExp. |
| `walk` | `output-not-json` | It gives one entry at a time. |

## The other entries of the library

The root of the library also exports the functions of `/glob`, `/ignore`, `/mode` and `/url-path`. Thus the procedures of the root cover these entries.

The entry `/archive` reads and writes ZIP archives in memory. It has no procedure, because each of its functions holds bytes and the generator has no codec for bytes. For ZIP files on disk, use `archive.list`, `archive.extract` and `archive.create` of `@procedures/archive`.

The file `archive.unwrapped.json` has one decision for each function of `/archive`. A test fails when the library adds an entry or a function of `/archive` with no decision.

## Update the manifest

After an update of `@mark1russell7/files`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package files
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
