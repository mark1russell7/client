// The next steps of an app: the gaps of the app first, then a saved workflow, then two general steps.
import { describe, expect, it } from "vitest";
import { MAX_NEXT_STEPS, nextSteps, type NextStepsApp } from "./next-steps.js";

const table = (name: string, time?: string): NextStepsApp["shapes"][number] => ({ name, kind: "table", version: 1, stored: true, fields: time === undefined ? [] : [{ name: time, type: "time" }] });
const app = (parts: Partial<NextStepsApp> = {}): NextStepsApp => ({
  shapes: [table("parts")],
  operations: [{ name: "parts.list", reads: ["parts"] }],
  access: { roles: [{ name: "owner" }, { name: "reader" }], grants: [{ role: "owner", operations: ["*"] }, { role: "reader", operations: ["parts.list"] }] },
  ...parts,
});
const titles = (...input: Parameters<typeof nextSteps>): string[] => nextSteps(...input).map((step) => step.title);

describe("the next steps of an app", () => {
  it("start with the first table when the app keeps no table", () => {
    expect(titles(app({ shapes: [{ name: "input", kind: "record", version: 1 }] }))).toEqual(["Add the first table", "Add a role that only reads"]);
  });

  it("give two general steps to an app with no gap, with a full ask in each text", () => {
    expect(nextSteps(app())).toEqual([
      { title: "Add a field to parts", text: 'Add a field to the table "parts" for a short note.' },
      { title: "Add one more view", text: 'Add a view that counts the rows of the table "parts" in groups.' },
    ]);
  });

  it("put the gaps first: a table with no view, a date with no order and no role that only reads", () => {
    const gaps = app({ shapes: [table("parts", "due"), table("orders")], access: { roles: [{ name: "owner" }], grants: [{ role: "owner", operations: ["*"] }] } });
    expect(titles(gaps)).toEqual(["Add a view of orders", "Show parts by due", "Add a role that only reads"]);
    expect(titles({ ...gaps, operations: [{ name: "parts.by-due", reads: ["parts"] }, { name: "orders.list", reads: ["orders"] }] })[0]).toBe("Add a role that only reads");
  });

  it("offer the first saved workflow that the app does not use", () => {
    const workflows = [{ operation: "parts.list", title: "List" }, { operation: "parts.weekly", title: "Weekly order" }];
    expect(nextSteps(app(), workflows)[0]).toEqual({ title: "Use the workflow Weekly order", text: 'Add the saved workflow "parts.weekly" to the app.' });
    expect(titles(app(), workflows.slice(0, 1))).toEqual(titles(app()));
  });

  it("are no more than the limit", () => {
    expect(nextSteps(app({ shapes: Array.from({ length: 9 }, (_, index) => table(`t${index}`)) }))).toHaveLength(MAX_NEXT_STEPS);
  });
});
