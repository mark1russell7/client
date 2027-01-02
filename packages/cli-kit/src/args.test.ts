/**
 * The tests of the parse of a command line: each kind of flag, each problem as a whole record, and the choice of the command.
 */

import { describe, expect, it } from "vitest";
import { findChildren, findGlobalFlag, parseCommandLine, parseLeadingGlobals, procedureFlags, type GlobalFlag, type ParseOptions } from "./args.js";
import type { CommandLike } from "./fields.js";

const GLOBALS: readonly GlobalFlag[] = [
  { long: "json", short: "j", takesValue: false, description: "" },
  { long: "quiet", short: "q", takesValue: false, description: "" },
  { long: "server", short: "s", takesValue: true, description: "" },
  { long: "events", short: "e", takesValue: true, repeatable: true, description: "" },
];

const COPY: CommandLike = {
  path: ["copy"],
  metadata: { args: ["source", "files"], shorts: { loud: "l", all: "a", count: "c", raw: "r" }, aliases: { only: ["just", "count"], hidden: ["h2"] }, separators: { only: ",", count: "," } },
  input: {
    properties: {
      source: { type: "string" },
      files: { type: "array", items: { type: "number" } },
      loud: { type: "boolean" },
      all: { type: "boolean" },
      count: { type: "number" },
      only: { type: "array", items: { type: "string" } },
      dryRun: { type: "boolean" },
      mode: { enum: ["fast", "slow"] },
    },
  },
};
const COMMANDS: readonly CommandLike[] = [COPY, { path: ["fs", "read"], metadata: { args: ["path"] } }, { path: ["fs", "read", "json"] }, { path: ["fs", "write", "text"] }];

const parse = (argv: readonly string[], options: Partial<ParseOptions> = {}, commands = COMMANDS) => parseCommandLine(argv, commands, { name: "tool", globals: GLOBALS, ...options });
const input = (...argv: string[]): unknown => {
  const parsed = parse(["copy", ...argv]);
  expect(parsed.errors).toEqual([]);
  return parsed.input;
};
const problem = (code: string, message: string, flag?: string, field?: string): unknown => ({ code, message, flag, field });

