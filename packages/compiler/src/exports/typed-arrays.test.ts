/**
 * The table of the typed arrays of the codec `typed-array` (TYPED_ARRAYS). The check of an input
 * uses the schema of the items. Then the loader makes the typed array with `from`. The schema must
 * agree with the values that the typed array holds. A wrong count of bits or a wrong sign in the
 * table lets a value through the check. Then the typed array holds a different number.
 */

import * as fc from "fast-check";
import { describe, expect, it } from "vitest";
import { codecDecoder } from "./codecs.js";
import { jsonValue } from "./json.js";
import { TYPED_ARRAYS, type TypedArrayType } from "./typed-arrays.js";
import { CODEC_KEYWORD, TYPED_ARRAY_KEYWORD } from "./types.js";

const INTEGER_TYPES = ["Int8Array", "Uint8Array", "Uint8ClampedArray", "Int16Array", "Uint16Array", "Int32Array", "Uint32Array"];
const FLOAT_TYPES = ["Float32Array", "Float64Array"];

/** The typed array class of a name, for example Int8Array. */
function classOf(name: string): new (length: number) => ArrayLike<number> {
  const found = (globalThis as unknown as Record<string, unknown>)[name];
  if (typeof found !== "function") throw new Error(`No typed array has the name ${name}`);
  return found as new (length: number) => ArrayLike<number>;
}

/** The entry of a name in the table. */
function typeOf(name: string): TypedArrayType {
  const type = TYPED_ARRAYS.get(name);
  if (type === undefined) throw new Error(`The table has no entry ${name}`);
  return type;
}

/** The range of the items of an integer type, from its schema. */
function rangeOf(name: string): { readonly min: number; readonly max: number } {
  const items = typeOf(name).items;
  expect(items["type"], name).toBe("integer");
  return { min: items["minimum"] as number, max: items["maximum"] as number };
}

/** True when the typed array of the entry holds the value with no change. */
const holds = (name: string, value: number): boolean => Array.from(typeOf(name).from([value]))[0] === value;

describe("TYPED_ARRAYS", () => {
  it("has one entry for each typed array of numbers, also for bytes", () => {
    expect([...TYPED_ARRAYS.keys()]).toEqual([...INTEGER_TYPES, ...FLOAT_TYPES]);
    expect(typeOf("Uint8Array").items).toEqual({ type: "integer", minimum: 0, maximum: 255 });
  });

  it("gives each integer type the range of the values that it holds, and no wider range", () => {
    for (const name of INTEGER_TYPES) {
      const { min, max } = rangeOf(name);
      expect(holds(name, min) && holds(name, max), `${name} holds ${String(min)} and ${String(max)}`).toBe(true);
      expect(holds(name, min - 1), `${name} does not hold ${String(min - 1)}`).toBe(false);
      expect(holds(name, max + 1), `${name} does not hold ${String(max + 1)}`).toBe(false);
    }
  });

  it("gives each float type the items of all numbers", () => {
    for (const name of FLOAT_TYPES) expect(typeOf(name).items, name).toEqual({ type: "number" });
  });

  it("makes the typed array of its own name", () => {
    for (const name of [...INTEGER_TYPES, ...FLOAT_TYPES]) {
      const made = typeOf(name).from([1, 2]);
      expect(made, name).toBeInstanceOf(classOf(name));
      expect(Array.from(made), name).toEqual([1, 2]);
    }
  });

  it("makes a typed array that holds each list of values in the range of its items (property)", () => {
    for (const name of INTEGER_TYPES) {
      const { min, max } = rangeOf(name);
      fc.assert(
        fc.property(fc.array(fc.integer({ min, max }), { maxLength: 8 }), (values) => {
          const made = typeOf(name).from(values);
          return made instanceof classOf(name) && Array.from(made).every((value, index) => value === values[index]) && made.length === values.length;
        }),
        { seed: 40_402, numRuns: 100 },
      );
    }
  });

  it("changes each value past the range of its items (property)", () => {
    for (const name of INTEGER_TYPES) {
      const { min, max } = rangeOf(name);
      const past = fc.oneof(fc.integer({ min: min - 2 ** 20, max: min - 1 }), fc.integer({ min: max + 1, max: max + 2 ** 20 }));
      fc.assert(
        fc.property(past, (value) => !holds(name, value)),
        { seed: 40_403, numRuns: 100 },
      );
    }
  });

  it("gives bytes back from their JSON form, also in a union with a string (property)", () => {
    const bytes = { type: "array", items: { ...typeOf("Uint8Array").items }, [CODEC_KEYWORD]: "typed-array", [TYPED_ARRAY_KEYWORD]: "Uint8Array" };
    const alone = codecDecoder(bytes, {})!;
    const union = codecDecoder({ anyOf: [{ type: "string" }, bytes] }, {})!;
    fc.assert(
      fc.property(fc.uint8Array({ maxLength: 64 }), fc.string({ maxLength: 16 }), (value, text) => {
        const json = jsonValue(value);
        // The JSON form is a list of the integers, and JSON text keeps it
        const same = (decoded: unknown) => decoded instanceof Uint8Array && decoded.length === value.length && decoded.every((item, index) => item === value[index]);
        return (
          Array.isArray(json) &&
          same(alone(JSON.parse(JSON.stringify(json)))) &&
          same(union(json)) &&
          // A string of the union stays a string, also a string that is base64 text
          union(text) === text
        );
      }),
      { seed: 40_404, numRuns: 200 },
    );
  });
});
