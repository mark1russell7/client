# @procedures/fs

## 0.79.1

### Patch Changes

- cfec49f: A host sets limits for the file procedures. `createFsModule()`, `confineToRoot()` and `confineFsProcedures()` have the option `limits`: `readBytes`, `hashBytes`, `writeBytes` and `entries`. The smaller of the limit of the host and the limit of the caller applies.
  
  `fs.hash` has the input `maxBytes`. `fs.readdir` and `fs.glob` have the input `maxEntries`.
  
  PATCH: new options, before 1.0.0.
- f6b75ec: Small faults of the file procedures and the file helpers:
  
  - `fs.read.json` removes a byte order mark at the start of the file. A file that is not JSON gives the code `ERR_FS_INVALID_JSON` with the path and the position, and the error shows no content.
  - The error of `fs.read`, `fs.hash`, `fs.write` and `fs.write.json` has the path of the call, also for an open file and for the temporary file of an atomic write.
  - Of the calls of `fs.mkdir` that start together for one path, only one gives `created: true`.
  - `fs.rm` removes a symlink whose path ends with a slash, and keeps its target. With a root, it can remove a symlink that goes out of the root.
  - `fs.watch` with a root gives no change of a place outside the root that a symlink goes to. With `recursive`, it also does not tell that such a symlink is new.
  - `fs.readdir` sorts the entries of each folder by name, and it reads the stats of 16 entries together. An entry that goes away during the call, or a symlink with no target, has no stats. A subfolder that goes away during the call has no entries. Before, the call failed.
  - `fs.read` takes a buffer of the size of the part to read. Before, each read took 1 MiB for each piece.
  - The exported functions `read`, `write`, `mkdir`, `rm`, `readdir`, `copy`, `move` and `glob` have the defaults of the schemas.
  - On macOS, two spellings of one path have one lock in `editFile()`.
  - The hold of a root stays until the last nested call ends. A lock with many waiters gives each turn in the same time.
  - `entryInRoot()` of `@procedures/fs/root` has the option `leadsOut`.
  - Deprecated: `confineFsProcedures()`. Use `confineToRoot()`.
  - Deprecated behaviour, which this release does not change. A later MINOR changes each one:
    - `fs.readdir` gives the type `other` for a symlink. The new type is `symlink`.
    - `editFile()` accepts an edit of the same file that its transform starts and does not wait for. Later, it is an error. Start that edit after the end of the outer edit.
    - `healNdjsonTail()` gives the exact length of a long line in `lineBytes`, and a line that starts the file can have one byte more than `maxLineBytes`. Later, `lineBytes` is a lower bound and not a limit to use, and each line has the same limit.
    - With a root, `fs.rm` removes a file whose path ends with a slash. Remove the slash.
- cfec49f: The file procedures tell what they read and wrote:
  
  - `fs.read` and `fs.read.json` have the option `allowMissing`: a missing file gives `null`, with no time between a check and the read.
  - `fs.write` replaces a file in one step. A file of another owner or group gets its bytes in place, so it keeps its owner. On Windows, a file that a program holds open also gets its bytes in place. The new mode `create` refuses an existing file. `fs.write.json` has the same mode.
  - `fs.write` gives the code `ERR_FS_BAD_CONTENT` for a content that is not correct hex or base64. Before, it wrote the part before the first bad character.
  - `fs.readdir` with stats gives an entry with no stats for a symlink that leads nowhere or a refused access, and continues.
  - `fs.watch` of a file continues after another file takes its name, and it ends with `ERR_FS_WATCH_GONE` when its folder goes away.
  - `editFile()` refuses a file that is not UTF-8 text, and it holds one lock for all names of a file.
  
  These points are deprecated, and a later version changes each of them:
  
  - `fs.exists` gives `false` for a path that the system does not let it examine. A later version gives the error of the system.
  - `fs.glob` takes groups such as `@(a|b)`, ranges such as `{1..3}` and classes such as `[[:lower:]]`. A later version refuses them.
  - An input drops a field that it does not know. A later version refuses such a field.
  
  PATCH: repairs and new options, before 1.0.0.
- cfec49f: The types have one entry, and the telemetry has no path and no content:
  
  - The new entry `@procedures/fs/types` has the input type, the output type and the schema of each procedure, and `FsClient`, the typed client of a handler. A call through `FsClient` shows a wrong field at compile time.
  - The error of a failed call gives its name and its code to the spans and the log records. The message with the path or with a part of the content goes only to the caller.
  
  PATCH: a new entry and a repair, before 1.0.0.
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7

