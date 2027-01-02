# @procedures/pnpm

## 0.77.3

### Patch Changes

- Updated dependencies [7ba2059]
- Updated dependencies [cfec49f]
- Updated dependencies [57bdf50]
- Updated dependencies [a3cf3ce]
- Updated dependencies [cfec49f]
- Updated dependencies [8222ce9]
- Updated dependencies [cfec49f]
  - @procedures/client@0.77.7
  - @procedures/shell@0.79.0

## 0.77.2

### Patch Changes

- 0403197: A stopped command is no answer. These packages read the exit code 1 or the output of a program as an answer, for example "no such process". A program that a time limit, an abort or a signal stopped has the exit code 1 too, so the caller got a wrong answer. Now the procedure throws an error that names the cause. `pnpm.outdated` gives `success: false` with the cause.
- Updated dependencies
- Updated dependencies [0403197]
  - @procedures/client@0.77.2
  - @procedures/shell@0.78.0

## 0.77.1

### Patch Changes

- 8820a26: `vitest.run` and `pnpm.install` take the options that people type most, so a typed call can do the work of a typed command.
  
  - `vitest.run` has the new optional inputs `maxWorkers`, `config`, `root`, `dir`, `projects`, `testNamePattern` and `bail`, and the reporter `dot`.
  - `pnpm.install` has the new optional inputs `noFrozen`, `offline`, `preferOffline`, `ignoreScripts` and `lockfileOnly`. It refuses `frozen` together with `noFrozen`.
  - Each new input is in the resource model `metadata.job`. A broker of leases keeps a run with one worker apart from a run with eight.
  
  The tools `vitest.run` and `pnpm.install` of the dev-tools MCP server show the same new inputs.
  
  A call with none of the new inputs starts the same command as before, and its key does not change.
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

- Updated dependencies [ffefde2]
- Updated dependencies [06c78a4]
  - @procedures/shell@0.77.0
  - @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/shell@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
- Updated dependencies [539495b]
  - @procedures/shell@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/shell@0.76.4
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/shell@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/shell@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/shell@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/shell@0.76.0

## 0.75.1

### Patch Changes

- @procedures/shell@0.75.1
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
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0

## 0.74.1

### Patch Changes

- Updated dependencies [17acd86]
  - @procedures/shell@0.74.1
  - @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- c8c697b: A procedure can declare the resource model of its job in `metadata.job`: the kind, the inputs that change its memory, and the package filter. `jobCallOf()` gives the typed call of an invocation from that model.
  
  The new `jobLeaseInterceptor()` runs the commands of such a procedure under a lease of the host. `headroomLease()` gives the leases of headroom, which predicts the memory, waits for room and records the peak. A host with no interceptor runs each command as before.
  
  The tools of `defineCliTool()` and `vitest.run` put the lease before their program. A command under a lease has the attribute `procedure.cli.leased`. The procedures `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.update`, `vitest.run`, `vitest.coverage` and `docker.build` have a model.
  
  A PATCH, as the rule for 0.x gives for a new feature.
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

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/shell@0.73.0

## 0.72.0

### Patch Changes

- 6ec35b3: Each command of a CLI tool of `defineCliTool()` gives telemetry with an SDK of OpenTelemetry. It gives a span of kind `CLIENT` with the process attributes. It gives a point of the histogram `procedure.cli.duration`. A failure also gives a log record with the trace context. The nested `shell.run` call runs in the span. No span, point or record holds an argument, the environment, the working folder, the output or the text of an error. The new options `operation`, `answerExitCode` and `attributes` of `defineCliTool()` are optional. The new exports `CLI_TOOL_SCOPE`, `CLI_TOOL_ATTRIBUTES`, `CLI_TOOL_DURATION`, `CLI_TOOL_DURATION_BUCKETS`, `CLI_TOOL_FAILURE_EVENT` and `cliToolErrorType` name the telemetry. The pnpm commands give the pnpm command as the operation, and the attribute `procedure.pnpm.lease`. Exit code 1 of `pnpm.outdated` is an answer, not a failure. The new exports `PNPM_LEASE_ATTRIBUTE`, `PNPM_OPERATIONS` and `pnpmOperation` name them. `@procedures/shell` needs `@opentelemetry/api` 1.10 or later, for the logs API. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [6ec35b3]
- Updated dependencies [52ceba6]
  - @procedures/shell@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/shell@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/shell@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/shell@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/shell@0.71.2

## 0.71.1

### Patch Changes

