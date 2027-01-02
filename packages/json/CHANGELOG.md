# @procedures/json

## 0.78.0

### Minor Changes

- 7ba2059: `@procedures/json` repairs small faults in paths, patches, merges, YAML and CSV, and has the new procedure `json.mergeThreeWay`.
  
  New:
  
  - The procedure `json.mergeThreeWay` joins two changes of one value and gives each conflict as data. `@procedures/bundle-mcp` keeps it out of the MCP tools.
  - `json.query` has the option `matchValues`. With `false`, each match has only its pointer.
  - `parsePointer` and `parsePath` have the option `prototypeKeys: "read"`. `json.query` uses it, so it accepts each pointer that it gives.
  - The parameters of the functions have the read-only type `JsonInput`, so a caller needs no cast.
  
  Changes of behavior:
  
  - `diffJson`, `mergePatch`, `applyPatch` and `stringifyYaml` refuse a value that is not JSON, with the code `NOT_JSON`.
  - `assertJson` accepts an object that is at two places of a value. It refuses an object that is in itself, and a value whose shared parts have more than 1,000,000 values in a copy.
  - `json.diff` gives the shortest list of changes of an array, up to a limit of work.
  - The work of `json.diff`, `json.merge` and `mergeThreeWay` no longer grows with the square of the depth.
  - `mergeThreeWay` keeps the order of the keys of `ours`. The new keys of `theirs` come after them.
  - In a path, the `$` of `$ref` or `$defs.a` is a part of the name. A quoted key has the escapes of RFC 9535, and another escape is an error.
  - The matches of `..` have each location one time.
  - `parseYaml` with `all: true` gives no null for an end marker with no document before it, and a text with one document and such a marker is not an error. The error of a second document names the option `all`.
  - `stringifyYaml` refuses a bad `indent` or `lineWidth` with the code `INVALID_YAML`.
  - `stringifyCsv` refuses the rows that `parseCsv` does not give again. These are a row with no field, a row with more fields than names, and an equal name two times.
  - `formulaSafe` also guards a formula after a separator in the text, and the full-width forms of the signs.
  
  The documents name RFC 7396 for the JSON merge patch. It replaces RFC 7386. In `@procedures/client`, `@procedures/collections` and `@procedures/mcp-dev-tools`, only this text and the description of an input change.
  
  MINOR of `@procedures/json`: before 1.0.0, a breaking change raises MINOR, and some functions refuse an input that they accepted before. PATCH of the others: no export changes.

### Patch Changes

- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/compiler@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/compiler@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/compiler@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/compiler@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/compiler@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/compiler@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/compiler@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/compiler@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/compiler@0.75.1

## 0.75.0

### Patch Changes

- a631fca: The error message of `INVALID_YAML` has the problem and its place, and no code frame. The code frame repeated the text of the caller, and the message of an error goes into the span of the call. A PATCH, because the error code and the first line of the message stay the same.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [c7cea42]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/compiler@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/compiler@0.74.1

## 0.74.0

### Patch Changes

- 333fc00: `stringifyCsv` and the procedure `csv.stringify` get the option `formulas: "escape"`. It puts a `'` before each text that a spreadsheet reads as a formula. The new function `formulaSafe` gives the same guard for one text. The default `"keep"` does not change the text. PATCH: an additive change of the client group (D13).
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [3850c2e]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
- Updated dependencies [333fc00]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
  - @procedures/compiler@0.74.0
  - @procedures/client@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/compiler@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [aa09607]
