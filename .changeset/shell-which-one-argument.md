---
"@procedures/shell": minor
---

**Break:** `shellWhich` has one argument, the input. The second argument had no effect, because no process runs and nothing waits for a signal.

Migration: remove the second argument of each call of `shellWhich`. A call of the procedure `shell.which` does not change.

MINOR: a break, before 1.0.0.
