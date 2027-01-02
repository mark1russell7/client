/**
 * The flags and the values of a command line, for the schemas and the spellings that a program
 * rarely has: a literal, a union of objects, a reference, a tuple, null, a `bigint`, a `Date`,
 * names of `Object.prototype`, and short flags with a value in the same word.
 */

import { describe, expect, it } from "vitest";
import * as z from "zod";
import { procedure } from "../test/fakes.js";
import { parseCommandLine, parseLeadingGlobals, procedureFlags, type GlobalFlag, type ParseOptions } from "./args.js";
import { CommandLineError, commandLineOf } from "./argv.js";
import { extractSchemaFields, fieldTypeOf, takesOtherFields, type CLIMeta, type CommandLike } from "./fields.js";

const GLOBALS: readonly GlobalFlag[] = [
  { long: "json", short: "j", takesValue: false, description: "JSON" },
  { long: "help", short: "h", takesValue: false, description: "Help" },
  { long: "format", short: "f", takesValue: true, description: "Format" },
];
const OPTIONS: ParseOptions = { name: "tool", globals: GLOBALS };

/** The parse of the words after the command `run` with this schema. */
function parse(schema: z.ZodTypeAny, words: readonly string[], meta: CLIMeta = {}, options: Partial<ParseOptions> = {}) {
  const { input, errors, globals } = parseCommandLine(["run", ...words], [procedure(["run"], schema, meta)], { ...OPTIONS, ...options });
  return { input, errors, globals };
}

/** A command without a schema: each flag goes through. */
const untyped: CommandLike = { path: ["run"], metadata: { shorts: { port: "p" } } };
const parseUntyped = (words: readonly string[]) => parseCommandLine(["run", ...words], [untyped], OPTIONS);

const codeOf = (action: () => unknown): string | undefined => {
  try {
    action();
  } catch (error) {
    return error instanceof CommandLineError ? error.code : String(error);
  }
  return undefined;
};

