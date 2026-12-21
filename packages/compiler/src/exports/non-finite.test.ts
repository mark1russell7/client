/**
 * The codec `non-finite`: the JSON form of `Infinity`, `-Infinity` and `NaN`. The encoder
 * (`jsonValue()`) gives the string of each such number. The decoder gives the number again. The
 * generator gives each number the codec only when the overlay sets `nonFinite`.
 */

import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, ProcedureRegistry, registerModules } from "@procedures/client/browser";
import { generateExportsManifest } from "../generate.js";
import { stubTransport } from "../../test/harness.js";
import * as fixture from "../../test/exports/functions.js";
import { NON_FINITE_FORMS, codecDecoder, nonFiniteNumberSchema } from "./codecs.js";
import { exportsModule, jsonValue } from "./load.js";
import { CODEC_KEYWORD, TYPED_ARRAY_KEYWORD, type ExportsManifest } from "./types.js";

const fixtureDir = join(dirname(fileURLToPath(import.meta.url)), "..", "..", "test", "exports");
const PURE = { reads: [], writes: [] };
// One run of the generator builds a TypeScript program with the types of Node.js: 1 to 3 s, more under coverage
const GENERATE_TIMEOUT = 30_000;
/** The parameters of each property: a seed from the name of the test. */
const params = <T>(name: string): fc.Parameters<T> => ({ seed: seedOf(`compiler non-finite: ${name}`), numRuns: 200 });

function manifestOf(nonFinite: boolean): ExportsManifest {
  return generateExportsManifest({
    declarations: join(fixtureDir, "fixture.d.ts"),
    package: "fixture",
    namespace: ["fixture"],
    overlay: { effects: PURE, ...(nonFinite ? { nonFinite: true } : {}) },
  });
}

function clientOf(manifest: ExportsManifest): Client {
  const registry = new ProcedureRegistry();
  registerModules(registry, [exportsModule(manifest, fixture)]);
  return new Client({ transport: stubTransport }).useRegistry(registry);
}

const NUMBER = nonFiniteNumberSchema();

describe("the encoder and the decoder of a number that is not finite", () => {
  it("gives the string of each number that is not finite, at each depth, and keeps each finite number", () => {
    expect(jsonValue(Infinity)).toBe("Infinity");
    expect(jsonValue(-Infinity)).toBe("-Infinity");
    expect(jsonValue(NaN)).toBe("NaN");
    expect(jsonValue({ slack: Infinity, at: [1, NaN], index: new Map([[-Infinity, 0]]) })).toEqual({ slack: "Infinity", at: [1, "NaN"], index: [["-Infinity", 0]] });
    expect(jsonValue(new Float64Array([0.5, Infinity]))).toEqual([0.5, "Infinity"]);
    const finite = { a: 1, b: [2, -0.5] };
    expect(jsonValue(finite)).toBe(finite);
  });

  it("gives each number again from its JSON form, through JSON text", () => {
    const decode = codecDecoder({ type: "array", items: NUMBER }, {})!;
    // fc.double() can draw no number that is not finite in a run, so the three come in on purpose
    const number = fc.oneof(fc.double(), fc.constantFrom(Infinity, -Infinity, NaN));
    fc.assert(
      fc.property(fc.array(number, { minLength: 1 }), (values) => {
        const decoded = decode(JSON.parse(JSON.stringify(jsonValue(values)))) as number[];
        return decoded.length === values.length && decoded.every((value, index) => Object.is(value, values[index]) || (value === 0 && values[index] === 0));
      }),
      params("round trip"),
    );
  });

  it("has the forms of the JSON mapping of protobuf, and the schema refuses another string", () => {
    expect(NON_FINITE_FORMS).toEqual(["Infinity", "-Infinity", "NaN"]);
    expect(NUMBER).toEqual({ anyOf: [{ type: "number" }, { enum: ["Infinity", "-Infinity", "NaN"], [CODEC_KEYWORD]: "non-finite" }] });
    const decode = codecDecoder(NUMBER, {})!;
    expect(decode("-Infinity")).toBe(-Infinity);
    expect(decode(3)).toBe(3);
    // A value that no member accepts stays as it is: the check of the input refuses it before
    expect(decode("inf")).toBe("inf");
  });
});

describe("the overlay field nonFinite", () => {
  const plain = manifestOf(false);
  const nonFinite = manifestOf(true);
  const procedureOf = (manifest: ExportsManifest, name: string) => manifest.procedures.find((procedure) => procedure.name === name)!;

  it("gives each number the codec, also in a definition and in the items of a float array", () => {
    expect(procedureOf(nonFinite, "add").input).toMatchObject({ properties: { a: { ...NUMBER, description: "The first number." }, b: NUMBER } });
    expect(procedureOf(nonFinite, "add").output).toEqual(NUMBER);
    expect(nonFinite.$defs["Point"]).toMatchObject({ properties: { x: { ...NUMBER, description: "The x coordinate." }, y: NUMBER } });
    expect(procedureOf(nonFinite, "halves").output).toMatchObject({
      properties: { halves: { type: "array", items: NUMBER, [CODEC_KEYWORD]: "typed-array", [TYPED_ARRAY_KEYWORD]: "Float64Array" } },
    });
    // An integer type keeps its range: it holds no number that is not finite
    expect(procedureOf(nonFinite, "squares").output).toMatchObject({ items: { type: "integer" } });
    // The same functions have a procedure, with or without the codec
    expect(nonFinite.procedures.map((procedure) => procedure.name)).toEqual(plain.procedures.map((procedure) => procedure.name));
  }, GENERATE_TIMEOUT);

  it("keeps a plain number with no overlay field", () => {
    expect(procedureOf(plain, "add").output).toEqual({ type: "number" });
    expect(JSON.stringify(plain)).not.toContain('"non-finite"');
  }, GENERATE_TIMEOUT);

  it("takes and gives a number that is not finite in a call, also through a sub-program", async () => {
    const client = clientOf(nonFinite);
    expect(await client.exec(["fixture", "add"], { a: "Infinity", b: 1 })).toBe("Infinity");
    expect(await client.exec(["fixture", "minus"], { a: "Infinity", b: "Infinity" })).toBe("NaN");
    expect(await client.exec(["fixture", "add"], { a: 1, b: 2 })).toBe(3);
    expect(await client.exec(["fixture", "norm"], { point: { x: "-Infinity", y: 0 } })).toBe("Infinity");
    expect(await client.exec(["fixture", "halves"], { values: ["Infinity", 3] })).toEqual({ halves: ["Infinity", 1.5] });
    // The sub-program gets the JSON form of each argument, and its operator decodes it
    const plusOne = { $proc: ["fixture", "add"], input: { a: { $ref: "value" }, b: 1 }, $when: "$never" };
    expect(await client.exec(["fixture", "apply"], { values: ["-Infinity", 1], fn: plusOne })).toEqual(["-Infinity", 2]);
    await expect(client.exec(["fixture", "add"], { a: "inf", b: 1 })).rejects.toThrow();
  }, GENERATE_TIMEOUT);

  it("refuses the form of a number that is not finite with no overlay field", async () => {
    const client = clientOf(plain);
    await expect(client.exec(["fixture", "add"], { a: "Infinity", b: 1 })).rejects.toThrow();
    // The output is a string that the schema of a plain number refuses
    await expect(client.exec(["fixture", "add"], { a: Number.MAX_VALUE, b: Number.MAX_VALUE })).rejects.toThrow();
  }, GENERATE_TIMEOUT);
});
