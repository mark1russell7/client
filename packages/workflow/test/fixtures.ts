/** The catalog, the document and one accepted call of each operation, for the tests of @procedures/workflow. */

import { applyOperations, catalogOfManifest, MANIFEST_FORMAT, newGeneralWorkflow, type Catalog, type Operation, type OperationId } from "@mark1russell7/workflow";

/** A manifest with two procedures: one gives a folder, and one takes a command. */
export const MANIFEST = {
  format: MANIFEST_FORMAT,
  procedures: [
    {
      path: ["git", "clone"],
      input: { type: "object", properties: { url: { type: "string" } }, required: ["url"] },
      output: { type: "object", properties: { folder: { type: "string" } } },
    },
    { path: ["shell", "exec"], input: { type: "object", properties: { command: { type: "string" } } } },
  ],
};

export const CATALOG: Catalog = catalogOfManifest(MANIFEST);

/** The JSON path of the steps of a job. */
export const stepsAt = (job: string): (string | number)[] => ["value", "jobs", job, "value", "steps"];

/** A document with the jobs `main` (one step) and `test` (two steps), with no need. */
export const DOC: unknown = (() => {
  const result = applyOperations(
    newGeneralWorkflow(CATALOG),
    [
      { op: "addJob", base: "test" },
      { op: "addProcedureStep", job: "test", procedure: "shell.exec" },
      { op: "addProcedureStep", job: "test", procedure: "git.clone" },
    ],
    { catalog: CATALOG },
  );
  if (!result.ok) throw new Error(result.why);
  return result.doc;
})();

/** One call of each operation that `DOC` accepts. An operation of the core with no call here is a type error. */
export const ACCEPTED: Readonly<Record<OperationId, Operation>> = {
  set: { op: "set", at: [...stepsAt("main"), 0, "value", "do", "value", "url"], value: "https://example.org/a.git" },
  setName: { op: "setName", name: "Nightly" },
  setWorkspace: { op: "setWorkspace", workspace: "team" },
  addTrigger: { op: "addTrigger", trigger: { type: ["trigger", "schedule"], value: { cron: "0 3 * * *" } } },
  addJob: { op: "addJob", base: "test" },
  removeJob: { op: "removeJob", job: "test" },
  renameJob: { op: "renameJob", from: "main", to: "fetch" },
  setNeed: { op: "setNeed", job: "test", need: "main", on: true },
  addStep: { op: "addStep", job: "main", step: { type: "step", value: { id: "first", do: { type: ["procedure", "shell", "exec"], value: {} } } }, index: 0 },
  addProcedureStep: { op: "addProcedureStep", job: "main", procedure: "shell.exec" },
  moveStep: { op: "moveStep", job: "test", from: 0, to: 1 },
  removeStep: { op: "removeStep", job: "test", index: 0 },
  takeOutput: { op: "takeOutput", at: [...stepsAt("test"), 0, "value", "do", "value", "command"], label: "needs.main.outputs.folder" },
};

/** One input of `workflow.outputChoices` on `DOC`: the path of the accepted call of `takeOutput`. */
export const CHOICES_AT: readonly (string | number)[] = [...stepsAt("test"), 0, "value", "do", "value", "command"];

/** The ids of the operations of the core, in the order of the calls of `ACCEPTED`. */
export const OPERATION_IDS: readonly OperationId[] = Object.keys(ACCEPTED) as OperationId[];
