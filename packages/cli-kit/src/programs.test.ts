/**
 * The rules that a program with a hand-written parser needs before it can use this package:
 *
 * - A default command: a program with no command word, or a program that starts one command when
 *   the command line names none.
 * - An exit code of its own for a wrong command line.
 * - More names for a flag (`meta.aliases`), and a flag with a list in one word (`meta.separators`).
 * - A problem for a text that is not in the list of an enum (`checkValues`).
 *
 * The property tests hold the law of the pair for the new rules: the parse of `commandLineOf()`
 * gives the input. The seeds come from `rigor-generators`. The telemetry test holds the span of
 * a call that uses the rules, and holds that no span gets a word of the command line.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { context, SpanKind, SpanStatusCode } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import fc from "fast-check";
import * as z from "zod";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createProcedure, createRegistry, invokePath, LocalTransport, outputSchema, outputValue, pathToMethod, type AnyProcedure } from "@procedures/client";
import { parseCommandLine, type ParseOptions } from "./args.js";
import { commandLineOf } from "./argv.js";
import { createProcedureCli, STANDARD_GLOBAL_FLAGS, type ProcedureCliOptions } from "./cli.js";
import type { CLIMeta } from "./fields.js";
import type { Print } from "./format.js";
import { cliKitModule } from "./module.js";
import type { CliArgvOutput, CliHelpOutput, CliParseOutput, CommandDescription } from "./types.js";

function procedure(path: string[], schema: z.ZodTypeAny, meta: CLIMeta, handler: (input: unknown) => unknown = (input) => input): AnyProcedure {
  return createProcedure()
    .path(path)
    .input(schema)
    .output(outputSchema<unknown>())
    .meta(meta as Record<string, unknown>)
    .handler(async (input: unknown) => handler(input))
    .build() as unknown as AnyProcedure;
}

/** The command of a linter: it has no command word, and its field `format` has the name of a global flag. */
const lint = procedure(
  ["prose", "lint"],
  z.object({
    patterns: z.array(z.string()).optional().describe("The files"),
    format: z.enum(["text", "github"]).optional(),
    maxWarnings: z.number().int().min(0).optional(),
    quiet: z.boolean().optional(),
  }),
  { description: "Check the prose", args: ["patterns"] },
);

/** The two commands of a release program. `plan` is the default command. */
const plan = procedure(
  ["plan"],
  z.object({
    only: z.array(z.string()).optional(),
    allowFields: z.array(z.string()).optional(),
    level: z.enum(["patch", "minor"]).optional(),
    levels: z.array(z.enum(["patch", "minor"])).optional(),
    sync: z.boolean().optional(),
    title: z.string().optional(),
  }),
  { description: "Show the plan", aliases: { allowFields: ["allow-field"], sync: ["refresh"] }, separators: { only: ",", levels: "," } },
);
const publish = procedure(["publish"], z.object({ tag: z.string().optional() }), { description: "Publish the packages" });

const single: ParseOptions = { name: "prose-lint", globals: STANDARD_GLOBAL_FLAGS, defaultCommand: ["prose", "lint"] };
const release: ParseOptions = { name: "release", globals: STANDARD_GLOBAL_FLAGS, defaultCommand: ["plan"] };
const parsePlan = (argv: string[], more: Partial<ParseOptions> = {}) => parseCommandLine(argv, [plan, publish], { ...release, ...more });

describe("a program whose only command is the default command", () => {
  const parse = (argv: string[]) => parseCommandLine(argv, [lint], single);

  it("reads each word as an argument, also a word that is the name of the command", () => {
    expect(parse(["README.md", "docs"])).toMatchObject({ path: ["prose", "lint"], procedure: lint, input: { patterns: ["README.md", "docs"] }, errors: [], defaulted: true });
    expect(parse(["prose", "lint"]).input).toEqual({ patterns: ["prose", "lint"] });
  });

  it("gives a flag to the command first, also before the arguments and when a global flag has the name", () => {
    const parsed = parse(["--format", "github", "--max-warnings", "3", "docs", "--json"]);
    expect(parsed.errors).toEqual([]);
    expect(parsed.input).toEqual({ format: "github", maxWarnings: 3, patterns: ["docs"] });
    expect(parsed.globals).toEqual({ json: true });
  });

  it("starts the command for an empty command line, and reads each word after -- as an argument", () => {
    expect(parse([])).toMatchObject({ path: ["prose", "lint"], input: {}, errors: [] });
    expect(parse(["--", "--odd.md"]).input).toEqual({ patterns: ["--odd.md"] });
  });

  it("names the program, not the command, in a message", () => {
    expect(parse(["--bogus"]).problems).toEqual([{ code: "UNKNOWN_FLAG", flag: "--bogus", field: undefined, message: "Unknown option for prose-lint: --bogus" }]);
  });
});

