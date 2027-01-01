---
"@procedures/shell": patch
---

Each form of a command has the same start, the same telemetry and the same end, and a lock file tells more about its owner.

- An error that `spawn` throws is the result of the command, for example for a NUL character, an argument that is too long or no free file descriptor. Before, `streamCommand`, `execProgram` and `processes` threw it, or the process ended.
- An `input` stream that fails stops the program. The result has the new field `inputError`. Before, the call did not end.
- `streamCommand` has the option `highWaterLength`: the limit of the lines that wait for the reader, in characters. A limit that is less than 1 or `NaN` is refused.
- `spawnProgram`, `spawnProgramSync`, `execProgramSync` and `processes` give the program the trace context, and they make a span. Each command is a point of the new histogram `shell.command.duration`. The end of a program that the caller keeps is a log record.
- A child gets no `TRACESTATE` of another trace, also when the caller chose its `TRACEPARENT`.
- `waitFor` of `processes` tells the reason of a failed start.
- A host with two copies of this package, or with `signal-exit`, ends at SIGINT, SIGTERM and SIGHUP. Before, each handler waited for the other one, and the host did not end.
- `shell.which` reads the folders of `PATH` itself and starts no program. It also works on a host with no program `which`.
- The owner record of a lock has the start in ticks and the id of the boot on Linux. A change of the clock does not free the lock of a live owner.
- A removal of a lock that fails is tried again, and `releaseLock` tells it. A lock path that is a folder, a pipe or a long file gives an error with a code. Before, a pipe stopped the process.
- A lock path that is a link to no file gives the error `ERR_LOCK_NO_FILE` at once. A removal lock that is such a link goes after 10 seconds, as each old removal lock does. Before, each of them blocked the process for ever.
- New functions: `didNotStart`, `whichProgram`, `pathFolders` and `isProgram`.
- `programNotFound` reads the field `errorCode` of a result first.

These points are deprecated, and a later version changes each of them:

- A working folder that does not exist gives ENOENT, as a program that is not there. A later version gives the code `ERR_NO_WORKING_FOLDER`.
- `programNotFound` reads the text of a result that has no `errorCode`. A later version reads only the code.
- Each value of the `env` of a `CommandSpan` is a text. In a later version, a value can be undefined, which removes the variable of the host.
- The second argument of `shellWhich` has no effect. A later version does not have it.

PATCH: repairs and new optional exports, before 1.0.0.
