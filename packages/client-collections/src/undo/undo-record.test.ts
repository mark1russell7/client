/** The options of `UndoLog`, and the entries of the changes that a patch does not describe well. */

import { describe, expect, it } from "vitest";
import { fingerprintOf, InMemoryStorage, UndoLog, type CollectionStorage, type StoragePatch, type UndoEntry, type UndoEntryStorage, type UndoItemStorage, type UndoLogOptions } from "../index.js";

/** A log over one collection. */
function setup(options: UndoLogOptions = {}, notes: CollectionStorage<unknown> = new InMemoryStorage<unknown>()) {
  const log = new UndoLog(new InMemoryStorage<UndoEntry>(), () => notes, options);
  return { notes, log };
}

describe("UndoLog: the options", () => {
  it("refuses a cap that is not a whole number of 1 or more, and takes Infinity", async () => {
    for (const cap of [0, -1, 2.5, Number.NaN, "5" as unknown as number]) expect(() => setup({ cap })).toThrow(RangeError);
    const { log } = setup({ cap: Infinity });
    for (let n = 0; n < 60; n++) await log.record({ collection: "notes", id: "a", before: n, after: n + 1 });
    expect(await log.entries()).toHaveLength(60);
  });

  it("gives each write of an undo an origin, so an observer knows an undo", async () => {
    for (const [options, origin] of [[{}, "undo"], [{ origin: "mine" }, "mine"]] as const) {
      const { notes, log } = setup(options);
      await notes.setBatch([["a", { n: 2 }], ["b", { n: 1 }]]);
      await log.record({ collection: "notes", id: "a", before: { n: 1 }, after: { n: 2 }, group: "g" });
      await log.record({ collection: "notes", id: "b", before: undefined, after: { n: 1 }, group: "g" });
      const changes: unknown[] = [];
      notes.observe!((batch) => changes.push(...batch));
      await log.undo();
      expect(changes).toEqual([{ type: "delete", id: "b", origin }, { type: "set", id: "a", value: { n: 1 }, origin }]);
    }
  });

  it("works with storages that have only the methods that the log uses", async () => {
    const entries = new InMemoryStorage<UndoEntry>();
    const notes = new InMemoryStorage<unknown>();
    const few: UndoEntryStorage = { getAll: () => entries.getAll(), set: (id, entry) => entries.set(id, entry), deleteBatch: (ids) => entries.deleteBatch(ids) };
    const item: UndoItemStorage = { get: (id) => notes.get(id), set: (id, value) => notes.set(id, value), delete: (id) => notes.delete(id) };
    const log = new UndoLog(few, () => item);
    await notes.set("a", 2);
    await log.record({ collection: "notes", id: "a", before: 1, after: 2 });
    await log.undo();
    expect(await notes.get("a")).toBe(1);
  });
});

describe("UndoLog: the entry of a change", () => {
  it("keeps the whole item when the storage wrote another array than the patch gives", async () => {
    const patch: StoragePatch = { $insert: { "tags.0": "new" } };
    const before = { tags: ["a", "b"] };
    // The storage sorts the tags: the new tag is at index 2, and the inverse of the patch removes index 0
    const after = { tags: ["a", "b", "new"] };
    const { notes, log } = setup();
    await notes.set("a", after);
    const entry = await log.record({ collection: "notes", id: "a", before, patch, after });
    expect(entry.inverse).toBeUndefined();
    await log.undo();
    expect(await notes.get("a")).toEqual(before);
  });

  it("does not keep a patch that changed no item, because another writer removed it", async () => {
    const { notes, log } = setup();
    await notes.set("b", { n: 2 });
    await log.record({ collection: "notes", id: "b", before: { n: 1 }, after: { n: 2 } });
    const before = { n: 1 };
    const patch: StoragePatch = { $set: { n: 2 } };
    const after = await notes.patch!("gone", patch);
    expect(after).toBeUndefined();
    const entry = await log.record({ collection: "notes", id: "gone", before, patch, after });
    expect((await log.entries()).map(({ key }) => key)).not.toContain(entry.key);
    // The undo takes the change before it, and does not bring the removed item back
    expect((await log.undo()).map(({ id }) => id)).toEqual(["b"]);
    expect(await notes.has("gone")).toBe(false);
  });

  it("writes a stored null back, and removes an item that did not exist", async () => {
    const { notes, log } = setup();
    await notes.setBatch([["null", 1], ["new", 1]]);
    await log.record({ collection: "notes", id: "null", before: null, storedNull: true, after: 1 });
    await log.undo();
    expect([await notes.has("null"), await notes.get("null")]).toEqual([true, null]);
    await log.record({ collection: "notes", id: "new", before: null, after: 1 });
    await log.undo();
    expect(await notes.has("new")).toBe(false);
  });

  it("rejects an item that has no fingerprint, and keeps no entry", async () => {
    const { notes, log } = setup();
    const after = { failure: new Error("lost") };
    await notes.set("a", after);
    await expect(log.record({ collection: "notes", id: "a", before: undefined, after })).rejects.toThrow(TypeError);
    expect(await log.entries()).toEqual([]);
  });
});

describe("fingerprintOf: the items with one fingerprint", () => {
  class Point {
    x: number;
    constructor(x: number) {
      this.x = x;
    }
  }
  const pairs: ReadonlyArray<readonly [string, unknown, unknown]> = [
    ["undefined and null", undefined, null],
    ["a field with undefined, and a missing field", { a: 1, b: undefined }, { a: 1 }],
    ["undefined in a list, and null", [undefined], [null]],
    ["a number that is not finite in a list, and null", [Number.NaN, Infinity], [null, null]],
    ["-0 and 0", [-0], [0]],
    ["an instance of a class, and a plain object", new Point(1), { x: 1 }],
  ];
  it.each(pairs)("%s", (_name, a, b) => {
    expect(fingerprintOf(a)).toBe(fingerprintOf(b));
  });

  it("differs for two items that are not such a pair", () => {
    const items: unknown[] = [null, {}, [], 0, "", false, "0", [0], { a: 0 }, { a: null }, new Date(0), new Map(), new Set(), 1n, 1];
    expect(new Set(items.map(fingerprintOf)).size).toBe(items.length);
  });
});
