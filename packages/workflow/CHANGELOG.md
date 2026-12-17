# @procedures/workflow

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- 020171d: The new package `@procedures/workflow` gives the operations of a workflow document as procedures. Each operation of the table `OPERATIONS` of `@mark1russell7/workflow` is one procedure, for example `workflow.addJob`, `workflow.set` and `workflow.setNeed`. `workflow.create` gives a new workflow, and `workflow.check` gives its problems. The table gives the description and the input schema of each operation, and the procedure calls `applyOperation`: there is no second copy of the logic. The catalog of a call is the registry of the call with the rule of the host for the exposed procedures, or a catalog that the host gives to `createWorkflowModule`. Each procedure gives a span, a point of the histogram `procedures.workflow.duration` and a log record for a failure. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