## 0.79.0

### Minor Changes

- 1f7cb44: `fs.copy` and `fs.move` give the same tree, or they change nothing.
  
  - **Breaking:** with `overwrite`, a folder replaces a folder as a whole. Files that are only in the old folder are **removed**. Before, `fs.copy` kept them, and `fs.move` failed on one disk and kept them on a second disk.
  - **Breaking:** a copy into the root itself is refused with `FORBIDDEN`, because a copy replaces its destination.
  - **Breaking:** a copy keeps the times of each entry. Before, the copy had the time of the call.
  - **Breaking:** a symlink stays a symlink with the same target text. Before, a copy changed a relative target into an absolute path in the source. With `recursive: false`, it copied the file behind the symlink.
  - **Breaking:** a symlink at the destination of a copy is replaced, and its target does not change. The destination of a copy or a move refuses a pipe, a socket and a device.
  - **Breaking:** the error codes are the same for the two procedures: `EEXIST` for an existing destination, `EISDIR` and `ENOTDIR` for a file and a folder, and `EINVAL` for a folder in itself.
  - Fixed: without `overwrite`, two calls at the same time do not write over each other. The system refuses the second name.
  - Fixed: a copy or a move that fails or stops leaves no part, and the destination is as it was. Thus the same call can start again.
  - Fixed: a move to a second disk keeps the relative symlinks and the times. It deletes the source only after the whole copy has its name.
  - Fixed: a move of a hard link onto another link of the same file removes the old name. Before, the call gave no error and the old name stayed.
  
  Migration:
  
  1. Does your call of `fs.copy` with `overwrite: true` add files to a folder? Copy each entry of the source to its own destination.
  2. To copy into the root, do the same.
  3. To copy the file behind a symlink, give the path of that file.

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.5

## 0.78.0

### Minor Changes

- 7506b23: The file procedures under a root stay in the root for more kinds of path. Each refusal has the code `FORBIDDEN` and the reason `outside-root`.
  
  - **Breaking:** `fs.rm` and `fs.move` refuse the root itself, and `fs.write.json` refuses it as its file.
  - **Breaking:** `fs.rm`, `fs.move` and the destination of `fs.copy` refuse a symlink that is outside the root, also when it goes into the root.
  - **Breaking:** `confineToRoot()` refuses a name when a program reads another path than the check. This occurs for a `..` after a symlink.
  - `fs.glob` opens no folder outside the root. A wildcard or a brace group does not enter a symlink to a folder. The names before the first wildcard still can go through a symlink in the root.
  - One symlink that has no real path does not stop a search. `fs.glob` leaves it out.
  - `@procedures/fs/root` has the new functions `entryInRoot()` and `isSamePath()`.
  
  Migration for a host with a root:
  
  1. To empty the root, remove each of its entries, not the root itself.
  2. To replace the root folder, use the host process, not a procedure.
  3. Give each name without a `..` after a symlink.
  4. For the files behind a symlink in the root, give the names of the symlink: `link/**`, not `*/**`.
- 7506b23: Each file procedure can stop, and a slow call does not stop the calls of other folders.
  
  - **Breaking:** `fs.read`, `fs.read.json`, `fs.hash` and the source of `fs.copy` refuse a pipe, a socket and a device at once. `fs.write` and the destination of a copy of one file refuse a pipe and a socket. The error has the code `ERR_FS_NOT_A_FILE`.
  - **Breaking:** the wait of a call for its root has a limit of 60,000 milliseconds. At the limit, the call gives `TIMEOUT`. The new option `waitMs` of `createFsModule()`, `confineToRoot()` and `confineFsProcedures()` sets another limit.
  - Each procedure ends at the abort of the signal of its call, with the code `ABORTED`. It starts no new operation after the abort.
  - The hold covers one tree of folders. Calls of two different roots do not wait for each other.
  - `fs.read`, `fs.read.json` and `fs.hash` hold the root only until the file is open.
  - Two loaded copies of the package in one process share the hold of the roots, the keys of `withLock()` and the paths of `editFile()`.
  - `@procedures/fs/root` has the new function `holdRoot()`. `holdRoots()` accepts the options `places`, `signal`, `waitMs` and `procedure`.
  - Each wait for a root gives the span `root_hold.wait` and a measurement of `procedure.root_hold.wait.duration`.
  
  Migration:
  
  1. Read a pipe or a device with `node:fs`, not with `fs.read`.
  2. A host whose confined calls work for more than one minute, for example a clone, gives a larger `waitMs`.
  3. At the limit of the wait, a call changed nothing. Thus a client can start the same call again.

