# @procedures/archive

## 0.78.1

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0

## 0.78.0

### Minor Changes

- 7506b23: A call holds only its own root folder. Calls of two different roots do not wait for each other.
  
  - **Breaking:** the wait of a call for its root has a limit of 60,000 milliseconds. At the limit, the call gives `TIMEOUT`. Before, it waited with no limit.
  - The wait of an archive procedure also ends at the abort of the signal of its call.
  
  Migration: an archive call waits before its work, so a client can start it again after `TIMEOUT`. A call of a store in a folder can wait for each of its steps. Read the state of the store before you start such a write again.

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0

## 0.77.1

### Patch Changes

- 28ba78a: The atomic write of a file has one home, the entry `./atomic` of `@mark1russell7/files`.
  
  - `@procedures/fs/files` exports `writeFileAtomic()` and `writeFileAtomicSync()` from the home. The names and the options are the same.
  - A close of the temporary file that fails does not close the same descriptor two times.
  - The file stores of `@procedures/store` and the kept tiles of `@procedures/geo` use the function of the home. The program store now flushes its file to the disk before the rename.
  - An archive, a download of S3, a shot of a page and a copy of a database try the last rename again while Windows holds the target.
- Updated dependencies [2405872]
- Updated dependencies [28ba78a]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/fs@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/fs@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/fs@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/fs@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- 694fe81: The list of a tar or tar.gz archive is `listTarEntries` of `@mark1russell7/files/archive`, and the local reader is gone. The list refuses an archive that two tar programs read in two ways. An error of one entry now names the entry. The limit of bytes of an extract also counts the extended headers of the archive, which hold long names.
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/fs@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/fs@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/fs@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/fs@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/fs@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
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
  - @procedures/fs@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/fs@0.74.1

## 0.74.0

### Patch Changes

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
  - @procedures/fs@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/fs@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
  - @procedures/fs@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/fs@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/fs@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/fs@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/fs@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/fs@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/fs@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/fs@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/fs@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/fs@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/fs@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/fs@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/fs@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/fs@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/fs@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/fs@0.70.3

## 0.70.2

### Patch Changes

- 71e46d7: The packages use `tar` 8 (8.0.4), which fixes CVE-2026-140252 (GHSA-25mm-r35j-6hgm). The list of a tar archive uses the new reader `entries` of `tar` 8. The procedures do not change.
- @procedures/client@0.70.2
  - @procedures/fs@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/fs@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/fs@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/fs@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/fs@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/fs@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/fs@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/fs@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/fs@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/fs@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/fs@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/fs@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/fs@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/fs@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/fs@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/fs@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/fs@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/fs@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/fs@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/fs@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/fs@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/fs@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/fs@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10
  - @procedures/fs@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/fs@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/fs@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/fs@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/fs@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/fs@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/fs@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/fs@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/fs@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/fs@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/fs@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/fs@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/fs@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/fs@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/fs@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/fs@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/fs@0.62.1

## 0.62.0

### Patch Changes

- fdb89bc: The path, glob and walk functions of three packages move to their home, `@mark1russell7/files` (roadmap CLI-125).
  
  - `@procedures/fs`: `isInside` is a re-export of `@mark1russell7/files`. With `dot: true`, `fs.glob` uses `findEntriesAsync` of `@mark1russell7/files`, and its walk does not block the event loop.
  - `@procedures/fs`: with `dot: true`, an absolute pattern under `cwd` matches. Before, it matched nothing. The other matches do not change.
  - `@procedures/lib`: `expandHome` is a re-export of `@mark1russell7/files`. `findWorkspaceRoot` uses `findUp`.
  - `@procedures/archive`: the walk of `archive.create` uses `walk` of `@mark1russell7/files`. `portableLinkTarget` uses `toPosix`. The limits and the error codes do not change.
  - `@procedures/peer`: the range of `@mark1russell7/files` is `^0.0.4`, as in the other packages. The code does not change.
- Updated dependencies [14f61a7]
- Updated dependencies [fdb89bc]
  - @procedures/client@0.62.0
  - @procedures/fs@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [84d9551]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/fs@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [6dbc47e]
- Updated dependencies [663465c]
- Updated dependencies [264e6a1]
- Updated dependencies [11fcffb]
- Updated dependencies [66585f5]
- Updated dependencies [511d820]
- Updated dependencies [02a7074]
- Updated dependencies [265f41c]
- Updated dependencies [e8e88ac]
- Updated dependencies [a87cdda]
- Updated dependencies [a6fd4f3]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/fs@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/fs@0.60.0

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
- Updated dependencies [c0ecfe0]
- Updated dependencies [6cc8f0e]
  - @procedures/client@0.59.1
  - @procedures/fs@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/fs@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/fs@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/fs@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/fs@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/fs@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/fs@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/fs@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/fs@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/fs@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/fs@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/fs@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/fs@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/fs@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/fs@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/fs@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/fs@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/fs@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/fs@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/fs@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/fs@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/fs@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/fs@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/fs@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/fs@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/fs@0.48.1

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
  - @procedures/fs@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/fs@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/fs@0.47.1

