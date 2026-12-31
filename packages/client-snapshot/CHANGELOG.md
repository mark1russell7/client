# @procedures/snapshot

## 0.77.4

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0
  - @procedures/git@0.78.3

## 0.77.3

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0
  - @procedures/git@0.78.2

## 0.77.2

### Patch Changes

- Updated dependencies
- Updated dependencies [0403197]
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/git@0.78.0
  - @procedures/pnpm@0.77.2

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
- Updated dependencies [8820a26]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/fs@0.77.1
  - @procedures/s3@0.77.1
  - @procedures/pnpm@0.77.1

## 0.77.0

### Patch Changes

- Updated dependencies [ffefde2]
  - @procedures/git@0.77.0
  - @procedures/pnpm@0.77.0
  - @procedures/client@0.77.0
  - @procedures/fs@0.77.0
  - @procedures/s3@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/git@0.76.6
  - @procedures/pnpm@0.76.6
  - @procedures/s3@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/fs@0.76.5
  - @procedures/git@0.76.5
  - @procedures/pnpm@0.76.5
  - @procedures/s3@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/git@0.76.4
  - @procedures/client@0.76.4
  - @procedures/pnpm@0.76.4
  - @procedures/fs@0.76.4
  - @procedures/s3@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/git@0.76.3
  - @procedures/fs@0.76.3
  - @procedures/pnpm@0.76.3
  - @procedures/s3@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/git@0.76.2
  - @procedures/pnpm@0.76.2
  - @procedures/s3@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/git@0.76.1
  - @procedures/pnpm@0.76.1
  - @procedures/s3@0.76.1

## 0.76.0

### Patch Changes

- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [e91e142]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/git@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/pnpm@0.76.0
  - @procedures/s3@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/git@0.75.1
  - @procedures/pnpm@0.75.1
  - @procedures/s3@0.75.1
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
- Updated dependencies [b81996c]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/git@0.75.0
  - @procedures/fs@0.75.0
  - @procedures/pnpm@0.75.0
  - @procedures/s3@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/git@0.74.1
  - @procedures/pnpm@0.74.1
  - @procedures/client@0.74.1
  - @procedures/fs@0.74.1
  - @procedures/s3@0.74.1

## 0.74.0

### Patch Changes

- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [fc64133]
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
  - @procedures/git@0.74.0
  - @procedures/pnpm@0.74.0
  - @procedures/fs@0.74.0
  - @procedures/s3@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/git@0.73.0
  - @procedures/pnpm@0.73.0
  - @procedures/s3@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/pnpm@0.72.0
  - @procedures/client@0.72.0
  - @procedures/git@0.72.0
  - @procedures/fs@0.72.0
  - @procedures/s3@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/git@0.71.5
  - @procedures/pnpm@0.71.5
  - @procedures/s3@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/git@0.71.4
  - @procedures/pnpm@0.71.4
  - @procedures/s3@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/git@0.71.3
  - @procedures/pnpm@0.71.3
  - @procedures/s3@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/git@0.71.2
  - @procedures/pnpm@0.71.2
  - @procedures/s3@0.71.2

## 0.71.1

### Patch Changes

- Updated dependencies [f3917a4]
  - @procedures/pnpm@0.71.1
  - @procedures/client@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/git@0.71.1
  - @procedures/s3@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/fs@0.71.0
  - @procedures/git@0.71.0
  - @procedures/pnpm@0.71.0
  - @procedures/s3@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/git@0.70.11
  - @procedures/pnpm@0.70.11
  - @procedures/s3@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/git@0.70.10
  - @procedures/pnpm@0.70.10
  - @procedures/s3@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/git@0.70.9
  - @procedures/pnpm@0.70.9
  - @procedures/s3@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/git@0.70.8
  - @procedures/pnpm@0.70.8
  - @procedures/s3@0.70.8

## 0.70.7

### Patch Changes

- Updated dependencies [f055799]
  - @procedures/git@0.70.7
  - @procedures/client@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/pnpm@0.70.7
  - @procedures/s3@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/git@0.70.6
  - @procedures/pnpm@0.70.6
  - @procedures/s3@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/git@0.70.5
  - @procedures/pnpm@0.70.5
  - @procedures/s3@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/git@0.70.4
  - @procedures/pnpm@0.70.4
  - @procedures/s3@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/fs@0.70.3
  - @procedures/git@0.70.3
  - @procedures/pnpm@0.70.3
  - @procedures/s3@0.70.3

## 0.70.2

### Patch Changes

