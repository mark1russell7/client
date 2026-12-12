/**
 * The record handles of the exports generator. The fixture
 * `test/exports/records.d.ts` has records that are not JSON. A function gives each one and a
 * function takes it. So each record stays in the handle scope of the caller. `records.ts` is its
 * implementation.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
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
import type { ExportsManifest } from "./exports/types.js";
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
      expect(procedureOf("totalOf")).toMatchObject({
        input: { properties: { tally: handleSchema(TALLY) }, required: ["tally"] },
        effects: { reads: ["handles"], writes: [] },
      });
      expect(procedureOf("more").effects).toEqual({ reads: ["handles"], writes: ["handles"] });
      // An optional record: null or a handle, and the property is optional
      expect(procedureOf("totalOr").input).toMatchObject({ properties: { tally: { anyOf: [handleSchema(TALLY), { type: "null" }] } } });
      expect(procedureOf("totalOr").input["required"]).toBeUndefined();
      expect(procedureOf("atLeast").output).toEqual({ anyOf: [handleSchema(TALLY), { type: "null" }] });
    },
    GENERATE_TIMEOUT,
  );

  it("takes the other members of a union as values, and drops a member that is not JSON", () => {
    const other = (procedureOf("merged").input["properties"] as Record<string, { anyOf: Record<string, unknown>[] }>)["other"]!;
    expect(other.anyOf[0]).toEqual(handleSchema(TALLY));
    expect(other.anyOf[1]).toMatchObject({ type: "array" });
    expect(other.anyOf).toHaveLength(2);
    const value = (procedureOf("weightOf").input["properties"] as Record<string, { anyOf: unknown[]; description: string }>)["value"]!;
    expect(value.anyOf).toEqual([handleSchema(TALLY), { type: "number" }]);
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