describe("the types of the fields", () => {
  it("takes a boolean literal as a flag without a value", () => {
    const schema = z.object({ confirm: z.literal(true), name: z.string().optional() });
    expect(parse(schema, ["--confirm", "--name", "x"])).toMatchObject({ input: { confirm: true, name: "x" }, errors: [] });
    expect(parse(schema, ["--no-confirm"]).input).toEqual({ confirm: false });
    expect(parse(z.object({ confirm: z.literal(true) }), ["-c"], { shorts: { confirm: "c" } }).input).toEqual({ confirm: true });
    expect(commandLineOf(procedure(["run"], schema), { confirm: true })).toEqual(["run", "--confirm"]);
  });

  it("gives the fields of each member of a union, and requires a field only when each member does", () => {
    const schema = z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("file"), path: z.string(), size: z.number() }),
      z.object({ kind: z.literal("url"), url: z.string(), size: z.string().describe("The size") }),
    ]);
    const fields = extractSchemaFields(schema).map(({ name, required, fieldType, description }) => ({ name, required, fieldType, description }));
    expect(fields).toEqual([
      { name: "kind", required: true, fieldType: { kind: "enum", values: ["file", "url"] }, description: undefined },
      { name: "path", required: false, fieldType: { kind: "string" }, description: undefined },
      { name: "size", required: true, fieldType: { kind: "union", options: [{ kind: "number" }, { kind: "string" }] }, description: "The size" },
      { name: "url", required: false, fieldType: { kind: "string" }, description: undefined },
    ]);
    expect(parse(schema, ["--kind=url", "--url=u"])).toMatchObject({ input: { kind: "url", url: "u" }, errors: [] });
  });

  it("keeps the default of a union field only when each member has it", () => {
    const member = (kind: string, limit: z.ZodTypeAny) => z.object({ kind: z.literal(kind), limit });
    const defaultOf = (schema: z.ZodTypeAny) => extractSchemaFields(schema).find((field) => field.name === "limit")?.defaultValue;
    expect(defaultOf(z.union([member("a", z.number().default(5)), member("b", z.number().default(5))]))).toBe(5);
    expect(defaultOf(z.union([member("a", z.number().default(5)), member("b", z.number().default(6))]))).toBeUndefined();
  });

  it("follows a reference to a registered schema, also one that holds itself", () => {
    const Color = z.enum(["red", "blue"]).meta({ id: "CliKitColor" });
    interface Tree {
      name: string;
      child?: Tree | undefined;
    }
    const Tree: z.ZodType<Tree> = z.object({ name: z.string(), get child() { return Tree.optional(); } }).meta({ id: "CliKitTree" });
    const schema = z.object({ first: Color, second: Color.describe("The second color"), sizes: z.array(Color), tree: Tree });
    const fields = new Map(extractSchemaFields(schema).map((field) => [field.name, field]));
    expect(fields.get("first")?.fieldType).toEqual({ kind: "enum", values: ["red", "blue"] });
    expect(fields.get("second")).toMatchObject({ description: "The second color", fieldType: { kind: "enum" } });
    expect(fields.get("sizes")?.fieldType).toMatchObject({ kind: "array", item: { kind: "enum" } });
    expect(fields.get("tree")?.fieldType.kind).toBe("object");
  });

  it("ends at a value that holds itself in a list, a record or a union", () => {
    // The JSON value: each list and each record holds the same value again
    const json = z.json().meta({ id: "CliKitJson" });
    const [field] = extractSchemaFields(z.object({ value: json }));
    expect(field?.fieldType.kind).toBe("union");
    expect(JSON.stringify(field?.fieldType).length).toBeLessThan(1000);
    const nested = { type: "object", properties: { deep: {} as Record<string, unknown> } };
    for (let level = 0; level < 20_000; level += 1) nested.properties.deep = { type: "array", items: nested.properties.deep };
    expect(extractSchemaFields(nested).map((found) => found.fieldType.kind)).toEqual(["array"]);
  });

  it("gives the type any to a reference that names nothing or names itself", () => {
    const schema = { type: "object", properties: { lost: { $ref: "#/definitions/No" }, far: { $ref: "https://example.com/x" }, loop: { $ref: "#/definitions/Loop" } }, definitions: { Loop: { $ref: "#/definitions/Loop" } } };
    expect(extractSchemaFields(schema).map((field) => field.fieldType.kind)).toEqual(["any", "any", "any"]);
  });

  it("reads a bigint and a Date, which have no JSON Schema", () => {
    const schema = z.object({ big: z.bigint().optional(), at: z.date().optional(), when: z.coerce.date().optional() });
    expect(parse(schema, ["--big=9007199254740993", "--at=2026-01-02T03:04:05Z"])).toMatchObject({
      input: { big: 9007199254740993n, at: new Date("2026-01-02T03:04:05Z") },
      errors: [],
    });
    expect(parse(schema, ["--big="]).errors).toEqual(['--big needs a whole number, not ""']);
    expect(parse(schema, ["--at=never"]).errors).toEqual(['--at needs a date, not "never"']);
    expect(schema.safeParse(parse(schema, ["--when=2026-01-02"]).input).success).toBe(true);
    const at = new Date("2026-01-02T03:04:05.006Z");
    const command = procedure(["run"], schema);
    expect(parseCommandLine(commandLineOf(command, { big: 2n ** 80n, at }), [command], OPTIONS).input).toEqual({ big: 2n ** 80n, at });
  });

  it("reads a bigint and a Date that take null, or that are in a list, a record, a tuple or a union", () => {
    const schema = z.object({
      big: z.bigint().nullable().optional(),
      at: z.date().nullish(),
      ids: z.array(z.bigint()).optional(),
      days: z.array(z.date()).optional(),
      sizes: z.record(z.string(), z.bigint()).optional(),
      pair: z.tuple([z.string(), z.bigint()]).rest(z.date()).optional(),
      since: z.union([z.date(), z.number(), z.null()]).optional(),
      limit: z.union([z.bigint(), z.null()]).optional(),
    });
    const day = new Date("2026-01-02T00:00:00.000Z");
    const good: readonly [string[], Record<string, unknown>][] = [
      [["--big=null", "--at=null", "--limit=null", "--since=null"], { big: null, at: null, limit: null, since: null }],
      [["--big=5", "--at=2026-01-02", "--limit=7"], { big: 5n, at: day, limit: 7n }],
      [["--ids=5", "--ids=6", "--days=2026-01-02"], { ids: [5n, 6n], days: [day] }],
      [['--ids=[5,"9007199254740993"]', '--days=["2026-01-02"]'], { ids: [5n, 9007199254740993n], days: [day] }],
      [["--sizes", "a=1", "--sizes", '{"b":2}'], { sizes: { a: 1n, b: 2n } }],
      [["--pair=a", "--pair=2", "--pair=2026-01-02"], { pair: ["a", 2n, day] }],
      [["--since=5"], { since: 5 }],
      [["--since=2026-01-02"], { since: day }],
    ];
    const command = procedure(["run"], schema);
    for (const [words, input] of good) {
      expect(parse(schema, words), words.join(" ")).toMatchObject({ input, errors: [] });
      expect(schema.safeParse(input).success).toBe(true);
      expect(parseCommandLine(commandLineOf(command, input), [command], OPTIONS).input, words.join(" ")).toEqual(input);
    }
    expect(parse(schema, ["--ids=x"]).errors).toEqual(['--ids needs a whole number, not "x"']);
    // A wrong value in a JSON list stays as it is, and the schema names it
    expect(parse(schema, ['--ids=["x",1.5]', '--days=["never"]']).input).toEqual({ ids: ["x", 1.5], days: ["never"] });
  });

  it("reads a bigint and a Date in a list of a union, and takes the members of a union in order", () => {
    const schema = z.object({
      since: z.array(z.union([z.date(), z.number()])).optional(),
      some: z.array(z.union([z.bigint(), z.boolean()])).optional(),
      named: z.record(z.string(), z.union([z.bigint(), z.boolean()])).optional(),
      texts: z.array(z.union([z.bigint(), z.string()])).optional(),
      at: z.union([z.date(), z.array(z.date())]).optional(),
      days: z.union([z.array(z.date()), z.number()]).optional(),
    });
    const day = new Date("2026-01-02T00:00:00.000Z");
    expect(parse(schema, ['--since=["2026-01-02",5]']).input).toEqual({ since: [day, 5] });
    expect(parse(schema, ["--since=2026-01-02", "--since=5"]).input).toEqual({ since: [day, 5] });
    expect(parse(schema, ['--some=["5",true]', '--named={"a":"6","b":false}']).input).toEqual({ some: [5n, true], named: { a: 6n, b: false } });
    // A member that takes the text as it is comes first
    expect(parse(schema, ['--texts=["5"]']).input).toEqual({ texts: ["5"] });
    expect(parse(schema, ["--at=2026-01-02"]).input).toEqual({ at: day });
    expect(parse(schema, ['--at=["2026-01-02"]']).input).toEqual({ at: [day] });
    expect(parse(schema, ["--days=5"]).input).toEqual({ days: 5 });
    const command = procedure(["run"], schema);
    for (const input of [{ since: [day, 5] }, { some: [5n, true] }, { named: { a: 6n } }, { at: day }, { at: [day] }]) {
      expect(parse(schema, commandLineOf(command, input).slice(1)).input).toEqual(input);
    }
  });

  it("keeps the type of a field next to a member of a union that has no fields", () => {
    const schema = z.union([z.object({ id: z.bigint() }), z.object({})]);
    expect(parse(schema, ["--id=5"]).input).toEqual({ id: 5n });
  });

  it("reads a bigint and a Date in the members of a union of objects", () => {
    const schema = z.union([
      z.object({ kind: z.literal("size"), value: z.bigint(), same: z.bigint() }),
      z.object({ kind: z.literal("day"), value: z.date(), same: z.bigint() }),
    ]);
    const types = new Map(extractSchemaFields(schema).map((field) => [field.name, field.type]));
    expect([types.get("value"), types.get("same")]).toEqual(["bigint|date", "bigint"]);
    expect(parse(schema, ["--kind=size", "--value=5", "--same=6"]).input).toEqual({ kind: "size", value: 5n, same: 6n });
    expect(parse(schema, ["--kind=day", "--value=2026-01-02", "--same=6"]).input).toEqual({ kind: "day", value: new Date("2026-01-02"), same: 6n });
  });

  it("converts each item of a tuple by the type of its place", () => {
    const schema = z.object({ size: z.tuple([z.string(), z.number()]), rest: z.tuple([z.string()]).rest(z.number()).optional() });
    expect(parse(schema, ["--size", "01", "--size", "01"]).input).toEqual({ size: ["01", 1] });
    expect(parse(schema, ["--size", "01,02"], { separators: { size: "," } }).input).toEqual({ size: ["01", 2] });
    expect(parse(schema, ["01", "02"], { args: ["size"] }).input).toEqual({ size: ["01", 2] });
    expect(parse(schema, ["--rest=1", "--rest=2", "--rest=3"]).input).toEqual({ rest: ["1", 2, 3] });
    const command = procedure(["run"], schema, { args: ["size"] });
    expect(commandLineOf(command, { size: ["01", 2] })).toEqual(["run", "--", "01", "2"]);
  });

  it("reads the word null for a field that takes null, and keeps it as text in a text field", () => {
    const schema = z.object({ limit: z.number().nullable().optional(), name: z.string().nullable().optional(), plain: z.number().optional() });
    expect(parse(schema, ["--limit=null", "--name=null"]).input).toEqual({ limit: null, name: "null" });
    expect(parse(schema, ["--plain=null"]).errors).toHaveLength(1);
    const command = procedure(["run"], schema);
    expect(commandLineOf(command, { limit: null })).toEqual(["run", "--limit=null"]);
    expect(codeOf(() => commandLineOf(command, { name: null }))).toBe("NOT_EXACT");
  });

  it("refuses a number that loses digits or has no end", () => {
    const schema = z.object({ id: z.number() });
    expect(parse(schema, ["--id=9007199254740993"]).errors).toEqual(['--id needs a number that JavaScript can hold exactly, not "9007199254740993"']);
    expect(parse(schema, ["--id=1e999"]).errors).toHaveLength(1);
    for (const text of ["9007199254740991", "1152921504606846976", "123456789012345680000", "0.1", "-5", "1e21"]) {
      expect(parse(schema, [`--id=${text}`])).toMatchObject({ input: { id: Number(text) }, errors: [] });
    }
  });

  it("checks an enum in a union when the program asks for the check of the values", () => {
    const schema = z.object({ level: z.union([z.enum(["low", "high"]), z.number()]) });
    expect(parse(schema, ["--level=mid"], {}, { checkValues: true }).errors).toEqual(['--level needs low|high or number, not "mid"']);
    for (const text of ["low", "3"]) expect(parse(schema, [`--level=${text}`], {}, { checkValues: true }).errors).toEqual([]);
  });

  it("reads a schema with nested type lists and with one type two times in a short time", () => {
    let node: Record<string, unknown> = { type: "string" };
    for (let depth = 0; depth < 40; depth++) node = { type: ["array", "array", "string"], items: node };
    let twice: Record<string, unknown> = { type: "string" };
    for (let depth = 0; depth < 40; depth++) twice = { anyOf: [twice, twice, { type: "number" }] };
    const busy = process.cpuUsage();
    expect(fieldTypeOf(node).kind).toBe("union");
    expect(fieldTypeOf(twice).kind).toBe("union");
    expect(process.cpuUsage(busy).user / 1000).toBeLessThan(2000);
  });

  it("tells whether a schema takes other fields", () => {
    expect(takesOtherFields(z.object({ a: z.string() }))).toBe(false);
    expect(takesOtherFields(z.strictObject({ a: z.string() }))).toBe(false);
    expect(takesOtherFields(z.looseObject({ a: z.string() }))).toBe(true);
    expect(takesOtherFields(z.record(z.string(), z.string()))).toBe(true);
  });
});

