/**
 * The OpenRPC document and the typed TypeScript SDK of a manifest (roadmap R23).
 *
 * The golden files are in test/golden: `openrpc.json` and `sdk.ts`, from the manifest of a small
 * registry of test procedures. To accept an intended change, start `npx vitest run -u` in this
 * package and review the diff. The type check of the tests (`tsconfig.test.json`, in `pnpm typecheck`)
 * examines `sdk.ts` with the strict configuration of the package. A second test writes the SDK of
 * the core procedures to a temporary folder and type-checks it with the TypeScript of the package.
 */

import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import * as z from "zod";
import {
  ProcedureRegistry,
  allCoreProcedures,
  anySchema,
  defineProcedure,
  describeRegistry,
  metaProcedures,
  type AnyProcedure,
  type ProcedureContext,
  type ProcedureEntry,
  type ProcedureManifest,
  type ProcedureSchema,
} from "@procedures/client/browser";
import { schemaToType, toTypeScriptSdk } from "./typescript-sdk.js";
import { OPENRPC_VERSION, toOpenRpc } from "./openrpc.js";
import { SdkOpenrpcInputSchema, SdkOpenrpcOutputSchema } from "./types.js";
import { compilerModule } from "./module.js";
import { makeHarness } from "../test/harness.js";
import type { SdkOpenrpcOutput, SdkTypescriptOutput } from "./types.js";

const packageDir = join(dirname(fileURLToPath(import.meta.url)), "..");

function procedure(path: string[], input: ProcedureSchema, output: ProcedureSchema, metadata: Record<string, unknown>): AnyProcedure {
  return defineProcedure({ path, input, output, metadata, handler: async () => undefined }) as AnyProcedure;
}

/** A small registry: objects, optional and quoted names, enums, unions, records, a namespace that is also a procedure. */
function testRegistry(): ProcedureRegistry {
  const registry = new ProcedureRegistry();
  const procedures = [
    procedure(
      ["files", "read"],
      z.object({ path: z.string().describe("The path of the file"), encoding: z.enum(["utf8", "base64"]).optional().describe("The encoding of the content") }),
      z.object({ content: z.string(), size: z.number().int().describe("The size in bytes") }),
      { description: "Read a file", tags: ["fs"], effects: { reads: ["fs"], writes: [] } },
    ),
    procedure(
      ["files", "write"],
      z.object({ path: z.string(), content: z.string(), "mode-bits": z.number().int().optional(), "2fa": z.boolean().optional() }),
      z.object({ written: z.literal(true) }),
      { description: "Write a file. A comment end */ in a description stays in the comment.", effects: { reads: [], writes: ["fs"], destructive: true } },
    ),
    procedure(["math", "add"], z.object({ a: z.number(), b: z.number() }), z.number(), { description: "Add two numbers", effects: { reads: [], writes: [] } }),
    procedure(
      ["jobs", "list"],
      z.object({ state: z.enum(["queued", "done"]).optional() }),
      z.array(z.object({ id: z.string(), state: z.union([z.literal("queued"), z.literal("done")]).nullable() })),
      { description: "List the jobs" },
    ),
    procedure(["jobs", "list", "count"], z.object({}), z.object({ count: z.number().int() }), { description: "Count the jobs" }),
    procedure(["config", "get"], z.object({ key: z.string() }), z.record(z.string(), z.string()), {}),
    procedure(["misc", "any"], anySchema, anySchema, { deprecated: true }),
    procedure(["misc", "old"], anySchema, anySchema, { description: "Use misc.any", deprecated: true }),
    procedure(["files", "watch"], z.object({ path: z.string() }), z.object({ event: z.string() }), { description: "Watch a file", stream: { unbounded: true } }),
  ];
  for (const entry of procedures) registry.register(entry);
  return registry;
}

/** An entry of a manifest with the schemas of a test. */
function entryOf(path: string[], schemas: Partial<ProcedureEntry>): ProcedureEntry {
  return { path, key: path.join("."), dataDriven: false, runtime: false, hasHandler: true, ...schemas };
}

const manifestWith = (procedures: ProcedureEntry[]): ProcedureManifest => ({ format: "procedures.manifest/1", hash: "0000000000000000", procedures });

const text = { type: "string" };
const count = { type: "number" };
const object = (properties: Record<string, unknown>, required: string[] = []): Record<string, unknown> => ({ type: "object", properties, required, additionalProperties: false });

