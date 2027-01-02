# @procedures/node

## 0.77.5

### Patch Changes

- a3cf3ce: Correct many small rules of the shell package. This is a MINOR step: some calls that worked before now fail or give another result.
  
  These changes can need a change of a caller:
  
  - `programCalls` and `readProgramCalls` also give a program that a wrapper starts: `sudo git`, `env git`, `xargs git`, `eval "git a"`, `sh -c 'git a'`. A guard sees more calls than before. To keep a rule for the direct calls only, compare the first word of the command. `eval "$COMMAND"` is a possible call of each program, with `exact: false`.
  - An output limit that is `NaN` or negative is refused. The numbers of a lock policy have the same rule. Use `Infinity` for no limit.
  - `runMark` gives another mark at each call. A host that needs the mark two times keeps the first one.
  - `createLineSplitter` and `streamCommand` refuse a `maxLineLength` that is less than 1 or `NaN`.
  - `stopAll` counts only the processes that ended. For the count of all the stops, count the records with the status `running` before the call.
  - The fake `shell.which` of `fakeShell` throws when the test gives no answers in the option `which`. Give the option the answers that the test needs.
  - A command text for `shell.parse`, `shell.estimate` and `shell.words` has a limit of 1 MiB (`MAX_COMMAND_TEXT`). Divide a longer text, or use `readProgramCalls`, which has no limit.
  - `runJson` of a CLI tool does not fail when the `parse` function of the caller fails by itself. The result has the error text in `dataError`, and no `data`. A caller that needs the error reads `dataError`.
  
  These changes are new:
  
  - `withFileLock` renews its lock while the work runs, and it gives the work an `AbortSignal` that tells of a lost lock. The `signal` of the policy ends the wait.
  - `new ProcessRegistry(options)` takes the count of the records, the grace, the drain and the clock.
  - `shell.run` and `shell.stream` take `operation`, the name of the operation for the span. The runner of `defineCliTool` gives it.
  - `parseNdjson` reads an output with one JSON document on each line.
  - `shell.run`, `shell.exec` and `shell.stream` take `inheritEnv`.
  
  `node.logs` also removes the short escape codes, for example the choice of a character set. The function is the new export `stripAnsi` of `@procedures/shell/command`.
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

## 0.77.4

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0

## 0.77.3

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0

## 0.77.2

### Patch Changes

- 0403197: The result tells how the program ended. `node.run` gives the field `signal`. The results of `restic` and `tailscale` have the fields of `CommandOutcome`, for example `timedOut` and `aborted`, and `success` is false for a stopped program, also when it exited with 0.
- Updated dependencies
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/shell@0.78.0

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

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/client@0.77.0
  - @procedures/fs@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/shell@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/fs@0.76.5
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/client@0.76.4
  - @procedures/fs@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/shell@0.76.3
  - @procedures/fs@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/shell@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/shell@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/shell@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/shell@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- 05a2b6a: Each replacement of a text takes a function, so a value with `$&` or `$$` stays as it is. Before, the bundle of `@procedures/node` failed for a source in a folder with `$&` in its name.
  
  A PATCH, because this is a bug fix with no change of the API.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0
  - @procedures/fs@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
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
- Updated dependencies [20898a9]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0
  - @procedures/shell@0.74.0
  - @procedures/fs@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/shell@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0
  - @procedures/fs@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/shell@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/shell@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/shell@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/shell@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/shell@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/client@0.71.0
  - @procedures/shell@0.71.0
  - @procedures/fs@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/shell@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/shell@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/shell@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/shell@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/shell@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/shell@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/shell@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/shell@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/fs@0.70.3
  - @procedures/shell@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/fs@0.70.2
  - @procedures/shell@0.70.2

## 0.70.1

### Patch Changes

- Updated dependencies [1aff15d]
  - @procedures/shell@0.70.1
  - @procedures/client@0.70.1
  - @procedures/fs@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/fs@0.70.0
  - @procedures/shell@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [cce6d48]
  - @procedures/shell@0.69.10
  - @procedures/client@0.69.10
  - @procedures/fs@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/fs@0.69.9
  - @procedures/shell@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/fs@0.69.8
  - @procedures/shell@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/fs@0.69.7
  - @procedures/shell@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/fs@0.69.6
  - @procedures/shell@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/fs@0.69.5
  - @procedures/shell@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/fs@0.69.4
  - @procedures/shell@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/fs@0.69.3
  - @procedures/shell@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/fs@0.69.2
  - @procedures/shell@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/fs@0.69.1
  - @procedures/shell@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/fs@0.69.0
  - @procedures/shell@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/shell@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/fs@0.68.18
  - @procedures/shell@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/fs@0.68.17
  - @procedures/shell@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/fs@0.68.16
  - @procedures/shell@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/fs@0.68.15
  - @procedures/shell@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/fs@0.68.14
  - @procedures/shell@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/fs@0.68.13
  - @procedures/shell@0.68.13

## 0.68.12

### Patch Changes

- Updated dependencies [382be9d]
  - @procedures/shell@0.68.12
  - @procedures/client@0.68.12
  - @procedures/fs@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/fs@0.68.11
  - @procedures/shell@0.68.11

