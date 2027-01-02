# @procedures/schtasks

## 0.77.2

### Patch Changes

- cfec49f: The packages use the shared functions of `@procedures/shell` for the start of a program and for a lock file.
  
  - schtasks and tailscale read the error code of a start, and not its text. An output with the same words is no failed start.
  - PowerShell and pdf use `programNotFound` of `@procedures/shell/cli`. It reads the error code of a start first.
  - The schedule store uses the lock of `@procedures/shell/lock`. It takes over at once the lock of a process that stopped. Before, it waited for the age of the lock. A change whose lock another process took gives the error `LOCKED` and does not write.
  - The browser search uses only the absolute folders of `PATH`.
  - The span of a git push or fetch has the code of the start error.
  - `@procedures/client/observed` has the function `createDurationHistograms`.
  
  One point is deprecated: each value of the `env` of a `NetworkGitCommand` is a text. In a later version, a value can be undefined, which removes the variable of the host.
  
  PATCH: repairs and one new optional export, before 1.0.0.
- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [cfec49f]
  - @procedures/json@0.78.0
  - @procedures/client@0.77.7
  - @procedures/shell@0.79.0

## 0.77.1

### Patch Changes

- 0403197: A stopped command is no answer. These packages read the exit code 1 or the output of a program as an answer, for example "no such process". A program that a time limit, an abort or a signal stopped has the exit code 1 too, so the caller got a wrong answer. Now the procedure throws an error that names the cause. `pnpm.outdated` gives `success: false` with the cause.
- Updated dependencies
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/shell@0.78.0

## 0.77.0

### Patch Changes

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/client@0.77.0
  - @procedures/json@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/shell@0.76.6
  - @procedures/json@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/json@0.76.5
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/client@0.76.4
  - @procedures/json@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/shell@0.76.3
  - @procedures/json@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/shell@0.76.2
  - @procedures/json@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/shell@0.76.1
  - @procedures/json@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/shell@0.76.0
  - @procedures/json@0.76.0

## 0.75.1

### Patch Changes

- @procedures/shell@0.75.1
  - @procedures/client@0.75.1
  - @procedures/json@0.75.1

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
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0
  - @procedures/json@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/client@0.74.1
  - @procedures/json@0.74.1

## 0.74.0

### Patch Changes

- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [333fc00]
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
  - @procedures/json@0.74.0
  - @procedures/shell@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/shell@0.73.0
  - @procedures/json@0.73.0

## 0.72.0

### Patch Changes

- fef69ff: The new package `@procedures/schtasks` gives the Windows Task Scheduler CLI as typed procedures: `schtasks.create`, `schtasks.run`, `schtasks.end`, `schtasks.delete`, `schtasks.change` and `schtasks.query`. Each procedure starts schtasks with argv through `shell.run`, not through a shell.
  
  Each command gives the span, the metric and the log record of `defineCliTool()`. A query gives the tasks as data from the CSV output. Exit code 1 of a query of one name is the answer `found: false`. The program comes from the host: `schtasks.exe` in the `System32` folder of Windows. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0
  - @procedures/json@0.72.0