describe("the names of the flags", () => {
  it("keeps the exact name of each field when two fields have the same kebab-case name", () => {
    for (const shape of [{ dryRun: z.string(), "dry-run": z.string() }, { "dry-run": z.string(), dryRun: z.string() }]) {
      expect(parse(z.object(shape), ["--dry-run=a", "--dryRun=b"]).input).toEqual({ "dry-run": "a", dryRun: "b" });
    }
  });

  it("gives a short letter to the field that has the name in kebab-case", () => {
    expect(parse(z.object({ dryRun: z.boolean() }), ["-n"], { shorts: { "dry-run": "n" } }).input).toEqual({ dryRun: true });
  });

  it("reads fields with the names of Object.prototype", () => {
    const schema = z.object({ constructor: z.array(z.string()), toString: z.record(z.string(), z.string()) });
    expect(parse(schema, ["--constructor=a", "--constructor=b", "--toString", "k=v"])).toMatchObject({ errors: [] });
    const { input } = parse(schema, ["--constructor=a", "--constructor=b", "--toString", "k=v"]);
    expect(Object.entries(input)).toEqual([["constructor", ["a", "b"]], ["toString", { k: "v" }]]);
  });

  it("never sets the prototype of the input or of a record", () => {
    const parsed = parseUntyped(['--__proto__={"admin":true}']);
    expect(parsed.problems.map((problem) => problem.code)).toEqual(["UNKNOWN_FLAG"]);
    expect((parsed.input as { admin?: boolean }).admin).toBeUndefined();
    const { input } = parse(z.object({ env: z.record(z.string(), z.string()) }), ["--env", "__proto__=x", "--env", "a=b"]);
    expect(Object.getPrototypeOf(input["env"])).toBe(Object.prototype);
    expect(Object.keys(input["env"] as object)).toEqual(["__proto__", "a"]);
    expect(codeOf(() => commandLineOf(untyped, JSON.parse('{"__proto__":1}') as Record<string, unknown>))).toBe("BAD_NAME");
  });

  it("gives the types of its result to a caller", () => {
    const flags = procedureFlags(procedure(["run"], z.object({ only: z.array(z.string()) }), { separators: { only: "," } }));
    expect(flags.long.get("only")).toEqual({ field: "only", type: { kind: "array", item: { kind: "string" } }, separator: "," });
  });
});

