# @procedures/lib

## 0.77.5

### Patch Changes

- cfec49f: The procedures read a file that can be missing in one call, and they make a new file with the mode `create`. Thus a file of another writer is never replaced. A path that the system does not let them examine is an error, and not a missing file.
- cfec49f: The calls of `fs.*` use the types of `@procedures/fs/types` in place of local copies.
  
  `lib.audit` gives the field `error` for a package that it cannot examine, and it audits the other packages.
- Updated dependencies [cfec49f]
- Updated dependencies [f6b75ec]
- Updated dependencies [cfec49f]
- Updated dependencies [cfec49f]
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [cfec49f]
  - @procedures/fs@0.79.1
  - @procedures/client@0.77.7
  - @procedures/shell@0.79.0
  - @procedures/git@0.78.4
  - @procedures/pnpm@0.77.3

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
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/git@0.78.0
  - @procedures/shell@0.78.0
  - @procedures/pnpm@0.77.2

## 0.77.1

### Patch Changes

- 739d537: `lib.new` makes a package with a version of its own in a workspace with no fixed group. The package starts at `0.1.0`, and it gets the license, the repository and the other publish fields of `@procedures/client`. Before, a workspace with no fixed group gave no publish fields. A workspace with a fixed group works as before.
- Updated dependencies [2405872]
- Updated dependencies [28ba78a]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [fbcc6f5]
- Updated dependencies [7137c36]
- Updated dependencies [8820a26]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/fs@0.77.1
  - @procedures/dag@0.77.1
  - @procedures/pnpm@0.77.1

## 0.77.0

### Patch Changes

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/git@0.77.0
  - @procedures/pnpm@0.77.0
  - @procedures/client@0.77.0
  - @procedures/dag@0.77.0
  - @procedures/fs@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/dag@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/git@0.76.6
  - @procedures/pnpm@0.76.6
  - @procedures/shell@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
- Updated dependencies [539495b]
  - @procedures/dag@0.76.5
  - @procedures/fs@0.76.5
  - @procedures/git@0.76.5
  - @procedures/pnpm@0.76.5
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/git@0.76.4
  - @procedures/client@0.76.4
  - @procedures/pnpm@0.76.4
  - @procedures/dag@0.76.4
  - @procedures/fs@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/git@0.76.3
  - @procedures/shell@0.76.3
  - @procedures/dag@0.76.3
  - @procedures/fs@0.76.3
  - @procedures/pnpm@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/dag@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/git@0.76.2
  - @procedures/pnpm@0.76.2
  - @procedures/shell@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/dag@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/git@0.76.1
  - @procedures/pnpm@0.76.1
  - @procedures/shell@0.76.1

## 0.76.0

### Patch Changes

- b111fc9: The packages use `@mark1russell7/collections` 0.13.3, and its functions in place of three local copies.
  
  - `@procedures/lib` finds a cycle of packages with `stronglyConnectedComponents`. The local copy of the algorithm of Tarjan is gone.
  - `@procedures/eventlog` and `@procedures/mongo` split a list with `chunk`.
  - `@procedures/collections-graph` has four new procedures: `componentHeights`, `cyclicComponents`, `reachableCompact` and `postorder`. `@procedures/collections` has `collections.partsOf`.
  - `defaultEq` of the library changed: `NaN` equals `NaN`, as in a native `Map`.
  
  This is a PATCH before 1.0.0: only new procedures, and no name or call changes.
- Updated dependencies [410ed5c]
- Updated dependencies [e91e142]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/git@0.76.0
  - @procedures/dag@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/pnpm@0.76.0
  - @procedures/shell@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/git@0.75.1
  - @procedures/pnpm@0.75.1
  - @procedures/shell@0.75.1
  - @procedures/client@0.75.1
  - @procedures/dag@0.75.1

## 0.75.0

### Patch Changes

- f9aa608: The dependency `ts-morph` moves from 24 to 28. The `minimatch` of ts-morph 24 has published advisories. The rename procedure and the search for import cycles give the same results. SemVer: PATCH. It is a dependency update with no change of the public API.
- 05a2b6a: Each replacement of a text takes a function, so a value with `$&` or `$$` stays as it is. Before, the bundle of `@procedures/node` failed for a source in a folder with `$&` in its name.
  
  A PATCH, because this is a bug fix with no change of the API.
- a631fca: The diagnostics of these packages are log records with the trace context, and they do not go to the console.
  
  - `@procedures/shell`, `@procedures/peer`, `@procedures/mcp`, `@procedures/mcp-server`, `@procedures/lib` and `@procedures/better-auth` give their diagnostics to `diagnostics()` of `@mark1russell7/otel-ts/log`. A program with no logger provider gets no line.
  - The default of `warn` of `SessionPrincipals` is a log record of the severity WARN.
  - `lib.rename` gives its progress as log records. The first and the last record have the severity INFO.
  - The servers and `mark` write their lines for a person through the printer of `@mark1russell7/text/print`. The printer hides each known form of a token.
  - `mark --verbose` writes its lines about the load of the packages to stderr. Before, some lines went to stdout.
  - The debug line of the MCP server with its configuration does not show the token of the HTTP endpoint.
  
  A patch: no export and no type changes.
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
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/git@0.75.0
  - @procedures/shell@0.75.0
  - @procedures/dag@0.75.0
  - @procedures/fs@0.75.0
  - @procedures/pnpm@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/git@0.74.1
  - @procedures/pnpm@0.74.1
  - @procedures/client@0.74.1
  - @procedures/dag@0.74.1
  - @procedures/fs@0.74.1

## 0.74.0

### Patch Changes

