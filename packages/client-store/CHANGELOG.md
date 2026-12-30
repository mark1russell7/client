# @procedures/store

## 0.77.1

### Patch Changes

- 28ba78a: The atomic write of a file has one home, the entry `./atomic` of `@mark1russell7/files`.
  
  - `@procedures/fs/files` exports `writeFileAtomic()` and `writeFileAtomicSync()` from the home. The names and the options are the same.
  - A close of the temporary file that fails does not close the same descriptor two times.
  - The file stores of `@procedures/store` and the kept tiles of `@procedures/geo` use the function of the home. The program store now flushes its file to the disk before the rename.
  - An archive, a download of S3, a shot of a page and a copy of a database try the last rename again while Windows holds the target.
- 68695ef: The dependency `@mark1russell7/service` starts at 0.15.8. No export changes.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [fbcc6f5]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1
  - @procedures/collections@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0
  - @procedures/collections@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6
  - @procedures/collections@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [5a84abf]
- Updated dependencies [d00f877]
  - @procedures/collections@0.76.5
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4
  - @procedures/collections@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3
  - @procedures/collections@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2
  - @procedures/collections@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1
  - @procedures/collections@0.76.1

## 0.76.0

### Minor Changes

- 75d75e7: Each package takes `@mark1russell7/service` `^0.15.1` in place of `^0.13.7`, and `@mark1russell7/otel-ts` `^0.16.9`.
  
  `@procedures/client`, `@procedures/copilot`, `@procedures/eventlog` and `@procedures/llm` take `@mark1russell7/quantity` `^0.6.0`, the version of service. Thus a browser bundle holds one copy of it.
  
  A minor, because the change breaks a host that has service 0.13. `@procedures/peer`, `@procedures/server`, `@procedures/copilot` and `@procedures/mcp-dev-tools` have service as a peer, and the new range does not hold 0.13 or 0.14. No export and no type of these packages changes.
  
  To move a host:
  
  1. Set `@mark1russell7/service` to `^0.15.1` in the host.
  2. If the host has `@mark1russell7/otel-ts`, set it to `>=0.16.9 <0.22.0`, the peer range of service 0.15.
  3. Install, and read the lockfile: one process must have one copy of service. Two copies do not share the state of a lifecycle.
  
  New for a host with a tracer provider: `run()` of service makes the spans of requests, workers and jobs without code. The listeners of `createProcedureHost()` keep their own call context, so a call has one server span as before. The HTTP server of `runDevToolsServer()` had no span. With service 0.15 it has one server span for each request.

### Patch Changes

- 410ed5c: An upload goes on after a reload of the page or a lost network. The new entry `@procedures/media/resume` keeps each open upload in IndexedDB (`uploadKept`, `indexedDbUploadJournal`), and `keepUploadsGoing` goes on with it at the load of the page and when the network is back. It sends only the chunks that the store does not have. `uploadMedia` has the new options `start`, `onStored` and `network`: a try with no network does not count. Each upload has a span, a duration, a count of its bytes and a log record of a failure.
  
  `@procedures/store/indexeddb` exports `IdbStoreConnection`, one object store in its own database for a package with its own records.
  
  A patch: a feature before 1.0.0.
- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0
  - @procedures/collections@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1
  - @procedures/collections@0.75.1

## 0.75.0

### Patch Changes

- a631fca: Two parts for an application with many partitions and frequent changes.
  
  - `joinHints(feed, { window })` gives a feed with at most one hint in each window. The hints of a window join into one hint, so many small writes make few pulls. A joined hint keeps `reset`, and a lost hint between its parts makes a pull.
  - `mapStorageKeys(inner, map)` gives a storage with other keys inside, for example `<scope>|<id>`. The changes and the version conflicts have the ids outside. `prefixKeyMap(prefix)` makes the map of a prefix.
  
  A patch: new exports before 1.0.0.
- a631fca: A write of one tab is no longer lost when an older write of another tab arrives after it. A write during the work on a conflict is no longer lost.
  
  - The leader took the order of the messages as the order of the writes. Thus a late message of an older write replaced a newer write in the queue and in the copies, with no call of `onDropped`. Each batch has its time and the numbers of the batches that its tab had, and the later write wins.
  - With the policy `merge`, a write during the merge stays the last write of the queue. Before, the older merged value went behind it.
  - A conflict removes the queued write only after the local copy has the result. Before, a leader that stopped in that time could leave a queue store without the write.
  - An item that the application deleted while no tab led does not come back when the next leader loads its queue.
  - A new tab deletes its own item when the leader got the write and deleted the item before the snapshot.
  
  A tab of an older release sends no time. For its writes, the order of the messages decides, as before.
- a631fca: After the death of the leader tab, an older write of one tab no longer replaces a newer write of another tab in the queue of the next leader. Each tab sends its batches again when no leader acknowledged them, and the tabs answer in any order. The next leader now keeps the last write of each id, as its copy got them. Before, the newer write could go with no call of `onDropped`.
- e6c2b2f: A reset of the push feed stays until a full read succeeds. Before, when the read after the reset failed, the next pull started from the old cursor. Then an item that the remote does not have any more stayed in the local copy of a `HybridStorage`.
  
  - The storage drops its cursor at the reset. So each pull reads the remote in full until one succeeds, also after a restart with a `syncState`.
  - The same rule applies to the full pull after a refused `clear`.
  
  SemVer: PATCH. A bug fix with no change of the public API.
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
  - @procedures/collections@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1
  - @procedures/collections@0.74.1

## 0.74.0

### Patch Changes

- 9d401f4: The doc comments, the descriptions and the change logs use plain words in place of internal references. No API and no behavior changes.
- 09e7dbc: A write-through `HybridStorage` sends its queue at once when the remote comes back.
  
  - Before, a queued write waited for the drain timer. After a long outage, the wait was up to 5 minutes.
  - A read of the remote that succeeds after a failure starts the send at once. The read is a get, a pull or a delta of the feed. A gap of the feed asks for a pull, so a resubscribe also starts the send.
  - A send that succeeds empties the queue and stops the timer. A send that fails keeps the queue, and the next delay grows with the backoff.
  - The storage makes one early send for each backoff period. After a failed early send, the next read that succeeds does not send again. The queue waits for the timer.
  - An application that calls `syncToRemote()` when its socket connects again can stop that call.
  
  A patch: a fix before 1.0.0.
- 6d09833: After faults of the network, each tab and the remote hold the same records again. A new test holds this law with a real server, two devices with three tabs each, seeded faults of the connections and leaders that stop. It found four faults, and this release corrects them:
  
  - An older own write that reaches the remote after a newer own write or delete stayed hidden from the local copy. The storage now reads such an id again.
  - With `capture: "observe"`, a pull could write over a write before its capture. The local copy then missed an item that the remote had. The storage now writes the captured value back.
  - `onDropped` could get the value that a pull wrote, and not the value of the dropped write. It now gets the value of the queued write.
  - With `copy: "tab"`, two tabs that wrote one id at the same time kept different values. The leader now sends its value of that id. A tab of an older release copies it as each other batch.
  
  A PATCH: the public API does not change.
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
- Updated dependencies [333fc00]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [333fc00]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [20898a9]
- Updated dependencies [d420311]
- Updated dependencies [20898a9]
  - @procedures/client@0.74.0
  - @procedures/collections@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0
  - @procedures/collections@0.73.0

## 0.72.0

### Patch Changes

- Updated dependencies [36a8edf]
- Updated dependencies [52ceba6]
  - @procedures/collections@0.72.0
  - @procedures/client@0.72.0

## 0.71.5

### Patch Changes

- @procedures/client@0.71.5
  - @procedures/collections@0.71.5

## 0.71.4

### Patch Changes

- @procedures/client@0.71.4
  - @procedures/collections@0.71.4

## 0.71.3

### Patch Changes

- @procedures/client@0.71.3
  - @procedures/collections@0.71.3

## 0.71.2

### Patch Changes

- @procedures/client@0.71.2
  - @procedures/collections@0.71.2

## 0.71.1

### Patch Changes

- @procedures/client@0.71.1
  - @procedures/collections@0.71.1

## 0.71.0

### Patch Changes

- Updated dependencies [0c2d58a]
- Updated dependencies [51b59ce]
  - @procedures/client@0.71.0
  - @procedures/collections@0.71.0

## 0.70.11

### Patch Changes

- Updated dependencies [092ddd9]
  - @procedures/client@0.70.11
  - @procedures/collections@0.70.11

## 0.70.10

### Patch Changes

- @procedures/client@0.70.10
  - @procedures/collections@0.70.10

## 0.70.9

### Patch Changes

- Updated dependencies [1818948]
  - @procedures/client@0.70.9
  - @procedures/collections@0.70.9

## 0.70.8

### Patch Changes

- @procedures/client@0.70.8
  - @procedures/collections@0.70.8

## 0.70.7

### Patch Changes

- @procedures/client@0.70.7
  - @procedures/collections@0.70.7

## 0.70.6

### Patch Changes

- @procedures/client@0.70.6
  - @procedures/collections@0.70.6

## 0.70.5

### Patch Changes

- Updated dependencies [a580544]
  - @procedures/client@0.70.5
  - @procedures/collections@0.70.5

## 0.70.4

### Patch Changes

- @procedures/client@0.70.4
  - @procedures/collections@0.70.4

## 0.70.3

### Patch Changes

- @procedures/client@0.70.3
  - @procedures/collections@0.70.3

## 0.70.2

### Patch Changes

- @procedures/client@0.70.2
  - @procedures/collections@0.70.2

## 0.70.1

### Patch Changes

- @procedures/client@0.70.1
  - @procedures/collections@0.70.1

## 0.70.0

### Minor Changes

