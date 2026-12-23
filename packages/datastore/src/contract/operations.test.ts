/**
 * The tests of the one set of operations. One program writes, patches, lists and deletes records of each shape, and it
 * does not read the shape. A transaction with a level that the store does not have is refused before the first write.
 */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { SOURCES_CATALOG } from "../testing/source-proofs.js";
import { openDatastore, type CapabilityId, type CapabilityList, type ContainerData, type DataRecord, type DataWrite, type StoreAdapter } from "./index.js";

const CATALOG: Catalog = { ...SHAPES_CATALOG, containers: [...SHAPES_CATALOG.containers!, { id: "ctr-letters000", shape: "document", name: "letters", title: "Letters", stored: "letters" }] };
const open = (adapter: StoreAdapter = memoryAdapter(), catalog: Catalog = CATALOG) => openDatastore({ catalog, adapter });

/** This function gives an adapter with the level `none` for some lines. */
const without = (...ids: readonly CapabilityId[]): StoreAdapter => {
  const adapter = memoryAdapter();
  const lines = Object.entries(adapter.capabilities).filter(([id]) => ids.includes(id as CapabilityId) || (ids.includes("commit") && id.startsWith("define-") && id !== "define-relation"));
  const none = lines.map(([id]) => [id, { level: "none", how: `The store has no ${id}.`, evidence: "contract" }]);
  return { ...adapter, capabilities: { ...adapter.capabilities, ...(Object.fromEntries(none) as Partial<CapabilityList>) } };
};

const bytes = (...list: readonly number[]): Uint8Array => Uint8Array.from(list);

/** The values of the program for each shape: the first value, a patch, the value after it, and the value in a list. */
interface Values {
  readonly first: unknown;
  readonly fields: Readonly<Record<string, unknown>>;
  readonly next: unknown;
  readonly listed: unknown;
}

const CASES: readonly (readonly [container: string, shape: ContainerData["shape"], values: Values])[] = [
  ["people", "table", { first: { s_name: "Ada", s_age: 36 }, fields: { s_age: 37 }, next: { s_name: "Ada", s_age: 37 }, listed: { s_name: "Ada", s_age: 37 } }],
  ["cache", "key", { first: { name: "Ada", age: 36 }, fields: { age: 37 }, next: { name: "Ada", age: 37 }, listed: { name: "Ada", age: 37 } }],
  ["letters", "document", { first: { title: "Ada", more: { pages: 1 } }, fields: { more: { pages: 2 } }, next: { title: "Ada", more: { pages: 2 } }, listed: { title: "Ada", more: { pages: 2 } } }],
  ["papers", "file", { first: { type: "text/plain", bytes: bytes(1) }, fields: { bytes: bytes(1, 2) }, next: { type: "text/plain", bytes: bytes(1, 2) }, listed: { name: "a:1", type: "text/plain", size: 2, version: expect.any(String), time: expect.any(String) } }],
];

/** The one program. It gets the operations of a container, and it does not read the shape. */
async function program(data: ContainerData, { first, fields }: Values): Promise<Record<string, unknown>> {
  const valueOf = (record: DataRecord | undefined): unknown => record?.value;
  const ids = (records: readonly DataRecord[]): string[] => records.map(({ id }) => id);
  await data.write("a:1", first);
  const written = valueOf(await data.get("a:1"));
  const patched = valueOf(await data.patch("a:1", fields));
  const many = await data.writeMany(["b:1", "a:2", "a:10"].map((id) => ({ id, value: first })));
  const listed = (await data.list({ prefix: "a:1", limit: 1 }))[0]?.value;
  const [all, page] = [ids(await data.list()), ids(await data.list({ prefix: "a:", after: "a:1", limit: 1 }))];
  const streamed: string[] = [];
  for await (const { id } of data.stream({ prefix: "a:" })) streamed.push(id);
  return { written, patched, many, listed, all, page, streamed, missing: [await data.get("no"), await data.patch("no", fields)], deleted: [await data.delete("a:1"), await data.delete("a:1"), await data.get("a:1")] };
}

describe("the rows of a system of others", () => {
  it("are read by the one set of operations, and each write is refused before the first one", async () => {
    const own = memoryAdapter();
    const adapter: StoreAdapter = { ...own, capabilities: { ...own.capabilities, "event-rows": { level: "store", how: "The store has the log.", evidence: "contract" } } };
    await adapter.write([{ type: "set", collection: "ctr-log0000000/order.paid", id: "e1", row: { id: "e1", values: { s_method: "card" } } }]);
    const store = open(adapter, SOURCES_CATALOG);
    const events = store.data("order-paid");
    expect(events.shape).toBe("table");
    expect(await events.get("e1")).toMatchObject({ id: "e1", value: { s_method: "card" } });
    for (const write of [() => events.write("e2", {}), () => events.patch("e1", { s_method: "cash" }), () => events.delete("e1"), () => store.transact("commit", [{ container: "people", type: "set", id: "p1", value: {} }, { container: "order-paid", type: "delete", id: "e1" }])]) {
      expect(await rejects(write, "a write")).toMatchObject({ code: "READ_ONLY" });
    }
    expect([await store.collection("people").size(), (await events.list()).map(({ id }) => id)]).toEqual([0, ["e1"]]);
  });
});