## 0.68.10

### Patch Changes

- Updated dependencies [c2899fe]
  - @procedures/shell@0.68.10
  - @procedures/client@0.68.10
  - @procedures/fs@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/fs@0.68.9
  - @procedures/shell@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/fs@0.68.8
  - @procedures/shell@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/fs@0.68.7
  - @procedures/shell@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/fs@0.68.6
  - @procedures/shell@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/fs@0.68.5
  - @procedures/shell@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/fs@0.68.4
  - @procedures/shell@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/fs@0.68.3
  - @procedures/shell@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/fs@0.68.2
  - @procedures/shell@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/fs@0.68.1
  - @procedures/shell@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/fs@0.68.0
  - @procedures/shell@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/fs@0.67.0
  - @procedures/shell@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/fs@0.66.0
  - @procedures/shell@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/fs@0.65.0
  - @procedures/shell@0.65.0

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
  - @procedures/shell@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/fs@0.63.0
  - @procedures/shell@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/fs@0.62.1
  - @procedures/shell@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
- Updated dependencies [fdb89bc]
  - @procedures/client@0.62.0
  - @procedures/fs@0.62.0
  - @procedures/shell@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [84d9551]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/fs@0.61.0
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
- Updated dependencies [94b5f88]
- Updated dependencies [ca23351]
- Updated dependencies [84e1b25]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/shell@0.60.1
  - @procedures/fs@0.60.1

## 0.60.0

### Patch Changes

- 7250ac5: Only the shell package starts a program. On Windows, each start finds a program name with no folder only in the folders of `PATH`, not in the working folder.
  
  - `@procedures/shell/command` has two new helpers. `spawnProgram(command, args, options)` starts a program that the caller keeps, for example a detached process. `spawnProgramSync(command, args, options)` starts a program and waits for its end. They take the options of `spawn` and `spawnSync` of Node, without `shell`: the option `shell` is always `false`. The default of `windowsHide` is `true`. The error of a failed start names the command.
  - `@procedures/server`: the background `mark --server` starts with `spawnProgram`. Before, on Windows, a start of `mark` by its name looked first in the working folder of the call.
  - `@procedures/claude-cli`: `startTurn()` starts `claude` with `spawnProgram`. Before, on Windows, a start of a name with no folder (from the option `executable` or from the environment variable) looked first in the working folder.
  - `@procedures/node`: the fresh bundle starts its build with `spawnProgramSync`. It starts `process.execPath`, so its behavior does not change.
  - A Windows caller that put a program in the working folder, and not in a folder of `PATH`, gets ENOENT after this change. Such a caller gives the path of the program, for example `.\mark.exe`.
- Updated dependencies [7250ac5]
- Updated dependencies [3075d86]
  - @procedures/shell@0.60.0
  - @procedures/client@0.60.0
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
  - @procedures/shell@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/fs@0.59.0
  - @procedures/shell@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/fs@0.58.2
  - @procedures/shell@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/fs@0.58.1
  - @procedures/shell@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/fs@0.58.0
  - @procedures/shell@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/fs@0.57.0
  - @procedures/shell@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/fs@0.56.0
  - @procedures/shell@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/fs@0.55.2
  - @procedures/shell@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/fs@0.55.1
  - @procedures/shell@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/shell@0.55.0
  - @procedures/fs@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/fs@0.54.1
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
  - @procedures/shell@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/fs@0.53.1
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
  - @procedures/shell@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/fs@0.52.5
  - @procedures/shell@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/fs@0.52.4
  - @procedures/shell@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/fs@0.52.3
  - @procedures/shell@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/fs@0.52.2
  - @procedures/shell@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/fs@0.52.1
  - @procedures/shell@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/fs@0.52.0
  - @procedures/shell@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/fs@0.51.0
  - @procedures/shell@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/fs@0.50.0
  - @procedures/shell@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/fs@0.49.1
  - @procedures/shell@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/fs@0.49.0
  - @procedures/shell@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/fs@0.48.2
  - @procedures/shell@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/fs@0.48.1
  - @procedures/shell@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/fs@0.48.0
  - @procedures/shell@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/fs@0.47.2
  - @procedures/shell@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/fs@0.47.1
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
  - @procedures/shell@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/fs@0.46.0
  - @procedures/shell@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/fs@0.45.0
  - @procedures/shell@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/fs@0.44.0
  - @procedures/shell@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/fs@0.43.0
  - @procedures/shell@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/fs@0.42.0
  - @procedures/shell@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/fs@0.41.1
  - @procedures/shell@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/fs@0.41.0
  - @procedures/shell@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/fs@0.40.0
  - @procedures/shell@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/fs@0.39.0
  - @procedures/shell@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/fs@0.38.0
  - @procedures/shell@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/fs@0.37.0
  - @procedures/shell@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/fs@0.36.0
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
  - @procedures/shell@0.35.1
  - @procedures/fs@0.35.1

## 0.35.0

### Patch Changes

