/** The tests of the frames of the answers of a store: pages, queries, failures, bytes, writes and tables. */

import fc from "fast-check";
import { encodeBase64 } from "@mark1russell7/text/base64";
import { seedOf } from "@mark1russell7/rigor-generators";
import { describe, expect, it } from "vitest";
import type { Catalog } from "../catalog/index.js";
import { containerTables } from "../contract/container-tables.js";
import { openDatastore } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { fullShapeCatalogs } from "../../test/shapes.js";
import { cappedQuery, changedFields, cutPage, entryFault, eventValue, failureCode, fileBytes, typeTables, writeEach, writtenText, type EntryValue } from "./index.js";

describe("cutPage", () => {
  it("gives each item of a list one time and in its order, for each list and limit", () => {
    fc.assert(
      fc.property(fc.uniqueArray(fc.string({ minLength: 1 }), { maxLength: 40 }), fc.integer({ min: 1, max: 12 }), (all, limit) => {
        const read: string[] = [];
        let after: string | undefined;
        let pages = 0;
        do {
          const from = after === undefined ? 0 : all.indexOf(after) + 1;
          const page = cutPage(all.slice(from, from + limit + 1), limit, (one) => one);
          expect(page.items.length).toBeLessThanOrEqual(limit);
          read.push(...page.items);
          after = page.next;
          pages += 1;
        } while (after !== undefined);
        expect(read).toEqual(all);
        // A full last page has no next page
        expect(pages).toBe(Math.max(1, Math.ceil(all.length / limit)));
      }),
      { seed: seedOf("frames/pages"), numRuns: 200 },
    );
  });
});

describe("cappedQuery", () => {
  const QUERY = { format: "query/1", from: { table: "people" }, select: [{ column: "people.name" }] };
  const store = openDatastore({ catalog: CONTRACT_CATALOG, adapter: memoryAdapter() });
  const run = (query: object) => store.query(query);

  it("gives a result below the cap, and refuses a result of the cap with no rows", async () => {
    for (const [id, name] of [["p1", "Ada"], ["p2", "Eva"]] as const) await store.collection("people").set(id, { id, values: { s_name: name } });
    expect(await cappedQuery(run, QUERY, 3)).toMatchObject({ ok: true, rows: [{}, {}] });
    const refused = await cappedQuery(run, QUERY, 2);
    expect(refused).toEqual({ ok: false, stopped: "rows", problems: [{ path: "", problem: "The result has 2 rows or more. Add a filter or a limit." }] });
    // A person who gives a limit wants that count of rows
    expect(await cappedQuery(run, { ...QUERY, limit: 2 }, 2)).toMatchObject({ ok: true, rows: [{}, {}] });
  });

  it("gives the problems of a wrong query as they are", async () => {
    const wrong = { ...QUERY, from: { table: "nothing" } };
    expect(await cappedQuery(run, wrong, 2)).toEqual(await run(wrong));
    const noRows = { ok: true, count: 5 };
    expect(await cappedQuery(async () => noRows, {}, 2)).toBe(noRows);
  });
});

describe("failureCode", () => {
  it("reads the code of GraphQL, of a stopped run and of a refused call", () => {
    expect(failureCode({ errors: [{ message: "x", extensions: { code: "BAD_QUERY" } }] })).toBe("BAD_QUERY");
    expect(failureCode({ ok: true, run: { failure: { code: "STORE_CUT" } } })).toBe("STORE_CUT");
    expect(failureCode({ ok: false, problems: [{ code: "HAS_READERS" }] })).toBe("HAS_READERS");
    expect(failureCode({ ok: false, code: "NO_CAPABILITY", capability: "filter", message: "x" })).toBe("NO_CAPABILITY");
    expect(failureCode({ ok: false, code: "BAD_ROWS", problems: [{ problem: "x" }] })).toBe("BAD_ROWS");
    expect(failureCode({ ok: true, code: "NOT_FOUND", problems: [{ code: "HAS_READERS" }] })).toBeUndefined();
  });

  it("gives no text that a person wrote", () => {
    for (const code of ["secret name", "secret", "A", "A1", `A${"B".repeat(40)}`, 5, undefined]) expect(failureCode({ ok: false, problems: [{ code }] })).toBeUndefined();
    for (const answer of [undefined, null, "BAD", [], {}, { errors: [] }, { errors: ["BAD"] }, { ok: false }, { ok: false, problems: ["BAD"] }]) expect(failureCode(answer)).toBeUndefined();
  });
});

describe("fileBytes", () => {
  it("gives the bytes of each file again, and refuses each text with a part cut off", () => {
    fc.assert(
      fc.property(fc.uint8Array({ minLength: 1, maxLength: 60 }), fc.nat(), (bytes, at) => {
        const text = encodeBase64(bytes);
        expect(fileBytes(text, { size: bytes.length, most: bytes.length })).toEqual({ ok: true, bytes: new Uint8Array(bytes) });
        expect(fileBytes(text, { most: bytes.length - 1 }).ok).toBe(false);
        expect(fileBytes(text, { size: bytes.length + 1, most: 100 })).toEqual({ ok: false, problem: `The file has ${bytes.length} bytes, and its size tells ${bytes.length + 1}.` });
        const cut = at % text.length;
        // A cut at a border of four characters is a correct text, and only the size finds it
        expect(fileBytes(text.slice(0, cut), { size: bytes.length, most: 100 }).ok).toBe(false);
      }),
      { seed: seedOf("frames/bytes"), numRuns: 300 },
    );
  });

  it("tells the reason of each refusal", () => {
    expect(fileBytes("no base64", { most: 100 })).toEqual({ ok: false, problem: "The bytes of the file are not a base64 text with its padding." });
    expect(fileBytes(encodeBase64(new Uint8Array(5)), { most: 4 })).toEqual({ ok: false, problem: "The file has 5 bytes. One call takes 4 bytes at most." });
    // This text is not base64. It is too long, so it is not decoded.
    expect(fileBytes("*".repeat(100), { most: 4 })).toEqual({ ok: false, problem: "The file has more than 4 bytes. One call takes 4 bytes at most." });
  });
});