### Patch Changes

- Updated dependencies
  - @procedures/client@0.77.4

## 0.77.1

### Patch Changes

- 28ba78a: The atomic write of a file has one home, the entry `./atomic` of `@mark1russell7/files`.
  
  - `@procedures/fs/files` exports `writeFileAtomic()` and `writeFileAtomicSync()` from the home. The names and the options are the same.
  - A close of the temporary file that fails does not close the same descriptor two times.
  - The file stores of `@procedures/store` and the kept tiles of `@procedures/geo` use the function of the home. The program store now flushes its file to the disk before the rename.
  - An archive, a download of S3, a shot of a page and a copy of a database try the last rename again while Windows holds the target.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [d00f877]
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1

## 0.76.0

### Patch Changes

- b111fc9: The packages use `@mark1russell7/collections` 0.13.3, and its functions in place of three local copies.
  
  - `@procedures/lib` finds a cycle of packages with `stronglyConnectedComponents`. The local copy of the algorithm of Tarjan is gone.
  - `@procedures/eventlog` and `@procedures/mongo` split a list with `chunk`.
  - `@procedures/collections-graph` has four new procedures: `componentHeights`, `cyclicComponents`, `reachableCompact` and `postorder`. `@procedures/collections` has `collections.partsOf`.
  - `defaultEq` of the library changed: `NaN` equals `NaN`, as in a native `Map`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0

## 0.75.1

### Patch Changes

- 8fe605e: A file of a file store answers a query of DuckDB with no import.
  
  - `localFiles` of `@procedures/datastore/folder` copies files of a bucket to a folder, and gives the paths for a file table.
  - `writeFileAtomic` of `@procedures/fs/files` takes a stream of chunks too.
  - The capability lists take the words of a definition change with no rollback from the dialect.
  
  A patch: a feature before 1.0.0.
- @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- 613eae8: Four packages take `@mark1russell7/collections` `^0.12.6`, the range of the other packages: `@procedures/client` and `@procedures/mongo` (before: `^0.10.0`), `@procedures/fs` (before: `^0.11.1`) and `@procedures/dag` (before: `^0.11.3`). An install of these packages thus has one version of the library from them. The timer of a cache with a time to live does not keep a Node.js process alive (0.11.6), and the error of an event listener is a log record of OpenTelemetry (0.12.6).
  
  The manifest of `@procedures/dag` comes from 0.12.6. Its procedures and their schemas are equal. The README of `@procedures/collections` tells why storage, overlay and undo stay in that package.
  
  PATCH: a dependency update with no change of the API of these packages.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0

## 0.65.0

### Minor Changes

- ffb85af: Three limits are on by default: the depth of the nested calls, the nested calls in a call limit, and the size of a read.
  
  - Without `maxDepth`, a host refuses a nested call over the depth 64 with `FORBIDDEN` and the reason `depth`. Its handler does not start. Before, the handler started and the process wrote one warning. An explicit `maxDepth` of `invokeProcedure()`, `ProcedureServer` or `hostPolicy()` keeps its value.
  - The new option `maxDepth` of `ClientOptions` and `LocalTransportOptions` sets the depth limit of the local calls of a `Client` and of a `LocalTransport`.
  - A `CallLimit` without the field `nested` also takes the units of each nested call that it covers, as with `nested: true`. Before, it counted only the calls of a caller. The server writes no warning at the start.
  - Without `maxBytes`, `fs.read` and `fs.read.json` refuse a part over 16 MiB (16777216 bytes) with a `RangeError` and the code `ERR_FS_FILE_TOO_LARGE`. Before, the read loaded the whole file and wrote one warning. For a regular file, the error comes before the read.
  - This version removes the three warnings of the old defaults.
  
  ## Break
  
  A call that worked before can fail with a new default. Migration steps for the site and each app:
  
  1. Find each host with call trees deeper than 64. Give `maxDepth` to `hostPolicy()`, `ProcedureServer`, `invokeProcedure()`, `Client` or `LocalTransport`.
  2. Find each `CallLimit` without the field `nested`. To count only the calls of a caller, give it `nested: false`.
  3. Find each call of `fs.read` and `fs.read.json` for a part over 16 MiB. Give it a larger `maxBytes`.
  
  The warnings of the earlier patch versions show each place to change.
  
  ```ts
  const policy = hostPolicy({
    maxDepth: 256, // A deeper limit than the default 64
    limits: [{ ...writesPerTenant, nested: false }], // Only the calls of a caller take units
  });
  const log = await client.call(["fs", "read"], { path: "big.log", maxBytes: 64 * 1024 * 1024 });
  ```

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