/** The manifest of the golden SDK: the small registry, and entries with references, tuples and two paths with one name. */
function sdkManifest(): ProcedureManifest {
  const manifest = describeRegistry(testRegistry());
  const range = object({ from: count, to: count }, ["from"]);
  const more = [
    entryOf(["tree", "walk"], {
      // The schema names itself with "#", and its definitions name each other
      input: {
        ...object({ root: { $ref: "#/definitions/Node" }, next: { $ref: "#" }, "line range": { $ref: "#/definitions/line%20range" } }, ["root"]),
        definitions: { Node: object({ name: text, children: { type: "array", items: { $ref: "#/definitions/Node" } } }, ["name"]), "line range": range },
      },
      output: { allOf: [{ $ref: "#/$defs/Loop" }], $defs: { Loop: { anyOf: [{ $ref: "#/$defs/Loop" }, text] } } },
    }),
    entryOf(["tree", "root"], {
      input: { $ref: "#/$defs/All", $defs: { All: object({ depth: count }) } },
      output: { type: "array", items: [text, { anyOf: [text, count] }], minItems: 1, additionalItems: false },
    }),
    // A segment that sets the prototype in an object literal, and a description with a line separator
    entryOf(["__proto__", "get"], { input: object({}), output: text, description: "Get\u2028a value" }),
    entryOf(["a", "b"], { input: object({}), output: text }),
    entryOf(["a-b"], { input: object({}), output: count }),
  ];
  return { ...manifest, procedures: [...manifest.procedures, ...more] };
}

