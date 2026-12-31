/** The linked context: the values of a context with no copy of a map. */
import { ROOT_CONTEXT, createContextKey, type Context } from "@opentelemetry/api";
import { describe, expect, it } from "vitest";
import { MAX_LINKS, linked } from "./linked-context.js";

const [a, b, c] = ["a", "b", "c"].map((name) => createContextKey(name)) as [symbol, symbol, symbol];

/** The count of the objects from a context down to the context that is no link. */
function depthOf(context: Context): number {
  let count = 0;
  for (let at = context as Context & { below?: Context }; at.below !== undefined; at = at.below as typeof at) count++;
  return count;
}

describe("a linked context", () => {
  it("has the values of the context below it, and adds a value with no change of that context", () => {
    const below = ROOT_CONTEXT.setValue(a, 1);
    const above = linked(below).setValue(b, 2);
    expect([above.getValue(a), above.getValue(b), above.getValue(c)]).toEqual([1, 2, undefined]);
    expect(below.getValue(b)).toBeUndefined();
    expect(linked(below).getValue(a)).toBe(1);
  });

  it("gives the newest value of a key, and each older context keeps its own value", () => {
    const first = linked(ROOT_CONTEXT.setValue(a, 0)).setValue(a, 1);
    const second = first.setValue(a, 2);
    expect([first.getValue(a), second.getValue(a)]).toEqual([1, 2]);
  });

  it("gives no value for a deleted key, also when the context below has one", () => {
    const below = ROOT_CONTEXT.setValue(a, 1);
    expect(linked(below).deleteValue(a).getValue(a)).toBeUndefined();
    const above = linked(below).setValue(b, 2).deleteValue(b);
    expect([above.getValue(a), above.getValue(b)]).toEqual([1, undefined]);
    expect(above.setValue(b, 3).getValue(b)).toBe(3);
  });

  it("keeps the links of a loop below the limit, with the newest value of each key", () => {
    let context = linked(ROOT_CONTEXT.setValue(a, "root")).setValue(b, "kept");
    for (let round = 0; round < MAX_LINKS * 10; round++) {
      context = context.setValue(c, round);
      expect(depthOf(context)).toBeLessThanOrEqual(MAX_LINKS);
      expect(context.getValue(c)).toBe(round);
    }
    expect([context.getValue(a), context.getValue(b)]).toEqual(["root", "kept"]);
  });

  it("drops the hidden values at the limit, so a loop does not keep its old rounds", () => {
    let context = linked(ROOT_CONTEXT);
    for (let round = 0; round <= MAX_LINKS; round++) context = context.setValue(c, { round });
    const held: unknown[] = [];
    for (let at = context as Context & { below?: Context; value?: unknown }; at.below !== undefined; at = at.below as typeof at) held.push(at.value);
    expect(held).toEqual([{ round: MAX_LINKS }, { round: MAX_LINKS - 1 }]);
  });
});