describe("a default command next to other commands", () => {
  it("starts when the command line names no command", () => {
    expect(parsePlan([])).toMatchObject({ path: ["plan"], defaulted: true, errors: [] });
    expect(parsePlan(["--title", "x", "--json"])).toMatchObject({ path: ["plan"], input: { title: "x" }, globals: { json: true }, errors: [] });
  });

  it("does not start when the command line names a command, also after a global flag", () => {
    expect(parsePlan(["publish", "--tag=next"])).toMatchObject({ path: ["publish"], input: { tag: "next" }, defaulted: false, errors: [] });
    expect(parsePlan(["--json", "publish"])).toMatchObject({ path: ["publish"], globals: { json: true }, defaulted: false, errors: [] });
    expect(parsePlan(["plan", "--title=x"])).toMatchObject({ path: ["plan"], input: { title: "x" }, defaulted: false, errors: [] });
  });

  it("gives a problem for a word that is no command, and does not start", () => {
    expect(parsePlan(["publsh"]).problems).toEqual([{ code: "EXTRA_ARGUMENTS", flag: undefined, field: undefined, message: "Unexpected argument for release: publsh" }]);
    expect(parsePlan(["--", "publish"]).problems.map((problem) => problem.code)).toEqual(["EXTRA_ARGUMENTS"]);
  });

  it("is an error when the program has no command with the path", () => {
    expect(() => parseCommandLine([], [plan], { ...release, defaultCommand: ["nope"] })).toThrow("The default command nope is not a command of release");
  });

  it("changes nothing for a program with no default command", () => {
    const parsed = parseCommandLine(["publsh"], [plan, publish], { name: "release", globals: STANDARD_GLOBAL_FLAGS });
    expect(parsed).toMatchObject({ path: ["publsh"], procedure: undefined, defaulted: false, errors: [] });
  });
});

describe("more names for a flag", () => {
  it("gives the value to the field for each name, and the names add up", () => {
    expect(parsePlan(["--allow-field=a", "--allow-fields", "b", "--allowFields=c"]).input).toEqual({ allowFields: ["a", "b", "c"] });
  });

  it("gives --no-<name> to a boolean field", () => {
    expect(parsePlan(["--no-refresh"]).input).toEqual({ sync: false });
    expect(parsePlan(["--refresh"]).input).toEqual({ sync: true });
  });

  it("does not hide a field with the same name", () => {
    const both = procedure(["both"], z.object({ a: z.string().optional(), b: z.string().optional() }), { aliases: { a: ["b", "c"] } });
    const parsed = parseCommandLine(["both", "--b=1", "--c=2"], [both], { name: "t", globals: [] });
    expect(parsed.input).toEqual({ b: "1", a: "2" });
  });

  it("is in the help of the command", async () => {
    const { program, out } = cli({ procedures: [plan, publish] });
    expect(await program.run(["plan", "--help"])).toBe(0);
    expect(out.join("\n")).toContain("--allow-fields, --allow-field <string>");
    expect(out.join("\n")).toContain("--sync, --refresh (or --no-sync)");
    expect(out.join("\n")).toContain('--only <string>... (repeat the flag, or put "," between the values, or give a JSON array)');
  });
});

describe("the help of an alias", () => {
  it("leaves out an alias that is the flag of another field", async () => {
    const both = procedure(["both"], z.object({ a: z.string().optional(), b: z.string().optional() }), { aliases: { a: ["b", "c"] } });
    const { program, out } = cli({ procedures: [both] });
    expect(await program.run(["both", "--help"])).toBe(0);
    expect(out.join("\n")).toContain("      --a, --c <string>");
    expect(out.join("\n")).not.toContain("--a, --b");
  });
});

