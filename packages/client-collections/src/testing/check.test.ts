/**
 * The contract suite against broken storages: each break must fail the case that covers it.
 */

import { AssertionError } from "node:assert";
import { describe, it, expect } from "vitest";
import type { StoragePatch } from "@procedures/client/query";
import { InMemoryStorage } from "../storage/memory.js";
import type { StorageBatchWriteOptions, StorageChanges, StorageItemWriteOptions } from "../storage/interface.js";
import { collectionStorageContract, contractVersionOf, type ContractCase, type ContractItem, type ContractStorage } from "./index.js";

/** The case of the suite with this start of its name, for a storage. */
function caseOf(create: () => ContractStorage, start: string): ContractCase {
  const found = collectionStorageContract({ create, createWithVersions: create }).find((contractCase) => contractCase.name.startsWith(start));
  if (!found) throw new Error(`no case starts with ${start}`);
  return found;
}

/** The rejection of a case. A case that passes fails the test. Node adds a diff after the message of the check. */
async function failureOf(contractCase: ContractCase): Promise<AssertionError> {
  const error = await contractCase.run().then(() => undefined, (reason: unknown) => reason);
  expect(error).toBeInstanceOf(AssertionError);
  return error as AssertionError;
}

describe("the contract suite finds a broken storage", () => {
  it("a delete() that always gives true", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async delete(id: string): Promise<boolean> {
        await super.delete(id);
        return true;
      }
    }
    const failure = await failureOf(caseOf(() => new Broken(), "an empty storage"));
    expect(failure.message.split("\n")[0]).toBe("delete() of a missing id");
    expect([failure.actual, failure.expected]).toEqual([true, false]);
  });

  it("a getAll() in another order", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async getAll(): Promise<ContractItem[]> {
        return (await super.getAll()).reverse();
      }
    }
    await expect(caseOf(() => new Broken(), "the entries keep the order").run()).rejects.toThrow(AssertionError);
  });

  it("a getChangesSince() that forgets the deletes", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async getChangesSince(since?: string): Promise<StorageChanges<ContractItem>> {
        return { ...(await super.getChangesSince(since)), deleted: [] };
      }
    }
    await expect(caseOf(() => new Broken(), "getChangesSince(version) gives").run()).rejects.toThrow(/deleted of a delta/);
    await expect(caseOf(() => new Broken(), "a random sequence").run()).rejects.toThrow(AssertionError);
  });

  it("a storage that keeps the values does not pass the case of the copies", async () => {
    const keeps = () => new InMemoryStorage<ContractItem>({ copies: false });
    await expect(caseOf(keeps, "the storage keeps copies").run()).rejects.toThrow(/get\(\) after a change of the value that set\(\) took/);
  });

  it("a stored null that reads back as undefined", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async get(id: string): Promise<ContractItem | undefined> {
        return (await super.get(id)) ?? undefined;
      }
    }
    const failure = await failureOf(caseOf(() => new Broken(), "the storage keeps JSON values"));
    expect(failure.message.split("\n")[0]).toBe('get("null")');
    expect([failure.actual, failure.expected]).toEqual([undefined, null]);
  });

  it("a delta in the order of the first write of each id", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async getChangesSince(since?: string): Promise<StorageChanges<ContractItem>> {
        const changes = await super.getChangesSince(since);
        if (changes.full) return changes;
        // The order of the ids, as a log that keeps the place of the first write gives it
        return { ...changes, changed: [...changes.changed].sort(([a], [b]) => (a < b ? -1 : 1)) };
      }
    }
    await expect(caseOf(() => new Broken(), "getChangesSince(version) gives the changes in the order").run()).rejects.toThrow(/the order of a delta/);
    await expect(caseOf(() => new Broken(), "a random sequence").run()).rejects.toThrow(/the changes since version/);
  });

  it("a storage that keeps working after close()", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async close(): Promise<void> {
        await this.clear();
      }
    }
    await expect(caseOf(() => new Broken(), "after close()").run()).rejects.toThrow(/get\(\) after close\(\): the promise did not reject/);
  });

  it("a storage whose error after close() does not say closed", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async get(id: string): Promise<ContractItem | undefined> {
        try {
          return await super.get(id);
        } catch {
          throw new Error("no");
        }
      }
    }
    await expect(caseOf(() => new Broken(), "after close()").run()).rejects.toThrow(/get\(\) after close\(\) must reject with an Error whose message says "closed", not 'no'/);
  });

  it("a delta or a conflict that holds the values of the storage", async () => {
    const keeps = () => new InMemoryStorage<ContractItem>({ copies: false, versionOf: contractVersionOf });
    await expect(caseOf(keeps, "the storage keeps copies in a delta").run()).rejects.toThrow(/get\(\) after a change of an item of a delta/);
    await expect(caseOf(keeps, "the storage keeps copies in a conflict").run()).rejects.toThrow(/get\(\) after a change of the value of a conflict/);
  });

  it("a storage that makes one id of two", async () => {
    const forms: ReadonlyArray<readonly [string, (id: string) => string]> = [
      ["no case", (id) => id.toLowerCase()],
      ["one Unicode form", (id) => id.normalize()],
      ["no space at an end", (id) => id.trim()],
      ["one separator", (id) => id.replace("/", ".")],
      ["a decoded path", (id) => decodeURIComponent(id)],
    ];
    for (const [name, form] of forms) {
      class Broken extends InMemoryStorage<ContractItem> {
        override async setBatch(items: Array<[string, ContractItem]>, options?: StorageBatchWriteOptions): Promise<void> {
          await super.setBatch(items.map(([id, value]): [string, ContractItem] => [form(id), value]), options);
        }
      }
      await expect(caseOf(() => new Broken(), "each id is its own id").run(), name).rejects.toThrow(AssertionError);
    }
  });

  it("a storage that loses an item with an empty id, but not one that refuses it", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      override async set(id: string, value: ContractItem, options?: StorageItemWriteOptions): Promise<void> {
        if (id !== "") await super.set(id, value, options);
      }
    }
    await expect(caseOf(() => new Broken(), "the empty id is an id of its own").run()).rejects.toThrow(/size\(\) after the write of the empty id/);
    class Refuses extends InMemoryStorage<ContractItem> {
      override async set(id: string, value: ContractItem, options?: StorageItemWriteOptions): Promise<void> {
        if (id === "") throw new Error("an id is a non-empty string");
        await super.set(id, value, options);
      }
    }
    await caseOf(() => new Refuses(), "the empty id is an id of its own").run();
  });

  it("a patch() that gives undefined for a missing id before it looks at the patch, or that loses its origin", async () => {
    class Late extends InMemoryStorage<ContractItem> {
      override async patch(id: string, fields: StoragePatch): Promise<ContractItem | undefined> {
        return (await this.has(id)) ? super.patch(id, fields) : undefined;
      }
    }
    const late = collectionStorageContract({ create: () => new Late() }).filter(({ name }) => name.includes("patch"));
    const messages = await Promise.all(late.map((one) => one.run().then(() => "", (error: unknown) => String(error))));
    expect(messages.join("\n")).toMatch(/patch\(\) of a missing id with a patch that is not correct/);
    const origin = collectionStorageContract({ create: () => new Late() }).filter(({ name }) => name.includes("origin"));
    const lost = await Promise.all(origin.map((one) => one.run().then(() => "", (error: unknown) => String(error))));
    expect(lost.filter((message) => message !== "")).not.toEqual([]);
  });

  it("a write with an expected version that loses its origin, or that skips an id outside the batch", async () => {
    class Broken extends InMemoryStorage<ContractItem> {
      constructor() {
        super({ versionOf: contractVersionOf });
      }
      override async set(id: string, value: ContractItem, options?: StorageItemWriteOptions): Promise<void> {
        await super.set(id, value, options?.expectedVersion === undefined ? options : { expectedVersion: options.expectedVersion });
      }
      override async setBatch(items: Array<[string, ContractItem]>, options?: StorageBatchWriteOptions): Promise<void> {
        const inside = new Set(items.map(([id]) => id));
        await super.setBatch(items, { ...options, expectedVersions: (options?.expectedVersions ?? []).filter(([id]) => inside.has(id)) });
      }
    }
    await expect(caseOf(() => new Broken(), "observe(): a write with an expected version").run()).rejects.toThrow(/the batches of the writes with an expected version/);
    await expect(caseOf(() => new Broken(), "setBatch() tests the expected version of an id that is not").run()).rejects.toThrow(/a stale version of an id outside the batch/);
  });

  it("skips a case for an optional method that the storage does not have", async () => {
    class Plain extends InMemoryStorage<ContractItem> {}
    Object.defineProperty(Plain.prototype, "getChangesSince", { value: undefined });
    const notes: string[] = [];
    await caseOf(() => new Plain(), "getChangesSince() without a version").run({ skip: (note) => notes.push(note ?? "") });
    expect(notes).toEqual(["The storage has no getChangesSince()"]);
  });
});
