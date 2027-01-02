# @procedures/files

[![npm](https://img.shields.io/npm/v/@procedures/files?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/files)

The functions of [`@mark1russell7/files`](https://www.npmjs.com/package/@mark1russell7/files) as procedures: paths, glob matching, file walks, archives and URL paths. Each procedure is a typed call, an MCP tool and a CLI command.

The generator of `@procedures/compiler` reads the types of the library and writes `src/manifest.ts`. Thus a procedure cannot drift from its function. Three procedures are written by hand: `files.findEntriesReport`, `files.path.formatPath` and `files.path.parsePath`.

## Install

```bash
pnpm add @procedures/files @procedures/client
```

A host registers the procedures with `createRegistry(filesModule)`, or with `import "@procedures/files/register"` for the global registry. The package root and `./module` register nothing.

## Procedures

The package has 25 procedures in the namespace `files`, 6 procedures in `files.archive` and 6 procedures in `files.path`.

- The input is an object with one property for each parameter of the function, by its name.
- The JSON Schemas of the input and the output come from the types. The descriptions come from the doc comments.
- An output of `undefined` is `null`, as in JSON.

Most procedures have no effects. These procedures have one:

| Procedure | Effect | Under a host root |
| --- | --- | --- |
| `findUp` | It reads the disk. | The host refuses it: the search goes up to parent folders. |
| `findFiles`, `findFilesAsync`, `findEntries`, `findEntriesAsync` | They read the disk. | The host refuses them: the folders are fields of `options`. |
| `findEntriesReport` | It reads the disk. | The host refuses it: a pattern can name a path outside the root. |
| `expandHome`, `resolvePath` | They read the home folder. | No change. |

`filesManifest`, `filesArchiveManifest` and `filesPathManifest` give the names, the schemas and the effects of each procedure.

## The paths that a walk left out

`files.findEntriesReport` gives the entries of `files.findEntries`, and a second list: each path that the walk left out. Each path has a reason:

| Reason | The cause |
| --- | --- |
| `skipped` | The name of the folder is in the option `skip`, for example `node_modules`. |
| `ignored` | An ignore pattern matches the path. |
| `link` | The walk does not enter a link that it finds. |
| `kind` | The entry has a kind that the walk does not give. |
| `missing` | No entry is at the path. |
| `unreadable` | The system refused the read. The field `code` has the code of the error. |

An unreadable folder does not end this walk. It ends the walk of `files.findEntries`.

## The functions with no procedure

5 functions of the root entry and 5 functions of `/archive` have no procedure. The manifest gives each one with its reason:

| Function | Reason | The cause |
| --- | --- | --- |
| `compileIgnore` | `output-not-json` | The result is a list of rules, and each rule holds a RegExp. |
| `globToRegExp` | `output-not-json` | The result is a RegExp. |
| `isIgnored` | `input-not-json` | It needs the rules of compileIgnore, and each rule holds a RegExp. |
| `isIgnoredPath` | `input-not-json` | It needs the rules of compileIgnore, and each rule holds a RegExp. |
| `walk` | `output-not-json` | It gives one entry at a time. |
| `streamZipEntry` and `streamZipEntryFrom` of `/archive` | `output-not-json` | They give the bytes of one entry as a stream of chunks. |
| `writeZipChunks` of `/archive` | `input-not-json` | It takes and gives streams of chunks. |
| `listZipEntriesFrom` of `/archive` | `overlay` | Its source is an object with a function that reads bytes. |
| `zipFileSource` of `/archive` | `input-not-json` | It takes the open handle of a file. |

## The other entries of the library

The root of the library also exports the functions of `/glob`, `/ignore`, `/mode` and `/url-path`. Thus the procedures of the root cover these entries.

The entry `/archive` reads and writes ZIP archives in memory, and it reads the headers of tar archives. Its procedures take and give bytes as a list of integers from 0 to 255:

| Procedure | What it does |
| --- | --- |
| `files.archive.crc32` | It gives the CRC-32 of bytes. |
| `files.archive.listZipEntries` | It gives the record of each entry of an archive, with its kind and its mode. It inflates no data. |
| `files.archive.listTarEntries` | It gives the record of each entry of a tar or tar.gz archive, with its kind and its mode. |
| `files.archive.readZipEntries` | It gives the name, the kind, the mode, the bytes and the time of each entry. |
| `files.archive.writeZipEntries` | It writes an archive of the entries of the input. |
| `files.archive.findEscapes` | It gives each entry that leaves the folder of an extract, by its name or by a link, with the reason. |

A read gives a typed error for an archive that is not valid or too large. For ZIP files on disk, use `archive.list`, `archive.extract` and `archive.create` of `@procedures/archive`.

The entry `/path` has paths as lists of steps. `files.path.joinPaths`, `files.path.parentPath` and `files.path.isPrefixPath` operate on the lists. `files.path.readPath` reads the value of a document at a path.

`files.path.formatPath` gives the text of a path, and `files.path.parsePath` reads it. The field `form` names the text form:

| Form | The text of `["a b", "0"]` |
| --- | --- |
| `json-pointer` | `/a b/0` |
| `dot` | `a b.0` |
| `url` | `/a%20b/0` |
| `posix` | `a b/0` |
| `absolute-posix` | `/a b/0` |

A text that is not in the form gives `{ "tag": "err", "error": "…" }`. A step that the form cannot hold gives the error `PATH_NOT_HELD`. The message has the index of the step, and not its text.

The entries `/atomic`, `/structure` and `/text-cache` have no procedure. The file `wraps.entries.json` gives the reasons. To write a JSON file in one step, use `fs.write.json` of `@procedures/fs`.

The file `wraps.unwrapped.json` has one decision for each function with no procedure. The check fails when the library adds a function or an entry with no decision.

## Update the manifest

After an update of `@mark1russell7/files`, start this command from the root of the repository:

```bash
node scripts/wraps.ts generate --package files
```

CI starts `node scripts/wraps.ts check`. The check fails when the manifest is not current, or when the count of the functions with a procedure falls.

## License

MIT
