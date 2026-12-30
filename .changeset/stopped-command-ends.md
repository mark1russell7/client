---
"@procedures/shell": minor
---

A command that is stopped ends in time, and its result tells how it ended.

**The end.** `runCommand`, `streamCommand` and `execProgram` have one shared end, `endCommand`. At a time limit, an abort or an output limit, the process group gets SIGTERM. After a grace, each process that is alive gets SIGKILL. Then the output pipes close, and the call settles. The option `killGraceMs` sets the grace (5 seconds by default). Before, a program that ignored SIGTERM held the call. On Windows, `taskkill /T /F` ends the tree at once, with no grace.

**The result.** The results of `runCommand`, `streamCommand`, `shell.run`, `shell.exec`, `shell.stream` and `defineCliTool` have the same fields: `signal`, `timedOut`, `timeLimitMs`, `aborted`, `truncated`, `stoppedAtLimit`, `error` and `errorCode`. A program that ended by itself has none of them. The new functions `answerCode`, `stopWords`, `endWords`, `outcomeOf` and `commandFailure` read them.

This is a MINOR version before 1.0.0, because these changes can break a caller:

- `output()` and `json()` of a CLI tool throw for a stopped command, also when it exited with 0. They also throw when `shell.run` cut the output at its limit. `CliToolError` has the cause in `end`. `success` is false for such a command. To accept the partial output, call `run()` and read its fields.
- `execProgram` fails for a program that a stop ended, also when it exited with 0. The field `code` is null at a time limit. The error has `timedOut`, `aborted` or `truncated`.
- `execProgram` starts its program in a process group of its own, so a stop reaches the programs that it started. A program that reads from the terminal needs `detached: false`.
- A tool does not ask `answerExitCode` for a stopped command. In your own code, replace a test of `exitCode === 1` with `answerCode(result) === 1`.
- A `timeout` of 0 is no limit in each form. A negative number and `NaN` start nothing and give an error. A limit of more than 24.8 days holds. Before, it stopped the program after 1 ms.
- At SIGINT, SIGTERM or SIGHUP, a host with no handler of its own gives each program that signal and 5 seconds. Before, each program got SIGKILL at once, and git left its lock file. The result of such a program has the `signal` and `success: false`, also when it exited with 0.
- In `fakeShell`, a result with `signal`, `timedOut`, `aborted` or `error` has `success: false`.

Also new:

- `execProgram` has a span as `runCommand` has. The span of a stopped command has the cause in `error.type`, with the new values `output_limit` and `output_error`, and the signal in `shell.command.signal`.
- `sweepRun` of `/leftovers` knows a process by its id and its start time. It ends a process whose parent ended in the meantime, and sends no signal to a new process with the same id.
