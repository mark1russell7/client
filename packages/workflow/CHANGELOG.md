# @procedures/workflow

## 0.77.1

### Patch Changes

- 0626009: A host can now give an agent the operations of a workflow builder: list, read, save, remove, run and read a run. The host gives its ports to `createWorkflowHostModule`. No server of this release has these procedures by default.
  
  - `createWorkflowHostModule` gives the procedures `workflows.list`, `read`, `save`, `remove`, `run` and `readRun`. The host gives its store, its runner, its run records and its access decision.
  - A caller with no right gets an answer with the reason, not an error.
  - A save with the `updated` of the read gets the answer `conflict` when a different save came after it.
  - A run goes on when the caller loses its connection. A second call with the same `key` gives the same run.
  - `builderOperations` and `HOST_OPERATIONS` list the operations of the builder as data. A test compares the list with the procedures and with the tools of an MCP server.
  - The span `workflows.run.toEnd` covers a run from its start to its end, in the trace of the call.
  
  `workflowModule` and `@procedures/workflow/register` do not change.
- Updated dependencies [2405872]
- Updated dependencies [2bae9b2]
- Updated dependencies [6f47b3a]
- Updated dependencies [2bae9b2]
- Updated dependencies [7137c36]
- Updated dependencies [09dc759]
- Updated dependencies [3455b83]
- Updated dependencies [68695ef]
  - @procedures/client@0.77.1

## 0.77.0

### Patch Changes

- @procedures/client@0.77.0

## 0.76.6

### Patch Changes

- @procedures/client@0.76.6

## 0.76.5

### Patch Changes

- 5a84abf: The range of each package of this repository in `dependencies` is a caret range (`^`), and not one exact version. An app that installs two packages of this repository can then get one copy of a shared package.
  
  `lib.new` gives a new package the caret range too, and `lib.audit` tells the correct link for each kind of dependency.
  
  A replacement text comes from a function, so a value with a pattern such as `$&` stays as it is.
- Updated dependencies [d00f877]
  - @procedures/client@0.76.5

## 0.76.4

### Patch Changes

- Updated dependencies [4bf7336]
- Updated dependencies [4bf7336]
  - @procedures/client@0.76.4

## 0.76.3

### Patch Changes

- Updated dependencies [105a502]
  - @procedures/client@0.76.3

## 0.76.2

### Patch Changes

- @procedures/client@0.76.2

## 0.76.1

### Patch Changes

- @procedures/client@0.76.1

## 0.76.0

### Patch Changes

- Updated dependencies [410ed5c]
- Updated dependencies [b111fc9]
- Updated dependencies [b111fc9]
- Updated dependencies [75d75e7]
  - @procedures/client@0.76.0

## 0.75.1

### Patch Changes

- @procedures/client@0.75.1

## 0.75.0

### Patch Changes

- Updated dependencies [a631fca]
- Updated dependencies [7dae95b]
- Updated dependencies [7dae95b]
- Updated dependencies [a631fca]
- Updated dependencies [401947d]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
- Updated dependencies [ca69b03]
- Updated dependencies [a631fca]
- Updated dependencies [a631fca]
  - @procedures/client@0.75.0

## 0.74.1

### Patch Changes

- @procedures/client@0.74.1

## 0.74.0

### Patch Changes

- 333fc00: One home for the telemetry wrapper of a package of procedures.
  
  - The new entry `@procedures/client/observed` has `createProcedureTelemetry`, `errorTypeOf`, `OBSERVED_ATTRIBUTES` and `OBSERVED_DURATION_BUCKETS`. It gives a span, a duration point and a log record for each call.
  - The packages `apps`, `pages` and `workflow` each had a copy of `observed`. They now call the new entry. Their names, their metrics and their attributes stay the same.
  - A failed call of `pages` now has an exception event with the type of the error only. The event had the message and the stack of the error before. The status of a failed call of `apps` now has the type of the error as its message.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- f6887c1: The operations of the workflow builder are tools of the dev-tools MCP server.
  
  - `bundle-mcp` adds the module of `@procedures/workflow`, and `workflow` joins `mcpNamespaces`. The server gets these tools: `workflow.create`, one tool for each operation of the table `OPERATIONS`, and `workflow.check`.
  - Each workflow tool is read only: it gives a new document and stores nothing. Its catalog is the tool list of the call.
  - `@procedures/workflow` gives each input field a description. The new export `FIELD_DESCRIPTIONS` holds the texts for the fields of the core table.
  - The new parity test of `mcp-dev-tools` fails when an operation of the builder has no procedure, no tool or no pin in the snapshots.
  
  A patch: the rule for 0.x gives a PATCH for a new feature.
- f6887c1: `workflow.outputChoices` is a new procedure and a new tool of the dev-tools MCP server. It takes `{ doc, at }` and gives the values of other jobs that `workflow.takeOutput` can write at the path. Each choice has the `label` that `takeOutput` takes. The right `workflows.read` of `@procedures/apps` permits it, because it changes nothing.
- Updated dependencies [333fc00]
- Updated dependencies [20898a9]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [f6887c1]
- Updated dependencies [20898a9]
- Updated dependencies [4395c07]
- Updated dependencies [4395c07]
- Updated dependencies [20898a9]
- Updated dependencies [c8c697b]
- Updated dependencies [20898a9]
- Updated dependencies [613eae8]
- Updated dependencies [333fc00]
- Updated dependencies [018ab2b]
- Updated dependencies [9d401f4]
- Updated dependencies [37bdbf0]
- Updated dependencies [e3af251]
- Updated dependencies [9b66de8]
- Updated dependencies [d420311]
  - @procedures/client@0.74.0

## 0.73.0

### Patch Changes

- @procedures/client@0.73.0

## 0.72.0

### Patch Changes

- 020171d: The new package `@procedures/workflow` gives the operations of a workflow document as procedures. Each operation of the table `OPERATIONS` of `@mark1russell7/workflow` is one procedure, for example `workflow.addJob`, `workflow.set` and `workflow.setNeed`. `workflow.create` gives a new workflow, and `workflow.check` gives its problems. The table gives the description and the input schema of each operation, and the procedure calls `applyOperation`: there is no second copy of the logic. The catalog of a call is the registry of the call with the rule of the host for the exposed procedures, or a catalog that the host gives to `createWorkflowModule`. Each procedure gives a span, a point of the histogram `procedures.workflow.duration` and a log record for a failure. A patch, as the rule for 0.x gives for a new feature.
- Updated dependencies [52ceba6]
  - @procedures/client@0.72.0
