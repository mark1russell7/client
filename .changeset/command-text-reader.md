---
"@procedures/shell": patch
---

The readers of `@procedures/shell/estimate` have one tokenizer, and they count each program of a command text.

- The tokenizer knows quotes, also `$'...'` and `$"..."`, comments after an operator, arithmetic, here-strings, here-documents, `case`, `[[ ]]` and arrays. Two less-than signs in a quote, in a comment or in arithmetic start no here-document.
- A substitution in the body of a here-document counts, when the end word has no quotes. A name in quotes counts as a name: `"git" log` is a call of `git`.
- For a form that the tokenizer does not know, the readers hide no text after it. They count too many calls, not too few. The new field `exact` of `estimateStarts`, `shell.estimate` and `shell.words` is then `false`.
- A name that bash makes at run time, for example `$TOOL a`, reads as a call of each program that it can be.
- `maskHeredocs` keeps the length of the text and the line of the end word. The lines of a body are lines of spaces. Before, they were empty lines.
- A backslash in the name of a flag goes away, as in bash: `commandWords` gives `--force` for `\--force` and for `--fo\rce`. A guard that compares the flag missed it before.
- A redirection ends the word before it. `commandWords` gives `--force` and `>log` for `--force>log`. Before, they were one word.
- After a form that the tokenizer does not know, the words of a quote or a bracket come one more time at the end of the words of a call.
- New functions: `readCommandText` gives the two masks of a text with `exact`, and `readProgramCalls` gives the calls with `exact`.

PATCH: repairs and new optional exports, before 1.0.0.