describe("a flag with a list in one word", () => {
  it("splits the text at the separator, and a repeated flag adds up", () => {
    expect(parsePlan(["--only=a, b,,c", "--only", "d"]).input).toEqual({ only: ["a", "b", "c", "d"] });
  });

  it("keeps a JSON array, so an item can hold the separator", () => {
    expect(parsePlan(['--only=["a,b"]']).input).toEqual({ only: ["a,b"] });
  });

  it("does not split a field with no separator, and does not split an argument", () => {
    expect(parsePlan(["--allow-field=a,b"]).input).toEqual({ allowFields: ["a,b"] });
    const words = procedure(["words"], z.object({ names: z.array(z.string()) }), { args: ["names"], separators: { names: "," } });
    expect(parseCommandLine(["words", "a,b", "c"], [words], { name: "t", globals: [] }).input).toEqual({ names: ["a,b", "c"] });
  });

  it("gives a problem for a list with no value", () => {
    expect(parsePlan(["--only=,"]).problems).toEqual([{ code: "BAD_VALUE", flag: "--only", field: "only", message: "--only needs one value or more" }]);
  });
});

describe("a text that is not in the list of an enum", () => {
  it("is a problem with checkValues, in a field, in a list and in an argument", () => {
    expect(parsePlan(["--level=major"], { checkValues: true }).problems).toEqual([
      { code: "BAD_VALUE", flag: "--level", field: "level", message: '--level needs one of patch, minor, not "major"' },
    ]);
    expect(parsePlan(["--levels=minor,major"], { checkValues: true }).errors).toEqual(['--levels needs one of patch, minor, not "major"']);
    const set = procedure(["set"], z.object({ level: z.enum(["patch", "minor"]), also: z.array(z.enum(["a", "b"])) }), { args: ["level", "also"] });
    expect(parseCommandLine(["set", "major", "a", "c"], [set], { name: "t", globals: [], checkValues: true }).errors).toEqual([
      'level needs one of patch, minor, not "major"',
      'also needs one of a, b, not "c"',
    ]);
    const map = procedure(["map"], z.object({ of: z.record(z.string(), z.enum(["a", "b"])), kind: z.literal("x").optional() }), {});
    expect(parseCommandLine(["map", "--of", "k=c", "--kind=y"], [map], { name: "t", globals: [], checkValues: true }).errors).toEqual([
      '--of needs one of a, b, not "c"',
      '--kind needs "x", not "y"',
    ]);
  });

  it("is no problem without checkValues: the schema of the command checks it", () => {
    expect(parsePlan(["--level=major"])).toMatchObject({ input: { level: "major" }, errors: [] });
    expect(parsePlan(["--level=minor", "--levels=patch"], { checkValues: true })).toMatchObject({ input: { level: "minor", levels: ["patch"] }, errors: [] });
  });
});

describe("the parse of the command line of an input", () => {
  const text = fc.oneof(fc.constantFrom("", "-", "--", "-x", "a,b", ",", "[", "[1]", "publish", "plan", "prose", "@a"), fc.string({ maxLength: 6 }));
  const list = fc.array(text, { maxLength: 3 });
  const params = (name: string) => ({ seed: seedOf(`cli-kit programs: ${name}`), numRuns: Number(process.env["FC_RUNS"] ?? 300) });
  const readsFiles = false;

  it("gives the input for a default command without its path, next to other commands", () => {
    const level = fc.constantFrom("patch", "minor");
    const input = fc.record({ only: list, allowFields: list, level, levels: fc.array(level, { maxLength: 3 }), sync: fc.boolean(), title: text }, { requiredKeys: [] });
    fc.assert(
      fc.property(input, fc.boolean(), (value, path) => {
        const argv = commandLineOf(plan, value, { readsFiles, path });
        const parsed = parsePlan(argv, { checkValues: true });
        expect(parsed).toMatchObject({ path: ["plan"], errors: [], defaulted: !path });
        expect(parsed.input).toEqual(value);
      }),
      params("next to other commands"),
    );
  });

  it("gives the input for the only command of a program, also when an argument is the name of the command", () => {
    const input = fc.record({ patterns: list, format: fc.constantFrom("text", "github"), maxWarnings: fc.nat(), quiet: fc.boolean() }, { requiredKeys: [] });
    fc.assert(
      fc.property(input, (value) => {
        const parsed = parseCommandLine(commandLineOf(lint, value, { readsFiles, path: false }), [lint], single);
        expect(parsed.errors).toEqual([]);
        expect(parsed.input).toEqual(value);
      }),
      params("the only command"),
    );
  });
});

