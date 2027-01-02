---
"@procedures/cli-kit": patch
---

The command line of a program reads three kinds of arguments correctly.

- A short flag with an attached value keeps the full value: `-ofile=a.txt` gives `file=a.txt`. Before, the text before the first `=` was lost. An empty value, `-o=`, gives the empty text, as `--out=` does.
- A command with no field refuses an unknown flag. Before, it ignored the flag. A schema with no list of fields, for example `z.any()`, gets each flag as before.
- A field that takes one text or a list gets a list for a repeated flag. Before, it kept only the last value. A JSON array in one flag also gives the list.
- The type `CommandLike` has the new optional field `inputSchema`. It tells a command with no field from a schema with no list of fields.

PATCH: a repair with a new optional field, before 1.0.0.