- Updated dependencies [0b0cb42]
  - @procedures/shell@0.35.0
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
- 67a53ea: The atomic writes use `writeFileAtomic()` of `@procedures/fs/files` (dedupe review F3, tracker item O59).
  
  PATCH (pre-1.0): this change is internal. It changes no export and no signature.
  
  - `fs.write.json`, the file store of `@procedures/schedule`, the manifest of `mark` and the `current.json` record of `@procedures/node/fresh-bundle` replace their own temporary file and rename with `writeFileAtomic()` or `writeFileAtomicSync()`.
  - Each write now flushes the file to the disk. On Windows, a locked target gets more tries of the rename, for 2 seconds.
  - A replaced file keeps the permissions of the old file. A symlink target stays a symlink, and the write goes to the file of the link.
  - The temporary file has the name `.<name>.<16 hex digits>.tmp` in the folder of the target.
  - `@procedures/schedule`, `@procedures/mark` and `@procedures/node` declare `@procedures/fs` in `dependencies`.
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
- Updated dependencies [67a53ea]
  - @procedures/client@0.34.0
  - @procedures/fs@0.34.0
  - @procedures/shell@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/shell@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/shell@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/shell@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/shell@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/shell@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/shell@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/shell@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/shell@0.27.8
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/shell@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/shell@0.27.6

## 0.27.5

### Patch Changes

- @procedures/shell@0.27.5
  - @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/shell@0.27.4

## 0.27.3

### Patch Changes

- @procedures/shell@0.27.3
  - @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/shell@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/shell@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/shell@0.27.0

## 0.26.2

### Patch Changes

- @procedures/client@0.26.2
  - @procedures/shell@0.26.2

## 0.26.1

### Patch Changes

- de95e59: New subpath `@procedures/node/fresh-bundle` (roadmap O49): a launcher that starts a TypeScript entry from an esbuild bundle in a cache folder.
  
  - `launch(spec)` starts the last build only when each source and each file of `spec.inputs` has the content hash of the build. Otherwise it makes a new build in a child process. When the build fails, it starts the source through `tsx`.
  - `freshEntry(spec)` gives the entry file of the fresh build, or `undefined`. `build(spec)` makes a build in this process.
  - `esbuild` and `tsx` are optional peer dependencies. The package root does not load the subpath, and an import of the root does not need them.
  
  This release changes no behavior of the procedures. An app can import `launch` from `@procedures/node/fresh-bundle` and remove its copy of `fresh-bundle.mjs`.
- @procedures/client@0.26.1
  - @procedures/shell@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/shell@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/shell@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/shell@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/shell@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/shell@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/shell@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/shell@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/shell@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/shell@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/shell@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/shell@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/shell@0.18.0

## 0.17.4

### Patch Changes

- @procedures/client@0.17.4
  - @procedures/shell@0.17.4

## 0.17.3

### Patch Changes

- @procedures/client@0.17.3
  - @procedures/shell@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/shell@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/shell@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/shell@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/shell@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/shell@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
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

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/shell@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/shell@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/shell@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/shell@0.13.0

## 0.12.2

### Patch Changes

- @procedures/client@0.12.2
  - @procedures/shell@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/shell@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/shell@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/shell@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/shell@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/shell@0.9.2

## 0.9.1

### Patch Changes

- Updated dependencies [61d60c6]
- Updated dependencies [79f750a]
- Updated dependencies [d0c9856]
- Updated dependencies [b5db4d8]
  - @procedures/client@0.9.1
  - @procedures/shell@0.9.1

## 0.9.0

### Patch Changes

- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/shell@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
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
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/shell@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/shell@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/shell@0.6.0

## 0.5.0

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/shell@0.5.0

## 0.4.0

### Minor Changes

- 4c51727: The process registry of `@procedures/shell/command` gives the output of a process after a time. `processes.subscribe(id, { output, end })` calls `output` with each new piece of output and its stream, and `end` with the record at the end of the process. `processes.follow(id, { backlog, signal, maxBufferedBytes })` gives the output as an async stream: the kept output without a gap, the new pieces in UTF-8, a `dropped` item for a slow reader, and an `end` item. The end of the process removes each subscriber, and a follow that ends removes its subscriber.
  
  `node.logs` has the option `follow` (short `-f`). With it, the result is a stream: the kept output as `output` lines (`lines` limits them), each new line of stdout and stderr, and an `exit` item at the end of the process. The stream ends at the end of the process, at an abort of the caller and when the reader stops. `node.logs` declares `stream: { unbounded: true }`.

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
- Updated dependencies [4c51727]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/shell@0.4.0

## 0.3.0

### Minor Changes

- 04cfef8: `node.logs` (roadmap R44) gives the output of a process that `node.spawn` started: the last 64 KiB of stdout and stderr that the process registry of `client-shell` keeps. With `lines`, it gives only the last lines. With `stripAnsi`, it removes the colors. It works also after the process ended, and it only reads (`reads: ["jobs"]`).

### Patch Changes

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
  - @procedures/shell@0.3.0

## 0.2.3

### Patch Changes

- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/shell@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/shell@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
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
  - @procedures/shell@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.
