---
"@procedures/client": patch
"@procedures/browser": patch
"@procedures/git": patch
"@procedures/pdf": patch
"@procedures/powershell": patch
"@procedures/schedule": patch
"@procedures/schtasks": patch
"@procedures/tailscale": patch
---

The packages use the shared functions of `@procedures/shell` for the start of a program and for a lock file.

- schtasks and tailscale read the error code of a start, and not its text. An output with the same words is no failed start.
- PowerShell and pdf use `programNotFound` of `@procedures/shell/cli`. It reads the error code of a start first.
- The schedule store uses the lock of `@procedures/shell/lock`. It takes over at once the lock of a process that stopped. Before, it waited for the age of the lock. A change whose lock another process took gives the error `LOCKED` and does not write.
- The browser search uses only the absolute folders of `PATH`.
- The span of a git push or fetch has the code of the start error.
- `@procedures/client/observed` has the function `createDurationHistograms`.

One point is deprecated: each value of the `env` of a `NetworkGitCommand` is a text. In a later version, a value can be undefined, which removes the variable of the host.

PATCH: repairs and one new optional export, before 1.0.0.
