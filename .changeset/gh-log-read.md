---
"@procedures/gh": patch
---

`gh.run.log` and `gh.run.tests` read a job log also with `gh` 2.107. That version refuses to print the color codes of a log.

- When `gh` asks for the option `--allow-escape-sequences`, the procedures read the log again with it.
- The new entry `@procedures/gh/log-read` gives this read to a program that starts `gh` itself: `ghLogText`, `ghLogReader` and `ghLogAnswer`.