/** A program with a print that records each message, and with no terminal. */
function cli(options: Partial<ProcedureCliOptions>) {
  const out: string[] = [];
  const err: string[] = [];
  const print: Print = {
    info: (m) => out.push(m),
    success: (m) => out.push(m),
    warning: (m) => err.push(m),
    error: (m) => err.push(m),
    table: () => undefined,
    spin: (m) => ({ stop: () => {}, succeed: () => {}, fail: () => {}, text: m }),
  };
  const program = createProcedureCli({ name: "tool", version: "1.2.3", procedures: [lint], print, terminal: { stdinIsTTY: false, stdoutIsTTY: false, env: {} }, ...options });
  return { program, out, err };
}

describe("createProcedureCli() with a default command", () => {
  const footer = ["Exit codes:", "  2  A wrong command line"];

  it("starts the only command with no command word", async () => {
    const { program, out, err } = cli({ defaultCommand: ["prose", "lint"] });
    expect(await program.run(["a.md", "--format=github", "--json"])).toBe(0);
    expect(err).toEqual([]);
    expect(JSON.parse(out.join("\n"))).toEqual({ patterns: ["a.md"], format: "github" });
  });

  it("shows the help of the only command as the help of the program, with the title and the footer", async () => {
    const { program, out } = cli({ defaultCommand: ["prose", "lint"], description: "A linter", footer });
    expect(await program.run(["--help"])).toBe(0);
    const text = out.join("\n");
    expect(text).toContain("tool v1.2.3 - A linter");
    expect(text).toContain("Usage: tool <patterns...> [options]");
    expect(text).toContain("--max-warnings <number>");
    expect(text).toContain("Exit codes:\n  2  A wrong command line");
    expect(text).not.toContain("prose lint");
  });

  it("shows the commands and the default command in the help of a program with more commands", async () => {
    const { program, out } = cli({ procedures: [plan, publish], defaultCommand: ["plan"], footer });
    expect(await program.run(["--help"])).toBe(0);
    const text = out.join("\n");
    expect(text).toContain("tool publish  Publish the packages");
    expect(text).toContain("With no command, the program starts 'tool plan'.");
    expect(text).toContain("Exit codes:");
  });

  it("names the help that lists the flags of the default command, in the hint of a wrong command line", async () => {
    const more = cli({ procedures: [plan, publish], defaultCommand: ["plan"] });
    await more.program.run(["--bogus"]);
    await more.program.run(["--level=major"]);
    expect(more.out).toEqual(["Run 'tool plan --help' for the options.", "Run 'tool plan --help' for the options."]);
    const only = cli({ defaultCommand: ["prose", "lint"] });
    await only.program.run(["--bogus"]);
    expect(only.out).toEqual(["Run 'tool --help' for the options."]);
  });

  it("shows the version", async () => {
    const { program, out } = cli({ defaultCommand: ["prose", "lint"] });
    expect(await program.run(["--version"])).toBe(0);
    expect(out).toEqual(["tool v1.2.3"]);
  });
});

describe("the exit code of a wrong command line", () => {
  const fail = procedure(["fail"], z.object({}), {}, () => ({ success: false, error: "no slot" }));
  const crash = procedure(["crash"], z.object({}), {}, () => {
    throw new Error("broken");
  });
  const wrong: readonly (readonly string[])[] = [
    ["nope"],
    ["plan", "--bogus"],
    ["plan", "--title"],
    ["plan", "--level=major"],
    ["plan", "--format=xml"],
    ["plan", "--data=["],
    ["plan", "--data=[]"],
  ];

  it("is usageExitCode for each wrong command line, and 1 without the option", async () => {
    for (const argv of wrong) {
      expect(await cli({ procedures: [plan, publish], usageExitCode: 2 }).program.run(argv), argv.join(" ")).toBe(2);
      expect(await cli({ procedures: [plan, publish] }).program.run(argv), argv.join(" ")).toBe(1);
    }
  });

  it("is usageExitCode for a missing field of a description with no schema, and for --data in a program that reads no files", async () => {
    const described = { path: ["get"], fields: [{ name: "id", type: "string", fieldType: { kind: "string" }, required: true, description: undefined, defaultValue: undefined, enumValues: undefined }] } as const;
    expect(await cli({ procedures: [described], usageExitCode: 2 }).program.run(["get"])).toBe(2);
    expect(await cli({ procedures: [plan], usageExitCode: 2, readFile: false }).program.run(["plan", "--data=@in.json"])).toBe(2);
  });

  it("is usageExitCode for a file that --data or a flag cannot read", async () => {
    const readFile = (path: string): string => {
      throw new Error(`no file ${path}`);
    };
    for (const argv of [["plan", "--data=@in.json"], ["plan", "--title=@in.md"]]) {
      const { program, err } = cli({ procedures: [plan], usageExitCode: 2, readFile });
      expect(await program.run(argv), argv.join(" ")).toBe(2);
      expect(err.join("\n")).toContain("no file in.");
    }
  });

  it("stays 1 for a failed result and for an error of the command", async () => {
    const { program } = cli({ procedures: [fail, crash], usageExitCode: 2 });
    expect(await program.run(["fail"])).toBe(1);
    expect(await program.run(["crash"])).toBe(1);
  });
});

