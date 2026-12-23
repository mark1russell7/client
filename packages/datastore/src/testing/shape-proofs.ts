/** The proofs of the groups `key` and `file`. The catalog of each store has the containers from the start. */

import assert from "node:assert/strict";
import type { Catalog } from "../catalog/records.js";
import type { ContainerRecord } from "../catalog/shapes.js";
import type { CapabilityId } from "../contract/capabilities.js";
import type { Datastore } from "../contract/datastore.js";
import type { KeySpace } from "../contract/key-space.js";
import type { Bucket } from "../contract/bucket.js";
import { CONTRACT_CATALOG } from "./fixtures.js";
import { refused, rejectsWith, type Proof, type Proofs } from "./proof.js";

/** This function makes a container. Its stored name is not its name, so a store that reads a name of a person fails. */
const container = (shape: "key" | "file", name: string, settings: Partial<ContainerRecord> = {}): ContainerRecord => ({ id: `ctr-${name.padEnd(10, "0")}`, shape, name, title: name, stored: `s-${name}`, ...settings });

/** The catalog of the proofs of keys and files. */
export const SHAPES_CATALOG: Catalog = {
  ...CONTRACT_CATALOG,
  containers: [
    container("key", "cache"),
    container("key", "other"),
    container("key", "counts", { valueType: { type: "number" }, keyPattern: "^n:" }),
    container("key", "sessions", { timeLimit: { seconds: 1 } }),
    container("file", "photos", { types: ["image/*"], maxBytes: 8 }),
    container("file", "papers"),
    container("file", "history", { versions: 2 }),
    container("file", "drafts", { timeLimit: { seconds: 1 } }),
  ],
};

/** The time in milliseconds after which a record with a limit of one second is not there. */
const AFTER = 1_200;

const keyProof = (capability: CapabilityId, has: (store: Datastore<Catalog>, pass: (ms: number) => Promise<void>) => Promise<void>, call?: (keys: KeySpace, store: Datastore) => unknown): Proof => ({
  catalog: SHAPES_CATALOG,
  has: (store, { pass }) => has(store, pass),
  lacks: (store) =>
    refused(() => {
      const keys = store.keySpace("cache");
      return call?.(keys, store);
    }, capability),
});

const fileProof = (capability: CapabilityId, has: (store: Datastore<Catalog>, pass: (ms: number) => Promise<void>) => Promise<void>, call?: (files: Bucket, store: Datastore) => unknown): Proof => ({
  catalog: SHAPES_CATALOG,
  has: (store, { pass }) => has(store, pass),
  lacks: (store) =>
    refused(() => {
      const files = store.bucket("papers");
      return call?.(files, store);
    }, capability),
});

const bytes = (...list: readonly number[]): Uint8Array => Uint8Array.from(list);
const listOf = async (keys: KeySpace, names: readonly string[]): Promise<unknown[]> => Promise.all(names.map(async (name) => (await keys.get(name))?.value));

