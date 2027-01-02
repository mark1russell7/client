/**
 * The split of a queued batch into operations of one id each (roadmap CLI-108), and the removal of one id from a batch.
 */

import { describe, expect, it } from "vitest";
import { chunksOf, isQueuedOperation, jsonBytes, singlesOf, touches, withoutId, type QueuedOperation } from "./queue.js";

describe("singlesOf", () => {
  it("gives each item of a set batch its own set, with the base version of its id", () => {
    const op: QueuedOperation = { type: "setBatch", data: { items: [["a", 1], ["b", 2]] }, timestamp: 5, base: [["b", "v2"]] };
    expect(singlesOf(op)).toEqual([
      { type: "set", data: { id: "a", value: 1 }, timestamp: 5 },
      { type: "set", data: { id: "b", value: 2 }, timestamp: 5, base: [["b", "v2"]] },
    ]);
  });

  it("gives each id of a delete batch its own delete, and keeps a null base version", () => {
    const op: QueuedOperation = { type: "deleteBatch", data: { ids: ["a", "b"] }, timestamp: 7, base: [["a", null]] };
    expect(singlesOf(op)).toEqual([
      { type: "delete", data: { id: "a" }, timestamp: 7, base: [["a", null]] },
      { type: "delete", data: { id: "b" }, timestamp: 7 },
    ]);
  });

  it("gives a set, a delete and a clear as they are", () => {
    for (const op of [
      { type: "set", data: { id: "a", value: 1 }, timestamp: 1 },
      { type: "delete", data: { id: "a" }, timestamp: 1 },
      { type: "clear", data: {}, timestamp: 1 },
    ] satisfies QueuedOperation[]) expect(singlesOf(op)).toEqual([op]);
  });
});

describe("withoutId", () => {
  it("removes one id from a batch, and removes a batch that has no id left", () => {
    expect(withoutId({ type: "setBatch", data: { items: [["a", 1], ["b", 2]] }, timestamp: 1 }, "a")).toEqual({ type: "setBatch", data: { items: [["b", 2]] }, timestamp: 1 });
    expect(withoutId({ type: "deleteBatch", data: { ids: ["a"] }, timestamp: 1 }, "a")).toBeUndefined();
    expect(withoutId({ type: "set", data: { id: "b", value: 2 }, timestamp: 1 }, "a")).toEqual({ type: "set", data: { id: "b", value: 2 }, timestamp: 1 });
  });

  it("removes the base version and the base value of the id, and the lists that have no id left", () => {
    const op: QueuedOperation = { type: "setBatch", data: { items: [["a", 1], ["b", 2]] }, timestamp: 1, base: [["a", "v1"], ["b", "v2"]], baseValues: [["a", 0]] };
    expect(withoutId(op, "a")).toStrictEqual({ type: "setBatch", data: { items: [["b", 2]] }, timestamp: 1, base: [["b", "v2"]] });
    expect(withoutId({ type: "deleteBatch", data: { ids: ["a", "b"] }, timestamp: 1, base: [["a", null]] }, "a")).toStrictEqual({ type: "deleteBatch", data: { ids: ["b"] }, timestamp: 1 });
  });
});

describe("touches", () => {
  it("is true for each id of a clear, and only for the own ids of a write of an item with the id *", () => {
    expect(touches({ type: "clear", data: {}, timestamp: 1 }, "a")).toBe(true);
    const star: QueuedOperation = { type: "set", data: { id: "*", value: 1 }, timestamp: 1 };
    expect(touches(star, "*")).toBe(true);
    expect(touches(star, "a")).toBe(false);
  });
});