- 20898a9: `lib.new` adds a new package to the `devDependencies` of `@procedures/mark` and `@procedures/site`, the packages that list each package. Its last operations give the commands of the next steps: the install, the build and the coverage floor. Before, the first CI run of a new package failed on the missing lists.
  
  A PATCH, as the rule for 0.x gives for a new feature.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [333fc00]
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
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/dag@0.74.0
  - @procedures/git@0.74.0
  - @procedures/shell@0.74.0
  - @procedures/pnpm@0.74.0
  - @procedures/fs@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/dag@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/git@0.73.0
  - @procedures/pnpm@0.73.0
  - @procedures/shell@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/pnpm@0.72.0
  - @procedures/client@0.72.0
  - @procedures/git@0.72.0
  - @procedures/dag@0.72.0
  - @procedures/fs@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/dag@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/git@0.71.5
  - @procedures/pnpm@0.71.5
  - @procedures/shell@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/dag@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/git@0.71.4
  - @procedures/pnpm@0.71.4
  - @procedures/shell@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/dag@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/git@0.71.3
  - @procedures/pnpm@0.71.3
  - @procedures/shell@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/dag@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/git@0.71.2
  - @procedures/pnpm@0.71.2
  - @procedures/shell@0.71.2

## 0.71.1

### Patch Changes

- Updated dependencies [f3917a4]
  - @procedures/pnpm@0.71.1
  - @procedures/client@0.71.1
  - @procedures/dag@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/git@0.71.1
  - @procedures/shell@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/client@0.71.0
  - @procedures/shell@0.71.0
  - @procedures/dag@0.71.0
  - @procedures/fs@0.71.0
  - @procedures/git@0.71.0
  - @procedures/pnpm@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/dag@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/git@0.70.11
  - @procedures/pnpm@0.70.11
  - @procedures/shell@0.70.11

## 0.70.10

### Patch Changes

- 87cffa2: `lib new` copies the publish fields of the group package (`homepage`, `bugs`, `license`, `author`, `publishConfig`, and `repository` with the folder of the new package) and its license file. Each entry gets the condition `default`. Before, the package check and the conventions refused each new package. A patch: a bug fix.
- @procedures/client@0.70.10
  - @procedures/dag@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/git@0.70.10
  - @procedures/pnpm@0.70.10
  - @procedures/shell@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/dag@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/git@0.70.9
  - @procedures/pnpm@0.70.9
  - @procedures/shell@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/dag@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/git@0.70.8
  - @procedures/pnpm@0.70.8
  - @procedures/shell@0.70.8

## 0.70.7

### Patch Changes

- Updated dependencies [f055799]
  - @procedures/git@0.70.7
  - @procedures/client@0.70.7
  - @procedures/dag@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/pnpm@0.70.7
  - @procedures/shell@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/dag@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/git@0.70.6
  - @procedures/pnpm@0.70.6
  - @procedures/shell@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/dag@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/git@0.70.5
  - @procedures/pnpm@0.70.5
  - @procedures/shell@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/dag@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/git@0.70.4
  - @procedures/pnpm@0.70.4
  - @procedures/shell@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/dag@0.70.3
  - @procedures/fs@0.70.3
  - @procedures/git@0.70.3
  - @procedures/pnpm@0.70.3
  - @procedures/shell@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/dag@0.70.2
  - @procedures/fs@0.70.2
  - @procedures/git@0.70.2
  - @procedures/pnpm@0.70.2
  - @procedures/shell@0.70.2

## 0.70.1

### Patch Changes

- Updated dependencies [1aff15d]
  - @procedures/shell@0.70.1
  - @procedures/git@0.70.1
  - @procedures/pnpm@0.70.1
  - @procedures/client@0.70.1
  - @procedures/dag@0.70.1
  - @procedures/fs@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/dag@0.70.0
  - @procedures/fs@0.70.0
  - @procedures/git@0.70.0
  - @procedures/pnpm@0.70.0
  - @procedures/shell@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [cce6d48]
  - @procedures/shell@0.69.10
  - @procedures/git@0.69.10
  - @procedures/pnpm@0.69.10
  - @procedures/client@0.69.10
  - @procedures/dag@0.69.10
  - @procedures/fs@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/dag@0.69.9
  - @procedures/fs@0.69.9
  - @procedures/git@0.69.9
  - @procedures/pnpm@0.69.9
  - @procedures/shell@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/dag@0.69.8
  - @procedures/fs@0.69.8
  - @procedures/git@0.69.8
  - @procedures/pnpm@0.69.8
  - @procedures/shell@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/dag@0.69.7
  - @procedures/fs@0.69.7
  - @procedures/git@0.69.7
  - @procedures/pnpm@0.69.7
  - @procedures/shell@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/dag@0.69.6
  - @procedures/fs@0.69.6
  - @procedures/git@0.69.6
  - @procedures/pnpm@0.69.6
  - @procedures/shell@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/dag@0.69.5
  - @procedures/fs@0.69.5
  - @procedures/git@0.69.5
  - @procedures/pnpm@0.69.5
  - @procedures/shell@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/dag@0.69.4
  - @procedures/fs@0.69.4
  - @procedures/git@0.69.4
  - @procedures/pnpm@0.69.4
  - @procedures/shell@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/dag@0.69.3
  - @procedures/fs@0.69.3
  - @procedures/git@0.69.3
  - @procedures/pnpm@0.69.3
  - @procedures/shell@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/dag@0.69.2
  - @procedures/fs@0.69.2
  - @procedures/git@0.69.2
  - @procedures/pnpm@0.69.2
  - @procedures/shell@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/dag@0.69.1
  - @procedures/fs@0.69.1
  - @procedures/git@0.69.1
  - @procedures/pnpm@0.69.1
  - @procedures/shell@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/dag@0.69.0
  - @procedures/fs@0.69.0
  - @procedures/git@0.69.0
  - @procedures/pnpm@0.69.0
  - @procedures/shell@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/dag@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/git@0.68.19
  - @procedures/pnpm@0.68.19
  - @procedures/shell@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/dag@0.68.18
  - @procedures/fs@0.68.18
  - @procedures/git@0.68.18
  - @procedures/pnpm@0.68.18
  - @procedures/shell@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/dag@0.68.17
  - @procedures/fs@0.68.17
  - @procedures/git@0.68.17
  - @procedures/pnpm@0.68.17
  - @procedures/shell@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/dag@0.68.16
  - @procedures/fs@0.68.16
  - @procedures/git@0.68.16
  - @procedures/pnpm@0.68.16
  - @procedures/shell@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/dag@0.68.15
  - @procedures/fs@0.68.15
  - @procedures/git@0.68.15
  - @procedures/pnpm@0.68.15
  - @procedures/shell@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/dag@0.68.14
  - @procedures/fs@0.68.14
  - @procedures/git@0.68.14
  - @procedures/pnpm@0.68.14
  - @procedures/shell@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/dag@0.68.13
  - @procedures/fs@0.68.13
  - @procedures/git@0.68.13
  - @procedures/pnpm@0.68.13
  - @procedures/shell@0.68.13

