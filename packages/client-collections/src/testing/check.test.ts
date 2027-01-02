/**
 * The contract suite against broken storages. Each row of `BREAKS` has one fault, and the case that
 * covers it must fail. A case of the suite with no row fails the first test.
 */

import type { AssertionError } from "node:assert";
import { isDeepStrictEqual } from "node:util";
import { describe, it, expect } from "vitest";
import { applyPatch, QUERY_OPERATORS, VersionConflictError } from "@procedures/client/query";
import { InMemoryStorage, type InMemoryStorageOptions } from "../storage/memory.js";
import { collectionStorageContract, contractVersionOf, type CollectionStorageContractOptions, type ContractCase, type ContractItem, type ContractStorage } from "./index.js";

/** The methods that a fault replaces. It calls the methods of the storage without the fault. */
type Fault = (base: InMemoryStorage<ContractItem>) => Partial<ContractStorage>;

/** This function makes a storage in memory with a fault. */
function broken(fault: Fault, options: InMemoryStorageOptions<ContractItem> = {}): ContractStorage {
  const storage = new InMemoryStorage<ContractItem>(options);
  const methods = InMemoryStorage.prototype as unknown as Record<PropertyKey, unknown>;
  const base = new Proxy(storage, {
    get: (target, name) => {
      const method = methods[name];
      return typeof method === "function" ? (method.bind(target) as unknown) : undefined;
    },
  });
  return Object.assign(storage, fault(base));
}

/** The options of the suite for a storage with a fault and no factory. */
const plain = (fault: Fault): CollectionStorageContractOptions => ({ create: () => broken(fault) });
/** The options of the suite for a storage with versions and a fault. */
const versioned = (fault: Fault): CollectionStorageContractOptions => ({ create: () => broken(() => ({})), createWithVersions: (versionOf) => broken(fault, { versionOf }) });