describe("isQueuedOperation", () => {
  const good: Array<[string, unknown]> = [
    ["a set", { type: "set", data: { id: "a", value: 1 }, timestamp: 1 }],
    ["a set whose undefined value JSON dropped", { type: "set", data: { id: "a" }, timestamp: 1 }],
    ["a delete", { type: "delete", data: { id: "a" }, timestamp: 1 }],
    ["a set batch", { type: "setBatch", data: { items: [["a", 1]] }, timestamp: 1 }],
    ["a delete batch", { type: "deleteBatch", data: { ids: ["a"] }, timestamp: 1 }],
    ["a clear", { type: "clear", data: {}, timestamp: 1 }],
    ["base versions and base values", { type: "set", data: { id: "a", value: 1 }, timestamp: 1, base: [["a", null], ["b", "v"]], baseValues: [["a", { n: 1 }]] }],
  ];
  it.each(good)("accepts %s", (_name, value) => expect(isQueuedOperation(value)).toBe(true));

  const bad: Array<[string, unknown]> = [
    ["null", null],
    ["a text", "set"],
    ["an unknown type", { type: "move", data: { id: "a" }, timestamp: 1 }],
    ["no time", { type: "set", data: { id: "a", value: 1 } }],
    ["no data", { type: "set", timestamp: 1 }],
    ["a clear with null data", { type: "clear", data: null, timestamp: 1 }],
    ["a set without an id", { type: "set", data: {}, timestamp: 1 }],
    ["a delete with a number as its id", { type: "delete", data: { id: 1 }, timestamp: 1 }],
    ["a set batch without items", { type: "setBatch", data: {}, timestamp: 1 }],
    ["a set batch with an item that is not a pair", { type: "setBatch", data: { items: ["a"] }, timestamp: 1 }],
    ["a delete batch without ids", { type: "deleteBatch", data: {}, timestamp: 1 }],
    ["a delete batch with a number", { type: "deleteBatch", data: { ids: ["a", 1] }, timestamp: 1 }],
    ["a base version that is a number", { type: "set", data: { id: "a", value: 1 }, timestamp: 1, base: [["a", 1]] }],
    ["base values that are no list", { type: "set", data: { id: "a", value: 1 }, timestamp: 1, baseValues: {} }],
  ];
  it.each(bad)("refuses %s", (_name, value) => expect(isQueuedOperation(value)).toBe(false));
});

describe("jsonBytes", () => {
  it("counts the UTF-8 bytes of the JSON text, and gives 0 for a value without one", () => {
    expect(jsonBytes({ a: 1 })).toBe(7);
    expect(jsonBytes("é")).toBe(4);
    expect(jsonBytes(undefined)).toBe(0);
    expect(jsonBytes(1n)).toBe(0);
  });
});

describe("chunksOf", () => {
  it("cuts a batch at the cap of items, in its order, with the base version of each id", () => {
    const op: QueuedOperation = { type: "setBatch", data: { items: [["a", 1], ["b", 2], ["c", 3]] }, timestamp: 4, base: [["a", "1"], ["c", null]], baseValues: [["c", null]] };
    expect(chunksOf(op, 2, 1000)).toEqual([
      { type: "setBatch", data: { items: [["a", 1], ["b", 2]] }, timestamp: 4, base: [["a", "1"]] },
      { type: "setBatch", data: { items: [["c", 3]] }, timestamp: 4, base: [["c", null]], baseValues: [["c", null]] },
    ]);
  });

  it("cuts a batch at the cap of bytes, and puts an entry over the cap in a chunk alone", () => {
    // The JSON text of ["a",1] is 7 bytes, of the comma 1, and of the big entry 25
    const op: QueuedOperation = { type: "setBatch", data: { items: [["a", 1], ["b", 1], ["big", "x".repeat(17)], ["c", 1]] }, timestamp: 1 };
    const idsOfChunks = (source: QueuedOperation, maxBytes: number): string[][] => chunksOf(source, 100, maxBytes).map((chunk) => (chunk.data as { items: Array<[string, unknown]> }).items.map(([id]) => id));
    expect(idsOfChunks(op, 15)).toEqual([["a", "b"], ["big"], ["c"]]);
    // The comma counts too
    expect(idsOfChunks(op, 14)).toEqual([["a"], ["b"], ["big"], ["c"]]);
    // A letter with 2 UTF-8 bytes: ["a","é"] is 9 characters and 10 bytes
    const letters: QueuedOperation = { type: "setBatch", data: { items: [["a", "é"], ["b", "é"]] }, timestamp: 1 };
    expect(idsOfChunks(letters, 21)).toEqual([["a", "b"]]);
    expect(idsOfChunks(letters, 20)).toEqual([["a"], ["b"]]);
  });

  it("cuts a delete batch, and gives a batch within the caps, a set and a clear as they are", () => {
    expect(chunksOf({ type: "deleteBatch", data: { ids: ["a", "b", "c"] }, timestamp: 1 }, 2, 1000)).toEqual([
      { type: "deleteBatch", data: { ids: ["a", "b"] }, timestamp: 1 },
      { type: "deleteBatch", data: { ids: ["c"] }, timestamp: 1 },
    ]);
    for (const op of [
      { type: "setBatch", data: { items: [["a", 1]] }, timestamp: 1 },
      { type: "set", data: { id: "a", value: 1 }, timestamp: 1 },
      { type: "clear", data: {}, timestamp: 1 },
    ] satisfies QueuedOperation[]) expect(chunksOf(op, 1, 1)).toEqual([op]);
  });
});
