/**
 * Each flag of a command line gives its full value, or the parse gives a problem. Three rules:
 *
 * - The text after a short flag is its value, also with a "=" in it.
 * - A command with a schema and no field refuses each flag. Only a schema that gives no list of
 *   fields passes the flags on.
 * - A field that takes one value or a list gets each value of a repeated flag.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import * as z from "zod";
import { seedOf } from "@mark1russell7/rigor-generators";
import { parseCommandLine } from "./args.js";
import { commandLineOf } from "./argv.js";
import { STANDARD_GLOBAL_FLAGS } from "./cli.js";
import { extractSchemaFields, type CLIMeta, type CommandLike } from "./fields.js";

const parse = (argv: string[], command: CommandLike) => parseCommandLine(["run", ...argv], [command], { name: "t", globals: STANDARD_GLOBAL_FLAGS });
const command = (input: unknown, metadata: CLIMeta = {}): CommandLike => ({ path: ["run"], input, metadata });

const commit = command(
  z.object({ message: z.string().optional(), env: z.record(z.string(), z.string()).optional(), count: z.number().optional(), all: z.boolean().optional(), quiet: z.boolean().optional() }),
  { shorts: { message: "m", env: "e", count: "n", all: "a", quiet: "q" } },
);

describe("the value of a short flag", () => {
  it.each([
    [["-mfix: set a=b"], { message: "fix: set a=b" }],
    [["-m=fix: set a=b"], { message: "fix: set a=b" }],
    [["-m", "fix: set a=b"], { message: "fix: set a=b" }],
    [["-mname=web"], { message: "name=web" }],
    [["-m==x"], { message: "=x" }],
    [["-m="], { message: "" }],
    [["-m=", "-q"], { message: "", quiet: true }],
    [["-eA=1", "-e=B=2"], { env: { A: "1", B: "2" } }],
    [["-aqmfix=1"], { all: true, quiet: true, message: "fix=1" }],
    [["-n5"], { count: 5 }],
    [["-a=false", "-q"], { all: false, quiet: true }],
    [["-aq=false"], { all: true, quiet: false }],
  ] as const)("is the full text after the letter: %j", (argv, input) => {
    expect(parse([...argv], commit)).toMatchObject({ input, errors: [] });
  });

  it("is a problem for a letter that no flag has, also before a =", () => {
    expect(parse(["-ax=1"], commit).errors).toEqual(["Unknown option -x in -ax=1"]);
    expect(parse(["-x=1"], commit).errors).toEqual(["Unknown option for t run: -x"]);
    expect(parse(["-=1"], commit).errors).toEqual(["Unknown option -= in -=1"]);
  });

  it("keeps each text for each form of the flag", () => {
    fc.assert(
      fc.property(fc.string({ maxLength: 12 }), (text) => {
        expect(parse([`-m=${text}`], commit).input).toEqual({ message: text });
        if (text !== "" && !text.startsWith("=")) expect(parse([`-m${text}`], commit).input).toEqual({ message: text });
      }),
      { seed: seedOf("cli-kit short flag values"), numRuns: 300 },
    );
  });
});

describe("a command with no field", () => {
  it("refuses an unknown flag for an empty object, and for a description with an empty list of fields", () => {
    const empty: CommandLike[] = [
      command(z.object({})),
      command({ type: "object", properties: {} }),
      { path: ["run"], fields: [] },
      { path: ["run"], fields: extractSchemaFields(z.object({})), inputSchema: { type: "object", properties: {}, additionalProperties: false } },
    ];
    for (const each of empty) {
      expect(parse(["--dry-run"], each)).toMatchObject({ input: {}, errors: ["Unknown option for t run: --dry-run"] });
      expect(parse(["-x"], each).problems).toMatchObject([{ code: "UNKNOWN_FLAG", flag: "-x" }]);
      expect(parse(["--output", "json"], each).errors[0]).toBe("Unknown option for t run: --output");
      expect(() => commandLineOf(each, { dryRun: true })).toThrow(/has no flag for the field "dryRun"/);
    }
  });

  it("passes the flags on when the schema gives no list of fields", () => {
    const open: CommandLike[] = [
      command(undefined),
      command(z.any()),
      command(z.looseObject({})),
      command(z.record(z.string(), z.number())),
      command(z.union([z.strictObject({}), z.object({ dryRun: z.boolean(), maxItems: z.number() })])),
      command({ type: "object" }),
      { path: ["run"], fields: [], inputSchema: {} },
      { path: ["run"], fields: [], inputSchema: { type: "object", additionalProperties: {} } },
    ];
    for (const each of open) expect(parse(["--dry-run", "--max-items=3"], each)).toMatchObject({ input: { dryRun: true, maxItems: 3 }, errors: [] });
  });
});

describe("a field that takes one value or a list", () => {
  const store = command(
    z.object({
      path: z.union([z.string(), z.array(z.string())]).optional(),
      level: z.union([z.enum(["info", "error"]), z.array(z.enum(["info", "error"]))]).optional(),
      size: z.union([z.number(), z.array(z.number())]).optional(),
      limit: z.union([z.number(), z.string()]).optional(),
    }),
  );
  const schema = store.input as z.ZodType;

  it.each([
    [["--path=git.status"], { path: "git.status" }],
    [["--path=git.status", "--path=a.b"], { path: ["git.status", "a.b"] }],
    [["--path=a", "--path=b", "--path=c"], { path: ["a", "b", "c"] }],
    [['--path=["a","b"]'], { path: ["a", "b"] }],
    [['--path=["a","b"]', "--path=c"], { path: ["a", "b", "c"] }],
    [["--path=a", '--path=["b"]'], { path: ["a", "b"] }],
    [["--level=info", "--level=error"], { level: ["info", "error"] }],
    [["--size=1", "--size=2"], { size: [1, 2] }],
    [["--size=[1,2]"], { size: [1, 2] }],
  ] as const)("gets each value: %j", (argv, input) => {
    const parsed = parse([...argv], store);
    expect(parsed).toMatchObject({ errors: [] });
    expect(parsed.input).toEqual(input);
    expect(schema.parse(parsed.input)).toEqual(input);
  });

  it("keeps a text that is no list of the type", () => {
    expect(parse(["--path=[1]"], store).input).toEqual({ path: "[1]" });
    expect(parse(["--path=[draft"], store).input).toEqual({ path: "[draft" });
  });

  it("takes the last value when no member is a list", () => {
    expect(parse(["--limit=1", "--limit=2"], store).input).toEqual({ limit: "2" });
  });

  it("has a command line for a list", () => {
    const input = { path: ["a", "b"], size: [1, 2] };
    expect(parse(commandLineOf(store, input).slice(1), store).input).toEqual(input);
  });
});