- Updated dependencies [4321bb1]
- Updated dependencies [28cf8f0]
- Updated dependencies [245d962]
- Updated dependencies [a3ff20c]
- Updated dependencies [ee799cf]
- Updated dependencies [52ceba6]
  - @procedures/compiler@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/compiler@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/compiler@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/compiler@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/compiler@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/compiler@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/compiler@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/compiler@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/compiler@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/compiler@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/compiler@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/compiler@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/compiler@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/compiler@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/compiler@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/compiler@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/compiler@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/compiler@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/compiler@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/compiler@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/compiler@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/compiler@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/compiler@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/compiler@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/compiler@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/compiler@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/compiler@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/compiler@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/compiler@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/compiler@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/compiler@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/compiler@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/compiler@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/compiler@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/compiler@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/compiler@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/compiler@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/compiler@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/compiler@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10
  - @procedures/compiler@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/compiler@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/compiler@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/compiler@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/compiler@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/compiler@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/compiler@0.68.4

## 0.68.3

### Patch Changes

- 5d65da9: `parseCsv` and the procedure `csv.parse` take a new option `quote`: the character around a field that has the delimiter, a line break or a quote. The default stays a double quote. Some government files put each field in single quotes. Use `quote: "'"` for them. With another quote, a double quote is a normal character, and it can be the delimiter.
- @procedures/client@0.68.3
  - @procedures/compiler@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/compiler@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/compiler@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/compiler@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/compiler@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/compiler@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
- Updated dependencies [420ebdc]
- Updated dependencies [f1c599f]
  - @procedures/compiler@0.65.0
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
  - @procedures/compiler@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/compiler@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [4ce6ac9]
- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/compiler@0.62.1
  - @procedures/client@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [b7fbc8e]
- Updated dependencies [14f61a7]
- Updated dependencies [b3e65e7]
- Updated dependencies [9efdd12]
- Updated dependencies [870f429]
  - @procedures/compiler@0.62.0
  - @procedures/client@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [56cd2bc]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/compiler@0.61.0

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
  - @procedures/compiler@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/compiler@0.60.0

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
  - @procedures/compiler@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/compiler@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/compiler@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/compiler@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/compiler@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/compiler@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
  - @procedures/client@0.56.0
  - @procedures/compiler@0.56.0

## 0.55.2

### Patch Changes

- 12ececd: The root entry of `@procedures/json` exports `parseJsonOrUndefined(text)`. It reads a JSON text and gives `undefined` when the text is not valid JSON. It does not throw.
  
  - A key `__proto__` of the text stays data, as in the other functions of the package.
  - `@procedures/npm/measures` uses it to read the response bodies of the use measures.
- @procedures/client@0.55.2
  - @procedures/compiler@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/compiler@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0
  - @procedures/compiler@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/compiler@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/compiler@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/compiler@0.53.1

## 0.53.0

### Patch Changes

- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/compiler@0.53.0

## 0.52.5

### Patch Changes

- f39708c: The root entry exports `isPlainObject`. The function gives true for an object whose prototype is `Object.prototype` or null. An app can import it and delete its own copy.
- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/compiler@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/compiler@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/compiler@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/compiler@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/compiler@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/compiler@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/compiler@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/compiler@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/compiler@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/compiler@0.49.0

## 0.48.2

### Patch Changes

- 05b1c13: Add `mergeThreeWay`. It joins two changes of one base value, and it gives the merged value and the list of its conflicts as data. An array merges whole.
- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/compiler@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/compiler@0.48.1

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
  - @procedures/compiler@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/compiler@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/compiler@0.47.1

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
  - @procedures/compiler@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/compiler@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/compiler@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/compiler@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/compiler@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/compiler@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/compiler@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/compiler@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/compiler@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/compiler@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/compiler@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/compiler@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/compiler@0.36.0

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
  - @procedures/compiler@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/compiler@0.35.0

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
  - @procedures/client@0.34.0
  - @procedures/compiler@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/compiler@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/compiler@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/compiler@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/compiler@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/compiler@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/compiler@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/compiler@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8
  - @procedures/compiler@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/compiler@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/compiler@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5
  - @procedures/compiler@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/compiler@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3
  - @procedures/compiler@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/compiler@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/compiler@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/compiler@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/compiler@0.26.2

## 0.26.1

### Patch Changes

