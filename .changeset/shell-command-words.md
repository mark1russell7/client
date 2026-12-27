---
"@procedures/shell": patch
---

Add the procedure `shell.words`: the words of each call of one program in the text of a bash command. `@procedures/shell/estimate` gets its functions `programCalls` and `commandWords`. `maskQuotes` gives a text of the same length as the command, also for a comment. So an index of the masked text is an index of the command.
