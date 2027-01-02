/** The shapes of types that need care: cycles with a fault, unions of records, tuples, index signatures, instances and recursion. */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { Client, ProcedureRegistry, describeRegistry, registerModules } from "@procedures/client/browser";
import { generateExportsManifest, type ExportsOverlay } from "../generate.js";
import { exportsModule } from "./load.js";
import { stubTransport } from "../../test/harness.js";
import * as shapes from "../../test/exports/shapes.js";

const declarations = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports", "shapes.d.ts");
const PURE = { reads: [], writes: [] };
/** The time limit of a test that starts a TypeScript program on a busy CI runner. */
const PROGRAM_TIMEOUT_MS = 30_000;

const generate = (overlay: ExportsOverlay): ReturnType<typeof generateExportsManifest> =>
  generateExportsManifest({ declarations, package: "shapes", namespace: ["shapes"], overlay: { effects: PURE, ...overlay } });

const manifest = generate({});
const registry = new ProcedureRegistry();
registerModules(registry, [exportsModule(manifest, shapes)]);
const client = new Client({ transport: stubTransport }).useRegistry(registry);
const call = (name: string, input: Record<string, unknown> = {}): Promise<unknown> => client.exec(["shapes", name], input);
const program = (name: string, input: Record<string, unknown>): Record<string, unknown> => ({ $proc: ["shapes", name], input, $when: "$never" });
const double = program("double", { x: { $ref: "x" } });
const add = program("add", { x: { $ref: "x" }, y: { $ref: "y" } });

function inputOf(name: string, property: string): Record<string, unknown> {
  const found = manifest.procedures.find((procedure) => procedure.name === name);
  if (found === undefined) throw new Error(`no procedure ${name}: ${exemptionOf(name) ?? "no exemption"}`);
  return (found.input["properties"] as Record<string, Record<string, unknown>>)[property]!;
}
function exemptionOf(name: string): string | undefined {
  return manifest.exempt.find((exemption) => exemption.name === name)?.detail;
}

/** The references of a JSON document that point to nothing. A reference starts at the nearest record with `$defs`, or at the document. */
function dangling(document: unknown): string[] {
  const missing: string[] = [];
  const visit = (node: unknown, root: unknown): void => {
    if (node === null || typeof node !== "object") return;
    const base = !Array.isArray(node) && "$defs" in node ? node : root;
    const ref = (node as Record<string, unknown>)["$ref"];
    if (typeof ref === "string" && ref.startsWith("#")) {
      // path-check: the steps of a JSON Pointer, not a procedure path
      const target = ref.split("/").slice(1).reduce<unknown>((at, step) => (at as Record<string, unknown> | undefined)?.[step], ref.startsWith("#/components/") ? document : base);
      if (target === undefined) missing.push(ref);
    }
    for (const value of Object.values(node)) visit(value, base);
  };
  visit(document, document);
  return missing;
}

describe("a definition that fails", () => {
  it("takes the definitions that refer to it away, so no reference is dangling", () => {
    expect(exemptionOf("aFirst")).toContain("RegExp");
    // The cycle is optional here, so the procedure exists without it
    expect(inputOf("bSecond", "beta")["description"]).toBe("The procedure does not take beta.alpha: it is not JSON.");
    expect(dangling(manifest)).toEqual([]);
  });

  it("does not stop a function that does not use it", async () => {
    expect(await call("dFourth", { gamma: { text: "a", more: { text: "b" } } })).toBe("a");
  });
});

