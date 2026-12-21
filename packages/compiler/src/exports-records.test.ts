/**
 * The record handles of the exports generator. The fixture
 * `test/exports/records.d.ts` has records that are not JSON. A function gives each one and a
 * function takes it. So each record stays in the handle scope of the caller. `records.ts` is its
 * implementation.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import {
  HANDLE_KEYWORD,
  HandleScope,
  ProcedureRegistry,
  handleSchema,
  invokePath,
  isHandleRef,
  registerModules,
  type HandleRef,
} from "@procedures/client/browser";
import { generateExportsManifest } from "./generate.js";
import { exportsModule } from "./exports/load.js";
import { reachesProgram } from "./exports/programs.js";
import type { ExportsJsonSchema, ExportsManifest } from "./exports/types.js";
import * as records from "../test/exports/records.js";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "test", "exports");
const PURE = { reads: [], writes: [] };
const TALLY = "records#Tally";
// One run of the generator builds a TypeScript program with the types of Node.js: 1 to 3 s, more under coverage
const GENERATE_TIMEOUT = 30_000;

let cached: ExportsManifest | undefined;
function manifestOf(): ExportsManifest {
  cached ??= generateExportsManifest({
    declarations: join(fixtureDir, "records.d.ts"),
    package: "records",
    version: "1.0.0",
    namespace: ["records"],
    // The ticker reads the clock, so it is not a pure factory of its record
    overlay: { effects: PURE, functions: { ticker: { effects: { reads: ["clock"], writes: [] } } } },
  });
  return cached;
}

const procedureOf = (name: string) => manifestOf().procedures.find((procedure) => procedure.name === name)!;
const exemptionOf = (name: string) => manifestOf().exempt.find((exemption) => exemption.name === name);

/** A call with a registry for the sub-programs and the scope of the caller. */
async function call(name: string, input: unknown, handles: HandleScope): Promise<unknown> {
  const registry = new ProcedureRegistry();
  registerModules(registry, [exportsModule(manifestOf(), records)]);
  const result = await invokePath(["records", name], input, { registry, handles });
  return (result as { value: unknown }).value;
}

/** The step of a tally as a sub-program: the sum of the total and the value. */
const SUM = { start: 0, step: { $proc: ["records", "add"], input: { a: { $ref: "total" }, b: { $ref: "value" } }, $when: "$never" } };

