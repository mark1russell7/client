---
"@procedures/client": patch
"@procedures/shell": patch
"@procedures/pnpm": patch
"@procedures/vitest": patch
"@procedures/docker": patch
---

A procedure can declare the resource model of its job in `metadata.job`: the kind, the inputs that change its memory, and the package filter. `jobCallOf()` gives the typed call of an invocation from that model.

The new `jobLeaseInterceptor()` runs the commands of such a procedure under a lease of the host. `headroomLease()` gives the leases of headroom, which predicts the memory, waits for room and records the peak. A host with no interceptor runs each command as before.

The tools of `defineCliTool()` and `vitest.run` put the lease before their program. A command under a lease has the attribute `procedure.cli.leased`. The procedures `pnpm.install`, `pnpm.add`, `pnpm.remove`, `pnpm.update`, `vitest.run`, `vitest.coverage` and `docker.build` have a model.

A PATCH, as the rule for 0.x gives for a new feature.