- fcb8e9b: The packages take `@mark1russell7/service` `^0.13.7` in place of `^0.11.0`. Two changes of service come with it:
  
  - `run()` of service starts the OpenTelemetry context with `startNodeContext()` of `@mark1russell7/otel-ts`. The phase `flush the output` stops it. It starts nothing when `otel-ts` is not installed. It starts nothing when a part of the program registered a context first. Without `OTEL_EXPORTER_OTLP_ENDPOINT`, no span leaves the process.
  - The profile `kubernetes()` of service has the phase `flush the output`.
  
  The option `telemetry` of `runProcedureHost()` starts the SDK of the app before `run()`. That SDK registers the context first, so the host does not change.
  
  The optional peer `@mark1russell7/otel-ts` of service is `^0.11.1` or later. Each of these versions needs the OpenTelemetry SDK 3 (`@opentelemetry/sdk-trace` 3, not `@opentelemetry/sdk-trace-base` 2). The optional peer `@mark1russell7/rigor-testkit` of `@procedures/notify` also takes `^0.2.0`.
  
  The version is a MINOR: before 1.0.0, a breaking change raises MINOR. The default of `run()` changes, and the peer range of `otel-ts` gets narrower.
  
  Migration:
  
  - An app that has `@mark1russell7/otel-ts` before `0.11.1` installs `^0.16.1` and the SDK 3 packages of its entries. The README of `otel-ts` gives the packages of each entry.
  - An app that does not want the context of service gives `run: { telemetry: false }` to `runProcedureHost()`, or `telemetry: false` to `run()` of service.
  - An app with its own profile from `kubernetes()` and its own phase `flush the output` removes that phase. Service throws for a second phase of the same name.

### Patch Changes

- Updated dependencies [fcb8e9b]
  - @procedures/client@0.70.0
  - @procedures/collections@0.70.0

## 0.69.10

### Patch Changes

- @procedures/client@0.69.10
  - @procedures/collections@0.69.10

## 0.69.9

### Patch Changes

- @procedures/client@0.69.9
  - @procedures/collections@0.69.9

## 0.69.8

### Patch Changes

- @procedures/client@0.69.8
  - @procedures/collections@0.69.8

## 0.69.7

### Patch Changes

- @procedures/client@0.69.7
  - @procedures/collections@0.69.7

## 0.69.6

### Patch Changes

- @procedures/client@0.69.6
  - @procedures/collections@0.69.6

## 0.69.5

### Patch Changes

- @procedures/client@0.69.5
  - @procedures/collections@0.69.5

## 0.69.4

### Patch Changes

- @procedures/client@0.69.4
  - @procedures/collections@0.69.4

## 0.69.3

### Patch Changes

- @procedures/client@0.69.3
  - @procedures/collections@0.69.3

## 0.69.2

### Patch Changes

- @procedures/client@0.69.2
  - @procedures/collections@0.69.2

## 0.69.1

### Patch Changes

- @procedures/client@0.69.1
  - @procedures/collections@0.69.1

## 0.69.0

### Patch Changes

- @procedures/client@0.69.0
  - @procedures/collections@0.69.0

## 0.68.19

### Patch Changes

- @procedures/client@0.68.19
  - @procedures/collections@0.68.19

## 0.68.18

### Patch Changes

- @procedures/client@0.68.18
  - @procedures/collections@0.68.18

## 0.68.17

### Patch Changes

- @procedures/client@0.68.17
  - @procedures/collections@0.68.17

## 0.68.16

### Patch Changes

- @procedures/client@0.68.16
  - @procedures/collections@0.68.16

## 0.68.15

### Patch Changes

- @procedures/client@0.68.15
  - @procedures/collections@0.68.15

## 0.68.14

### Patch Changes

- @procedures/client@0.68.14
  - @procedures/collections@0.68.14

## 0.68.13

### Patch Changes

- @procedures/client@0.68.13
  - @procedures/collections@0.68.13

## 0.68.12

### Patch Changes

- @procedures/client@0.68.12
  - @procedures/collections@0.68.12

## 0.68.11

### Patch Changes

- @procedures/client@0.68.11
  - @procedures/collections@0.68.11

## 0.68.10

### Patch Changes

- @procedures/client@0.68.10
  - @procedures/collections@0.68.10

## 0.68.9

### Patch Changes

- @procedures/client@0.68.9
  - @procedures/collections@0.68.9

## 0.68.8

### Patch Changes

- ee43904: `ArtifactDbStorage` is a new collection storage over the db of an artifact page (`window.claude.use("db")`). The entries `@procedures/store/browser` and `@procedures/store` export it. Each item is one document of the db. With a `HybridStorage`, an artifact page keeps a local copy in IndexedDB and works with no network. It sends its queue to the db when the network comes back. The other exports do not change.
- @procedures/client@0.68.8
  - @procedures/collections@0.68.8

## 0.68.7

### Patch Changes

- @procedures/client@0.68.7
  - @procedures/collections@0.68.7

## 0.68.6

### Patch Changes

- @procedures/client@0.68.6
  - @procedures/collections@0.68.6

## 0.68.5

### Patch Changes

- @procedures/client@0.68.5
  - @procedures/collections@0.68.5

## 0.68.4

### Patch Changes

- @procedures/client@0.68.4
  - @procedures/collections@0.68.4

## 0.68.3

### Patch Changes

- @procedures/client@0.68.3
  - @procedures/collections@0.68.3

## 0.68.2

### Patch Changes

- @procedures/client@0.68.2
  - @procedures/collections@0.68.2

## 0.68.1

### Patch Changes

- @procedures/client@0.68.1
  - @procedures/collections@0.68.1

## 0.68.0

### Patch Changes

- Updated dependencies [da6b790]
- Updated dependencies [500a6cf]
  - @procedures/client@0.68.0
  - @procedures/collections@0.68.0

## 0.67.0

### Patch Changes

- @procedures/client@0.67.0
  - @procedures/collections@0.67.0

## 0.66.0

### Patch Changes

- @procedures/client@0.66.0
  - @procedures/collections@0.66.0

## 0.65.0

### Patch Changes

- Updated dependencies [e7ec32b]
- Updated dependencies [4e20391]
- Updated dependencies [abf52af]
- Updated dependencies [a2a09b7]
- Updated dependencies [ffb85af]
  - @procedures/client@0.65.0
  - @procedures/collections@0.65.0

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
  - @procedures/collections@0.64.0

## 0.63.0

### Patch Changes

- Updated dependencies [3dede6e]
  - @procedures/client@0.63.0
  - @procedures/collections@0.63.0

## 0.62.1

### Patch Changes

- Updated dependencies [02582c5]
- Updated dependencies [365aad4]
  - @procedures/client@0.62.1
  - @procedures/collections@0.62.1

## 0.62.0

### Patch Changes

- 14f61a7: Break: under the expose rule of a host, `procedure.define` makes a procedure only at an exposed path. A hidden path gets `NOT_EXPOSED`, also a free path. Before this release, a new procedure at a free hidden path was possible. This ends the deprecation of 0.60.1.
  
  - `procedure.define`, `procedure.get` and `procedure.delete` examine the path before the lookup. A free hidden path and a used hidden path get the same answer.
  - A lazy registry loads no package for a hidden path of these procedures.
  - A nested `procedure.define` gets the same rule. Under an expose rule, `procedure.load` gives each stored program at a hidden path as a conflict. The scheduler then records `NOT_FOUND` for the run of that program.
  
  Migration steps for the site and each app:
  
  1. Find each call of `procedure.define` and each stored program under a host with an expose rule.
  2. For each one at a hidden path, move the program to an exposed path. Or add its path to the expose rule of the host.
  3. Store the moved programs again with `procedure.store`. Then remove the old entries from the program store.
- Updated dependencies [14f61a7]
  - @procedures/client@0.62.0
  - @procedures/collections@0.62.0

## 0.61.0

### Patch Changes

- Updated dependencies [8506442]
- Updated dependencies [8506442]
- Updated dependencies [f9a78f9]
- Updated dependencies [3eb4b59]
  - @procedures/client@0.61.0
  - @procedures/collections@0.61.0

## 0.60.1

### Patch Changes

- 6dbc47e: Deprecated: under the expose rule of a host, `procedure.define` at a free hidden path, and `procedure.load` of a stored program at a free hidden path. From 0.62.0, the define gets `NOT_EXPOSED`, and the load gives the program as a conflict.
  
  To prepare, move each such program to an exposed path, or add its path to the expose rule of the host. This note changes no code.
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
- Updated dependencies [4ab1acf]
- Updated dependencies [fe6cd23]
- Updated dependencies [e9b7551]
  - @procedures/client@0.60.1
  - @procedures/collections@0.60.1

## 0.60.0

### Patch Changes

- Updated dependencies [3075d86]
  - @procedures/client@0.60.0
  - @procedures/collections@0.60.0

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
  - @procedures/collections@0.59.1

## 0.59.0

### Patch Changes

- Updated dependencies [8f8e5b2]
  - @procedures/client@0.59.0
  - @procedures/collections@0.59.0

## 0.58.2

### Patch Changes

- Updated dependencies [217871c]
  - @procedures/client@0.58.2
  - @procedures/collections@0.58.2

## 0.58.1

### Patch Changes

- Updated dependencies [1d47080]
  - @procedures/client@0.58.1
  - @procedures/collections@0.58.1

## 0.58.0

### Patch Changes

- Updated dependencies [11f5035]
  - @procedures/client@0.58.0
  - @procedures/collections@0.58.0

## 0.57.0

### Patch Changes

- Updated dependencies [f284167]
  - @procedures/collections@0.57.0
  - @procedures/client@0.57.0

## 0.56.0

### Patch Changes

- 13996cf: An automated dependency update changes the shipped files, so this PATCH ships them.
- Updated dependencies [13996cf]
- Updated dependencies [13996cf]
  - @procedures/collections@0.56.0
  - @procedures/client@0.56.0

## 0.55.2

### Patch Changes

- @procedures/client@0.55.2
  - @procedures/collections@0.55.2

## 0.55.1

### Patch Changes

- @procedures/client@0.55.1
  - @procedures/collections@0.55.1

## 0.55.0

### Patch Changes

- Updated dependencies [fd9c6d4]
  - @procedures/client@0.55.0
  - @procedures/collections@0.55.0

## 0.54.1

### Patch Changes

- Updated dependencies [13c3a8b]
  - @procedures/client@0.54.1
  - @procedures/collections@0.54.1

## 0.54.0

### Patch Changes

- 1401489: The tarball of each package leaves out `dist/.tsbuildinfo`. The `files` list of each package has the entry `!dist/.tsbuildinfo` after `dist`.
  
  The build writes this file for incremental builds. An app does not use it, and it added its size to each tarball (61 KB in `@procedures/json` 0.52.3). The conventions rule `pack-no-buildinfo` finds it.
  
  PATCH: the exports and the behavior do not change.
- Updated dependencies [ef8e080]
- Updated dependencies [c351b59]
- Updated dependencies [1401489]
  - @procedures/collections@0.54.0
  - @procedures/client@0.54.0

## 0.53.1

### Patch Changes