describe("schemaToType", () => {
  it("writes objects with required and optional properties, and quotes the names that are not identifiers", () => {
    const type = schemaToType({
      type: "object",
      properties: { a: { type: "string", description: "The a" }, "b-c": { type: "integer" }, d: { type: "array", items: { type: "boolean" } } },
      required: ["a"],
    });
    expect(type).toBe(['{', "  /** The a */", "  a: string;", '  "b-c"?: number | undefined;', "  d?: Array<boolean> | undefined;", "}"].join("\n"));
  });

  it("writes enum, const, anyOf, oneOf, type lists and null as unions", () => {
    expect(schemaToType({ enum: ["x", 1, true, null] })).toBe('"x" | 1 | true | null');
    expect(schemaToType({ const: "fixed" })).toBe('"fixed"');
    expect(schemaToType({ anyOf: [{ type: "string" }, { type: "null" }] })).toBe("string | null");
    expect(schemaToType({ oneOf: [{ type: "number" }, { type: "string" }] })).toBe("number | string");
    expect(schemaToType({ type: ["string", "null"] })).toBe("string | null");
  });

  it("writes additionalProperties as an index signature", () => {
    expect(schemaToType({ type: "object", additionalProperties: { type: "string" } })).toBe("{\n  [key: string]: string;\n}");
    expect(schemaToType({ type: "object", properties: { a: { type: "number" } }, required: ["a"], additionalProperties: {} })).toBe(
      "{\n  a: number;\n  [key: string]: unknown;\n}",
    );
    // An index signature must agree with each property, so a typed index with properties becomes unknown
    expect(schemaToType({ type: "object", properties: { a: { type: "number" } }, additionalProperties: { type: "string" } })).toContain("[key: string]: unknown;");
    expect(schemaToType({ type: "object", properties: {}, additionalProperties: false })).toBe("Record<string, never>");
    expect(schemaToType({ type: "object" })).toBe("{\n  [key: string]: unknown;\n}");
  });

  it("writes unknown for each other schema", () => {
    for (const schema of [undefined, true, {}, { $ref: "#/definitions/x" }, { allOf: [{}] }, { not: {} }, { const: { a: 1 } }]) {
      expect(schemaToType(schema)).toBe("unknown");
    }
    expect(schemaToType({ type: "array" })).toBe("Array<unknown>");
    expect(schemaToType(false)).toBe("never");
  });

  it("writes a tuple with its rest, in the draft-07 form and in the 2020-12 form", () => {
    const both = (list: unknown[], rest: unknown, minItems?: number): string[] =>
      [
        { type: "array", prefixItems: list, items: rest, minItems },
        { type: "array", items: list, additionalItems: rest, minItems },
      ].map((schema) => schemaToType(schema));
    expect(both([count, text], false, 2)).toEqual(Array(2).fill("[number, string]"));
    expect(both([count], text, 1)).toEqual(Array(2).fill("[number, ...Array<string>]"));
    expect(both([count, { type: ["string", "null"] }], false, 1)).toEqual(Array(2).fill("[number, (string | null)?]"));
    // Absent minItems: each item can be absent. An absent rest: each other item can be there
    expect(both([count], undefined)).toEqual(Array(2).fill("[number?, ...Array<unknown>]"));
    // The schemas that zod writes
    const jsonSchema = (schema: z.ZodType): unknown => z.toJSONSchema(schema, { target: "draft-7" });
    expect(schemaToType(jsonSchema(z.tuple([z.number(), z.string()])))).toBe("[number, string]");
    expect(schemaToType(jsonSchema(z.tuple([z.number()], z.string())))).toBe("[number, ...Array<string>]");
    expect(schemaToType(jsonSchema(z.tuple([z.number(), z.string().optional()])))).toBe("[number, string?]");
  });

  it("writes an intersection for the keywords beside anyOf, oneOf and allOf", () => {
    const base = { type: "object", properties: { id: text }, required: ["id"] };
    const one = { type: "object", properties: { a: count }, required: ["a"] };
    expect(schemaToType({ ...base, anyOf: [one, { type: "null" }] })).toBe("{\n  id: string;\n} & ({\n  a: number;\n} | null)");
    expect(schemaToType({ ...base, allOf: [one] })).toBe("{\n  id: string;\n} & {\n  a: number;\n}");
    expect(schemaToType({ anyOf: [text, count], oneOf: [text, { type: "null" }] })).toBe("(string | number) & (string | null)");
    // A list with no types adds nothing to the base
    expect(schemaToType({ ...base, anyOf: [{ required: ["id"] }, {}] })).toBe("{\n  id: string;\n}");
    expect(schemaToType({ ...base, anyOf: [] , allOf: [false] })).toBe("never");
  });

  it("writes each required name with no property, and an index signature for patternProperties", () => {
    expect(schemaToType({ type: "object", properties: { a: text }, required: ["a", "b-c"] })).toBe('{\n  a: string;\n  "b-c": unknown;\n}');
    expect(schemaToType({ type: "object", required: ["a"], additionalProperties: count })).toBe("{\n  a: number;\n  [key: string]: number;\n}");
    expect(schemaToType({ type: "object", patternProperties: { "^x-": text, "^y-": count }, additionalProperties: false })).toBe("{\n  [key: string]: string | number;\n}");
    expect(schemaToType({ type: "object", patternProperties: { "^x-": text }, additionalProperties: count })).toBe("{\n  [key: string]: string | number;\n}");
    for (const named of [{ properties: { a: count } }, { required: ["a"] }]) {
      expect(schemaToType({ type: "object", ...named, patternProperties: { "^x-": text }, additionalProperties: false })).toContain("[key: string]: unknown;");
    }
  });
});

