/**
 * The contract of `CollectionStorage` (the suite of `@procedures/collections/testing`) for the
 * storages of this package: `ApiStorage` against the collection procedures of the core, and
 * `HybridStorage` in each mode with an in-memory remote, also with a queue in IndexedDB
 * (`fake-indexeddb`). `indexeddb/document-storage.test.ts` runs the suite for `IndexedDbStorage`,
 * and for a `HybridStorage` whose local copy is an `IndexedDbStorage`.
 *
 * `ApiStorage` also runs against a server storage without `query()` and `patch()`. Then the core
 * procedures `find` and `patch` run the selector and the merge themselves, with the copy of the
 * query language in `@procedures/client`. The cases of `query()` compare each result with
 * `queryEntries()` of `@procedures/collections`, so the two copies of the language agree.
 */

import { describe, it } from "vitest";
import { IDBFactory } from "fake-indexeddb";
import { InMemoryStorage, type CollectionStorage } from "@procedures/collections";
import { describeCollectionStorageContract, type ContractItem } from "@procedures/collections/testing";
import { Client, LocalTransport, QUERY_OPERATORS, createCollectionProcedures, invokeProcedure, ms, outputValue, type RepositoryProvider, type StorageQueryPolicy } from "@procedures/client";
import { ApiStorage } from "./api.js";
import { HybridStorage, type HybridMode } from "./hybrid.js";
import { IndexedDbQueueStore } from "../indexeddb/queue-store.js";

/**
 * An ApiStorage whose server has the core collection procedures over a storage. The query policy
 * is the policy of the server: the procedure `find` gives it to the storage. The client has only its `maxLimit`: a query
 * without a limit reads all pages of the server, up to the limit of the client.
 */
function apiStorage(storage: CollectionStorage<ContractItem>, queryPolicy?: StorageQueryPolicy): ApiStorage<ContractItem> {
  const repository = {
    getStorage: <U>() => storage as unknown as CollectionStorage<U>,
    hasCollection: () => true,
  } as unknown as RepositoryProvider;
  const handlers: Record<string, (payload: unknown) => Promise<unknown>> = {};
  for (const procedure of createCollectionProcedures("items", { queryPolicy })) {
    handlers[procedure.path.join(".")] = async (payload) => outputValue(await invokeProcedure(procedure, payload, { repository }), procedure.path);
  }
  return new ApiStorage<ContractItem>(new Client(new LocalTransport({ handlers })), {
    collection: "items",
    retry: false,
    ...(queryPolicy?.maxLimit !== undefined && { queryPolicy: { operators: QUERY_OPERATORS, maxLimit: queryPolicy.maxLimit } }),
  });
}

// ApiStorage asks the procedure collections.<name>.get for { found, value }: a stored null reads
// back as null, and a missing id as undefined
describeCollectionStorageContract(
  "ApiStorage (the collection procedures of the core)",
  {
    create: () => apiStorage(new InMemoryStorage<ContractItem>()),
    createWithMaxTombstones: (max) => apiStorage(new InMemoryStorage<ContractItem>({ maxTombstones: max })),
    createWithQueryPolicy: (policy) => apiStorage(new InMemoryStorage<ContractItem>(), policy),
    createWithVersions: (versionOf) => apiStorage(new InMemoryStorage<ContractItem>({ versionOf })),
  },
  { describe, it },
);

/** A storage in memory without `query()`, `patch()` and `observe()`, as a storage of another package. */
function withoutQuery(storage: InMemoryStorage<ContractItem>): CollectionStorage<ContractItem> {
  return {
    get: (id) => storage.get(id),
    getAll: () => storage.getAll(),
    getEntries: () => storage.getEntries(),
    getIds: () => storage.getIds(),
    getChangesSince: (since) => storage.getChangesSince(since),
    find: (predicate) => storage.find(predicate),
    has: (id) => storage.has(id),
    size: () => storage.size(),
    set: (id, value, options) => storage.set(id, value, options),
    delete: (id, options) => storage.delete(id, options),
    clear: () => storage.clear(),
    setBatch: (items, options) => storage.setBatch(items, options),
    deleteBatch: (ids) => storage.deleteBatch(ids),
    getBatch: (ids) => storage.getBatch(ids),
    close: () => storage.close(),
  };
}

// The procedures find and patch of the core run the selector and the merge themselves
describeCollectionStorageContract(
  "ApiStorage (a server storage without query() and patch())",
  {
    create: () => apiStorage(withoutQuery(new InMemoryStorage<ContractItem>())),
    createWithMaxTombstones: (max) => apiStorage(withoutQuery(new InMemoryStorage<ContractItem>({ maxTombstones: max }))),
    createWithQueryPolicy: (policy) => apiStorage(withoutQuery(new InMemoryStorage<ContractItem>()), policy),
    createWithVersions: (versionOf) => apiStorage(withoutQuery(new InMemoryStorage<ContractItem>({ versionOf }))),
  },
  { describe, it },
);

const modes: HybridMode[] = ["write-through", "write-back", "local-only", "remote-only"];
for (const mode of modes) {
  describeCollectionStorageContract(
    `HybridStorage (${mode}, a remote in memory)`,
    {
      create: () => new HybridStorage<ContractItem>(new InMemoryStorage<ContractItem>(), { mode, syncInterval: ms(0) }),
      createWithQueryPolicy: (policy) => new HybridStorage<ContractItem>(new InMemoryStorage<ContractItem>(), { mode, syncInterval: ms(0), queryPolicy: policy }),
      // The local copy and the remote have the same versionOf (roadmap CLI-16)
      createWithVersions: (versionOf) => new HybridStorage<ContractItem>(new InMemoryStorage<ContractItem>({ versionOf }), { mode, syncInterval: ms(0), versionOf }),
    },
    { describe, it },
  );
}

describeCollectionStorageContract(
  "HybridStorage (write-back, a queue in IndexedDB)",
  {
    create: () =>
      new HybridStorage<ContractItem>(new InMemoryStorage<ContractItem>(), {
        mode: "write-back",
        syncInterval: ms(0),
        queueStore: new IndexedDbQueueStore("contract-queue", { indexedDB: new IDBFactory() }),
      }),
  },
  { describe, it },
);
