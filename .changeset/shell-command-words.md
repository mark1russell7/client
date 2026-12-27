---
"@procedures/shell": patch
---

`@procedures/shell/estimate` gets `commandWords`, the words of one call of a bash command from its text. `maskQuotes` gives a text of the same length as the command, also for a comment. So an index of the masked text is an index of the command.