- 71e46d7: The packages use `tar` 8 (8.0.4), which fixes CVE-2026-140252 (GHSA-25mm-r35j-6hgm). The list of a tar archive uses the new reader `entries` of `tar` 8. The procedures do not change.
- Updated dependencies [1bb5517]
  - @procedures/s3@0.70.2
  - @procedures/client@0.70.2
  - @procedures/fs@0.70.2
  - @procedures/git@0.70.2
  - @procedures/pnpm@0.70.2

## 0.70.1

### Patch Changes

- @procedures/git@0.70.1
  - @procedures/pnpm@0.70.1
  - @procedures/client@0.70.1
  - @procedures/fs@0.70.1
  - @procedures/s3@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/fs@0.70.0
  - @procedures/git@0.70.0
  - @procedures/pnpm@0.70.0
  - @procedures/s3@0.70.0

## 0.69.10

### Patch Changes

- @procedures/git@0.69.10
  - @procedures/pnpm@0.69.10
  - @procedures/client@0.69.10
  - @procedures/fs@0.69.10
  - @procedures/s3@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/fs@0.69.9
  - @procedures/git@0.69.9
  - @procedures/pnpm@0.69.9
  - @procedures/s3@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/fs@0.69.8
  - @procedures/git@0.69.8
  - @procedures/pnpm@0.69.8
  - @procedures/s3@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/fs@0.69.7
  - @procedures/git@0.69.7
  - @procedures/pnpm@0.69.7
  - @procedures/s3@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/fs@0.69.6
  - @procedures/git@0.69.6
  - @procedures/pnpm@0.69.6
  - @procedures/s3@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/fs@0.69.5
  - @procedures/git@0.69.5
  - @procedures/pnpm@0.69.5
  - @procedures/s3@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/fs@0.69.4
  - @procedures/git@0.69.4
  - @procedures/pnpm@0.69.4
  - @procedures/s3@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/fs@0.69.3
  - @procedures/git@0.69.3
  - @procedures/pnpm@0.69.3
  - @procedures/s3@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/fs@0.69.2
  - @procedures/git@0.69.2
  - @procedures/pnpm@0.69.2
  - @procedures/s3@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/fs@0.69.1
  - @procedures/git@0.69.1
  - @procedures/pnpm@0.69.1
  - @procedures/s3@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/fs@0.69.0
  - @procedures/git@0.69.0
  - @procedures/pnpm@0.69.0
  - @procedures/s3@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/git@0.68.19
  - @procedures/pnpm@0.68.19
  - @procedures/s3@0.68.19

## 0.68.18

### Patch Changes

- Updated dependencies [554b4d5]
  - @procedures/s3@0.68.18
  - @procedures/client@0.68.18
  - @procedures/fs@0.68.18
  - @procedures/git@0.68.18
  - @procedures/pnpm@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/fs@0.68.17
  - @procedures/git@0.68.17
  - @procedures/pnpm@0.68.17
  - @procedures/s3@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/fs@0.68.16
  - @procedures/git@0.68.16
  - @procedures/pnpm@0.68.16
  - @procedures/s3@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/fs@0.68.15
  - @procedures/git@0.68.15
  - @procedures/pnpm@0.68.15
  - @procedures/s3@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/fs@0.68.14
  - @procedures/git@0.68.14
  - @procedures/pnpm@0.68.14
  - @procedures/s3@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/fs@0.68.13
  - @procedures/git@0.68.13
  - @procedures/pnpm@0.68.13
  - @procedures/s3@0.68.13

## 0.68.12

### Patch Changes

- @procedures/git@0.68.12
  - @procedures/pnpm@0.68.12
  - @procedures/client@0.68.12
  - @procedures/fs@0.68.12
  - @procedures/s3@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/fs@0.68.11
  - @procedures/git@0.68.11
  - @procedures/pnpm@0.68.11
  - @procedures/s3@0.68.11

## 0.68.10

### Patch Changes

- @procedures/git@0.68.10
  - @procedures/pnpm@0.68.10
  - @procedures/client@0.68.10
  - @procedures/fs@0.68.10
  - @procedures/s3@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/fs@0.68.9
  - @procedures/git@0.68.9
  - @procedures/pnpm@0.68.9
  - @procedures/s3@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/fs@0.68.8
  - @procedures/git@0.68.8
  - @procedures/pnpm@0.68.8
  - @procedures/s3@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/fs@0.68.7
  - @procedures/git@0.68.7
  - @procedures/pnpm@0.68.7
  - @procedures/s3@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/fs@0.68.6
  - @procedures/git@0.68.6
  - @procedures/pnpm@0.68.6
  - @procedures/s3@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/fs@0.68.5
  - @procedures/git@0.68.5
  - @procedures/pnpm@0.68.5
  - @procedures/s3@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/fs@0.68.4
  - @procedures/git@0.68.4
  - @procedures/pnpm@0.68.4
  - @procedures/s3@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/fs@0.68.3
  - @procedures/git@0.68.3
  - @procedures/pnpm@0.68.3
  - @procedures/s3@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/fs@0.68.2
  - @procedures/git@0.68.2
  - @procedures/pnpm@0.68.2
  - @procedures/s3@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/fs@0.68.1
  - @procedures/git@0.68.1
  - @procedures/pnpm@0.68.1
  - @procedures/s3@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/git@0.68.0
  - @procedures/client@0.68.0
  - @procedures/s3@0.68.0
  - @procedures/fs@0.68.0
  - @procedures/pnpm@0.68.0