describe("the short flags", () => {
  const schema = z.object({ message: z.string().optional(), all: z.boolean().optional(), force: z.boolean().optional() });
  const meta = { shorts: { message: "m", all: "a", force: "F" } };

  it("keeps the empty text after the equals sign", () => {
    expect(parse(schema, ["-m=", "-a"], meta)).toMatchObject({ input: { message: "", all: true }, errors: [] });
  });

  it("keeps an equals sign inside an attached value", () => {
    expect(parse(schema, ["-mkey=value"], meta).input).toEqual({ message: "key=value" });
    expect(parse(schema, ["-aFm=a=b"], meta).input).toEqual({ all: true, force: true, message: "a=b" });
  });

  it("gives the value after the equals sign to the last boolean flag of a word", () => {
    expect(parse(schema, ["-aF=false"], meta).input).toEqual({ all: true, force: false });
  });

  it("reads the same spellings before the command and after it", () => {
    const command = procedure(["run"], schema, meta);
    for (const words of [["-fjson"], ["-f=json"], ["-f", "json"], ["-jfjson"], ["-jh"]]) {
      const before = parseCommandLine([...words, "run"], [command], OPTIONS);
      const after = parseCommandLine(["run", ...words], [command], OPTIONS);
      expect(before.errors).toEqual([]);
      expect({ path: before.path, globals: before.globals }).toEqual({ path: after.path, globals: after.globals });
    }
  });

  it("names the letter that is no flag", () => {
    expect(parseLeadingGlobals(["-jx"], { globals: GLOBALS }).problems).toMatchObject([{ code: "UNKNOWN_GLOBAL", flag: "-x" }]);
    expect(parse(schema, ["-ax"], meta).errors).toEqual(["Unknown option -x in -ax"]);
  });
});

