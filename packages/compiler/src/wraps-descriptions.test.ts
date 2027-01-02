/**
 * The count of the output fields with no description, and its ratchet. The count can only go down: a home with a new
 * field with no doc comment fails the gate. The seeds of the properties come from `rigor-generators`, so each run checks
 * the same cases.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { raisedRatchet, undescribedOutputFields, undescribedRose, type Coverage } from "./wraps.js";

const RUNS = 200;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`compiler wraps-descriptions: ${name}`), numRuns: RUNS });

type Schema = Record<string, unknown>;

const procedure = (name: string, output: Schema): { name: string; output: Schema } => ({ name, output });

describe("the output fields with no description", () => {
  it("names each property of an object output with no description, in the order of the manifest", () => {
    const fields = undescribedOutputFields({
      $defs: {},
      procedures: [
        procedure("first", { type: "object", properties: { a: { type: "number" }, b: { type: "string", description: "The text." } } }),
        procedure("second", { type: "object", properties: { c: { type: "boolean", description: "  " } } }),
      ],
    });
    expect(fields).toEqual(["first.a", "second.c"]);
  });

  it("takes the description of a definition through a chain of $ref", () => {
    const fields = undescribedOutputFields({
      $defs: {
        Result: { type: "object", properties: { sign: { $ref: "#/$defs/Sign" }, stage: { $ref: "#/$defs/Stage" }, own: { $ref: "#/$defs/Stage", description: "The stage." } } },
        Sign: { $ref: "#/$defs/Digit" },
        Digit: { enum: [-1, 0, 1], description: "The sign of the value." },
        Stage: { enum: ["exact", "filter"] },
      },
      procedures: [procedure("orient", { $ref: "#/$defs/Result" })],
    });
    expect(fields).toEqual(["orient.stage"]);
  });

  it("gives no field for an output that is not an object, and ends a cycle of $ref", () => {
    const fields = undescribedOutputFields({
      $defs: { Loop: { $ref: "#/$defs/Loop" }, Missing: { $ref: "#/$defs/Absent" } },
      procedures: [
        procedure("count", { type: "number" }),
        procedure("list", { type: "array", items: { type: "object", properties: { a: { type: "number" } } } }),
        procedure("loop", { $ref: "#/$defs/Loop" }),
        procedure("missing", { $ref: "#/$defs/Missing" }),
        procedure("cycle", { type: "object", properties: { self: { $ref: "#/$defs/Loop" } } }),
      ],
    });
    expect(fields).toEqual(["cycle.self"]);
  });

  it("counts a field with a boolean schema, because it has no description", () => {
    const fields = undescribedOutputFields({ $defs: {}, procedures: [procedure("any", { type: "object", properties: { value: true } })] });
    expect(fields).toEqual(["any.value"]);
  });

  it("does not read a definition from the prototype of the definitions", () => {
    const fields = undescribedOutputFields({
      $defs: {},
      procedures: [procedure("p", { type: "object", properties: { a: { $ref: "#/$defs/toString" } } })],
    });
    expect(fields).toEqual(["p.a"]);
    // A definition of the prototype with a description, so the rule decides the result
    const $defs = Object.create({ Shared: { type: "number", description: "The number." } }) as Record<string, Schema>;
    const shared = procedure("p", { type: "object", properties: { a: { $ref: "#/$defs/Shared" } } });
    expect(undescribedOutputFields({ $defs, procedures: [shared] })).toEqual(["p.a"]);
  });

  const fieldName = fc.stringMatching(/^[a-z][a-zA-Z0-9]{0,8}$/);
  const field = fc.record({ name: fieldName, described: fc.boolean(), viaRef: fc.boolean() });

  it("counts exactly the fields with no description, with or without a definition (property)", () => {
    fc.assert(
      fc.property(fc.uniqueArray(field, { selector: (f) => f.name, maxLength: 12 }), (fields) => {
        const $defs: Record<string, Schema> = {};
        const properties: Record<string, Schema> = {};
        for (const { name, described, viaRef } of fields) {
          const schema: Schema = described ? { type: "number", description: `The ${name}.` } : { type: "number" };
          if (viaRef) {
            $defs[`D_${name}`] = schema;
            properties[name] = { $ref: `#/$defs/D_${name}` };
          } else properties[name] = schema;
        }
        const got = undescribedOutputFields({ $defs, procedures: [procedure("p", { $ref: "#/$defs/Out" })] });
        expect(got).toEqual([]);
        $defs["Out"] = { type: "object", properties };
        const counted = undescribedOutputFields({ $defs, procedures: [procedure("p", { $ref: "#/$defs/Out" })] });
        expect(counted).toEqual(fields.filter((f) => !f.described).map((f) => `p.${f.name}`));
      }),
      params("counts"),
    );
  });

  it("gives a count that a description on a field can only lower (property)", () => {
    fc.assert(
      fc.property(fc.uniqueArray(field, { selector: (f) => f.name, minLength: 1, maxLength: 12 }), fc.nat(), (fields, pick) => {
        const output = (described: (name: string) => boolean): Schema => ({
          type: "object",
          properties: Object.fromEntries(fields.map(({ name }) => [name, described(name) ? { type: "number", description: "A field." } : { type: "number" }])),
        });
        const chosen = fields[pick % fields.length]!.name;
        const before = undescribedOutputFields({ $defs: {}, procedures: [procedure("p", output((name) => fields.find((f) => f.name === name)!.described))] });
        const after = undescribedOutputFields({
          $defs: {},
          procedures: [procedure("p", output((name) => name === chosen || fields.find((f) => f.name === name)!.described))],
        });
        expect(after.length).toBeLessThanOrEqual(before.length);
        expect(after).not.toContain(`p.${chosen}`);
      }),
      params("lowers"),
    );
  });
});

describe("the ratchet of the output fields with no description", () => {
  it("fails only when the count goes above the ratchet", () => {
    expect(undescribedRose({ procedures: 3, functions: 3, undescribed: 5 }, { procedures: 3, functions: 3, undescribed: 4 })).toBe(true);
    expect(undescribedRose({ procedures: 3, functions: 3, undescribed: 4 }, { procedures: 3, functions: 3, undescribed: 4 })).toBe(false);
    expect(undescribedRose({ procedures: 3, functions: 3, undescribed: 2 }, { procedures: 3, functions: 3, undescribed: 4 })).toBe(false);
    // A coverage with no count has no limit, and sets none
    expect(undescribedRose({ procedures: 3, functions: 3, undescribed: 9 }, { procedures: 3, functions: 3 })).toBe(false);
    expect(undescribedRose({ procedures: 3, functions: 3 }, { procedures: 3, functions: 3, undescribed: 0 })).toBe(false);
  });

  it("records the count of now when the ratchet has none, and keeps the lower count after", () => {
    expect(raisedRatchet(undefined, { procedures: 3, functions: 4, undescribed: 6 })).toEqual({ procedures: 3, functions: 4, undescribed: 6 });
    expect(raisedRatchet({ procedures: 3, functions: 4 }, { procedures: 3, functions: 4, undescribed: 6 })).toEqual({ procedures: 3, functions: 4, undescribed: 6 });
    expect(raisedRatchet({ procedures: 3, functions: 4, undescribed: 6 }, { procedures: 3, functions: 4, undescribed: 2 })).toEqual({ procedures: 3, functions: 4, undescribed: 2 });
    expect(raisedRatchet({ procedures: 3, functions: 4, undescribed: 2 }, { procedures: 4, functions: 4, undescribed: 6 })).toEqual({ procedures: 4, functions: 4, undescribed: 2 });
    expect(raisedRatchet({ procedures: 3, functions: 4, undescribed: 2 }, { procedures: 3, functions: 4 })).toEqual({ procedures: 3, functions: 4, undescribed: 2 });
    // A fall of the procedures keeps their ratchet, and the count of the fields still takes the lower count
    expect(raisedRatchet({ procedures: 9, functions: 9, undescribed: 5 }, { procedures: 8, functions: 9, undescribed: 1 })).toEqual({ procedures: 9, functions: 9, undescribed: 1 });
  });

  const coverage: fc.Arbitrary<Coverage> = fc.record(
    { procedures: fc.nat(50), functions: fc.nat(50), undescribed: fc.nat(50) },
    { requiredKeys: ["procedures", "functions"] },
  );

  it("never lets a rise pass after a write: the written ratchet fails each count above it (property)", () => {
    fc.assert(
      fc.property(fc.option(coverage, { nil: undefined }), coverage, fc.integer({ min: 1, max: 20 }), (before, now, rise) => {
        const ratchet = raisedRatchet(before, now);
        if (ratchet.undescribed === undefined) {
          expect(before?.undescribed ?? now.undescribed).toBeUndefined();
          return;
        }
        expect(ratchet.undescribed).toBeLessThanOrEqual(now.undescribed ?? Number.POSITIVE_INFINITY);
        expect(ratchet.undescribed).toBeLessThanOrEqual(before?.undescribed ?? Number.POSITIVE_INFINITY);
        expect(undescribedRose({ ...now, undescribed: ratchet.undescribed + rise }, ratchet)).toBe(true);
        expect(undescribedRose({ ...now, undescribed: ratchet.undescribed }, ratchet)).toBe(false);
      }),
      params("never rises"),
    );
  });
});