describe("a union of records", () => {
  it("decodes a value with the member that knows the most of its properties", async () => {
    expect(await call("either", { value: { kind: "a", size: "5" } })).toBe("bigint");
    expect(await call("either", { value: { kind: "a" } })).toBe("undefined");
  });

  it("refuses a value that fails only at a field with a codec of a better member", async () => {
    await expect(call("either", { value: { kind: "a", size: { junk: 1 } } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("keeps a field that the member of a literal does not know", async () => {
    expect(await call("tagged", { value: { kind: "a", size: { junk: 1 } } })).toBe("object");
    expect(await call("tagged", { value: { kind: "b", size: "5" } })).toBe("bigint");
  });
});

describe("a function in a union", () => {
  it("does not stop the codec next to it", async () => {
    expect(await call("sumBy", { values: [1, 2], options: { limit: "5", by: double } })).toBe("bigint 6");
  });

  it("goes into the branch that accepts the value", async () => {
    expect(await call("two", { options: { kind: "a", fn: double } })).toBe(6);
    expect(await call("two", { options: { kind: "b", fn: add } })).toBe(7);
    expect(await call("one", { fns: double })).toBe(2);
    expect(await call("one", { fns: [double, double] })).toBe(4);
  });

  it("is a clear error when two branches accept the value", async () => {
    await expect(call("unclear", { options: { fn: add } })).rejects.toMatchObject({ code: "VALIDATION_ERROR", message: expect.stringContaining("options") as unknown });
  });
});

describe("a tuple with a rest", () => {
  it("checks and decodes the items after the fixed part", async () => {
    expect(inputOf("restOf", "list")).toMatchObject({ prefixItems: [{ type: "string" }], items: { type: "string", "x-procedures-codec": "bigint" }, minItems: 1 });
    expect(await call("restOf", { list: ["a", "1", "2", "3"] })).toBe("string,bigint,bigint,bigint");
    expect(await call("nonEmpty", { list: [1, 2, 3] })).toBe(3);
    await expect(call("nonEmpty", { list: [1, 2, "x"] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("nonEmpty", { list: [] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("is exempt when an item follows the rest", () => {
    expect(exemptionOf("restFirst")).toMatch(/after the rest/);
  });

  it("reads the constraint of a type parameter that is the rest", async () => {
    expect(await call("restFree", { list: ["a", 1, 2] })).toBe(3);
    await expect(call("restFree", { list: ["a", 1, "b"] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

describe("an item with no value", () => {
  it("is null in a record of an output, and undefined again in an input", async () => {
    const output = await call("roll");
    expect(output).toEqual({ means: [null, 1, 2], byName: [["a", null], ["b", 1]] });
    expect(await call("countMissing", { roll: output })).toBe(2);
    expect(await call("pairOf", { list: [1, null] })).toBe("number,undefined");
  });
});

describe("an index signature", () => {
  it("checks and decodes the values of a number key and of a template key", async () => {
    expect(await call("byText", { record: { a: "5" } })).toBe("bigint");
    expect(await call("byNumber", { record: { 1: "5", "-2.5": "6" } })).toBe("bigint,bigint");
    expect(await call("byTemplate", { record: { name: "n", "x-a": "5" } })).toBe("string,bigint");
    await expect(call("byNumber", { record: { 1: { junk: true } } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("byNumber", { record: { a: "5" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("byTemplate", { record: { name: "n", y: "5" } })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("is exempt for a symbol key", () => {
    expect(exemptionOf("bySymbol")).toMatch(/symbol/);
  });
});

describe("an instance of a class behind an interface", () => {
  const form = { count: "5", seen: ["a"], next: null };
  it("is the record of the fields of its type", async () => {
    expect(await call("stat")).toEqual({ ...form, next: form });
    expect(await call("stats")).toEqual({ list: [form], other: 1 });
  });

  it("gets this form also as a parameter of a function of the caller", async () => {
    expect(await call("eachStat", { by: program("countLength", { stat: { $ref: "stat" } }) })).toBe(5);
  });
});

describe("a recursive type", () => {
  it("goes through the name of a list or of a tuple", async () => {
    expect(await call("size", { sexp: ["a", [["b", []], ["c", [["d", []]]]]] })).toBe(4);
    expect(await call("sumNest", { nest: [1, [2, [3]]] })).toBe(6);
    await expect(call("sumNest", { nest: [1, [2, ["x"]]] })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("has an exemption that names the type that grows", () => {
    expect(exemptionOf("grow")).toMatch(/: the recursive type Grow, which grows at each level$/);
  });
});

describe("a sequence that waits with no end", () => {
  it("ends with the abort of the caller, and starts the close of the sequence", async () => {
    for (const count of [0, 2]) {
      const abort = new AbortController();
      const reading = client.exec(["shapes", "pending"], { count }, { signal: abort.signal });
      setTimeout(() => abort.abort(new Error("the caller stops")), 20);
      await expect(reading).rejects.toThrow();
      expect(shapes.closed).toContain(count);
    }
  });
});

describe("the text of a function input", () => {
  it("keeps the instruction after the own text of a parameter or of a property", () => {
    expect(inputOf("docFn", "fn")["description"]).toMatch(/^The function of each value\. One call of a pure procedure.*\{"\$ref": "<name>"\}: x\.$/);
    const options = inputOf("docField", "options")["properties"] as Record<string, Record<string, unknown>>;
    expect(options["fn"]!["description"]).toMatch(/^The function of each item\. One call of a pure procedure/);
  });

  it("has no dangling reference in the manifest of a registry and in OpenRPC", async () => {
    const described = await describeRegistry(registry);
    expect(JSON.stringify(described)).toContain("#/$defs/Gamma");
    for (const entry of described.procedures) expect([entry.key, dangling(entry.input), dangling(entry.output)]).toEqual([entry.key, [], []]);
  });
});

describe("the overlay", () => {
  it("keeps an exempt function away from a constructed input", () => {
    const exempted = generate({ functions: { makeClock: { exempt: "not for callers" } } });
    expect(JSON.stringify(exempted.procedures)).not.toContain("makeClock");
    const named = generate({ functions: { makeClock: { exempt: "not for callers" } }, constructors: { Clock: "makeClock" } });
    expect(JSON.stringify(named.procedures)).toContain("makeClock");
  }, PROGRAM_TIMEOUT_MS);

  it("refuses the name of a function or of a type that is not there", () => {
    expect(() => generate({ functions: { doubel: { effects: { writes: ["fs"] } } } })).toThrow(/doubel \(double\?\)/);
    expect(() => generate({ constructors: { Clok: "makeClock" } })).toThrow(/Clok \(Clock\?\)/);
  }, PROGRAM_TIMEOUT_MS);

  it("keeps an unknown read unknown for a procedure with a handle", async () => {
    const { withHandleEffects } = await import("./handles.js");
    expect(withHandleEffects({ writes: [] }, true, false)).toEqual({ writes: [] });
    expect(withHandleEffects({ reads: [] }, true, true)).toEqual({ reads: ["handles"] });
  });
});