- Updated dependencies [84f0c78]
- Updated dependencies [abf290c]
  - @procedures/client@0.53.1
  - @procedures/collections@0.53.1

## 0.53.0

### Patch Changes

- The packages use the new versions of their dependencies of the owner: `@mark1russell7/service` `^0.8.3`, `@mark1russell7/coeval` `^0.26.1` and `@mark1russell7/docker-sqlite` `^0.3.0`. The range of `@mark1russell7/collections` stays `^0.5.0`: its version 0.7.0 and later remove names that `@procedures/collections` exports.
- 556d0a8: The packages use `@mark1russell7/service` `^0.8.2` in place of `^0.6.0`. Version 0.7.0 adds the refusal cause `capacity`, and version 0.8.0 refuses a listen backlog of 0. Version 0.8.2 adds the call context of OpenTelemetry. The types `Clock` and `Cancel` of `@mark1russell7/service/clock` do not change: their home is `@mark1russell7/algebra/clock`, and the entry gives them again.
  
  A refusal of a call limit with the cause `capacity` gives `RATE_LIMITED` that is not retryable and has no `retry-after`. A take of one unit does not get this cause, because each policy holds 1 unit or more.
- Updated dependencies [bc98f77]
- Updated dependencies [33510a2]
- Updated dependencies [11d9084]
- Updated dependencies [d28ccb5]
- Updated dependencies [735cfcf]
- Updated dependencies
- Updated dependencies [556d0a8]
  - @procedures/client@0.53.0
  - @procedures/collections@0.53.0

## 0.52.5

### Patch Changes

- Updated dependencies [25a5f44]
  - @procedures/client@0.52.5
  - @procedures/collections@0.52.5

## 0.52.4

### Patch Changes

- @procedures/client@0.52.4
  - @procedures/collections@0.52.4

## 0.52.3

### Patch Changes

- Updated dependencies [db1bcaa]
  - @procedures/client@0.52.3
  - @procedures/collections@0.52.3

## 0.52.2

### Patch Changes

- 913fb0e: The option `pushBatch` of `HybridStorage` merges queued writes into one batch for each send (roadmap CLI-121). The push sends the run of queued sets at the head of the queue as one `setBatch`. It sends the run of deletes as one `deleteBatch`. A first sync of many writes thus makes few remote calls.
  
  The caps `maxItems` (default 100) and `maxBytes` (default 1 MiB of JSON) limit each send. A queued batch over the caps goes as batches within the caps. Thus a flush stays within the capacity of a remote limit, when the caps are within it. A send with a too-large error lowers the cap of ids of each later send. The new cap is n × capacity / units with the capacity of the error (option `capacityOf`), else half of n. Thus a flush is not sent again as single writes.
  
  A refused or conflicting merged batch goes again as its separate writes. Thus `onRefused`, `onDropped` and the conflict policy get the same writes as without the merge. Without the option, the push sends each queued write alone, as before.
- @procedures/client@0.52.2
  - @procedures/collections@0.52.2

## 0.52.1

### Patch Changes

- @procedures/client@0.52.1
  - @procedures/collections@0.52.1

## 0.52.0

### Minor Changes

- 01a1410: `mergeFn` gets a fourth argument, `context` (roadmap CLI-109). `context.overlap(paths)` reports the paths where the merge kept only one side. The hook `onDropped` gets one call with the reason `overlap` for each report. The report holds `remote`, `base`, `merged` and `paths`. The merged write stays in the queue. `getMetadata()` counts the reports as `stats.overlaps`.
  
  Migration steps for the site and each app:
  
  - The type `DroppedWrite["reason"]` gets the value `"overlap"`. Add a case for it to each exhaustive `switch` over `reason`. Otherwise the check of `never` does not compile.
  - An `onDropped` hook that writes the value again must skip the reason `overlap`. The merged write of an overlap is still in the queue.
  - Code that calls a `mergeFn` itself must give a fourth argument, for example `{ overlap: () => {} }`. A merge function with two or three parameters needs no change.

### Patch Changes

- @procedures/client@0.52.0
  - @procedures/collections@0.52.0

## 0.51.0

### Patch Changes

- Updated dependencies [0c3bfa3]
  - @procedures/client@0.51.0
  - @procedures/collections@0.51.0

## 0.50.0

### Patch Changes

- Updated dependencies [54cdb34]
  - @procedures/client@0.50.0
  - @procedures/collections@0.50.0

## 0.49.1

### Patch Changes

- Updated dependencies [a11008a]
  - @procedures/client@0.49.1
  - @procedures/collections@0.49.1

## 0.49.0

### Breaking changes

- `onDropped` of `HybridStorage` (CLI-108) gets the new reason `too-large`. The type `DroppedWrite["reason"]` has the new member `"too-large"`. To migrate, add a case for `"too-large"` to each exhaustive `switch` over `reason`.

### Minor Changes

- bf0aa79: A write over the size limit of the remote no longer stops the offline queue of `HybridStorage` (CLI-108).
  
  - A batch that the remote refuses, or that is too large, goes again as one write for each id. Only the bad write leaves the queue, and its siblings reach the remote.
  - A write of one id that is too large leaves the queue at once, and the writes behind it go on. The hook `onDropped` gets its id and value with the new reason `too-large`.
  - The new option `isTooLarge` tells which error is too large. The default is the code `PAYLOAD_TOO_LARGE`.
  - The `hello` of the WebSocket server tells its limit `maxPayload`. The client refuses a larger call alone with `PAYLOAD_TOO_LARGE`, and the other calls of the connection go on. Before, the server closed the connection, and each pending call failed.
  - The HTTP server reads and drops up to 64 MiB of a body over the limit. So the client gets the answer 413, not a reset of the connection.
  
  Breaking change: the type `DroppedWrite["reason"]` has the new member `"too-large"`. To migrate, add a case for `"too-large"` to each `switch` over the reason. A refused batch no longer drops its good siblings.

### Patch Changes

- 5da1994: With `versionOf` and `conflictResolution: "merge"`, `HybridStorage` keeps the remote value that each queued write changed (roadmap CLI-109). `mergeFn(local, remote, base)` gets it as its third argument, for a three-way merge. `base` is `null` when the remote had no item, and undefined when the storage does not know it. The queue store keeps the value, so a restart does not lose it. Old queued operations load with no base value. A merge function with two parameters works as before.
- Updated dependencies [bf0aa79]
- Updated dependencies [a1aedc5]
  - @procedures/client@0.49.0
  - @procedures/collections@0.49.0

## 0.48.2

### Patch Changes

- bc7359f: `HybridStorage` gets the optional hook `onDropped`. The hook gets each queued write that leaves the queue with no send that the remote took. The causes are a conflict that the policy `remote` decides, a delete of the remote, and a refusal. Before this change, a conflict gave only a count, and a refusal with no `onRefused` gave nothing. The hook gets the id, the value, the reason and the sync, once for each id. `getMetadata()` gives the count as `stats.dropped`. The default policy does not change.
- Updated dependencies [08beec5]
- Updated dependencies [48b7127]
- Updated dependencies [9541575]
  - @procedures/client@0.48.2
  - @procedures/collections@0.48.2

## 0.48.1

### Patch Changes

- Updated dependencies [2d7edae]
  - @procedures/client@0.48.1
  - @procedures/collections@0.48.1

## 0.48.0

### Patch Changes

- 17a18ec: The source now uses only syntax that a type stripper erases, so the setting `erasableSyntaxOnly` of `@mark1russell7/cue` 2.1.1 stays on. Each enum is now a constant object with a type of the same name. Each parameter property is now a field and an assignment in the constructor.
  
  **Breaking.** MINOR before 1.0.0: `ErrorCategory`, `ErrorSeverity` and `WebSocketState` are now constant objects. Their names and values stay the same, and each member stays usable as a type. A member is no longer a constant expression: `enum E { A = ErrorSeverity.WARNING }` gives TS18033, and a `const enum` gives TS2474. Also, a string with the value of a member now fits the type of the set.
  
  **Migration.** In an enum initializer, write the value in place of the member, for example `"warning"`, or use a constant object. Other uses need no change. The site and the known apps need no change.
- c529a36: `HybridStorage` has a new mode `read-only`. It refuses each write with `ReadOnlyError` at once, with no change of the local copy, the queue or the remote. Reads, pulls and the feed work as in `write-through`. `HybridMode` has a new value, so an exhaustive `switch` on it needs a new case.
- Updated dependencies [17a18ec]
- Updated dependencies [06088f9]
- Updated dependencies [71f9c6e]
- Updated dependencies [c839add]
  - @procedures/client@0.48.0
  - @procedures/collections@0.48.0

## 0.47.2

### Patch Changes

- Updated dependencies [0650616]
- Updated dependencies [2684531]
- Updated dependencies [ae1e3fd]
- Updated dependencies [f1ece74]
  - @procedures/client@0.47.2
  - @procedures/collections@0.47.2

## 0.47.1

### Patch Changes

- Updated dependencies [f845c6d]
  - @procedures/client@0.47.1
  - @procedures/collections@0.47.1

## 0.47.0

### Patch Changes

- e913014: Each module imports zod with `import * as z from "zod"`, not `import { z } from "zod"`. With the old form, an esbuild bundle got each locale of zod: 264 kB of minified code (esbuild metafile of the journey worker of the site). The Vite build of the site gives the same worker files with both forms. The procedure scaffolder writes the new form in `types.ts`. The API and the behavior stay the same.
- Updated dependencies [397dd4b]
- Updated dependencies [c9125a8]
- Updated dependencies [335728b]
- Updated dependencies [d987202]
- Updated dependencies [45a737f]
- Updated dependencies [d77e9e8]
- Updated dependencies [e913014]
- Updated dependencies [2f0c7b0]
- Updated dependencies [ad70c38]
- Updated dependencies [47819c6]
- Updated dependencies [e1ce6f4]
  - @procedures/collections@0.47.0
  - @procedures/client@0.47.0

## 0.46.0

### Patch Changes

- Updated dependencies [10dcc3c]
  - @procedures/client@0.46.0
  - @procedures/collections@0.46.0

## 0.45.0

### Patch Changes