describe("toOpenRpc", () => {
  it("gives one method for each procedure, as a deterministic JSON document (golden)", async () => {
    const manifest = describeRegistry(testRegistry());
    const document = toOpenRpc(manifest);
    const text = `${JSON.stringify(document, null, 2)}\n`;
    await expect(text).toMatchFileSnapshot("../test/golden/openrpc.json");
    // The document is JSON: the text gives the same document back, and a second call gives the same text
    expect(JSON.parse(text)).toEqual(document);
    expect(`${JSON.stringify(toOpenRpc(describeRegistry(testRegistry())), null, 2)}\n`).toBe(text);
    expect(document.openrpc).toBe(OPENRPC_VERSION);
    expect(document.info).toEqual({ title: "Procedures", version: manifest.hash });
    expect(document.methods.map((method) => method.name)).toEqual([
      "config.get",
      "files.read",
      "files.watch",
      "files.write",
      "jobs.list",
      "jobs.list.count",
      "math.add",
      "misc.any",
      "misc.old",
    ]);
    for (const method of document.methods) {
      expect(method.params).toHaveLength(1);
      expect(method.params[0]).toMatchObject({ name: "input", required: true });
      expect(method.result.name).toBe("output");
      expect(typeof method.result.schema).toBe("object");
    }
    expect(document.methods.find((method) => method.name === "files.write")!["x-effects"]).toEqual({ reads: [], writes: ["fs"], destructive: true });
    expect(document.methods.find((method) => method.name === "jobs.list")!["x-effects"]).toBeUndefined();
    expect(document.methods.find((method) => method.name === "misc.any")!.deprecated).toBe(true);
    expect(document.methods.filter((method) => method["x-unbounded-stream"]).map((method) => method.name)).toEqual(["files.watch"]);
    // The output schema of the procedure sdk.openrpc keeps each field of the document
    expect(SdkOpenrpcOutputSchema.parse(document)).toEqual(document);
  });

  it("gives the same document and the same SDK for each order of the procedures", () => {
    const manifest = sdkManifest();
    const [first, second, ...rest] = manifest.procedures;
    for (const procedures of [[...manifest.procedures].reverse(), [second!, ...rest, first!]]) {
      expect(JSON.stringify(toOpenRpc({ ...manifest, procedures }))).toBe(JSON.stringify(toOpenRpc(manifest)));
      expect(toTypeScriptSdk({ ...manifest, procedures })).toBe(toTypeScriptSdk(manifest));
    }
  });

  it("keeps the meaning of a boolean schema", () => {
    // The type of a manifest has no boolean schema, but JSON Schema has it
    const schemas = { input: true, output: false } as unknown as Partial<ProcedureEntry>;
    const [method] = toOpenRpc(manifestWith([entryOf(["host", "stop"], schemas)])).methods;
    expect(method!.params[0].schema).toEqual({});
    expect(method!.result.schema).toEqual({ not: {} });
  });

  it("takes the title, the version and the description from the options", () => {
    const document = toOpenRpc(describeRegistry(testRegistry()), { title: "Jobs", version: "1.0.0", description: "The jobs of a host" });
    expect(document.info).toEqual({ title: "Jobs", version: "1.0.0", description: "The jobs of a host" });
  });
});