- f3917a4: Six pnpm procedures are tools of the dev-tools MCP server, and a host can run each install under a lease.
  
  - `createPnpmModule({ lease })` of `@procedures/pnpm/module` gives the module of a host with a lease.
  - A lease is a program that starts pnpm, for example after a wait for free memory.
  - The lease is a list of words: the program, then its first arguments. Each word is one argument, and no shell reads them.
  - The lease runs `pnpm.install`, `pnpm.add`, `pnpm.remove` and `pnpm.update`. With the lease `["lease", "run", "--"]`, `pnpm.install` starts `lease run -- <pnpm> install`.
  - Without a lease, `createPnpmModule()` gives `pnpmModule`, and each command runs as before.
  - `pnpmInstall`, `pnpmAdd`, `pnpmRemove` and `pnpmUpdate` take the lease as an optional third parameter.
  - `@procedures/bundle-mcp` has `pnpmModule`, and `pnpm` is in `mcpNamespaces`.
  - The new tools are `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.list`, `pnpm.why` and `pnpm.outdated`.
  - `mcpExclude` keeps six pnpm procedures out of the tools: `pnpm.run`, `pnpm.exec`, `pnpm.link`, `pnpm.pack`, `pnpm.update` and `pnpm.store.path`.
  - Each pnpm tool declares the effects `writes: ["fs", "process"]`. Thus a read-only host has none of them. A host with a root of the files refuses each one.
  - `@procedures/mcp-dev-tools` reads the lease from the variable `MCP_PNPM_LEASE`: a JSON array of the program and its first arguments.
  - A value that is not such an array stops the server at the start. Thus a mistake does not start an install with no lease.
  - `McpServerConfig` and `DevToolsHost` have the field `pnpmLease`.
  - The descriptions of the six tools name the dependencies of a project, so the tool search finds them.
  - The server has 123 tools. `tools.snapshot.txt` and the pins of the effects, the schemas, the reach and the search record the six new tools.
  
  This change is a patch, as the rule for 0.x gives for a new feature. It adds tools and removes nothing.
  
  To use the lease, set `MCP_PNPM_LEASE` in the environment of the server. On Windows, give an `.exe` file, or `node` and the script of the lease.
- @procedures/client@0.71.1
  - @procedures/shell@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
- Updated dependencies [9cfa8af]
  - @procedures/client@0.71.0
  - @procedures/shell@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/shell@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/shell@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/shell@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/shell@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/shell@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/shell@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/shell@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/shell@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/shell@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/shell@0.70.2

## 0.70.1

### Patch Changes

- Updated dependencies [1aff15d]
  - @procedures/shell@0.70.1
  - @procedures/client@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/shell@0.70.0

## 0.69.10

### Patch Changes

- Updated dependencies [cce6d48]
  - @procedures/shell@0.69.10
  - @procedures/client@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/shell@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/shell@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/shell@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/shell@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/shell@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/shell@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/shell@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/shell@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/shell@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/shell@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/shell@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/shell@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/shell@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/shell@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/shell@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/shell@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/shell@0.68.13

## 0.68.12

### Patch Changes

- Updated dependencies [382be9d]
  - @procedures/shell@0.68.12
  - @procedures/client@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/shell@0.68.11

## 0.68.10

### Patch Changes

- Updated dependencies [c2899fe]
  - @procedures/shell@0.68.10
  - @procedures/client@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/shell@0.68.9

## 0.68.8

### Patch Changes

- @procedures/client@0.68.8
  - @procedures/shell@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/shell@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/shell@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/shell@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/shell@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/shell@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/shell@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/shell@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/shell@0.68.0

## 0.67.0

### Minor Changes

- 56d7288: Each pnpm procedure declares the same effects: it reads `fs` and `network`, and it writes `fs` and `process`.
  
  - Before each command, pnpm reads the configuration of the working folder. Then it installs the config dependencies of the project from the registry, and it loads the `.pnpmfile.cjs` of the project. It can also start the pnpm that the field `packageManager` names. pnpm 10.26 and pnpm 12.18 do these steps for each command, and no flag of pnpm stops the install.
  - These steps are code of the project. So `pnpm.list`, `pnpm.why`, `pnpm.outdated` and `pnpm.store.path` also write `process`, as `pnpm.install` does.
  - A test starts the real `pnpm list` in a project whose `.pnpmfile.cjs` writes a file, and it finds the file.
  
  ## Break
  
  A host whose capability has no `process` or no `network` refuses each pnpm procedure, also `pnpm.list`, `pnpm.why`, `pnpm.outdated` and `pnpm.store.path`.
  
  Migration for the site and each app:
  
  1. Find each host that uses a pnpm procedure with a capability.
  2. Give that capability `process` and `network`, or use the procedure without a capability. Under a root, the pnpm procedures stay refused.

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/shell@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/shell@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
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
  - @procedures/shell@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/shell@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/shell@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0
  - @procedures/shell@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/shell@0.61.0

## 0.60.1

### Patch Changes

- 6e6805f: `snapshot.create` reads the pnpm version from the `package.json` of the pnpm package. It starts no program, so its declared effects hold without `process`.
  
  - The new function `installedPnpmVersion()` of `@procedures/pnpm` gives the version of the pnpm that `resolvePnpm()` finds. It starts no program.
  - For a global shim of pnpm 12, it reads the target in `.pnpm-shim-v1-<name>-target`, or in the line `# cmd-shim-target=` of a shell shim.
  - When it finds no `package.json` of a pnpm package, the snapshot records the version as `unknown`.
  - `@procedures/snapshot` does not depend on `@procedures/shell`.
- Updated dependencies [beca782]
- Updated dependencies [d472a8b]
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
  - @procedures/shell@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [7250ac5]
