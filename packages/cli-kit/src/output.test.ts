/** The output of a result: JSON, tables, streams and failures. */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { fakeCli, procedure, recorder } from "../test/fakes.js";
import { failureOf } from "./failure.js";
import { formatOutput, OUTPUT_FORMATS, type OutputFormat } from "./format.js";
import { CommandMetaInputSchema } from "./types.js";

/** The texts that a result prints in a format. */
function printed(result: unknown, format: OutputFormat, compact = false): string[] {
  const { print, out, err } = recorder();
  formatOutput(print, result, format, { compact });
  return [...out, ...err];
}

describe("the JSON output", () => {
  it("writes null for no result, and nothing in the other formats", () => {
    expect([printed(null, "json"), printed(undefined, "json"), printed(undefined, "text"), printed(null, "table")]).toEqual([["null"], ["null"], [], []]);
  });

  it("writes a bigint as text", () => {
    expect(printed({ id: 9007199254740993n }, "json", true)).toEqual(['{"id":"9007199254740993"}']);
    expect(printed({ id: 1n }, "text")).toEqual(['{\n  "id": "1"\n}']);
  });

  it("tells that the command ran when its result has no JSON text", async () => {
    const loop: Record<string, unknown> = {};
    loop["self"] = loop;
    const client = { call: async () => loop };
    const { program, err } = fakeCli({ procedures: [procedure(["run"], z.object({}))], client });
    expect(await program.run(["run", "--json"])).toBe(1);
    expect(err[0]).toMatch(/^Error: The command ran, but its result has no JSON text: /);
  });

  it("writes each item of a stream as one line", async () => {
    const client = {
      async *stream() {
        yield { id: 1, tags: ["a"] };
        yield { id: 2 };
      },
    };
    const streams = [{ path: ["run"], streaming: true }, { path: ["run"], metadata: { output: "streaming" } }];
    for (const command of streams) {
      const { program, out } = fakeCli({ procedures: [command], client });
      expect(await program.run(["run", "--json"])).toBe(0);
      expect(out).toEqual(['{"id":1,"tags":["a"]}', '{"id":2}']);
    }
  });
});

describe("the table output", () => {
  it("has the columns of all rows, and nested values as JSON", () => {
    expect(printed([{ a: 1 }, { a: 2, b: { c: [1] } }, { b: null }], "table")).toEqual(['a|b\n1|\n2|{"c":[1]}\n|']);
  });

  it("keeps an item that is no object as a row with one cell", () => {
    expect(printed([{ a: 1 }, "total", 3], "table")).toEqual(["a\n1\ntotal\n3"]);
    expect(printed(["total", { a: 1 }], "table")).toEqual(["a\ntotal\n1"]);
    expect(printed({ headers: ["a", "b"], rows: [{ b: 2 }, ["x", { y: 1 }], "end"] }, "table")).toEqual(['a|b\n|2\nx|{"y":1}\nend']);
  });
});

describe("a failed result", () => {
  it("counts a command that a signal stopped", () => {
    expect(failureOf({ exitCode: null, signal: "SIGTERM" })).toBe("stopped by SIGTERM");
    expect([failureOf({ exitCode: null }), failureOf({ exitCode: 0, signal: null })]).toEqual([undefined, undefined]);
  });

  it("prints its text one time", async () => {
    const run = async (result: unknown, argv: string[] = []) => {
      const { program, out, err } = fakeCli({ procedures: [procedure(["run"], z.object({}), {}, () => result)] });
      return { code: await program.run(["run", ...argv]), out: out.length, err };
    };
    expect(await run({ success: false, message: "no slot" })).toEqual({ code: 1, out: 0, err: ["no slot", "tool run failed"] });
    // The JSON goes to stdout, so stderr still says why
    expect(await run({ success: false, message: "no slot" }, ["--json"])).toEqual({ code: 1, out: 1, err: ["tool run failed: no slot"] });
  });
});

it("has one list of the output formats", () => {
  for (const output of OUTPUT_FORMATS) expect(CommandMetaInputSchema.safeParse({ output }).success).toBe(true);
  expect(CommandMetaInputSchema.safeParse({ output: "xml" }).success).toBe(false);
});