describe("the writes of entries", () => {
  it("writes each entry in its order, and tells the count when one fails", async () => {
    const written: string[] = [];
    const error = new Error("full");
    const write = async (key: string): Promise<void> => {
      if (key === "c") throw error;
      written.push(key);
    };
    expect(await writeEach(["a", "b"], write)).toEqual({ done: 2, all: 2 });
    const stopped = await writeEach(["a", "b", "c", "d"], write);
    expect(stopped).toEqual({ done: 2, all: 4, stopped: { entry: "c", error } });
    expect(written).toEqual(["a", "b", "a", "b"]);
    expect(writtenText(stopped, 'the key "c"')).toBe('2 of 4 entries changed, and the key "c" and each entry after it did not. Read the entries again.');
    expect(writtenText(await writeEach(["c", "d"], write), 'the key "c"')).toBe("Nothing changed.");
  });

  it("finds the fault of an entry for the shape of its container", () => {
    const cases: readonly (readonly [Parameters<typeof entryFault>[0], EntryValue, boolean, ReturnType<typeof entryFault>])[] = [
      ["document", { value: { a: 1 } }, false, undefined],
      ["key", { value: null }, false, undefined],
      ["key", { value: undefined }, false, undefined],
      ["key", {}, true, "no-value"],
      ["key", { seconds: 5 }, false, "no-value"],
      ["key", { seconds: 5 }, true, undefined],
      ["document", { seconds: null }, true, undefined],
      ["document", { value: 1, data: "" }, true, "file-fields"],
      ["key", { value: 1, type: "text/plain" }, true, "file-fields"],
      ["key", { value: 1, size: 0 }, true, "file-fields"],
      ["file", { data: "" }, false, undefined],
      ["file", { type: "text/plain" }, true, "no-data"],
      ["file", { seconds: 5 }, true, undefined],
      ["file", { value: 1, data: "" }, true, "value-of-file"],
    ];
    for (const [shape, entry, isKnown, fault] of cases) expect([shape, entry, entryFault(shape, entry, isKnown)]).toEqual([shape, entry, fault]);
  });

  it("gives the fields with a different value, whatever the order of the names in it", () => {
    const fields = ["a", "b", "c", "d"].map((stored) => ({ stored }));
    const before = { a: { x: 1, y: [1, 2] }, b: 1, c: null };
    expect(changedFields(fields, before, { a: { y: [1, 2], x: 1 }, b: 2 })).toEqual([{ stored: "b" }, { stored: "c" }]);
    expect(changedFields(fields, undefined, before)).toEqual([{ stored: "a" }, { stored: "b" }, { stored: "c" }]);
    expect(changedFields(fields, before, before)).toEqual([]);
  });

  it("reads only the own fields of a document", () => {
    const fields = [{ stored: "constructor" }];
    expect(changedFields(fields, undefined, {})).toEqual([]);
    expect(changedFields(fields, {}, { constructor: "Ada" })).toEqual(fields);
  });
});

describe("typeTables", () => {
  it("gives each table of the containers with its columns, for each catalog", () => {
    let seen = 0;
    fc.assert(
      fc.property(fullShapeCatalogs, (catalog) => {
        const { tables, columns } = containerTables(catalog);
        const shown = typeTables(catalog);
        expect(shown.map(({ table, title }) => ({ table, title }))).toEqual(tables.map(({ name, title }) => ({ table: name, title })));
        expect(shown.flatMap(({ table, fields }) => fields.map(({ name, type }) => `${table}.${name} ${type}`)).sort()).toEqual(columns.map((one) => `${tables.find(({ id }) => id === one.table)!.name}.${one.name} ${one.type}`).sort());
        seen += tables.length;
      }),
      { seed: seedOf("frames/tables"), numRuns: 150 },
    );
    expect(seen).toBeGreaterThan(100);
  });

  it("names the container and the shape, and gives an object with only an id no column", () => {
    const service = "ctr-shop000000";
    const catalog = {
      workspace: "one",
      tables: [],
      columns: [],
      links: [],
      containers: [{ id: service, shape: "graphql", name: "shop", title: "Shop", stored: "shop" }],
      fields: [
        { id: "fld-order00000", container: service, kind: "type", name: "Order", stored: "Order", order: 0 },
        { id: "fld-orderid000", container: service, parent: "fld-order00000", kind: "field", name: "id", stored: "id", order: 0, value: { type: "string" } },
      ],
    } as unknown as Catalog;
    expect(typeTables(catalog)).toEqual([{ table: "order", title: "Order", container: "shop", shape: "graphql", fields: [] }]);
  });
});

it("gives an event for a person, with the fields that it has", () => {
  const base = { type: "order.paid", time: "2026-03-04T05:00:00.000Z", source: "/shop", workspace: "north" };
  expect(eventValue({ id: "e1", ...base })).toEqual(base);
  expect(eventValue({ id: "e1", ...base, subject: "order/1", authid: "ada", data: { amount: 5 } })).toEqual({ ...base, subject: "order/1", actor: "ada", data: { amount: 5 } });
});
