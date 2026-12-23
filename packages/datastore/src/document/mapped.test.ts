/** The documents of a container in a store with tables: the calls, the conflicts, the writes of a different program, and the queries. */

import { mulberry32 } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import { CORE_ROWS } from "../contract/capabilities.js";
import { openDatastore, type Datastore } from "../contract/datastore.js";
import { memoryAdapter } from "../memory/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { DOCS, documentCatalog, fieldRecord, NESTED } from "../../test/documents.js";
import { mappedDocuments, type MappedDocuments } from "./mapped.js";
import { documentMapping, MAPPING_CASES, withMappedTables, type DocumentMapping, type MappingChoice } from "./mapping.js";

const CATALOG = documentCatalog({ ...NESTED, fields: [...NESTED.fields, fieldRecord("parts", { type: "array", items: { type: "string" } }, { parent: "fld-lines00000" })] });

function mappingOf(catalog = CATALOG, choices: Readonly<Record<string, MappingChoice>> = {}): DocumentMapping {
  const answer = documentMapping(catalog, DOCS, choices);
  if (!answer.ok) throw new Error(answer.problems.join(". "));
  return answer.mapping;
}

const STORES = [["memory", () => memoryAdapter()], ["SQLite", (catalog: typeof CATALOG) => sqliteAdapter({ catalog })]] as const;

/** This function opens a store with the tables of a mapping. */
function opened(create: (typeof STORES)[number][1], choices: Readonly<Record<string, MappingChoice>> = {}): { store: Datastore; mapping: DocumentMapping; docs: MappedDocuments } {
  const mapping = mappingOf(CATALOG, choices);
  const catalog = withMappedTables(CATALOG, mapping);
  const store = openDatastore({ catalog, adapter: create(catalog) });
  return { store, mapping, docs: mappedDocuments(store, mapping) };
}

const FULL = { title: "one", buyer: { mail: "a@x", active: true }, lines: [{ sku: "s", n: 2, parts: ["p", "q"] }, {}, { sku: "t", parts: [] }], tags: ["b", "a", "b"], free: [1, "x"] };
/** The document with a value of its own for the key. */
const fullOf = (id: string) => ({ ...FULL, title: id, buyer: { mail: id, active: true } });
const TAGS = { format: "document-query/1", lists: [{ path: "doc.tags", as: "tag" }], order: [{ column: "doc._id" }, { column: "tag._place" }], select: [{ column: "doc._id", as: "id" }, { column: "tag._value", as: "tag" }] };
const rowsOf = async (docs: MappedDocuments, query: object) => {
  const answer = await docs.query(query);
  return answer.ok ? answer.rows.map((row) => Object.values(row)) : answer;
};

describe.each(STORES)("the documents in the tables of %s", (_name, create) => {
  it("give each document again, and a new write removes the rows that it does not have", async () => {
    const { store, mapping, docs } = opened(create);
    await docs.set("a", FULL);
    expect(await docs.get("a")).toEqual({ id: "a", value: FULL, version: expect.any(String) });
    const next = { title: "two", lines: [{ sku: "u", parts: ["r"] }], tags: ["c"] };
    await docs.set("a", next);
    expect((await docs.get("a"))!.value).toEqual(next);
    expect(await Promise.all(mapping.tables.map(({ id }) => store.collection(id).size()))).toEqual([1, 1, 1, 1]);
    expect(await docs.get("b")).toBeUndefined();
  });

  it("delete the rows of the lists with the document", async () => {
    const { store, mapping, docs } = opened(create);
    await docs.set("a", FULL);
    expect(await docs.delete("a")).toBe(true);
    expect(await docs.delete("a")).toBe(false);
    expect(await Promise.all(mapping.tables.map(({ id }) => store.collection(id).size()))).toEqual([0, 0, 0, 0]);
  });

  it("give the documents page by page, in the order of the ids", async () => {
    const { docs } = opened(create);
    expect(await docs.list()).toEqual([]);
    for (const id of ["c", "a", "b"]) await docs.set(id, fullOf(id));
    const first = await docs.list({ limit: 2 });
    expect(first.map(({ id, value }) => [id, value["title"], value["tags"]])).toEqual([["a", "a", FULL.tags], ["b", "b", FULL.tags]]);
    expect((await docs.list({ limit: 2, after: "b" })).map(({ id }) => id)).toEqual(["c"]);
  });

  it("refuse a write over a newer document, and the conflict has the document", async () => {
    const { docs } = opened(create);
    await docs.set("a", FULL, { expectedVersion: null });
    const { version } = (await docs.get("a"))!;
    // Only a list changes, and the version changes too.
    await docs.set("a", { ...FULL, tags: ["z"] }, { expectedVersion: version });
    const now = (await docs.get("a"))!;
    expect(now.version).not.toBe(version);
    await expect(docs.set("a", FULL, { expectedVersion: version })).rejects.toMatchObject({ code: "VERSION_CONFLICT", conflicts: [{ id: "a", expected: version, found: true, value: now }] });
    await expect(docs.set("a", FULL, { expectedVersion: null })).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    await expect(docs.set("b", { title: "b" }, { expectedVersion: "none" })).rejects.toMatchObject({ code: "VERSION_CONFLICT", conflicts: [{ id: "b", found: false }] });
    expect((await docs.get("a"))!.value).toEqual({ ...FULL, tags: ["z"] });
  });

  it("refuse a document that breaks a rule, and write nothing", async () => {
    const { docs } = opened(create);
    await expect(docs.set("a", { title: 5 })).rejects.toMatchObject({ code: "BAD_ROWS", problems: [expect.objectContaining({ table: DOCS, row: "a" })] });
    await expect(docs.set("", FULL)).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect(await docs.list()).toEqual([]);
  });

  it("hold the key of the container", async () => {
    const { docs } = opened(create);
    await docs.set("a", FULL);
    await expect(docs.set("b", FULL)).rejects.toMatchObject({ code: "BAD_ROWS" });
    expect((await docs.list()).map(({ id }) => id)).toEqual(["a"]);
  });

  it("answer a query from the tables, and from the documents when a JSON cell keeps the list", async () => {
    const answers = await Promise.all(
      [{}, { "fld-tags000000": "json" } as const].map(async (choices) => {
        const { docs } = opened(create, choices);
        await docs.set("b", { title: "b", tags: ["x"] });
        await docs.set("a", FULL);
        return rowsOf(docs, TAGS);
      }),
    );
    expect(answers[0]).toEqual([["a", "b"], ["a", "a"], ["a", "b"], ["b", "x"]]);
    expect(answers[1]).toEqual(answers[0]);
  });

  it("give the problems of a bad query", async () => {
    const { docs } = opened(create);
    expect(await docs.query({ ...TAGS, select: [{ column: "doc.none" }] })).toMatchObject({ ok: false, problems: [{ problem: `"doc.none" is not a live field of the container.` }] });
  });
});

