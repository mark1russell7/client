---
"@procedures/cli-kit": patch
"@procedures/mark": patch
---

The parse gives each problem as a record: a `code`, the `flag`, the `field` and the `message`.

- `parseCommandLine()` and `parseLeadingGlobals()` give `problems` next to `errors`. The `errors` list holds the messages of the same records, in the same order.
- `PARSE_PROBLEM_CODES` gives the codes: `UNKNOWN_GLOBAL`, `UNKNOWN_FLAG`, `NEEDS_VALUE`, `TAKES_NO_VALUE`, `BAD_VALUE`, `FILE_NOT_READ`, `GIVEN_TWICE` and `EXTRA_ARGUMENTS`.
- The output of `cli.parse` has `problems`. A problem without a flag or a field has no such key.
- The new option `onProblems` of `createProcedureCli()` gets the records before the program prints the messages.
- The `parseLeadingGlobals()` of `mark` gives the `problems` too.