describe("record handles", () => {
  it(
    "gives a record that a function gives and a function takes, and that is not JSON, the schema of a handle",
    () => {
      expect(procedureOf("tally")).toMatchObject({ output: handleSchema(TALLY), effects: { reads: [], writes: ["handles"] }, generics: ["T"] });
      // The input takes the handle, and the inline form (see "the inline form" below)
      expect(procedureOf("totalOf")).toMatchObject({
        input: { properties: { tally: { anyOf: [handleSchema(TALLY), { $ref: expect.stringContaining("#/$defs/Tally_T") }] } }, required: ["tally"] },
        effects: { reads: ["handles"], writes: [] },
      });
      expect(procedureOf("more").effects).toEqual({ reads: ["handles"], writes: ["handles"] });
      // An optional record: null or a handle, and the property is optional
      expect(procedureOf("totalOr").input).toMatchObject({ properties: { tally: { anyOf: [handleSchema(TALLY), expect.anything(), { type: "null" }] } } });
      expect(procedureOf("totalOr").input["required"]).toBeUndefined();
      expect(procedureOf("atLeast").output).toEqual({ anyOf: [handleSchema(TALLY), { type: "null" }] });
    },
    GENERATE_TIMEOUT,
  );

  it("takes the other members of a union as values, and drops a member that is not JSON", () => {
    const other = (procedureOf("merged").input["properties"] as Record<string, { anyOf: Record<string, unknown>[] }>)["other"]!;
    expect(other.anyOf[0]).toEqual(handleSchema(TALLY));
    expect(other.anyOf[1]).toMatchObject({ $ref: expect.stringContaining("#/$defs/Tally_T") });
    expect(other.anyOf[2]).toMatchObject({ type: "array" });
    expect(other.anyOf).toHaveLength(3);
    const value = (procedureOf("weightOf").input["properties"] as Record<string, { anyOf: unknown[]; description: string }>)["value"]!;
    expect(value.anyOf).toEqual([handleSchema(TALLY), { $ref: expect.stringContaining("#/$defs/Tally_T") }, { type: "number" }]);
    expect(value.description).toBe("The tally, the number or the bytes. The procedure does not take the members of the type that are not JSON: Uint8Array.");
  });

  it("keeps an exemption for a record inside an object, a record that no function takes, and a record that is JSON", () => {
    expect(exemptionOf("pair")?.reason).toBe("output-not-json");
    expect(exemptionOf("ticker")?.reason).toBe("output-not-json");
    expect(procedureOf("scored").output).not.toHaveProperty(HANDLE_KEYWORD);
    expect(JSON.stringify(procedureOf("doubled").input)).not.toContain(HANDLE_KEYWORD);
    expect(procedureOf("doubled").effects).toEqual(PURE);
  });

  it("keeps the record of an output in the scope, with the functions of its sub-programs, for the next calls", async () => {
    const scope = new HandleScope();
    const ref = (await call("tally", { rule: SUM, values: [1, 2, 3] }, scope)) as HandleRef;
    expect(isHandleRef(ref)).toBe(true);
    expect(scope.list()).toMatchObject([{ handle: ref.handle, kind: TALLY }]);
    expect(await call("totalOf", { tally: ref }, scope)).toBe(6);
    // The step of the record is the sub-program of the first call
    const grown = (await call("more", { tally: ref, values: [4, 5] }, scope)) as HandleRef;
    expect(await call("totalOf", { tally: grown }, scope)).toBe(15);
    expect(scope.get<records.Tally<number>>(grown, TALLY).total).toBe(15);
    expect(scope.size).toBe(2);
  });

  it("takes a handle or a list for a union, and gives null for an absent record", async () => {
    const scope = new HandleScope();
    const ref = (await call("tally", { rule: SUM, values: [1, 2, 3] }, scope)) as HandleRef;
    const fromList = (await call("merged", { tally: ref, other: [10, 20] }, scope)) as HandleRef;
    expect(await call("totalOf", { tally: fromList }, scope)).toBe(36);
    const fromTally = (await call("merged", { tally: ref, other: fromList }, scope)) as HandleRef;
    expect(await call("totalOf", { tally: fromTally }, scope)).toBe(42);
    expect(await call("weightOf", { value: ref }, scope)).toBe(6);
    expect(await call("weightOf", { value: 7 }, scope)).toBe(7);
    expect(await call("totalOr", {}, scope)).toBe(0);
    expect(await call("totalOr", { tally: null }, scope)).toBe(0);
    expect(await call("totalOr", { tally: ref }, scope)).toBe(6);
    const before = scope.size;
    expect(await call("atLeast", { tally: ref, limit: 100 }, scope)).toBeNull();
    expect(scope.size).toBe(before);
    expect(await call("doubled", { scored: { value: "a", points: 2 } }, scope)).toEqual({ value: "a", points: 4 });
  });

  it("refuses a handle of another kind for a record", async () => {
    const scope = new HandleScope();
    const other = scope.open("other#Tally", { total: 1 });
    await expect(call("totalOf", { tally: other }, scope)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });
});

/** The members of the `anyOf` of the schema of an input property. */
function membersOf(name: string, property: string): ExportsJsonSchema[] {
  const schema = (procedureOf(name).input["properties"] as Record<string, ExportsJsonSchema>)[property]!;
  return schema["anyOf"] as ExportsJsonSchema[];
}

/** The definition that a member refers to, or the member itself. */
function definitionOf(member: ExportsJsonSchema): ExportsJsonSchema {
  const ref = member["$ref"];
  return typeof ref === "string" ? (manifestOf().$defs[ref.replace("#/$defs/", "")] as ExportsJsonSchema) : member;
}

/** True when the schema of a member, with its definitions, has a sub-program. */
const hasProgram = (member: ExportsJsonSchema): boolean => reachesProgram(member, manifestOf().$defs);

/** The inline form of a tally: the rule has a sub-program for its step, and the total is a number. */
const inline = (total: number) => ({ rule: SUM, total });

describe("record handles, the inline form", () => {
  it(
    "gives an input of a record that holds a function two forms: anyOf a handle or the inline object with sub-programs",
    () => {
      const members = membersOf("totalOf", "tally");
      expect(members).toHaveLength(2);
      expect(members[0]).toEqual(handleSchema(TALLY));
      expect(hasProgram(members[1]!)).toBe(true);
      // The inline form is the record: its rule has the sub-program of its step
      expect(definitionOf(members[1]!)).toMatchObject({ type: "object", required: ["rule", "total"] });
      // Each member of a union stays: the handle, the inline form, then the other members
      expect(membersOf("merged", "other").map((member) => member["type"] ?? "ref")).toEqual(["object", "ref", "array"]);
      expect(membersOf("weightOf", "value").map((member) => member["type"] ?? "ref")).toEqual(["object", "ref", "number"]);
      expect(membersOf("totalOr", "tally").map((member) => member["type"] ?? "ref")).toEqual(["object", "ref", "null"]);
      // An output stays a handle only
      expect(procedureOf("tally").output).toEqual(handleSchema(TALLY));
    },
    GENERATE_TIMEOUT,
  );

  it("keeps the handle only when the inline form is not one clear member", () => {
    // Two records in one union: the loader cannot tell their inline forms apart
    const two = (procedureOf("sizeEither").input["properties"] as Record<string, ExportsJsonSchema>)["value"]!;
    expect(two).toEqual(handleSchema([TALLY.replace("Tally", "Ledger"), TALLY].sort()));
    // Another member with a sub-program: the same
    const mixed = membersOf("viaOrTally", "value");
    expect(mixed).toHaveLength(2);
    expect(mixed[0]).toEqual(handleSchema(TALLY));
    expect(hasProgram(mixed[1]!)).toBe(true);
    expect(mixed[1]!["$ref"]).toBeUndefined();
  });

  it("opens the inline form: the sub-programs become the functions of the record, and no handle opens", async () => {
    const scope = new HandleScope();
    // The step of the rule adds the value to the total
    expect(await call("totalOf", { tally: inline(6) }, scope)).toBe(6);
    expect(await call("weightOf", { value: inline(9) }, scope)).toBe(9);
    expect(await call("totalOr", { tally: inline(2) }, scope)).toBe(2);
    expect(scope.size).toBe(0);
    // The function of the sub-program runs in the next steps of the record that comes out
    const grown = (await call("more", { tally: inline(6), values: [4, 5] }, scope)) as HandleRef;
    expect(isHandleRef(grown)).toBe(true);
    expect(await call("totalOf", { tally: grown }, scope)).toBe(15);
    expect(scope.size).toBe(1);
    // A union takes the inline form of the record for its first member too
    const merged = (await call("merged", { tally: inline(1), other: inline(10) }, scope)) as HandleRef;
    expect(await call("totalOf", { tally: merged }, scope)).toBe(11);
  });

  it("tells the inline form from a handle by the one key of a handle, also when the record has a field named handle", async () => {
    const scope = new HandleScope();
    const note = { $proc: ["records", "add"], input: { a: { $ref: "value" }, b: 1 }, $when: "$never" };
    expect(await call("countOfLedger", { ledger: { note, count: 3, handle: "x" } }, scope)).toBe(3);
    expect(scope.size).toBe(0);
    const made = (await call("ledger", { note }, scope)) as HandleRef;
    expect(await call("countOfLedger", { ledger: made }, scope)).toBe(0);
  });

  it("takes the two forms to the same value", async () => {
    const seed = seedOf("record-both-forms");
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: -50, max: 50 }), fc.array(fc.integer({ min: -50, max: 50 }), { maxLength: 8 }), async (start, values) => {
        // A new scope for each run: a scope has at most 64 open objects
        const scope = new HandleScope();
        const rule = { start, step: SUM.step };
        const ref = (await call("tally", { rule, values }, scope)) as HandleRef;
        const total = start + values.reduce((sum, value) => sum + value, 0);
        expect(await call("totalOf", { tally: ref }, scope)).toBe(total);
        expect(await call("totalOf", { tally: { rule, total } }, scope)).toBe(total);
        // The tally that grows from the inline form equals the tally that grows from the handle
        const fromHandle = (await call("more", { tally: ref, values: [7] }, scope)) as HandleRef;
        const fromInline = (await call("more", { tally: { rule, total }, values: [7] }, scope)) as HandleRef;
        expect(await call("totalOf", { tally: fromInline }, scope)).toBe(await call("totalOf", { tally: fromHandle }, scope));
      }),
      { numRuns: 40, seed },
    );
  });

  it("refuses an inline form with a field of the wrong type, and a sub-program that no operator serves", async () => {
    const scope = new HandleScope();
    await expect(call("totalOf", { tally: { rule: SUM, total: "six" } }, scope)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    await expect(call("totalOf", { tally: { total: 6 } }, scope)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const unknown = { start: 0, step: { $proc: ["records", "nothing"], input: {}, $when: "$never" } };
    await expect(call("totalOf", { tally: { rule: unknown, total: 1 } }, scope)).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
  });

  it("keeps a handle of a union with two records, and with a member that has a sub-program, working", async () => {
    const scope = new HandleScope();
    const ref = (await call("tally", { rule: SUM, values: [1, 2] }, scope)) as HandleRef;
    expect(await call("sizeEither", { value: ref }, scope)).toBe(3);
    expect(await call("viaOrTally", { value: ref }, scope)).toBe(3);
    // The other member of the union is a value with a sub-program
    expect(await call("viaOrTally", { value: { via: { $proc: ["records", "add"], input: { a: { $ref: "at" }, b: 4 }, $when: "$never" } } }, scope)).toBe(5);
  });
});