## 0.68.12

### Patch Changes

- Updated dependencies [382be9d]
  - @procedures/shell@0.68.12
  - @procedures/git@0.68.12
  - @procedures/pnpm@0.68.12
  - @procedures/client@0.68.12
  - @procedures/dag@0.68.12
  - @procedures/fs@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/dag@0.68.11
  - @procedures/fs@0.68.11
  - @procedures/git@0.68.11
  - @procedures/pnpm@0.68.11
  - @procedures/shell@0.68.11

## 0.68.10

### Patch Changes

- Updated dependencies [c2899fe]
  - @procedures/shell@0.68.10
  - @procedures/git@0.68.10
  - @procedures/pnpm@0.68.10
  - @procedures/client@0.68.10
  - @procedures/dag@0.68.10
  - @procedures/fs@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/dag@0.68.9
  - @procedures/fs@0.68.9
  - @procedures/git@0.68.9
  - @procedures/pnpm@0.68.9
  - @procedures/shell@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/dag@0.68.8
  - @procedures/fs@0.68.8
  - @procedures/git@0.68.8
  - @procedures/pnpm@0.68.8
  - @procedures/shell@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/dag@0.68.7
  - @procedures/fs@0.68.7
  - @procedures/git@0.68.7
  - @procedures/pnpm@0.68.7
  - @procedures/shell@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/dag@0.68.6
  - @procedures/fs@0.68.6
  - @procedures/git@0.68.6
  - @procedures/pnpm@0.68.6
  - @procedures/shell@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/dag@0.68.5
  - @procedures/fs@0.68.5
  - @procedures/git@0.68.5
  - @procedures/pnpm@0.68.5
  - @procedures/shell@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/dag@0.68.4
  - @procedures/fs@0.68.4
  - @procedures/git@0.68.4
  - @procedures/pnpm@0.68.4
  - @procedures/shell@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/dag@0.68.3
  - @procedures/fs@0.68.3
  - @procedures/git@0.68.3
  - @procedures/pnpm@0.68.3
  - @procedures/shell@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/dag@0.68.2
  - @procedures/fs@0.68.2
  - @procedures/git@0.68.2
  - @procedures/pnpm@0.68.2
  - @procedures/shell@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/dag@0.68.1
  - @procedures/fs@0.68.1
  - @procedures/git@0.68.1
  - @procedures/pnpm@0.68.1
  - @procedures/shell@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/git@0.68.0
  - @procedures/client@0.68.0
  - @procedures/dag@0.68.0
  - @procedures/fs@0.68.0
  - @procedures/pnpm@0.68.0
  - @procedures/shell@0.68.0

## 0.67.0

### Patch Changes

- Updated dependencies [56d7288]
  - @procedures/pnpm@0.67.0
  - @procedures/client@0.67.0
  - @procedures/dag@0.67.0
  - @procedures/fs@0.67.0
  - @procedures/git@0.67.0
  - @procedures/shell@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/dag@0.66.0
  - @procedures/fs@0.66.0
  - @procedures/git@0.66.0
  - @procedures/pnpm@0.66.0
  - @procedures/shell@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
- Updated dependencies [f1c599f]
  - @procedures/client@0.65.0
  - @procedures/fs@0.65.0
  - @procedures/dag@0.65.0
  - @procedures/git@0.65.0
  - @procedures/pnpm@0.65.0
  - @procedures/shell@0.65.0

## 0.64.0

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [083b43b]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/dag@0.64.0
  - @procedures/fs@0.64.0
  - @procedures/git@0.64.0
  - @procedures/pnpm@0.64.0
  - @procedures/shell@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/dag@0.63.0
  - @procedures/fs@0.63.0
  - @procedures/git@0.63.0
  - @procedures/pnpm@0.63.0
  - @procedures/shell@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/dag@0.62.1
  - @procedures/fs@0.62.1
  - @procedures/git@0.62.1
  - @procedures/pnpm@0.62.1
  - @procedures/shell@0.62.1

## 0.62.0

### Patch Changes

- fdb89bc: The path, glob and walk functions of three packages move to their home, `@mark1russell7/files` (roadmap CLI-125).
  
  - `@procedures/fs`: `isInside` is a re-export of `@mark1russell7/files`. With `dot: true`, `fs.glob` uses `findEntriesAsync` of `@mark1russell7/files`, and its walk does not block the event loop.
  - `@procedures/fs`: with `dot: true`, an absolute pattern under `cwd` matches. Before, it matched nothing. The other matches do not change.
  - `@procedures/lib`: `expandHome` is a re-export of `@mark1russell7/files`. `findWorkspaceRoot` uses `findUp`.
  - `@procedures/archive`: the walk of `archive.create` uses `walk` of `@mark1russell7/files`. `portableLinkTarget` uses `toPosix`. The limits and the error codes do not change.
  - `@procedures/peer`: the range of `@mark1russell7/files` is `^0.0.4`, as in the other packages. The code does not change.
- 2b6a9bd: `lib.new` adds the new package to the fixed group of `@procedures/client` in `.changeset/config.json`. It also gives the package the version of that group. Before, the package kept the version of cue (0.1.0), and the package check failed on two versions until a person set the version.
  
  PATCH: before 1.0.0, a backward-compatible fix raises PATCH. A workspace with no fixed group of `@procedures/client` keeps the old behavior.