## 0.67.0

### Patch Changes

- Updated dependencies [56d7288]
  - @procedures/pnpm@0.67.0
  - @procedures/client@0.67.0
  - @procedures/fs@0.67.0
  - @procedures/git@0.67.0
  - @procedures/s3@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/fs@0.66.0
  - @procedures/git@0.66.0
  - @procedures/pnpm@0.66.0
  - @procedures/s3@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/fs@0.65.0
  - @procedures/git@0.65.0
  - @procedures/pnpm@0.65.0
  - @procedures/s3@0.65.0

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
  - @procedures/git@0.64.0
  - @procedures/pnpm@0.64.0
  - @procedures/s3@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/fs@0.63.0
  - @procedures/git@0.63.0
  - @procedures/pnpm@0.63.0
  - @procedures/s3@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/fs@0.62.1
  - @procedures/git@0.62.1
  - @procedures/pnpm@0.62.1
  - @procedures/s3@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
- Updated dependencies [fdb89bc]
  - @procedures/client@0.62.0
  - @procedures/fs@0.62.0
  - @procedures/git@0.62.0
  - @procedures/pnpm@0.62.0
  - @procedures/s3@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [84d9551]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/fs@0.61.0
  - @procedures/git@0.61.0
  - @procedures/pnpm@0.61.0
  - @procedures/s3@0.61.0

## 0.60.1

### Patch Changes

- 6e6805f: `snapshot.create` reads the pnpm version from the `package.json` of the pnpm package. It starts no program, so its declared effects hold without `process`.
  
  - The new function `installedPnpmVersion()` of `@procedures/pnpm` gives the version of the pnpm that `resolvePnpm()` finds. It starts no program.
  - For a global shim of pnpm 12, it reads the target in `.pnpm-shim-v1-<name>-target`, or in the line `# cmd-shim-target=` of a shell shim.
  - When it finds no `package.json` of a pnpm package, the snapshot records the version as `unknown`.
  - `@procedures/snapshot` does not depend on `@procedures/shell`.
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
- Updated dependencies [6e6805f]
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/fs@0.60.1
  - @procedures/git@0.60.1
  - @procedures/pnpm@0.60.1
  - @procedures/s3@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [7250ac5]
- Updated dependencies [3075d86]
  - @procedures/shell@0.60.0
  - @procedures/client@0.60.0
  - @procedures/git@0.60.0
  - @procedures/pnpm@0.60.0
  - @procedures/fs@0.60.0
  - @procedures/s3@0.60.0

## 0.59.1

### Patch Changes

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
  - @procedures/git@0.59.1
  - @procedures/pnpm@0.59.1
  - @procedures/s3@0.59.1
  - @procedures/shell@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/fs@0.59.0
  - @procedures/git@0.59.0
  - @procedures/pnpm@0.59.0
  - @procedures/s3@0.59.0
  - @procedures/shell@0.59.0

## 0.58.2

### Patch Changes

- b6bc11e: Each `snapshot.*` procedure declares the procedures that it calls in `metadata.calls`. The declared effects of each procedure include the effects of these procedures, and the effects check of the ecosystem examines each edge.
  
  `snapshot.list`, `snapshot.diff` and `snapshot.restore` read the metadata of a snapshot with `s3.read`, not with `s3.download`. So `snapshot.list` and `snapshot.diff` start under a capability without writes.
  
  PATCH: a fix of the declarations. The input and the output of each procedure do not change.
