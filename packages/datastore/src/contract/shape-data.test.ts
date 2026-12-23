/** The tests of the keys and the files of an open datastore: the checks that the core does before a call to the store. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { ok } from "@mark1russell7/optional";
import { describe, expect, it } from "vitest";
import type { Catalog, ContainerRecord } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { permitsType } from "./bucket.js";
import { builtOn, CAPABILITY_IDS, DatastoreClosedError, isDatastoreRefusal, openDatastore, PAGE_LIMIT, type StoreAdapter } from "./index.js";

const png = { type: "image/png" };
const bytes = new Uint8Array(1);

/** This function opens the containers of the proofs. The change of the test is the next catalog. */
const open = (catalog: Catalog = SHAPES_CATALOG, adapter: StoreAdapter = memoryAdapter()) => openDatastore({ catalog, adapter, changes: { apply: (_catalog, [next]: readonly Catalog[]) => ok(next!), problemText: String } });
/** This function gives an adapter whose keys and files fail the test at each call. */
const noCalls = (): StoreAdapter => {
  const none = new Proxy({}, { get: (_target, name) => () => expect.unreachable(`a call of ${String(name)}`) });
  return { ...memoryAdapter(), keySpace: () => none as never, bucket: () => none as never };
};
const withContainers = (edit: (containers: readonly ContainerRecord[]) => readonly ContainerRecord[]): Catalog => ({ ...SHAPES_CATALOG, containers: edit(SHAPES_CATALOG.containers!) });
const idOf = (name: string): string => SHAPES_CATALOG.containers!.find((record) => record.name === name)!.id;

describe("the containers of an open datastore", () => {
  it("are found by the id and by the name, and only in their own shape", async () => {
    const store = open();
    await store.keySpace("cache").set("a", 1);
    expect((await store.keySpace(idOf("cache")).get("a"))?.value).toBe(1);
    for (const call of [() => store.keySpace("photos"), () => store.bucket("cache"), () => store.keySpace("s-cache"), () => open(CONTRACT_CATALOG).keySpace("cache")]) expect(call).toThrow(expect.objectContaining({ code: "NO_TABLE" }));
  });

  it("need an id when two namespaces have a container with the same name", async () => {
    const namespaces = [{ id: "nsp-0000000001", name: "second", stored: "second" }];
    const catalog = { ...withContainers((all) => [...all, { ...all[0]!, id: "ctr-second0000", namespace: namespaces[0]!.id, stored: "second-cache" }]), namespaces };
    const store = open(catalog);
    expect(() => store.keySpace("cache")).toThrow(expect.objectContaining({ code: "NO_TABLE", message: expect.stringContaining("two live containers") }));
    await store.keySpace("ctr-second0000").set("a", 1);
    expect(await store.keySpace(idOf("cache")).get("a")).toBeUndefined();
  });

  it("refuse each call after a drop and after the close, also through an old object", async () => {
    const store = open();
    const [keys, files] = [store.keySpace("cache"), store.bucket("papers")];
    const calls = [() => keys.get("a"), () => keys.set("a", 1), () => keys.add("a", 1), () => keys.delete("a"), () => keys.keys(), () => keys.entries(), () => keys.observe(() => undefined), () => files.get("a"), () => files.stream("a"), () => files.put("a", bytes, png), () => files.delete("a"), () => files.restore("a"), () => files.list(), () => files.versions("a"), () => files.observe(() => undefined), () => files.sweep()];
    await store.change([withContainers((all) => all.map((record) => (["cache", "papers"].includes(record.name) ? { ...record, dropped: true } : record)))]);
    for (const call of calls) expect(await rejects(call, "a call after the drop")).toMatchObject({ code: "NO_TABLE" });
    await store.close();
    for (const call of calls) expect(await rejects(call, "a call after the close")).toBeInstanceOf(DatastoreClosedError);
    expect(() => store.keySpace("other")).toThrow(DatastoreClosedError);
  });

  it("use the current settings after a change of the catalog", async () => {
    const store = open();
    const keys = store.keySpace("cache");
    await keys.set("b", "text");
    await store.change([withContainers((all) => all.map((record) => (record.name === "cache" ? { ...record, valueType: { type: "number" as const } } : record)))]);
    expect(await rejects(() => keys.set("b", "text"), "a text in a container of numbers")).toMatchObject({ code: "BAD_ROWS" });
  });
});

