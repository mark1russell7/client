# @procedures/collections

[![npm](https://img.shields.io/npm/v/@procedures/collections?color=2346c4&label=npm)](https://www.npmjs.com/package/@procedures/collections)

A comprehensive, transport-agnostic collections framework for TypeScript. Provides unified abstractions for data structures with pluggable storage backends, enabling seamless switching between local and remote storage.

The pure data structures and graphs are in the general package [`@mark1russell7/collections`](https://www.npmjs.com/package/@mark1russell7/collections). This package re-exports them and adds storage, overlay and undo.

### Why storage, overlay and undo are in this package

These three parts read and write the query language of the core, from `@procedures/client/query`. The general package cannot depend on the client, because the client depends on the general package. So the three parts stay in this package:

- **Storage** is the contract of an async store, with a patch, a query and a version. The storages of the packages for MongoDB, SQLite and the local copy implement it.
- **Overlay** applies a patch at each layer, and its patch is a `StoragePatchOperations`.
- **Undo** makes the inverse of a `StoragePatch` with `applyPatch`.

A part that needs no query language goes to the general package.

## Architecture Overview

```
┌─────────────────────────────────────────────────────────────────────────────┐
│                           Application Layer                                  │
│                                                                              │
│   ArrayList<T>    HashMap<K,V>    TreeSet<T>    PriorityQueue<T>    ...     │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
┌─────────────────────────────────▼───────────────────────────────────────────┐
│                          Behavior Decorators                                 │
│                                                                              │
│   bounded    lru    ttl    evented    synchronized    readonly    safe      │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
┌─────────────────────────────────▼───────────────────────────────────────────┐
│                        CollectionStorage<T>                                  │
│                                                                              │
│   get()  set()  delete()  find()  getAll()  setBatch()  deleteBatch()  ...  │
└─────────────────────────────────┬───────────────────────────────────────────┘
                                  │
          ┌───────────────────────┼───────────────────────┐
          │                       │                       │
          ▼                       ▼                       ▼
┌─────────────────┐   ┌─────────────────┐   ┌─────────────────┐
│ InMemoryStorage │   │   ApiStorage    │   │  HybridStorage  │
│                 │   │                 │   │                 │
│  In-memory Map  │   │  Remote via RPC │   │ Local + Remote  │
│  Fast, volatile │   │  Persistent     │   │ With sync       │
└─────────────────┘   └─────────────────┘   └─────────────────┘
```

## Key Design Principles

### Transport Agnosticism

Each storage method gives a promise, except `observe()`, which gives the function that stops the observer. Thus the same code works with a local and with a remote storage:

```typescript
import { InMemoryStorage } from "@procedures/collections";

const storage = new InMemoryStorage<{ name: string; status: string }>();
await storage.set("user-456", { name: "Alice", status: "active" });
await storage.get("user-456"); // gives { name: "Alice", status: "active" }
(await storage.find((user) => user.status === "active")).length; // gives 1
```

### Composable Behaviors

A behavior is a layer over a collection. `compose` puts the layers on a collection, the outer layer first:

```typescript
import { arrayList, boundedList, compose, eventedList, toArray } from "@procedures/collections";

// A list of at most 2 numbers that gives events
const list = compose(eventedList<number>(), boundedList<number>({ capacity: 2, policy: "drop-oldest" }))(arrayList<number>());
const added: number[] = [];
list.on("add", ({ value }) => added.push(value));
for (const value of [1, 2, 3]) list.add(value);

toArray(list); // gives [2, 3]
added; // gives [1, 2, 3]
```

## Installation

```bash
pnpm add @procedures/collections
```

## Procedures

The functions of the root entry of `@mark1russell7/collections` are procedures in the namespace `collections`. Each procedure is a typed call, an MCP tool and a CLI command. No procedure is written by hand: the generator of `@procedures/compiler` reads the types of the home and writes `src/manifest.ts`.

- The keys of an ordered list: `keyBetween`, `keysBetween`, `compareKeys`, `isValidKey` and `keysForDrop`.
- The integer range sets: `isIntegerRange`, `normalizeRanges`, `unionRanges`, `intersectRanges`, `subtractRanges`, `addRange`, `removeRange`, `rangeLength`, `missingRanges` and `planChunks`.
- The hashes and the compare functions, for example `hashString` and `numberCompare`.
- A class of the home is a handle kind. For example, `range` gives a handle of an `ArrayList`. `joining` gives a handle of a `Collector`, and `collect` takes it.
- The functions of a lazy sequence, for example `map`, `filter`, `take`, `chunk`, `window` and `zip`. Each one gives a list of its items. A sequence with more than 100,000 items is an error.
- `toMap` takes a key extractor and a value extractor, and it needs the two. The general function also has a form with no value extractor, and that form has no procedure. `ttlCache` and `lruCache` give a cache, and they take no callback of an expired or a removed entry.
- An iterable input takes a JSON array or a handle of a list.
- JSON has no number that is not finite. So `Infinity`, `-Infinity` and `NaN` are the strings `"Infinity"`, `"-Infinity"` and `"NaN"` in each number of an input and an output. The field `nonFinite` of `wrap.json` sets this codec.
- JSON has no `undefined`. `find`, `min` and `max` give `null` when they have no item, and also for an item that is `null`. Use `some` to see the difference. Leave an optional input out to give no value.
- The functions with an optional `compare`, for example `sort`, `min` and `max`, use `defaultCompare` without it. It gives an order to numbers, texts, booleans and dates, and it gives no useful order to objects. Give `compare` for a list of objects.
- A size or a count is a whole number. `chunk` and `window` need a size of 1 or more, and the schema does not test it.
- In code, give the options `eq` and `hash` to `hashMap`. The general package deprecates `keyEq` and `keyHash`.
- No procedure reads or writes a handle of an `LRUCache`, a `TTLCache`, an `AsyncQueue` or an `Emitter`. Use these classes in code.
- `synchronized`, its four kinds, `readWriteLock`, `readonly` and `delegate` have an effect only in code. As procedures, they give their input back.
- The general package deprecates two names of this namespace. For a new call of `summarizingNumber`, use `RunningSummary` of `@mark1russell7/rigor-statistics`. For a new call of `dropIndex`, use the function of `@mark1russell7/layout-contract`.

A host registers the procedures with `createRegistry(collectionsModule)` from `@procedures/collections/module`, or with `import "@procedures/collections/register"` for the global registry. The package root registers nothing.

```ts
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { collectionsModule } from "@procedures/collections/module";

const registry = createRegistry(collectionsModule);
await outputValue(await invokePath(["collections", "keyBetween"], { prev: "a0", next: "a1" }, { registry })); // gives "a0V"
```

A function parameter takes one call of a pure procedure, as data. The call reads the parameter of the function with `{ "$ref": "value" }`, and the schema names each parameter. `"$when": "$never"` tells the host not to run the call before the procedure:

```ts
import { createRegistry, HandleScope, invokePath, outputValue } from "@procedures/client";
import { collectionsModule } from "@procedures/collections/module";

const registry = createRegistry(collectionsModule);
const isTwo = { $proc: ["collections", "defaultEq"], input: { a: { $ref: "value" }, b: 2 }, $when: "$never" };
await outputValue(await invokePath(["collections", "filter"], { iterable: [1, 2, 3, 2], predicate: isTwo }, { registry })); // gives [2, 2]

// A handle stays open until its scope ends
const handles = new HandleScope();
const list = await outputValue(await invokePath(["collections", "range"], { start: 0, end: 3 }, { registry, handles }));
await outputValue(await invokePath(["collections", "toArray"], { iterable: list }, { registry, handles })); // gives [0, 1, 2]
await handles.end();
```

The other entries of the home:

- `/graph`, `/summary-tree` and `/testing` have their packages: `@procedures/collections-graph`, `@procedures/collections-summary-tree` and `@procedures/collections-testing`. Thus `summaryTree` has no procedure in the namespace `collections`.
- `/layers` has no package. Its one function `compose` is a copy of the function `compose` of the root. It takes functions and gives a function, so it is not a procedure.

`collectionsManifest` gives the names, the schemas and the effects of each procedure, and each function with no procedure with its reason. After an update of the home, start `node scripts/wraps.ts generate --package client-collections` from the root of the repository.

## Core Interfaces

### CollectionStorage<T>

The foundational storage interface that all backends implement:

```typescript
interface CollectionStorage<T> {
  // Read Operations
  get(id: string): Promise<T | undefined>;
  getAll(): Promise<T[]>;
  getEntries?(): Promise<Array<[string, T]>>;
  getIds?(): Promise<string[]>;
  getChangesSince?(since?: string): Promise<StorageChanges<T>>;
  find(predicate: (item: T) => boolean): Promise<T[]>;
  query?(selector: StorageSelector, options?: StorageQueryOptions, policy?: StorageQueryPolicy): Promise<Array<[string, T]>>;
  observe?(observer: StorageObserver<T>): () => void;
  has(id: string): Promise<boolean>;
  size(): Promise<number>;

  // Write Operations (the options give the origin of the write to the observers, and the
  // expected version of the current item: refer to "The precondition of a write")
  set(id: string, value: T, options?: StorageItemWriteOptions): Promise<void>;
  delete(id: string, options?: StorageItemWriteOptions): Promise<boolean>;
  clear(options?: StorageWriteOptions): Promise<void>;
  patch?(id: string, fields: StoragePatch, options?: StorageWriteOptions): Promise<T | undefined>;

  // Bulk Operations
  setBatch(items: Array<[string, T]>, options?: StorageBatchWriteOptions): Promise<void>;
  deleteBatch(ids: string[], options?: StorageWriteOptions): Promise<number>;
  getBatch(ids: string[]): Promise<Map<string, T>>;

  // Lifecycle
  flush?(): Promise<void>;
  close(): Promise<void>;
  getMetadata?(): Promise<StorageMetadata>;
}
```

Each storage agrees on these points:

- A storage keeps a copy of each value that a write takes, and each read gives a new copy. A change of a written or a read value does not change the stored item.
- A stored `null` reads back as `null`. A missing id reads back as `undefined`.
- The entries keep the order of the first set of each id, as a `Map` does.
- A delta of `getChangesSince` follows the order of the last change of each id. A full result follows the order of the entries.
- `getIds()` gives the ids in the order of the entries, and it does not read or copy the values. A storage that cannot give the ids cheaply does not have it. `HybridStorage` uses it for a full sync.
- After `close()`, each operation rejects with an error whose message says "closed". A second `close()` does nothing.
- `flush()` sends the writes that wait in a storage to their destination. A storage that keeps no writes does not have it.
- `query()` gives the result of `queryEntries()` for the entries of the storage. Refer to "The query language".
- `observe()` gives one batch of changes for each write that changes the storage, before the write resolves. Each change has the `origin` of its write. A `set()` or a `patch()` is a change also when the value stays the same.
- `patch()` merges fields into one item in one step, as a JSON Merge Patch (RFC 7396). Two patches of one item at the same time keep each field.
- A write with an expected version tests the version of the current item and writes in one step. A storage that cannot test it rejects the write. Refer to "The precondition of a write".
- The optional methods are features. A caller tests for each one before it uses it.

### The precondition of a write

`set`, `delete` and `setBatch` take an expected version of the current item. It is optimistic concurrency: two writers cannot write over the changes of each other without a notice.

```typescript
import { InMemoryStorage } from "@procedures/collections";

const notes = new InMemoryStorage<{ text: string; rev: string }>({ versionOf: (note) => note.rev });

await notes.set("n1", { text: "a", rev: "1" }, { expectedVersion: null }); // only when "n1" has no item
await notes.set("n1", { text: "b", rev: "2" }, { expectedVersion: "1" }); // only when "n1" has the version "1"
await notes.setBatch([["n1", { text: "c", rev: "3" }]], { expectedVersions: [["n1", "2"]] });
await notes.delete("n1", { expectedVersion: "3" });
```

- The version of an item is the value of the function `versionOf` of the storage, for example a revision field. `HybridStorage` reads the same versions with its own `versionOf`.
- `null` expects no item.
- When the current item has another version, the write changes nothing. It rejects with `VersionConflictError`, whose `conflicts` have the current item and its version for each id.
- A `setBatch` with one conflict changes no item. An id without an expected version has no precondition.
- The test and the write are one step. Two writes with the same expected version at the same time: one writes, and the other gets the conflict.
- A storage without `versionOf` cannot test a precondition. It rejects such a write with a `TypeError` whose code is `PRECONDITION_NOT_SUPPORTED`, and it changes nothing. A storage never ignores a precondition.
- A write without an expected version writes as before: the last write wins.
- On the wire, the conflict is the error code `VERSION_CONFLICT` (HTTP 409). The metadata key `conflicts` has the current items. `ApiStorage` gives it back as a `VersionConflictError`.

| Storage | How it tests the precondition |
|---|---|
| `InMemoryStorage` | The test and the write are one synchronous step. |
| `SqliteStorage` | The test and the write are one transaction, also for two processes on one file. |
| `MongoDocumentStorage` | On a replica set, the test reads in the transaction of the write. On a single server, the write has the `_seq` of the test in its filter. A batch of more than one item is all or nothing only in a transaction. |
| `MongoStorage` | It cannot test it: its documents have no version. It rejects a write with an expected version. |
| `ApiStorage` | The server tests it: the collection procedures give the expected version to the storage of the server. |
| `HybridStorage` | The local copy tests it. In `write-through` mode, the remote tests it too. In `remote-only` mode, only the remote tests it. |

### The query language

A selector is JSON: a subset of the query selectors of MongoDB. The same selector goes to `query()` of a storage and to the procedure `collections.<name>.find` of `@procedures/client`.

The language is a part of the wire contract of the core, so its one copy is in `@procedures/client/query`, an entry that imports nothing else. This package depends on `@procedures/client` for it, and it exports the same names again.

```typescript
import { InMemoryStorage } from "@procedures/collections";

const storage = new InMemoryStorage<object>();
const open = await storage.query(
  { done: false, "owner.team": "core", tags: { $in: ["bug", "urgent"] }, $or: [{ due: { $lt: "2026-11-01" } }, { due: null }] },
  { sort: { due: 1, title: 1 }, skip: 0, limit: 20 },
);
// open: [id, task] pairs, with copies of the tasks
```

- A key is a field path. A number in a path is an index of an array. A path through an array of objects looks into each object.
- A literal is a test for equality. An array field also matches an equal element. `null` also matches a missing field.
- The operators are `$eq`, `$ne`, `$gt`, `$gte`, `$lt`, `$lte`, `$in`, `$nin`, `$exists`, `$not`, `$regex` with `$options`, `$size`, `$all`, `$elemMatch`, `$and`, `$or` and `$nor`.
- An operator that is not in the list is an error. `selectorProblems()` and `queryOptionsProblems()` give the problems, and `query()` rejects with a `TypeError`.
- The comparisons compare only values of one type. The order of a sort is `null`, numbers, strings, objects, arrays, then booleans.
- `queryEntries(entries, selector, options, policy)` is the reference. A storage that runs a selector itself, for example a database, gives the same result.
- `compileSelector(selector, policy)` gives a test for many items.

#### The query policy

A query policy limits the queries of a caller. The default policy does not permit `$regex`: a pattern runs in the process, and some patterns take an exponential time.

| Limit | Default | What a larger query gets |
|---|---|---|
| `operators` | `DEFAULT_QUERY_OPERATORS`: each operator except `$regex` | A `TypeError`, or `VALIDATION_ERROR` from `find` |
| `maxRegexLength` | 128 characters | The same |
| `regexFlags` | `"imsu"` | The same |
| `maxClauses` | 64: each condition of a field, each operator, each `$and`, `$or` and `$nor` | The same |
| `maxDepth` | 6: each `$and`, `$or`, `$nor`, `$not` and `$elemMatch` adds a level | The same |
| `maxListLength` | 256 values of `$in`, `$nin` and `$all` | The same |
| `maxLimit` | No limit for a storage. 1000 (`DEFAULT_FIND_LIMIT`) for the procedure `find`. | A larger `limit` is an error. A query without a limit gets `maxLimit`. |

```typescript
import { InMemoryStorage, QUERY_OPERATORS } from "@procedures/collections";

// A storage of trusted data turns $regex on
const notes = new InMemoryStorage<{ title: string }>({ queryPolicy: { operators: QUERY_OPERATORS, maxRegexLength: 64 } });
await notes.set("n1", { title: "Draft 1" });
await notes.query({ title: { $regex: "^draft", $options: "i" } }); // gives [["n1", { title: "Draft 1" }]]
```

- The option `queryPolicy` of a storage applies to each call without a policy. The third argument of `query()` gives the policy of one call.
- The procedure `find` gives the policy of its host to `query()` of the storage, so the host sets the policy in one place.
- A pattern that repeats a group that repeats without a bound, for example `(a+)+`, is always an error.
- A repeated group with a repetition of variable length, for example `(a{2,3})+`, is also an error.
- A repeated group with alternatives that can start with the same character, for example `(a|aa)+`, is also an error.
- A group with a bounded repetition and few ways to match passes, for example `(\d{1,3}\.){3}`.

#### The two forms of a patch

`patch(id, fields)` takes one of two forms. A patch whose keys each start with `$` is the operations form. A patch that mixes the two forms is an error.

| Form | Example | What it does |
|---|---|---|
| JSON Merge Patch (RFC 7396) | `{ title: "New", meta: { score: 2 }, draft: null }` | Each field replaces the field of the item. An object merges into an object field. `null` removes the field. |
| Operations | `{ $set: { "meta.score": 2, draft: null }, $unset: ["tags.0"] }` | `$set` sets field paths, also to `null`. `$unset` removes field paths. An element of an array becomes `null`. |
| Operations on arrays | `{ $remove: ["tags.0"], $insert: { "rows.2": { n: 1 } } }` | `$remove` takes an element out of an array, and the next elements move down. `$insert` adds an element at an index. These are the `remove` and the `add` of JSON Patch (RFC 6902). |

- `applyPatch(value, fields)` applies either form, and `mergePatch(value, fields)` applies only a JSON Merge Patch. `patchProblems(fields)` gives the problems of a patch.
- `$set` makes each missing or `null` part of a path an object. A path through another value, or past the end of an array, is a `TypeError`, and the item does not change.
- `$set` comes before `$unset`. Two paths that overlap, for example `a` and `a.b`, are an error.
- Each index of a patch refers to the item before the patch. `$remove` and `$insert` come after `$set` and `$unset`.
- `$remove` of a field of an object is the same as `$unset`. `$remove` of a missing path changes nothing.
- `$insert` at the index that is equal to the length adds the element at the end. An index past the end is a `TypeError`.
- A patch that removes and inserts elements of the same array is an error.

### The overlay: a document through a stack of layers

An app can keep copies of one logical document in layers, for example a space, a board, a group and a user. A read merges the copies of a stack, top layer first:

```ts
import { mergeCopies, resolveStacks, stackOf, UNSET } from "@procedures/collections";

mergeCopies([{ _id: "card", top: 99 }, undefined, { _id: "card", top: 10, left: 20 }]); // gives { _id: "card", top: 99, left: 20 }
mergeCopies([{ _id: "card", left: UNSET }, { _id: "card", top: 10, left: 20 }]); // gives { _id: "card", top: 10 }

const rules = [{ collection: "cards", read: ["$user", "$space"], write: "$user" }];
const stacks = resolveStacks(rules, (name) => ({ $user: "user:1", $space: "space:1" })[name]);
stackOf(stacks, "cards", "card")?.layers; // gives ["user:1", "space:1"]
```

| Mode | What a read gives |
|---|---|
| `field` (the default) | Each top-level field comes from the highest copy that has it. A field set to `UNSET` hides its lower values. |
| `doc` | The highest copy, whole. |

- A copy with `_deleted: true` hides the whole document. In the mode `field`, it also hides the copies under it.
- A field with the value `undefined` is the same as a missing field: the lower copy gives the value.
- The merge removes `_scope` and `_deleted`. The option `fields` gives other names.
- A copy is the operations form of a patch over the copies under it: `applyPatch(lower, copyAsPatch(copy))` gives the same result for field names without a dot. It is not a JSON Merge Patch: in a copy, `null` is a value, and an object field replaces the lower object whole.
- `copyAsPatch` gives a `TypeError` for a copy that no patch can say. Such a copy is deleted, or it has an empty field name, or a name with a dot or with `$` at its start. Use `mergeCopies` for it.
- `stackRuleProblems(rules)` gives the mistakes of a list of rules, one text for each. `resolveStacks` skips a wrong rule without a word, so test the rules of a file or of a person first.
- A stack whose write target resolves to no layer writes to the top layer. Its field `unresolvedWrite` then has the names of those targets.
- `resolveStacks(rules, resolve)` gives the read stack, the write targets and the mode of each collection. The rules name layers with variables, and `resolve` gives each layer. `stackOf(stacks, collection, id)` gives the stack of one document. A rule for some documents goes before the rule of their collection.

### The order of a list as data

Each item of an ordered list keeps a string key, and the list sorts by it. An item that moves between two others gets a key between theirs. Thus a move writes one item and no other. The keys use fractional indexing with 62 digits, so they do not run out, and the list needs no rebalance.

```ts
import { keyBetween, keysBetween, keysForDrop } from "@procedures/collections";

keyBetween(undefined, undefined); // gives "a0"
keyBetween("a0", undefined); // gives "a1"
keyBetween("a0", "a1"); // gives "a0V"
keysBetween(undefined, undefined, 3); // gives ["a0", "a1", "a2"]

// The item "c" moves to the index 1 of the list of the others
const others = [{ id: "a", key: "a0" }, { id: "b", key: "a1" }];
keysForDrop(others, 1, "c"); // gives [{ id: "c", key: "a0V" }]
```

- `keyBetween(prev, next)` gives a key between two neighbors. Without `prev`, the key comes before `next`. Without `next`, it comes after `prev`. A key that is not valid, or a `prev` that is not before `next`, gives a `RangeError`.
- Sort the keys by the code units of the strings: `compareKeys`, or `a < b`. Do not use `localeCompare`. A database must also sort them by their bytes: in MongoDB, do not give the index or the query a locale collation. In PostgreSQL, use `COLLATE "C"`.
- Two writers that move items into one gap at the same time can get the same key. Sort by the key, then by the id of the item, so each reader sees one order.
- `keysForDrop(others, index, movingId)` gives the writes of a move, `{ id, key }` each. Give it the other items in order, without the item that moves. A drop between two items with the same key has no key between them. Thus the helper first gives new keys to those items, and the key of the moving item comes last. A UI that uses it does not call `keyBetween` itself.
- `isValidKey(key, { maxLength })` examines a key that a client writes. The default longest key is 1024 characters.
- `dropIndex(point, centers, rowTolerance)` of `@mark1russell7/layout-contract` gives the index of a point among the items on the screen, from 0 to the number of items. Give the centers in reading order (the rows from top to bottom, and each row from left to right). They are in the order of the keys, without the item that moves. This package still exports the function, and the general package deprecates that copy.

### The undo of a change

`inversePatch(before, patch)` gives the patch that undoes a patch. `UndoLog` keeps the undo of each change in a storage, and undoes the newest change:

```ts
import { InMemoryStorage, inversePatch, UndoLog, type UndoEntry } from "@procedures/collections";

inversePatch({ tags: ["a", "b"] }, { $remove: ["tags.0"] }); // gives { $insert: { "tags.0": "a" } }

const notes = new InMemoryStorage<unknown>();
const log = new UndoLog(new InMemoryStorage<UndoEntry>(), () => notes, { cap: 50 });

const before = { text: "a" };
await notes.set("n1", before);
const patch = { text: "b" };
const after = await notes.patch("n1", patch);
await log.record({ collection: "notes", id: "n1", before, patch, after });
await log.undo(); // one write to "notes", or an UndoConflictError
await notes.get("n1"); // gives { text: "a" }
```

The option `keepAfter` keeps the values after each change at the paths it touched (`afterValues`). A caller can then merge a later write with the undo: the base is `afterValues`, and the other side is `applyPatch(afterValues, inverse)`. An entry without `inverse` keeps the whole item.

- The inverse of a removal of an element is an insertion of the element, and the inverse of an insertion is a removal. The undo does not keep the whole array.
- The inverse uses the indices of the item after the patch. The function applies the inverse to check it.
- When no patch can undo a change exactly, `inversePatch` gives `undefined`. Then the log keeps the whole item before the change. An example is the removal of two adjacent elements.
- A change without a patch replaced or removed the whole item. Its entry keeps the item before it, or `null` when the item did not exist. Give `after`: the item after the change, or nothing when the change removed it.
- Each entry keeps the fingerprint of the item after the change (`fingerprintOf`, a hash of its JSON text with the keys in order). With a patch, the default `after` is `applyPatch(before, patch)`. Give the result of `patch` of the storage when the storage changes the value.
- The changes with the same `group` undo together, the newest first, for example the two items of a move. Give each action a new group id.
- `undo()` reads each item of the group before the first write. When another writer changed an item after its recorded change, the undo writes nothing. It gives an `UndoConflictError`, and the entries stay in the log. Otherwise each item gets one `set` or `delete`.
- The log removes the oldest entries past the cap. The option `cap` is a whole number of 1 or more, or `Infinity`. Another value is a `RangeError`.
- Each write of `undo()` has the origin `"undo"`. The option `origin` gives another one. An observer that records each change reads it, so it does not record an undo as a new change.
- `before: null` means that the item did not exist. When the storage kept a `null`, give also `storedNull: true`.
- The fingerprint follows the JSON text. So two items with the same JSON text have one fingerprint, for example `{ a: 1, b: undefined }` and `{ a: 1 }`, or `[NaN]` and `[null]`.
- An item with no canonical text has no fingerprint, and `record()` rejects it with a `TypeError`. Examples are an item with a function, a symbol, a cycle, an `Error`, a `WeakMap` or a `Promise`.

### The contract suite: `@procedures/collections/testing`

The test-only entry `@procedures/collections/testing` holds one test suite for the contract of `CollectionStorage`. A storage runs it with a factory:

```typescript
import { describe, it } from "vitest";
import { describeCollectionStorageContract, type ContractItem } from "@procedures/collections/testing";

describeCollectionStorageContract(
  "MyStorage",
  {
    create: () => new MyStorage<ContractItem>(),
    createWithMaxTombstones: (max) => new MyStorage<ContractItem>({ maxTombstones: max }),
    createWithVersions: (versionOf) => new MyStorage<ContractItem>({ versionOf }),
    createWithQueryPolicy: (queryPolicy) => new MyStorage<ContractItem>({ queryPolicy }),
    createWithObserverErrors: (onObserverError) => new MyStorage<ContractItem>({ onObserverError }),
  },
  { describe, it },
);
```

- The suite tests the reads, the writes and the batches, the order of the entries, `getIds`, and the results as new arrays.
- It tests the copies, the JSON values with `null`, and the writes at the same time.
- It tests `getChangesSince` with its versions and its order, `flush`, `getMetadata`, `close` and the errors.
- It tests `query()` with fixed and random selectors against `queryEntries()`, `patch()` with patches at the same time, and the batches and origins of `observe()`.
- It tests the preconditions of the writes. A storage of `create()` must reject a write with an expected version. With `createWithVersions`, the suite tests the conflicts, the current items, `null`, the batches, and two writes at the same time.
- A case for an optional method skips a storage without the method. A case for a factory skips when the caller does not give the factory. The note of the skip names the method or the factory.
- A random sequence of writes runs against a `Map`. Each saved version must give the right changes, in the order of the last change of each id.
- The suite imports no test framework. The caller gives `describe` and `it`, and a failed check throws the `AssertionError` of `node:assert`. The `rejects` check comes from `@mark1russell7/rigor-testkit`, an optional peer dependency that this entry needs. The runtime entries do not import this entry.
- The suite has no option that hides a difference of a storage. Before, the options `copies` and `nullValues` declared the differences, and the suite sorted each delta.

| Storage | Package | Notes |
|---|---|---|
| `InMemoryStorage` | `@procedures/collections` | It copies with `structuredClone`. The run with `copies: false` skips only the case of the copies. It has `query`, `observe` and `patch`. |
| `SqliteStorage` (each engine, in memory and in a file) | `@procedures/sqlite` | It keeps JSON text, so it gives copies. Its `patch` runs in one transaction. |
| `MongoDocumentStorage` | `@procedures/mongo` | The suite needs a MongoDB server, so it runs in CI. It has no `observe`. |
| `SignalDbStorage` | `@procedures/signaldb` | It also runs as the local copy of a `HybridStorage`. |
| `ArtifactDbStorage`, `IndexedDbStorage` and the storage with a key map | `@procedures/store` | A list of `ArtifactDbStorage` has the order of the ids. |
| `ApiStorage` | `@procedures/store` | It reads `{ found, value }` from the procedure `get`, so a stored `null` stays `null`. Its `getIds` uses the procedure `ids`, its `query` the procedure `find`, and its `patch` the procedure `patch`. |
| `HybridStorage` (each mode, and a queue in IndexedDB) | `@procedures/store` | It has no `getChangesSince`. Its `query` reads the local copy, or the remote in `remote-only` mode. |

## Storage Backends

### InMemoryStorage

Fast, in-memory storage using JavaScript Map:

```typescript
import { InMemoryStorage } from "@procedures/collections";

const storage = new InMemoryStorage<{ name: string; age: number }>();
await storage.set("user-1", { name: "Alice", age: 30 });
await storage.get("user-1"); // gives { name: "Alice", age: 30 }
```

- The storage keeps a copy of each written value, and each read gives a new copy (`structuredClone`). A `Date` stays a `Date`. A function in a value makes the write reject.
- The option `copies: false` turns the copies off: the storage keeps the values themselves, and the reads give them. It is faster. Give it only when no caller changes a value after a write or a read.
- `getIds()` gives the ids without a copy of the values.
- `observe()` gives each batch before the write resolves. The error of an observer goes to the option `onObserverError`. The default throws it again in a microtask, as an `EventTarget` does.
- `close()` drops the items. After it, each operation rejects, and the methods of the `Map` interface (`keys()`, `values()`, `entries()`, `forEach()`) throw.
- The option `versionOf` gives the version of an item. Then `set`, `delete` and `setBatch` take an expected version. Refer to "The precondition of a write".

### ApiStorage and HybridStorage

These two storages need a `Client`, so they are in [`@procedures/store`](../client-store/README.md), not in this package.

- `ApiStorage` sends each operation to the collection procedures of a server: `collections.<collection>.<operation>`. The server registers them with `createCollectionProcedures(collection)`.
- `HybridStorage` keeps a local copy of a remote storage. It has five modes: `local-only`, `write-through`, `write-back`, `remote-only` and `read-only`. `setMode()` changes the mode while the storage operates.

```typescript
import { ApiStorage, HybridStorage } from "@procedures/store";

const remote = new ApiStorage<User>(client, { collection: "users" });
const users = new HybridStorage<User>(remote, { mode: "write-through", conflictResolution: "remote" });
```

The README of `@procedures/store` gives the options, the queue of `write-back`, the conflict rules and the contract of the two storages.

## Collection Implementations

### Lists

```typescript
import { ArrayList, LinkedList } from "@procedures/collections";

const arrayList = new ArrayList<number>();   // O(1) random access
const linkedList = new LinkedList<number>(); // O(1) insertions
```

### Maps

```typescript
import { HashMap, TreeMap, LinkedHashMap } from "@procedures/collections";

const hashMap = new HashMap<string, number>();       // O(1) access
const treeMap = new TreeMap<string, number>();       // Sorted keys
const linkedHashMap = new LinkedHashMap<string, number>(); // Insertion order
```

### Sets

```typescript
import { HashSet, TreeSet } from "@procedures/collections";

const hashSet = new HashSet<string>();  // O(1) membership
const treeSet = new TreeSet<number>();  // Sorted, O(log n)
```

### Queues

```typescript
import { ArrayDeque, priorityQueue } from "@procedures/collections";

// The constructor of `PriorityQueue` takes an object of options, and `priorityQueue` also takes the compare function
const tasks = priorityQueue<{ name: string; priority: number }>((a, b) => a.priority - b.priority);
tasks.add({ name: "later", priority: 2 });
tasks.add({ name: "first", priority: 1 });
tasks.peek().name; // gives "first"

const deque = new ArrayDeque<string>(); // Double-ended queue
```

### Sequences with a summary: `SummaryTree`

`SummaryTree<Leaf, Summary>` is a persistent sequence of leaves. Each node keeps the summary of its part of the sequence. A summary is a value of a monoid that you give as data: `empty` and an associative `combine`.

- `concat`, `splitAt`, `split`, `slice`, `splice`, `insert`, `remove`, `set` and `at` are O(log n).
- `split(predicate)` splits before the first leaf whose prefix summary satisfies a monotone predicate. `search(predicate)` finds that leaf and changes nothing.
- `locate(key, target)` finds the leaf that holds a position of an additive key, and the offset in that leaf. It calls no `combine`, so it costs nothing when `combine` is slow.
- `set` and a `splice` of 8 leaves or fewer copy only the paths to their leaves. Each level of each path calls `combine` 1 or 2 times. A leaf that becomes two leaves costs one descent.
- The optional `spec.merge(left, right)` joins two neighbor leaves into one at each seam that an edit makes. A rope uses it to keep its chunks large.
- Each edit returns a new tree. The old tree does not change, and the two trees share the nodes that did not change.
- The tree is an AVL tree, so its height is at most 1.45 log2(n + 2).

```typescript
import { summaryTree } from "@procedures/collections";

const spec = {
  monoid: { empty: 0, combine: (a: number, b: number) => a + b },
  measure: (line: string) => line.length,
};
const lines = summaryTree(spec, ["first line", "second", "third"]);
lines.summary; // 21
const hit = lines.search((length) => length > 12); // { index: 1, leaf: "second", before: 10, through: 16 }
const edited = lines.splice(1, 1, ["2nd"]); // lines does not change
const at = lines.locate((length) => length, 12); // { index: 1, leaf: "second", offset: 2 }
```

Use the same `spec` object for each tree that `concat` or `splice` joins. A tree of a different spec causes a `TypeError`.

## Behavior Decorators

Each decorator is a function that takes a collection and gives it back with the behavior. `boundedMap`, `eventedMap` and the other kinds have the same form as the lists below.

### Bounded Collections

```typescript
import { arrayList, boundedList, toArray } from "@procedures/collections";

const recent = boundedList<string>({
  capacity: 2,
  policy: "drop-oldest", // or "drop-newest", "reject", "throw", "grow"
})(arrayList<string>());
for (const line of ["a", "b", "c"]) recent.add(line);

toArray(recent); // gives ["b", "c"]
```

### LRU Cache

`lruCache` is a cache of its own. `lruMap` gives the same rule to a map that you have.

```typescript
import { hashMap, lruCache, lruMap } from "@procedures/collections";

const sessions = lruCache<string, number>(2);
sessions.set("a", 1);
sessions.set("b", 2);
sessions.get("a"); // "a" is now the newest
sessions.set("c", 3); // removes "b"
sessions.has("b"); // gives false

const users = lruMap<string, number>({ capacity: 1000 })(hashMap<string, number>());
users.set("a", 1);
users.get("a"); // gives 1
```

### TTL (Time-To-Live)

```typescript
import { hashMap, ttlCache, ttlMap } from "@procedures/collections";

const tokens = ttlCache<string, string>(300_000); // 5 minutes
tokens.set("a", "token");
tokens.get("a"); // gives "token"

// The same rule for a map that you have, with a check each minute
const codes = ttlMap<string, string>({ ttl: 300_000, checkInterval: 60_000 })(hashMap<string, string>());
codes.set("a", "code");
codes.dispose(); // stops the checks
```

### Event Emission

Each listener gets one object with the fields of the event.

```typescript
import { arrayList, eventedList } from "@procedures/collections";

const orders = eventedList<string>()(arrayList<string>());
const audit: string[] = [];
orders.on("add", ({ value }) => audit.push(`added ${value}`));
orders.on("remove", ({ value }) => audit.push(`removed ${value}`));
orders.on("clear", () => audit.push("cleared"));

orders.add("order-1");
orders.remove("order-1");
orders.clear();
audit; // gives ["added order-1", "removed order-1", "cleared"]
```

### Locks for asynchronous methods

`synchronized` runs the methods of an object one at a time. `readWriteLock` lets the reads run at the same time. Each method then gives a promise.

```typescript
import { hashMap, synchronized, type HashMap } from "@procedures/collections";

const counters = synchronized<HashMap<string, number>>()(hashMap());
await counters.set("a", 1);
await counters.get("a"); // gives 1
```

## Async Utilities

### AsyncQueue

```typescript
import { AsyncQueue } from "@procedures/collections";

const queue = new AsyncQueue<string>({ capacity: 10 });

// The producer: `put` waits while the queue is full
await queue.put("job-1");

// The consumer: `take` waits while the queue is empty
await queue.take(); // gives "job-1"
```

### Channels (Go-style)

The channels are in `@mark1russell7/service/channel`. This package does not export them.

## Functional Utilities

### Iteration

The lazy functions take an iterable first. `pipe` gives a value to one function after the other.

```typescript
import { filter, map, pipe, take, toArray } from "@procedures/collections";

const evens = filter([1, 2, 3, 4, 5], (n) => n % 2 === 0);
toArray(take(map(evens, (n) => n * 2), 2)); // gives [4, 8]

pipe(3, (n) => n + 1, String); // gives "4"
```

### Collectors

`collect` takes a collector. The functions `toMap`, `groupBy` and `partition` are no collectors: they take an iterable and give the result.

```typescript
import { collect, collectToMap, groupingBy, partitioningBy, toArray } from "@procedures/collections";

const users = [
  { id: "a", role: "admin" },
  { id: "b", role: "guest" },
  { id: "c", role: "guest" },
];

const byId = collect(users, collectToMap((user) => user.id, (user) => user.role));
byId.get("a"); // gives "admin"

const byRole = collect(users, groupingBy((user) => user.role));
byRole.get("guest")?.size; // gives 2

const parts = collect(users, partitioningBy((user) => user.role === "admin"));
toArray(parts.get(true) ?? []).map((user) => user.id); // gives ["a"]
toArray(parts.get(false) ?? []).map((user) => user.id); // gives ["b", "c"]
```

## Data Flow Diagram

```
┌──────────────────────────────────────────────────────────────────┐
│                        Client Application                         │
│                                                                    │
│  ┌─────────────┐  ┌─────────────┐  ┌─────────────┐               │
│  │   Users     │  │   Orders    │  │   Products  │               │
│  │ Collection  │  │ Collection  │  │ Collection  │               │
│  └──────┬──────┘  └──────┬──────┘  └──────┬──────┘               │
│         │                │                │                       │
│         └────────────────┼────────────────┘                       │
│                          │                                        │
│                          ▼                                        │
│              ┌───────────────────────┐                            │
│              │   HybridStorage<T>    │                            │
│              │  ┌─────────────────┐  │                            │
│              │  │ InMemoryStorage │◄─┼── Fast reads               │
│              │  │    (L1 Cache)   │  │                            │
│              │  └────────┬────────┘  │                            │
│              │           │ sync      │                            │
│              │  ┌────────▼────────┐  │                            │
│              │  │   ApiStorage    │◄─┼── Persistent writes        │
│              │  │   (Remote)      │  │                            │
│              │  └─────────────────┘  │                            │
│              └───────────────────────┘                            │
└──────────────────────────────────────────────────────────────────┘
                           │
                           │ HTTP/WebSocket
                           ▼
┌──────────────────────────────────────────────────────────────────┐
│                        Remote Server                              │
│                                                                    │
│              ┌───────────────────────┐                            │
│              │   MongoStorage<T>     │  (from client-mongo)       │
│              │                       │                            │
│              │  Implements           │                            │
│              │  CollectionStorage<T> │                            │
│              └───────────┬───────────┘                            │
│                          │                                        │
│                          ▼                                        │
│              ┌───────────────────────┐                            │
│              │       MongoDB         │                            │
│              └───────────────────────┘                            │
└──────────────────────────────────────────────────────────────────┘
```

## Integration with MongoDB

The package `@procedures/mongo` has storages for MongoDB. A `HybridStorage` from `@procedures/store` keeps a local copy of one of them:

```typescript
import { MongoStorage } from "@procedures/mongo";
import { HybridStorage } from "@procedures/store";

// A storage in MongoDB
const remote = new MongoStorage<User>({ collection: "users" });

// The same storage with a local copy
const users = new HybridStorage<User>(remote, { mode: "write-through" });
```

## API Reference

### StorageMetadata

```typescript
interface StorageMetadata {
  type: "memory" | "api" | "hybrid" | "synced" | "custom";
  size: number;
  stats?: {
    hitRate?: number;      // Cache hit rate
    lastSync?: number;     // Last sync timestamp
    pendingOps?: number;   // Pending sync operations
    memoryUsage?: number;  // Memory in bytes, when a storage can measure it
    [key: string]: unknown;
  };
}
```

`InMemoryStorage` gives only `type` and `size`: it cannot measure its memory.

## License

MIT
