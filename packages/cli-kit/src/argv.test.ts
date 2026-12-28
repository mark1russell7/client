/**
 * The tests of `commandLineOf()`, the inverse of `parseCommandLine()`.
 *
 * The property tests hold the law of the pair: the parse of the command line of an input gives
 * the same input. The examples hold the form of the argv: the path, the flags, then `--` and the
 * arguments. The seeds come from `rigor-generators`, so each run checks the same cases.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import * as z from "zod";
import { seedOf } from "@mark1russell7/rigor-generators";
import { checkRelations, invariant } from "@mark1russell7/rigor-testkit/metamorphic";
import { createProcedure, outputSchema, type AnyProcedure } from "@procedures/client";
import { parseCommandLine } from "./args.js";
import { CommandLineError, commandLineOf, type CommandLineOptions } from "./argv.js";
import { STANDARD_GLOBAL_FLAGS } from "./cli.js";
import type { CLIMeta, CommandLike } from "./fields.js";

const RUNS = Number(process.env["FC_RUNS"] ?? 300);

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`cli-kit argv: ${name}`), numRuns: RUNS });

function procedure(path: string[], schema: z.ZodTypeAny, meta: CLIMeta): AnyProcedure {
  return createProcedure()
    .path(path)
    .input(schema)
    .output(outputSchema<unknown>())
    .meta(meta as Record<string, unknown>)
    .handler(async (input: unknown) => input)
    .build() as unknown as AnyProcedure;
}

/** A command with a field of each kind that the command line converts. */
const command = procedure(
  ["t", "run"],
  z.object({
    name: z.string(),
    rest: z.array(z.string()).optional(),
    count: z.number().optional(),
    flag: z.boolean().optional(),
    dryRun: z.boolean().optional(),
    title: z.string().optional(),
    mode: z.enum(["fast", "slow"]).optional(),
    tags: z.array(z.string()).optional(),
    ids: z.array(z.number()).optional(),
    env: z.record(z.string(), z.string()).optional(),
    point: z.object({ x: z.number(), label: z.string() }).optional(),
    extra: z.unknown().optional(),
  }),
  { args: ["name", "rest"], shorts: { flag: "x" } },
);

/** A file reader that fails: an argv that names a file by mistake fails the parse. */
const noFile = (path: string): string => {
  throw new Error(`no file ${path}`);
};

/** This function gives the parse of an argv over the one command. */
function parse(argv: readonly string[], readsFiles: boolean, target: CommandLike = command) {
  return parseCommandLine(argv, [target], { name: "t", globals: STANDARD_GLOBAL_FLAGS, readFile: readsFiles ? noFile : undefined });
}

/** The JSON form of a value: the input of a procedure is JSON. */
const asJson = (value: unknown): unknown => JSON.parse(JSON.stringify(value)) as unknown;

/** Texts that the rules of the command line treat in a special way. */
const edgeText = fc.constantFrom("", "-", "--", "-x", "--flag", "-5", "@", "@a", "@@b", "true", "false", "123", "1e3", " 5", "[1]", "[", "{}", "{", "a=b", "null", "\"q\"");
const text = fc.oneof(edgeText, fc.string({ maxLength: 8 }), fc.string({ unit: "grapheme", maxLength: 6 }));
const number = fc.oneof(
  fc.integer(),
  fc.double({ noNaN: true, noDefaultInfinity: true }),
  fc.constantFrom(-0, 2 ** 53, 2 ** 60, -(2 ** 70), 1e21, 5e-324),
);
const key = text.filter((name) => name !== "__proto__");

/** A random input of the command. */
const input = fc.record(
  {
    name: text,
    rest: fc.array(text, { maxLength: 3 }),
    count: number,
    flag: fc.boolean(),
    dryRun: fc.boolean(),
    title: text,
    mode: fc.constantFrom("fast", "slow"),
    tags: fc.array(text, { maxLength: 3 }),
    ids: fc.array(number, { maxLength: 3 }),
    env: fc.dictionary(key, text, { maxKeys: 3 }),
    point: fc.record({ x: number, label: text }),
    extra: fc.jsonValue({ maxDepth: 2 }),
  },
  { requiredKeys: ["name"] },
);

