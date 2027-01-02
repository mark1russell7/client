/**
 * The tests of the steps of an `UndoLog`: the groups at the cap, a write that fails, the discard of a conflict, calls at
 * the same time, a clock that steps back, and a parallel write.
 */
import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import {
  InMemoryStorage,
  UndoConflictError,
  UndoLog,
  VersionConflictError,
  type CollectionStorage,
  type StoragePatch,
  type UndoEntry,
  type UndoLogOptions,
} from "../index.js";

type Row = { id: string; n?: number; title?: string; rev?: string };

/** A log over the storage `rows`, and a change that goes through the storage and the log. */
function setup(
  options: UndoLogOptions = {},
  rows: CollectionStorage<unknown> = new InMemoryStorage<unknown>(),
  entries: CollectionStorage<UndoEntry> = new InMemoryStorage<UndoEntry>(),
) {
  const log = new UndoLog(entries, () => rows, options);
  const set = async (id: string, n: number, group?: string) => {
    const before = await rows.get(id);
    const after = { id, n };
    await rows.set(id, after);
    return log.record({ collection: "rows", id, before, after, ...(group === undefined ? {} : { group }) });
  };
  const patch = async (id: string, fields: StoragePatch, group?: string) => {
    const before = await rows.get(id);
    await rows.patch!(id, fields);
    return log.record({ collection: "rows", id, before, patch: fields, ...(group === undefined ? {} : { group }) });
  };
  return { log, rows, entries, set, patch };
}

/** A view of a storage with some methods replaced. */
function withMethods(storage: CollectionStorage<unknown>, methods: Partial<CollectionStorage<unknown>>): CollectionStorage<unknown> {
  return new Proxy(storage, {
    get(target, key) {
      if (key in methods) return (methods as Record<PropertyKey, unknown>)[key];
      const value = Reflect.get(target, key, target) as unknown;
      return typeof value === "function" ? (value.bind(target) as unknown) : value;
    },
  });
}

describe("UndoLog: the cap and the groups", () => {
  it("keeps a whole group that is larger than the cap, so one undo brings back each item", async () => {
    const { log, rows, set } = setup({ cap: 5 });
    for (let i = 0; i < 12; i++) await rows.set(`r${i}`, { id: `r${i}`, n: 0 });
    for (let i = 0; i < 12; i++) await set(`r${i}`, 1, "all");
    expect(await log.undo()).toHaveLength(12);
    expect((await rows.getAll()).every((row) => (row as Row).n === 0)).toBe(true);
  });

  it("removes an older group whole, and keeps the newer changes", async () => {
    const { log, set } = setup({ cap: 3 });
    for (const id of ["a", "b", "c"]) await set(id, 1, "old");
    await set("d", 1);
    expect((await log.entries()).map((entry) => entry.id)).toEqual(["d"]);
  });

  it("gives each item its first value again after all undos, for random groups", async () => {
    const change = fc.record({ id: fc.constantFrom("a", "b", "c"), group: fc.constantFrom(undefined, "g", "h") });
    await fc.assert(
      fc.asyncProperty(fc.array(change, { maxLength: 12 }), async (changes) => {
        const { log, rows, set } = setup();
        for (const [n, { id, group }] of changes.entries()) await set(id, n, group);
        for (let i = 0; i <= changes.length; i++) await log.undo();
        expect(await rows.size()).toBe(0);
        expect(await log.entries()).toEqual([]);
      }),
      { seed: seedOf("undo log: groups"), numRuns: 100 },
    );
  });

  it("removes each group whole at the cap, and then no undo is a conflict, for random groups", async () => {
    const change = fc.record({ id: fc.constantFrom("a", "b", "c"), group: fc.constantFrom(undefined, "g", "h", "i") });
    await fc.assert(
      fc.asyncProperty(fc.array(change, { maxLength: 14 }), fc.integer({ min: 1, max: 5 }), async (changes, cap) => {
        const { log, set } = setup({ cap });
        let before: UndoEntry[] = [];
        for (const [n, { id, group }] of changes.entries()) {
          await set(id, n, group);
          const now = new Set((await log.entries()).map((entry) => entry.key));
          const cut = new Set(before.filter((entry) => !now.has(entry.key) && entry.group !== undefined).map((entry) => entry.group));
          expect(before.filter((entry) => cut.has(entry.group) && now.has(entry.key))).toEqual([]);
          before = await log.entries();
        }
        for (let i = 0; i <= changes.length; i++) await log.undo();
        expect(await log.entries()).toEqual([]);
      }),
      { seed: seedOf("undo log: cap"), numRuns: 100 },
    );
  });

  it("undoes a single change that lies between two changes of one group", async () => {
    const { log, rows, patch } = setup();
    await rows.set("a", { id: "a", n: 0 });
    await patch("a", { $set: { n: 1 } }, "g");
    await patch("a", { $set: { n: 2 } });
    await patch("a", { $set: { n: 3 } }, "g");
    for (const n of [2, 1, 0]) {
      expect(await log.undo()).toHaveLength(1);
      expect(await rows.get("a")).toEqual({ id: "a", n });
    }
  });

  it("undoes a whole group when the change between is of another item", async () => {
    const { log, set } = setup();
    await set("a", 1, "g");
    await set("other", 1, "h");
    await set("b", 1, "g");
    expect((await log.undo()).map((entry) => entry.id)).toEqual(["b", "a"]);
    expect((await log.undo()).map((entry) => entry.id)).toEqual(["other"]);
  });
});

