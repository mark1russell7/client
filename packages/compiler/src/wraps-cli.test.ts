/**
 * The tests of the argv of the bin `procedures-wraps`. A fake gate records the folder of each run, so the tests
 * need no TypeScript program.
 *
 * - The two forms `--package <folder>` and `--package=<folder>` give the same folder to the gate, also for a
 *   folder with spaces or "=".
 * - An unknown flag is an error with the exit code 2, and the gate does not start.
 * - A command with no `--package` tells that it checks the working folder.
 *
 * The seeds come from `rigor-generators`, so each run checks the same cases.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { checkRelationsAsync, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import type * as WrapFiles from "./exports/wrap-files.js";
import { WRAPS_USAGE, runWrapsCli, wrapsArgsOf } from "./wraps-cli.js";

/** The runs of each property. A run starts no process and reads no file, so 200 runs take less than a second. */
const RUNS = 200;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`compiler wraps-cli: ${name}`), numRuns: RUNS });

/** The working folder of each run. No folder of the arbitraries is equal to it. */
const CWD = "<the working folder>";

/** The output of one run: the exit code, the folders that the gate got, and the lines of out and err. */
interface Run {
  readonly code: number;
  readonly seen: readonly string[];
  readonly lines: readonly string[];
}

/** This function starts the bin with a fake gate that passes and records the folder of each run. */
async function run(args: readonly string[]): Promise<Run> {
  const seen: string[] = [];
  const lines: string[] = [];
  const gate = {
    checkWrap: (dir: string): string[] => {
      seen.push(dir);
      return [];
    },
    writeWrap: (dir: string) => {
      seen.push(dir);
      return { problems: [], removed: [], coverage: { procedures: 0, functions: 0 } };
    },
  };
  const code = await runWrapsCli(args, {
    cwd: CWD,
    load: () => Promise.resolve(gate as unknown as typeof WrapFiles),
    out: (text) => void lines.push(`out ${text}`),
    err: (text) => void lines.push(`err ${text}`),
  });
  return { code, seen, lines };
}

const command = fc.constantFrom("check" as const, "generate" as const);

/** Folder names with the texts that a parse of flags can misread: spaces, "=", "@", "-" and quotes. */
const edgeFolder = fc.constantFrom(
  "packages/foo",
  "my folder",
  " ",
  "=",
  "==",
  "a=b",
  "--package=x",
  "packages/a b=c",
  "C:\\work\\a b\\c=d",
  "@pkg",
  "@@pkg",
  "-",
  "-5",
  "--",
  "-x",
  "\"q\"",
  "x y=",
  "ü/ß=ç",
);
const folder = fc
  .oneof(edgeFolder, fc.string({ minLength: 1, maxLength: 12 }), fc.string({ unit: "grapheme", minLength: 1, maxLength: 6 }))
  .filter((name) => name !== CWD);

/**
 * A folder that the two-word form can carry: the next word is a value only when it is not a flag. A folder
 * that starts with "-" needs the form `--package=<folder>`.
 */
const splitFolder = folder.filter((name) => !name.startsWith("-") || /^-(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][-+]?\d+)?$/.test(name));

/** The argv of a command with the package folder, in one of the two forms. */
type Form = "split" | "joined";
interface Case {
  readonly command: "check" | "generate";
  readonly folder: string;
  readonly form: Form;
}
const argvOf = ({ command, folder, form }: Case): string[] =>
  form === "split" ? [command, "--package", folder] : [command, `--package=${folder}`];