- Updated dependencies [14f61a7]
- Updated dependencies [fdb89bc]
  - @procedures/client@0.62.0
  - @procedures/fs@0.62.0
  - @procedures/dag@0.62.0
  - @procedures/git@0.62.0
  - @procedures/pnpm@0.62.0
  - @procedures/shell@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [84d9551]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/fs@0.61.0
  - @procedures/dag@0.61.0
  - @procedures/git@0.61.0
  - @procedures/pnpm@0.61.0
  - @procedures/shell@0.61.0

## 0.60.1

### Patch Changes

- Updated dependencies [beca782]
- Updated dependencies [d472a8b]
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
  - @procedures/shell@0.60.1
  - @procedures/fs@0.60.1
  - @procedures/git@0.60.1
  - @procedures/pnpm@0.60.1
  - @procedures/dag@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [7250ac5]
- Updated dependencies [3075d86]
  - @procedures/shell@0.60.0
  - @procedures/client@0.60.0
  - @procedures/git@0.60.0
  - @procedures/pnpm@0.60.0
  - @procedures/dag@0.60.0
  - @procedures/fs@0.60.0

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
  - @procedures/dag@0.59.1
  - @procedures/git@0.59.1
  - @procedures/pnpm@0.59.1
  - @procedures/shell@0.59.1

## 0.59.0

### Minor Changes

- 8f8e5b2: **Breaking change:** each listener examines the `Host` header. By default, only `localhost`, `127.0.0.1`, `[::1]` and IP addresses pass. Give each other name with `--allowed-host` or `allowedHosts`.
  
  The browser checks examine the `Host` header on each listener. Before, they examined it only on a loopback address. A server on a LAN address (`0.0.0.0`) accepted each host name.
  
  A request must name one of these hosts in its `Host` header:
  
  - A loopback name: `localhost`, `127.0.0.1` or `[::1]`.
  - An IP address, for example `192.168.1.20` or `[fe80::1]`.
  - A name of `browser.allowedHosts` of the host policy, with any letter case.
  
  A request with another name gets `FORBIDDEN` (403) with the reason `host-header-not-allowed`. A request without a `Host` header gets it too. The message of the refusal names `allowedHosts` and `--allowed-host`. `browser.allowedHosts: "*"` turns the check off.
  
  The server command and `mark --server` get the option `--allowed-host <names>`. Repeat the option, or separate the names with commas. `@procedures/server` exports `parseAllowedHosts`.
  
  Migration steps:
  
  - A server that a LAN, a proxy or a container network reaches by a name: give the name in `browser.allowedHosts` of `hostPolicy()`. Or start the server with `--allowed-host <name>`.
  - An MCP face on HTTP that clients reach by a name: give the name in `http.allowedHosts` of the face, or in `browser.allowedHosts` of the policy.
  - A server that clients reach by `localhost` or by an IP address: no change.

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/dag@0.59.0
  - @procedures/fs@0.59.0
  - @procedures/git@0.59.0
  - @procedures/pnpm@0.59.0
  - @procedures/shell@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/dag@0.58.2
  - @procedures/fs@0.58.2
  - @procedures/git@0.58.2
  - @procedures/pnpm@0.58.2
  - @procedures/shell@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/dag@0.58.1
  - @procedures/fs@0.58.1
  - @procedures/git@0.58.1
  - @procedures/pnpm@0.58.1
  - @procedures/shell@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/dag@0.58.0
  - @procedures/fs@0.58.0
  - @procedures/git@0.58.0
  - @procedures/pnpm@0.58.0
  - @procedures/shell@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/dag@0.57.0
  - @procedures/fs@0.57.0
  - @procedures/git@0.57.0
  - @procedures/pnpm@0.57.0
  - @procedures/shell@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/dag@0.56.0
  - @procedures/fs@0.56.0
  - @procedures/git@0.56.0
  - @procedures/pnpm@0.56.0
  - @procedures/shell@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/dag@0.55.2
  - @procedures/fs@0.55.2
  - @procedures/git@0.55.2
  - @procedures/pnpm@0.55.2
  - @procedures/shell@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/dag@0.55.1
  - @procedures/fs@0.55.1
  - @procedures/git@0.55.1
  - @procedures/pnpm@0.55.1
  - @procedures/shell@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/shell@0.55.0
  - @procedures/fs@0.55.0
  - @procedures/dag@0.55.0
  - @procedures/git@0.55.0
  - @procedures/pnpm@0.55.0

## 0.54.1

### Patch Changes

- 25dd6f5: `lib.new` writes `!dist/.tsbuildinfo` after `dist` in the field `files` of a new package, so npm does not pack the build info file of tsc. With cue 2.1.3 the entry is already there, and `lib.new` does not add a second one.
  
  The module of `@procedures/lib` brings the module of `@procedures/shell`. Before, `createRegistry(libModule)` had no `shell.run`, and `lib.new` uses it.
  
  PATCH: a bug fix, the exports do not change.
- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/dag@0.54.1
  - @procedures/fs@0.54.1
  - @procedures/git@0.54.1
  - @procedures/pnpm@0.54.1
  - @procedures/shell@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/dag@0.54.0
  - @procedures/client@0.54.0
  - @procedures/fs@0.54.0
  - @procedures/git@0.54.0
  - @procedures/pnpm@0.54.0
  - @procedures/shell@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/dag@0.53.1
  - @procedures/fs@0.53.1
  - @procedures/git@0.53.1
  - @procedures/pnpm@0.53.1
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
  - @procedures/dag@0.53.0
  - @procedures/fs@0.53.0
  - @procedures/git@0.53.0
  - @procedures/pnpm@0.53.0
  - @procedures/shell@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/dag@0.52.5
  - @procedures/fs@0.52.5
  - @procedures/git@0.52.5
  - @procedures/pnpm@0.52.5
  - @procedures/shell@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/dag@0.52.4
  - @procedures/fs@0.52.4
  - @procedures/git@0.52.4
  - @procedures/pnpm@0.52.4
  - @procedures/shell@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/dag@0.52.3
  - @procedures/fs@0.52.3
  - @procedures/git@0.52.3
  - @procedures/pnpm@0.52.3
  - @procedures/shell@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/dag@0.52.2
  - @procedures/fs@0.52.2
  - @procedures/git@0.52.2
  - @procedures/pnpm@0.52.2
  - @procedures/shell@0.52.2

