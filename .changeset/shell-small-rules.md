---
"@procedures/shell": minor
"@procedures/node": patch
---

Correct many small rules of the shell package. This is a MINOR step: some calls that worked before now fail or give another result.

These changes can need a change of a caller:

- `programCalls` and `readProgramCalls` also give a program that a wrapper starts: `sudo git`, `env git`, `xargs git`, `eval "git a"`, `sh -c 'git a'`. A guard sees more calls than before.
- An output limit that is `NaN` or negative is refused. The numbers of a lock policy have the same rule.
- `runMark` gives another mark at each call. A host that needs the mark two times keeps the first one.
- `createLineSplitter` and `streamCommand` refuse a `maxLineLength` that is less than 1 or `NaN`.
- `stopAll` counts only the processes that ended.
- The fake `shell.which` of `fakeShell` throws when the test gives no answers in the option `which`.
- A command text for `shell.parse`, `shell.estimate` and `shell.words` has a limit of 1 MiB (`MAX_COMMAND_TEXT`).

These changes are new:

- `withFileLock` renews its lock while the work runs, and it gives the work an `AbortSignal` that tells of a lost lock. The `signal` of the policy ends the wait.
- `new ProcessRegistry(options)` takes the count of the records, the grace, the drain and the clock.
- `shell.run` and `shell.stream` take `operation`, the name of the operation for the span. The runner of `defineCliTool` gives it.
- `runJson` of a CLI tool gives `dataError` when the `parse` function of the caller fails by itself. Before, the call failed.
- `parseNdjson` reads an output with one JSON document on each line.
- `shell.run`, `shell.exec` and `shell.stream` take `inheritEnv`. `shell.stream` also takes `stdin`.

`node.logs` removes each escape code that Node knows, not only the colors and the links.
