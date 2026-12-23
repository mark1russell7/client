/** The tests of the family of the key stores: the text of a value, the turns of a step, and the count with no step of the store. */

import { rejects } from "@mark1russell7/rigor-testkit";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { keyFamily, pageMethod, textOfValue, untilDone, valueOfText, type KeyRecords } from "./family.js";
import { memoryRecords } from "./memory.js";

describe("the text of a value", () => {
  it("gives each JSON value back", () => {
    fc.assert(fc.property(fc.oneof(fc.jsonValue(), fc.string(), fc.constantFrom("1", "null", "\"a\"", " 1", "")), (value) => {
      const text = textOfValue(value);
      expect(JSON.stringify(valueOfText(text))).toBe(JSON.stringify(value));
    }), { seed: 11 });
  });

  it("is the string itself, when the string is not JSON, so a different program reads it", () => {
    expect([textOfValue("hello"), textOfValue("5"), textOfValue(5), textOfValue({ a: 1 })]).toEqual(["hello", "\"5\"", "5", "{\"a\":1}"]);
    expect(() => textOfValue(() => undefined)).toThrow(TypeError);
  });
});

describe("a step with turns", () => {
  it("starts again after a conflict, and stops with a conflict after many turns", async () => {
    let turns = 0;
    expect(await untilDone("a", async () => (++turns < 5 ? "conflict" : turns))).toBe(5);
    turns = 0;
    expect(await rejects(() => untilDone("a", async () => (turns++, "conflict")), "the step")).toMatchObject({ code: "VERSION_CONFLICT", conflicts: [{ id: "a" }] });
    expect(turns).toBe(100);
  });
});

describe("the keys of a store", () => {
  it("have only the methods that the records of the store can do", () => {
    const { read, write } = memoryRecords(() => 0);
    const keys = keyFamily({ read, write });
    expect([keys.keys, keys.entries, keys.observe]).toEqual([undefined, undefined, undefined]);
  });

  it("use the names and the count of the store, when it has them", async () => {
    const calls: unknown[] = [];
    const records: KeyRecords = { ...memoryRecords(() => 0), names: async (page) => (calls.push(page), ["a"]), add: async (...args) => (calls.push(args), 7) };
    const keys = keyFamily(records);
    expect([await keys.keys!({ limit: 1 }), await keys.add!("a", 2, { seconds: 0.0001 })]).toEqual([["a"], 7]);
    expect(calls).toEqual([{ limit: 1 }, ["a", 2, 1]]);
  });

  it("fill a page after a name that went between the list and its read", async () => {
    const all = ["a", "b", "c", "d"];
    const names: NonNullable<KeyRecords["names"]> = async ({ after = "", limit }) => all.filter((name) => name > after).slice(0, limit);
    const page = pageMethod({ names, read: async (name) => (name === "b" ? undefined : { text: name, version: "1" }) })!;
    expect((await page({ limit: 2 })).map(({ name }) => name)).toEqual(["a", "c"]);
    expect((await page({ limit: 9 })).map(({ name }) => name)).toEqual(["a", "c", "d"]);
  });

  it("name the current value and its version in a conflict", async () => {
    const keys = keyFamily(memoryRecords(() => 0));
    await keys.set("a", { n: 1 }, {});
    const { version } = (await keys.get("a"))!;
    expect(await rejects(() => keys.set("a", 2, { expectedVersion: "old" }), "the write")).toMatchObject({ conflicts: [{ id: "a", expected: "old", found: true, value: { n: 1 }, version }] });
    expect(await rejects(() => keys.delete("b", { expectedVersion: "old" }), "the delete")).toMatchObject({ conflicts: [{ id: "b", expected: "old", found: false, version: null }] });
  });
});