- Updated dependencies [217871c]
- Updated dependencies [b6bc11e]
  - @procedures/client@0.58.2
  - @procedures/s3@0.58.2
  - @procedures/fs@0.58.2
  - @procedures/git@0.58.2
  - @procedures/pnpm@0.58.2
  - @procedures/shell@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/fs@0.58.1
  - @procedures/git@0.58.1
  - @procedures/pnpm@0.58.1
  - @procedures/s3@0.58.1
  - @procedures/shell@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/fs@0.58.0
  - @procedures/git@0.58.0
  - @procedures/pnpm@0.58.0
  - @procedures/s3@0.58.0
  - @procedures/shell@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/fs@0.57.0
  - @procedures/git@0.57.0
  - @procedures/pnpm@0.57.0
  - @procedures/s3@0.57.0
  - @procedures/shell@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/fs@0.56.0
  - @procedures/git@0.56.0
  - @procedures/pnpm@0.56.0
  - @procedures/s3@0.56.0
  - @procedures/shell@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/fs@0.55.2
  - @procedures/git@0.55.2
  - @procedures/pnpm@0.55.2
  - @procedures/s3@0.55.2
  - @procedures/shell@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/fs@0.55.1
  - @procedures/git@0.55.1
  - @procedures/pnpm@0.55.1
  - @procedures/s3@0.55.1
  - @procedures/shell@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/shell@0.55.0
  - @procedures/fs@0.55.0
  - @procedures/git@0.55.0
  - @procedures/pnpm@0.55.0
  - @procedures/s3@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/fs@0.54.1
  - @procedures/git@0.54.1
  - @procedures/pnpm@0.54.1
  - @procedures/s3@0.54.1
  - @procedures/shell@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/fs@0.54.0
  - @procedures/git@0.54.0
  - @procedures/pnpm@0.54.0
  - @procedures/s3@0.54.0
  - @procedures/shell@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/fs@0.53.1
  - @procedures/git@0.53.1
  - @procedures/pnpm@0.53.1
  - @procedures/s3@0.53.1
  - @procedures/shell@0.53.1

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
  - @procedures/git@0.53.0
  - @procedures/pnpm@0.53.0
  - @procedures/s3@0.53.0
  - @procedures/shell@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/fs@0.52.5
  - @procedures/git@0.52.5
  - @procedures/pnpm@0.52.5
  - @procedures/s3@0.52.5
  - @procedures/shell@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/fs@0.52.4
  - @procedures/git@0.52.4
  - @procedures/pnpm@0.52.4
  - @procedures/s3@0.52.4
  - @procedures/shell@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/fs@0.52.3
  - @procedures/git@0.52.3
  - @procedures/pnpm@0.52.3
  - @procedures/s3@0.52.3
  - @procedures/shell@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/fs@0.52.2
  - @procedures/git@0.52.2
  - @procedures/pnpm@0.52.2
  - @procedures/s3@0.52.2
  - @procedures/shell@0.52.2

## 0.52.1

### Patch Changes

- Updated dependencies [d0f3362]
  - @procedures/git@0.52.1
  - @procedures/client@0.52.1
  - @procedures/fs@0.52.1
  - @procedures/pnpm@0.52.1
  - @procedures/s3@0.52.1
  - @procedures/shell@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/fs@0.52.0
  - @procedures/git@0.52.0
  - @procedures/pnpm@0.52.0
  - @procedures/s3@0.52.0
  - @procedures/shell@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/fs@0.51.0
  - @procedures/git@0.51.0
  - @procedures/pnpm@0.51.0
  - @procedures/s3@0.51.0
  - @procedures/shell@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/fs@0.50.0
  - @procedures/git@0.50.0
  - @procedures/pnpm@0.50.0
  - @procedures/s3@0.50.0
  - @procedures/shell@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/fs@0.49.1
  - @procedures/git@0.49.1
  - @procedures/pnpm@0.49.1
  - @procedures/s3@0.49.1
  - @procedures/shell@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/fs@0.49.0
  - @procedures/git@0.49.0
  - @procedures/pnpm@0.49.0
  - @procedures/s3@0.49.0
  - @procedures/shell@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/fs@0.48.2
  - @procedures/git@0.48.2
  - @procedures/pnpm@0.48.2
  - @procedures/s3@0.48.2
  - @procedures/shell@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
