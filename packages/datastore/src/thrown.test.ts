import { expect, it } from "vitest";
import { thrownAs } from "./thrown.js";

it("gives an error of the expected kind, and throws each other one again", () => {
  const error = new RangeError("too deep");
  expect(thrownAs(error, RangeError)).toBe(error);
  expect(() => thrownAs(error, TypeError)).toThrow(error);
  expect(() => thrownAs("a text", Error)).toThrow("a text");
});