/** This function gives a store that does some work before one call of a method. The work is the write of a different program. */
function between(store: Datastore, method: "query" | "write", work: () => Promise<void>, times = 1): Datastore {
  let left = times;
  return new Proxy(store, {
    get: (target, name) => {
      const value: unknown = Reflect.get(target, name);
      if (name !== method) return value;
      return async (...args: unknown[]) => {
        if (left > 0) {
          left -= 1;
          await work();
        }
        return (value as (...all: unknown[]) => unknown)(...args);
      };
    },
  });
}

describe("a write of a different program in the middle of a call", () => {
  const other = { title: "other", tags: ["o"], lines: [{ sku: "o" }] };

  it("starts a read again", async () => {
    const { store, mapping, docs } = opened(STORES[0][1]);
    await docs.set("a", FULL);
    const slow = mappedDocuments(between(store, "query", () => docs.set("a", other)), mapping);
    expect((await slow.get("a"))!.value).toEqual(other);
  });

  it("starts the read of one document of a page again, and leaves out a document that is gone", async () => {
    const { store, mapping, docs } = opened(STORES[0][1]);
    for (const id of ["a", "b", "c"]) await docs.set(id, fullOf(id));
    const slow = mappedDocuments(between(store, "query", async () => {
      await docs.set("a", other);
      await docs.delete("b");
    }), mapping);
    expect((await slow.list()).map(({ id, value }) => [id, value["title"]])).toEqual([["a", "other"], ["c", "c"]]);
  });

  it("starts a write with no expected version again, so no old row stays", async () => {
    const { store, mapping, docs } = opened(STORES[0][1]);
    await docs.set("a", { title: "short" });
    const slow = mappedDocuments(between(store, "write", () => docs.set("a", FULL)), mapping);
    await slow.set("a", other);
    expect((await docs.get("a"))!.value).toEqual(other);
  });

  it("gives the conflict after five tries", async () => {
    const { store, mapping, docs } = opened(STORES[0][1]);
    let count = 0;
    const slow = mappedDocuments(between(store, "write", () => docs.set("a", { title: String(count++) }), 9), mapping);
    await expect(slow.set("a", other)).rejects.toMatchObject({ code: "VERSION_CONFLICT" });
    expect(count).toBe(5);
  });

  it("does not hide a different error of the store", async () => {
    const { store, mapping, docs } = opened(STORES[0][1]);
    await docs.set("a", FULL);
    const failing = (method: "query" | "write") => mappedDocuments(between(store, method, () => Promise.reject(new Error("no answer")), 9), mapping);
    await expect(failing("query").get("a")).rejects.toThrow("no answer");
    await expect(failing("query").list()).rejects.toThrow("no answer");
    await expect(failing("write").set("a", other)).rejects.toThrow("no answer");
    await expect(failing("write").set("a", other, { expectedVersion: null })).rejects.toThrow("no answer");
  });

  it("tells a fault of the rows that a new read does not repair", async () => {
    const { store, mapping, docs } = opened(STORES[0][1]);
    await docs.set("a", FULL);
    await store.write([{ type: "delete", table: mapping.tables.find(({ name }) => name === "docs-rows-tags")!.id, id: "1:a" }]);
    await expect(docs.get("a")).rejects.toMatchObject({ code: "BAD_MAPPED_ROWS" });
    await expect(docs.list()).rejects.toMatchObject({ code: "BAD_MAPPED_ROWS" });
  });
});