describe("one program on a container of each shape", () => {
  it.each(CASES)("writes, patches, lists and deletes the records of %s, a container of the shape %s", async (container, shape, values) => {
    const data = open().data(container);
    expect(data.shape).toBe(shape);
    expect(await program(data, values)).toEqual({
      written: values.first,
      patched: values.next,
      many: 3,
      listed: values.listed,
      all: ["a:1", "a:10", "a:2", "b:1"],
      page: ["a:10"],
      streamed: ["a:1", "a:10", "a:2"],
      missing: [undefined, undefined],
      deleted: [true, false, undefined],
    });
  });

  it.each(CASES)("refuses a write over a newer record of %s", async (container, _shape, { first, next }) => {
    const data = open().data(container);
    await data.write("a", first, { expectedVersion: null });
    const { version } = (await data.get("a"))!;
    await data.write("a", next, { expectedVersion: version! });
    for (const call of [() => data.write("a", first, { expectedVersion: version! }), () => data.delete("a", { expectedVersion: version! })]) expect(await rejects(call, "an old version")).toMatchObject({ code: "VERSION_CONFLICT" });
    expect((await data.get("a"))?.value).toEqual(next);
  });

  it.each(CASES)("patches a record of %s in a store with no versions", async (container, _shape, { first, fields, next }) => {
    const { versionOf: _versionOf, ...adapter } = without("version", "key-swap", "document-swap", "file-swap");
    const data = open(adapter).data(container);
    await data.write("a", first);
    expect((await data.patch("a", fields))?.value).toEqual(next);
  });

  it("refuses a value of a wrong form, with no value in the message", async () => {
    const store = open();
    await store.keySpace("cache").set("text", "secret");
    for (const call of [() => store.data("people").write("p1", "secret"), () => store.data("papers").write("a", { bytes: "secret" }), () => store.data("papers").write("a", "secret"), () => store.data("papers").write("a", { type: "text/plain", bytes: "secret" }), () => store.data("cache").patch("text", { a: 1 }), () => store.data("letters").write("a", "secret")]) {
      const error = await rejects(call, "a wrong value");
      expect(error).toMatchObject({ code: "BAD_ROWS" });
      expect(String(error)).not.toContain("secret");
    }
  });

  it("finds a container by its id and its name, and refuses a name that two of them have", () => {
    const store = open(memoryAdapter(), { ...SHAPES_CATALOG, namespaces: [{ id: "nsp-0000000001", name: "second", stored: "second" }], containers: [...SHAPES_CATALOG.containers!, { id: "ctr-people0000", shape: "key", name: "people", title: "People", stored: "people", namespace: "nsp-0000000001" }] });
    expect([store.data("tbl-people0000").shape, store.data("ctr-people0000").shape]).toEqual(["table", "key"]);
    expect(() => store.data("people")).toThrow(expect.objectContaining({ code: "NO_TABLE", message: expect.stringContaining("two live containers") }));
    expect(() => store.data("nothing")).toThrow(expect.objectContaining({ code: "NO_TABLE" }));
  });

  it("writes many rows in batches, and one by one in a store with no batch", async () => {
    const batches: number[] = [];
    const counted = (adapter: StoreAdapter): StoreAdapter => ({ ...adapter, write: (batch, options) => (batches.push(batch.length), adapter.write(batch, options)) });
    const rows = Array.from({ length: 501 }, (_none, n) => ({ id: `p${n}`, value: { s_title: "Team" } }));
    const source = async function* () {
      yield* rows;
    };
    expect(await open(counted(memoryAdapter())).data("teams").writeMany(source())).toBe(501);
    expect(await open(counted(without("one-container", "commit"))).data("teams").writeMany(rows.slice(0, 2))).toBe(2);
    expect(batches).toEqual([500, 1, 1, 1]);
  });
});

const set = (container: string, id: string, value: unknown = { s_title: "Team" }): DataWrite => ({ type: "set", container, id, value });

