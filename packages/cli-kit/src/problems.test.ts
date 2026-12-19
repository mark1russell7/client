/**
 * The problems of a parse as records: a code, the flag, the field and the text.
 *
 * - The examples give one command line for each code, with its flag and its field.
 * - The property holds that `errors` is the list of the texts of `problems`, in the same order,
 *   for any command line. The seed comes from `rigor-generators`, so each run checks the same cases.
 * - `cli.parse` and a program of `createProcedureCli()` get the same records.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import * as z from "zod";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createProcedure, invokePath, outputSchema, outputValue, createRegistry, type AnyProcedure } from "@procedures/client";
import { PARSE_PROBLEM_CODES, parseCommandLine, parseLeadingGlobals, type ParseProblem } from "./args.js";
import { createProcedureCli, STANDARD_GLOBAL_FLAGS } from "./cli.js";
import type { CLIMeta } from "./fields.js";
import type { Print } from "./format.js";
import { cliKitModule } from "./module.js";
import type { CliParseOutput, CommandDescription } from "./types.js";

function procedure(path: string[], schema: z.ZodTypeAny, meta: CLIMeta): AnyProcedure {
  return createProcedure()
    .path(path)
    .input(schema)
    .output(outputSchema<unknown>())
    .meta(meta as Record<string, unknown>)
    .handler(async (input: unknown) => input)
    .build() as unknown as AnyProcedure;
}

const greet = procedure(
  ["greet"],
  z.object({ name: z.string(), count: z.number().optional(), loud: z.boolean().optional(), data: z.string().optional() }),
  { description: "Say hello", args: ["name"], shorts: { loud: "l", count: "c" } }
);
const commands = [greet];
const options = {
  name: "tool",
  globals: STANDARD_GLOBAL_FLAGS,
  readFile: (path: string): string => {
    throw new Error(`no file ${path}`);
  },
};

/** The problems of a command line, without the texts. */
function recordsOf(argv: string[]): Omit<ParseProblem, "message">[] {
  return parseCommandLine(argv, commands, options).problems.map(({ code, flag, field }) => ({ code, flag, field }));
}

describe("the problems of a parse", () => {
  it("gives a record for each code, with the flag and the field", () => {
    expect(parseLeadingGlobals(["--bogus", "greet"], options).problems.map(({ code, flag, field }) => ({ code, flag, field }))).toEqual([
      { code: "UNKNOWN_GLOBAL", flag: "--bogus", field: undefined },
    ]);
    expect(recordsOf(["greet", "ada", "--bogus"])).toEqual([{ code: "UNKNOWN_FLAG", flag: "--bogus", field: undefined }]);
    expect(recordsOf(["greet", "ada", "-lz"])).toEqual([{ code: "UNKNOWN_FLAG", flag: "-z", field: undefined }]);
    expect(recordsOf(["greet", "ada", "--count"])).toEqual([{ code: "NEEDS_VALUE", flag: "--count", field: "count" }]);
    expect(recordsOf(["greet", "ada", "--format"])).toEqual([{ code: "NEEDS_VALUE", flag: "--format", field: "format" }]);
    expect(recordsOf(["greet", "ada", "--no-loud=1"])).toEqual([{ code: "TAKES_NO_VALUE", flag: "--no-loud", field: "loud" }]);
    expect(recordsOf(["greet", "ada", "-c", "many"])).toEqual([{ code: "BAD_VALUE", flag: "-c", field: "count" }]);
    expect(recordsOf(["greet", "ada", "--json=maybe"])).toEqual([{ code: "BAD_VALUE", flag: "--json", field: "json" }]);
    expect(recordsOf(["greet", "ada", "--data", "@in.txt"])).toEqual([{ code: "FILE_NOT_READ", flag: "--data", field: "data" }]);
    expect(recordsOf(["greet", "@in.txt"])).toEqual([{ code: "FILE_NOT_READ", flag: undefined, field: "name" }]);
    expect(recordsOf(["greet", "ada", "--name", "bob"])).toEqual([{ code: "GIVEN_TWICE", flag: "--name", field: "name" }]);
    expect(recordsOf(["greet", "ada", "bob"])).toEqual([{ code: "EXTRA_ARGUMENTS", flag: undefined, field: undefined }]);
  });

  it("covers each code of the list", () => {
    const seen = new Set<string>();
    const lines = [
      ["--bogus"],
      ["greet", "ada", "--bogus"],
      ["greet", "ada", "--count"],
      ["greet", "ada", "--no-loud=1"],
      ["greet", "ada", "-c", "many"],
      ["greet", "ada", "--data", "@in.txt"],
      ["greet", "ada", "--name", "bob"],
      ["greet", "ada", "bob"],
    ];
    for (const argv of lines) {
      for (const problem of parseCommandLine(argv, commands, options).problems) seen.add(problem.code);
    }
    expect([...seen].sort()).toEqual([...PARSE_PROBLEM_CODES].sort());
  });

  it("keeps the texts of errors: errors is the list of the texts of the records", () => {
    const token = fc.oneof(
      fc.constantFrom("greet", "ada", "--count", "-c", "-l", "-lz", "--no-loud", "--no-loud=x", "--json", "--json=x", "--format", "--data", "@f", "--", "--bogus", "-x", "3", "many"),
      fc.string({ maxLength: 6 })
    );
    fc.assert(
      fc.property(fc.array(token, { maxLength: 8 }), (argv) => {
        const parsed = parseCommandLine(argv, commands, options);
        expect(parsed.errors).toEqual(parsed.problems.map((problem) => problem.message));
        for (const problem of parsed.problems) {
          expect(PARSE_PROBLEM_CODES).toContain(problem.code);
          if (problem.flag !== undefined) expect(problem.flag.startsWith("-")).toBe(true);
        }
      }),
      { seed: seedOf("cli-kit problems: errors are the texts of the records"), numRuns: 300 }
    );
  });
});