- Updated dependencies [dd1a84b]
  - @procedures/client@0.48.1
  - @procedures/s3@0.48.1
  - @procedures/fs@0.48.1
  - @procedures/git@0.48.1
  - @procedures/pnpm@0.48.1
  - @procedures/shell@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/fs@0.48.0
  - @procedures/git@0.48.0
  - @procedures/s3@0.48.0
  - @procedures/shell@0.48.0
  - @procedures/pnpm@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/fs@0.47.2
  - @procedures/git@0.47.2
  - @procedures/pnpm@0.47.2
  - @procedures/s3@0.47.2
  - @procedures/shell@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/fs@0.47.1
  - @procedures/git@0.47.1
  - @procedures/pnpm@0.47.1
  - @procedures/s3@0.47.1
  - @procedures/shell@0.47.1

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
  - @procedures/fs@0.47.0
  - @procedures/git@0.47.0
  - @procedures/pnpm@0.47.0
  - @procedures/s3@0.47.0
  - @procedures/shell@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/fs@0.46.0
  - @procedures/git@0.46.0
  - @procedures/pnpm@0.46.0
  - @procedures/s3@0.46.0
  - @procedures/shell@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/fs@0.45.0
  - @procedures/git@0.45.0
  - @procedures/pnpm@0.45.0
  - @procedures/s3@0.45.0
  - @procedures/shell@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/fs@0.44.0
  - @procedures/git@0.44.0
  - @procedures/pnpm@0.44.0
  - @procedures/s3@0.44.0
  - @procedures/shell@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/fs@0.43.0
  - @procedures/git@0.43.0
  - @procedures/pnpm@0.43.0
  - @procedures/s3@0.43.0
  - @procedures/shell@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/fs@0.42.0
  - @procedures/git@0.42.0
  - @procedures/pnpm@0.42.0
  - @procedures/s3@0.42.0
  - @procedures/shell@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/fs@0.41.1
  - @procedures/git@0.41.1
  - @procedures/pnpm@0.41.1
  - @procedures/s3@0.41.1
  - @procedures/shell@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/git@0.41.0
  - @procedures/fs@0.41.0
  - @procedures/pnpm@0.41.0
  - @procedures/s3@0.41.0
  - @procedures/shell@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/fs@0.40.0
  - @procedures/git@0.40.0
  - @procedures/pnpm@0.40.0
  - @procedures/s3@0.40.0
  - @procedures/shell@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/fs@0.39.0
  - @procedures/git@0.39.0
  - @procedures/pnpm@0.39.0
  - @procedures/s3@0.39.0
  - @procedures/shell@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/fs@0.38.0
  - @procedures/git@0.38.0
  - @procedures/pnpm@0.38.0
  - @procedures/s3@0.38.0
  - @procedures/shell@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/fs@0.37.0
  - @procedures/git@0.37.0
  - @procedures/pnpm@0.37.0
  - @procedures/s3@0.37.0
  - @procedures/shell@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/fs@0.36.0
  - @procedures/git@0.36.0
  - @procedures/pnpm@0.36.0
  - @procedures/s3@0.36.0
  - @procedures/shell@0.36.0

## 0.35.1

### Patch Changes

- cc80f74: PATCH: internal, no change to the public API. The procedure boilerplate of tracker item O65, after O58.
  
  - The `src/module.ts` of 37 packages gives its module and its register function with `definePackage()`. Each export keeps its name, its type and its behavior. The root and `./module` register nothing. `./register` registers in the global registry, as before.
  - The output schemas of `ics.parse`, `ics.fetch`, `json.query`, `json.patch`, `json.merge` and `yaml.parse` have the type of the declared output (`z.ZodType<T>`). The validation and the JSON Schema stay the same.
  - The `described()` helper of `@procedures/mongo` uses `typed<T>()` instead of the deprecated `zodAdapter()`. Its schemas validate and describe the input as before.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
- Updated dependencies [cc80f74]
  - @procedures/client@0.35.1
  - @procedures/git@0.35.1
  - @procedures/pnpm@0.35.1
  - @procedures/s3@0.35.1
  - @procedures/shell@0.35.1
  - @procedures/fs@0.35.1

## 0.35.0

### Patch Changes

- Updated dependencies [0b0cb42]
- Updated dependencies [fc5df9d]
  - @procedures/shell@0.35.0
  - @procedures/pnpm@0.35.0
  - @procedures/git@0.35.0
  - @procedures/client@0.35.0
  - @procedures/fs@0.35.0
  - @procedures/s3@0.35.0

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
  - @procedures/git@0.34.0
  - @procedures/pnpm@0.34.0
  - @procedures/s3@0.34.0
  - @procedures/shell@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/fs@0.33.0
  - @procedures/git@0.33.0
  - @procedures/pnpm@0.33.0
  - @procedures/s3@0.33.0
  - @procedures/shell@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/fs@0.32.0
  - @procedures/git@0.32.0
  - @procedures/pnpm@0.32.0
  - @procedures/s3@0.32.0
  - @procedures/shell@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/fs@0.31.0
  - @procedures/git@0.31.0
  - @procedures/pnpm@0.31.0
  - @procedures/s3@0.31.0
  - @procedures/shell@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/fs@0.30.0
  - @procedures/git@0.30.0
  - @procedures/pnpm@0.30.0
  - @procedures/s3@0.30.0
  - @procedures/shell@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/fs@0.29.0
  - @procedures/git@0.29.0
  - @procedures/pnpm@0.29.0
  - @procedures/s3@0.29.0
  - @procedures/shell@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/fs@0.28.1
  - @procedures/git@0.28.1
  - @procedures/pnpm@0.28.1
  - @procedures/s3@0.28.1
  - @procedures/shell@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/fs@0.28.0
  - @procedures/git@0.28.0
  - @procedures/pnpm@0.28.0
  - @procedures/s3@0.28.0
  - @procedures/shell@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/shell@0.27.8
  - @procedures/client@0.27.8
  - @procedures/git@0.27.8
  - @procedures/pnpm@0.27.8
  - @procedures/fs@0.27.8
  - @procedures/s3@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/fs@0.27.7
  - @procedures/git@0.27.7
  - @procedures/pnpm@0.27.7
  - @procedures/s3@0.27.7
  - @procedures/shell@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/fs@0.27.6
  - @procedures/git@0.27.6
  - @procedures/pnpm@0.27.6
  - @procedures/s3@0.27.6
  - @procedures/shell@0.27.6