- bdca30d: The warnings of the three old defaults name 0.65.0, the version that changes them. Version 0.64.0 keeps the old defaults: the depth of the nested calls has no limit, a `CallLimit` without the field `nested` counts only the calls of a caller, and `fs.read` loads the whole file without `maxBytes`.
- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- fdb89bc: The path, glob and walk functions of three packages move to their home, `@mark1russell7/files` (roadmap CLI-125).
  
  - `@procedures/fs`: `isInside` is a re-export of `@mark1russell7/files`. With `dot: true`, `fs.glob` uses `findEntriesAsync` of `@mark1russell7/files`, and its walk does not block the event loop.
  - `@procedures/fs`: with `dot: true`, an absolute pattern under `cwd` matches. Before, it matched nothing. The other matches do not change.
  - `@procedures/lib`: `expandHome` is a re-export of `@mark1russell7/files`. `findWorkspaceRoot` uses `findUp`.
  - `@procedures/archive`: the walk of `archive.create` uses `walk` of `@mark1russell7/files`. `portableLinkTarget` uses `toPosix`. The limits and the error codes do not change.
  - `@procedures/peer`: the range of `@mark1russell7/files` is `^0.0.4`, as in the other packages. The code does not change.
- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- 84d9551: The CHANGELOG of 0.60.1 names only the brace groups of `fs.glob` with `dot: true`. Version 0.60.1 also changed three results of `fs.glob` with `dot: true`. Tests hold these results.
  
  - A pattern `x/**` also gives the folder `x`, as `fs.glob` without `dot` does.
  - An ignore pattern keeps the walk out of a folder only when it matches the folder or each entry in it. Before 0.60.1, `**/.*` stopped the walk at each folder, and `a/?` stopped it at the folder `a`.
  - A pattern that starts with `./` matches. Before 0.60.1, it matched nothing.
  
  Migration for the site and each app: examine each call of `fs.glob` with `dot: true` and a pattern that ends in `/**`. To get the matches of 0.60.0, remove the match that is equal to the folder.
- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0

## 0.60.1

### Patch Changes

- 264e6a1: With `dot: true`, `fs.glob` uses the glob matcher of `@mark1russell7/files` for the pattern and each `ignore` entry. A brace group can hold a dot name, for example `{.git,node_modules}`. The matcher knows `*`, `**`, `?`, sets and brace groups.
- 11fcffb: `fs.temp` makes its folder in the base folder for each prefix. The prefix is only the start of the folder name, so the prefixes `.` and `..` also make a folder in the base folder. With a root, the base folder is `.tmp` of the root.
- e8e88ac: On Windows, the root check refuses a network or device path of another share before it opens the path.
  
  - A path that starts with two slashes (`\\host\share\name`, `//host/share/name`, `\\?\UNC\host\share\name` or `\\.\pipe\name`) is outside the root, unless the root is on the same share. The check gets `FORBIDDEN` with the reason `outside-root` and does not open the path.
  - `realPathIsInside()` gives false for such a path, and the root check of the git procedures does the same.
  - The new function `isOtherShare()` of the entry `@procedures/fs/root` gives this decision.
  - On other systems, nothing changes.
- a6fd4f3: `fs.read` and `fs.read.json` get the input `maxBytes`, the largest count of bytes that the read loads. `fs.read` also gets `offset` and `length` for a part of a file.
  
  - A part larger than `maxBytes` gives a `RangeError` with the code `ERR_FS_FILE_TOO_LARGE`. For a regular file, the error comes before the read.
  - The read loads pieces of 1 MiB from one open file. Thus the limit holds also for a pipe or a file of the system with no size.
  - Without `maxBytes`, the read loads the whole file, as before. The first read over 16 MiB in a process writes one warning.
  
  Migration before 0.64.0: version 0.64.0 sets 16 MiB as the default of `maxBytes`. A caller that reads larger files sets `maxBytes` to its own limit.
- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [a87cdda]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0

## 0.59.1

### Patch Changes

- c0ecfe0: The check of a path in a root and the operation on the path start in one hold of the roots. Thus the operation reads the links that the check read, for the calls of this process.
  
  - `fs.move`, `fs.copy`, `archive.extract` and each confined procedure that writes files or starts a process hold the roots alone. The other calls share the hold.
  - The calls get the hold in the order that they came. A nested call starts in the hold of its caller.
  - A call in a shared hold that starts a nested call that needs the hold alone gets an error. This nested call writes files, and its caller declares no file writes.
  - `holdRoots()` and `RootHoldMode` of `@procedures/fs/root`, and `rootHoldOf()` of `@procedures/fs`, give the hold to other packages.
  - `@procedures/fs` uses `rwLock()` of `@mark1russell7/collections`.