describe("the flag --package of procedures-wraps", () => {
  it("gives the folder of each form to the gate, also with spaces and =", async () => {
    const cases = fc.oneof(
      fc.record({ command, folder: splitFolder, form: fc.constant<Form>("split") }),
      fc.record({ command, folder, form: fc.constant<Form>("joined") }),
    );
    await fc.assert(
      fc.asyncProperty(cases, async (test) => {
        const result = await run(argvOf(test));
        expect(result.seen).toEqual([test.folder]);
        expect(result.code).toBe(0);
        expect(result.lines.some((line) => line.includes("working folder"))).toBe(false);
      }),
      params("each form"),
    );
  });

  it("gives the same run for --package <folder> and --package=<folder>", async () => {
    await checkRelationsAsync<Case, Run>(
      (test) => run(argvOf(test)),
      [
        invariant<Case, Run, null>("the form --package=<folder>", {
          param: fc.constant(null),
          change: (test) => ({ ...test, form: "joined" }),
        }),
      ],
      fc.record({ command, folder: splitFolder, form: fc.constant<Form>("split") }),
      { parameters: params("same run") },
    );
  });

  it("refuses an unknown flag in each form with 2, and starts no gate", async () => {
    const name = fc.stringMatching(/^[a-z][a-z0-9-]{0,10}$/).filter((flag) => flag !== "package" && flag !== "help");
    const letter = fc.constantFrom(..."abcdefgijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ".split(""));
    const unknown = fc.oneof(
      name.map((flag) => [`--${flag}`]),
      fc.tuple(name, folder).map(([flag, value]) => [`--${flag}=${value}`]),
      fc.tuple(name, splitFolder).map(([flag, value]) => [`--${flag}`, value]),
      letter.map((flag) => [`-${flag}`]),
    );
    const flagCase = fc.record({
      command,
      unknown,
      package: fc.option(folder, { nil: undefined }),
      first: fc.boolean(),
    });
    await fc.assert(
      fc.asyncProperty(flagCase, async (test) => {
        const given = test.package === undefined ? [] : [`--package=${test.package}`];
        const flags = test.first ? [...test.unknown, ...given] : [...given, ...test.unknown];
        const result = await run([test.command, ...flags]);
        expect(result.code).toBe(2);
        expect(result.seen).toEqual([]);
        expect(result.lines.at(-1)).toBe(`err ${WRAPS_USAGE}\n`);
        expect(result.lines.some((line) => line.startsWith("err procedures-wraps: Unknown option"))).toBe(true);
      }),
      params("unknown flag"),
    );
  });

  it("tells that a command with no --package checks the working folder", async () => {
    for (const name of ["check", "generate"]) {
      const result = await run([name]);
      expect(result.code).toBe(0);
      expect(result.seen).toEqual([CWD]);
      expect(result.lines[0]).toBe(`out The package is the working folder ${CWD}, because the command has no --package.\n`);
    }
  });

  it("refuses an empty folder, a flag before the command, an extra argument and --package with no value", async () => {
    for (const [args, error] of [
      [["check", "--package="], "--package needs a folder"],
      [["--package=packages/foo", "check"], "Unknown option before the command: --package=packages/foo"],
      [["check", "packages/foo"], "Unexpected argument for procedures-wraps check: packages/foo"],
      [["check", "--package"], "--package needs a value"],
      [["check", "--package", "--package=x"], "--package needs a value"],
      [["publish"], "The command publish is not check or generate"],
    ] as const) {
      const result = await run(args);
      expect(result.code).toBe(2);
      expect(result.seen).toEqual([]);
      expect(result.lines).toContain(`err procedures-wraps: ${error}\n`);
      expect(result.lines.at(-1)).toBe(`err ${WRAPS_USAGE}\n`);
    }
  });

  it("gives the usage for --help after the command, and the last folder of a repeated --package", async () => {
    expect((await run(["check", "--help"])).lines).toEqual([`out ${WRAPS_USAGE}\n`]);
    expect((await run(["generate", "-h"])).code).toBe(0);
    expect((await run(["check", "--package", "a", "--package=b"])).seen).toEqual(["b"]);
    expect(wrapsArgsOf(["check", "--package=a=b c"], CWD)).toEqual({ kind: "run", command: "check", dir: "a=b c", fromCwd: false });
    expect(wrapsArgsOf([], CWD)).toEqual({ kind: "error", errors: [] });
  });
});