describe("the flags of a command", () => {
  it.each<[string, string[], unknown]>([
    ["a long flag with the next word", ["--count", "3"], { count: 3 }],
    ["a long flag with an inline value", ["--count=3"], { count: 3 }],
    ["an inline value with an equals sign", ["--source=a=b"], { source: "a=b" }],
    ["an empty inline value", ["--source="], { source: "" }],
    ["a name in kebab-case and in camelCase", ["--dry-run", "--no-dryRun"], { dryRun: false }],
    ["a boolean and the word true", ["--loud", "true"], { loud: true }],
    ["a boolean and the word false", ["--loud", "false"], { loud: false }],
    ["a boolean with an inline value", ["--loud=false"], { loud: false }],
    ["a boolean and another word", ["--loud", "x"], { loud: true, source: "x" }],
    ["a boolean at the end, after the word true", ["true", "--loud"], { loud: true, source: "true" }],
    ["a negated boolean", ["--no-loud"], { loud: false }],
    ["a short boolean and its value", ["-l", "false"], { loud: false }],
    ["two short booleans in one word", ["-la"], { loud: true, all: true }],
    ["a short flag with its value in the word", ["-c3"], { count: 3 }],
    ["a short flag with an equals sign", ["-c=3"], { count: 3 }],
    ["a short flag with the next word", ["-lc", "3"], { loud: true, count: 3 }],
    ["a negative number as a value", ["--count", "-3"], { count: -3 }],
    ["more negative numbers", ["-", "-3", "-1.5", "-.5", "-2e+3", "-1E2"], { source: "-", files: [-3, -1.5, -0.5, -2000, -100] }],
    ["a list by its separator", ["--only=a, b", "--just", "c"], { only: ["a", "b", "c"] }],
    ["a field that only the letters name", ["-r", "[1]"], { raw: [1] }],
    ["a field that only the more names name", ["--h2", "4"], { hidden: 4 }],
    ["the words after the end of the flags", ["--", "--loud"], { source: "--loud" }],
    ["a second end of the flags as a word", ["a", "--", "7"], { source: "a", files: [7] }],
  ])("reads %s", (_name, argv, result) => {
    expect(input(...argv)).toEqual(result);
  });

  it.each<[string, string[], unknown[]]>([
    ["an unknown long flag", ["--nope"], [problem("UNKNOWN_FLAG", "Unknown option for tool copy: --nope", "--nope")]],
    ["an unknown short flag", ["-x"], [problem("UNKNOWN_FLAG", "Unknown option for tool copy: -x", "-x")]],
    ["an unknown letter in a word", ["-lxa"], [problem("UNKNOWN_FLAG", "Unknown option -x in -lxa", "-x")]],
    ["the negation of a field that is no boolean", ["--no-count"], [problem("UNKNOWN_FLAG", "Unknown option for tool copy: --no-count", "--no-count")]],
    ["a word that is almost a number", ["--count", "3", "-1x"], [problem("UNKNOWN_FLAG", "Unknown option -1 in -1x", "-1")]],
    ["no value at the end", ["--count"], [problem("NEEDS_VALUE", "--count needs a value", "--count", "count")]],
    ["a flag in the place of a value", ["-c", "--loud"], [problem("NEEDS_VALUE", "-c needs a value", "-c", "count")]],
    ["a value for a negation", ["--no-loud=true"], [problem("TAKES_NO_VALUE", "--no-loud takes no value", "--no-loud", "loud")]],
    ["a value of a wrong type", ["--count=x"], [problem("BAD_VALUE", '--count needs a number, not "x"', "--count", "count")]],
    ["an argument of a wrong type", ["a", "1", "x"], [problem("BAD_VALUE", 'files needs a number, not "x"', undefined, "files")]],
    ["a field from an argument and a flag", ["a", "--source", "b"], [problem("GIVEN_TWICE", "source is given twice: as an argument and as --source", "--source", "source")]],
    ["a global flag with a wrong value", ["--json=maybe"], [problem("BAD_VALUE", '--json needs true or false, not "maybe"', "--json", "json")]],
    ["a global flag with no value", ["--server"], [problem("NEEDS_VALUE", "--server needs a value", "--server", "server")]],
    ["a short global flag with no value", ["-s"], [problem("NEEDS_VALUE", "-s needs a value", "-s", "server")]],
  ])("reports %s", (_name, argv, problems) => {
    const parsed = parse(["copy", ...argv]);
    expect(parsed.problems).toEqual(problems);
    expect(parsed.errors).toEqual(parsed.problems.map(({ message }) => message));
  });

  it("reports a value that is not in its list only with checkValues", () => {
    expect(parse(["copy", "--mode", "x"]).problems).toEqual([]);
    const parsed = parse(["copy", "--mode", "x"], { checkValues: true });
    expect(parsed.problems).toEqual([problem("BAD_VALUE", '--mode needs one of fast, slow, not "x"', "--mode", "mode")]);
    expect(parsed.input).toEqual({});
  });

  it("pass through a command whose schema has no fields", () => {
    const open: readonly CommandLike[] = [{ path: ["run"] }, { path: ["stop"] }];
    expect(parse(["run", "--max-items", "3", "--dry", "-x", "a"], {}, open)).toMatchObject({ input: { maxItems: 3, dry: true, x: "a" }, errors: [] });
  });

  it("come from the fields and the metadata, and an alias takes no name of a field", () => {
    const { long, short, typed } = procedureFlags(COPY);
    expect(long.get("dry-run")).toEqual({ field: "dryRun", type: { kind: "boolean" } });
    expect(long.get("just")).toEqual({ field: "only", type: { kind: "array", item: { kind: "string" } }, separator: "," });
    // A separator is for a list only
    expect(long.get("count")).toEqual({ field: "count", type: { kind: "number" } });
    expect(long.get("hidden")).toEqual({ field: "hidden", type: { kind: "any" } });
    expect([...short].map(([letter, { field }]) => letter + field)).toEqual(["lloud", "aall", "ccount", "rraw"]);
    expect(typed).toBe(true);
    expect(procedureFlags(undefined)).toMatchObject({ typed: false, meta: {} });
  });
});

describe("the arguments of a command", () => {
  it("that no field takes are a problem", () => {
    const one = parse(["fs", "read", "a", "b"]);
    expect(one.input).toEqual({ path: "a" });
    expect(one.extraArguments).toEqual(["b"]);
    expect(one.problems).toEqual([problem("EXTRA_ARGUMENTS", "Unexpected argument for tool fs read: b")]);
    expect(parse(["fs", "read", "a", "b", "c"]).errors).toEqual(["Unexpected arguments for tool fs read: b c"]);
  });

  it("are one item each in a list", () => {
    expect(parse(["fs", "read", "[1]"]).input).toEqual({ path: [1] });
    expect(parse(["list", "[]", "1"], {}, [{ path: ["list"], metadata: { args: ["items"] }, input: { properties: { items: { type: "array" } } } }]).input).toEqual({ items: [[], 1] });
  });
});

describe("a value from a file", () => {
  const readFile = (path: string): string => {
    if (path === "none") throw new Error("no such file");
    return `<${path}>`;
  };

  it("replaces a text that starts with @", () => {
    expect(parse(["copy", "@a", "--only", "@b"], { readFile }).input).toEqual({ source: "<a>", only: ["<b>"] });
    expect(parse(["copy", "@@a"], { readFile }).input).toEqual({ source: "@a" });
    expect(parse(["copy", "@"], { readFile }).input).toEqual({ source: "@" });
    expect(parse(["copy", "@a"]).input).toEqual({ source: "@a" });
  });

  it("is a problem when the file cannot be read", () => {
    expect(parse(["copy", "--source", "@none"], { readFile }).problems).toEqual([problem("FILE_NOT_READ", "--source: cannot read none: no such file", "--source", "source")]);
    const argument = parse(["copy", "@none"], { readFile });
    expect(argument.problems).toEqual([problem("FILE_NOT_READ", "source: cannot read none: no such file", undefined, "source")]);
    expect(argument.input).toEqual({});
  });
});