## 0.27.5

### Patch Changes

- Updated dependencies [2daba21]
  - @procedures/fs@0.27.5
  - @procedures/git@0.27.5
  - @procedures/pnpm@0.27.5
  - @procedures/s3@0.27.5
  - @procedures/shell@0.27.5
  - @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/fs@0.27.4
  - @procedures/git@0.27.4
  - @procedures/pnpm@0.27.4
  - @procedures/s3@0.27.4
  - @procedures/shell@0.27.4

## 0.27.3

### Patch Changes

- Updated dependencies [194cdfb]
  - @procedures/fs@0.27.3
  - @procedures/git@0.27.3
  - @procedures/pnpm@0.27.3
  - @procedures/s3@0.27.3
  - @procedures/shell@0.27.3
  - @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/fs@0.27.2
  - @procedures/git@0.27.2
  - @procedures/pnpm@0.27.2
  - @procedures/s3@0.27.2
  - @procedures/shell@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/fs@0.27.1
  - @procedures/git@0.27.1
  - @procedures/pnpm@0.27.1
  - @procedures/s3@0.27.1
  - @procedures/shell@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/fs@0.27.0
  - @procedures/git@0.27.0
  - @procedures/pnpm@0.27.0
  - @procedures/s3@0.27.0
  - @procedures/shell@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/fs@0.26.2
  - @procedures/git@0.26.2
  - @procedures/pnpm@0.26.2
  - @procedures/s3@0.26.2
  - @procedures/shell@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/fs@0.26.1
  - @procedures/git@0.26.1
  - @procedures/pnpm@0.26.1
  - @procedures/s3@0.26.1
  - @procedures/shell@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/fs@0.26.0
  - @procedures/git@0.26.0
  - @procedures/pnpm@0.26.0
  - @procedures/s3@0.26.0
  - @procedures/shell@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/fs@0.25.0
  - @procedures/git@0.25.0
  - @procedures/pnpm@0.25.0
  - @procedures/s3@0.25.0
  - @procedures/shell@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/fs@0.24.1
  - @procedures/git@0.24.1
  - @procedures/pnpm@0.24.1
  - @procedures/s3@0.24.1
  - @procedures/shell@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/fs@0.24.0
  - @procedures/git@0.24.0
  - @procedures/pnpm@0.24.0
  - @procedures/s3@0.24.0
  - @procedures/shell@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/fs@0.23.0
  - @procedures/git@0.23.0
  - @procedures/pnpm@0.23.0
  - @procedures/s3@0.23.0
  - @procedures/shell@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/fs@0.22.1
  - @procedures/git@0.22.1
  - @procedures/pnpm@0.22.1
  - @procedures/s3@0.22.1
  - @procedures/shell@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/fs@0.22.0
  - @procedures/git@0.22.0
  - @procedures/pnpm@0.22.0
  - @procedures/s3@0.22.0
  - @procedures/shell@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/fs@0.21.0
  - @procedures/git@0.21.0
  - @procedures/pnpm@0.21.0
  - @procedures/s3@0.21.0
  - @procedures/shell@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/fs@0.20.0
  - @procedures/git@0.20.0
  - @procedures/pnpm@0.20.0
  - @procedures/s3@0.20.0
  - @procedures/shell@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/fs@0.19.0
  - @procedures/git@0.19.0
  - @procedures/pnpm@0.19.0
  - @procedures/s3@0.19.0
  - @procedures/shell@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/fs@0.18.1
  - @procedures/git@0.18.1
  - @procedures/pnpm@0.18.1
  - @procedures/s3@0.18.1
  - @procedures/shell@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/fs@0.18.0
  - @procedures/git@0.18.0
  - @procedures/pnpm@0.18.0
  - @procedures/s3@0.18.0
  - @procedures/shell@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/fs@0.17.4
  - @procedures/git@0.17.4
  - @procedures/pnpm@0.17.4
  - @procedures/s3@0.17.4
  - @procedures/shell@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/fs@0.17.3
  - @procedures/git@0.17.3
  - @procedures/pnpm@0.17.3
  - @procedures/s3@0.17.3
  - @procedures/shell@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/fs@0.17.2
  - @procedures/git@0.17.2
  - @procedures/pnpm@0.17.2
  - @procedures/s3@0.17.2
  - @procedures/shell@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/fs@0.17.1
  - @procedures/git@0.17.1
  - @procedures/pnpm@0.17.1
  - @procedures/s3@0.17.1
  - @procedures/shell@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/fs@0.17.0
  - @procedures/git@0.17.0
  - @procedures/pnpm@0.17.0
  - @procedures/s3@0.17.0
  - @procedures/shell@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/fs@0.16.0
  - @procedures/git@0.16.0
  - @procedures/pnpm@0.16.0
  - @procedures/s3@0.16.0
  - @procedures/shell@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/fs@0.15.1
  - @procedures/git@0.15.1
  - @procedures/pnpm@0.15.1
  - @procedures/s3@0.15.1
  - @procedures/shell@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/fs@0.15.0
  - @procedures/git@0.15.0
  - @procedures/pnpm@0.15.0
  - @procedures/s3@0.15.0
  - @procedures/shell@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