type Input = typeof input extends fc.Arbitrary<infer T> ? T : never;

const options = fc.record({ readsFiles: fc.boolean(), positional: fc.boolean() });

describe("the parse of the command line of an input gives the input", () => {
  it("holds for each field kind, each text and each option", () => {
    fc.assert(
      fc.property(input, options, (value, opts) => {
        const argv = commandLineOf(command, value, opts);
        const parsed = parse(argv, opts.readsFiles);
        expect(parsed.errors).toEqual([]);
        expect(parsed.path).toEqual(["t", "run"]);
        expect(asJson(parsed.input)).toEqual(asJson(value));
        // The schema of the command accepts the parse, as it accepts the input
        expect(asJson((command.input as z.ZodTypeAny).parse(parsed.input))).toEqual(asJson(value));
      }),
      params("round trip"),
    );
  });

  // Three tests share the runs: one test of all the runs took 0.3 to 1.5 s in CI, and one time it passed the limit of 5 s
  it.each([1, 2, 3])("gives the same input for each order of the fields and each form of the arguments, part %i", (part) => {
    type Case = { value: Input; opts: CommandLineOptions };
    const parsedInput = ({ value, opts }: Case): unknown => asJson(parse(commandLineOf(command, value, opts), opts.readsFiles ?? true).input);
    checkRelations<Case, unknown>(
      parsedInput,
      [
        invariant<Case, unknown, null>("the fields in the opposite order", {
          param: fc.constant(null),
          change: ({ value, opts }) => ({ value: Object.fromEntries(Object.entries(value).reverse()) as Input, opts }),
        }),
        invariant<Case, unknown, boolean>("the positional fields as flags or as arguments", {
          param: fc.boolean(),
          change: ({ value, opts }, positional) => ({ value, opts: { ...opts, positional } }),
        }),
      ],
      fc.record({ value: input, opts: options }),
      { parameters: { ...params<Case>(`relations ${part}`), numRuns: Math.ceil(RUNS / 3) } },
    );
  });

  it("keeps each value in the word of its flag, so a text that starts with - stays a value", () => {
    fc.assert(
      fc.property(input, options, (value, opts) => {
        const argv = commandLineOf(command, value, opts);
        const end = argv.indexOf("--");
        const flags = end === -1 ? argv.slice(2) : argv.slice(2, end);
        // Each flag holds its value in the same word, so no value is a separate word
        for (const word of flags) expect(word.startsWith("--")).toBe(true);
      }),
      params("flag words"),
    );
  });
});

describe("the form of the command line", () => {
  const libNew = procedure(
    ["lib", "new"],
    z.object({ name: z.string(), preset: z.string().optional(), dryRun: z.boolean().optional(), files: z.array(z.string()).optional() }),
    { args: ["name", "files"] },
  );

  it("gives the path, the flags with kebab-case names, then -- and the arguments", () => {
    expect(commandLineOf(libNew, { name: "my-package", preset: "lib", dryRun: true })).toEqual(["lib", "new", "--preset=lib", "--dry-run", "--", "my-package"]);
  });

  it("gives false as --name=false and keeps a text that starts with - in the flag word", () => {
    expect(commandLineOf(libNew, { name: "-n", preset: "-p", dryRun: false })).toEqual(["lib", "new", "--preset=-p", "--dry-run=false", "--", "-n"]);
  });

  it("gives one argument for each item of a last array field, and an empty array as a flag", () => {
    expect(commandLineOf(libNew, { name: "x", files: ["a", "b"] })).toEqual(["lib", "new", "--", "x", "a", "b"]);
    expect(commandLineOf(libNew, { name: "x", files: [] })).toEqual(["lib", "new", "--files=[]", "--", "x"]);
  });

  it("gives each field as a flag when positional is false", () => {
    expect(commandLineOf(libNew, { name: "x", files: ["a"] }, { positional: false })).toEqual(["lib", "new", "--name=x", "--files=[\"a\"]"]);
  });

  it("gives a field after a missing positional field as a flag", () => {
    expect(commandLineOf(libNew, { files: ["a"] })).toEqual(["lib", "new", "--files=[\"a\"]"]);
  });

  it("doubles a leading @ only for a program that reads files", () => {
    expect(commandLineOf(libNew, { name: "@x", preset: "@y" })).toEqual(["lib", "new", "--preset=@@y", "--", "@@x"]);
    expect(commandLineOf(libNew, { name: "@x", preset: "@y" }, { readsFiles: false })).toEqual(["lib", "new", "--preset=@y", "--", "@x"]);
    expect(commandLineOf(libNew, { name: "@" })).toEqual(["lib", "new", "--", "@"]);
  });

  it("gives a text that looks like JSON as JSON in a field of any type", () => {
    const loose = procedure(["t", "any"], z.object({ value: z.unknown() }), {});
    expect(commandLineOf(loose, { value: "123" })).toEqual(["t", "any", "--value=\"123\""]);
    expect(commandLineOf(loose, { value: "abc" })).toEqual(["t", "any", "--value=abc"]);
    expect(commandLineOf(loose, { value: { a: 1 } })).toEqual(["t", "any", "--value={\"a\":1}"]);
  });

  it("uses the name of the field when its kebab-case name is the name of another field", () => {
    const twins = procedure(["t", "twins"], z.object({ "a-b": z.string().optional(), aB: z.string().optional() }), {});
    const argv = commandLineOf(twins, { aB: "1" });
    expect(parse(argv, true, twins).input).toEqual({ aB: "1" });
  });

  it("adds the extra arguments after the positional fields", () => {
    expect(commandLineOf(libNew, { name: "x" }, { extraArguments: ["-y", "@z"] })).toEqual(["lib", "new", "--", "x", "-y", "@@z"]);
  });
});