/** The proofs of the keys. */
export const KEY_PROOFS: Proofs = {
  "key-value": keyProof(
    "key-value",
    async (store) => {
      const keys = store.keySpace("cache");
      const values = [{ list: [1, null, { deep: true }] }, "text", 0, false, null, []];
      for (const [n, value] of values.entries()) await keys.set(`k${n}`, value);
      assert.deepEqual(await listOf(keys, values.map((_value, n) => `k${n}`)), values, "the values of the keys");
      assert.equal(await keys.get("missing"), undefined, "the value of a missing key");
      assert.equal(await store.keySpace("other").get("k0"), undefined, "a key of a different container");
      await keys.set("k0", "new");
      assert.equal((await keys.get("k0"))?.value, "new", "the value after a second write");
      assert.deepEqual([await keys.delete("k0"), await keys.delete("k0"), await keys.get("k0")], [true, false, undefined], "a delete, a second delete, and the value after them");
      await rejectsWith("BAD_ROWS", "a value of a wrong type", () => store.keySpace("counts").set("n:1", "one"));
      await rejectsWith("BAD_ROWS", "a key that does not follow the pattern", () => store.keySpace("counts").set("one", 1));
    },
  ),
  "key-scan": keyProof(
    "key-scan",
    async (store) => {
      const keys = store.keySpace("cache");
      for (const name of ["b:1", "a:2", "a:10", "a:1", "B:1", "a%", "a_1"]) await keys.set(name, name);
      assert.deepEqual(await keys.keys({ prefix: "a:" }), ["a:1", "a:10", "a:2"], "the keys of a prefix");
      assert.deepEqual(await keys.keys(), ["B:1", "a%", "a:1", "a:10", "a:2", "a_1", "b:1"], "all keys in the order of their code units");
      assert.deepEqual(await keys.keys({ prefix: "a", after: "a:1", limit: 2 }), ["a:10", "a:2"], "the second page of the keys");
    },
    (keys) => keys.keys(),
  ),
  "key-expiry": keyProof(
    "key-expiry",
    async (store, pass) => {
      const keys = store.keySpace("cache");
      await keys.set("short", 1, { seconds: 1 });
      await keys.set("long", 2, { seconds: 600 });
      await keys.set("renewed", 3, { seconds: 1 });
      await keys.set("renewed", 4);
      await store.keySpace("sessions").set("s", 5);
      assert.deepEqual([...(await listOf(keys, ["short", "long", "renewed"])), (await store.keySpace("sessions").get("s"))?.value], [1, 2, 4, 5], "the values before the end of the time");
      await pass(AFTER);
      assert.deepEqual([...(await listOf(keys, ["short", "long", "renewed"])), (await store.keySpace("sessions").get("s"))?.value], [undefined, 2, 4, undefined], "the values after the end of the time");
      assert.equal(await keys.delete("short"), false, "a delete of a key after its time");
    },
    (keys) => keys.set("a", 1, { seconds: 1 }),
  ),
  "key-swap": keyProof(
    "key-swap",
    async (store) => {
      const keys = store.keySpace("cache");
      await keys.set("k", "one", { expectedVersion: null });
      const { version } = (await keys.get("k"))!;
      await rejectsWith("VERSION_CONFLICT", "a write that expects no value", () => keys.set("k", "bad", { expectedVersion: null }));
      await keys.set("k", "two", { expectedVersion: version });
      await rejectsWith("VERSION_CONFLICT", "a write with an old version", () => keys.set("k", "bad", { expectedVersion: version }));
      await rejectsWith("VERSION_CONFLICT", "a write that expects a value", () => keys.set("missing", "bad", { expectedVersion: version }));
      assert.deepEqual(await listOf(keys, ["k", "missing"]), ["two", undefined], "the values after the refused writes");
      const now = (await keys.get("k"))!.version;
      const both = await Promise.allSettled(["a", "b"].map((value) => keys.set("k", value, { expectedVersion: now })));
      assert.deepEqual(both.map(({ status }) => status).sort(), ["fulfilled", "rejected"], "two writes at the same time with one version");
    },
    (keys) => keys.set("a", 1, { expectedVersion: null }),
  ),
  "key-count": keyProof(
    "key-count",
    async (store) => {
      const keys = store.keySpace("counts");
      const sums = await Promise.all([1, 1, 1, 1, 1].map((by) => keys.add("n:a", by)));
      assert.deepEqual([...sums].sort((a, b) => a - b), [1, 2, 3, 4, 5], "the sums of five steps at the same time");
      assert.equal(await keys.add("n:a", -2), 3, "the sum of a step down");
      assert.equal((await keys.get("n:a"))?.value, 3, "the value after the steps");
      await store.keySpace("cache").set("text", "one");
      await rejectsWith("BAD_ROWS", "a step of a value that is not a number", () => store.keySpace("cache").add("text", 1));
    },
    (keys) => keys.add("a", 1),
  ),
};