- Updated dependencies [50d5453]
  - @procedures/client@0.14.1
  - @procedures/shell@0.14.1
  - @procedures/fs@0.14.1
  - @procedures/git@0.14.1
  - @procedures/pnpm@0.14.1
  - @procedures/s3@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/fs@0.14.0
  - @procedures/git@0.14.0
  - @procedures/pnpm@0.14.0
  - @procedures/s3@0.14.0
  - @procedures/shell@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/fs@0.13.2
  - @procedures/git@0.13.2
  - @procedures/pnpm@0.13.2
  - @procedures/s3@0.13.2
  - @procedures/shell@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/fs@0.13.1
  - @procedures/git@0.13.1
  - @procedures/pnpm@0.13.1
  - @procedures/s3@0.13.1
  - @procedures/shell@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/fs@0.13.0
  - @procedures/git@0.13.0
  - @procedures/pnpm@0.13.0
  - @procedures/s3@0.13.0
  - @procedures/shell@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/fs@0.12.2
  - @procedures/git@0.12.2
  - @procedures/pnpm@0.12.2
  - @procedures/s3@0.12.2
  - @procedures/shell@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/fs@0.12.1
  - @procedures/git@0.12.1
  - @procedures/pnpm@0.12.1
  - @procedures/s3@0.12.1
  - @procedures/shell@0.12.1

## 0.12.0

### Patch Changes

- d86363e: `snapshot.create` and `snapshot.diff` work under a root of the files (`mark --fs-root`). Before, a root refused them (tracker item O46).
  
  - Their git commands go through the `git.*` procedures of the host, so the rules of git under a root apply.
  - Under a root, each folder of `paths` must be in the root. `snapshot.create` takes the root when the call gives no `paths`. `snapshot.diff` needs `paths`.
  - Under a root, pnpm does not start, and the snapshot records the pnpm version as `unknown`. `snapshot.create` does not read a `package.json` whose real path is outside the root.
  - Without a root, the procedures give the same results as before. A host needs the procedures `git.revParse`, `git.remote` and `git.diff` of `@procedures/git`, as it needs `git.status` already.
- @procedures/client@0.12.0
  - @procedures/fs@0.12.0
  - @procedures/git@0.12.0
  - @procedures/pnpm@0.12.0
  - @procedures/s3@0.12.0
  - @procedures/shell@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/fs@0.11.0
  - @procedures/git@0.11.0
  - @procedures/pnpm@0.11.0
  - @procedures/s3@0.11.0
  - @procedures/shell@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/fs@0.10.0
  - @procedures/git@0.10.0
  - @procedures/pnpm@0.10.0
  - @procedures/s3@0.10.0
  - @procedures/shell@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/fs@0.9.2
  - @procedures/git@0.9.2
  - @procedures/pnpm@0.9.2
  - @procedures/s3@0.9.2
  - @procedures/shell@0.9.2

## 0.9.1

### Patch Changes