describe("cli.parse gives the records", () => {
  const description: CommandDescription = {
    path: ["greet"],
    input: { type: "object", properties: { name: { type: "string" }, count: { type: "number" } }, required: ["name"] },
    metadata: { args: ["name"] },
  };

  it("gives a record for each problem, with no undefined key", async () => {
    const registry = createRegistry(cliKitModule);
    const path = ["cli", "parse"];
    const raw = await invokePath<CliParseOutput>(path, { argv: ["greet", "ada", "--count=many", "--bogus", "bob"], commands: [description] }, { registry });
    const out = await outputValue(raw, path);
    expect(out.problems).toEqual([
      { code: "BAD_VALUE", flag: "--count", field: "count", message: out.errors[0] },
      { code: "UNKNOWN_FLAG", flag: "--bogus", message: out.errors[1] },
      { code: "EXTRA_ARGUMENTS", message: out.errors[2] },
    ]);
    expect(out.errors).toHaveLength(3);
  });
});

describe("a program gets the records", () => {
  it("calls onProblems with the records and the path, then prints the texts", async () => {
    const err: string[] = [];
    const print: Print = {
      info: () => {},
      success: () => {},
      warning: (m) => err.push(m),
      error: (m) => err.push(m),
      table: () => {},
      spin: (m) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text: m }),
    };
    const got: { problems: readonly ParseProblem[]; path: readonly string[] }[] = [];
    const program = createProcedureCli({
      name: "tool",
      procedures: commands,
      print,
      terminal: { stdinIsTTY: false, stdoutIsTTY: false, env: {} },
      onProblems: (problems, path) => got.push({ problems, path }),
    });
    expect(await program.run(["greet", "ada", "--count=many"])).toBe(1);
    expect(got).toHaveLength(1);
    expect(got[0]!.path).toEqual(["greet"]);
    expect(got[0]!.problems.map(({ code, flag, field }) => ({ code, flag, field }))).toEqual([
      { code: "BAD_VALUE", flag: "--count", field: "count" },
    ]);
    expect(err).toEqual([got[0]!.problems[0]!.message]);
  });

  it("does not call onProblems for a good command line", async () => {
    let calls = 0;
    const program = createProcedureCli({
      name: "tool",
      procedures: commands,
      print: { info: () => {}, success: () => {}, warning: () => {}, error: () => {}, table: () => {}, spin: (m) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text: m }) },
      terminal: { stdinIsTTY: false, stdoutIsTTY: false, env: {} },
      onProblems: () => {
        calls += 1;
      },
    });
    expect(await program.run(["greet", "ada"])).toBe(0);
    expect(calls).toBe(0);
  });
});
