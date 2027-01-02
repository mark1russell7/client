# @procedures/schedule

## 0.77.3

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

## 0.77.2

### Patch Changes

- Updated dependencies
- Updated dependencies [1f7cb44]
  - @procedures/client@0.77.5
  - @procedures/fs@0.79.0

## 0.77.1

### Patch Changes

- Updated dependencies
- Updated dependencies [7506b23]
- Updated dependencies [7506b23]
  - @procedures/client@0.77.4
  - @procedures/fs@0.78.0

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/fs@0.77.0
  - @procedures/store@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/fs@0.76.6
  - @procedures/store@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/fs@0.76.5
  - @procedures/store@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/fs@0.76.4
  - @procedures/store@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/fs@0.76.3
  - @procedures/store@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/fs@0.76.2
  - @procedures/store@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/fs@0.76.1
  - @procedures/store@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [410ed5c]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/fs@0.76.0
  - @procedures/store@0.76.0

## 0.75.1

### Patch Changes

- Updated dependencies [8fe605e]
  - @procedures/fs@0.75.1
  - @procedures/store@0.75.1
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
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [e6c2b2f]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/store@0.75.0
  - @procedures/fs@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/fs@0.74.1
  - @procedures/store@0.74.1

## 0.74.0

### Minor Changes

- b9d2f82: The parser and the times of a cron expression come from `@mark1russell7/algebra/cron`. The package has no parser of its own.
  
  - **A step in a day field limits the days, as in Vixie cron.** `0 0 */2 * *` started on each day before this change. It starts on each second day after it. `0 0 */10 * 1` starts on a Monday that is day 1, 11, 21 or 31.
  - **The type `CronExpression` is the schedule of algebra with its text.** Its fields are sorted lists, and `stars` takes the place of `dayLimited`, `weekdayLimited` and `fixedTime`.
  - The texts of the `BAD_CRON` errors changed. An expression has no limit of 9 years for its next time.
  
  MINOR: a breaking change before 1.0.0.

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
- Updated dependencies [09e7dbc]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
- Updated dependencies [6d09833]
  - @procedures/client@0.74.0
  - @procedures/fs@0.74.0
  - @procedures/store@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/fs@0.73.0
  - @procedures/store@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
  - @procedures/store@0.72.0
  - @procedures/fs@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/fs@0.71.5
  - @procedures/store@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/fs@0.71.4
  - @procedures/store@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/fs@0.71.3
  - @procedures/store@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/fs@0.71.2
  - @procedures/store@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/fs@0.71.1
  - @procedures/store@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/fs@0.71.0
  - @procedures/store@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/fs@0.70.11
  - @procedures/store@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/fs@0.70.10
  - @procedures/store@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/fs@0.70.9
  - @procedures/store@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/fs@0.70.8
  - @procedures/store@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/fs@0.70.7
  - @procedures/store@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/fs@0.70.6
  - @procedures/store@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/fs@0.70.5
  - @procedures/store@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/fs@0.70.4
  - @procedures/store@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/fs@0.70.3
  - @procedures/store@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/fs@0.70.2
  - @procedures/store@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/fs@0.70.1
  - @procedures/store@0.70.1

## 0.70.0

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/store@0.70.0
  - @procedures/fs@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/fs@0.69.10
  - @procedures/store@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/fs@0.69.9
  - @procedures/store@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/fs@0.69.8
  - @procedures/store@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/fs@0.69.7
  - @procedures/store@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/fs@0.69.6
  - @procedures/store@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/fs@0.69.5
  - @procedures/store@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/fs@0.69.4
  - @procedures/store@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/fs@0.69.3
  - @procedures/store@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/fs@0.69.2
  - @procedures/store@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/fs@0.69.1
  - @procedures/store@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/fs@0.69.0
  - @procedures/store@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/fs@0.68.19
  - @procedures/store@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/fs@0.68.18
  - @procedures/store@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/fs@0.68.17
  - @procedures/store@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/fs@0.68.16
  - @procedures/store@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/fs@0.68.15
  - @procedures/store@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/fs@0.68.14
  - @procedures/store@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/fs@0.68.13
  - @procedures/store@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/fs@0.68.12
  - @procedures/store@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/fs@0.68.11
  - @procedures/store@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10
  - @procedures/fs@0.68.10
  - @procedures/store@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/fs@0.68.9
  - @procedures/store@0.68.9

## 0.68.8

### Patch Changes