describe("UndoLog: a write that fails", () => {
  it("finishes the undo at the next call", async () => {
    const store = new InMemoryStorage<unknown>();
    let failures = 1;
    const rows = withMethods(store, {
      set: async (id, value) => {
        if (id === "a" && (value as Row).n === 0 && failures-- > 0) throw new Error("the network failed");
        await store.set(id, value);
      },
    });
    await store.set("a", { id: "a", n: 0 });
    await store.set("b", { id: "b", n: 0 });
    const { log, set } = setup({}, rows);
    await set("a", 1, "g");
    await set("b", 1, "g");
    await expect(log.undo()).rejects.toThrow("the network failed");
    expect(await store.get("b")).toEqual({ id: "b", n: 0 });
    expect(await log.entries()).toHaveLength(2);

    let writes = 0;
    store.observe(() => void writes++);
    expect(await log.undo()).toHaveLength(2);
    expect(await store.getAll()).toEqual([
      { id: "a", n: 0 },
      { id: "b", n: 0 },
    ]);
    // The second undo writes only the item that the first one did not write
    expect(writes).toBe(1);
    expect(await log.entries()).toEqual([]);
  });

  it("does not stop the later calls of the log", async () => {
    const { log, rows, set } = setup({}, withMethods(new InMemoryStorage<unknown>(), { delete: () => Promise.reject(new Error("the network failed")) }));
    await set("a", 1);
    await expect(log.undo()).rejects.toThrow("the network failed");
    await set("a", 2);
    expect(await log.undo()).toHaveLength(1);
    expect(await rows.get("a")).toEqual({ id: "a", n: 1 });
  });
});

describe("UndoLog: the discard of a conflict", () => {
  it("removes the newest change and its group, so that the change before it can undo", async () => {
    const { log, rows, set } = setup();
    await set("a", 1);
    await set("b", 1, "g");
    await set("c", 1, "g");
    await rows.set("b", { id: "b", n: 9 });
    for (let i = 0; i < 2; i++) await expect(log.undo()).rejects.toThrow(UndoConflictError);
    expect((await log.discard()).map((entry) => entry.id)).toEqual(["c", "b"]);
    expect(await rows.get("b")).toEqual({ id: "b", n: 9 });
    expect((await log.undo()).map((entry) => entry.id)).toEqual(["a"]);
    expect(await log.discard()).toEqual([]);
  });
});

describe("UndoLog: calls at the same time", () => {
  it("two undos undo two changes", async () => {
    const { log, rows, set } = setup();
    await set("a", 1);
    await set("a", 2);
    await set("a", 3);
    const undone = await Promise.all([log.undo(), log.undo()]);
    expect(undone.flat().map((entry) => entry.item)).toEqual([
      { id: "a", n: 2 },
      { id: "a", n: 1 },
    ]);
    expect(await rows.get("a")).toEqual({ id: "a", n: 1 });
  });

  it("a record keeps the values of its call", async () => {
    const { log } = setup();
    const before = { id: "a", n: 1 };
    const waiting = log.undo();
    const recorded = log.record({ collection: "rows", id: "a", before, patch: { $set: { n: 2 } } });
    before.n = 7;
    await waiting;
    expect((await recorded).inverse).toEqual({ $set: { n: 1 } });
  });
});