## 0.52.1

### Patch Changes

- Updated dependencies [d0f3362]
  - @procedures/git@0.52.1
  - @procedures/client@0.52.1
  - @procedures/dag@0.52.1
  - @procedures/fs@0.52.1
  - @procedures/pnpm@0.52.1
  - @procedures/shell@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/dag@0.52.0
  - @procedures/fs@0.52.0
  - @procedures/git@0.52.0
  - @procedures/pnpm@0.52.0
  - @procedures/shell@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/dag@0.51.0
  - @procedures/fs@0.51.0
  - @procedures/git@0.51.0
  - @procedures/pnpm@0.51.0
  - @procedures/shell@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/dag@0.50.0
  - @procedures/fs@0.50.0
  - @procedures/git@0.50.0
  - @procedures/pnpm@0.50.0
  - @procedures/shell@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/dag@0.49.1
  - @procedures/fs@0.49.1
  - @procedures/git@0.49.1
  - @procedures/pnpm@0.49.1
  - @procedures/shell@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/dag@0.49.0
  - @procedures/fs@0.49.0
  - @procedures/git@0.49.0
  - @procedures/pnpm@0.49.0
  - @procedures/shell@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/dag@0.48.2
  - @procedures/fs@0.48.2
  - @procedures/git@0.48.2
  - @procedures/pnpm@0.48.2
  - @procedures/shell@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/dag@0.48.1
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
  - @procedures/shell@0.48.0
  - @procedures/dag@0.48.0
  - @procedures/pnpm@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [2684531]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/dag@0.47.2
  - @procedures/fs@0.47.2
  - @procedures/git@0.47.2
  - @procedures/pnpm@0.47.2
  - @procedures/shell@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [74f2f24]
- Updated dependencies [f845c6d]
  - @procedures/dag@0.47.1
  - @procedures/client@0.47.1
  - @procedures/fs@0.47.1
  - @procedures/git@0.47.1
  - @procedures/pnpm@0.47.1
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
  - @procedures/dag@0.47.0
  - @procedures/fs@0.47.0
  - @procedures/git@0.47.0
  - @procedures/pnpm@0.47.0
  - @procedures/shell@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/dag@0.46.0
  - @procedures/fs@0.46.0
  - @procedures/git@0.46.0
  - @procedures/pnpm@0.46.0
  - @procedures/shell@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/dag@0.45.0
  - @procedures/fs@0.45.0
  - @procedures/git@0.45.0
  - @procedures/pnpm@0.45.0
  - @procedures/shell@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/dag@0.44.0
  - @procedures/fs@0.44.0
  - @procedures/git@0.44.0
  - @procedures/pnpm@0.44.0
  - @procedures/shell@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/dag@0.43.0
  - @procedures/fs@0.43.0
  - @procedures/git@0.43.0
  - @procedures/pnpm@0.43.0
  - @procedures/shell@0.43.0

## 0.42.0

### Patch Changes

- 10d58a3: `CLI_GLOBAL_FLAGS` has the new server option `--idle-timeout` of `mark --server` (CLI-27).
- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/dag@0.42.0
  - @procedures/fs@0.42.0
  - @procedures/git@0.42.0
  - @procedures/pnpm@0.42.0
  - @procedures/shell@0.42.0

## 0.41.1

### Patch Changes

- 69cee92: Two source comments record an exception to a rule of the repository (the deferred findings of the invariants audit of O70). The code does not change.
  
  - `@procedures/claude-cli`: `startTurn()` starts the turn with `spawn`, not with `runCommand()` of `@procedures/shell`. The turn must outlive its host.
  - `@procedures/lib`: the pattern of the old npm scope stays. A workspace can still install the packages of the old scope.
- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/dag@0.41.1
  - @procedures/fs@0.41.1
  - @procedures/git@0.41.1
  - @procedures/pnpm@0.41.1
  - @procedures/shell@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/git@0.41.0
  - @procedures/dag@0.41.0
  - @procedures/fs@0.41.0
  - @procedures/pnpm@0.41.0
  - @procedures/shell@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/dag@0.40.0
  - @procedures/fs@0.40.0
  - @procedures/git@0.40.0
  - @procedures/pnpm@0.40.0
  - @procedures/shell@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/dag@0.39.0
  - @procedures/fs@0.39.0
  - @procedures/git@0.39.0
  - @procedures/pnpm@0.39.0
  - @procedures/shell@0.39.0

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
  - @procedures/dag@0.38.0
  - @procedures/fs@0.38.0
  - @procedures/git@0.38.0
  - @procedures/pnpm@0.38.0
  - @procedures/shell@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/dag@0.37.0
  - @procedures/fs@0.37.0
  - @procedures/git@0.37.0
  - @procedures/pnpm@0.37.0
  - @procedures/shell@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/dag@0.36.0
  - @procedures/fs@0.36.0
  - @procedures/git@0.36.0
  - @procedures/pnpm@0.36.0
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
  - @procedures/dag@0.35.1
  - @procedures/git@0.35.1
  - @procedures/pnpm@0.35.1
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
  - @procedures/dag@0.35.0
  - @procedures/fs@0.35.0

## 0.34.0