describe("a transaction", () => {
  it("does many operations of many tables as one step, and a patch reads a row that the transaction wrote before", async () => {
    const store = open();
    await store.data("teams").write("g1", { s_title: "Old" });
    const done = await store.transact("commit", [
      set("people", "p1", { s_name: "Ada", s_age: 1 }),
      { type: "patch", container: "people", id: "p1", fields: { s_age: 2 } },
      { type: "patch", container: "teams", id: "g1", fields: { s_title: "New" } },
      { type: "delete", container: "teams", id: "missing" },
    ]);
    expect(done).toEqual([true, true, true, false]);
    expect([(await store.data("people").get("p1"))?.value, (await store.data("teams").get("g1"))?.value]).toEqual([{ s_name: "Ada", s_age: 2 }, { s_title: "New" }]);
  });

  it("changes nothing when one operation has an old version", async () => {
    const store = open();
    const error = await rejects(() => store.transact("commit", [set("teams", "g1"), { ...set("people", "p1", { s_name: "Ada" }), expectedVersion: "old" }]), "the transaction");
    expect(error).toMatchObject({ code: "VERSION_CONFLICT" });
    expect(await store.data("teams").list()).toEqual([]);
  });

  it("refuses a patch of a row that is not there, also after a delete in the same transaction", async () => {
    const store = open();
    await store.data("teams").write("g1", {});
    const patch = { type: "patch", container: "teams", id: "g1", fields: { s_title: "New" } } as const;
    for (const writes of [[{ ...patch, id: "missing" }], [{ type: "delete", container: "teams", id: "g1" } as const, patch]]) expect(await rejects(() => store.transact("one-container", writes), "the patch")).toMatchObject({ code: "BAD_ROWS" });
    expect(await store.data("teams").get("g1")).toBeDefined();
    expect(await rejects(() => store.transact("one-record", [{ ...patch, container: "cache", id: "missing" }]), "the patch of a key")).toMatchObject({ code: "BAD_ROWS" });
  });

  it.each<[level: Parameters<ReturnType<typeof open>["transact"]>[0], adapter: () => StoreAdapter]>([
    ["one-record", () => without("one-record", "one-container", "commit")],
    ["one-container", () => without("one-container", "commit")],
    ["commit", () => without("commit")],
    ["snapshot", () => memoryAdapter()],
    ["serial", () => memoryAdapter()],
  ])("of the level %s is refused before the first write by a store that does not have it, with the reason", async (level, adapterOf) => {
    const adapter = adapterOf();
    const store = open({ ...adapter, write: () => expect.unreachable("a write") });
    const error = await rejects(() => store.transact(level, [set("teams", "g1")]), "the transaction");
    expect(error).toMatchObject({ code: "NO_CAPABILITY", capability: level, message: `The store cannot do this: ${level}. ${adapter.capabilities[level].how}` });
  });

  it("of keys and files has one operation, because each one is its own commit", async () => {
    const store = open();
    expect(await store.transact("one-record", [set("cache", "a", { n: 1 })])).toEqual([true]);
    expect(await store.transact("one-record", [{ type: "patch", container: "cache", id: "a", fields: { n: 2 } }])).toEqual([true]);
    expect((await store.data("cache").get("a"))?.value).toEqual({ n: 2 });
    expect([await store.transact("one-record", [{ type: "delete", container: "cache", id: "a" }]), await store.transact("one-record", [{ type: "delete", container: "cache", id: "a" }])]).toEqual([[true], [false]]);
    expect(await rejects(() => store.transact("one-record", [{ ...set("cache", "a", 1), expectedVersion: "old" }]), "an old version")).toMatchObject({ code: "VERSION_CONFLICT" });
    const both = await rejects(() => store.transact("commit", [set("teams", "g1"), set("cache", "a", 1)]), "a row and a key");
    expect(both).toMatchObject({ code: "NO_CAPABILITY", capability: "commit", message: "The store cannot do this: commit. Each write of a key is its own commit." });
    expect([await store.data("teams").list(), await store.data("cache").list()]).toEqual([[], []]);
  });

  it("of a document has one operation, and a larger level names the reason", async () => {
    const store = open();
    expect(await store.transact("one-record", [set("letters", "a", { title: "Old" })])).toEqual([true]);
    expect(await store.transact("one-record", [{ type: "patch", container: "letters", id: "a", fields: { title: "New" } }])).toEqual([true]);
    const refused = await rejects(() => store.transact("one-container", [set("letters", "a", {}), set("letters", "b", {})]), "two documents");
    expect(refused).toMatchObject({ code: "NO_CAPABILITY", capability: "one-container", message: "The store cannot do this: one-container. Each write of a document is its own commit." });
    expect((await store.data("letters").list()).map(({ id, value }) => [id, value])).toEqual([["a", { title: "New" }]]);
  });

  it("refuses a batch that is not of its level, and a level that is not in the list", async () => {
    const store = open();
    for (const call of [() => store.transact("one-record", [set("teams", "g1"), set("teams", "g2")]), () => store.transact("one-container", [set("teams", "g1"), set("people", "p1", { s_name: "Ada" })]), () => store.transact("all" as never, [])]) expect(await rejects(call, "the transaction")).toBeInstanceOf(RangeError);
    expect(await store.data("teams").list()).toEqual([]);
    expect(await store.transact("commit", [])).toEqual([]);
  });
});
