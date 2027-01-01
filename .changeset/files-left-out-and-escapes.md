---
"@procedures/files": minor
---

This release has breaking changes. The range of `@mark1russell7/files` goes from `^0.0.13` to `^0.2.0`, and the procedures follow its functions.

New procedures:

- `files.findEntriesReport` gives the entries of a walk and each path that the walk left out, with the reason. An unreadable folder does not end this walk.
- `files.archive.findEscapes` gives each entry of an archive that leaves the folder of an extract. `files.archive.listTarEntries` gives the entries of a tar archive.
- `files.pathInside`, `files.pathKey`, `files.pathKeys` and `files.nameKey` give a path below a folder and the keys for a comparison of paths.
- `files.path.joinPaths`, `files.path.parentPath`, `files.path.isPrefixPath` and `files.path.readPath` operate on paths as lists of steps.

Each entry of `files.archive.listZipEntries` and `files.archive.readZipEntries` has a `kind` and a `mode`. The limit `folders` also gives the folders.

To move:

- `files.findEntries` enters a folder that a pattern names, also `node_modules`, an ignored folder or a link. Name that folder in no pattern to leave it out.
- `files.findFiles` gives no files for a pattern below a file, where it gave an error. It gives an error for a named path that the system does not let it read.
- A glob with more than 4,096 alternatives or wildcards gives an error. Divide such a glob.
- A ZIP name with no UTF-8 flag is UTF-8 or code page 437, where it was Latin-1. An archive with bytes that its records do not count gives the error `bad-record`.
- A ZIP64 archive gives its entries, where it gave the error `zip64`. To keep the old limit, count the entries and the bytes.

MINOR: changed results of the procedures, before 1.0.0.