### Patch Changes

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
  - @procedures/dag@0.34.0
  - @procedures/git@0.34.0
  - @procedures/pnpm@0.34.0
  - @procedures/shell@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/dag@0.33.0
  - @procedures/fs@0.33.0
  - @procedures/git@0.33.0
  - @procedures/pnpm@0.33.0
  - @procedures/shell@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/dag@0.32.0
  - @procedures/fs@0.32.0
  - @procedures/git@0.32.0
  - @procedures/pnpm@0.32.0
  - @procedures/shell@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/dag@0.31.0
  - @procedures/fs@0.31.0
  - @procedures/git@0.31.0
  - @procedures/pnpm@0.31.0
  - @procedures/shell@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/dag@0.30.0
  - @procedures/fs@0.30.0
  - @procedures/git@0.30.0
  - @procedures/pnpm@0.30.0
  - @procedures/shell@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/dag@0.29.0
  - @procedures/fs@0.29.0
  - @procedures/git@0.29.0
  - @procedures/pnpm@0.29.0
  - @procedures/shell@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/dag@0.28.1
  - @procedures/fs@0.28.1
  - @procedures/git@0.28.1
  - @procedures/pnpm@0.28.1
  - @procedures/shell@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/dag@0.28.0
  - @procedures/fs@0.28.0
  - @procedures/git@0.28.0
  - @procedures/pnpm@0.28.0
  - @procedures/shell@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/shell@0.27.8
  - @procedures/client@0.27.8
  - @procedures/git@0.27.8
  - @procedures/pnpm@0.27.8
  - @procedures/dag@0.27.8
  - @procedures/fs@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/dag@0.27.7
  - @procedures/fs@0.27.7
  - @procedures/git@0.27.7
  - @procedures/pnpm@0.27.7
  - @procedures/shell@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/dag@0.27.6
  - @procedures/fs@0.27.6
  - @procedures/git@0.27.6
  - @procedures/pnpm@0.27.6
  - @procedures/shell@0.27.6

## 0.27.5

### Patch Changes

- Updated dependencies [2daba21]
  - @procedures/fs@0.27.5
  - @procedures/git@0.27.5
  - @procedures/pnpm@0.27.5
  - @procedures/shell@0.27.5
  - @procedures/client@0.27.5
  - @procedures/dag@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/dag@0.27.4
  - @procedures/fs@0.27.4
  - @procedures/git@0.27.4
  - @procedures/pnpm@0.27.4
  - @procedures/shell@0.27.4

## 0.27.3

### Patch Changes

- Updated dependencies [194cdfb]
  - @procedures/fs@0.27.3
  - @procedures/git@0.27.3
  - @procedures/pnpm@0.27.3
  - @procedures/shell@0.27.3
  - @procedures/client@0.27.3
  - @procedures/dag@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/dag@0.27.2
  - @procedures/fs@0.27.2
  - @procedures/git@0.27.2
  - @procedures/pnpm@0.27.2
  - @procedures/shell@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/dag@0.27.1
  - @procedures/fs@0.27.1
  - @procedures/git@0.27.1
  - @procedures/pnpm@0.27.1
  - @procedures/shell@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/dag@0.27.0
  - @procedures/fs@0.27.0
  - @procedures/git@0.27.0
  - @procedures/pnpm@0.27.0
  - @procedures/shell@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/dag@0.26.2
  - @procedures/fs@0.26.2
  - @procedures/git@0.26.2
  - @procedures/pnpm@0.26.2
  - @procedures/shell@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/dag@0.26.1
  - @procedures/fs@0.26.1
  - @procedures/git@0.26.1
  - @procedures/pnpm@0.26.1
  - @procedures/shell@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/dag@0.26.0
  - @procedures/fs@0.26.0
  - @procedures/git@0.26.0
  - @procedures/pnpm@0.26.0
  - @procedures/shell@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/dag@0.25.0
  - @procedures/fs@0.25.0
  - @procedures/git@0.25.0
  - @procedures/pnpm@0.25.0
  - @procedures/shell@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/dag@0.24.1
  - @procedures/fs@0.24.1
  - @procedures/git@0.24.1
  - @procedures/pnpm@0.24.1
  - @procedures/shell@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/dag@0.24.0
  - @procedures/fs@0.24.0
  - @procedures/git@0.24.0
  - @procedures/pnpm@0.24.0
  - @procedures/shell@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/dag@0.23.0
  - @procedures/fs@0.23.0
  - @procedures/git@0.23.0
  - @procedures/pnpm@0.23.0
  - @procedures/shell@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/dag@0.22.1
  - @procedures/fs@0.22.1
  - @procedures/git@0.22.1
  - @procedures/pnpm@0.22.1
  - @procedures/shell@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/dag@0.22.0
  - @procedures/fs@0.22.0
  - @procedures/git@0.22.0
  - @procedures/pnpm@0.22.0
  - @procedures/shell@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/dag@0.21.0
  - @procedures/fs@0.21.0
  - @procedures/git@0.21.0
  - @procedures/pnpm@0.21.0
  - @procedures/shell@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/dag@0.20.0
  - @procedures/fs@0.20.0
  - @procedures/git@0.20.0
  - @procedures/pnpm@0.20.0
  - @procedures/shell@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/dag@0.19.0
  - @procedures/fs@0.19.0
  - @procedures/git@0.19.0
  - @procedures/pnpm@0.19.0
  - @procedures/shell@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/dag@0.18.1
  - @procedures/fs@0.18.1
  - @procedures/git@0.18.1
  - @procedures/pnpm@0.18.1
  - @procedures/shell@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/dag@0.18.0
  - @procedures/fs@0.18.0
  - @procedures/git@0.18.0
  - @procedures/pnpm@0.18.0
  - @procedures/shell@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/dag@0.17.4
  - @procedures/fs@0.17.4
  - @procedures/git@0.17.4
  - @procedures/pnpm@0.17.4
  - @procedures/shell@0.17.4

## 0.17.3

### Patch Changes

