/**
 * The field text of the procedures of an exports manifest (`./field-text.ts`). A bundle of MCP
 * tools keeps a generated procedure out of its tools while a field of the procedure has no
 * description. The manifests of these tests are written by hand, so each test reads one case.
 * The seeds of the property tests come from `rigor-generators`, so each run checks the same cases.
 */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { fieldsWithoutText, proceduresWithoutText } from "./field-text.js";
import { EXPORTS_MANIFEST_FORMAT, type ExportProcedure, type ExportsJsonSchema, type ExportsManifest } from "./types.js";

const RUNS = 200;

/** The parameters of each property: a seed from the name of the test, and the number of runs. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`compiler field-text: ${name}`), numRuns: RUNS });

const NUMBER = { type: "number" };
const described = (description: string): ExportsJsonSchema => ({ type: "number", description });

/** A procedure of the package demo with these input properties and this output. */
function procedure(name: string, properties: Record<string, unknown>, output: ExportsJsonSchema): ExportProcedure {
  return {
    name,
    path: ["demo", name],
    params: Object.keys(properties),
    input: { type: "object", properties, required: Object.keys(properties), additionalProperties: false },
    output,
  };
}

function manifestOf(procedures: ExportProcedure[], defs: ExportsManifest["$defs"] = {}): ExportsManifest {
  return { format: EXPORTS_MANIFEST_FORMAT, package: "demo", entry: ".", namespace: ["demo"], $defs: defs, procedures, exempt: [], others: { classes: [], values: 0, types: 0 } };
}

const POINT = {
  type: "object",
  description: "A point.",
  properties: { lat: described("The latitude."), lon: NUMBER },
  required: ["lat", "lon"],
};

describe("fieldsWithoutText", () => {
  it("names each input field and each field of an object output with no description", () => {
    const manifest = manifestOf([], { Point: POINT });
    const p = procedure("move", { from: { $ref: "#/$defs/Point" }, km: described("The distance.") }, { $ref: "#/$defs/Point" });
    // The input field `from` takes the text of its definition. The output is the point: its field `lon` has no text.
    expect(fieldsWithoutText(manifest, p)).toEqual(["output.lon"]);
    const bare = procedure("bare", { a: NUMBER, b: { type: "string", description: "  " } }, NUMBER);
    expect(fieldsWithoutText(manifest, bare)).toEqual(["input.a", "input.b"]);
  });

  it("gives no output field for an output that is not an object", () => {
    const manifest = manifestOf([]);
    for (const output of [NUMBER, { type: "array", items: NUMBER }, { anyOf: [NUMBER, { type: "string" }] }, { type: "null" }]) {
      expect(fieldsWithoutText(manifest, procedure("f", { a: described("A.") }, output))).toEqual([]);
    }
  });

  it("gives an empty list for an input with no fields", () => {
    expect(fieldsWithoutText(manifestOf([]), procedure("none", {}, NUMBER))).toEqual([]);
  });

  it("names exactly the fields with no text, for any mix of fields", () => {
    const field = fc.record({ name: fc.stringMatching(/^[a-z][a-zA-Z0-9]{0,7}$/), text: fc.option(fc.string({ maxLength: 8 }), { nil: undefined }) });
    fc.assert(
      fc.property(fc.uniqueArray(field, { selector: (f) => f.name, maxLength: 6 }), fc.uniqueArray(field, { selector: (f) => f.name, maxLength: 6 }), (inputs, outputs) => {
        const schemaOf = (text: string | undefined): ExportsJsonSchema => (text === undefined ? NUMBER : described(text));
        const p = procedure(
          "mix",
          Object.fromEntries(inputs.map((f) => [f.name, schemaOf(f.text)])),
          { type: "object", properties: Object.fromEntries(outputs.map((f) => [f.name, schemaOf(f.text)])) },
        );
        const without = (fields: typeof inputs, side: string): string[] =>
          fields.filter((f) => f.text === undefined || f.text.trim() === "").map((f) => `${side}.${f.name}`);
        expect(fieldsWithoutText(manifestOf([p]), p)).toEqual([...without(inputs, "input"), ...without(outputs, "output")]);
      }),
      params("mix"),
    );
  });
});

describe("proceduresWithoutText", () => {
  it("gives the keys of the procedures with a field that has no text, in the order of the manifest", () => {
    const manifest = manifestOf([
      procedure("ready", { a: described("A.") }, NUMBER),
      procedure("bare", { a: NUMBER }, NUMBER),
      procedure("halfOut", {}, { type: "object", properties: { x: NUMBER } }),
    ]);
    expect(proceduresWithoutText(manifest)).toEqual(["demo.bare", "demo.halfOut"]);
  });

  it("is empty for a manifest with text for each field, and gives the encoded key of a name with a dot", () => {
    expect(proceduresWithoutText(manifestOf([procedure("ready", { a: described("A.") }, NUMBER)]))).toEqual([]);
    const dotted: ExportProcedure = { ...procedure("x", { a: NUMBER }, NUMBER), path: ["demo", "a.b"] };
    expect(proceduresWithoutText(manifestOf([dotted]))).toEqual(["demo.a%2Eb"]);
  });
});