describe("a command without fields", () => {
  const untyped: CommandLike = { path: ["lib", "new"] };

  it("gives each key as it is, a string as it is and any other value as JSON", () => {
    const argv = commandLineOf(untyped, { dryRun: true, count: 2, files: ["a", "b"], env: { A: "1" }, name: "x", skipped: null, gone: undefined }, { readsFiles: false });
    expect(argv).toEqual(["lib", "new", "--dryRun=true", "--count=2", "--files=[\"a\",\"b\"]", "--env={\"A\":\"1\"}", "--name=x"]);
  });

  it("adds the extra arguments after --, as they are", () => {
    expect(commandLineOf(untyped, {}, { readsFiles: false, extraArguments: ["my-package", "-x"] })).toEqual(["lib", "new", "--", "my-package", "-x"]);
  });
});

describe("an input that has no command line", () => {
  const typed = procedure(["t", "typed"], z.object({ id: z.union([z.string(), z.number()]).optional(), name: z.string().optional(), size: z.number().optional() }), {});

  /** This function gives the error of a call, or fails the test. */
  const errorOf = (call: () => unknown): CommandLineError => {
    try {
      call();
    } catch (error) {
      expect(error).toBeInstanceOf(CommandLineError);
      return error as CommandLineError;
    }
    throw new Error("No error");
  };

  it("is an UNKNOWN_FIELD error for a field that the command does not declare", () => {
    const error = errorOf(() => commandLineOf(typed, { other: 1 }));
    expect([error.code, error.field]).toEqual(["UNKNOWN_FIELD", "other"]);
  });

  it("is a NOT_EXACT error for a value that the parse gives back as another value", () => {
    // A union with a string member keeps the text: the number 5 comes back as the text "5"
    const error = errorOf(() => commandLineOf(typed, { id: 5 }));
    expect([error.code, error.field]).toEqual(["NOT_EXACT", "id"]);
    expect(errorOf(() => commandLineOf(typed, { size: Number.POSITIVE_INFINITY })).code).toBe("NOT_EXACT");
    expect(errorOf(() => commandLineOf(typed, { name: null })).code).toBe("NOT_EXACT");
  });

  it("is a BAD_NAME error for a name with =", () => {
    const odd = procedure(["t", "odd"], z.object({ "a=b": z.string() }), {});
    expect(errorOf(() => commandLineOf(odd, { "a=b": "x" })).code).toBe("BAD_NAME");
    expect(errorOf(() => commandLineOf({ path: ["t"] }, { "a=b": "x" })).code).toBe("BAD_NAME");
  });
});
