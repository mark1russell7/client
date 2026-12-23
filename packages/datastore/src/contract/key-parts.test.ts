/** The tests of the named parts of a key, and of a query that reads a container of keys as a table. */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import type { Catalog, ContainerRecord } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { CORE_ROWS, openDatastore, type NamedKeyEntry, type StoreAdapter, type StoreKeySpace } from "./index.js";
import { keyColumns, keyParts, partNames } from "./key-parts.js";

const container = (name: string, more: Partial<ContainerRecord> = {}): ContainerRecord => ({ id: `ctr-${name.padEnd(10, "0")}`, shape: "key", name, title: name, stored: name, ...more });
const visits = container("visits", { keyPattern: "^(?<day>[^:]+):(?<person>[^:]+)(:(?<note>.+))?$", valueType: { type: "integer" } });
const catalog: Catalog = { ...CONTRACT_CATALOG, containers: [visits, container("plain"), container("people", { namespace: "nsp-0000000001" }), container("gone", { dropped: true })], namespaces: [{ id: "nsp-0000000001", name: "second", stored: "second" }] };
const open = (own: Catalog = catalog, adapter: StoreAdapter = memoryAdapter()) => openDatastore({ catalog: own, adapter });

describe("the parts of a key", () => {
  it("are the named groups of the pattern", () => {
    expect([partNames(visits.keyPattern), partNames("^a"), partNames(undefined)]).toEqual([["day", "person", "note"], [], []]);
    expect(keyParts(visits.keyPattern, "mon:ada")).toEqual({ day: "mon", person: "ada" });
    expect([keyParts(visits.keyPattern, "mon"), keyParts("^a", "a"), keyParts(undefined, "a")]).toEqual([{}, {}, {}]);
  });

  it("are text columns of a query, after the value with its type", () => {
    const typesOf = (more: Partial<ContainerRecord>) => keyColumns(container("one", more)).map(({ name, type }) => [name, type]);
    expect(typesOf(visits)).toEqual([["value", "number"], ["day", "text"], ["person", "text"], ["note", "text"]]);
    expect([{}, { valueType: { type: "string" } }, { valueType: { type: "boolean" } }, { valueType: { type: "object" } }, { valueType: { type: ["string", "null"] } }].map((more) => typesOf(more as Partial<ContainerRecord>)[0]![1])).toEqual(["json", "text", "yes-no", "json", "json"]);
    // The value of the key has the name `value`, and a part with this name has no column.
    expect(typesOf({ keyPattern: "^(?<value>.)$" })).toEqual([["value", "json"]]);
  });

  it("come with each entry of a page", async () => {
    const keys = open().keySpace("visits");
    await keys.set("mon:ada", 1);
    expect(await keys.entries()).toEqual([{ key: "mon:ada", value: 1, version: expect.any(String), parts: { day: "mon", person: "ada" } }]);
  });
});

describe("a query over a container of keys", () => {
  it("joins the parts of a key with the rows of a table", async () => {
    const store = open();
    for (const one of PEOPLE) await store.collection("people").set(one.id, one);
    for (const [key, count] of [["mon:p1", 1], ["tue:p1", 2], ["tue:p2", 4]] as const) await store.keySpace("visits").set(key, count);
    const query = {
      format: "query/1",
      from: { table: "people" },
      joins: [{ table: "visits", on: [{ left: "people.name", right: "visits.person" }] }],
    };
    expect(await store.query(query)).toMatchObject({ ok: true, rows: [] });
    const totals = { format: "query/1", from: { table: "visits" }, group: { by: ["visits.person"], totals: [{ as: "count", fn: "sum", column: "visits.value" }] }, order: [{ column: "count" }] };
    expect(await store.query(totals)).toMatchObject({ ok: true, rows: [{ "visits.person": "p1", "count": 3 }, { "visits.person": "p2", "count": 4 }] });
    expect(await store.explain(totals)).toMatchObject({ ok: true, steps: [{ step: "from", by: "core" }, { step: "group", by: "core" }, { step: "order", by: "core" }, { step: "select", by: "core" }] });
  });

  it("reads a table when a table and a container have one name, and no container of two with one name", async () => {
    const store = open({ ...catalog, containers: [...catalog.containers!, container("plain", { id: "ctr-second0000", namespace: "nsp-0000000001", stored: "second" })] });
    await store.keySpace("ctr-people0000").set("a", 1);
    expect(await store.query({ format: "query/1", from: { table: "people" } })).toMatchObject({ ok: true, rows: [] });
    for (const table of ["plain", "gone"]) expect(await store.query({ format: "query/1", from: { table } })).toMatchObject({ ok: false });
  });

  it("is refused for a store with no list of keys, with the reason, and needs no other read capability", async () => {
    const adapter = memoryAdapter();
    const none = { level: "none", how: "The store has no list.", evidence: "contract" } as const;
    const query = { format: "query/1", from: { table: "visits" }, where: { "visits.day": "mon" }, limit: 1 };
    const error = await rejects(() => open(catalog, { ...adapter, capabilities: { ...adapter.capabilities, "key-scan": none } }).query(query), "the query");
    expect(error).toMatchObject({ code: "NO_CAPABILITY", capability: "key-scan", message: expect.stringContaining("The store has no list.") });
    expect(await open(catalog, { ...adapter, capabilities: { ...adapter.capabilities, filter: none, totals: none, link: none } }).query(query)).toEqual(expect.objectContaining({ ok: true, rows: [] }));
  });

  it("reads the keys page by page, and stops above the limit of the core", async () => {
    const pages: number[] = [];
    const adapterOf = (count: number): StoreAdapter => {
      const all = Array.from({ length: count }, (_none, n): NamedKeyEntry => ({ key: String(n).padStart(6, "0"), value: n, version: "1" }));
      const entries: NonNullable<StoreKeySpace["entries"]> = async ({ after, limit }) => {
        pages.push(limit);
        const start = after === undefined ? 0 : Number(after) + 1;
        return all.slice(start, start + limit);
      };
      return { ...memoryAdapter(), keySpace: () => ({ entries }) as unknown as StoreKeySpace };
    };
    const count = { format: "query/1", from: { table: "plain" }, group: { totals: [{ as: "rows", fn: "count" }] } };
    expect(await open(catalog, adapterOf(2_500)).query(count)).toMatchObject({ ok: true, rows: [{ rows: 2_500 }] });
    expect(pages).toEqual([1_000, 1_000, 1_000]);
    expect(await open(catalog, adapterOf(CORE_ROWS)).query(count)).toMatchObject({ ok: true, rows: [{ rows: CORE_ROWS }] });
    expect(await open(catalog, adapterOf(CORE_ROWS + 5)).query(count)).toMatchObject({ ok: false, stopped: "rows" });
    expect(pages.at(-1)).toBe(1);
  });
});
