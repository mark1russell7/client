---
"@procedures/shell": patch
---

The new option `inheritEnv` of `runCommand`, `streamCommand` and `ProcessRegistry.start` sets the environment of a child. With `inheritEnv: false`, the child gets only the variables of `env`, and no variable of the host. The default `true` keeps the old behavior: `env` adds to the environment of the host. A gate that starts the code of others uses it, so the output of a run does not depend on the variables of the host. On Windows, libuv also copies the variables that each program needs.
