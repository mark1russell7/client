---
"@procedures/shell": minor
"@procedures/git": patch
---

The span of a command tells more about a failure, and it still has no list of the arguments.

- Its name is the program and its subcommand, for example `git push`. The subcommand comes from a closed list of each program.
- The status of a failed command has the first line of its error output, with the known secrets removed. The new option `secrets` of `runCommand` and `streamCommand` names more secrets.
- The new option `answerExitCodes` names the exit codes that are an answer. The span of such a command has no error. `shell.run`, `shell.exec` and `shell.stream` have the field too, and a tool of `defineCliTool()` gives it from its `answerExitCode`.
- The git commands of `@procedures/git` give their subcommand and their error output to the span. A conflict of `git merge-file` is an answer. The check of a shared checkout reads the command after `--config-env`, `--attr-source` and `--super-prefix`.

To move: a query that filters on the span name `git` finds no span now. Filter on the attribute `process.executable.name`, which stays the same. An object that you make as a `CommandSpan` needs the new method `stderr`.
