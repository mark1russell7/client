/** The help: the arguments, the values that a field takes, the global flags, and the checks of the descriptions. */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { procedure } from "../test/fakes.js";
import { fieldsOf, type CLIMeta } from "./fields.js";
import { generateHelp, programTitle, rootHelp, validationMessage } from "./help.js";
import { jsonSchemaProblem } from "./json-schema.js";
import { metadataProblems } from "./metadata.js";
import { cliKitModule } from "./module.js";

const LEVEL = z.enum(["low", "high"]);
const helpOf = (schema: z.ZodTypeAny, meta: CLIMeta = {}): string => generateHelp(["run"], meta, fieldsOf({ path: ["run"], input: schema }), [], { name: "tool" });

describe("the help of a command", () => {
  it("writes an argument that is not necessary in square brackets", () => {
    const schema = z.object({ id: z.string(), level: LEVEL.optional(), files: z.array(z.string()).optional() });
    const help = helpOf(schema, { args: ["id", "level", "files"] });
    expect(help).toContain("Usage: tool run <id> [level] [files...] [options]");
    expect(help).toContain("  level (low|high)");
  });

  it("shows the values of an enum in a list and in a union", () => {
    const help = helpOf(z.object({ levels: z.array(LEVEL), one: z.union([LEVEL, z.number()]), pair: z.tuple([z.string(), LEVEL]) }));
    expect(help).toContain("--levels <low|high>...");
    expect(help).toContain("--one <low|high|number>");
    expect(help).toContain("--pair <[string, low|high]>...");
  });

  it("shows a boolean literal as a flag without a value", () => {
    expect(helpOf(z.object({ confirm: z.literal(true) }))).toMatch(/--confirm \[required\]/);
  });
});

describe("the help of a program", () => {
  it("lists the global flags after the commands", () => {
    const globals = [{ long: "port", short: "p", takesValue: true, description: "The port" }, { long: "debug", hidden: true, takesValue: false, description: "Debug" }];
    const lines = rootHelp([{ path: ["run"] }], { name: "tool", globals, footer: ["The end"] });
    expect(lines.slice(-4)).toEqual([expect.stringMatching(/^Global Options/), "  -p, --port         The port", "", "The end"]);
    expect(rootHelp([{ path: ["run"] }], { name: "tool" }).join("\n")).not.toContain("Global Options");
  });

  it("has one title", () => {
    expect([programTitle({ name: "tool" }), programTitle({ name: "tool", version: "1.0.0", description: "A tool" })]).toEqual(["tool", "tool v1.0.0 - A tool"]);
  });
});

it("gives the names of the schema in a validation message without a command", () => {
  const { error } = z.object({ dryRun: z.boolean(), deep: z.object({ a: z.string() }) }).safeParse({ deep: {} });
  expect(validationMessage(error)).toMatch(/^dryRun: .*\n {2}deep\.a: /);
  expect(validationMessage(error, procedure(["run"], z.object({ dryRun: z.boolean() })))).toMatch(/^--dry-run: /);
  expect(validationMessage(new Error("other"))).toBe("other");
  expect(validationMessage(undefined)).toBe("undefined");
});

describe("the check of the metadata", () => {
  const schema = z.object({ name: z.string(), nameTwo: z.string(), list: z.array(z.string()) });
  const codes = (meta: CLIMeta, input: z.ZodTypeAny = schema) => metadataProblems(procedure(["run"], input, meta)).map(({ code, field }) => `${code} ${field}`);

  it("finds each kind of problem", () => {
    expect(codes({ args: ["name", "name", "gone"] })).toEqual(["ARGUMENT_TWICE name", "UNKNOWN_FIELD gone"]);
    expect(codes({ shorts: { name: "n", nameTwo: "n", list: "li" } })).toEqual(["SHORT_TWICE nameTwo", "BAD_SHORT list"]);
    expect(codes({ aliases: { name: ["name-two", "title"], list: ["title"] } })).toEqual(["ALIAS_TAKEN name", "ALIAS_TAKEN list"]);
    expect(codes({ separators: { name: ",", list: "," } })).toEqual(["SEPARATOR_NO_LIST name"]);
    expect(codes({}, z.object({ dryRun: z.string(), "dry-run": z.string() }))).toEqual(["NAME_TWICE dry-run"]);
  });

  it("takes the kebab-case name of a field where the parse takes it: in the short flags and in the aliases", () => {
    const input = z.object({ dryRun: z.boolean(), name: z.string() });
    expect(codes({ shorts: { "dry-run": "n" }, aliases: { "dry-run": ["try", "dry-run"] } }, input)).toEqual([]);
    expect(codes({ shorts: { "dry-runs": "n" }, aliases: { "dry-run": ["name"] } }, input)).toEqual(["UNKNOWN_FIELD dry-runs", "ALIAS_TAKEN dryRun"]);
    // The parse reads the arguments and the separators by the exact name only
    expect(codes({ args: ["dry-run"] }, input)).toEqual(["UNKNOWN_FIELD dry-run"]);
  });

  it("names the command in the text", () => {
    expect(metadataProblems({ path: ["a", "b"], input: { type: "object", properties: { x: {} } }, metadata: { args: ["y"] } })[0]?.message).toBe('a b: args names the field "y", and the input has no such field');
  });

  it("finds no problem in good metadata, in metadata without a schema, and in the procedures of this package", () => {
    expect(codes({ args: ["name"], shorts: { list: "l" }, aliases: { list: ["items"] }, separators: { list: "," } })).toEqual([]);
    expect(metadataProblems({ path: ["run"], metadata: { args: ["x"] } })).toEqual([]);
    expect(cliKitModule.procedures.flatMap((one) => metadataProblems(one))).toEqual([]);
  });
});

describe("the JSON Schema of a description", () => {
  it("is refused with its wrong place", () => {
    const cases: [unknown, string][] = [
      [5, "the schema is not a JSON Schema: it needs an object"],
      [{ properties: 5 }, "properties needs an object"],
      [{ properties: { a: 5 } }, "properties.a is not a JSON Schema: it needs an object"],
      [{ properties: { a: { anyOf: { type: "string" } } } }, "properties.a.anyOf needs a list"],
      [{ items: [{ type: 3 }] }, "items.0.type needs a text or a list of texts"],
      [{ items: null }, "items is not a JSON Schema: it needs an object"],
      [{ required: "a" }, "required needs a list of texts"],
      [{ enum: "a" }, "enum needs a list"],
      [{ $ref: 1 }, "$ref needs a text"],
    ];
    for (const [schema, problem] of cases) expect(jsonSchemaProblem(schema)).toBe(problem);
  });

  it("passes when it is good, also when it is very deep", () => {
    let deep: unknown = true;
    for (let depth = 0; depth < 50_000; depth++) deep = { items: deep };
    expect(jsonSchemaProblem(deep)).toBeUndefined();
    expect(jsonSchemaProblem(z.toJSONSchema(z.object({ a: z.array(z.string()), b: z.tuple([z.number()]), c: z.record(z.string(), z.null()) })))).toBeUndefined();
  });

  it("is an input error of cli.parse, and not an internal error", async () => {
    const registry = createRegistry(cliKitModule);
    const call = async (input: unknown) => outputValue(await invokePath(["cli", "parse"], { argv: ["run"], commands: [{ path: ["run"], input }] }, { registry }), ["cli", "parse"]);
    await expect(call({ properties: { a: { allOf: 3 } } })).rejects.toThrow(/properties\.a\.allOf needs a list/);
    await expect(call({ properties: { a: true } })).resolves.toMatchObject({ found: true });
  });
});