/** One row for each fault: the start of the name of the case, the fault, the options, and the message of the failed check. */
const BREAKS: ReadonlyArray<readonly [start: string, fault: string, options: CollectionStorageContractOptions, message: RegExp]> = [
  ["each method gives a promise", "has() gives a boolean", plain(() => ({ has: (() => false) as never })), /has\(\) did not give a promise/],
  ["an empty storage", "delete() always gives true", plain((base) => ({ delete: async (id) => (await base.delete(id), true) })), /delete\(\) of a missing id/],
  ["set() stores an item", "a second set() does nothing", plain((base) => ({ set: async (id, value) => void ((await base.has(id)) || (await base.set(id, value))) })), /get\(\) after a second set\(\)/],
  ["delete() gives true", "deleteBatch() counts each id", plain((base) => ({ deleteBatch: async (ids) => (await base.deleteBatch(ids), ids.length) })), /deleteBatch\(\) with a missing id/],
  ["setBatch() and getBatch()", "the first value of an id wins", plain((base) => ({ setBatch: (items) => base.setBatch([...items].reverse()) })), /set two times/],
  ["the entries keep the order", "getAll() has another order", plain((base) => ({ getAll: async () => (await base.getAll()).reverse() })), /the id keeps its place/],
  ["getIds() gives", "getIds() sorts the ids", plain((base) => ({ getIds: async () => (await base.getIds()).sort() })), /getIds\(\) after a delete/],
  ["find() gives", "find() hides the error of the predicate", plain((base) => ({ find: (predicate) => base.find(predicate).catch(() => []) })), /did not reject/],
  ["clear() deletes", "clear() does nothing", plain(() => ({ clear: async () => undefined })), /size\(\) after clear\(\)/],
  [
    "each result is a new array",
    "getAll() gives one array again",
    plain((base) => {
      let shared: Promise<ContractItem[]> | undefined;
      return { getAll: () => (shared ??= base.getAll()) };
    }),
    /getAll\(\) after changes of the results/,
  ],
  ["the storage keeps copies", "the storage keeps the values", { create: () => new InMemoryStorage<ContractItem>({ copies: false }) }, /get\(\) after a change of the value that set\(\) took/],
  ["the storage keeps JSON values", "a stored null reads back as undefined", plain((base) => ({ get: async (id) => (await base.get(id)) ?? undefined })), /get\("null"\)/],
  [
    "writes that run at the same time",
    "set() writes all the items that it read",
    plain((base) => ({
      set: async (id, value) => {
        const before = await base.getEntries();
        void base.clear();
        await base.setBatch([...before, [id, value]]);
      },
    })),
    /after 20 writes at the same time/,
  ],
  ["getChangesSince() without a version", "the first result is not full", plain((base) => ({ getChangesSince: async (since) => ({ ...(await base.getChangesSince(since)), full: false }) })), /full of the first call/],
  ["getChangesSince(version) gives the items", "a delta forgets the deletes", plain((base) => ({ getChangesSince: async (since) => ({ ...(await base.getChangesSince(since)), deleted: [] }) })), /deleted of a delta/],
  [
    "getChangesSince(version) gives the changes in the order",
    "a delta has the order of the ids",
    plain((base) => ({
      getChangesSince: async (since) => {
        const changes = await base.getChangesSince(since);
        return changes.full ? changes : { ...changes, changed: [...changes.changed].sort(([a], [b]) => (a < b ? -1 : 1)) };
      },
    })),
    /the order of a delta/,
  ],
  [
    "getChangesSince(): a deleted id that comes back",
    "a delta keeps the delete of an id that came back",
    plain((base) => {
      const gone: string[] = [];
      return {
        delete: async (id) => (gone.push(id), base.delete(id)),
        getChangesSince: async (since) => {
          const changes = await base.getChangesSince(since);
          return { ...changes, deleted: [...new Set([...changes.deleted, ...gone])] };
        },
      };
    }),
    /a delete, then a set of the id/,
  ],
  [
    "getChangesSince() gives every item for an unknown version",
    "an unknown version gives no change",
    plain((base) => ({
      getChangesSince: async (since) => {
        const changes = await base.getChangesSince(since);
        return since === undefined ? changes : { ...changes, full: false, changed: [] };
      },
    })),
    /the changes since 'not a version'/,
  ],
  ["getChangesSince() gives every item for a version older", "the log has no limit", { ...plain(() => ({})), createWithMaxTombstones: () => new InMemoryStorage<ContractItem>() }, /a version older than a dropped delete/],
  ["a random sequence", "a delta forgets the deletes", plain((base) => ({ getChangesSince: async (since) => ({ ...(await base.getChangesSince(since)), deleted: [] }) })), /since version|of version/],
  ["query() gives the entries", "query() has another order", plain((base) => ({ query: async (...call) => (await base.query(...call)).reverse() })), /the ids of query/],
  ["query() sorts", "query() does not read its options", plain((base) => ({ query: (selector) => base.query(selector) })), /the ids of query/],
  ["query() rejects", "query() gives an empty list for a wrong selector", plain((base) => ({ query: (...call) => base.query(...call).catch(() => []) })), /did not reject/],
  [
    "query() rejects",
    "query() rejects with an error that is no TypeError",
    plain((base) => ({
      query: (...call) =>
        base.query(...call).catch((error: Error) => {
          throw new Error(error.message);
        }),
    })),
    /must reject with a TypeError, or with the code VALIDATION_ERROR/,
  ],
  ["query() agrees", "query() skips nothing", plain((base) => ({ query: (selector, options) => base.query(selector, { ...options, skip: 0 }) })), /query\(/],
  ["query() refuses $regex", "the storage permits $regex", { create: () => new InMemoryStorage<ContractItem>({ queryPolicy: { operators: QUERY_OPERATORS } }) }, /without a policy/],
  ["query() refuses each part", "the storage reads only the operators", { ...plain(() => ({})), createWithQueryPolicy: () => new InMemoryStorage<ContractItem>({ queryPolicy: { operators: QUERY_OPERATORS } }) }, /does not permit/],
  [
    "query() runs $regex",
    "the policy changes the order",
    { ...plain(() => ({})), createWithQueryPolicy: (queryPolicy) => broken((base) => ({ query: async (...call) => (await base.query(...call)).reverse() }), { queryPolicy }) },
    /the ids of query/,
  ],
  [
    "patch() merges",
    "patch() replaces an object field whole",
    plain((base) => ({
      patch: async (id, fields) => {
        const item = { ...(await base.get(id)), ...fields } as unknown as ContractItem;
        return base.set(id, item).then(() => item);
      },
    })),
    /patch\(\) of an object field/,
  ],
  [
    "patch() with the operations $set",
    "patch() does not remove a field",
    plain((base) => ({ patch: (id, fields) => base.patch(id, "$unset" in fields ? { $set: (fields as { $set: Record<string, unknown> }).$set } : fields) })),
    /patch\(\) with \$set and \$unset/,
  ],
  [
    "patch() with $remove",
    "patch() inserts nothing",
    plain((base) => ({
      patch: (id, fields) => {
        const { $insert: _left, ...rest } = fields as Record<string, unknown>;
        return base.patch(id, rest);
      },
    })),
    /patch\(\) with \$remove and \$insert/,
  ],
  [
    "patch() runs in one step",
    "patch() reads, waits and writes",
    plain((base) => ({
      patch: async (id, fields) => {
        const item = applyPatch(await base.get(id), fields) as unknown as ContractItem;
        await base.set(id, item);
        return item;
      },
    })),
    /patches at the same time/,
  ],
  [
    "patch() is a change",
    "a patch is not in the log",
    plain((base) => ({ getChangesSince: async (since) => (since === undefined ? base.getChangesSince() : { ...(await base.getChangesSince(since)), changed: [] }) })),
    /the changes after a patch/,
  ],
  ["observe() gives one batch", "each change has its own batch", plain((base) => ({ observe: (observer) => base.observe((batch) => batch.forEach((change) => observer([change]))) })), /the batches of the writes/],
  ["observe(): a write that changes nothing", "a change has no origin", plain((base) => ({ set: (id, value) => base.set(id, value) })), /the batches with their origins/],
  [
    "observe() and getChangesSince()",
    "set() of the same value writes nothing",
    plain((base) => ({ set: async (id, value) => void (isDeepStrictEqual(await base.get(id), value) || (await base.set(id, value))) })),
    /the writes of the same value/,
  ],
  [
    "observe(): an observer that throws",
    "the storage hides the error",
    { ...plain(() => ({})), createWithObserverErrors: () => new InMemoryStorage<ContractItem>({ onObserverError: () => undefined }) },
    /the errors of the first observer/,
  ],
  [
    "observe(): an observer that throws",
    "the observers after the error get no batch",
    {
      ...plain(() => ({})),
      createWithObserverErrors: (onObserverError) =>
        broken(
          (base) => {
            const observers: Array<Parameters<ContractStorage["observe"] & object>[0]> = [];
            base.observe((batch) => observers.forEach((observer) => observer(batch)));
            return { observe: (observer) => (observers.push(observer), () => undefined) };
          },
          { onObserverError },
        ),
    },
    /the batches of the second observer/,
  ],
  ["observe(): each observer", "the batches do not stop", plain((base) => ({ observe: (observer) => (base.observe(observer), () => undefined) })), /the changes of the first observer/],
  ["flush()", "flush() drops the items", plain((base) => ({ flush: () => base.clear() })), /get\(\) after flush\(\)/],
  ["getMetadata()", "the size is always 0", plain(() => ({ getMetadata: async () => ({ type: "memory", size: 0 }) })), /the size of getMetadata/],
  ["after close()", "the storage works after close()", plain((base) => ({ close: () => base.clear() })), /get\(\) after close\(\): the promise did not reject/],
  [
    "after close()",
    "the error does not say closed",
    plain((base) => ({
      get: (id) =>
        base.get(id).catch(() => {
          throw new Error("no");
        }),
    })),
    /get\(\) after close\(\) must reject with an Error whose message says "closed", not 'no'/,
  ],
  ["a storage that cannot test", "set() ignores the expected version", plain((base) => ({ set: (id, value) => base.set(id, value) })), /set\(\) with expectedVersion on a storage without versions/],
  ["a write with the expected version", "a batch with expected versions has no origin", versioned((base) => ({ setBatch: (items) => base.setBatch(items) })), /of the writes with and without an expected version/],
  [
    "a write with another expected version",
    "a refused write writes the item again",
    versioned((base) => ({
      set: (id, value, options) =>
        base.set(id, value, options).catch(async (error: unknown) => {
          await base.set(id, (await base.get(id))!);
          throw error;
        }),
    })),
    /the batches of observe\(\) of the refused writes/,
  ],
  ["the expected version null", "delete() of a missing id tests no version", versioned((base) => ({ delete: async (id, options) => (await base.has(id)) && base.delete(id, options) })), /delete\(\) with a version of a missing id/],
  [
    "setBatch() tests",
    "a batch writes the items with no conflict",
    versioned((base) => ({
      setBatch: async (items, options) => {
        const expected = new Map(options?.expectedVersions);
        let conflict: unknown;
        for (const [id, value] of items) await base.set(id, value, { expectedVersion: expected.get(id) }).catch((error: unknown) => (conflict = error));
        if (conflict !== undefined) throw conflict;
      },
    })),
    /the items after the refused batch/,
  ],
  [
    "two writes with the same expected version",
    "the test and the write are two steps",
    versioned((base) => ({
      set: async (id, value, options) => {
        const current = (await base.get(id))!;
        const expected = options?.expectedVersion;
        if (expected !== undefined && contractVersionOf(current) !== expected) throw new VersionConflictError([{ id, expected, found: true, value: current, version: contractVersionOf(current) ?? null }]);
        await base.set(id, value);
      },
    })),
    /the number of writes that won/,
  ],
];

/** The one case of the suite with this start of its name. */
function caseOf(options: CollectionStorageContractOptions, start: string): ContractCase {
  const found = collectionStorageContract(options).filter(({ name }) => name.startsWith(start));
  expect(found.map(({ name }) => name), `the cases that start with ${start}`).toHaveLength(1);
  return found[0]!;
}

describe("the contract suite finds a broken storage", () => {
  it("has a broken storage for each case", () => {
    const names = collectionStorageContract(plain(() => ({}))).map(({ name }) => name);
    expect(names.filter((name) => !BREAKS.some(([start]) => name.startsWith(start)))).toEqual([]);
  });

  it.each(BREAKS)("%s: %s", async (start, _fault, options, message) => {
    const error: unknown = await caseOf(options, start)
      .run()
      .then(() => undefined, (reason: unknown) => reason);
    expect(error, "the case did not fail").toBeInstanceOf(Error);
    expect((error as AssertionError).message.split("\n")[0]).toMatch(message);
  });

  it("gives the two values of a failed check", async () => {
    const options = plain((base) => ({ delete: async (id) => (await base.delete(id), true) }));
    await expect(caseOf(options, "an empty storage").run()).rejects.toMatchObject({ actual: true, expected: false });
  });
});

describe("the contract suite skips a case with a note", () => {
  /** The notes of each case that skips. */
  async function notesOf(options: CollectionStorageContractOptions): Promise<string[]> {
    const notes: string[] = [];
    for (const contractCase of collectionStorageContract(options)) await contractCase.run({ skip: (note) => notes.push(note ?? "") });
    return notes;
  }

  it("for an optional method that the storage does not have", async () => {
    const without = { getChangesSince: undefined, observe: undefined } as unknown as Partial<ContractStorage>;
    const notes = await notesOf(plain(() => without));
    expect(new Set(notes.filter((note) => note.startsWith("The storage")))).toEqual(new Set(["The storage has no getChangesSince()", "The storage has no observe()", "The storage has no flush()"]));
  });

  it("for a factory that the caller does not give, and the list of the cases stays the same", async () => {
    const all: CollectionStorageContractOptions = {
      create: () => new InMemoryStorage<ContractItem>(),
      createWithMaxTombstones: (maxTombstones) => new InMemoryStorage<ContractItem>({ maxTombstones }),
      createWithQueryPolicy: (queryPolicy) => new InMemoryStorage<ContractItem>({ queryPolicy }),
      createWithVersions: (versionOf) => new InMemoryStorage<ContractItem>({ versionOf }),
      createWithObserverErrors: (onObserverError) => new InMemoryStorage<ContractItem>({ onObserverError }),
    };
    const few = { create: all.create };
    expect(collectionStorageContract(few).map(({ name }) => name)).toEqual(collectionStorageContract(all).map(({ name }) => name));
    expect(await notesOf(all)).toEqual(["The storage has no flush()"]);
    const factories = (await notesOf(few)).filter((note) => note.startsWith("The caller"));
    expect(new Set(factories)).toEqual(new Set(["MaxTombstones", "QueryPolicy", "Versions", "ObserverErrors"].map((name) => `The caller gives no createWith${name}()`)));
    expect(factories).toHaveLength(9);
  });
});