- Updated dependencies [ee43904]
  - @procedures/store@0.68.8
  - @procedures/client@0.68.8
  - @procedures/fs@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/fs@0.68.7
  - @procedures/store@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/fs@0.68.6
  - @procedures/store@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/fs@0.68.5
  - @procedures/store@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/fs@0.68.4
  - @procedures/store@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/fs@0.68.3
  - @procedures/store@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/fs@0.68.2
  - @procedures/store@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/fs@0.68.1
  - @procedures/store@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/fs@0.68.0
  - @procedures/store@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/fs@0.67.0
  - @procedures/store@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/fs@0.66.0
  - @procedures/store@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/fs@0.65.0
  - @procedures/store@0.65.0

## 0.64.0

### Minor Changes

- 49b516e: The packages use `@mark1russell7/service` 0.10.0 and `@mark1russell7/algebra` 0.9.
  
  This is a breaking change. Before, a timer of service work (a backoff, a retry, a time-out) did not keep a Node process alive. A script ended while such a timer waited. After this change, the process waits for the timer, as it does for `setTimeout`.
  
  - The `realClock` of `@procedures/client` worked this way before. Its timers do not change.
  - The watch timers of service (checks, the watchdog, the sweeps) do not keep a process alive.
  - The heartbeat of the WebSocket client uses `unrefClock` of service. Its timers do not keep a process alive: the socket does.
  - A new end-to-end test runs a command with `main()` of `@procedures/mark` in a script. After the command, no timer keeps the script alive.
  
  Migration: a script that must end before a pending timer of service fires stops its work first. Close each client, host and transport, or abort the call. For a timer that only watches other work, give the service a clock made with `unrefClock` of `@mark1russell7/service/clock`.

### Patch Changes

- Updated dependencies [6f8219e]
- Updated dependencies [bdca30d]
- Updated dependencies [dfd04b7]
- Updated dependencies [7d303f3]
- Updated dependencies [ce0d511]
- Updated dependencies [49b516e]
  - @procedures/client@0.64.0
  - @procedures/fs@0.64.0
  - @procedures/store@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/fs@0.63.0
  - @procedures/store@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/fs@0.62.1
  - @procedures/store@0.62.1

## 0.62.0

### Patch Changes

- Updated dependencies [14f61a7]
- Updated dependencies [fdb89bc]
  - @procedures/client@0.62.0
  - @procedures/store@0.62.0
  - @procedures/fs@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [84d9551]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/fs@0.61.0
  - @procedures/store@0.61.0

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
  - @procedures/store@0.60.1
  - @procedures/fs@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/fs@0.60.0
  - @procedures/store@0.60.0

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
  - @procedures/store@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/fs@0.59.0
  - @procedures/store@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/fs@0.58.2
  - @procedures/store@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/fs@0.58.1
  - @procedures/store@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/fs@0.58.0
  - @procedures/store@0.58.0

## 0.57.0

### Patch Changes

- @procedures/store@0.57.0
  - @procedures/client@0.57.0
  - @procedures/fs@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/fs@0.56.0
  - @procedures/store@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/fs@0.55.2
  - @procedures/store@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/fs@0.55.1
  - @procedures/store@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
- Updated dependencies [2918e97]
  - @procedures/client@0.55.0
  - @procedures/fs@0.55.0
  - @procedures/store@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/fs@0.54.1
  - @procedures/store@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [1401489]
  - @procedures/client@0.54.0
  - @procedures/fs@0.54.0
  - @procedures/store@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/fs@0.53.1
  - @procedures/store@0.53.1

## 0.53.0

### Patch Changes

- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- 556d0a8: The packages use `@mark1russell7/service` `^0.8.2` in place of `^0.6.0`. Version 0.7.0 adds the refusal cause `capacity`, and version 0.8.0 refuses a listen backlog of 0. Version 0.8.2 adds the call context of OpenTelemetry. The types `Clock` and `Cancel` of `@mark1russell7/service/clock` do not change: their home is `@mark1russell7/algebra/clock`, and the entry gives them again.
  
  A refusal of a call limit with the cause `capacity` gives `RATE_LIMITED` that is not retryable and has no `retry-after`. A take of one unit does not get this cause, because each policy holds 1 unit or more.
- Updated dependencies [bc98f77]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/store@0.53.0
  - @procedures/fs@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/fs@0.52.5
  - @procedures/store@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/fs@0.52.4
  - @procedures/store@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/fs@0.52.3
  - @procedures/store@0.52.3

## 0.52.2

### Patch Changes

- Updated dependencies [913fb0e]
  - @procedures/store@0.52.2
  - @procedures/client@0.52.2
  - @procedures/fs@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/fs@0.52.1
  - @procedures/store@0.52.1

## 0.52.0

### Patch Changes

- Updated dependencies [01a1410]
  - @procedures/store@0.52.0
  - @procedures/client@0.52.0
  - @procedures/fs@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/fs@0.51.0
  - @procedures/store@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/fs@0.50.0
  - @procedures/store@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/fs@0.49.1
  - @procedures/store@0.49.1