describe("the procedures with the new rules", () => {
  const registry = createRegistry(cliKitModule);
  const call = async <T>(key: string, input: unknown): Promise<T> => outputValue(await invokePath<T>(key.split("."), input, { registry }), key.split("."));
  const described: CommandDescription = {
    path: ["plan"],
    input: {
      type: "object",
      properties: { only: { type: "array", items: { type: "string" } }, allowFields: { type: "array", items: { type: "string" } }, level: { type: "string", enum: ["patch", "minor"] } },
    },
    metadata: { description: "Show the plan", aliases: { allowFields: ["allow-field"] }, separators: { only: "," } },
  };
  const commands = [described];
  const defaultCommand = ["plan"];

  it("cli.parse takes the default command, the aliases, the separators and checkValues", async () => {
    const argv = ["--only=a,b", "--allow-field=c", "--level=major"];
    const out = await call<CliParseOutput>("cli.parse", { argv, commands, defaultCommand, checkValues: true });
    expect(out).toMatchObject({ path: ["plan"], found: true, defaulted: true, input: { only: ["a", "b"], allowFields: ["c"] } });
    expect(out.problems.map(({ code, field }) => ({ code, field }))).toEqual([{ code: "BAD_VALUE", field: "level" }]);
    expect(await call<CliParseOutput>("cli.parse", { argv: ["plan"], commands })).not.toHaveProperty("defaulted");
  });

  it("cli.help gives the help of the only command for the program", async () => {
    const out = await call<CliHelpOutput>("cli.help", { name: "release", commands, defaultCommand, footer: ["The end"] });
    expect(out.kind).toBe("program");
    expect(out.text).toContain("Usage: release [options]");
    expect(out.text).toContain("--allow-fields, --allow-field");
    expect(out.text).toContain("The end");
  });

  it("cli.argv leaves out the path", async () => {
    expect((await call<CliArgvOutput>("cli.argv", { command: described, input: { level: "minor" }, path: false })).argv).toEqual(["--level=minor"]);
  });

  it("cli.parse and cli.help fail for a default command that is no command", async () => {
    await expect(call("cli.parse", { argv: [], commands, defaultCommand: ["nope"] })).rejects.toThrow(/default command nope/);
    await expect(call("cli.help", { name: "release", commands, defaultCommand: ["nope"] })).rejects.toThrow(/default command nope/);
  });

  describe("the telemetry of a call", () => {
    /** A word of the command line. A span must not hold it. */
    const SECRET = "s3cr3t-fixture";
    const capture = captureTelemetry();
    let unregister: () => void = () => undefined;

    beforeAll(() => {
      context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
      unregister = capture.register();
    });

    afterAll(async () => {
      unregister();
      await capture.shutdown();
      context.disable();
    });

    it("gives one client span, with an error status for a wrong default command and no word of the command line", async () => {
      const client = new Client({ transport: new LocalTransport({ registry }) });
      const method = pathToMethod(["cli", "parse"]);
      const out = await client.call<unknown, CliParseOutput>(method, { argv: [`--level=${SECRET}`], commands, defaultCommand, checkValues: true });
      expect(out.problems).toHaveLength(1);
      await expect(client.call(method, { argv: [`--level=${SECRET}`], commands, defaultCommand: ["nope"] })).rejects.toThrow(/default command/);

      const all = await capture.spans();
      const spans = all.filter((span) => span.name === "cli.parse" && span.kind === SpanKind.CLIENT);
      expect(spans.map((span) => span.status.code)).toEqual([SpanStatusCode.UNSET, SpanStatusCode.ERROR]);
      for (const span of all) {
        expect(JSON.stringify({ attributes: span.attributes, events: span.events, status: span.status })).not.toContain(SECRET);
      }
    });
  });
});
