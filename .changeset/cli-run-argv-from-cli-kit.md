---
"@procedures/cli-run": patch
---

`cli.run` writes the argv of `mark` with `commandLineOf()` of `@procedures/cli-kit`, the home of command-line arguments.

- The argv is the same as before for each input. A snapshot and a property test compare it with the old mapping.
- A key of `args` that contains "=" is now a `CommandLineError` with the code `BAD_NAME`. Before, the argv `--a=b=1` gave the flag `a` the value `b=1`.