- 636f098: New: the procedures host answers the health probes of its service (CLI-9, decision D5). The probes come from `probeHandler()` and `probeServer()` of `@mark1russell7/service/http`. This change is additive, thus it is a PATCH of the client group (decision D13).
  
  - Each listener of `createProcedureHost()` answers `GET /_probes/startup`, `/_probes/readiness` and `/_probes/liveness` from the health of the service. The answer is 200, or 503 with `Retry-After` during the startup and the shutdown. `/_probes/readiness/<controller>` gives the readiness of one controller.
  - The probes need no token and pass no browser check. They give only the status. They mount before the faces, thus a probe path never reaches a procedure. Each other path goes to the faces with the token and the browser checks, as before.
  - A listener does not answer the report of the service (`/_probes/report`), because it names the checks and the dependencies. The procedure `host.health` gives the details with the token.
  - The probes of a listener stop when the intake stops. Thus the listener still closes at the stop of the intake, and a new connection is refused, as before. `probes: { until: "close transports" }` keeps the listener open through the drain: the probes answer 503, and each other request gets 503 with `Retry-After`.
  - The new option `probes` of `createProcedureHost()`: `{ prefix, until }` changes the prefix and the last stage, and `false` turns the probes off. `HOST_PROBE_PREFIX` is `/_probes`. `host.info.probes()` gives the base URL of the probes on each listener.
  - The new option `probes` of `runProcedureHost()`: `{ port, host, prefix, retryAfter }` declares a probe server on a port of its own (`svc.healthServer(probeServer(...))`). It starts first and closes last, thus its probes answer through the whole drain. It also answers `/report`. The listeners of the host then answer no probes, unless the host options give `probes`. `probes()` of the result gives the base URL of each place that answers the probes.
  - The new flag `--probe-port <port>` of `procedure-server`, `mark serve` and `mark --server` gives the probe server, on the address of `--host`. `mark` refuses it without `--server` before a command, as it refuses `--port`. The startup prints the URL of the probes.
  
  Deprecated: at the timeout of 15 s, `server.start` gives `success: true` with the message "still loading" while the process still starts. From the next MINOR of the client group, a start that is not ready at the timeout gives `success: false`, with the PID of the process that still starts. Read the readiness probe or `mark server status` for the state.
  
  Apps: no change. A host with a listener now also answers the paths under `/_probes`. Before, these paths got 404.
- @procedures/client@0.17.3
  - @procedures/dag@0.17.3
  - @procedures/fs@0.17.3
  - @procedures/git@0.17.3
  - @procedures/pnpm@0.17.3
  - @procedures/shell@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/dag@0.17.2
  - @procedures/fs@0.17.2
  - @procedures/git@0.17.2
  - @procedures/pnpm@0.17.2
  - @procedures/shell@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/dag@0.17.1
  - @procedures/fs@0.17.1
  - @procedures/git@0.17.1
  - @procedures/pnpm@0.17.1
  - @procedures/shell@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/dag@0.17.0
  - @procedures/fs@0.17.0
  - @procedures/git@0.17.0
  - @procedures/pnpm@0.17.0
  - @procedures/shell@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/dag@0.16.0
  - @procedures/fs@0.16.0
  - @procedures/git@0.16.0
  - @procedures/pnpm@0.16.0
  - @procedures/shell@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/dag@0.15.1
  - @procedures/fs@0.15.1
  - @procedures/git@0.15.1
  - @procedures/pnpm@0.15.1
  - @procedures/shell@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/dag@0.15.0
  - @procedures/fs@0.15.0
  - @procedures/git@0.15.0
  - @procedures/pnpm@0.15.0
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
  - @procedures/dag@0.14.1
  - @procedures/fs@0.14.1
  - @procedures/git@0.14.1
  - @procedures/pnpm@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/dag@0.14.0
  - @procedures/fs@0.14.0
  - @procedures/git@0.14.0
  - @procedures/pnpm@0.14.0
  - @procedures/shell@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/dag@0.13.2
  - @procedures/fs@0.13.2
  - @procedures/git@0.13.2
  - @procedures/pnpm@0.13.2
  - @procedures/shell@0.13.2

## 0.13.1

### Patch Changes

- 992b801: New: the procedure `lib.importCycles` and the functions `importCycles` and `importGraph`. They give the import cycles of a tree of TypeScript sources: the cycles at runtime (after the import elision of TypeScript, with the injection tokens of Angular as an option), the cycles of the declared imports, or the cycles of each import. `findCycles` keeps its own stack, so a long chain does not overflow the call stack.
- @procedures/client@0.13.1
  - @procedures/dag@0.13.1
  - @procedures/fs@0.13.1
  - @procedures/git@0.13.1
  - @procedures/pnpm@0.13.1
  - @procedures/shell@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/dag@0.13.0
  - @procedures/fs@0.13.0
  - @procedures/git@0.13.0
  - @procedures/pnpm@0.13.0
  - @procedures/shell@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/dag@0.12.2
  - @procedures/fs@0.12.2
  - @procedures/git@0.12.2
  - @procedures/pnpm@0.12.2
  - @procedures/shell@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/dag@0.12.1
  - @procedures/fs@0.12.1
  - @procedures/git@0.12.1
  - @procedures/pnpm@0.12.1
  - @procedures/shell@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/dag@0.12.0
  - @procedures/fs@0.12.0
  - @procedures/git@0.12.0
  - @procedures/pnpm@0.12.0
  - @procedures/shell@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/dag@0.11.0
  - @procedures/fs@0.11.0
  - @procedures/git@0.11.0
  - @procedures/pnpm@0.11.0
  - @procedures/shell@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/dag@0.10.0
  - @procedures/fs@0.10.0
  - @procedures/git@0.10.0
  - @procedures/pnpm@0.10.0
  - @procedures/shell@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/dag@0.9.2
  - @procedures/fs@0.9.2
  - @procedures/git@0.9.2
  - @procedures/pnpm@0.9.2
  - @procedures/shell@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/fs@0.9.1
  - @procedures/git@0.9.1
  - @procedures/dag@0.9.1
  - @procedures/pnpm@0.9.1
  - @procedures/shell@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/dag@0.9.0
  - @procedures/fs@0.9.0
  - @procedures/git@0.9.0
  - @procedures/pnpm@0.9.0
  - @procedures/shell@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/dag@0.8.1
  - @procedures/fs@0.8.1
  - @procedures/git@0.8.1
  - @procedures/pnpm@0.8.1
  - @procedures/shell@0.8.1

