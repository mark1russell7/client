# @procedures/workflow

[![npm](https://img.shields.io/npm/v/@procedures/workflow?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/workflow)

The operations of a workflow document as procedures. A person in a builder, a program and an agent edit a workflow with the same calls.

The logic is in [`@mark1russell7/workflow`](https://www.npmjs.com/package/@mark1russell7/workflow). This package makes one procedure from each entry of its table `OPERATIONS`.

## Install

```bash
pnpm add @procedures/workflow @procedures/client
```

A host registers the procedures with `createRegistry(workflowModule)`, or with `import "@procedures/workflow/register"` for the global registry. The package root and `./module` register nothing.

## Operations of the builder

A person in a builder and an agent have the same operations of this table. A host can have more operations of its own. The MCP tool of an operation has the name of its procedure. The function `builderOperations()` gives this list as data.

| A person in the builder | Procedure and MCP tool | Where it works |
| --- | --- | --- |
| makes a workflow | `workflow.create` | document |
| adds a job | `workflow.addJob` | document |
| edits a step | `workflow.set`, `workflow.addStep`, `workflow.addProcedureStep`, `workflow.moveStep`, `workflow.removeStep` | document |
| adds or removes an edge | `workflow.setNeed` | document |
| connects an output to an input | `workflow.outputChoices`, `workflow.takeOutput` | document |
| edits the name, the workspace, a start or a job | `workflow.setName`, `workflow.setWorkspace`, `workflow.addTrigger`, `workflow.renameJob`, `workflow.removeJob` | document |
| checks the workflow | `workflow.check` | document |
| sees the list of the workflows | `workflows.list` | store of the host |
| opens a workflow | `workflows.read` | store of the host |
| saves a workflow | `workflows.save` | store of the host |
| removes a workflow | `workflows.remove` | store of the host |
| runs a workflow | `workflows.run` | runner of the host |
| looks at a run | `workflows.readRun` | runner of the host |

A parity gate (`src/parity.host.test.ts`) compares the list with the procedures and with the tools of a real MCP server. It fails for each of these gaps:

- an operation with no procedure or no tool
- a procedure with no operation
- a tool with a different input schema than its procedure

The list of the store and runner operations is `HOST_OPERATIONS` of this package. A new action of a builder on its store or its runner needs an entry there.

## Procedures of a document

Each procedure `workflow.*` is pure. It takes a document, and it stores nothing.

| Procedure | Input | What it does |
| --- | --- | --- |
| `workflow.create` | `{}` | It gives a new workflow with a manual start and the job `main`. |
| `workflow.set` | `{ doc, at, value? }` | It sets the value at a JSON path, for example one input of a step. With no `value`, it removes the key or the item. |
| `workflow.setName` | `{ doc, name? }` | It sets the name of the workflow. With no `name`, it removes the name. |
| `workflow.setWorkspace` | `{ doc, workspace }` | It sets the workspace. |
| `workflow.addTrigger` | `{ doc, trigger }` | It adds a start. |
| `workflow.addJob` | `{ doc, base?, job? }` | It adds a job with a free id, which starts with `base`. The document `job` replaces the empty job. The answer gives the id in `created`. |
| `workflow.removeJob` | `{ doc, job }` | It removes a job. |
| `workflow.renameJob` | `{ doc, from, to }` | It gives a job a new id. |
| `workflow.setNeed` | `{ doc, job, need, on }` | It adds or removes an edge: the job `job` waits for the job `need`. |
| `workflow.addStep` | `{ doc, job, step, index? }` | It adds a step. |
| `workflow.addProcedureStep` | `{ doc, job, procedure }` | It adds a step with a call of a procedure of the catalog. |
| `workflow.moveStep` | `{ doc, job, from, to }` | It moves a step in its job. |
| `workflow.removeStep` | `{ doc, job, index }` | It removes a step. |
| `workflow.takeOutput` | `{ doc, at, label }` | It connects an input to the output of an earlier step or job. |
| `workflow.outputChoices` | `{ doc, at }` | It gives `{ choices }`: the values of other jobs that `takeOutput` can write at the path. Each `label` fits `takeOutput`. |
| `workflow.check` | `{ doc }` | It gives `{ ok, issues }`. Each issue has a level, a code, a JSON path and a message. |

An operation gives `{ ok: true, doc }`. An operation that cannot apply gives `{ ok: false, why }`, with the reason in `why`. This is an answer, not an error. An input that does not fit the schema is an error.

The input schema of an operation comes from the table. The table gives no description of a field, so the package adds one from `FIELD_DESCRIPTIONS`. A description of the table comes first. An MCP client shows each description to the model.

The dev-tools MCP server of `@procedures/mcp-dev-tools` gives each procedure `workflow.*` as a tool. Its parity test fails when an operation of the table has no tool.

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { workflowModule } from "@procedures/workflow";

const registry = createRegistry(workflowModule);
const call = async (name: string, input: unknown) => outputValue(await invokePath(["workflow", name], input, { registry }));

const { doc } = (await call("create", {})) as { doc: unknown };
const added = await call("addJob", { doc, base: "test" });
```

## Procedures of a host

The procedures `workflows.*` save and run workflows. They need the store and the runner of a host, so `workflowModule` does not have them.

| Procedure | Input | What it gives |
| --- | --- | --- |
| `workflows.list` | `{ workspace }` | `{ ok, workflows }`: the saved workflows without their documents. |
| `workflows.read` | `{ workspace, workflow }` | `{ ok, workflow }`: a saved workflow with its document. |
| `workflows.save` | `{ workspace, workflow, doc }` | `{ ok, workflow, created, issues }`. A draft with problems is saved, and `issues` lists the problems. |
| `workflows.remove` | `{ workspace, workflow }` | `{ ok, removed }`. |
| `workflows.run` | `{ workspace, workflow, inputs?, key?, wait? }` | `{ ok, run }`: the state of the run after its start. With `wait`, the answer comes at the end of the run. |
| `workflows.readRun` | `{ workspace, run, entries? }` | `{ ok, run }`: the status, the times and the outputs. With `entries`, it also gives each entry of the record. |

```ts
import { createRegistry } from "@procedures/client";
import { createWorkflowHostModule, workflowModule } from "@procedures/workflow";
import { endOf, workflowRunner } from "@mark1russell7/workflow-runner";

const runner = workflowRunner({ store: records, ...rest });
const host = createWorkflowHostModule({
  store: (workspace) => storeOf(workspace),
  runner,
  records,
  endOf,
  access: ({ access, workspace, principal }) => rightOf(principal, access, workspace),
});
const registry = createRegistry(workflowModule, host);
```

| Option | Default | What it is |
| --- | --- | --- |
| `store` | none | A function that gives the store of a workspace: `list`, `save` and `remove`, as the builder uses it. |
| `runner` | none | The runner: `runIdOf` and `start`. |
| `records` | none | The record store of the runner: `read`. |
| `endOf` | none | The function `endOf` of the runner. |
| `access` | none | The decision about the right of a caller, with its reason. |
| `catalog`, `check` | as below | The catalog and the options of the check of a save. |
| `now` | `Date.now` | The clock of the saves. |

- **Refusal:** a caller with no right gets `{ ok: false, code: "forbidden", why }`. This is an answer, not an error. The other codes are `not-found`, `invalid` and `conflict`.
- **Concurrent saves:** a save with the field `updated` of a read is safe. The answer is `conflict` when a different save came after that read. Two saves at the same instant can both pass, because the store has no atomic compare.
- **Bad records:** `workflows.list` gives the good workflows, and `skipped` names each record of the store that does not fit. To read or run such a record gives the refusal `invalid`.
- **Trigger:** the runner gets a trigger of the kind `call` with the workspace as its caller. The field `data.caller` has the id of the principal. The grant port of the runner decides about the workspace.
- **Lost connection:** a run belongs to the runner, not to the connection of its caller. The run goes on, and each caller with the read right reads its state.
- **Second call:** the same workflow with the same `key` gives the same run. This is true while the saved document does not change. An edit of the document between two calls gives a new run. The field `started` is `false` when the call gives an old run, and that run keeps its first inputs.
- **Wait:** `wait` keeps the call to the end of the run, and `waitMs` limits the wait. A run that stopped with its host has no end, so give `waitMs` when that can occur.
- **Stop of the host:** the procedures do not continue a run that stopped with its host. Start `recover` of the runner for that.

## The catalog

Some operations read the catalog of the procedures that a step can call. The default catalog is the registry of the call, with only the procedures that the host exposes to the caller. `createWorkflowModule` takes other settings:

| Option | Default | What it is |
| --- | --- | --- |
| `catalog` | the registry of the call | A catalog, or a function that gives the catalog of a call. |
| `operations` | `OPERATIONS` | The table of operations. Each entry is one procedure. |
| `check` | none | The options of `checkWorkflow`, for example the starts and the grants. |

A table cannot have an operation `create`, `outputChoices` or `check`, and an operation cannot have an input field `doc` or `op`.

## Telemetry

Each call has a span with the name of the procedure, in the scope `@procedures/workflow`. The histogram `procedures.workflow.duration` holds the duration of each call. Its count gives the rate, and its points with `error.type` give the errors. A failure also emits one log record in the trace.

A run that a call starts has one more span, `workflows.run.toEnd`, from its start to its end. It is in the trace of the call, and `procedures.workflow.run.status` has the status of the end. The histogram has no point for this span. A call of `workflows.run` with `wait` has the time of its wait in its point.

The attribute `procedures.workflow.outcome` is `ok`, `refused`, `problems` or `error`. No span, point or log record holds a value of the document.

## Speed gate and capacity laws

The folder `bench` holds a speed gate on workflows of 20 to 200 jobs, for `workflow.renameJob`, `workflow.takeOutput` and `workflow.check`.

- **Growth:** for 10 times more jobs, the time of a call grows less than 25 times. A linear cost grows 10 times or less.
- **Budget:** at 200 jobs, the median call takes 5 ms for `renameJob`, 10 ms for `takeOutput` and 20 ms for `check`, or less.
- **Capacity laws:** each procedure gets a law of the CPU time of one call over the count of jobs, with `@mark1russell7/capacity`.

`renameJob` reads no catalog, and its host has 500 procedures. A call that makes the catalog takes approximately 19 ms, so it is over the budget.

A run has 5 jobs or more. Start these commands in `packages/workflow`, after a build:

```bash
node --import tsx bench/speed-run.ts --job 1 --rounds 6 --out bench-out/job-1.json
node --import tsx bench/speed-gate.ts --jobs bench-out --laws laws-out
```

With `--eager`, `speed-run.ts` makes each operation read the catalog. The gate then blocks. A run outside CI writes no law file.
