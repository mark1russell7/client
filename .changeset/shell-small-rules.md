---
"@procedures/shell": minor
"@procedures/node": patch
---

Correct many small rules of the shell package. This is a MINOR step: some calls that worked before now fail or give another result.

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
