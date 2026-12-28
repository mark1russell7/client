---
"@procedures/cli-kit": patch
"@procedures/client": patch
"@procedures/mark": patch
---

`@procedures/cli-kit` has the rules that a program with a hand-written parser needs. Each new option keeps the old behavior by default.

- `defaultCommand` names the command that starts when the command line names none. In a program with only that command, no word names a command, and `--help` shows the help of the command (`programHelp()`).
- `usageExitCode` of `createProcedureCli()` gives a wrong command line an exit code of its own, for example 2.
- `meta.aliases` gives more names to a flag, and `meta.separators` reads a list in one flag (`--only=a,b`). The description of a procedure and the manifest of `mark` keep the two keys.
- `checkValues` of `parseCommandLine()` gives a problem for a text that is not in the list of its enum.
- `path: false` of `commandLineOf()` leaves out the command path, for a program with a default command.
- The procedures `cli.parse`, `cli.help` and `cli.argv` have the same options.
