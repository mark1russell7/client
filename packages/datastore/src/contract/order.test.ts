/** The tests of the order of the names: it is the order of the UTF-8 bytes. */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { compareNames, isBroken } from "./order.js";

const sign = (order: number): number => Math.sign(order);

describe("the order of two names", () => {
  it("is the order of their UTF-8 bytes", () => {
    const name = fc.string({ unit: fc.constantFrom("a", "b", "\u00e9", "\ud7ff", "\ue000", "\uffee", "\u{10000}", "\u{1f331}", "\u{10ffff}"), maxLength: 6 });
    fc.assert(fc.property(name, name, (a, b) => {
      expect(sign(compareNames(a, b))).toBe(Buffer.compare(Buffer.from(a), Buffer.from(b)));
    }), { seed: 7 });
  });

  it("is not the order of the code units", () => {
    expect(["\u{1f331}", "\uffee"].sort()).toEqual(["\u{1f331}", "\uffee"]);
    expect(["\u{1f331}", "\uffee"].sort(compareNames)).toEqual(["\uffee", "\u{1f331}"]);
  });
});

it("a name with a half of a surrogate pair is broken", () => {
  expect(["a", "\u{1f331}", "", "\ud83c", "a\udf31b"].map(isBroken)).toEqual([false, false, false, true, true]);
});