describe("a container of a shape that the store does not have", () => {
  it.each([["document", "document-value"], ["graph", "graph-value"], ["event", "event-rows"], ["time", "time-rows"], ["graphql", "type-rows"]] as const)("of the shape %s is refused in a change with the line %s of the store, and nothing changes", async (shape, capability) => {
    const adapter = memoryAdapter();
    const line = { level: "none", how: "The store has no such container.", evidence: "contract" } as const;
    const none = Object.fromEntries(CAPABILITY_IDS.filter((id) => builtOn(id).includes(capability)).map((id) => [id, line]));
    const store = open(SHAPES_CATALOG, { ...adapter, capabilities: { ...adapter.capabilities, ...none } });
    const next = withContainers((all) => [...all, { id: "ctr-new0000000", name: "new", title: "New", stored: "new", shape }]);
    expect(await rejects(() => store.change([next]), "the change")).toMatchObject({ code: "NO_CAPABILITY", capability });
    expect(store.catalog).toBe(SHAPES_CATALOG);
  });
});

describe("the checks of the core", () => {
  const store = open(SHAPES_CATALOG, noCalls());
  const [cache, counts] = [store.keySpace("cache"), store.keySpace("counts")];
  const [papers, photos] = [store.bucket("papers"), store.bucket("photos")];

  it.each<[string, () => Promise<unknown>, string]>([
    ["an empty key", () => cache.set("", 1), "the key is empty"],
    ["a missing value", () => cache.set("a", undefined), "the value is missing"],
    ["a key with a wrong form", () => counts.set("a", 1), "the key does not follow the pattern of its container"],
    ["a value of a wrong type", () => counts.set("n:a", "secret"), "the value is not of the type of its container"],
    ["a sum with no number", () => cache.add("a", Number.NaN), "the value is not a number"],
    ["a time of 0", () => cache.set("a", 1, { seconds: 0 }), "the time in seconds is not a number that is more than 0"],
    ["a time with no end", () => papers.put("a", bytes, { ...png, seconds: Number.POSITIVE_INFINITY }), "the time in seconds is not a number that is more than 0"],
    ["a key with a half of a character", () => cache.set("a\ud83d", 1), "the name has a half of a character"],
    ["a file with a half of a character", () => papers.delete("\udf31"), "the name has a half of a character"],
    ["a grace time of 0", () => papers.delete("a", { graceSeconds: 0 }), "the time in seconds is not a number that is more than 0"],
    ["a file with no name", () => papers.put("", bytes, png), "the name of the file is empty"],
    ["a file of a wrong type", () => photos.put("a", bytes, { type: "text/plain" }), "the container does not permit the type of the file"],
    ["a file that is too large", () => photos.put("a", new Uint8Array(9), png), "the file has more than 8 bytes"],
  ])("refuse %s before a call to the store, with no value in the message", async (_name, call, problem) => {
    const error = (await rejects(call, "the call")) as unknown as { problems: readonly unknown[]; message: string };
    expect(error).toMatchObject({ code: "BAD_ROWS", problems: [{ capability: "values", problem }] });
    expect(error.message).not.toContain("secret");
  });

  it("refuse a page and a range with wrong numbers", async () => {
    for (const limit of [0, -1, 1.5, PAGE_LIMIT + 1]) for (const call of [() => cache.keys({ limit }), () => papers.list({ limit })]) expect(await rejects(call, `the limit ${limit}`)).toBeInstanceOf(RangeError);
    for (const range of [{ start: -1, end: 1 }, { start: 2, end: 1 }, { start: 0.5, end: 1 }, { start: 0, end: 1.5 }]) expect(await rejects(() => papers.get("a", { range }), `the range ${JSON.stringify(range)}`)).toBeInstanceOf(RangeError);
  });
});