- d68723a: `@procedures/store` gets the procedures of the saved programs of a tenant, and versions for each program store. This change is additive. Thus it is a PATCH of the client group (decision D13).
  
  - `StoredProgram` gets the optional fields `name`, `description` and `version`. `checkStoredProgram` accepts them. The store sets `version` on each `put`.
  - `put(program, { expectedVersion })` and `delete(key, { expectedVersion })` are optimistic writes (decision D11). A conflict rejects with `VersionConflictError` and changes nothing. `null` expects no record.
  - The four backends test the version. `MemoryProgramStore`, `FileProgramStore` and `IndexedDbProgramStore` keep a counter. `CollectionProgramStore` uses the precondition of its storage: give the storage `versionOf: storedProgramVersion`.
  - A `ProgramStore` of another package that ignores the options keeps working, but it gives no conflict check.
  - `createProgramProcedures({ partition, storeFor, namespace? })` gives `programs.save`, `get`, `list` and `remove` over a store of each partition. `createProgramModule` gives them as a module. An import registers nothing.
  - The resolver of the host decides the partition of each call, and a `null` result refuses the call with `FORBIDDEN`, reason `partition-not-allowed`. One tenant does not read the programs of another tenant.
  - The procedures declare their effects. A read-only capability permits `get` and `list`, and refuses `save` and `remove`.
- Updated dependencies [fbb50fa]
- Updated dependencies [845902b]
- Updated dependencies [70b2245]
  - @procedures/client@0.45.0
  - @procedures/collections@0.45.0

## 0.44.0

### Patch Changes

- Updated dependencies [4dada47]
- Updated dependencies [19b7a25]
  - @procedures/client@0.44.0
  - @procedures/collections@0.44.0

## 0.43.0

### Patch Changes

- @procedures/client@0.43.0
  - @procedures/collections@0.43.0

## 0.42.0

### Minor Changes

- e4cb0cf: The release train: the ranges of @mark1russell7/algebra, @mark1russell7/service change to a version outside the old range.

### Patch Changes

- Updated dependencies [7ca9953]
- Updated dependencies [226ae02]
- Updated dependencies [e4cb0cf]
  - @procedures/client@0.42.0
  - @procedures/collections@0.42.0

## 0.41.1

### Patch Changes

- 84182cb: `HybridStorage`: a queued write whose answer was lost does not go to the remote a second time (roadmap O69). The push gets `VERSION_CONFLICT`, and each id of the write is its echo: a set finds its own value, or a delete finds no item. At this time the write leaves the queue with no further send, and the base versions become the current versions. Thus the second change event of the resend is gone. When only some ids of a batch are echoes, the policy decides for the other ids, as before.
- Updated dependencies [69cee92]
  - @procedures/client@0.41.1
  - @procedures/collections@0.41.1

## 0.41.0

### Patch Changes

- Updated dependencies [37deb07]
- Updated dependencies [fc52431]
  - @procedures/client@0.41.0
  - @procedures/collections@0.41.0

## 0.40.0

### Minor Changes

- 877b6aa: `HybridStorage`: the default `isUnavailable` gives true for a `TIMEOUT` (roadmap O68). Before, a `write-through` write that timed out was undone and threw the `TIMEOUT`, though the remote can have applied it. At this time, the write stays in the local copy, goes in the queue, and throws `PendingWriteError`. The drain sends it again. The collection writes set or delete a value by id, so a second send gives the same item. With `versionOf`, the push sends the base version, and an earlier send that reached the remote is not a conflict. The push then sends the same value one more time, with the current version as its precondition. That write changes no value and no version, but a subscriber of the remote can get a second change event for the item.
  
  Migration steps:
  
  - The site: no step. It does not catch a `TIMEOUT` of a `HybridStorage` write.
  - An app: no step, unless code catches a `TIMEOUT` of a `write-through` write to show an undo. That code gets `PendingWriteError`, with the `TIMEOUT` as its `cause`.
  - An app: the own `isUnavailable` that keeps `TIMEOUT` in the queue is not necessary at this time. Remove it, or keep it: the result is the same.
  - An app: no step. To keep the old behavior, pass `isUnavailable: (error) => error?.retryable === true || error?.code === undefined`.

### Patch Changes

- @procedures/client@0.40.0
  - @procedures/collections@0.40.0

## 0.39.0

### Patch Changes

- 92ae49c: The browser entry `@procedures/store/browser` exports the type `QueueRefusal`, the argument of the hook `onRefused` (roadmap O67). Before, only the package root exported it.
- Updated dependencies [55d1e4d]
  - @procedures/client@0.39.0
  - @procedures/collections@0.39.0

## 0.38.0

### Patch Changes

- 3030000: `HybridStorage`: a queued write that the remote refuses no longer blocks the queue (roadmap O67). Before, the push kept a refused write (for example `FORBIDDEN` or `VALIDATION_ERROR`) at the head of the queue and sent it again at each drain. A new write in `write-through` mode then failed too. Now the refused write leaves the queue, the local copy gets the remote values of its ids again, and the push goes on. The new optional option `isRefusal` tells which errors are refusals. Its default codes are `FORBIDDEN`, `VALIDATION_ERROR`, `INVALID_REQUEST`, `NOT_EXPOSED` and `NOT_DECLARED`. The new optional hook `onRefused` gets each refusal. Another error, for example `TIMEOUT` or `UNAUTHORIZED`, keeps the write in the queue, as before.
- Updated dependencies [c6fba49]
  - @procedures/client@0.38.0
  - @procedures/collections@0.38.0

## 0.37.0

### Patch Changes

- @procedures/client@0.37.0
  - @procedures/collections@0.37.0

## 0.36.0

### Patch Changes

- Updated dependencies [f1fae86]
  - @procedures/client@0.36.0
  - @procedures/collections@0.36.0

## 0.35.1

### Patch Changes

- 9f0405d: `watchStorageChanges()` publishes the change stream of a `MongoDocumentStorage` collection as collection hints, and `versionOfStored()` gives the version of a raw stored document (roadmap CLI-77).
  
  PATCH: the change only adds exports and new optional options, and keeps each behavior of 0.35.0 (the watcher is not released yet). Before 1.0.0, a new feature raises the PATCH. The fixed group shares one version, so this rides the next release (0.35.0 when it is not out yet).
  
  - `versionOfStored(doc, form?, partition?)` gives the version that `storage.versionOf(id)` gives for a stored document: `_seq` as text, `0` for a document without `_seq`, and `undefined` for a tombstone or a document without an id. It gives the value that `versionOf()` reads.
  - `watchStorageChanges(storage, publish, options?)` watches the change stream of the collection. It publishes each change on the topic of the collection procedures, `collectionChangeTopic(name, partition)`, with the partition from `storage.form.partitionOf()`. The event is a `CollectionChangeEvent` without `since` (a hint), with the id in `changed` or `deleted` and the version of the item in `versions`. A tombstone and a delete are deletes. It returns `{ ready, stop() }`.
  - With `ownWrites: "skip"` (the default), the watcher skips the events of the writes of this process through the storage, because the collection procedures publish them already. Each write of the storage notes its sequence numbers while a watcher is open. `ownWrites: "publish"` publishes each change.
  - With `rawWrites: "adopt"` (the default), the watcher gives a raw write a new `_seq` through the write path of the storage, so `changes(since)` has it. It reads from the event alone whether a write is raw. It gives back the storage fields and the partition fields that a raw replace took, and never changes a field of the item. The write matches only the state that the event saw, so one of two racing watchers wins and the other does nothing. The event of that write publishes the hint with the new version; a raw write does not carry its old version. The adoptions of a watcher wait in one bounded queue, one at a time, in batches that take one block of numbers. The watcher keeps the ids of the raw writes that do not fit in a full queue or whose last try failed (up to 10,000), and adopts them again when the queue is empty, with the documents then. A failure that can go away tries again after the backoff. A failed last try, a second failure, or an id over that limit gives the partition a reset hint. The adoption is exact only with `changeStreamPreAndPostImages`. With the images before the change (`changeStreamPreAndPostImages`), a raw delete becomes a tombstone; without them, it is a hint without a version. A prune of tombstones publishes nothing. `rawWrites: "ignore"` writes nothing and publishes a hint without a version. A read-only user gets the same hint, with one log.
  - With `sweep` (on by default with `rawWrites: "adopt"`), the watcher adopts each document without `_seq` after each gap, in pages of the index of `_id`. `sweepAtOpen: true` (off by default) also sweeps when the stream opens: the first watcher on a legacy collection adopts every legacy document, and the next delta of every subscriber is the whole collection. A document that the sweep cannot place goes to the log once, and the next sweeps leave it.
  - `ready` rejects when the first open fails with an error that does not go away (a single server, a refused access, a wrong option). The watcher asks the server with `hello` first, so on a single server `ready` rejects at once. The watcher tries again after other errors.
  - After an error of the stream, the watcher opens it again after a backoff (`backoff`, on the injected `clock`), from the resume token of the last event. When the server does not know the token any more, or the collection was dropped or renamed, it publishes a reset hint (no ids, `reset: true`) on the plain topic, on each partition of the counters, on each partition that it saw, and on each channel of the bus of the collection. The option `gapPartitions` adds more.
  - `@procedures/client`: `CollectionChangeEvent` has the new optional field `versions`, `[{ id, version }]`: the version of each changed item, as `versionOf(id)` of the storage gives it. A publisher that knows the versions sets it. The new optional field `reset`: `true` tells the subscriber to read the collection in full, with `changes` and no `since`. PATCH: new optional fields of an output type, and before 1.0.0 a new feature raises the PATCH.
  - `@procedures/store`: `EventsChangeFeed` reads `versions` and `reset` of an event, and `HybridStorage` does a full pull for a hint with `reset: true`. PATCH: a fix, so that a store does not miss the changes of a reset.
  - `storageChangeOf(change, form?)` reads the change of an item from a change event, for an app that watches the collection itself.
  - Fix: `ViewMaterializer` leaves `_seq` and `_tomb` of a source out of the content of a row, before the hash. A row is no write of a storage, so the watcher of the target does not read it as a raw write. The other fields of the source stay in the row.
- Updated dependencies [9f0405d]
- Updated dependencies [f5c2407]
  - @procedures/client@0.35.1
  - @procedures/collections@0.35.1

## 0.35.0

### Patch Changes

- @procedures/client@0.35.0
  - @procedures/collections@0.35.0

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
- Updated dependencies [d4376c2]
- Updated dependencies [fa1a61a]
  - @procedures/client@0.34.0
  - @procedures/collections@0.34.0

## 0.33.0

### Patch Changes

- @procedures/client@0.33.0
  - @procedures/collections@0.33.0

## 0.32.0

### Patch Changes

- @procedures/client@0.32.0
  - @procedures/collections@0.32.0

