---
"@procedures/cli-kit": patch
---

The command line, the questions, the help and the output give the correct result in more cases:

- A union of objects, a tuple, a `$ref` and a nullable field get their true type. A `bigint` and a date of zod do too, also in a list, a record, a tuple or a union, and in a list of a union. The word `null` gives null where the field takes null.
- A global flag can be between two words of a group. A short flag takes its value in the same word.
- A value keeps all its text after the first `=`. A file of `--data @<file>` can start with a byte order mark.
- A question comes again after a wrong answer, three times at most, and stops when the program stops. Quotes hold a value with a space.
- `--json` writes `null` for no result, and one line for each item of a stream. The help shows the values that a flag takes.
- A program closes the client that its `client` function made, after the call. It also closes a client that comes after the stop of the program.
- Hints, for example "Run 'tool greet --help' for the options.", go to the error output.
- `onProblems` also gets an unknown command, a wrong format, wrong data and an invalid input.
- New: `metadataProblems()` finds a wrong name in the CLI metadata of a procedure, and `cli.help` takes the global flags of the program.
- `mergeValue()` is deprecated, and it goes away in 0.79.0: the parse does not use it.
