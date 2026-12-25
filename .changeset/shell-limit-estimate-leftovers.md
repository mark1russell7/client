---
"@procedures/shell": patch
---

`@procedures/shell/command` gets `OutputLimitError`, `withinLimit` and `readWithin`: an output that Node cut at its limit is an error that names the program. The new entry `@procedures/shell/estimate` estimates the process starts of a bash command from its text. The new entry `@procedures/shell/leftovers` ends the processes that a job left, by a mark in their environment, with a span for each sweep.
