---
"@procedures/fs": minor
---

Each file procedure can stop, and a slow call does not stop the calls of other folders.

- **Breaking:** `fs.read`, `fs.read.json`, `fs.hash` and the source of `fs.copy` refuse a pipe, a socket and a device at once. `fs.write` and the destination of a copy of one file refuse a pipe and a socket. The error has the code `ERR_FS_NOT_A_FILE`.
- **Breaking:** the wait of a call for its root has a limit of 60,000 milliseconds. At the limit, the call gives `TIMEOUT`. The new option `waitMs` of `createFsModule()`, `confineToRoot()` and `confineFsProcedures()` sets another limit.
- Each procedure ends at the abort of the signal of its call, with the code `ABORTED`. It starts no new operation after the abort.
- The hold covers one tree of folders. Calls of two different roots do not wait for each other.
- `fs.read`, `fs.read.json` and `fs.hash` hold the root only until the file is open.
- Two loaded copies of the package in one process share the hold of the roots, the keys of `withLock()` and the paths of `editFile()`.
- `@procedures/fs/root` has the new function `holdRoot()`. `holdRoots()` accepts the options `places`, `signal`, `waitMs` and `procedure`.
- Each wait for a root gives the span `root_hold.wait` and a measurement of `procedure.root_hold.wait.duration`.

Migration:

1. Read a pipe or a device with `node:fs`, not with `fs.read`.
2. A host whose confined calls work for more than one minute, for example a clone, gives a larger `waitMs`.
3. At the limit of the wait, a call changed nothing. Thus a client can start the same call again.