- Updated dependencies [425ea64]
- Updated dependencies [ea801cd]
- Updated dependencies [74ddeff]
- Updated dependencies [6513a83]
- Updated dependencies [8c69a74]
- Updated dependencies [74ddeff]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1

## 0.55.0

### Patch Changes

- 2918e97: Two security fixes:
  
  - `@procedures/shell`: on Windows, a program name with no folder starts only from a folder of `PATH`, never from the working folder of the call. Before, a call such as "run `git` in this cloned repository" started a `git.exe` from the top folder of the repository. When no folder of `PATH` has the program, the start fails with `ENOENT`, as for a missing program, and the error names the program as before. `taskkill` starts by its full path in the system folder, and `shell.which` gives a match from `PATH` only.
  - `@procedures/fs`: under a root, a link to a missing target is resolved against the real folder of the link. Before, the check resolved a relative target against the text of the path. When an earlier part of the path was a link to a folder, the check said "inside the root" for a write that went outside it. A `..` in a relative target follows the rule of the system: POSIX goes up from the real folder of the name before it, and Windows removes that name as text. The archive procedures and the other users of `@procedures/fs/root` get the same fix.
- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1

## 0.48.0

### Patch Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1

## 0.47.0

### Patch Changes

- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
  - @procedures/client@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0

## 0.35.1

### Patch Changes

- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0

## 0.34.0

### Minor Changes

- d4376c2: A path segment with a dot or a `%` comes back the same after a trip over the wire (roadmap CLI-75).
  
  Before, the method name of `["collections", "e2e.tabs", "find"]` was `collections.e2e.tabs.find`. The server read it back as four segments, so the call got `NOT_FOUND`. In this release, each segment encodes `%` as `%25` and then `.` as `%2E` before the join:
  
  - `pathToMethod(["collections", "e2e.tabs", "find"])` gives `{ service: "collections.e2e%2Etabs", operation: "find" }`, and `methodToPath()` gives the same path again.
  - `pathToKey()`, `keyToPath()`, the body path of an HTTP request and `server.call` use the same encoding.
  - The topic of a collection without a partition encodes the name too: `collectionChangeTopic("e2e.tabs")` gives `collections.e2e%2Etabs`. The topic of a partition already encoded the name (roadmap CLI-42).
  - The decode accepts `%2E` and `%2e`, and it keeps each other `%` sequence. A topic must have the canonical form.
  - A segment without `.` and `%` keeps its text. Thus the method names and the topics of such names do not change.
  
  The new exports `encodeSegment()`, `decodeSegment()`, `segmentsToTopic()` and `topicToSegments()` do the encoding. Use them. Do not join or split the segments yourself.
  
  Two collections thus do not have the same topic, and `ProcedureServer` accepts a storage of `a.b` next to partitions of `a` (before, roadmap CLI-57 and CLI-70 refused the two together). `CollectionTopicCollisionError` is deprecated, and no server throws it. A later release removes it.
  
  MINOR (breaking, pre-1.0): a name with `.` or `%` gets a new method name, a new registry key and a new topic. The MCP tool names do not change.
  
  The procedures `fs.read.json` and `fs.write.json` have the paths `["fs", "read", "json"]` and `["fs", "write", "json"]`. Before, their paths were `["fs", "read.json"]` and `["fs", "write.json"]`. With the encoding, those paths get the key `fs.read%2Ejson`, so the key `fs.read.json` of the callers does not find them. With three segments, the method name, the key and the MCP tool name stay the same.
  
  The command line of `mark` reads the longest path that names a procedure. Thus `mark fs read json a.json` starts `fs.read.json`, and `mark fs read notes.txt` starts `fs.read`.
  
  Migration:
  
  - Upgrade the clients and the servers of a name with `.` or `%` together.
  - A caller or a stored program that names the path as the list `["fs", "read.json"]` uses `["fs", "read", "json"]`, and `["fs", "write.json"]` becomes `["fs", "write", "json"]`. The text name `fs.read.json` and the MCP tool name `fs_read_json` do not change.
  - There is no D13 alias at the old list paths. No consumer uses the list form, and an alias would give the MCP tool name `fs_read_json` twice.
  - A host whose `expose`, policy or limit pattern names such a path in text uses the encoded form, for example `collections.e2e%2Etabs.*`.
  - An `mcpExclude` entry, an `expose` deny entry or a limit entry in the old raw form, for example `collections.e2e.tabs.drop`, does not match. The check compares the encoded key, so the procedure becomes visible, or the limit does not apply. Write each such entry in the encoded form, for example `collections.e2e%2Etabs.drop`.
  - A subscriber of a dotted collection uses `collectionChangeTopic(name)`. The raw topic `collections.a.b` is the topic of the partition `b` of `a`.
  - An app: read the collection of a topic with `collectionTopicPartition(topic)`, not with a pattern, for example `/^collections\.([^.]+)\./`.
  - Other apps: no change, if their collection names have no `.` and no `%`.