## 0.31.0

### Patch Changes

- @procedures/client@0.31.0
  - @procedures/collections@0.31.0

## 0.30.0

### Patch Changes

- @procedures/client@0.30.0
  - @procedures/collections@0.30.0

## 0.29.0

### Patch Changes

- @procedures/client@0.29.0
  - @procedures/collections@0.29.0

## 0.28.1

### Patch Changes

- 345c740: `FileProgramStore` writes a token into its lock file. A writer removes a stale lock only when it still holds the token that it read, and it removes only its own lock. Before, two writers could run at one time (second code audit, roadmap O57).
- Updated dependencies [345c740]
- Updated dependencies [345c740]
- Updated dependencies [984c13b]
- Updated dependencies [21dc858]
  - @procedures/client@0.28.1
  - @procedures/collections@0.28.1

## 0.28.0

### Patch Changes

- Updated dependencies [06694d7]
  - @procedures/client@0.28.0
  - @procedures/collections@0.28.0

## 0.27.8

### Patch Changes

- Updated dependencies [1834a5e]
  - @procedures/collections@0.27.8
  - @procedures/client@0.27.8

## 0.27.7

### Patch Changes

- @procedures/client@0.27.7
  - @procedures/collections@0.27.7

## 0.27.6

### Patch Changes

- Updated dependencies [d322bef]
  - @procedures/client@0.27.6
  - @procedures/collections@0.27.6

## 0.27.5

### Patch Changes

- @procedures/client@0.27.5
  - @procedures/collections@0.27.5

## 0.27.4

### Patch Changes

- Updated dependencies [8970a1e]
  - @procedures/client@0.27.4
  - @procedures/collections@0.27.4

## 0.27.3

### Patch Changes

- @procedures/client@0.27.3
  - @procedures/collections@0.27.3

## 0.27.2

### Patch Changes

- Updated dependencies [7bc4c6d]
  - @procedures/client@0.27.2
  - @procedures/collections@0.27.2

## 0.27.1

### Patch Changes

- Updated dependencies [146d38e]
  - @procedures/client@0.27.1
  - @procedures/collections@0.27.1

## 0.27.0

### Patch Changes

- Updated dependencies [7eac8b5]
  - @procedures/client@0.27.0
  - @procedures/collections@0.27.0

## 0.26.2

### Patch Changes

- b7a5167: Added: the option `aroundRemoteApply` of `HybridStorage` puts each apply of the remote changes inside a hook. An app uses it to start a span of a trace with the `traceparent` that the server sends with a change.
  
  - `aroundRemoteApply(hint, apply, context)` starts `apply` one time and gives back its promise. `context.cause` is `"delta"`, `"hint"`, `"gap"` or `"pull"`. `context.hints` has the hints of the apply.
  - A delta and a hint of the feed give their hint. A gap and a pull of the storage (the timer of `pullInterval`, `syncFromRemote()`, `sync()` and the first sync) give the hint `undefined`.
  - `RemoteChangeHint` and `RemoteChanges` have the new optional field `extra`. `EventsChangeFeed` puts the other fields of a change event in it, for example `traceparent`.
  - An error of `apply` or of the hook makes the pull fail, and the status keeps it. A hook cannot hide an error of `apply`.
  - When the hook does not start `apply` one time, the pull fails with the new `RemoteApplyHookError`. The changes apply one time all the same.
  - Only the leader of a `TabCoordinator` or a `TabGroup` uses the hook.
  - The package root and `@procedures/store/browser` export `RemoteApplyHookError` and the types `RemoteApplyHook`, `RemoteApplyContext` and `RemoteApplyCause`.
  - Without the hook, the storage applies the changes as before.
- @procedures/client@0.26.2
  - @procedures/collections@0.26.2

## 0.26.1

### Patch Changes

- @procedures/client@0.26.1
  - @procedures/collections@0.26.1

## 0.26.0

### Patch Changes

- Updated dependencies [a16af64]
  - @procedures/client@0.26.0
  - @procedures/collections@0.26.0

## 0.25.0

### Patch Changes

- Updated dependencies [75bff3b]
- Updated dependencies [16562ee]
  - @procedures/client@0.25.0
  - @procedures/collections@0.25.0

## 0.24.1

### Patch Changes

- ddf8328: Added: `TabGroup` does the sync of many collections with one lock and one channel (roadmap CLI-64). The option `snapshot` gives a new tab the entries of the leader (roadmap CLI-66). `TabCoordinator` does not change: its options, its messages and its lock stay the same.
  
  - `new TabGroup({ name, open })` holds one Web Lock and one `BroadcastChannel` for each name, for example for each tenant. `collection(name, options)` gives a `TabCollection`, with `observe()`, `onRole()`, `getStatus()`, `onStatus()`, `role` and `syncStorage`.
  - The leader of the group has one `HybridStorage` for each collection. Each message has the field `collection`. Each collection has its own batches, acknowledgements and status.
  - Each collection tells the other tabs when it leads. Thus a slow collection does not stop the batches of the other collections.
  - A collection whose setup fails tries again alone after its backoff (CLI-67), and the other collections keep their sync. The tab sends a status with the error to the other tabs (CLI-65).
  - When no collection of the group leads or loads its queue, the tab releases the lock, as a `TabCoordinator` does. This also applies to a collection that the application adds after the tab got the lock.
  - A `TabCoordinator` and a `TabGroup` do not see each other. When you move a collection to a `TabGroup`, give it a new queue store, or close the tabs of the older release first.
  - With the option `open`, the leader also makes a collection that only another tab opened.
  - The lock and the channel of a group have the prefix `@procedures/store/tabs:`, and those of a coordinator have `@procedures/store/tab:`. A group and a coordinator do not share a lock or a channel.
  - `snapshot: true` (only with `copy: "tab"`) lets a new tab ask the leader for the entries of its copy. The leader sends them in chunks of `snapshot.chunk` entries (500). Each chunk has the number of the last batch of each tab that the entries hold.
  - The new tab writes the entries first, and then only the batches after the snapshot. It keeps the values of its own writes. When the leader changes, it asks the new leader.
  - The snapshot can repeat a set that also comes in a later batch. The second write gives the same state. `snapshot.chunk` counts entries, not bytes.
  - When no chunk comes in `snapshot.timeout` (10 seconds), the tab gives an error to `onError` and continues without a snapshot. A leader of an older release does not answer.
  - In the tab that holds the lock, the wait renews itself while the collection loads its queue, at most 5 times.
  - The new message types `snapshot-request` and `snapshot` keep the version 1 of the messages. A tab of an older release ignores them.
- Updated dependencies [2735505]
  - @procedures/client@0.24.1
  - @procedures/collections@0.24.1

## 0.24.0

### Patch Changes

- @procedures/client@0.24.0
  - @procedures/collections@0.24.0

## 0.23.0

### Patch Changes

- Updated dependencies [f20beb1]
- Updated dependencies [71091a5]
  - @procedures/client@0.23.0
  - @procedures/collections@0.23.0

## 0.22.1

### Patch Changes

- Updated dependencies [c931188]
  - @procedures/client@0.22.1
  - @procedures/collections@0.22.1

## 0.22.0

### Patch Changes

- @procedures/client@0.22.0
  - @procedures/collections@0.22.0

## 0.21.0

### Patch Changes

- @procedures/client@0.21.0
  - @procedures/collections@0.21.0

## 0.20.0

### Patch Changes

- Updated dependencies [5f49860]
  - @procedures/client@0.20.0
  - @procedures/collections@0.20.0

## 0.19.0

### Patch Changes

- Updated dependencies [5cb934d]
  - @procedures/client@0.19.0
  - @procedures/collections@0.19.0

## 0.18.1

### Patch Changes

- d2713c5: Changed: a `TabCoordinator` whose setup of the sync fails asks for the lock again after a backoff (roadmap CLI-67). Before, it released the lock and never asked again.
  
  - A tab becomes the leader only after its `HybridStorage` loaded the queue. Until then, the tab is a follower.
  - When `remote()` throws or the load of the queue fails, the tab gives the error to `onError` and releases the lock. Another tab can lead.
  - The tab stays a follower and asks again after the wait. `close()` stops the wait. In the single mode, the tab tries its setup again.
  - The new option `retry` sets the backoff: `delay` (1 second), `factor` (2), `maxDelay` (1 minute) and `jitter` (0.5). The options `clock` and `random` serve a test.
  
  Added: the status of the sync in each tab (roadmap CLI-65).
  
  - `TabCoordinator.getStatus()` gives the `SyncStatus` of the leader in each tab, or `undefined` before the first status.
  - `TabCoordinator.onStatus()` tells each new status to a listener, one time.
  - The leader sends each change of its status to the followers, and it answers the hello of a new tab with its status.
  - In a follower, `error.error` is an `Error` with the `name`, the `message` and the `code` of the error of the leader, because a message keeps only the values that a structured clone copies.
  - The new message type `status` keeps the version 1 of the messages. A tab of an older release ignores it and still copies the batches.
  
  PATCH: new methods, a new option with a default and a new message type that are backward compatible, before 1.0.0 (decision D13).
- Updated dependencies [d69c8cb]
- Updated dependencies [0379278]
  - @procedures/client@0.18.1
  - @procedures/collections@0.18.1

## 0.18.0

### Patch Changes

- Updated dependencies [5e68b6a]
  - @procedures/client@0.18.0
  - @procedures/collections@0.18.0

## 0.17.4

### Patch Changes

- b0ccc96: Added: `TabCoordinator`, so one leader tab of a browser does the sync of a `HybridStorage`, and the other tabs copy its changes (roadmap CLI-25). It is in `@procedures/store/browser` and in the package root.
  
  - The election uses the Web Locks API. When the leader closes, or the browser closes its tab, the next tab becomes the leader.
  - Only the leader makes the `HybridStorage`, with `capture: "observe"`. The followers make no remote call and start no timer.
  - The tabs send the change batches of their local copies on a `BroadcastChannel`. `observe()` gives each batch of each tab one time, with its origin. A tab does not send again a batch that it got.
  - The leader captures the batches of the followers, and its queue store keeps them. Only the leader writes to the shared queue store.
  - A follower keeps each own batch until the leader acknowledges it. A new leader gets the batches that no leader acknowledged.
  - The option `copy` is `"shared"` for one durable local copy of all tabs, or `"tab"` for a local copy in each tab, for example a SignalDB collection.
  - Without the Web Locks API or `BroadcastChannel`, the tab does its own sync in the single mode.
  
  Added: `HybridStorage.whenQueued()`. It resolves when the queue store holds the queue, and it sends nothing.
  
  PATCH: new exports and a new method that are backward compatible, before 1.0.0.
