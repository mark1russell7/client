/**
 * The cases of the speed gate and of the capacity laws: `<operation>-<jobs>`, for example `renameJob-200`. The workflow
 * is made-up. Its jobs are in chains of 5, so only the count of the jobs is different between two sizes.
 *
 * - `renameJob` is an edit that reads no catalog. Its host is a server with `REGISTRY_SIZE` procedures, and its catalog
 *   is the default: the registry of the call. A call that makes that catalog is many times slower.
 * - `takeOutput` and `check` read the catalog. Their host gives a small fixed catalog, so their time is the work on the
 *   workflow.
 */

import { applyOperations, newGeneralWorkflow, OPERATIONS as TABLE, type Operation, type OperationTable } from "@mark1russell7/workflow";
import { createRegistry, defineModule, defineProcedure, PURE_EFFECTS, type ProcedureRegistry } from "@procedures/client";
import * as z from "zod";
import { CATALOG, stepsAt } from "../test/fixtures.js";
import { createWorkflowModule } from "../src/module.js";

/** The counts of jobs. The first and the last one are 10 times apart. */
export const SIZES = [20, 50, 100, 200] as const;
/** The size of the budget. */
export const BUDGET_SIZE = 200;

/** The procedures of the gate and of the laws. */
export const OPERATIONS = ["renameJob", "takeOutput", "check"] as const;
export type BenchOperation = (typeof OPERATIONS)[number];

export const CASES: readonly string[] = OPERATIONS.flatMap((operation) => SIZES.map((jobs) => `${operation}-${jobs}`));

/** The count of the procedures in the registry of the server, without the procedures `workflow.*`. */
export const REGISTRY_SIZE = 500;

/** The count of the jobs of one chain of needs. */
const CHAIN = 5;

/** The longest time of one child, in milliseconds. A child over it in the first round skips its case, and the gate blocks. */
export const CHILD_LIMIT_MS = 60_000;

/** This function reads the operation and the count of jobs from the id of a case. */
export function parseCase(id: string): { readonly operation: BenchOperation; readonly jobs: number } {
  if (!CASES.includes(id)) throw new RangeError(`no case ${id}`);
  const [operation, jobs] = id.split("-");
  return { operation: operation as BenchOperation, jobs: Number(jobs) };
}

/** This function gives the workflow with `jobs` jobs. Each job calls two procedures, and waits for the job before it in its chain. */
export function benchWorkflow(jobs: number): unknown {
  const ids = ["main", ...Array.from({ length: jobs - 1 }, (_, index) => (index === 0 ? "job" : `job-${index + 1}`))];
  const operations: Operation[] = ids.slice(1).map(() => ({ op: "addJob", base: "job" }));
  for (const [index, job] of ids.entries()) {
    operations.push({ op: "addProcedureStep", job, procedure: "shell.exec" }, { op: "addProcedureStep", job, procedure: "git.clone" });
    if (index % CHAIN !== 0) operations.push({ op: "setNeed", job, need: ids[index - 1]!, on: true });
  }
  const result = applyOperations(newGeneralWorkflow(CATALOG), operations, { catalog: CATALOG });
  if (!result.ok) throw new Error(result.why);
  return result.doc;
}

/** This function gives the input of the call of a case on its workflow. */
export function benchInput(operation: BenchOperation, doc: unknown): Record<string, unknown> {
  switch (operation) {
    case "renameJob":
      return { doc, from: "main", to: "first" };
    case "takeOutput":
      // The first step of the second job takes the folder of the clone of the first job
      return { doc, at: [...stepsAt("job"), 0, "value", "do", "value", "command"], label: "needs.main.outputs.folder" };
    case "check":
      return { doc };
  }
}

/** This function gives the made-up procedures of the server. */
function serverProcedures(count: number) {
  const input = z.object({ name: z.string(), limit: z.number().optional() });
  return Array.from({ length: count }, (_, index) =>
    defineProcedure({ path: [`area${index % 20}`, `read${index}`], input, output: z.object({ text: z.string() }), metadata: { effects: PURE_EFFECTS }, handler: async () => ({ text: "" }) }),
  );
}

/** The table of the flip test: each operation reads the catalog, so the host makes the catalog for each call. */
const eagerTable: OperationTable = Object.fromEntries(
  Object.entries(TABLE).map(([id, spec]) => [
    id,
    {
      ...spec,
      apply: (doc: unknown, input: Readonly<Record<string, unknown>>, context: Parameters<typeof spec.apply>[2]) => {
        void context.catalog;
        return spec.apply(doc, input, context);
      },
    },
  ]),
);

/**
 * This function gives the registry of the host of a case.
 *
 * @param operation - The procedure of the case.
 * @param eager - The flip test: each operation reads the catalog, so the gain of the package is off.
 */
export function benchHost(operation: BenchOperation, eager = false): ProcedureRegistry {
  const table = eager ? { operations: eagerTable } : {};
  if (operation !== "renameJob") return createRegistry(createWorkflowModule({ catalog: CATALOG, ...table }));
  return createRegistry(defineModule("server", serverProcedures(REGISTRY_SIZE)), createWorkflowModule(table));
}
