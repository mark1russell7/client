# @procedures/kube

## 0.75.1

### Patch Changes

- @procedures/shell@0.75.1
  - @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- a631fca: A new package with `kubectl` and `kind` as typed procedures. `kube.nodes`, `pods`, `workloads`, `services` and `events` give the records of a cluster. `kube.get`, `apply`, `delete`, `wait`, `rollout`, `scale`, `logs`, `mark`, `cordon`, `drain` and `version` work with its objects. `kind.create`, `delete`, `clusters`, `load` and `version` work with a cluster in Docker.
  
  Each run goes through `defineCliTool` of `@procedures/shell`, with argv and no shell, so it has a span, a point of `procedure.cli.duration` and, for a failure, a log record. A patch: the rule for 0.x gives a PATCH for a new feature.
- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [05a2b6a]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0
  - @procedures/shell@0.75.0