describe("toTypeScriptSdk", () => {
  it("writes the types and the methods of each procedure (golden), and the methods call the client", async () => {
    const code = toTypeScriptSdk(sdkManifest(), { streams: true });
    await expect(code).toMatchFileSnapshot("../test/golden/sdk.ts");
    expect(code).toContain("export type FilesReadInput = {");
    expect(code).toContain('  "mode-bits"?: number | undefined;');
    expect(code).toContain("export type JobsListOutput = Array<{");
    expect(code).toContain('state: "queued" | "done" | null;');
    expect(code).toContain("export type ConfigGetOutput = {\n  [key: string]: string;\n};");
    expect(code).toContain("Write a file. A comment end *\\/ in a description stays in the comment.");

    const { createSdk } = await import("../test/golden/sdk.js");
    const calls: Array<[string[], unknown]> = [];
    const sdk = createSdk({
      call: async (path, input) => {
        calls.push([path, input]);
        return path.join(".");
      },
    });
    expect(await sdk.math.add({ a: 1, b: 2 })).toBe("math.add");
    await sdk.jobs.list();
    await sdk.jobs.list.count();
    await sdk.files.write({ path: "p", content: "c", "mode-bits": 420 });
    expect(calls).toEqual([
      [["math", "add"], { a: 1, b: 2 }],
      [["jobs", "list"], {}],
      [["jobs", "list", "count"], {}],
      [["files", "write"], { path: "p", content: "c", "mode-bits": 420 }],
    ]);
    // The segment __proto__ is a member of the SDK, and it is not its prototype
    expect(Object.keys(sdk)).toContain("__proto__");
    expect(Object.getPrototypeOf(sdk)).toBe(Object.prototype);
    expect(code).toContain("/** Get a value */");
  });

  it("writes one named type for each definition, and the references name it", () => {
    const code = toTypeScriptSdk(sdkManifest());
    expect(code).toContain("  root: TreeWalkInput_Node;");
    expect(code).toContain("  next?: TreeWalkInput | undefined;");
    expect(code).toContain('  "line range"?: TreeWalkInput_LineRange | undefined;');
    expect(code).toContain("  children?: Array<TreeWalkInput_Node> | undefined;");
    // A type that is only itself is an error of TypeScript
    expect(code).toContain("export type TreeWalkOutput_Loop = unknown;");
    expect(code).toContain("export type TreeWalkOutput = TreeWalkOutput_Loop;");
    // The input can be absent, because the definition has no required name
    expect(code).toContain("readonly root: (input?: TreeRootInput) => Promise<TreeRootOutput>;");
    const clash = toTypeScriptSdk(manifestWith([entryOf(["x"], { input: { $defs: { "a-b": text, a_b: count } } })]));
    expect(clash.match(/XInput_AB_[0-9a-f]{8}/g)).toHaveLength(2);
    // A reference to another document, to no definition, or with a wrong escape gives unknown
    for (const $ref of ["other.json#/$defs/a", "#/$defs/absent", "#/$defs/%zz", "#anchor", 1]) {
      expect(toTypeScriptSdk(manifestWith([entryOf(["x"], { output: { type: "array", items: { $ref } } })])), String($ref)).toContain("export type XOutput = Array<unknown>;");
    }
  });

  it("gives a name of two paths the hash of each path, so another procedure does not change it", () => {
    const [dots, dash, third] = [["a", "b"], ["a-b"], ["a", "", "b"]].map((path) => entryOf(path, {}));
    const names = (entries: ProcedureEntry[]): string[] => toTypeScriptSdk(manifestWith(entries)).match(/(?<=export type )\w+(?=Input )/g) ?? [];
    expect(names([dots!])).toEqual(["AB"]);
    const two = names([dots!, dash!]);
    expect(two).toEqual([expect.stringMatching(/^AB_[0-9a-f]{8}$/), expect.stringMatching(/^AB_[0-9a-f]{8}$/)]);
    expect(new Set(names([dots!, dash!, third!]))).toEqual(new Set([...two, expect.stringMatching(/^AB_/)]));
  });

  it("gives the promise of a stream with no end when the option streams is off, with a warning", () => {
    const code = toTypeScriptSdk(sdkManifest());
    expect(code).toContain("/** Watch a file. The stream of this procedure can continue without an end, so the promise can stay pending. Make the SDK with the option `streams` to get its items. */\n    readonly watch: (input: FilesWatchInput) => Promise<FilesWatchOutput>;");
    expect(code).toContain("  call(path: string[], input: unknown): Promise<unknown>;\n}");
    expect(code).not.toContain("client.stream");
  });

  it("marks a deprecated procedure, and gives a stream with no end as an AsyncIterable with the option streams", async () => {
    const code = toTypeScriptSdk(sdkManifest(), { streams: true });
    expect(code).toContain("    /** @deprecated */\n    readonly any: ");
    expect(code).toContain("    /**\n     * Use misc.any\n     * @deprecated\n     */\n    readonly old: ");
    expect(code).toContain("readonly watch: (input: FilesWatchInput) => AsyncIterable<FilesWatchOutput>;");
    const { createSdk } = await import("../test/golden/sdk.js");
    const call = async (): Promise<unknown> => undefined;
    const seen: unknown[] = [];
    const sdk = createSdk({
      call,
      stream: async function* (path, input) {
        seen.push(path, input);
        yield { event: "change" };
      },
    });
    for await (const item of sdk.files.watch({ path: "p" })) seen.push(item.event);
    expect(seen).toEqual([["files", "watch"], { path: "p" }, "change"]);
    expect(() => createSdk({ call }).files.watch({ path: "p" })).toThrow("The client has no stream(), and files.watch is a stream with no end");
    // An SDK of streams only has no helper that it does not use
    const streams = toTypeScriptSdk(manifestWith([entryOf(["log"], { unboundedStream: true })]), { streams: true });
    expect(streams).not.toContain("const call");
    expect(toTypeScriptSdk(manifestWith([entryOf(["log"], {})]))).not.toContain("stream");
  });

  it("writes an SDK without methods for an empty manifest, with no unused name", () => {
    const code = toTypeScriptSdk({ format: "procedures.manifest/1", hash: "0000000000000000", procedures: [] });
    expect(code).toContain("export interface Sdk {\n}");
    expect(code).toContain("export function createSdk(_client: SdkClient): Sdk {\n  return {};\n}");
    expect(code).not.toContain("const call");
    expect(code).not.toContain("withMembers");
  });

  it("writes an SDK of the core procedures that type-checks with the strict options of the package", () => {
    const registry = new ProcedureRegistry();
    for (const entry of [...allCoreProcedures, ...metaProcedures, ...(compilerModule.procedures as AnyProcedure[])]) registry.register(entry);
    const code = toTypeScriptSdk(describeRegistry(registry));
    expect(code).toContain("readonly chain: (input: ClientChainInput) => Promise<ClientChainOutput>;");

    // The TypeScript of the package: the tsc bin from the package.json of typescript (TypeScript 7 does not export "./bin/tsc")
    const manifestPath = createRequire(join(packageDir, "package.json")).resolve("typescript/package.json");
    const typescript = JSON.parse(readFileSync(manifestPath, "utf8")) as { bin: string | Record<string, string> };
    const tsc = join(dirname(manifestPath), typeof typescript.bin === "string" ? typescript.bin : typescript.bin["tsc"]!);
    const dir = mkdtempSync(join(tmpdir(), "procedures-sdk-"));
    try {
      writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }));
      writeFileSync(join(dir, "sdk.ts"), code);
      writeFileSync(
        join(dir, "use.ts"),
        [
          'import { createSdk, type SdkClient } from "./sdk.js";',
          "",
          "const client: SdkClient = { call: async (_path, input) => input };",
          "const sdk = createSdk(client);",
          "export const identity: Promise<unknown> = sdk.client.identity({ value: 1 });",
          "export const manifest: Promise<unknown> = sdk.procedure.manifest();",
          'export const checked: Promise<{ ok: boolean }> = sdk.program.check({ program: { $proc: ["client", "identity"] } });',
          "",
        ].join("\n"),
      );
      writeFileSync(
        join(dir, "tsconfig.json"),
        JSON.stringify({
          extends: join(packageDir, "tsconfig.json").replace(/\\/g, "/"),
          compilerOptions: { noEmit: true, composite: false, incremental: false, rootDir: "${configDir}" },
          include: ["${configDir}/*.ts"],
          exclude: [],
        }),
      );
      const result = spawnSync(process.execPath, [tsc, "-p", join(dir, "tsconfig.json"), "--pretty", "false"], { cwd: dir, encoding: "utf8", timeout: 120_000 });
      expect(`${result.stdout}${result.stderr}`.trim()).toBe("");
      expect(result.status).toBe(0);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 120_000);
});

