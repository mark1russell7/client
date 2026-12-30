---
"@procedures/node": patch
"@procedures/restic": patch
"@procedures/tailscale": patch
---

The result tells how the program ended. `node.run` gives the field `signal`. The results of `restic` and `tailscale` have the fields of `CommandOutcome`, for example `timedOut` and `aborted`, and `success` is false for a stopped program, also when it exited with 0.