## 0.8.0

### Patch Changes

- 90ea741: The procedures declare their rules under a root of the files in `metadata.fsRoot` (roadmap R33). Without a root, nothing changes. Under the root of a host (`confineToRoot()` of `@procedures/fs`):
  
  - `sqlite.*` and `logs.*` are confined: `dbPath` must be in the root, and a call must give it. `:memory:` is not a path.
  - `lib.scan`, `lib.graph`, `lib.audit`, `lib.rename` and `procedure.new` are confined: their folder must be in the root, and without it the folder is the root.
  - Most `docker.*` procedures run docker in a working folder of the root. `docker.run`, `docker.exec`, `docker.build` and `docker.compose.*` are refused.
  - `git.*`, `pnpm.*`, `lib.new`, `shell.exec` and `shell.which` are refused.
  - `shell.run` and `shell.stream` run only as the nested call of a confined procedure that names them in `metadata.calls`.
  - The help of the global flag `--fs-root` (`@procedures/lib/cli-flags`) tells the new rule.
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
  - @procedures/dag@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/dag@0.7.0
  - @procedures/fs@0.7.0
  - @procedures/git@0.7.0
  - @procedures/pnpm@0.7.0
  - @procedures/shell@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/dag@0.6.0
  - @procedures/fs@0.6.0
  - @procedures/git@0.6.0
  - @procedures/pnpm@0.6.0
  - @procedures/shell@0.6.0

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
- 64120d9: `lib.audit` reports each procedure without `metadata.effects`. A host with a capability refuses such a procedure.
  
  - The output has the new list `procedureIssues`. Each issue has the kind `missing-effects`, the procedure path (for example `git.status`) and a message.
  - The issues are warnings. They do not change `success`, so the audit step of CI does not fail for them. CI shows each one as a warning annotation.
  - The audit examines the procedures of the registry of the host, as it does for `flagNotices`. It imports no package code, so its effects do not change.
  - `mark` loads its registry from the built `./module` entry of each package. Thus the audit does not examine a package without a build.

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [01e5b1f]
- Updated dependencies [da56027]
- Updated dependencies [a47bee6]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/dag@0.5.0
  - @procedures/git@0.5.0
  - @procedures/fs@0.5.0
  - @procedures/pnpm@0.5.0
  - @procedures/shell@0.5.0

## 0.4.0

### Minor Changes

- 2fd2398: `dag.traverse` moved from `@procedures/lib` to `@procedures/dag`. Its name, input, output and effects stay the same. In this version, `@procedures/dag` has a `./module` entry, a `./register` entry and the `client.procedures` field, and it depends on `@procedures/client` and `zod`. The graph algorithms of its root do not change.
  
  `dag.traverse` gets the packages from `lib.scan` through `ctx.client` (`calls: ["lib.scan"]`). `@procedures/lib` depends on `@procedures/dag`, so the module of `@procedures/dag` does not list the module of `@procedures/lib` as a dependency: a host registers the two modules. `bundle-dev`, `bundle-mcp` and `mark` do. The module of `@procedures/lib` does not register `dag.traverse` any more.
  
  `DagTraverseInputSchema`, `DagTraverseInput`, `DagTraverseOutput` and `TraverseNodeResult` are exports of `@procedures/dag`, not of `@procedures/lib`.
- 3fefa43: `core.catch` is removed. Use `client.tryCatch`.
  
  `core.catch` did the same as `client.tryCatch` of `@procedures/client`. `CoreCatchInputSchema`, `CoreCatchInput`, `CoreCatchOutput` and `CoreCatchOutputSchema` are removed too. `client.tryCatch` gives no context name: a call of its `try` or `catch` operand needs no `$when: "catch"`.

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
- Updated dependencies [2fd2398]
- Updated dependencies [3d76cb7]
- Updated dependencies [0ecc788]
- Updated dependencies [4c51727]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/dag@0.4.0
  - @procedures/fs@0.4.0
  - @procedures/git@0.4.0
  - @procedures/shell@0.4.0
  - @procedures/pnpm@0.4.0

## 0.3.0

### Minor Changes

- 4d3ff39: `lib.graph` (roadmap R44) gives the dependency graph of the workspace packages. The nodes are the packages, and the edges are the dependencies with a `workspace:` specifier. The procedure finds the cycles, and gives the build levels of a graph without a cycle. It reads through `fs.readdir` and `fs.read.json`, and changes nothing.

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
  - @procedures/shell@0.3.0
  - @procedures/dag@0.3.0

## 0.2.3

### Patch Changes

- 15e48cf: Three fixes of the architecture review (2026-10-16). A `timeoutMs` that is not a finite number of zero or more asks for nothing: before, `NaN` removed the deadline. A procedure of `procedure.define` declares no effects of its own, so a read-only capability runs it and examines each nested call. `mcp.list-tools`, `mcp.serve`, `_discovery.announce`, `manifest.generate`, `server.create`, `procedure.export` and `lib.audit` read the registry of the call, not the global registry. `getProcedureInfos` and `watchProcedures` take a registry.
- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/fs@0.2.3
  - @procedures/git@0.2.3
  - @procedures/pnpm@0.2.3
  - @procedures/shell@0.2.3
  - @procedures/dag@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/fs@0.2.2
  - @procedures/git@0.2.2
  - @procedures/pnpm@0.2.2
  - @procedures/shell@0.2.2
  - @procedures/dag@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
  - @procedures/fs@0.2.1
  - @procedures/git@0.2.1
  - @procedures/pnpm@0.2.1
  - @procedures/shell@0.2.1
  - @procedures/dag@0.2.1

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
  - @procedures/shell@0.2.0
  - @procedures/dag@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