describe("UndoLog: the order", () => {
  it("does not use the clock, also when it steps back", async () => {
    let time = 10_000;
    const { log, rows, set } = setup({ cap: 2, now: () => time });
    await set("a", 1);
    await set("a", 2);
    time = 5_000;
    const last = await set("a", 3);
    expect((await log.entries())[0]?.key).toBe(last.key);
    await log.undo();
    expect(await rows.get("a")).toEqual({ id: "a", n: 2 });
  });

  it("continues the numbers of the storage in a new log object", async () => {
    const first = setup();
    await first.set("a", 1);
    await first.set("a", 2);
    const second = setup({ now: () => 0 }, first.rows, first.entries);
    await second.set("a", 3);
    await second.log.undo();
    expect(await first.rows.get("a")).toEqual({ id: "a", n: 2 });
  });

  it("keeps the order of the entries of an older version, before each new entry", async () => {
    const { log, entries, set } = setup({ now: () => 0 });
    // Two runs of the older version: the numbers started again at 1
    const old = { collection: "rows", id: "x", item: null, after: "0" };
    await entries.set("k1", { ...old, key: "k1", at: 100, seq: 9 });
    await entries.set("k2", { ...old, key: "k2", at: 200, seq: 1 });
    const added = await set("a", 1);
    expect((await log.entries()).map((entry) => entry.key)).toEqual([added.key, "k2", "k1"]);
  });
});

describe("UndoLog: a write of another person between the check and the write", () => {
  /** A storage whose item gets another write directly after the undo read it. */
  function raced(store: InMemoryStorage<unknown>, other: () => Promise<unknown>) {
    let armed = false;
    const rows = withMethods(store, {
      get: async (id) => {
        const item = await store.get(id);
        if (armed) {
          armed = false;
          await other();
        }
        return item;
      },
    });
    return { rows, arm: () => (armed = true) };
  }

  it("keeps a change of another field, when the storage has patch", async () => {
    const store = new InMemoryStorage<unknown>();
    const { rows, arm } = raced(store, () => store.patch("a", { $set: { title: "theirs" } }));
    await store.set("a", { id: "a", n: 0 });
    const { log, patch } = setup({}, rows);
    await patch("a", { $set: { n: 1 } });
    arm();
    await log.undo();
    expect(await store.get("a")).toEqual({ id: "a", n: 0, title: "theirs" });
  });

  it("is a conflict when the other person removed the item, when the storage has patch", async () => {
    const store = new InMemoryStorage<unknown>();
    const { rows, arm } = raced(store, () => store.delete("a"));
    await store.set("a", { id: "a", n: 0 });
    const { log, patch } = setup({}, rows);
    await patch("a", { $set: { n: 1 } });
    arm();
    await expect(log.undo()).rejects.toThrow(UndoConflictError);
    expect(await store.has("a")).toBe(false);
  });

  const revOf = (item: unknown) => (item as Row).rev;
  const cases: ReadonlyArray<readonly [string, Row | undefined, Row | undefined]> = [
    ["a set", { id: "a", n: 0, rev: "1" }, { id: "a", n: 1, rev: "2" }],
    ["a delete", undefined, { id: "a", n: 1, rev: "2" }],
    ["a set of a removed item", { id: "a", n: 0, rev: "1" }, undefined],
  ];
  for (const [name, before, after] of cases) {
    it(`is a conflict with versions: ${name}`, async () => {
      const store = new InMemoryStorage<unknown>({ versionOf: revOf });
      const theirs: Row = { id: "a", n: 1, title: "theirs", rev: "3" };
      const { rows, arm } = raced(store, () => store.set("a", theirs));
      if (after !== undefined) await store.set("a", after);
      const { log } = setup({ versionOf: () => revOf }, rows);
      await log.record({ collection: "rows", id: "a", before, after });
      arm();
      const error = await log.undo().catch((e: unknown) => e);
      expect(error).toBeInstanceOf(UndoConflictError);
      expect((error as UndoConflictError).cause).toBeInstanceOf(VersionConflictError);
      expect(await store.get("a")).toEqual(theirs);
      expect(await log.entries()).toHaveLength(1);
    });

    it(`undoes with versions and no other write: ${name}`, async () => {
      const store = new InMemoryStorage<unknown>({ versionOf: revOf });
      if (after !== undefined) await store.set("a", after);
      const { log } = setup({ versionOf: () => revOf }, store);
      await log.record({ collection: "rows", id: "a", before, after });
      await log.undo();
      expect(await store.get("a")).toEqual(before);
    });
  }
});