### Patch Changes

- fa1a61a: Less boilerplate in each procedure definition (dedupe review F1, tracker item O58).
  
  PATCH (pre-1.0): this change adds exports and deprecates names. It removes no export and changes no behavior.
  
  - `@procedures/client` has the new export `typed<T>()`. It is the one pass-through schema that gives only the type `T`.
  - `@procedures/client` has the new export `definePackage(name, procedures, requires?)`. It gives `{ module, register }` and registers nothing at the call. The new type `PackageDefinition` is its result.
  - `zodAdapter` is deprecated. `input()` and `output()` take each Standard Schema and infer its type, so a zod schema goes in directly.
  - `typedAnySchema` and `outputSchema` are deprecated. Use `typed<T>()`. They give the same pass-through schema.
  - The procedures of the packages give their zod schemas to `input()` and `output()` directly. The `.build() as AnyProcedure` casts are gone. The schemas, the types of the exports and the validation do not change.
  - `mark procedure new` writes `.input(<Name>InputSchema)` and `.output(<Name>OutputSchema)`, without `zodAdapter`.
  
  Migration:
  
  - Apps: no change at this time. The deprecated names work until the next MINOR.
  - Before the next MINOR, replace `zodAdapter<T>(schema)` with `schema`. To keep the check of a schema against a type, write `const schema: z.ZodType<T> = ...`.
  - Before the next MINOR, replace `typedAnySchema<T>()` and `outputSchema<T>()` with `typed<T>()`.
  - A parse-only object (`{ parse }`) in `zodAdapter` becomes a Standard Schema with a `~standard` property.
- 67a53ea: The atomic writes use `writeFileAtomic()` of `@procedures/fs/files` (dedupe review F3, tracker item O59).
  
  PATCH (pre-1.0): this change is internal. It changes no export and no signature.
  
  - `fs.write.json`, the file store of `@procedures/schedule`, the manifest of `mark` and the `current.json` record of `@procedures/node/fresh-bundle` replace their own temporary file and rename with `writeFileAtomic()` or `writeFileAtomicSync()`.
  - Each write now flushes the file to the disk. On Windows, a locked target gets more tries of the rename, for 2 seconds.
  - A replaced file keeps the permissions of the old file. A symlink target stays a symlink, and the write goes to the file of the link.
  - The temporary file has the name `.<name>.<16 hex digits>.tmp` in the folder of the target.
  - `@procedures/schedule`, `@procedures/mark` and `@procedures/node` declare `@procedures/fs` in `dependencies`.
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6

## 0.27.5

### Patch Changes

