/**
 * The read of a job log (`log-read.ts`): the option that `gh` 2.107 asks for, an older `gh`, and the two procedures that read a log.
 */

import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { fakeShell } from "@procedures/shell/testing";
import { describe, expect, it } from "vitest";
import { GH_ESCAPES, ghLogAnswer, ghLogAnswers, ghLogReader, ghLogText } from "./log-read.js";
import { ghModule } from "./module.js";

const REFUSED = `the response contains terminal escape sequences; pass ${GH_ESCAPES} to output it anyway`;
const LOG = ["api", "repos/o/r/actions/jobs/1/logs"];
const AGAIN = [...LOG, GH_ESCAPES];

/** A `gh` 2.107: it prints a log only with the option. */
function newGh(calls: string[][]): (args: readonly string[]) => string {
  return (args) => {
    calls.push([...args]);
    if (args.includes(GH_ESCAPES)) return "the log";
    throw new Error(`Command failed: gh api\n${REFUSED}`);
  };
}

describe("ghLogText and ghLogReader", () => {
  it("read a log again with the option when gh asks for it, and then use the option at once", async () => {
    const calls: string[][] = [];
    const read = ghLogText(newGh(calls));
    expect([read(LOG), read(LOG)]).toEqual(["the log", "the log"]);
    expect(calls).toEqual([LOG, AGAIN, AGAIN]);
    calls.length = 0;
    const later = ghLogReader(async (args) => newGh(calls)(args));
    expect([await later(LOG), await later(LOG)]).toEqual(["the log", "the log"]);
    expect(calls).toEqual([LOG, AGAIN, AGAIN]);
  });

  it("give an older gh no option, and give each other error to the caller", async () => {
    expect(ghLogText((args) => args.join(" "))(LOG)).toBe(LOG.join(" "));
    expect(await ghLogReader(async (args) => args.join(" "))(LOG)).toBe(LOG.join(" "));
    const gone = (): never => {
      throw new Error("HTTP 410");
    };
    expect(() => ghLogText(gone)(LOG)).toThrow("HTTP 410");
    await expect(ghLogReader(async () => gone())(LOG)).rejects.toThrow("HTTP 410");
  });
});

describe("ghLogAnswer", () => {
  it("asks one time with no option, and reads each next log with it, for a reader with a memory", async () => {
    const starts: (readonly string[])[] = [];
    const read = ghLogAnswers(async (args) => {
      starts.push(args);
      return args.includes(GH_ESCAPES) ? { code: 0, stdout: "the log", stderr: "" } : { code: 1, stdout: "", stderr: REFUSED };
    });
    expect([(await read(LOG)).stdout, (await read(LOG)).stdout]).toEqual(["the log", "the log"]);
    expect(starts).toEqual([LOG, [...LOG, GH_ESCAPES], [...LOG, GH_ESCAPES]]);
  });

  it("reads a log again with the option when gh asks for it", async () => {
    const calls: string[][] = [];
    const start = async (args: readonly string[]) => {
      calls.push([...args]);
      return args.includes(GH_ESCAPES) ? { code: 0, stdout: "the log", stderr: "" } : { code: 1, stdout: "", stderr: REFUSED };
    };
    expect(await ghLogAnswer(start, LOG)).toMatchObject({ code: 0, stdout: "the log" });
    expect(calls).toEqual([LOG, AGAIN]);
  });

  it("starts gh one time for a good answer and for each other fault", async () => {
    for (const answer of [{ code: 0, stdout: `a log that names ${GH_ESCAPES}`, stderr: "" }, { code: 1, stdout: "", stderr: "HTTP 410" }, { code: 1, stdout: "" }]) {
      let starts = 0;
      expect(await ghLogAnswer(async () => ((starts += 1), answer), LOG)).toBe(answer);
      expect(starts).toBe(1);
    }
  });
});

describe("the procedures that read a log", () => {
  const LINE = "2026-12-20T01:02:03.0000000Z \u001b[32m✓\u001b[39m src/a.test.ts (2 tests) 1500ms\n";
  /** A shell with a `gh` 2.107 and a run of two jobs. */
  function fake() {
    const shell = fakeShell((input) => {
      const args = input.args ?? [];
      if (!(args[1] ?? "").endsWith("/logs")) return { stdout: JSON.stringify([{ jobs: [1, 2].map((id) => ({ id, name: `job ${id}`, status: "completed", conclusion: "success" })) }]) };
      return args.includes(GH_ESCAPES) ? { stdout: LINE } : { exitCode: 1, stderr: REFUSED };
    });
    const registry = createRegistry(shell.module, ghModule);
    const call = async (path: string[], input: unknown) => outputValue(await invokePath(path, input, { registry }), path);
    return { call, options: () => shell.calls.map((each) => (each.args ?? []).includes(GH_ESCAPES)) };
  }

  it("gh.run.log gives the lines of a log with color codes", async () => {
    const f = fake();
    expect(await f.call(["gh", "run", "log"], { job: 1 })).toMatchObject({ job: 1, total: 1 });
    expect(f.options()).toEqual([false, true]);
  });

  it("gh.run.tests asks one time with no option, and reads each next log with it", async () => {
    const f = fake();
    expect(await f.call(["gh", "run", "tests"], { run: 9 })).toMatchObject({ jobs: [{ job: 1, read: true }, { job: 2, read: true }] });
    expect(f.options()).toEqual([false, false, true, true]);
  });
});
