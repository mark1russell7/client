---
"@procedures/pnpm": patch
"@procedures/shell": patch
---

A failed pnpm command is never a success, and each answer has its data.

- `pnpm.outdated` no longer takes the JSON error document of pnpm 12 as a list of packages. The result is a failure, and `dataError` has the text of the error. The span and the log record of the command show the error too.
- `pnpm.pack` gives its `data` also when a script of the package writes text before the JSON.
- A success of `pnpm.list`, `pnpm.why`, `pnpm.outdated` and `pnpm.pack` with no JSON has a `dataError`.
- The option `answerExitCode` of `defineCliTool()` gets the standard output of the command as its third argument.

PATCH: repairs, a new optional field and a new argument of a callback, before 1.0.0.
