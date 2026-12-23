---
"@procedures/kube": patch
---

A new package with `kubectl` and `kind` as typed procedures. `kube.nodes`, `pods`, `workloads`, `services` and `events` give the records of a cluster. `kube.get`, `apply`, `delete`, `wait`, `rollout`, `scale`, `logs`, `mark`, `cordon`, `drain` and `version` work with its objects. `kind.create`, `delete`, `clusters`, `load` and `version` work with a cluster in Docker.

Each run goes through `defineCliTool` of `@procedures/shell`, with argv and no shell, so it has a span, a point of `procedure.cli.duration` and, for a failure, a log record. A patch: the rule for 0.x gives a PATCH for a new feature.
