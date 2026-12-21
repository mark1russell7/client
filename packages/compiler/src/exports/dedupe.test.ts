/**
 * The merge of equal definitions of an exports manifest. A unit test for each case, a property
 * test on random definitions, and a test of the generator on the fixture `test/exports/generics.d.ts`.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { generateExportsManifest } from "../generate.js";
import { mergeEqualDefinitions } from "./dedupe.js";
import type { ExportsJsonSchema, ExportsManifest } from "./types.js";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports");
// One run of the generator builds a TypeScript program with the types of Node.js: 1 to 3 s, more under coverage
const GENERATE_TIMEOUT = 30_000;

const ref = (name: string): ExportsJsonSchema => ({ $ref: `#/$defs/${name}` });
const record = (error: ExportsJsonSchema, required = ["tag"]): ExportsJsonSchema => ({
  type: "object",
  properties: { tag: { const: "err" }, error },
  required,
});
const mapOf = (entries: Record<string, ExportsJsonSchema>): Map<string, ExportsJsonSchema> => new Map(Object.entries(entries));

describe("mergeEqualDefinitions", () => {
  it("merges equal definitions into the first name by code unit", () => {
    const { defs, merged } = mergeEqualDefinitions(mapOf({ Err_E_2: record({}), Err_E: record({}), Err_E_3: record({}) }));
    expect([...defs.keys()]).toEqual(["Err_E"]);
    expect(Object.fromEntries(merged)).toEqual({ Err_E_2: "Err_E", Err_E_3: "Err_E" });
  });

  it("keeps definitions that differ, also by one required name", () => {
    const { defs, merged } = mergeEqualDefinitions(mapOf({ Err_E: record({}), Err_E_F: record({}, ["tag", "error"]) }));
    expect([...defs.keys()]).toEqual(["Err_E", "Err_E_F"]);
    expect(merged.size).toBe(0);
  });

  it("merges a definition that refers to two copies, after the copies merge", () => {
    const { defs, merged } = mergeEqualDefinitions(
      mapOf({
        Err_E: record({}),
        Err_E_2: record({}),
        Result_A: { anyOf: [ref("Err_E"), { type: "null" }] },
        Result_B: { anyOf: [ref("Err_E_2"), { type: "null" }] },
        Wrap: { type: "array", items: ref("Result_B") },
      }),
    );
    expect([...defs.keys()]).toEqual(["Err_E", "Result_A", "Wrap"]);
    expect(merged.get("Result_B")).toBe("Result_A");
    expect(defs.get("Wrap")).toEqual({ type: "array", items: ref("Result_A") });
  });

  it("merges two recursive definitions of the same shape, and keeps two of another shape", () => {
    const chain = (name: string, head: string): ExportsJsonSchema => ({ type: "object", properties: { head: { type: head }, tail: { anyOf: [{ type: "null" }, ref(name)] } } });
    const { defs, merged } = mergeEqualDefinitions(mapOf({ Chain_number: chain("Chain_number", "number"), Link_number: chain("Link_number", "number"), Chain_string: chain("Chain_string", "string") }));
    expect([...defs.keys()]).toEqual(["Chain_number", "Chain_string"]);
    expect(Object.fromEntries(merged)).toEqual({ Link_number: "Chain_number" });
    expect(defs.get("Chain_number")).toEqual(chain("Chain_number", "number"));
  });

  it("does not change its input, and it merges nothing in a set that has no equal definitions", () => {
    const input = mapOf({ A: record({ type: "string" }), B: record({ type: "number" }) });
    const before = JSON.stringify([...input]);
    const { defs, merged } = mergeEqualDefinitions(input);
    expect(JSON.stringify([...input])).toBe(before);
    expect([...defs]).toEqual([...input]);
    expect(merged.size).toBe(0);
  });

  it("keeps the meaning of each name and gives no two equal definitions (property)", () => {
    const names = ["A", "B", "C", "D", "E"];
    const body = fc.oneof(
      fc.constant<ExportsJsonSchema>({ type: "string" }),
      fc.constant<ExportsJsonSchema>({ type: "number" }),
      fc.constantFrom(...names).map((name): ExportsJsonSchema => ({ type: "array", items: ref(name) })),
      fc.constantFrom(...names).map((name): ExportsJsonSchema => ({ type: "object", properties: { next: ref(name) } })),
      fc.tuple(fc.constantFrom(...names), fc.constantFrom(...names)).map(([a, b]): ExportsJsonSchema => ({ anyOf: [ref(a), ref(b)] })),
    );
    const defsArbitrary = fc.array(body, { minLength: names.length, maxLength: names.length }).map((bodies) => new Map(names.map((name, index) => [name, bodies[index]!])));
    fc.assert(
      fc.property(defsArbitrary, (input) => {
        const { defs, merged } = mergeEqualDefinitions(input);
        // Each reference goes to a definition that is left
        for (const schema of defs.values()) for (const target of refsOf(schema)) expect(defs.has(target)).toBe(true);
        // The meaning of each name stays: its unfolding to 4 levels is the same
        for (const name of input.keys()) expect(unfold(ref(merged.get(name) ?? name), defs, 4)).toEqual(unfold(ref(name), input, 4));
        // A second merge changes nothing
        expect(mergeEqualDefinitions(defs).merged.size).toBe(0);
        for (const [from, to] of merged) {
          expect(defs.has(to)).toBe(true);
          expect(defs.has(from)).toBe(false);
        }
      }),
      { seed: 40, numRuns: 300 },
    );
  });
});

describe("generateExportsManifest merges equal definitions", () => {
  let cached: ExportsManifest | undefined;
  const manifestOf = (): ExportsManifest => {
    cached ??= generateExportsManifest({
      declarations: join(fixtureDir, "generics.d.ts"),
      package: "generics",
      version: "1.0.0",
      namespace: ["generics"],
      overlay: { effects: { reads: [], writes: [] } },
    });
    return cached;
  };

  it("gives one definition for each generic type that its uses share", () => {
    const manifest = manifestOf();
    expect(Object.keys(manifest.$defs)).toEqual(["Chain_number", "Chain_string", "Fail_E", "Fail_string", "Outcome_T_E", "Pass_T"]);
    const refOf = (name: string): unknown => (manifest.procedures.find((procedure) => procedure.name === name)!.input["properties"] as Record<string, unknown>)[name === "chains" ? "a" : "value"];
    expect(["failA", "failB", "failC"].map(refOf)).toEqual([ref("Fail_E"), ref("Fail_E"), ref("Fail_E")]);
    expect(["outcomeA", "outcomeB"].map(refOf)).toEqual([ref("Outcome_T_E"), ref("Outcome_T_E")]);
    // The same shape with another name is one definition: Link<number> is Chain<number>
    const chains = manifest.procedures.find((procedure) => procedure.name === "chains")!.input["properties"];
    expect(chains).toEqual({ a: ref("Chain_number"), b: ref("Chain_number") });
  }, GENERATE_TIMEOUT);

  it("keeps a definition that differs, and each reference points to a definition of the manifest", () => {
    const manifest = manifestOf();
    expect(manifest.$defs["Fail_string"]).toMatchObject({ required: ["tag", "error"] });
    expect(manifest.$defs["Fail_E"]).toMatchObject({ required: ["tag"] });
    const targets = new Set(refsOf({ procedures: manifest.procedures, defs: manifest.$defs }));
    for (const target of targets) expect(manifest.$defs).toHaveProperty(target);
    // Each definition is reached
    for (const name of Object.keys(manifest.$defs)) expect(targets.has(name)).toBe(true);
  }, GENERATE_TIMEOUT);
});

/** The names that the references of a value point to. */
function refsOf(value: unknown): string[] {
  if (Array.isArray(value)) return value.flatMap(refsOf);
  if (value === null || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, member]) => (key === "$ref" && typeof member === "string" ? [member.slice("#/$defs/".length)] : refsOf(member)));
}

/** The value with each reference replaced by its definition, to a depth. A deeper reference stays a name. */
function unfold(value: unknown, defs: ReadonlyMap<string, ExportsJsonSchema>, depth: number): unknown {
  if (Array.isArray(value)) return value.map((item) => unfold(item, defs, depth));
  if (value === null || typeof value !== "object") return value;
  const entries = Object.entries(value);
  const target = (value as { $ref?: unknown }).$ref;
  if (typeof target === "string" && entries.length === 1) return depth === 0 ? "…" : unfold(defs.get(target.slice("#/$defs/".length)), defs, depth - 1);
  return Object.fromEntries(entries.map(([key, member]) => [key, unfold(member, defs, depth)]));
}