## 0.47.0

### Patch Changes

- c9125a8: `archive.create` writes a zip in chunks of about 1 MiB. Before, each entry had its own write, and an archive of 65535 small entries took more than 30 s on Windows. The public API does not change.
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
  - @procedures/fs@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/fs@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/fs@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/fs@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/fs@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/fs@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/fs@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/fs@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/fs@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/fs@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/fs@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/fs@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/fs@0.36.0

## 0.35.1

### Patch Changes

- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1
  - @procedures/fs@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/fs@0.35.0

## 0.34.0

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
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
- Updated dependencies [67a53ea]
  - @procedures/client@0.34.0
  - @procedures/fs@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/fs@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/fs@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/fs@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/fs@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/fs@0.29.0

## 0.28.1

### Patch Changes

- 345c740: The zip reader reads a zip of 65535 entries without zip64. A count of 0xffff without a zip64 locator is the true count. Before, `archive.list` refused the output of `archive.create` (second code audit, roadmap O57).
- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/fs@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/fs@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8
  - @procedures/fs@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/fs@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/fs@0.27.6

## 0.27.5

### Patch Changes

- Updated dependencies [2daba21]
  - @procedures/fs@0.27.5
  - @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/fs@0.27.4

## 0.27.3

### Patch Changes

- Updated dependencies [194cdfb]
  - @procedures/fs@0.27.3
  - @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/fs@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/fs@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/fs@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/fs@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/fs@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/fs@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/fs@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/fs@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/fs@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/fs@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/fs@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/fs@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/fs@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/fs@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/fs@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/fs@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/fs@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/fs@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/fs@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/fs@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/fs@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/fs@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/fs@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/fs@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/fs@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1
  - @procedures/fs@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/fs@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/fs@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/fs@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/fs@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/fs@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/fs@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/fs@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/fs@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/fs@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/fs@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/fs@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/fs@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/fs@0.8.1

## 0.8.0

### Patch Changes

- 90ea741: The root of `createArchiveModule({ root })` uses the rules of `@procedures/fs/root`, so the package has no copy of them. The procedures declare their path inputs in `metadata.fsRoot`, so the root of a host (`confineToRoot()`) confines them too (roadmap R33).
- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/fs@0.8.0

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

- 1d55b43: A root for the files of the archive procedures (roadmap R33): `createArchiveModule({ root })` confines each path of the inputs to one folder, with the rules of `createFsModule({ root })`.
  
  - A relative path starts at the root. Without `cwd`, the files of `archive.create` start at the root.
  - The archive of each procedure must be in the root. So must the `source`, the `cwd`, the folder of each file and the `target`.
  - A path outside the root gives `FORBIDDEN` with the reason `outside-root`. These are `..` out of the root, an absolute path outside it, another drive, and a link or a junction that leads out.
  - The check uses the real path, also for a path that does not exist yet.
  - The extract keeps its checks of the entries in the target folder ("zip slip"), and the target folder must be in the root.
  - Without a root, the procedures work as before.
  - The new exports: `OUTSIDE_ROOT`, `isInside` and `isOutsideRoot`.

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0

## 0.4.0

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

- 808c510: The new package `@procedures/archive` (roadmap R46) has three procedures: `archive.create` (a tar.gz, tar or zip archive of a folder or of files), `archive.extract` and `archive.list`. `create` and `extract` declare `reads: ["fs"]` and `writes: ["fs"]`. `list` declares `writes: []`.
  
  The extract examines all the entries before it writes a file ("zip slip"). It refuses `..`, absolute paths, drive letters and UNC paths, an entry through a link of the archive, a symbolic link out of the target (also links that escape together, in each order), a hard link to no earlier file, a special file, a link in the target folder on the way, and an existing file without `overwrite`. The link checks compare the paths with the case and without the case. An archive over the limits (`maxBytes`, default 1 GiB, and `maxEntries`, default 100000) gives `TOO_LARGE` and changes nothing.
  
  Tar and tar.gz use `tar` (node-tar). Zip uses `node:zlib` with the reader and the writer of this package: the reader sees symbolic links, reads the zip64 fields, and stops a zip entry that gives more bytes than it declares. `createArchiveModule({ maxBytes, maxEntries })` gives the procedures with other limits.

### Patch Changes

- e9a461a: A zip archive made on Windows keeps the target of a link with `/`. Before, it kept `..\a.txt`, which is not a link target on Linux or macOS.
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
