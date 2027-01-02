/**
 * `cli.run` writes the argv of `mark` with `commandLineOf()` of `@procedures/cli-kit`, the home of
 * command-line arguments. These tests hold the same argv as the hand-written mapping before it.
 *
 * - The snapshot holds the argv of each example input.
 * - The property compares the argv with the mapping before the change, for each generated input.
 *   The seed comes from `rigor-generators`, so each run checks the same cases.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { CommandLineError } from "@procedures/cli-kit";
import type { CliRunInput } from "../../types.js";
import { buildMarkArgs } from "./run.js";

type MarkInput = Pick<CliRunInput, "path" | "positional" | "args">;

/** The hand-written mapping of `cli.run` before it used `@procedures/cli-kit`: the reference. */
function before(input: MarkInput): string[] {
  const args: string[] = [...input.path];
  for (const [key, value] of Object.entries(input.args ?? {})) {
    if (value === undefined || value === null) continue;
    args.push(`--${key}=${typeof value === "string" ? value : JSON.stringify(value)}`);
  }
  if (input.positional && input.positional.length > 0) {
    args.push("--", ...input.positional.map(String));
  }
  return args;
}

/** The example inputs of the snapshot: the cases of `run.test.ts` and the edges of the mapping. */
const EXAMPLES: Record<string, MarkInput> = {
  "a value that starts with -": { path: ["fs", "exists"], args: { path: "-weird" } },
  "a false boolean": { path: ["git", "status"], args: { short: false, verbose: true } },
  "a number and positional arguments": { path: ["git", "log"], args: { count: 3 }, positional: ["-x", "y"] },
  "only the path": { path: ["lib", "scan"] },
  "a value that starts with @": { path: ["fs", "write"], args: { content: "@notes.txt" }, positional: ["@x"] },
  "an empty positional list": { path: ["lib", "new"], args: { name: "" }, positional: [] },
  "a camelCase key": { path: ["lib", "new"], args: { dryRun: true, max: -1.5 } },
};

describe("buildMarkArgs through commandLineOf", () => {
  it("gives the same argv as before for each example (snapshot)", () => {
    const argv = Object.fromEntries(Object.entries(EXAMPLES).map(([name, input]) => [name, buildMarkArgs(input)]));
    expect(argv).toMatchInlineSnapshot(`
      {
        "a camelCase key": [
          "lib",
          "new",
          "--dryRun=true",
          "--max=-1.5",
        ],
        "a false boolean": [
          "git",
          "status",
          "--short=false",
          "--verbose=true",
        ],
        "a number and positional arguments": [
          "git",
          "log",
          "--count=3",
          "--",
          "-x",
          "y",
        ],
        "a value that starts with -": [
          "fs",
          "exists",
          "--path=-weird",
        ],
        "a value that starts with @": [
          "fs",
          "write",
          "--content=@notes.txt",
          "--",
          "@x",
        ],
        "an empty positional list": [
          "lib",
          "new",
          "--name=",
        ],
        "only the path": [
          "lib",
          "scan",
        ],
      }
    `);
    for (const input of Object.values(EXAMPLES)) {
      expect(buildMarkArgs(input)).toEqual(before(input));
    }
  });

  it("gives the same argv as the mapping before, for each generated input", () => {
    const key = fc.string({ minLength: 1 }).filter((text) => !text.includes("="));
    const value = fc.oneof(fc.string(), fc.double({ noNaN: true, noDefaultInfinity: true }), fc.integer(), fc.boolean());
    const input = fc.record(
      {
        path: fc.array(fc.string({ minLength: 1 }), { minLength: 1, maxLength: 3 }),
        args: fc.dictionary(key, value, { maxKeys: 5 }),
        positional: fc.array(fc.string(), { maxLength: 4 }),
      },
      { requiredKeys: ["path"] }
    );
    fc.assert(
      fc.property(input, (generated) => {
        expect(buildMarkArgs(generated)).toEqual(before(generated));
      }),
      { seed: seedOf("cli-run argv: same as before"), numRuns: 300 }
    );
  });

  it("refuses a number that JSON writes as null, which the mapping before sent as another value", () => {
    for (const value of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(() => buildMarkArgs({ path: ["x"], args: { limit: value } })).toThrow(expect.objectContaining({ code: "NOT_EXACT", field: "limit" }));
    }
  });

  it("refuses a key that contains =, which the mapping before sent as a wrong flag", () => {
    expect(before({ path: ["x"], args: { "a=b": "1" } })).toEqual(["x", "--a=b=1"]);
    let error: unknown;
    try {
      buildMarkArgs({ path: ["x"], args: { "a=b": "1" } });
    } catch (caught) {
      error = caught;
    }
    expect(error).toBeInstanceOf(CommandLineError);
    expect((error as CommandLineError).code).toBe("BAD_NAME");
    expect((error as CommandLineError).field).toBe("a=b");
  });
});
