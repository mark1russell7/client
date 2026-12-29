/** The guard of the pipeline: an operation that only the core does gives an error, and no wrong text for the server. */

import type { QueryExpression } from "@mark1russell7/coeval/query";
import { describe, expect, it } from "vitest";
import { STORE_ROWS_TABLE } from "../contract/planner.js";
import type { DocumentPlan } from "../document/query.js";
import { pipelineOf } from "./query.js";

/** This function gives a plan with one number cell and one computed column `a`. */
const planWith = (value: QueryExpression): DocumentPlan => ({
  ok: true,
  container: "people",
  lists: [],
  cells: [{ reference: "doc.age", source: 0, holds: "value", field: "age", path: ["age"], type: "number" }],
  columns: [{ name: "a", type: "number" }],
  work: { query: { format: "query/1", from: { table: STORE_ROWS_TABLE }, compute: [{ as: "a", value }] }, fields: [], result: [["a", "a"]] },
});

const AGE = { column: `${STORE_ROWS_TABLE}.c0` };

describe("the pipeline of a plan", () => {
  it("has a step for a computed column that the server knows", () =>
    expect(pipelineOf(planWith({ op: "add", args: [AGE, { value: 1 }] })).at(-2)).toHaveProperty("$set.a"));

  it("refuses the operation bucket, because only the core does it", () =>
    expect(() => pipelineOf(planWith({ op: "bucket", args: [AGE, { value: 10 }] }))).toThrow(new TypeError("The server does not get the operation bucket.")));
});