- 2daba21: Sync forms, the last line, the name of the temporary file and a clearer error for a long line in `@procedures/fs/files` (roadmap O52, the feedback of an app).
  
  PATCH: new functions, new options and a new optional field of a result before 1.0.0. No default changes.
  
  - `writeFileAtomicSync(path, data, options?)` is the sync form of `writeFileAtomic()`, with the same steps. On Windows, it tries the rename of a locked target again for `renameRetryMs`, with a short wait of `Atomics.wait()` between the tries.
  - `healNdjsonTailSync(path, options?)` is the sync form of `healNdjsonTail()`, with the same repairs, result and errors.
  - The new option `lastLine: true` of the two heal functions adds `lastLine` to the result: the last complete line after the repair, without its newline, or `undefined` for a file without a complete line. The function reads it from the tail only. Without the option, the heal of a file that ends in a newline still reads one byte.
  - The error of a last line longer than `maxLineBytes` is still a `RangeError`. It now has the code `ERR_NDJSON_LINE_TOO_LONG` (the export `NDJSON_LINE_TOO_LONG`) and the fields `path`, `lineBytes` and `maxLineBytes`. Its text gives the length, the limit and the option, and tells that `Infinity` turns the limit off. To give the length, the function reads back to the start of the line, without a copy in memory.
  - The new option `tempName(target)` of `writeFileAtomic()`, `writeFileAtomicSync()` and `editFile()` gives the name of the temporary file. A name with `/` or `\` is a `TypeError` with the code `ERR_INVALID_ARG_VALUE`. The default name stays `.<name>.<16 hex digits>.tmp`.
  - When the group and the others cannot read the final file, the temporary file now starts with the mode `0o600`. Then the function sets the final mode before the rename.
  - The async and the sync forms share one set of steps, so their edge cases are the same.
- @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4

## 0.27.3

### Patch Changes

- 194cdfb: Four file helpers in the new entry `@procedures/fs/files` (roadmap O51). The package root exports them too.
  
  PATCH: new exports before 1.0.0. No export or behavior changes.
  
  - `writeFileAtomic(path, data, options?)` writes a temporary file in the folder of the target, flushes it and renames it over the target. After a failure, it removes the temporary file. The file keeps the permissions of the target, unless `mode` is set. On Windows, it tries the rename again after `EPERM`, `EACCES` or `EBUSY` for `renameRetryMs` (2000 by default), and it does not flush the folder.
  - `healNdjsonTail(path, options?)` repairs the end of an append-only NDJSON file after a crash. It reads only the last line from the end. It cuts off a part of a line with `ftruncate`, and it adds the newline to a complete last record. It gives `{ action: "none" | "truncated" | "newline", bytes, size }`.
  - `KeyedLock` and `withLock(key, fn, options?)` let one caller at a time hold a key in the process. The waiters get the key in the order of their calls. With `ifHeld: "skip"`, the call gives `{ ran: false }` when the key has a holder. A `signal` stops a wait. A key without a holder uses no memory.
  - `editFile(path, transform, options?)` reads a file, waits for `transform` and writes the result with `writeFileAtomic()`, one edit at a time for each path. A missing file gives `initial` or `undefined`. The same text or `undefined` writes nothing.
  
  An app has copies of these helpers (`TODO(@procedures)`). It can use the package after the release.
- @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2

## 0.9.1

### Patch Changes

- b5db4d8: Under the root of the files of a host, the `git.*` procedures are confined, not refused (roadmap R33, tracker item O35). Without a root, nothing changes. PATCH: a procedure that the root refused now works in the root.
  
  - The core: `ProcedureContext.fsRoot` is the root of a confined call. `confineToRoot()` of `@procedures/fs` gives it to the handler of each confined procedure and of each program procedure.
  - The working folder `cwd` of each `git.*` procedure must be in the root, and its default is the root. The pathspecs, the `path` of `git.blame` and of the worktree procedures, and the `dest` of `git.clone` must be in the root too.
  - Under a root, git runs with `GIT_CEILING_DIRECTORIES` at the parent of the root, so it finds no repository above the root. The configuration of the system does not apply. The global configuration has only `user.name`, `user.email` and `init.defaultBranch` of the host.
  - The `-c` options turn off the hooks (an empty `core.hooksPath`) and `core.fsmonitor`. Only the transports https, http, ssh and git are permitted. Git does not go into a submodule.
  - Before the first command in a folder, git examines the repository. A repository outside the root (through a `.git` file or an alternate object folder), a repository with submodules, and a configuration key that starts a program are refused: `filter.*`, `diff.external`, `core.sshCommand`, `credential.helper`, `include.path` and the others. The error names each key.
  - `git.clone` and `git.remote.set` refuse a URL with `::` under a root.
  - `@procedures/git` now depends on `@procedures/fs` (for the rules of `@procedures/fs/root`).
- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1

## 0.8.0

### Patch Changes

- 90ea741: `confineToRoot(registry, root)` confines each procedure of a registry to a root (roadmap R33). The `fs.*` procedures get the handlers of `createFsModule({ root })`. Each other procedure gets the decision of `rootDecisionOf()`: the root examines the path inputs of its `metadata.fsRoot`, or it refuses the procedure with `FORBIDDEN` and the reason `outside-root`. A procedure without rules is refused when its effects are not known, name `fs`, or write `process`.
  
  The new entry `@procedures/fs/root` has the rules of the root without the procedures. `inRoot()` takes an optional base folder, and `resolveRoot()` an optional name for its error. `confineFsProcedures()` does not change.
- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0

## 0.5.0

### Minor Changes

- a47bee6: The hosts can confine the file procedures to a root (roadmap R33).
  
  - `confineFsProcedures(registry, root)` of `@procedures/fs` replaces the handler of each `fs.*` procedure of a registry with the handler of `createFsModule({ root })`. It adds no procedure. A nested `fs.*` call of another procedure is confined too. The root must be a folder that exists.
  - `mark --fs-root <folder>` confines the `fs.*` procedures of each mode and host of `mark`: a command, the REPL, `--server`, `serve` and `mcp`. Give the flag before the command.
  - A `mark` command uses a CLI server only when the server has the same root. The lockfile of `@procedures/peer` has the new field `fsRoot`, and `findServer()` compares it.
  - `procedure-server --fs-root <folder>` and `mark serve --fs-root <folder>` confine the procedures of the server.
  - The MCP server reads `MCP_FS_ROOT`, and `mark mcp` has the flag `--fs-root`. `fs` is not a tool namespace, so the tools do not change.
  - A path outside the root gives `FORBIDDEN` with the reason `outside-root`. A procedure that reads files with `node:fs`, or that starts a program, is not confined.
  - `@procedures/lib/cli-flags` has the global flags `--fs-root` and `--events`, and the field `repeatable`.

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0

## 0.4.0

### Minor Changes

- 3d76cb7: `fs.copy` refuses an existing destination without `overwrite`: the error has the code `EEXIST`, and the copy changes nothing. This applies to a file and to a folder, with `recursive` true or false. Before, the default copy (`recursive: true`) kept an existing file, merged a folder into an existing folder, and reported success. With `overwrite`, the copy replaces the files at the destination, as before.

### Patch Changes

- Updated dependencies [d919678]
- Updated dependencies [057d69a]
- Updated dependencies [b2a1a1e]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [057d69a]
- Updated dependencies [afd6a19]
- Updated dependencies [057d69a]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0

## 0.3.0

### Minor Changes

- f23c7ad: Four file procedures (roadmap R44). `fs.write.json` writes a value as JSON through a file that it renames at the end. `fs.hash` gives the hash of a file. `fs.temp` makes a temporary folder. `fs.watch` gives the changes of a file or folder as a stream without an end. With `createFsModule({ root })`, each path stays in the root, and `fs.temp` makes its folders in the folder `.tmp` of the root.
- bc70357: The file procedures can have a root (roadmap R33). `createFsModule({ root })` gives the procedures of `fsModule`, and each path of each input must be in the root folder. A relative path starts at the root. Without a root, the procedures operate as before.
  
  The procedures refuse a path that goes up with `..`, an absolute path outside the root and another drive. They also refuse a symlink or a junction that goes out of the root. The error has the code `FORBIDDEN` and the new reason `outside-root` (the type `ForbiddenReason` of `@procedures/client`). For a path that does not exist, the check uses the real path of the nearest existing folder. `registerFsProcedures(registry, { root })` takes the root too.

### Patch Changes

- 3c40d2d: The root of the file procedures accepts a path by its real path. On Windows, a folder can have a short 8.3 name (`RUNNER~1`) and a long real name. A path that used the short name was refused when the root was a link.
- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [a70d445]
- Updated dependencies [bc70357]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [d81d0ed]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1

## 0.2.0

### Minor Changes

- 76d0d64: **Breaking:** an import of a package registers nothing. The `./register` entry of a package registers its procedures, and the procedures of the modules that they need, in the global registry (ARCHITECTURE-PROPOSALS-2026-10, P9).
  
  - `import "@procedures/git"` gives the exports and registers nothing. Use `import "@procedures/git/register"`, or give `gitModule` (`@procedures/git/module`) to `createRegistry()`.
  - `import "@procedures/client/register"` registers the control flow (`client.chain` and the others) and `procedure.define`/`get`/`list`/`delete`. `createRegistry()` adds them to each new registry, as before. The new `registerClientProcedures(registry?)` does the same for any registry.
  - Each `register<Name>Procedures(registry?)` function is in the module of its package, takes a registry (the global one by default) and registers the modules that the package requires. `registerBridge` (splay) and `register` (store) are now `registerSplayProcedures` and `registerStoreProcedures`. The old names stay for one version.
  - `sideEffects` names only `./dist/register.js`, so a bundler can drop the rest of a package.
  - The bundles require `clientModule`, so `@procedures/bundle-mcp/register` gives the whole tool surface.
  - `lib new` makes `src/module.ts` and a root without side effects, and `procedure new` adds procedures to the module.

### Patch Changes

- Updated dependencies [0cf4bea]
- Updated dependencies [44d3e30]
- Updated dependencies [76d0d64]
  - @procedures/client@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
