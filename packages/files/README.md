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

The package has 20 procedures in the namespace `files` and 4 procedures in the namespace `files.archive`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

Most procedures have no effects. These procedures have one:

| Procedure | Effect | Under a host root |
| --- | --- | --- |
| `findUp` | It reads the disk. | The host refuses it: the search goes up to parent folders. |
| `findFiles`, `findFilesAsync`, `findEntries`, `findEntriesAsync` | They read the disk. | The host refuses them: the folders are fields of `options`. |
| `expandHome`, `resolvePath` | They read the home folder. | No change. |

`filesManifest` and `filesArchiveManifest` give the names, the schemas and the effects of each procedure.

## The functions with no procedure

5 functions of the root entry and one function of `/archive` have no procedure. The manifest gives each one with its reason:

| Function | Reason | The cause |
| --- | --- | --- |
| `compileIgnore` | `output-not-json` | The result is a list of rules, and each rule holds a RegExp. |
| `globToRegExp` | `output-not-json` | The result is a RegExp. |
| `isIgnored` | `input-not-json` | It needs the rules of compileIgnore, and each rule holds a RegExp. |
| `isIgnoredPath` | `input-not-json` | It needs the rules of compileIgnore, and each rule holds a RegExp. |
| `walk` | `output-not-json` | It gives one entry at a time. |
| `streamZipEntry` of `/archive` | `output-not-json` | It gives the bytes of one entry as a stream of chunks. |

## The other entries of the library

The root of the library also exports the functions of `/glob`, `/ignore`, `/mode` and `/url-path`. Thus the procedures of the root cover these entries.

The entry `/archive` reads and writes ZIP archives in memory. Its procedures take and give bytes as a list of integers from 0 to 255:

| Procedure | What it does |
| --- | --- |
| `files.archive.crc32` | It gives the CRC-32 of bytes. |
| `files.archive.listZipEntries` | It gives the record of each file of an archive. It inflates no data. |
| `files.archive.readZipEntries` | It gives the name, the bytes and the time of each file. |
| `files.archive.writeZipEntries` | It writes an archive of the files of the input. |

A read gives a typed error for an archive that is not valid or too large. For ZIP files on disk, use `archive.list`, `archive.extract` and `archive.create` of `@procedures/archive`.

The file `wraps.unwrapped.json` has one decision for each function with no procedure. The check fails when the library adds a function or an entry with no decision.

## Update the manifest

After an update of `@mark1russell7/files`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package files
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