- @procedures/client@0.17.4
  - @procedures/collections@0.17.4

## 0.17.3

### Patch Changes

- d552672: Added: `IndexedDbStorage`, a collection storage in the IndexedDB of a browser (roadmap CLI-22). It is in `@procedures/store/indexeddb` and `@procedures/store/browser`. It is the durable local copy of a `HybridStorage` in a browser app without SignalDB.
  
  - Each collection has its own database. The items, their order and the versions of `getChangesSince()` stay after a reload of the page.
  - The entries keep the order of the first set of each id, as a `Map` does.
  - Each write is one transaction of IndexedDB. A batch that fails changes nothing, and two patches at the same time keep each field.
  - The storage has `getEntries()`, `getIds()`, `getChangesSince()`, `query()`, `observe()` and `patch()`. With the option `versionOf`, a write can expect the version of the current item.
  - The storage checks each record that it reads. The contract suite of `@procedures/collections/testing` tests it.
  - The entry `@procedures/store/indexeddb` still does not import the root of the client or zod.
  
  PATCH: a new export that is backward compatible, before 1.0.0.
- @procedures/client@0.17.3
  - @procedures/collections@0.17.3

## 0.17.2

### Patch Changes

- Updated dependencies [8b7e20c]
  - @procedures/client@0.17.2
  - @procedures/collections@0.17.2

## 0.17.1

### Patch Changes

- Updated dependencies [1ceb990]
  - @procedures/client@0.17.1
  - @procedures/collections@0.17.1

## 0.17.0

### Patch Changes

- @procedures/client@0.17.0
  - @procedures/collections@0.17.0

## 0.16.0

### Patch Changes

- Updated dependencies [deada4b]
  - @procedures/client@0.16.0
  - @procedures/collections@0.16.0

## 0.15.1

### Patch Changes

- Updated dependencies [c78da2d]
- Updated dependencies [d99b2d5]
- Updated dependencies [534e4ea]
- Updated dependencies [44fdd60]
  - @procedures/client@0.15.1
  - @procedures/collections@0.15.1

## 0.15.0

### Minor Changes

- c7198ca: Breaking (roadmap CLI-16, decision D11): the collection writes take an optional expected version. This is its own MINOR of the client group (D13).
  
  New:
  
  - `collections.<name>.set` and `delete` take `expectedVersion`, and each item of `setBatch` takes `expectedVersion`. The value is the version of the current item that the write expects. `null` expects no item.
  - A conflict changes nothing. The call fails with the new protocol code `VERSION_CONFLICT` (HTTP 409, not retryable). The metadata key `conflicts` (and the field `conflicts` of the HTTP body) has the current item and its version for each id.
  - `StorageItemWriteOptions.expectedVersion` (`set`, `delete`) and `StorageBatchWriteOptions.expectedVersions` (`setBatch`) in both copies of `CollectionStorage`. `VersionConflictError`, `versionConflictsOf()` and the other helpers come from `@procedures/client/query`, `@procedures/client` and `@procedures/collections`.
  - The option `versionOf` of `InMemoryStorage`, `SqliteStorage` and `MongoDocumentStorage` gives the version of an item. The test and the write are one step: synchronous in memory, one transaction in SQLite, the transaction or a compare-and-set on `_seq` in MongoDB. `MongoStorage` refuses a precondition.
  - `ApiStorage` sends the expected versions to the collection procedures, and gives a `VERSION_CONFLICT` back as a `VersionConflictError`.
  - `HybridStorage` sends the base version of each queued write as its expected version. A conflict of the remote goes to `conflictResolution`, as a conflict of a pull. The new option `sendBaseVersions: false` stops it.
  - `ClientError.metadata` gives the metadata of the error response.
  - The contract suite `@procedures/collections/testing` has the cases of the preconditions, and the option `createWithVersions`.
  
  The changes of behavior:
  
  - A storage must test a precondition, or refuse the write. A storage without `versionOf` refuses a write with an expected version with a `TypeError` whose code is `PRECONDITION_NOT_SUPPORTED`. The contract suite tests it for each storage.
  - A `HybridStorage` with `versionOf` now sends the base version of each queued write. A queued write over a change of another writer got through before. Now the remote refuses it with `VERSION_CONFLICT`, and `conflictResolution` decides: `remote` drops the queued write, `merge` sends the merged item, `local` sends the write again over the current version, and `error` throws `ConflictError` and keeps the queue. The remote must test the precondition: a server storage without `versionOf` refuses each push.
  - `ApiStorage`: a write without an expected version writes as before, and gets no `VERSION_CONFLICT`. Only a caller that gives an expected version, or a `HybridStorage` with `versionOf` over it, can get one.
  - `HybridStorage` with `versionOf`: a queued write that won before can now get the conflict path. The opt-out is `new HybridStorage(remote, { versionOf, sendBaseVersions: false })`: the push sends no expected version, and the last write wins, as before. The default is the new behavior.
  - A write without an expected version writes as before: the last write wins.
  
  Migration:
  
  - **Site.** No change. The site does not write collections.
  - **An app with `HybridStorage`.** No change for a storage or a `HybridStorage` without `versionOf`. A `HybridStorage` with `versionOf` over `ApiStorage` needs a server storage with the same `versionOf` (for example `new InMemoryStorage({ versionOf })`), or the option `sendBaseVersions: false`.
  - **An app with last-write-wins.** It gives no expected version, so nothing changes. Its own storage must refuse a write with an expected version until it tests one. Add the guard to its `set`, `delete` and `setBatch`, and run the contract suite: its first case tests the refusal. To adopt the version later, stamp a version field on the server, give the storage a `versionOf` that tests it in the write, and give the same `versionOf` to the `HybridStorage` of the client. Then add `createWithVersions` to the contract run.
  - **An app without versions.** No change: it gives no expected version. A storage of the app that implements `CollectionStorage` must refuse a write with an expected version, as above.
  - **Other storages.** Each class that implements `CollectionStorage` reads the new options of `set`, `delete` and `setBatch`. It tests them in the write, or it rejects the write with `preconditionNotSupported()`. It never ignores them.

### Patch Changes

- Updated dependencies [c7198ca]
  - @procedures/client@0.15.0
  - @procedures/collections@0.15.0

## 0.14.1

### Patch Changes

- fc968f6: Fixed: `@procedures/geo`, `@procedures/ics` and `@procedures/splay` import `@procedures/client/browser`, not the root of `@procedures/client` (CLI-39). The root also exports `HttpServerTransport`, which imports `http`. Thus a browser build with Vite found `http` and gave a warning. The exports of the packages do not change.
  
  New: each package that operates in a browser names its browser entries in the field `client.browser` of its `package.json`. A CI check bundles each of these entries for a browser with esbuild. The check fails when an import reaches a Node built-in, with or without the prefix `node:`. The root of `@procedures/client` joins the check after CLI-6. `@procedures/splay` joins it when `splay.bridge.info` reads its version without `node:fs/promises`.
- 26a145d: The new entry `@procedures/store/browser` has the parts of the store that run in a browser (roadmap CLI-19). It exports `HybridStorage` with its errors, `ApiStorage`, `EventsChangeFeed` and all of `@procedures/store/indexeddb`. No module of the entry imports a module of Node. The entry does not have `FileProgramStore` or `FileQueueStore`, because they use `node:fs`.
  
  `HybridStorage`, `ApiStorage` and `EventsChangeFeed` import `@procedures/client/browser` and not the root of the client, because the root imports `http` and `ws`. The classes are the same as the classes of the root. PATCH: the change adds an entry, and nothing changes for the existing imports.
- Updated dependencies [85999c1]
- Updated dependencies [fc968f6]
- Updated dependencies [dc7a462]
- Updated dependencies [e091108]
- Updated dependencies [073e4c3]
- Updated dependencies [6969637]
  - @procedures/client@0.14.1
  - @procedures/collections@0.14.1

## 0.14.0

### Patch Changes

- Updated dependencies [217a90f]
  - @procedures/client@0.14.0
  - @procedures/collections@0.14.0

## 0.13.2

### Patch Changes

- Updated dependencies [3a235b9]
- Updated dependencies [50d4818]
  - @procedures/client@0.13.2
  - @procedures/collections@0.13.2

## 0.13.1

### Patch Changes

- @procedures/client@0.13.1
  - @procedures/collections@0.13.1

## 0.13.0

### Patch Changes

- Updated dependencies [e2fe006]
  - @procedures/client@0.13.0
  - @procedures/collections@0.13.0

## 0.12.2

### Patch Changes

- Updated dependencies [b6782c0]
  - @procedures/collections@0.12.2
  - @procedures/client@0.12.2

## 0.12.1

### Patch Changes

- Updated dependencies [b89e3fe]
  - @procedures/client@0.12.1
  - @procedures/collections@0.12.1

## 0.12.0

### Patch Changes

- @procedures/client@0.12.0
  - @procedures/collections@0.12.0

## 0.11.0

### Patch Changes

- Updated dependencies [37c96a3]
  - @procedures/client@0.11.0
  - @procedures/collections@0.11.0

## 0.10.0

### Patch Changes

- Updated dependencies [254ee7b]
  - @procedures/client@0.10.0
  - @procedures/collections@0.10.0

## 0.9.2

### Patch Changes

- @procedures/client@0.9.2
  - @procedures/collections@0.9.2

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
  - @procedures/client@0.9.1
  - @procedures/collections@0.9.1

## 0.9.0

### Patch Changes

- dca28c1: The packages accept `@mark1russell7/service` 0.5.1 and later 0.5 versions, and `@procedures/client` accepts `@mark1russell7/algebra` 0.7.1. Before, the range `^0.4.1` stopped below 0.5. An application on service 0.5 then got a second copy of service inside the client.
  
  - The client uses only the `/backoff`, `/heartbeat` and `/testing` entries of service. The code of `/backoff`, `/heartbeat` and the clock is the same in 0.4.1 and 0.5.1. `/testing` only gets new exports.
  - The public API of the client does not change.
- Updated dependencies [8bb469c]
- Updated dependencies [0dd1c86]
- Updated dependencies [dc03903]
- Updated dependencies [dca28c1]
  - @procedures/client@0.9.0
  - @procedures/collections@0.9.0

