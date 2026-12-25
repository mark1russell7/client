---
"@procedures/shell": patch
---

Add the procedure `shell.estimate`, the call form of `estimateStarts`. The `hasOwner` rule of `@procedures/shell/leftovers` also gets the cgroup of the sweep, so a runner in a job of a queue ends the processes of its own job.