describe("a stream of a file", () => {
  it("is one chunk in a store with no parts of files, and it needs a good size of a chunk", async () => {
    const adapter = memoryAdapter();
    const line = { level: "none", how: "The store gives a full file.", evidence: "contract" } as const;
    const files = open(SHAPES_CATALOG, { ...adapter, capabilities: { ...adapter.capabilities, "file-range": line } }).bucket("papers");
    await files.put("a", Uint8Array.of(1, 2, 3), png);
    const chunks: Uint8Array[] = [];
    for await (const chunk of (await files.stream("a", { chunkBytes: 1 }))!.chunks) chunks.push(chunk);
    expect(chunks).toEqual([Uint8Array.of(1, 2, 3)]);
    for (const chunkBytes of [0, 1.5]) expect(await rejects(() => files.stream("a", { chunkBytes }), "the stream")).toBeInstanceOf(RangeError);
  });

  it("fails when the file goes before its end", async () => {
    const files = open().bucket("papers");
    await files.put("a", Uint8Array.of(1, 2, 3), png);
    const { chunks } = (await files.stream("a", { chunkBytes: 1 }))!;
    await files.delete("a");
    const read = async () => {
      for await (const _chunk of chunks);
    };
    expect(await rejects(read, "the stream")).toMatchObject({ code: "VERSION_CONFLICT", conflicts: [{ id: "a", found: false }] });
  });
});

describe("a store that is open for reads only", () => {
  it("refuses each write with the reason before a call to the store, and does each read", async () => {
    const adapter = memoryAdapter();
    const first = open(SHAPES_CATALOG, adapter);
    await first.keySpace("cache").set("a", 1);
    await first.collection("people").set("p1", { id: "p1", values: { s_name: "Ada" } });
    const calls = noCalls();
    const store = open(SHAPES_CATALOG, { ...adapter, readOnly: "A different team owns the store.", write: () => expect.unreachable("a write") });
    const closed = open(SHAPES_CATALOG, { ...calls, readOnly: "A different team owns the store." });
    expect(store.readOnly).toBe("A different team owns the store.");
    expect((await store.keySpace("cache").get("a"))?.value).toBe(1);
    expect(await store.collection("people").size()).toBe(1);
    const writes = [
      () => closed.keySpace("cache").set("a", 2),
      () => closed.keySpace("cache").delete("a"),
      () => closed.keySpace("cache").add("a", 2),
      () => closed.bucket("papers").put("a", bytes, png),
      () => closed.bucket("papers").delete("a"),
      () => closed.bucket("papers").restore("a"),
      () => closed.bucket("papers").sweep(),
      () => store.collection("people").delete("p1"),
      () => store.transact("one-record", [{ container: "people", type: "delete", id: "p1" }]),
      () => store.transact("one-record", [{ container: "cache", type: "delete", id: "a" }]),
      () => store.change([SHAPES_CATALOG]),
    ];
    for (const write of writes) {
      const error = await rejects(write, "a write");
      expect(error).toMatchObject({ code: "READ_ONLY", message: "The store is open for reads only. A different team owns the store." });
      expect(isDatastoreRefusal(error)).toBe(true);
    }
  });
});

describe("the types of a file", () => {
  it.each<[readonly string[], string, boolean]>([
    [["image/png"], "image/png", true],
    [["image/png"], "IMAGE/PNG", true],
    [["image/*"], "image/webp", true],
    [["*/*"], "text/plain", true],
    [["image/*"], "imagery/png", false],
    [["image/png"], "image/webp", false],
    [[], "image/png", false],
  ])("%j and %s: %s", (types, type, permitted) => {
    expect(permitsType(types, type)).toBe(permitted);
  });
});