## 0.8.1

### Patch Changes

- 1aa9ef7: The collection storages get a JSON query language with a query policy, change batches and patches in one step, and the sync of `@procedures/store` runs on the service clock and backoff (server stack CLI-20, CLI-14, CLI-13, CLI-34).
  
  - The query language is in the core, in the new entry `@procedures/client/query`, which imports nothing else. It is the one copy (CLI-34). `@procedures/collections` now depends on `@procedures/client` for it, and exports the same names again.
  - The selector is JSON: a subset of the query selectors of MongoDB. `queryEntries()` is the reference, and `selectorProblems()`, `queryOptionsProblems()`, `compileSelector()`, `matchesSelector()` and `compareStorageValues()` are exported.
  - A query policy (`StorageQueryPolicy`) limits the operators, the length and the flags of a `$regex`, the clauses and the depth of a selector, the lists of `$in`, `$nin` and `$all`, and the limit. The default policy does not permit `$regex`. A pattern that repeats a repetition, for example `(a+)+`, is always an error.
  - `CollectionStorage` of `@procedures/collections` has the optional `query(selector, { sort, skip, limit }, policy)`, `observe(observer)` and `patch(id, fields)`. A caller tests for each one. A storage without them still follows the contract.
  - `observe()` gives one batch of `set`, `delete` and `clear` changes for each write that changes the storage, before the write resolves. The write methods take `{ origin }`, and each change has it.
  - `patch()` takes a JSON Merge Patch (RFC 7386), or the operations `{ $set, $unset }`, which can set `null` and nested field paths. A patch that mixes the two forms is an error. `applyPatch()`, `mergePatch()` and `patchProblems()` are exported.
  - `InMemoryStorage` has the three methods, and the options `queryPolicy` and `onObserverError`. `StorageListeners` is the set of listeners that the storages share.
  - The contract suite of `@procedures/collections/testing` tests the selectors against `queryEntries()`, with fixed and random selectors, the refusal of `$regex` by default, and, with `createWithQueryPolicy`, the opt-in of `$regex` and each limit of a policy. It also tests the two forms of a patch, the patches at the same time, and the batches with their origins.
  - The core collection procedures have `collections.<name>.find` (it reads) and `collections.<name>.patch` (it reads and writes, idempotent). `find` refuses a selector or a limit that the policy does not permit with `VALIDATION_ERROR` and the reason, and a `find` without a limit gets at most `DEFAULT_FIND_LIMIT` (1000) items. It gives the selector and the policy to `query()` of the storage, or runs it on the entries. `patch` uses `patch()` of the storage, or a read and a write, one patch of an id at a time.
  - `createCollectionProcedures(name, { queryPolicy })` and `ProcedureServer.registerCollectionProcedures(name, { queryPolicy })` take the policy of the host.
  - The `CollectionStorage` of the core has the same optional methods and the write options. Its new types are exported from the root, `./browser` and `./procedures`.
  - `ApiStorage` has `query()` (the procedure `find`, or the entries of an older server) and `patch()` (the procedure `patch`). Its option `queryPolicy` adds limits of the client.
  - `ApiStorage` waits `backoffDelay` of `@mark1russell7/service/backoff` between its tries, with full jitter, on the option `clock`. The timeout uses the clock too. The new options are `retryFactor`, `maxRetryDelay`, `retryJitter`, `clock` and `random`. An error with `retryAfterMs` gets at least that wait.
  - `HybridStorage` has `query()` and the option `queryPolicy`. Its timers run on the option `clock`, and the delay after a failure grows with the option `backoff`. `getStatus()` and `onStatus()` give the state of the sync and its failures. The storage writes nothing to the console.
  - `SyncedProcedureRegistry` takes the option `clock` for its auto-sync. Its status has the failures of the auto-sync and of the write-through writes, and `onStatus()` sends them.
  - `SqliteStorage` has `query()`, `patch()` and the option `queryPolicy`. A patch runs in one transaction.
  - `@procedures/store` depends on `@mark1russell7/service`, and `@procedures/collections` depends on `@procedures/client`.
- c559b00: `HybridStorage` captures the writes of the application to its local copy, keeps its sync state after a reload and takes a push feed of the remote changes. Each write of the core collection procedures publishes a change event (server stack CLI-21, CLI-15, decision D9).
  
  - `HybridStorage.observe(observer)` gives one batch of changes for each change of the storage. A write of the storage gives its batch with the origin of its options. A pull and a delta of the feed give their changes with the origin of the option `syncOrigin` (`"sync"` by default). In `remote-only` mode, the batches tell the writes of the storage to the remote.
  - The option `origin` of `HybridStorage` is the tag of the storage (a random `hybrid-…` tag by default). Each write of the storage to the local copy and to the remote has it. The write methods of `HybridStorage` and `ApiStorage` take `{ origin }`.
  - `capture: "observe"`: the storage observes the local copy and queues each change with another origin. Thus an application can write to the local copy directly, for example with the synchronous writes of a SignalDB collection. In `write-through` and `remote-only` mode, the storage sends a captured change at once.
  - The option `syncState` takes a `SyncStateStore`: `MemorySyncStateStore`, or `IndexedDbSyncStateStore` of `@procedures/store/indexeddb`. The store keeps the cursor and the base versions. A new storage with the same store and a durable local copy asks only for the changes since the cursor, and it finds the conflicts of the base versions. A failure of the store goes to the status (`operation: "store"`, `SyncStateError`), and the storage goes on.
  - The option `feed` takes a `RemoteChangeFeed`. A delta whose `since` is the cursor applies without a read of the remote. A gap, a lost event, a new subscription or another delta makes one pull. A delta that comes during a pull applies after the pull, so the pull does not erase it.
  - In `write-through` mode, a pull or a delta does not write over an own write that waits for the remote, a set or a delete. The storage keeps the remote value of the id, and after the write it reads the id again: then the rules of a pull decide. A read of a missing id does not bring back an item whose own delete waits.
  - With `versionOf`, the storage keeps the versions of its own writes until their echoes come (option `echoWindow`, 30 seconds by default). The echo of an older own write does not write over a newer local write.
  - `EventsChangeFeed` of `@procedures/store` is the feed of the change events. Its source is a `Client`, a `WebSocketTransport` or another transport. It treats the events as hints: a gap of the numbers, a lost event, a hint and each confirmation of the subscription call `onGap()`.
  - The core collection procedures publish `CollectionChangeEvent` `{ since, version, changed, deleted, origin }` on `ctx.bus`, under the topic `collections.<name>` (`collectionChangeTopic()`), while a subscriber listens. The changes come from `getChangesSince()` of the storage, and the events of one storage make a chain of versions. The option `changeEvents` of `createCollectionProcedures()` turns them off, or gives the topic of each call: the partition of CLI-17 goes there.
  - A value reaches a subscriber only through the checks of a read. By default, an event has the ids and the versions only, and `EventsChangeFeed` gives it to `onHint()`: `HybridStorage` reads the values with `changes`, and a hint with only deletes applies without a read. With `changeEvents: { values: true }`, an event also has `values`: each row `{ id, value }` passes the output filter of the host (`admitItem`) for each subscriber, and a refused id goes in `withheld`, so the storage pulls it.
  - `EventPublisher` refuses a topic whose reads the capability of the call does not permit (`FORBIDDEN`, `effects-exceeded`). Its new option `reads` gives the reads of a topic. The default, `collectionTopicReads()`, gives `collection:<name>` for `collections.<name>` and `collections.<name>.<partition>`. `ctx.admit` gives a procedure the output filter of its host for the data that it sends later.
  - The syncs of one `HybridStorage` run one at a time: the deltas and the hints of the feed, the pulls, the pushes, the reads after an own write and the mode switches. A remote delta and a full sync never run at the same time.
  - The write inputs of the collection procedures take an optional `origin` (1 to 256 characters). The procedure gives it to the storage and to the event. A server before this change ignores the field.
  - `Client.subscribe()` and `Client.events()` subscribe to the topics of the bus of the server through the middleware and the context of the client. A subscription has no deadline: the timeouts of the client do not apply to it, and only `metadata: { timeout }` in its options gives one.
  - New exports: `collectionChangeTopic`, `CollectionChangeEvent` and `CollectionChangeEventsOptions` from `@procedures/client`, `./browser` and `./procedures`. `EventsChangeFeed`, `MemorySyncStateStore`, `SyncStateError` and the types `RemoteChangeFeed`, `RemoteChangeListener`, `RemoteChanges`, `EventSubscriber`, `ChangeEventSource`, `EventsChangeFeedOptions`, `SyncState`, `SyncStateChange` and `SyncStateStore` from `@procedures/store`. `IndexedDbSyncStateStore` and `MemorySyncStateStore` from `@procedures/store/indexeddb`.
- Updated dependencies [2d3f235]
- Updated dependencies [1aa9ef7]
- Updated dependencies [2523b1b]
- Updated dependencies [c559b00]
  - @procedures/client@0.8.1
  - @procedures/collections@0.8.1

## 0.8.0

### Patch Changes

- aa6e3aa: `ApiStorage` has `getIds()`. A full pull through it does not read each entry for the ids.
  
  - The collections have the procedure `collections.<name>.ids`. It gives the ids in the order of the entries, without the values. Its effects read the collection and write nothing. A storage without `getIds()` gives the ids of its entries.
  - The `CollectionStorage` of the core has the optional method `getIds()`, as the `CollectionStorage` of `@procedures/collections` has.
  - `ApiStorage.getIds()` uses the procedure `ids`. An older server without it answers `NOT_FOUND`. Then the storage reads the ids from the entries, and it does not ask for `ids` again.
  - `ApiStorageOptions.operations` takes `ids`, the name of the operation. The default is `ids`.
- 9380ba0: `FileQueueStore.load` names the right line in its "not JSON (line N)" error when blank lines come before the bad line. Before, it counted the lines after it had removed the blank ones.
- 276b93c: A pull of `HybridStorage` reads a local item only when the result depends on it. Before, the pull read each local item. The results do not change.
  
  - A pull does not read the item of a queued write that wins: without versions, or when the remote version did not change after the last sync.
  - With `versionOf`, the storage keeps the version of each local item that it wrote or read. A pull then reads a local item only for a conflict, or when it does not know the version. A full pull of a collection without a change reads no local item.
  - Without versions, a pull reads each local item without a queued write. It compares the JSON of the two items, as before.
  - Only the storage writes to its local copy: with `versionOf`, a pull does not see a write from outside.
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
  - @procedures/collections@0.8.0