## 0.49.0

### Patch Changes

- Updated dependencies [5da1994]
- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/store@0.49.0
  - @procedures/client@0.49.0
  - @procedures/fs@0.49.0

## 0.48.2

### Patch Changes

- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
- Updated dependencies [bc7359f]
  - @procedures/client@0.48.2
  - @procedures/store@0.48.2
  - @procedures/fs@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/fs@0.48.1
  - @procedures/store@0.48.1

## 0.48.0

### Patch Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [c529a36]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/fs@0.48.0
  - @procedures/store@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/fs@0.47.2
  - @procedures/store@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/fs@0.47.1
  - @procedures/store@0.47.1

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
  - @procedures/store@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/fs@0.46.0
  - @procedures/store@0.46.0

## 0.45.0

### Patch Changes

- Updated dependencies [d68723a]
- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/store@0.45.0
  - @procedures/client@0.45.0
  - @procedures/fs@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/fs@0.44.0
  - @procedures/store@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/fs@0.43.0
  - @procedures/store@0.43.0

## 0.42.0

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/store@0.42.0
  - @procedures/fs@0.42.0

## 0.41.1

### Patch Changes

- Updated dependencies [84182cb]
- Updated dependencies [69cee92]
  - @procedures/store@0.41.1
  - @procedures/client@0.41.1
  - @procedures/fs@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/fs@0.41.0
  - @procedures/store@0.41.0

## 0.40.0

### Patch Changes

- Updated dependencies [877b6aa]
  - @procedures/store@0.40.0
  - @procedures/client@0.40.0
  - @procedures/fs@0.40.0

## 0.39.0

### Patch Changes

- Updated dependencies [92ae49c]
- Updated dependencies [55d1e4d]
  - @procedures/store@0.39.0
  - @procedures/client@0.39.0
  - @procedures/fs@0.39.0

## 0.38.0

### Patch Changes

- Updated dependencies [c6fba49]
- Updated dependencies [3030000]
  - @procedures/client@0.38.0
  - @procedures/store@0.38.0
  - @procedures/fs@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/fs@0.37.0
  - @procedures/store@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/fs@0.36.0
  - @procedures/store@0.36.0

## 0.35.1

### Patch Changes

- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1
  - @procedures/store@0.35.1
  - @procedures/fs@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/fs@0.35.0
  - @procedures/store@0.35.0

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
  - @procedures/store@0.34.0
  - @procedures/fs@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/store@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/store@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/store@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/store@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/store@0.29.0

## 0.28.1

### Patch Changes

- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/store@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/store@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/client@0.27.8
  - @procedures/store@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/store@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/store@0.27.6

## 0.27.5

### Patch Changes

- @procedures/store@0.27.5
  - @procedures/client@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/store@0.27.4

## 0.27.3

### Patch Changes

- @procedures/store@0.27.3
  - @procedures/client@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/store@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/store@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/store@0.27.0

## 0.26.2

### Patch Changes

- Updated dependencies [b7a5167]
  - @procedures/store@0.26.2
  - @procedures/client@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/store@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/store@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/store@0.25.0

## 0.24.1

### Patch Changes

- Updated dependencies [ddf8328]
- Updated dependencies [2735505]
  - @procedures/store@0.24.1
  - @procedures/client@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/store@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/store@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/store@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/store@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/store@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/store@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/store@0.19.0

## 0.18.1

### Patch Changes

- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
- Updated dependencies [d2713c5]
  - @procedures/client@0.18.1
  - @procedures/store@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/store@0.18.0

## 0.17.4

### Patch Changes

- Updated dependencies [b0ccc96]
  - @procedures/store@0.17.4
  - @procedures/client@0.17.4

## 0.17.3

### Patch Changes

- Updated dependencies [d552672]
  - @procedures/store@0.17.3
  - @procedures/client@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/store@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/store@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/store@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/store@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/store@0.15.1

## 0.15.0

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/store@0.15.0

## 0.14.1

### Patch Changes

- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
- Updated dependencies [26a145d]
  - @procedures/client@0.14.1
  - @procedures/store@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/store@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
  - @procedures/client@0.13.2
  - @procedures/store@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/store@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/store@0.13.0

## 0.12.2

### Patch Changes

- @procedures/store@0.12.2
  - @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/store@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/store@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/store@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/store@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/store@0.9.2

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
  - @procedures/store@0.9.1

## 0.9.0

### Patch Changes

- dca28c1: The packages accept `@mark1russell7/service` 0.5.1 and later 0.5 versions, and `@procedures/client` accepts `@mark1russell7/algebra` 0.7.1. Before, the range `^0.4.1` stopped below 0.5. An application on service 0.5 then got a second copy of service inside the client.
  
  - The client uses only the `/backoff`, `/heartbeat` and `/testing` entries of service. The code of `/backoff`, `/heartbeat` and the clock is the same in 0.4.1 and 0.5.1. `/testing` only gets new exports.
  - The public API of the client does not change.
