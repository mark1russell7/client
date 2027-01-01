---
"@procedures/fs": minor
---

**Break:** `fs.exists` gives `false` only when nothing is at the path. A path that the system does not let it examine gives the error of the system, for example `EACCES` or `ELOOP`. Before, each such error was the answer `false`.

Migration:

1. To keep the old answer, catch the error in the caller.
2. To read a file that can be missing, use `fs.read` with `allowMissing: true`.

MINOR: a break, before 1.0.0.