/** The proofs of the files. */
export const FILE_PROOFS: Proofs = {
  "file-value": fileProof(
    "file-value",
    async (store) => {
      const files = store.bucket("papers");
      const first = await files.put("a/b.txt", bytes(1, 2, 3), { type: "text/plain" });
      assert.deepEqual([first.name, first.type, first.size], ["a/b.txt", "text/plain", 3], "the metadata of a new file");
      assert.deepEqual(await files.get("a/b.txt"), { info: first, bytes: bytes(1, 2, 3) }, "a file");
      const second = await files.put("a/b.txt", bytes(), { type: "text/markdown" });
      assert.notEqual(second.version, first.version, "the version of a second write");
      assert.deepEqual(await files.get("a/b.txt"), { info: second, bytes: bytes() }, "an empty file after a second write");
      assert.equal(await store.bucket("photos").get("a/b.txt"), undefined, "a file of a different container");
      assert.deepEqual([await files.delete("a/b.txt"), await files.delete("a/b.txt"), await files.get("a/b.txt")], [true, false, undefined], "a delete, a second delete, and the file after them");
      await rejectsWith("BAD_ROWS", "a file of a type that the container does not permit", () => store.bucket("photos").put("a", bytes(1), { type: "text/plain" }));
      await rejectsWith("BAD_ROWS", "a file that is too large", () => store.bucket("photos").put("a", new Uint8Array(9), { type: "image/png" }));
    },
  ),
  "file-range": fileProof(
    "file-range",
    async (store) => {
      const files = store.bucket("papers");
      await files.put("a", bytes(0, 1, 2, 3, 4), { type: "text/plain" });
      const part = async (start: number, end: number) => (await files.get("a", { range: { start, end } }))?.bytes;
      assert.deepEqual([await part(1, 3), await part(3, 9), await part(7, 9), await part(2, 2)], [bytes(1, 2), bytes(3, 4), bytes(), bytes()], "the parts of a file");
      assert.equal((await files.get("a", { range: { start: 0, end: 1 } }))?.info.size, 5, "the size of the full file");
    },
    (files) => files.get("a", { range: { start: 0, end: 1 } }),
  ),
  "file-list": fileProof(
    "file-list",
    async (store) => {
      const files = store.bucket("papers");
      for (const name of ["b", "a/2", "a/10", "A"]) await files.put(name, bytes(1), { type: "text/plain" });
      const names = async (page?: Parameters<Bucket["list"]>[0]) => (await files.list(page)).map(({ name }) => name);
      assert.deepEqual([await names(), await names({ prefix: "a/" }), await names({ after: "a/10", limit: 1 })], [["A", "a/10", "a/2", "b"], ["a/10", "a/2"], ["a/2"]], "the names of the files, of a prefix, and of a page");
    },
    (files) => files.list(),
  ),
  "file-versions": fileProof(
    "file-versions",
    async (store) => {
      const files = store.bucket("history");
      const infos = [];
      for (const n of [1, 2, 3]) infos.push(await files.put("a", bytes(n), { type: "text/plain" }));
      const [first, second, third] = infos;
      assert.deepEqual(await files.versions("a"), [third, second], "the last two versions, the last one first");
      assert.deepEqual((await files.get("a", { version: second!.version }))?.bytes, bytes(2), "the bytes of an old version");
      assert.equal(await files.get("a", { version: first!.version }), undefined, "a version that the container does not keep");
      assert.deepEqual((await files.get("a"))?.bytes, bytes(3), "the bytes of the last version");
      assert.deepEqual(await files.versions("missing"), [], "the versions of a missing file");
    },
    (files) => files.versions("a"),
  ),
  "file-expiry": fileProof(
    "file-expiry",
    async (store, pass) => {
      const [files, drafts] = [store.bucket("papers"), store.bucket("drafts")];
      const there = async () => [await files.get("short"), await files.get("long"), await drafts.get("a")].map((file) => file !== undefined);
      await files.put("short", bytes(1), { type: "text/plain", seconds: 1 });
      await files.put("long", bytes(1), { type: "text/plain" });
      await drafts.put("a", bytes(1), { type: "text/plain" });
      assert.deepEqual(await there(), [true, true, true], "the files before the end of the time");
      await pass(AFTER);
      assert.deepEqual(await there(), [false, true, false], "the files after the end of the time");
    },
    (files) => files.put("a", bytes(1), { type: "text/plain", seconds: 1 }),
  ),
};
