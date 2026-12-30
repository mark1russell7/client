# @procedures/cli-kit

## 0.77.1

### Patch Changes

- 6f47b3a: `@procedures/cli-kit` has the rules that a program with a hand-written parser needs. Each new option keeps the old behavior by default.
  
  - `defaultCommand` names the command that starts when the command line names none. In a program with only that command, no word names a command, and `--help` shows the help of the command (`programHelp()`).
  - `usageExitCode` of `createProcedureCli()` gives a wrong command line an exit code of its own, for example 2.
  - `meta.aliases` gives more names to a flag, and `meta.separators` reads a list in one flag (`--only=a,b`). The description of a procedure and the manifest of `mark` keep the two keys.
  - `checkValues` of `parseCommandLine()` gives a problem for a text that is not in the list of its enum.
  - `path: false` of `commandLineOf()` leaves out the command path, for a program with a default command.
  - The procedures `cli.parse`, `cli.help` and `cli.argv` have the same options.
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

- b111fc9: The packages use the functions of `@mark1russell7/text` 0.0.49 and `@mark1russell7/optional` 1.10.1 in place of their own copies.
  
  - `errorMessage` gives the text of a thrown value. It does not throw. A thrown object with a text `message` gives that message, and not `[object Object]`.
  - `isRecord` and `isPlainObject` check a record.
  - The base64 codec of `@procedures/media` is the entry `/base64` of the library. The names `base64Size`, `encodeBase64` and `decodeBase64` stay. The type of the decoded bytes is `Uint8Array<ArrayBuffer>`, which each caller of `Uint8Array` accepts.
  - `utf8Size`, `EXACT_TEXT_PATTERN`, `escapeRegExp`, `upperFirst` and `formatPointer` replace the last small copies.
  - `@procedures/text` has 30 new procedures: the entries `/base64`, `/case`, `/css`, `/join`, `/plural`, `/template`, `/unicode` and `/word-index`, and `text.bm25.bm25RankTerms`, `text.redact.findHomeFolders` and `text.redact.redactHomeFolders`.
  - `@procedures/optional-read` has 12 new procedures, for example `optional.read.checkFields` and `optional.read.formatPointer`. `@procedures/optional-schema` has `optional.schema.checkSchema`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0

## 0.75.1

### Patch Changes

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

- 97ccd66: The parse gives each problem as a record: a `code`, the `flag`, the `field` and the `message`.
  
  - `parseCommandLine()` and `parseLeadingGlobals()` give `problems` next to `errors`. The `errors` list holds the messages of the same records, in the same order.
  - `PARSE_PROBLEM_CODES` gives the codes: `UNKNOWN_GLOBAL`, `UNKNOWN_FLAG`, `NEEDS_VALUE`, `TAKES_NO_VALUE`, `BAD_VALUE`, `FILE_NOT_READ`, `GIVEN_TWICE` and `EXTRA_ARGUMENTS`.
  - The output of `cli.parse` has `problems`. A problem without a flag or a field has no such key.
  - The new option `onProblems` of `createProcedureCli()` gets the records before the program prints the messages.
  - The `parseLeadingGlobals()` of `mark` gives the `problems` too.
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

- 84d9d2a: The new function `commandLineOf` gives the command line of an input of a command. It is the inverse of `parseCommandLine`: the parse of the command line gives the same input, and a property test holds this law. A value that the parse cannot give back exactly is a `CommandLineError` with a code and a field. The new entries `./module` and `./register` give the pure procedures `cli.parse`, `cli.help` and `cli.argv` over commands that are JSON Schema descriptions. A text input of `cli.parse` reads no file. A plain JSON Schema output now gives the fields of the result in the help. A patch, as the rule for 0.x gives for a new feature.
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

- 6db0446: The dependency @clack/prompts moves from ^0.7 to ^0.11. cli-kit calls only confirm, select, text and isCancel, and their API is the same.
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

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0

## 0.64.0

### Patch Changes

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

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0

## 0.60.1

### Patch Changes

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

### Minor Changes

- c6fba49: The keys of procedure paths go through the codec of `@procedures/client` (roadmap CLI-84). A path without `.` and `%` in a segment keeps the same key, so only such segments see a change.
  
  MINOR (breaking, pre-1.0): for a segment with `.` or `%`, two keys that callers can see change. If it is not clear whether a change is breaking, the release treats it as breaking.
  
  - `@procedures/cli-kit`: the key of a `format` hook is `pathToKey(path)`. A caller sets this key. For the path `["a", "b.c"]`, the key was `a.b.c`, and it is now `a.b%2Ec`.
  - `@procedures/lib`: the `key` of each procedure of the ecosystem scan is `pathToKey(path)`. The scan gives this key over the wire. For the path `["a", "b.c"]`, the key was `a.b.c`, and it is now `a.b%2Ec`.
  
  The other changes are fixes:
  
  - `pathToKey()` accepts a `readonly string[]`.
  - `@procedures/llm`: a procedure tool reads its key with `keyToPath()`, so `a%2Eb.c` names the path `["a.b", "c"]`.
  - `@procedures/mcp`: the cache key of a tool is `pathToKey(path)`. Before, `["a.b", "c"]` and `["a", "b", "c"]` had the same cache key. The cache is in the process, so no stored data changes.
  - `@procedures/mcp-server`: the message about two procedures with one tool name gives the keys of the paths.
  
  No stored key and no topic changes. The storage keys and the topics already used the codec (roadmap CLI-75).
  
  Migration:
  
  - A caller of `cli-kit` with a `format` hook for a path with a dotted segment writes the key in the encoded form, for example `a.b%2Ec`.
  - A reader of the ecosystem scan that splits a `key` on `.` uses `keyToPath(key)`.
  - Apps: no step, if their procedure paths have no segment with `.` or `%`.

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

- 5957933: PATCH: new export createProcedureCli, no break.
  
  New package `@procedures/cli-kit`: a command line for any procedure registry (roadmap O61, dedupe review F5). `createProcedureCli({ name, procedures, client, globals, format })` gives help, `--json`, `--data`, questions for missing arguments, `@<file>` input, short flags from `meta.shorts`, and a format hook for each procedure. Its `run(argv)` gives the exit code.
  
  `mark` now uses the parts of the kit: the parse of the command line, the help, the questions, the output and the failure rule. Its commands, flags, messages and exit codes do not change. The exports of `@procedures/mark` stay the same.
- @procedures/client@0.35.0