- Updated dependencies [8bb469c]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/store@0.9.0

## 0.8.1

### Patch Changes

- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/store@0.8.1

## 0.8.0

### Patch Changes

- Updated dependencies [4b09a03]
- Updated dependencies [4b09a03]
- Updated dependencies [aa6e3aa]
- Updated dependencies [698e24d]
- Updated dependencies [9380ba0]
- Updated dependencies [276b93c]
- Updated dependencies [4b09a03]
- Updated dependencies [600c497]
- Updated dependencies [7c2e7f7]
- Updated dependencies [90ea741]
- Updated dependencies [c4cfa34]
- Updated dependencies [d25805a]
  - @procedures/client@0.8.0
  - @procedures/store@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/client@0.7.0
  - @procedures/store@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/store@0.6.0

## 0.5.0

### Minor Changes

- 6a98b23: IANA time zones, and a lock file for `FileScheduleStore` across processes:
  
  - `schedule.add`, `schedule.next` and the stored schedules take a time zone `utc`, `local` or an IANA name, for example `Europe/Berlin`. `Intl` examines the name and gives the offsets: the package has no time zone database. An unknown name gives the new error `BAD_TIME_ZONE`.
  - `createScheduleModule({ timeZone })` and `new Scheduler({ timeZone })` give the IANA zone of `local`. The default is the time zone of the process.
  - The changes of daylight saving time follow Vixie cron. A fixed time (no `*` at the start of the minute and hour fields) in the hour that does not exist runs once, at the first minute after the change. A fixed time in the hour that occurs twice runs once, at its first occurrence. An expression with `*` in the minute or hour field follows the clock.
  - The zone `local` uses these rules too. Before, a time in the skipped hour did not run, and a time in the repeated hour could run two times.
  - `FileScheduleStore` holds a lock file (`<path>.lock`, made with the flag `wx`) for each read-change-write. Two processes on one file thus lose no write. A lock older than `staleMs` (default 30 seconds) is stale, and the next store takes it over. A store that waits for twice `staleMs` gives the new error `LOCKED`.
  - The new exports: `checkTimeZone`, `hostTimeZone`, `zoneFor`, `DEFAULT_LOCK_STALE_MS` and `FileScheduleStoreOptions`. `CronExpression` has the new field `fixedTime`.

### Patch Changes

- 0f75644: The dependencies go to `@mark1russell7/algebra` `^0.7.0` and `@mark1russell7/service` `^0.4.1`. A host that uses algebra 0.7.0 gets one copy of it. Algebra 0.7.0 only adds to 0.6.0.
- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [89481b0]
- Updated dependencies [bc74091]
- Updated dependencies [bc74091]
  - @procedures/client@0.5.0
  - @procedures/store@0.5.0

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
- Updated dependencies [0abf2ec]
- Updated dependencies [4e751da]
  - @procedures/client@0.4.0
  - @procedures/store@0.4.0

## 0.3.0

### Minor Changes

- c56dce3: The new package `@procedures/schedule` (roadmap R46) is a cron for stored programs. It has four procedures: `schedule.add` (a cron expression, the key of a stored program and its input), `schedule.list`, `schedule.remove` and `schedule.next` (the next times of an expression, with no store). A schedule starts only a stored program: a procedure of `procedure.define`, or a program of the program store of the registry.
  
  A host starts a `Scheduler` with its registry, its store and its policy. At each minute, the scheduler starts each schedule whose time came, through the registry, with the capability of the host narrowed by the capability of the caller that added the schedule. A schedule has at most one run at a time: a time during a run counts as skipped. The store records the last run and its outcome. A run that passes `runTimeoutMs` gets an abort and the outcome `TIMEOUT`. The scheduler does not start the times that it missed while it was stopped. The timers use an injectable `Clock`.
  
  The package parses cron itself: 5 fields, ranges, steps, lists, the names of the months and of the days, `@daily` and the other names, in UTC or in local time. The schedules persist in a `ScheduleStore`: `MemoryScheduleStore` (the default) or `FileScheduleStore`.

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
- Updated dependencies [4ef0d44]
- Updated dependencies [4a3bfa1]
- Updated dependencies [bd0b626]
- Updated dependencies [a6be873]
- Updated dependencies [fb30718]
- Updated dependencies [c5528e4]
- Updated dependencies [fee5d9c]
- Updated dependencies [21f7743]
- Updated dependencies [31a0b46]
  - @procedures/client@0.3.0
  - @procedures/store@0.3.0
