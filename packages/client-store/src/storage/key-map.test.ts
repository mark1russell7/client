/**
 * `mapStorageKeys()`: a storage with other keys inside. The contract of the collection storages
 * holds for it, and a `HybridStorage` syncs through it with the ids of the remote.
 */

import { describe, expect, it } from "vitest";
import * as fc from "fast-check";
import { fakeClock } from "@mark1russell7/service/testing";
import { InMemoryStorage, type StorageChangeBatch } from "@procedures/collections";
import { contractVersionOf, describeCollectionStorageContract, type ContractItem } from "@procedures/collections/testing";
import { VersionConflictError } from "@procedures/client/query";
import { HybridStorage } from "./hybrid.js";
import { mapStorageKeys, prefixKeyMap } from "./key-map.js";

const map = prefixKeyMap("board:7|");

describeCollectionStorageContract(
  "mapStorageKeys (a prefix on an InMemoryStorage)",
  {
    create: () => mapStorageKeys(new InMemoryStorage<ContractItem>(), map),
    createWithMaxTombstones: (max) => mapStorageKeys(new InMemoryStorage<ContractItem>({ maxTombstones: max }), map),
    createWithVersions: () => mapStorageKeys(new InMemoryStorage<ContractItem>({ versionOf: contractVersionOf }), map),
  },
  { describe, it },
);

describe("mapStorageKeys: the keys inside and the ids outside", () => {
  it("each id comes back from its key", () => {
    fc.assert(
      fc.property(fc.string(), fc.string(), (prefix, id) => {
        const { toKey, toId } = prefixKeyMap(prefix);
        expect(toId(toKey(id))).toBe(id);
      }),
      { seed: 20261222, numRuns: 300 },
    );
    expect(() => map.toId("board:8|a")).toThrow(/does not start with the prefix/);
  });

  it("the storage inside has the keys, and each result has the ids", async () => {
    const inner = new InMemoryStorage<ContractItem>();
    const storage = mapStorageKeys(inner, map);
    const batches: Array<StorageChangeBatch<ContractItem>> = [];
    storage.observe!((batch) => batches.push(batch));
    await storage.setBatch([["a", { id: "a", n: 1 }], ["b", { id: "b", n: 2 }]], { origin: "test" });
    const { version } = await storage.getChangesSince!();
    await storage.delete("a");
    expect(await inner.getIds()).toEqual(["board:7|b"]);
    expect(await storage.getIds!()).toEqual(["b"]);
    expect([...(await storage.getBatch(["a", "b"])).keys()]).toEqual(["b"]);
    expect((await storage.getChangesSince!(version)).deleted).toEqual(["a"]);
    expect(batches.flat().map((change) => (change.type === "clear" ? "clear" : `${change.type} ${change.id}`))).toEqual(["set a", "set b", "delete a"]);
  });

  it("a version conflict names the id, not the key", async () => {
    const storage = mapStorageKeys(new InMemoryStorage<ContractItem>({ versionOf: contractVersionOf }), map);
    await storage.set("a", { id: "a", n: 1 });
    const error = await storage.set("a", { id: "a", n: 3 }, { expectedVersion: "v2" }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(VersionConflictError);
    expect((error as VersionConflictError).conflicts.map(({ id, version }) => [id, version])).toEqual([["a", "v1"]]);
    expect((error as VersionConflictError).message).not.toContain("board:7");
  });

  it("the result has no optional method that the storage inside does not have", () => {
    const inner = new InMemoryStorage<ContractItem>();
    const less = Object.assign(Object.create(inner) as InMemoryStorage<ContractItem>, { observe: undefined, getIds: undefined, query: undefined });
    const storage = mapStorageKeys(less, map);
    expect(storage).not.toHaveProperty("observe");
    expect(storage).not.toHaveProperty("getIds");
    expect(storage).not.toHaveProperty("query");
    expect(storage).toHaveProperty("patch");
  });

  it("a HybridStorage captures a direct write of the application and sends the id of the remote", async () => {
    const copies = new InMemoryStorage<ContractItem>();
    const remote = new InMemoryStorage<ContractItem>();
    await remote.set("r", { id: "r", n: 1 });
    const clock = fakeClock();
    const hybrid = new HybridStorage<ContractItem>(remote, { local: mapStorageKeys(copies, map), capture: "observe", clock });
    try {
      await hybrid.syncFromRemote();
      expect(await copies.getIds()).toEqual(["board:7|r"]);
      await copies.set("board:7|own", { id: "own", n: 2 });
      await hybrid.syncToRemote();
      expect((await remote.getIds()).sort()).toEqual(["own", "r"]);
    } finally {
      await hybrid.close();
    }
  });
});