- b5db4d8: The other procedures that reach files declare their rules under a root of the files in `metadata.fsRoot` (roadmap R33, tracker item O36). Without a root, nothing changes. PATCH: each procedure was refused under a root before, and now it is confined, or it is refused with a reason.
  
  - Confined: `s3.download` (`destPath`), `s3.presign` (no path input), `exif.read` (`path`), `privacyScan.files` (`paths`, `termsFile`, `allowFile`), `claude.read` and `claude.follow` (`outputFile`), and `manifest.generate` (`outputDir`).
  - Confined with no path input, because the store of the host holds the data: `schedule.add`, `schedule.list`, `schedule.remove`, `procedure.store`, `procedure.load` and `procedure.sync`.
  - Confined: each `gh.*` procedure starts gh in a working folder of the root, and the `dir` of `gh.run.download` is in the root. Its nested `shell.run` now runs under a root. `GIT_DIR` is the null device, so the git of gh finds no repository: give `repo`.
  - Refused, with the reason in the rules: `snapshot.create`, `snapshot.restore`, `snapshot.diff`, `iosBackup.*`, `claude.start`, `server.start`, `server.stop` and `server.status`.
- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/fs@0.9.1
  - @procedures/git@0.9.1
  - @procedures/s3@0.9.1
  - @procedures/pnpm@0.9.1
  - @procedures/shell@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/fs@0.9.0
  - @procedures/git@0.9.0
  - @procedures/pnpm@0.9.0
  - @procedures/s3@0.9.0
  - @procedures/shell@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/fs@0.8.1
  - @procedures/git@0.8.1
  - @procedures/pnpm@0.8.1
  - @procedures/s3@0.8.1
  - @procedures/shell@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [90ea741]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/fs@0.8.0
  - @procedures/shell@0.8.0
  - @procedures/git@0.8.0
  - @procedures/pnpm@0.8.0
  - @procedures/s3@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/fs@0.7.0
  - @procedures/git@0.7.0
  - @procedures/pnpm@0.7.0
  - @procedures/s3@0.7.0
  - @procedures/shell@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/fs@0.6.0
  - @procedures/git@0.6.0
  - @procedures/pnpm@0.6.0
  - @procedures/s3@0.6.0
  - @procedures/shell@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [da56027]
- Updated dependencies [a47bee6]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/git@0.5.0
  - @procedures/fs@0.5.0
  - @procedures/pnpm@0.5.0
  - @procedures/s3@0.5.0
  - @procedures/shell@0.5.0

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
- Updated dependencies [3d76cb7]
- Updated dependencies [0ecc788]
- Updated dependencies [4c51727]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/fs@0.4.0
  - @procedures/git@0.4.0
  - @procedures/shell@0.4.0
  - @procedures/pnpm@0.4.0
  - @procedures/s3@0.4.0

## 0.3.0

### Patch Changes

- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [a70d445]
- Updated dependencies [f23c7ad]
- Updated dependencies [3c40d2d]
- Updated dependencies [bc70357]
- Updated dependencies [4cad9ab]
- Updated dependencies [07cc998]
- Updated dependencies [a6b01a9]
- Updated dependencies [c799cdd]
- Updated dependencies [540f8d9]
- Updated dependencies [b6daaec]
- Updated dependencies [5b9264e]
- Updated dependencies [956e88b]
- Updated dependencies [ff62281]
- Updated dependencies [6e4de6c]
- Updated dependencies [14d85fe]
- Updated dependencies [d81d0ed]
- Updated dependencies [aa67cc7]
- Updated dependencies [061fa22]
- Updated dependencies [cfb9d69]
- Updated dependencies [43f7de5]
- Updated dependencies [ffb35f3]
- Updated dependencies [b07bb50]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [95b660d]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
  - @procedures/fs@0.3.0
  - @procedures/git@0.3.0
  - @procedures/pnpm@0.3.0
  - @procedures/s3@0.3.0
  - @procedures/shell@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/fs@0.2.3
  - @procedures/git@0.2.3
  - @procedures/pnpm@0.2.3
  - @procedures/s3@0.2.3
  - @procedures/shell@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/fs@0.2.2
  - @procedures/git@0.2.2
  - @procedures/pnpm@0.2.2
  - @procedures/s3@0.2.2
  - @procedures/shell@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
  - @procedures/fs@0.2.1
  - @procedures/git@0.2.1
  - @procedures/pnpm@0.2.1
  - @procedures/s3@0.2.1
  - @procedures/shell@0.2.1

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
  - @procedures/git@0.2.0
  - @procedures/fs@0.2.0
  - @procedures/pnpm@0.2.0
  - @procedures/s3@0.2.0
  - @procedures/shell@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
