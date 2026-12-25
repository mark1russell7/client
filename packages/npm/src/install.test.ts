import { describe, expect, it } from "vitest";
import { IMPORT_AGAIN_LINE, IMPORT_COPY_ARG, installOrCopy, isImportRace, type ImportRun } from "./install.js";

const RACE = "ERR_PNPM_IMPORT  Concurrent package import did not settle: zod@4.1.2";

/** A pnpm that gives its results in sequence, and records the arguments of each start. */
function fakePnpm(...results: ImportRun[]): { readonly starts: (readonly string[])[]; start(args: readonly string[]): ImportRun } {
  const starts: (readonly string[])[] = [];
  return {
    starts,
    start(args) {
      starts.push(args);
      const result = results[starts.length - 1];
      if (result === undefined) throw new Error("an extra start");
      return result;
    },
  };
}

describe("the second start of an install", () => {
  it("starts one more time with the copy method, and keeps the output of the two starts", async () => {
    const pnpm = fakePnpm({ code: 1, out: RACE }, { code: 0, out: "Done" });
    expect(await installOrCopy(["install", "--offline"], (args) => pnpm.start(args))).toEqual({ code: 0, out: `${RACE}\n${IMPORT_AGAIN_LINE}\nDone` });
    expect(pnpm.starts).toEqual([["install", "--offline"], ["install", "--offline", IMPORT_COPY_ARG]]);
  });

  it("does not start a third time", async () => {
    const pnpm = fakePnpm({ code: 1, out: RACE }, { code: 7, out: RACE });
    expect((await installOrCopy(["install"], async (args) => pnpm.start(args))).code).toBe(7);
    expect(pnpm.starts).toHaveLength(2);
  });

  it.each([
    ["a pass", { code: 0, out: "Done" }],
    ["a pass that prints the text", { code: 0, out: RACE }],
    ["another failure", { code: 1, out: "ERR_PNPM_OUTDATED_LOCKFILE" }],
  ])("starts one time after %s", async (_name, run) => {
    const pnpm = fakePnpm(run);
    expect(await installOrCopy(["install"], (args) => pnpm.start(args))).toBe(run);
    expect(pnpm.starts).toHaveLength(1);
    expect(isImportRace(run)).toBe(false);
  });
});