- 63035b0: A faster start (roadmap O50): an import of `@procedures/json/module` or `@procedures/json/register` does not load the `yaml` package. The procedures `yaml.parse` and `yaml.stringify` load it when they first start. This change does not change an export, a type or a result.
  
  New: the entry `@procedures/json/csv`. It exports `parseCsv`, `stringifyCsv`, `csvParse`, `csvStringify`, their types and `JsonError`, with the same signatures as the root. Its imports reach no other package: no `yaml`, no `zod` and no `@procedures/client`. The root continues to export these functions.
  
  The root of the package still loads `yaml` at import, because `parseYaml` and `stringifyYaml` are synchronous functions. The root of `@procedures/client` does not load `ws` since 0.20.0 (CLI-6 step 2). A new test of each package keeps these imports out.
- @procedures/client@0.26.1
  - @procedures/compiler@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/compiler@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/compiler@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/compiler@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/compiler@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/compiler@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/compiler@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/compiler@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/compiler@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/compiler@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/compiler@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/compiler@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/compiler@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/compiler@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/compiler@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/compiler@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/compiler@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/compiler@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/compiler@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/compiler@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/compiler@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1
  - @procedures/compiler@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/compiler@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/compiler@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/compiler@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/compiler@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/compiler@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/compiler@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/compiler@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/compiler@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/compiler@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/compiler@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/compiler@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/compiler@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/compiler@0.8.1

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
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/compiler@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/compiler@0.7.0

## 0.6.0

### Minor Changes

- f3e23e3: New CSV reader and writer (RFC 4180). The functions `parseCsv(text, options)` and `stringifyCsv(rows, options)` and the pure procedures `csv.parse` and `csv.stringify` read and write CSV text.
  
  - The parse reads a quoted field with the delimiter, line breaks and doubled quotes (`""`). It reads CRLF, LF and CR, and it removes a byte order mark at the start.
  - The options of the parse are `delimiter`, `header` (an object for each row), `trim` and `skipEmptyLines`.
  - The writer writes arrays or objects. A field gets quotes only when it needs them. Each row ends with CRLF, or with LF when `lineBreak` is `"\n"`.
  - Bad text and bad rows throw a `JsonError` with the new code `INVALID_CSV`.
  - The MCP server of `@procedures/bundle-mcp` does not show the `csv` procedures as tools.

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/compiler@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/compiler@0.5.0

## 0.4.0

### Patch Changes

- b2a1a1e: The README and the TSDoc of `JsonError` say that a server sends the error with its own code, for example `NOT_JSON`. Since `@procedures/client` keeps the code of a handler error, a caller over HTTP or WebSocket gets that code, not `HANDLER_ERROR`.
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
  - @procedures/compiler@0.4.0

## 0.3.0

### Minor Changes

- a6b01a9: The new package `@procedures/json` (roadmap R39) has seven pure procedures (`PURE_EFFECTS`): `json.query` (a JSON Pointer or a path query), `json.patch` (RFC 6902), `json.diff` (it gives an RFC 6902 patch), `json.merge` (RFC 7386), `json.validate` (a subset of JSON Schema, with the keywords that the check does not examine in `unchecked`), `yaml.parse` and `yaml.stringify`.
  
  A pointer, a path, a patch and a merge patch cannot name `__proto__`, `constructor` or `prototype`. A key `__proto__` in the data stays data. The YAML text of `yaml.stringify` is YAML 1.2 that a YAML 1.1 reader reads as the same value. Property tests examine that a patch from `json.diff` gives the second value, and that `yaml.parse` of the text of `yaml.stringify` gives the value again.

### Patch Changes

- Updated dependencies [ddea529]
- Updated dependencies [b2a3e3a]
- Updated dependencies [a8c47f1]
- Updated dependencies [381ce3a]
- Updated dependencies [0c627f8]
- Updated dependencies [ae7f05f]
- Updated dependencies [7873940]
- Updated dependencies [29a7b29]
- Updated dependencies [9bc2ddb]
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
- Updated dependencies [f5ed492]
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
  - @procedures/compiler@0.3.0