describe("a global flag inside the command path", () => {
  const commands = [procedure(["job", "status"], z.object({ id: z.string() }), { args: ["id"] }), procedure(["fs", "read"], z.object({ format: z.string().optional() })), procedure(["fs", "read", "json"], z.object({}))];

  it("is read between two words of a group", () => {
    for (const words of [["job", "--json", "status", "j1"], ["job", "-f", "table", "status", "j1"]]) {
      expect(parseCommandLine(words, commands, OPTIONS)).toMatchObject({ path: ["job", "status"], input: { id: "j1" }, errors: [] });
    }
    expect(parseCommandLine(["job", "--json", "status", "j1"], commands, OPTIONS).globals).toEqual({ json: true });
  });

  it("stays a flag of the command after a word that names a command", () => {
    expect(parseCommandLine(["fs", "read", "--format", "json"], commands, OPTIONS)).toMatchObject({ path: ["fs", "read"], input: { format: "json" }, globals: {} });
  });

  it("gives a problem for a flag that is not global", () => {
    expect(parseCommandLine(["job", "--bogus"], commands, OPTIONS).errors).toEqual(["Unknown option for tool job: --bogus"]);
  });
});

describe("many values", () => {
  it("reads a flag that is there 100,000 times in linear time", () => {
    const schema = z.object({ tag: z.array(z.string()).optional(), env: z.record(z.string(), z.string()).optional() });
    const words = Array.from({ length: 100_000 }, (_, k) => (k % 2 === 0 ? `--tag=${String(k)}` : `--env=k${String(k)}=v`));
    // The time of the processor: a wait behind other programs does not count
    const busy = process.cpuUsage();
    const { input } = parse(schema, words);
    // The copy of the list for each flag took more than a minute
    expect(process.cpuUsage(busy).user / 1000).toBeLessThan(10_000);
    expect((input["tag"] as string[]).length).toBe(50_000);
    expect(Object.keys(input["env"] as object)).toHaveLength(50_000);
  }, 120_000);

  it("adds to a list that came as a JSON array", () => {
    const schema = z.object({ tag: z.array(z.string()) });
    expect(parse(schema, ['--tag=["a","b"]', "--tag=c"]).input).toEqual({ tag: ["a", "b", "c"] });
  });
});

describe("the command line of an input with no exact text", () => {
  it("refuses a number that JSON writes as null, also inside a list", () => {
    const command = procedure(["run"], z.object({ values: z.array(z.number()), any: z.unknown() }));
    for (const input of [{ values: [1, NaN] }, { values: [Infinity] }, { any: { deep: [NaN] } }]) {
      expect(codeOf(() => commandLineOf(command, input))).toBe("NOT_EXACT");
      expect(codeOf(() => commandLineOf(untyped, input))).toBe("NOT_EXACT");
    }
    expect(commandLineOf(command, { values: [0, -0.5] })).toEqual(["run", "--values=[0,-0.5]"]);
  });

  it("refuses a value of an untyped command that has no JSON text", () => {
    expect(codeOf(() => commandLineOf(untyped, { big: { deep: 1n } }))).toBe("NOT_EXACT");
    expect(commandLineOf(untyped, { big: 1n })).toEqual(["run", "--big=1"]);
  });
});