describe("mappedDocuments", () => {
  it("refuses a container with a limit of the time, and a store with no such container", () => {
    const limited = documentCatalog(NESTED, { timeLimit: { seconds: 5 } });
    const mapping = mappingOf(limited);
    const catalog = withMappedTables(limited, mapping);
    expect(() => mappedDocuments(openDatastore({ catalog, adapter: memoryAdapter() }), mapping)).toThrow(MAPPING_CASES.end);
    const own = mappingOf();
    const { containers: _containers, fields: _fields, indexes: _indexes, keys: _keys, ...rest } = withMappedTables(CATALOG, own);
    expect(() => mappedDocuments(openDatastore({ catalog: rest, adapter: memoryAdapter() }), own)).toThrow("no live container of documents");
  });

  it("removes only the version that the caller expects, and the conflict has the document", async () => {
    const { docs } = opened(STORES[0][1]);
    await docs.set("a", FULL);
    const old = (await docs.get("a"))!.version;
    await docs.set("a", { ...FULL, tags: [] });
    for (const expectedVersion of [old, null]) await expect(docs.delete("a", { expectedVersion })).rejects.toMatchObject({ code: "VERSION_CONFLICT", conflicts: [{ id: "a", found: true, value: { id: "a", value: { ...FULL, tags: [] } } }] });
    expect(await docs.delete("a", { expectedVersion: (await docs.get("a"))!.version })).toBe(true);
    expect(await docs.get("a")).toBeUndefined();
  });

  it("uses the hash of the document as its version in a store with no versions", async () => {
    const mapping = mappingOf();
    const catalog = withMappedTables(CATALOG, mapping);
    const { versionOf: _versionOf, capabilities, ...adapter } = memoryAdapter();
    const store = openDatastore({ catalog, adapter: { ...adapter, capabilities: { ...capabilities, version: { level: "none", how: "The store has none.", evidence: "contract" } } } });
    const docs = mappedDocuments(store, mapping);
    await docs.set("a", FULL);
    await docs.set("a", { ...FULL, tags: [] });
    const [first] = await docs.list();
    expect(first).toEqual({ id: "a", value: { ...FULL, tags: [] }, version: expect.stringMatching(/^[0-9a-f]{64}$/) });
    await expect(docs.set("a", FULL, { expectedVersion: first!.version })).rejects.toMatchObject({ code: "NO_CAPABILITY" });
  });

  it("stops a query and a read of more rows than the core reads", async () => {
    const { docs } = opened(STORES[0][1], { "fld-title00000": "json" });
    const tags = Array.from({ length: CORE_ROWS }, () => "x");
    await docs.set("a", { title: "a", tags });
    expect(await docs.query({ format: "document-query/1", select: [{ column: "doc.title" }] })).toEqual({ ok: false, problems: [{ path: "", problem: `the core reads ${CORE_ROWS} rows at most, and the tables of the documents have more` }], stopped: "rows" });
    await docs.set("b", { title: "b", tags: ["y"] });
    await expect(docs.get("a")).rejects.toMatchObject({ code: "TOO_MANY_ROWS" });
  });

  it("gives random documents again after random writes", async () => {
    const { docs } = opened(STORES[1][1]);
    const random = mulberry32(1222);
    const draw = (count: number) => Math.floor(random() * count);
    const expected = new Map<string, Record<string, unknown>>();
    for (let step = 0; step < 150; step += 1) {
      const id = `d${draw(6)}`;
      if (random() < 0.2) {
        expect(await docs.delete(id)).toBe(expected.delete(id));
        continue;
      }
      const value = { title: `t${draw(9)}`, tags: Array.from({ length: draw(4) }, () => `g${draw(3)}`), lines: Array.from({ length: draw(4) }, () => ({ n: draw(5), parts: Array.from({ length: draw(3) }, () => `p${draw(3)}`) })) };
      expected.set(id, value);
      await docs.set(id, value);
    }
    expect((await docs.list()).map(({ id, value }) => [id, value])).toEqual([...expected].sort(([a], [b]) => (a < b ? -1 : 1)));
  });
});
