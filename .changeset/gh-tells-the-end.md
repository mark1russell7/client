---
"@procedures/gh": patch
---

The error of a failed `gh` command has the field `end`, which tells how the command ended, for example `end.timedOut`. The retry of a read uses this field. Before, it compared the duration with the time limit.