- Updated dependencies [3075d86]
  - @procedures/shell@0.60.0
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
  - @procedures/shell@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/shell@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/shell@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/shell@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/shell@0.58.0

## 0.57.0

### Patch Changes

- @procedures/client@0.57.0
  - @procedures/shell@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/shell@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/shell@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/shell@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/shell@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/shell@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/shell@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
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
  - @procedures/shell@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/shell@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/shell@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/shell@0.52.3

## 0.52.2

### Patch Changes

- @procedures/client@0.52.2
  - @procedures/shell@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/shell@0.52.1

## 0.52.0

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/shell@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/shell@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/shell@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/shell@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/shell@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
  - @procedures/client@0.48.2
  - @procedures/shell@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/shell@0.48.1

## 0.48.0

### Patch Changes

- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/shell@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/shell@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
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
  - @procedures/shell@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/shell@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/shell@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/shell@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/shell@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/shell@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/shell@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/shell@0.41.0

## 0.40.0

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/shell@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/shell@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/shell@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/shell@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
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

## 0.35.0

### Patch Changes

- 0b0cb42: One CLI-tool runner in `@procedures/shell` (dedupe review F2, tracker item O60).
  
  PATCH: new exports `defineCliTool` and `./testing`, no break. Before 1.0.0, a feature raises the PATCH, and the fixed group shares one version.
  
  - The new entry `@procedures/shell/cli` gives `defineCliTool({ name, resolve, error })`. Its runner has `run`, `runJson`, `output`, `json`, `arg` and `shellInput`. Each command goes as argv to `shell.run` through `ctx.client`, never as a shell string.
  - The entry also gives `cliArg()`, `buildArgv()`, `parseJsonDocument()`, `parseJsonOutput()`, the shared result `CliToolOutput` with `cliToolOutputSchema()`, and the program lookup `nodeScript()`, `execPathProgram()` and `findInPath()`. The package root exports them too.
  - The new entry `@procedures/shell/testing` gives `fakeShell(results)`: the shell procedures with their real schemas, effects and root rules, and handlers that record each input. Use `shell.module` in `createRegistry()`, or `shell.client` as `ctx.client`.
  - gh, npm, pnpm, docker and `cli.run` run their program through `defineCliTool()`. Each procedure keeps its path, its schemas, its effects and its behavior. The exported helpers (`resolveNpm`, `resolvePnpm`, the output types and schemas) stay.
  - `PnpmCommandOutput`, `NpmCommandOutput`, `DockerCommandOutput` and `CliRunOutput` extend `CliToolOutput`. Their schemas come from `cliToolOutputSchema()`. The `stderr` description of pnpm and `cli.run` now also names the error message when the program did not start.
  - `@procedures/restic` and `@procedures/tailscale` re-export `buildArgv`, `parseJsonOutput`, `FLAG_NAME` and `ArgValue` from `@procedures/shell/cli`. The two copies of `argv.ts` are gone.
  - `@procedures/vite` and `@procedures/vitest` use `cliArg()` for their argument guard.
  - `SERVER-LAYERS.md` records the one run path of a CLI wrapper, and the reasons.
- fc5df9d: PATCH: internal, no change to the public API. The follow-ups of the one CLI-tool runner (tracker item O64).
  
  - `pnpm.store.path` runs `pnpm store path` with argv through the nested `shell.run` call, as the other pnpm procedures do. Before, it ran a shell string with `execSync`. Its path, schemas, effects and output stay the same. It declares `calls: ["shell.run"]`.
  - `tailscale.run` runs tailscale through `defineCliTool()` and the nested `shell.run` call. The engine applies its rules to that call, and a cancel stops the program. The module requires the module of `@procedures/shell`. A program that does not start still gives the error "tailscale did not start".
  - `@procedures/mark` no longer declares `@clack/prompts`. No file of mark imports it since the move to `@procedures/cli-kit`.
- Updated dependencies [0b0cb42]
  - @procedures/shell@0.35.0
  - @procedures/client@0.35.0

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

- 14d85fe: More pnpm procedures and options (roadmap R41). `pnpm.install`, `pnpm.add`, `pnpm.remove` and `pnpm.run` take `filter` (pnpm selectors, each one as `--filter=<selector>`) and `recursive` (`--recursive`). The new procedures take them too: `pnpm.exec`, `pnpm.list`, `pnpm.why`, `pnpm.outdated` and `pnpm.update`. `pnpm.pack` makes a tarball, or with `dryRun` only gives its files.
  
  `pnpm.list`, `pnpm.why`, `pnpm.outdated` and `pnpm.pack` ask pnpm for JSON and give it parsed as `data`. `pnpm.outdated` gives `success: true` for exit code 1 with a list, because pnpm exits with 1 when a package is outdated. `pnpm.exec` puts `--` before the program, so pnpm reads no option of the program. Each procedure declares its effects, and each procedure that runs pnpm now declares `calls: ["shell.run"]`.

### Patch Changes

- 6e4de6c: The pnpm procedures find pnpm 12, whose `npm_execpath` is an executable (`pnpm.exe`) and not a script. Before, on Windows they found pnpm only when a `pnpm.cjs` was on the PATH.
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
