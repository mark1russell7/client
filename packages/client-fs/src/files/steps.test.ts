/**
 * The runners of the steps (roadmap O52): an error of an operation goes back into the steps. A helper
 * that catches it goes on, and a helper with only a `finally` block cleans up before the caller gets the error.
 */

import { describe, expect, it } from "vitest";
import { perform, runAsync, runSync } from "./steps.js";

const REFUSED = new Error("refused");

/** The operation `refuse` fails. Each other operation gives its name in upper case. */
function does(op: string): string {
  if (op === "refuse") throw REFUSED;
  return op.toUpperCase();
}

/** These steps catch the error of the second operation and give the values that they got. */
function* caught(): Generator<string, string[], unknown> {
  const values = [yield* perform<string, string>("open")];
  try {
    values.push(yield* perform<string, string>("refuse"));
  } catch (error) {
    values.push((error as Error).message);
  }
  values.push(yield* perform<string, string>("close"));
  return values;
}

/** These steps do not catch the error. Their `finally` block does one more operation. */
function* cleaned(done: string[]): Generator<string, string, unknown> {
  try {
    return yield* perform<string, string>("refuse");
  } finally {
    done.push(yield* perform<string, string>("close"));
  }
}

const forms = [
  { form: "runSync", run: <T>(steps: Generator<string, T, unknown>): Promise<T> => new Promise((resolve) => resolve(runSync(steps, does))) },
  { form: "runAsync", run: <T>(steps: Generator<string, T, unknown>): Promise<T> => runAsync(steps, async (op) => does(op)) },
];

describe.each(forms)("$form", ({ run }) => {
  it("gives the error of an operation to the steps, and goes on after they catch it", async () => {
    expect(await run(caught())).toEqual(["OPEN", "refused", "CLOSE"]);
  });

  it("does the operations of a `finally` block, and then the caller gets the same error", async () => {
    const done: string[] = [];
    await expect(run(cleaned(done))).rejects.toBe(REFUSED);
    expect(done).toEqual(["CLOSE"]);
  });
});