## 0.7.0

### Patch Changes

- Updated dependencies [5837c2d]
- Updated dependencies [841d083]
- Updated dependencies [389b054]
  - @procedures/collections@0.7.0
  - @procedures/client@0.7.0

## 0.6.0

### Patch Changes

- @procedures/client@0.6.0
  - @procedures/collections@0.6.0

## 0.5.0

### Minor Changes

- 89481b0: A full pull of `HybridStorage` reads the local ids with `getIds()` of the local copy. Before, it read each local entry only for the ids, and `InMemoryStorage` copied each value (`structuredClone`) for it. A local copy without `getIds()` gives its entries, as before.
  
  - `HybridStorage.getIds()` gives the ids of the local copy, or of the remote in `remote-only` mode.
  - A new nightly benchmark measures a full pull of 1,000 items with and without `getIds()`. In one CI run, the mean time went from 15.3 ms to 10.7 ms.
- bc74091: `ApiStorage` and `HybridStorage` agree with the contract of `CollectionStorage`:
  
  - `ApiStorage.get()` asks the procedure `collections.<name>.get` for `{ found, value }`. A stored `null` reads back as `null`. Before, it read back as `undefined`. A custom `service` or `get` operation gets the input `{ id }`, as before.
  - `HybridStorage` takes a copy of each written value for the local copy, the queue and the remote. Before, a change of a value after a `set()` in the mode `write-back` changed the queued write.
  - After `close()`, each operation of `ApiStorage` and `HybridStorage` rejects with an error that says "closed", and a second `close()` does nothing. `HybridStorage.close()` waits for the operations, the mode switch and the syncs that run. A `close()` before the first sync makes no remote call.
  - After `close()`, `SyncedProcedureRegistry.register()` and `unregister()` change only the registry in memory, and a second `close()` does nothing. `close()` waits for the auto-sync that runs.

### Patch Changes

- Updated dependencies [0f75644]
- Updated dependencies [09e5566]
- Updated dependencies [ab77f75]
- Updated dependencies [a47bee6]
- Updated dependencies [bc74091]
- Updated dependencies [bc74091]
- Updated dependencies [89481b0]
  - @procedures/client@0.5.0
  - @procedures/collections@0.5.0

## 0.4.0

### Patch Changes

- 0abf2ec: The new test-only entry `@procedures/collections/testing` holds one contract suite for `CollectionStorage`: `describeCollectionStorageContract(name, { create, createWithMaxTombstones, copies, nullValues }, { describe, it })`. It tests the reads, the writes, the batches, the order of the entries, the JSON values, `getChangesSince` and its versions, `flush`, `getMetadata`, `close` and the errors. A random sequence of writes runs against a `Map`. The suite imports no test framework, so the runtime entries never load vitest. `InMemoryStorage`, `SqliteStorage`, `ApiStorage` and `HybridStorage` run it.
  
  The suite found two differences, and the contract fixes them:
  
  - An error of a `find` predicate of `InMemoryStorage` threw at once. Each method of a storage gives a promise, so each method of `InMemoryStorage` is now `async`, and an error is a rejected promise.
  - `getMetadata().size` of `HybridStorage` was the size of the local copy, which `remote-only` keeps empty. It is now the result of `size()`. The new `stats.localSize` gives the size of the local copy.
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
  - @procedures/collections@0.4.0

## 0.3.0

### Minor Changes

- 7873940: The collection mode switch (roadmap R28). `HybridStorage` has four modes: `local-only` (no remote call, each write waits in the queue), `write-through`, `write-back` and `remote-only` (no local copy). The option `mode` gives the first mode, and `writeStrategy` stays as a deprecated name of it. `setMode()` changes the mode while the storage operates. The switch waits for the operations that run, sends the queue to the remote first, and syncs the local copy when it leaves `local-only` or `remote-only`. A switch to `remote-only` drops the local copy only after the flush. When the remote fails, the mode stays and `setMode()` throws `ModeSwitchError`. A switch to `local-only` makes no remote call.
  
  The queue is durable: the option `queueStore` takes a `QueueStore` (`load`, `append`, `replace`, `clear`). `MemoryQueueStore` is the default, and `FileQueueStore` of the new entry `@procedures/store/file-queue` keeps the queue in a JSON Lines file. A write ends only after the store kept it (`QueueStoreError` when it cannot). A new storage with the same store loads the queue, shows its writes and sends them. The modes `write-back` and `local-only` always use the queue: before, `write-back` with `offlineQueue: false` never sent a write.
  
  A sync asks for the changes since the version of the last sync. Storages get the optional `getChangesSince(version)` (`InMemoryStorage` keeps a change log with tombstones, `ApiStorage` calls the new collection procedure `collections.<name>.changes`), and a remote without it gives all its entries. The option `versionOf` gives the version of an item: with versions, a conflict is a queued local write of an id whose remote version changed, and `conflictResolution` decides (`error` throws `ConflictError`). The option `pullInterval` starts a periodic pull. Storages get the optional `flush()`, and `ProcedureServer.useStorage(name, storage, { drain, close })` flushes the old storage before the change. `createSyncedRegistry({ type: "hybrid", mode })` takes the mode, and the synced registry has `setMode()` and `getMode()`.
- c799cdd: `HybridStorage` cannot lose data (roadmap R2). A sync gets the ids of the remote items from the new `getEntries()` of a storage (the collection procedure `collections.<name>.entries`), or else from `keyOf`. A remote item without a key stops the sync with `MissingKeysError` before any change: before, such a list emptied the local cache. A write-through that the remote cannot take waits in the queue and throws `PendingWriteError`, and a timer sends the queue. A write that the remote refuses is undone in the local cache. A full queue refuses a write with `QueueFullError`: before, it dropped the oldest operation. A second try of a write replaces its queued operation. A write-through sends the older queued operations first. The reads wait for the first sync.
- 4ef0d44: The new entry `@procedures/store/indexeddb` has the stores of a browser (roadmap R45). `IndexedDbProgramStore` keeps programs in IndexedDB, and it follows the contract of the other program stores. `IndexedDbQueueStore` keeps the queue of a `HybridStorage` in IndexedDB (the open point of R28). `hasIndexedDb()` tells if the browser has IndexedDB, and the entry also exports `MemoryProgramStore` and `MemoryQueueStore` as fallbacks. The entry does not import the client or zod, and the package root does not import it.
  
  `HybridStorage` has the new option `local`: the storage of the local copy (the type `LocalCopyStorage`). The default is a new `InMemoryStorage`, as before. A durable local copy, for example `SqliteStorage` of `@procedures/sqlite`, keeps the items after a restart. Then a new storage in `local-only` mode reads the items of the last run (the open point "the local copy is not durable" of R28). `close()` now closes the local copy too. A local copy that cannot take the loaded queue makes the storage refuse each operation, as a queue store that cannot load does.
- fb30718: Typed durations (roadmap R11). This change breaks the API. Each public option that is a time takes a `Duration` of `@mark1russell7/quantity`, made with `ms()`, `seconds()`, `minutes()` or `hours()` of `@procedures/client`. A plain number is a type error, and at run time the option throws a `TypeError` that names it. This covers the timeouts and `resilience()`, the retry delays, the cache, the circuit breaker, the rate limit, the HTTP, WebSocket and mock transports, the WebSocket server heartbeat, `timeoutInterceptor({ limit })` (was `ms`), `hostPolicy({ timeout })` (was `timeoutMs`), the idempotency cache (`ttl`, was `ttlMs`), `ApiStorage`, `HybridStorage`, the synced registry and `connect()` of the peer. The per-call overrides in a context (`timeout`, `retry.delay`, `cache.ttl`) and the `route()` overrides (`timeout.overall`, was `timeout.ms`) take durations too. The wire and the inputs of procedures keep milliseconds.
  
  Migration: `createOverallTimeoutMiddleware({ overall: 5000 })` becomes `createOverallTimeoutMiddleware({ overall: seconds(5) })`.

### Patch Changes

- 43f7de5: Retry and the circuit breaker (roadmap R12). The retry middleware has a retry budget (`budget`, default: 0.2 of the calls and at least 10 retries a second), so a failing service gets a fraction more requests and not `maxRetries` times more. The delay has full jitter by default (`jitter: 1`: a random time from 0 to the backoff, before ±10 percent). A server that asks for a wait gets it: `retryAfterMs` of a thrown error becomes the `Retry-After` header and the `retry-after` metadata, and the retry waits at least that long. `maxAttempts` in a context counts the tries, as its name says (before, it counted the retries). The circuit breaker counts only the failures of availability (`isAvailabilityFailure`: UNAVAILABLE, TIMEOUT, a stopped server, a gateway error, network errors): an abort or a validation error no longer opens it. Its windows use a monotonic clock. `ApiStorage` asks a retry middleware of its client for one try, so the two loops cannot multiply.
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
  - @procedures/collections@0.3.0

## 0.2.3

### Patch Changes

- 15e48cf: Three fixes of the architecture review (2026-10-16). A `timeoutMs` that is not a finite number of zero or more asks for nothing: before, `NaN` removed the deadline. A procedure of `procedure.define` declares no effects of its own, so a read-only capability runs it and examines each nested call. `mcp.list-tools`, `mcp.serve`, `_discovery.announce`, `manifest.generate`, `server.create`, `procedure.export` and `lib.audit` read the registry of the call, not the global registry. `getProcedureInfos` and `watchProcedures` take a registry.
- Updated dependencies [15e48cf]
  - @procedures/client@0.2.3
  - @procedures/collections@0.2.3

## 0.2.2

### Patch Changes

- Updated dependencies [370b51a]
  - @procedures/client@0.2.2
  - @procedures/collections@0.2.2

## 0.2.1

### Patch Changes

- Updated dependencies [a9dc8c8]
  - @procedures/client@0.2.1
  - @procedures/collections@0.2.1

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
  - @procedures/collections@0.2.0

## 0.1.0

The first release on npm. The packages of the client monorepo have one version together.

- The program store: `ProgramStore`, `MemoryProgramStore`, `FileProgramStore`, `CollectionProgramStore`, `attachProgramStore()`.
- `procedure.store`, `load` and `sync` work on the program store. A stored program loads back as a runtime-defined procedure.
- The storage layer moved here from `@procedures/client`: `ApiStorage`, `HybridStorage`, the synced registry, the serialization, the dynamic handler loader and `procedure.register`.