describe("the global flags", () => {
  it("are found by the long name or by the letter", () => {
    expect(findGlobalFlag(GLOBALS, "json", false)?.long).toBe("json");
    expect(findGlobalFlag(GLOBALS, "j", true)?.long).toBe("json");
    expect(findGlobalFlag(GLOBALS, "j", false)).toBeUndefined();
    expect(findGlobalFlag(GLOBALS, "json", true)).toBeUndefined();
  });

  it("stop at the command", () => {
    expect(parseLeadingGlobals(["--json", "-q", "--server", "a", "-s=b", "--events=x", "-e", "y", "copy", "--json"], { globals: GLOBALS })).toEqual({
      globals: { json: true, quiet: true, server: "b", events: "x,y" },
      rest: ["copy", "--json"],
      errors: [],
      problems: [],
    });
    expect(parseLeadingGlobals(["--json=false", "--", "--x"], { globals: GLOBALS })).toMatchObject({ globals: { json: false }, rest: ["--x"], errors: [] });
    expect(parseLeadingGlobals(["--json=true"], { globals: GLOBALS })).toMatchObject({ globals: { json: true }, rest: [] });
  });

  it("report an unknown flag and a missing value before the command", () => {
    const parsed = parseLeadingGlobals(["--nope=1", "-x", "-jq", "--server"], { globals: GLOBALS });
    expect(parsed.problems).toEqual([
      problem("UNKNOWN_GLOBAL", "Unknown option before the command: --nope=1", "--nope"),
      problem("UNKNOWN_GLOBAL", "Unknown option before the command: -x", "-x"),
      problem("NEEDS_VALUE", "--server needs a value", "--server", "server"),
    ]);
    expect(parsed.errors).toEqual(parsed.problems.map(({ message }) => message));
    // Two known short flags can be in one word, as after the command
    expect(parsed.globals).toMatchObject({ json: true, quiet: true });
  });

  it("work after the command when the command has no such flag", () => {
    expect(parse(["copy", "-jl", "-qs", "a", "--events", "x", "-ey"])).toMatchObject({ globals: { json: true, quiet: true, server: "a", events: "x,y" }, input: { loud: true }, errors: [] });
  });
});

describe("the command of a command line", () => {
  it("is the longest path that names a command", () => {
    expect(parse(["fs", "read", "json"])).toMatchObject({ path: ["fs", "read", "json"], procedure: COMMANDS[2], defaulted: false });
    expect(parse(["fs", "read", "a.txt"])).toMatchObject({ path: ["fs", "read"], procedure: COMMANDS[1], input: { path: "a.txt" } });
    expect(parse(["fs", "write"])).toMatchObject({ path: ["fs", "write"], procedure: undefined });
    expect(parse(["fs", "--json", "read"])).toMatchObject({ path: ["fs", "read"], globals: { json: true } });
    expect(parse(["none", "x"])).toMatchObject({ path: ["none"], procedure: undefined, extraArguments: ["x"], errors: [] });
    expect(parse(["none", "--x"]).errors).toEqual(["Unknown option for tool none: --x"]);
    expect(parse([])).toMatchObject({ path: [], errors: [] });
  });

  it("is a child of a path only when each word is the same", () => {
    expect(findChildren(COMMANDS, ["fs"])).toEqual(COMMANDS.slice(1));
    expect(findChildren(COMMANDS, ["fs", "read"])).toEqual([COMMANDS[2]]);
    expect(findChildren(COMMANDS, ["no", "read"])).toEqual([]);
  });

  it("is the default command when no word names one", () => {
    const options = { defaultCommand: ["copy"] };
    expect(parse(["a", "--loud"], options)).toMatchObject({ path: ["copy"], defaulted: true, input: { source: "a", loud: true }, errors: [] });
    expect(parse(["--json", "a"], options)).toMatchObject({ defaulted: true, globals: { json: true }, input: { source: "a" } });
    expect(parse(["fs", "read"], options)).toMatchObject({ path: ["fs", "read"], defaulted: false });
    expect(parse(["--", "fs"], options)).toMatchObject({ defaulted: true, input: { source: "fs" } });
    expect(parse(["--loud", "fs"], options)).toMatchObject({ defaulted: true, input: { source: "fs", loud: true } });
    expect(parse(["--nope"], options).errors).toEqual(["Unknown option for tool: --nope"]);
    // In a program with one command, no word names it
    expect(parse(["copy"], options, [COPY])).toMatchObject({ defaulted: true, input: { source: "copy" } });
    expect(() => parse([], { defaultCommand: ["no", "way"] })).toThrow("The default command no way is not a command of tool");
  });
});