describe("sdk.openrpc and sdk.typescript", () => {
  it("describe the registry of the caller, one namespace on request", async () => {
    const harness = makeHarness(compilerModule.procedures as AnyProcedure[]);
    const document = await harness.client.exec<SdkOpenrpcOutput>({ $proc: ["sdk", "openrpc"], input: { namespace: "t" } });
    expect(document.methods.map((method) => method["name"])).toEqual(["t.add", "t.echo", "t.fail", "t.num", "t.read", "t.truth", "t.write"]);
    expect(document.methods.find((method) => method["name"] === "t.write")!["x-effects"]).toEqual({ reads: [], writes: ["store"], destructive: true, idempotent: false });
    const sdk = await harness.client.exec<SdkTypescriptOutput>({ $proc: ["sdk", "typescript"], input: { namespace: "program" } });
    expect(sdk.procedures).toBe(4);
    expect(sdk.code).toContain("readonly explain: (input: ProgramExplainInput) => Promise<ProgramExplainOutput>;");
    expect(sdk.registryHash).toMatch(/^[0-9a-f]{16}$/);
  });

  it("refuse a namespace that the host does not expose, and name the namespaces", async () => {
    const harness = makeHarness(compilerModule.procedures as AnyProcedure[]);
    for (const name of ["openrpc", "typescript"]) {
      await expect(harness.client.exec({ $proc: ["sdk", name], input: { namespace: "absent" } }), name).rejects.toMatchObject({
        code: "NOT_FOUND",
        message: expect.stringMatching(/^No procedure has the namespace absent\. The namespaces are: .*program, sdk, t/) as unknown,
      });
    }
    expect(SdkOpenrpcInputSchema.safeParse({ namespace: "" }).success).toBe(false);
  });

  it("obey the expose rule of the host", async () => {
    const harness = makeHarness(compilerModule.procedures as AnyProcedure[]);
    const { sdkOpenrpc } = await import("./procedures/sdk/openrpc.js");
    const context = { registry: harness.registry, expose: (path: string[]) => path[0] === "t" && path[1] !== "write", metadata: {}, path: ["sdk", "openrpc"] };
    const document = await sdkOpenrpc({}, context as unknown as ProcedureContext);
    expect(document.methods.map((method) => method["name"])).toEqual(["t.add", "t.echo", "t.fail", "t.num", "t.read", "t.truth"]);
  });
});
