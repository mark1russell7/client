import { describe, expect, it } from "vitest";
import { execProgram, execProgramSync, limitError, OutputLimitError, readWithin, spawnProgramSync, withinLimit } from "./index.js";

/** A program that writes `bytes` bytes, and then the word `fault`, which a caller must read. */
const writes = (bytes: number): string[] => ["-e", `process.stdout.write("x".repeat(${bytes}) + "fault")`];
const LIMIT = 4096;
// Node.js reads a pipe in chunks of 64 KiB, so an output of many chunks shows the cut.
const PAST = 1024 * 1024;

describe("the limit of an output that goes into one buffer", () => {
  it("names the program and the limit of a start that blocks", () => {
    const run = spawnProgramSync(process.execPath, writes(PAST), { maxBuffer: LIMIT, encoding: "utf8" });
    // The cut text has no fault in it, so a caller that reads it passes with a wrong result.
    expect(run.stdout).not.toContain("fault");
    expect(() => withinLimit(run, "the list", LIMIT)).toThrow("the output of the list passes the limit of 4096 bytes");
  });

  it("gives the result back when the output is under the limit", () => {
    const run = spawnProgramSync(process.execPath, writes(10), { maxBuffer: LIMIT, encoding: "utf8" });
    expect(withinLimit(run, "the list", LIMIT)).toBe(run);
    expect(run.stdout).toContain("fault");
  });

  it("names the program of a start that throws, and of a start that gives a promise", async () => {
    const options = { maxBuffer: LIMIT };
    expect(() => readWithin("the list", LIMIT, () => execProgramSync(process.execPath, writes(PAST), options))).toThrow(OutputLimitError);
    const failed = await readWithin("the list", LIMIT, () => execProgram(process.execPath, writes(PAST), options)).catch((error: unknown) => error);
    expect(failed).toBeInstanceOf(OutputLimitError);
    expect((failed as OutputLimitError).maxBuffer).toBe(LIMIT);
  });

  it("gives the value of a read, and keeps each other fault", async () => {
    const fault = Object.assign(new Error("no such file"), { code: "ENOENT" });
    expect(readWithin("x", LIMIT, () => 5)).toBe(5);
    await expect(readWithin("x", LIMIT, async () => 6)).resolves.toBe(6);
    expect(() => readWithin("x", LIMIT, () => { throw fault; })).toThrow(fault);
    await expect(readWithin("x", LIMIT, () => Promise.reject(fault))).rejects.toBe(fault);
    for (const none of [undefined, null, "ENOBUFS", fault]) expect(limitError(none, "x", LIMIT)).toBeUndefined();
  });
});
