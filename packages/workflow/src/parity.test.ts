/**
 * The parity gate: each procedure of an operation gives the same result as `applyOperation` of `@mark1russell7/workflow`.
 * One test plants a wrong document in each operation, and the same comparison then finds the difference. A seeded
 * property compares the two over generated runs of operations.
 */

import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { applyOperation, getIn, OPERATIONS, outputChoices, setIn, type Operation, type OperationId, type OperationTable } from "@mark1russell7/workflow";
import { createRegistry, invokePath, outputValue, pathToKey, type ProcedureRegistry } from "@procedures/client";
import { ACCEPTED, CATALOG, DOC, OPERATION_IDS, stepsAt } from "../test/fixtures.js";
import { createWorkflowModule, createWorkflowProcedures } from "./module.js";

const registry = createRegistry(createWorkflowModule({ catalog: CATALOG }));

/** The results of one operation: from its procedure, and from `applyOperation`. */
interface Compared {
  readonly procedure: unknown;
  readonly direct: ReturnType<typeof applyOperation>;
  /** True when the two results have the same JSON text, also with the same order of the keys. */
  readonly same: boolean;
}

async function compare(host: ProcedureRegistry, doc: unknown, operation: Operation): Promise<Compared> {
  const { op, ...fields } = operation;
  const before = JSON.stringify(doc);
  const procedure = await outputValue(await invokePath(["workflow", op], { doc, ...fields }, { registry: host }));
  const direct = applyOperation(doc, operation, { catalog: CATALOG });
  expect(JSON.stringify(doc), `${op} keeps the document of the input`).toBe(before);
  return { procedure, direct, same: JSON.stringify(procedure) === JSON.stringify(direct) };
}

describe("the parity of the procedures and applyOperation", () => {
  it("has one procedure for each operation of the table, and the procedures create, outputChoices and check", () => {
    const keys = createWorkflowProcedures().map((procedure) => pathToKey(procedure.path));
    expect(keys).toEqual(["workflow.create", ...Object.keys(OPERATIONS).map((id) => `workflow.${id}`), "workflow.outputChoices", "workflow.check"]);
    expect([...OPERATION_IDS].sort()).toEqual(Object.keys(OPERATIONS).sort());
  });

  it.each(OPERATION_IDS)("gives the same document for %s", async (id) => {
    const { procedure, direct, same } = await compare(registry, DOC, ACCEPTED[id]);
    expect(direct.ok && JSON.stringify(direct.doc) !== JSON.stringify(DOC), `the call of ${id} changes the document`).toBe(true);
    expect(procedure).toEqual(direct);
    expect(same).toBe(true);
  });

  it.each(OPERATION_IDS)("finds the difference when the procedure of %s gives another document", async (id) => {
    const wrong: OperationTable = {
      ...OPERATIONS,
      [id]: {
        ...OPERATIONS[id],
        apply: (doc, input, context) => {
          const result = OPERATIONS[id].apply(doc, input, context);
          return result.ok ? { ...result, doc: setIn(result.doc, ["value", "planted"], true) } : result;
        },
      } satisfies OperationTable[string],
    };
    const host = createRegistry(createWorkflowModule({ catalog: CATALOG, operations: wrong }));
    expect((await compare(host, DOC, ACCEPTED[id])).same).toBe(false);
    for (const other of OPERATION_IDS) if (other !== id) expect((await compare(host, DOC, ACCEPTED[other])).same, other).toBe(true);
  });
});

/** The numbers and the values that one step of a run uses. `operationOf` makes the operation from them and the document. */
interface Draw {
  readonly op: OperationId;
  readonly a: number;
  readonly b: number;
  readonly on: boolean;
  readonly text: string;
  readonly json: fc.JsonValue;
}

const drawArb: fc.Arbitrary<Draw> = fc.record({
  op: fc.constantFrom(...OPERATION_IDS),
  a: fc.nat({ max: 11 }),
  b: fc.nat({ max: 11 }),
  on: fc.boolean(),
  text: fc.stringMatching(/^[a-z][a-z0-9-]{0,5}$/),
  json: fc.jsonValue({ maxDepth: 2 }),
});

const pick = <T>(items: readonly T[], at: number): T => items[at % items.length] as T;

/**
 * This function makes an operation that fits the input schema. The job `none`, the procedure `none.such` and a high
 * index give refusals. The job and the path come from the document, so most runs change it.
 */
function operationOf(doc: unknown, { op, a, b, on, text, json }: Draw): Operation {
  const jobs = [...Object.keys((getIn(doc, ["value", "jobs"]) ?? {}) as object), "none"];
  const job = pick(jobs, a);
  const steps = getIn(doc, stepsAt(job));
  const count = Array.isArray(steps) ? steps.length : 0;
  const step = { type: "step", value: { id: text, do: { type: ["procedure", "shell", "exec"], value: { command: json } } } };
  switch (op) {
    case "set":
      return on ? { op, at: [...stepsAt(job === "none" ? "main" : job), b % (count + 1), "value", "do", "value", text], value: json } : { op, at: ["value", "jobs", job, "value", text] };
    case "setName":
      return on ? { op, name: text } : { op };
    case "setWorkspace":
      return { op, workspace: text };
    case "addTrigger":
      return { op, trigger: { type: ["trigger", "manual"], value: { note: json } } };
    case "addJob":
      return { op, ...(on ? { base: text } : {}), ...(b % 3 === 0 ? { job: { type: "job", value: { steps: [step] } } } : {}) };
    case "removeJob":
      return { op, job };
    case "renameJob":
      return { op, from: job, to: on ? text : pick(jobs, b) };
    case "setNeed":
      return { op, job, need: pick(jobs, b), on };
    case "addStep":
      return { op, job, step, ...(on ? { index: b % (count + 2) } : {}) };
    case "addProcedureStep":
      return { op, job, procedure: pick(["git.clone", "shell.exec", "git.clone", "none.such"], b) };
    case "moveStep":
      return { op, job, from: b % (count + 1), to: (a + b) % (count + 1) };
    case "removeStep":
      return { op, job, index: b % (count + 1) };
    case "takeOutput": {
      const at = [...stepsAt(job), b % (count + 1), "value", "do", "value", "command"];
      const labels = outputChoices(doc, at, CATALOG).map((choice) => choice.label);
      return { op, at, label: pick([...labels, "needs.none.outputs.folder"], a) };
    }
  }
}

describe("the parity over generated runs", () => {
  it("gives the same result after each operation of a run (seeded property)", async () => {
    const accepted = new Set<string>();
    const refused = new Set<string>();
    await fc.assert(
      fc.asyncProperty(fc.array(drawArb, { minLength: 1, maxLength: 14 }), async (draws) => {
        let doc = DOC;
        for (const draw of draws) {
          const operation = operationOf(doc, draw);
          const { procedure, direct, same } = await compare(registry, doc, operation);
          expect(procedure).toEqual(direct);
          expect(same, operation.op).toBe(true);
          (direct.ok ? accepted : refused).add(operation.op);
          if (direct.ok) doc = direct.doc;
        }
      }),
      { seed: seedOf("workflow: the parity over generated runs"), numRuns: 200 },
    );
    // The runs reach each operation, and each operation that can refuse refuses one time at least
    expect([...accepted].sort()).toEqual([...OPERATION_IDS].sort());
    expect([...refused].sort()).toEqual(["addProcedureStep", "addStep", "moveStep", "removeJob", "removeStep", "renameJob", "setNeed", "takeOutput"]);
  });
});
