/**
 * The tests of the collections of the GraphQL face. A request gives the values of the documents. A collection or a field that
 * the host does not permit is in no part of the schema. The count of the queries follows the lists of the request.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { rejects } from "@mark1russell7/rigor-testkit";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { documentCatalog, fieldRecord } from "../../test/documents.js";
import type { Catalog, FieldRecord } from "../catalog/index.js";
import { openDatastore, type Datastore, type DocumentValue } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { graphqlSchemaText, runGraphql, type GraphqlAnswer, type GraphqlCollections, type GraphqlStore } from "./index.js";

const LINE = { parent: "fld-lines00000" };
const BUYER = { parent: "fld-buyer00000" };
const CATALOG = documentCatalog({
  fields: [
    fieldRecord("title", { type: "string" }),
    fieldRecord("paid", { type: "boolean" }),
    fieldRecord("buyer", { type: "object" }),
    fieldRecord("city", { type: "string" }, BUYER),
    fieldRecord("phone", { type: "string" }, BUYER),
    fieldRecord("lines", { type: "array", items: { type: "object" } }),
    fieldRecord("sku", { type: "string" }, LINE),
    fieldRecord("count", { type: "integer" }, LINE),
    fieldRecord("marks", { type: "array", items: { type: "string" } }, LINE),
    fieldRecord("tags", { type: "array", items: { type: "string" } }),
    fieldRecord("bag", { type: "object" }),
    fieldRecord("grid", { type: "array", items: { type: "array", items: { type: "string" } } }),
    fieldRecord("free", {}),
    fieldRecord("old", { type: "string" }, { dropped: true }),
  ],
});
const ORDERS: Readonly<Record<string, DocumentValue>> = {
  a: { title: "First", paid: true, buyer: { city: "Bern", phone: "1" }, lines: [{ sku: "x", count: 2, marks: ["m1", "m2"] }, { sku: "y", count: 1 }], tags: ["new", "big"] },
  b: { title: "Second", paid: false, buyer: { city: "Basel", phone: "2" }, lines: [], tags: [] },
  c: { title: "Third", lines: [{ sku: "x", count: 5, marks: ["m3"] }] },
};

const open = async (catalog: Catalog = CATALOG, documents: Readonly<Record<string, DocumentValue>> = ORDERS): Promise<Datastore> => {
  const store = openDatastore({ catalog, adapter: memoryAdapter() });
  for (const [id, value] of Object.entries(documents)) await store.documents("docs").set(id, value);
  return store;
};
const ALL: GraphqlCollections["may"] = () => true;
/** This function gives the store of a caller, and it keeps each query of a collection. */
const callerOf = (store: Datastore, may = ALL, parts: Partial<GraphqlStore> = {}): { readonly store: GraphqlStore; readonly queries: unknown[] } => {
  const queries: unknown[] = [];
  const documents: GraphqlCollections["documents"] = (name) => {
    const own = store.documents(name);
    return { ...own, query: (query) => (queries.push(query), own.query(query)) };
  };
  return { queries, store: { ...store, catalog: store.catalog, may: () => true, collections: { documents, may }, ...parts } };
};
const ask = async (store: GraphqlStore, query: string): Promise<GraphqlAnswer> => (await runGraphql(store, { query }, "query")).answer;
const codeOf = async (store: GraphqlStore, query: string): Promise<string | undefined> => (await ask(store, query)).errors?.[0]?.extensions.code;
const without =
  (...names: readonly string[]): GraphqlCollections["may"] =>
  (container, field) =>
    !names.includes(field?.name ?? container.name);

describe("a collection in a GraphQL request", () => {
  it("gives the nested objects and the lists of each document, in their order", async () => {
    const { store, queries } = callerOf(await open());
    expect(await ask(store, "{ docs { _id title buyer { city } lines { sku count marks } tags } }")).toEqual({
      data: {
        docs: [
          { _id: "a", title: "First", buyer: { city: "Bern" }, lines: [{ sku: "x", count: 2, marks: ["m1", "m2"] }, { sku: "y", count: 1, marks: [] }], tags: ["new", "big"] },
          { _id: "b", title: "Second", buyer: { city: "Basel" }, lines: [], tags: [] },
          { _id: "c", title: "Third", buyer: { city: null }, lines: [{ sku: "x", count: 5, marks: ["m3"] }], tags: [] },
        ],
      },
    });
    // The documents, their lines, the marks of the lines, and their tags. The count of the documents has no effect.
    expect(queries).toHaveLength(4);
  });

  it("does the filter, the order and the limit as one document-query/1", async () => {
    const { store, queries } = callerOf(await open());
    expect(await ask(store, '{ docs(where: { _or: [{ buyer_city: { eq: "Bern" } }, { title: { eq: "Third" } }] }, order: [{ column: title, direction: desc }], limit: 1) { same: title again: title } }')).toEqual({ data: { docs: [{ same: "Third", again: "Third" }] } });
    expect(queries).toEqual([
      {
        format: "document-query/1",
        as: "t",
        where: { $or: [{ "t.buyer.city": { $eq: "Bern" } }, { "t.title": { $eq: "Third" } }] },
        order: [{ column: "t.title", direction: "desc" }, { column: "t._id" }],
        limit: 1,
        select: [{ column: "t._id", as: "id" }, { column: "t.title", as: "c0" }],
      },
    ]);
    expect(await ask(store, "{ docs(order: [{ column: title, direction: null }], limit: 1) { __typename title } }")).toEqual({ data: { docs: [{ __typename: "docs", title: "First" }] } });
    expect(await ask(store, '{ docs(where: { _id: { in: ["b"] } }) { title } }')).toEqual({ data: { docs: [{ title: "Second" }] } });
  });

  it("is next to the tables of the store", async () => {
    const store = await open({ ...CONTRACT_CATALOG, containers: CATALOG.containers!, fields: CATALOG.fields! });
    await store.collection("people").set("p1", { id: "p1", values: { s_name: "Ada" } });
    expect(await ask(callerOf(store).store, "{ people { name } docs(limit: 1) { title } }")).toEqual({ data: { people: [{ name: "Ada" }], docs: [{ title: "First" }] } });
  });

  it("gives the same values as the documents, for generated documents", async () => {
    const line = fc.record({ sku: fc.string({ maxLength: 3 }), count: fc.integer({ min: 1, max: 9 }), marks: fc.array(fc.string({ maxLength: 2 }), { maxLength: 3 }) });
    const document = fc.record({ title: fc.string({ maxLength: 4 }), tags: fc.array(fc.string({ maxLength: 2 }), { maxLength: 3 }), lines: fc.array(line, { maxLength: 3 }) });
    await fc.assert(
      fc.asyncProperty(fc.dictionary(fc.stringMatching(/^[a-z"\\,]{1,4}$/), document, { maxKeys: 5, noNullPrototype: true }), async (documents) => {
        const { store } = callerOf(await open(CATALOG, documents));
        const { data } = await ask(store, "{ docs { _id title tags lines { sku count marks } } }");
        expect(data?.["docs"]).toEqual(Object.keys(documents).sort().map((_id) => ({ _id, ...documents[_id] })));
      }),
      { seed: seedOf("datastore: the collections of GraphQL"), numRuns: 40 },
    );
  });
});

describe("the rights on a collection", () => {
  it("has no collection when the host gives no rule for the collections", async () => {
    const store = await open();
    const own: GraphqlStore = { ...store, catalog: store.catalog, may: () => true };
    expect(graphqlSchemaText(own)).toBeUndefined();
    expect(await codeOf(own, "{ docs { title } }")).toBe("NO_TABLE");
    expect(graphqlSchemaText(callerOf(store, without("docs")).store)).toBeUndefined();
  });

  it("has no hidden field in the types, the filters and the orders", async () => {
    const { store, queries } = callerOf(await open(), without("phone", "sku", "tags"));
    const text = graphqlSchemaText(store)!;
    expect(text).toContain("buyer_city");
    expect(text).not.toMatch(/phone|sku|tags/);
    for (const query of ["{ docs { buyer { phone } } }", '{ docs(where: { buyer_phone: { eq: "1" } }) { title } }', "{ docs(order: [{ column: buyer_phone }]) { title } }", "{ docs { lines { sku } } }"]) expect(await codeOf(store, query), query).toBe("BAD_REQUEST");
    expect(queries).toEqual([]);
    // A nested field needs the right on the object that holds it
    expect(graphqlSchemaText(callerOf(await open(), without("buyer", "lines")).store)).not.toMatch(/city|count|marks/);
  });

  it("writes no document", async () => {
    const { store } = callerOf(await open());
    expect(graphqlSchemaText(store)).not.toContain("Mutation");
    expect((await runGraphql(store, { query: "mutation { docs_delete }" }, "mutation")).answer.errors?.[0]?.extensions.code).toBe("BAD_REQUEST");
  });
});

describe("the limits of a request on a collection", () => {
  it("counts the documents and the items of their lists", async () => {
    const store = await open();
    const query = "{ docs { lines { sku } } }";
    expect(await runGraphql(callerOf(store, ALL, { limits: { rows: 6 } }).store, { query }, "query")).toMatchObject({ rows: 6, answer: { data: {} } });
    expect(await codeOf(callerOf(store, ALL, { limits: { rows: 5 } }).store, query)).toBe("TOO_MANY_ROWS");
    expect(await codeOf(callerOf(store).store, "{ docs(limit: 0) { title } }")).toBe("BAD_REQUEST");
  });

  it("reads the lists of more documents than one filter can name", async () => {
    const many = Object.fromEntries(Array.from({ length: 300 }, (_, n) => [`d${n}`, { tags: [`t${n}`] }]));
    const { store, queries } = callerOf(await open(CATALOG, many));
    const { data } = await ask(store, "{ docs { _id tags } }");
    expect(Object.fromEntries((data!["docs"] as { _id: string; tags: string[] }[]).map(({ _id, tags }) => [_id, { tags }]))).toEqual(many);
    expect(queries).toHaveLength(3);
  });

  it("drops an item of a document that a write added between the two queries", async () => {
    const store = await open();
    let reads = 0;
    const documents: GraphqlCollections["documents"] = (name) => {
      const own = store.documents(name);
      return {
        ...own,
        query: async (query) => {
          const answer = await own.query(query);
          // The new line comes after the read of the lines, and before the read of their marks
          if (++reads === 2) await own.set("a", { lines: [{ sku: "x" }, { sku: "y" }, { sku: "z", marks: ["late"] }] });
          return answer;
        },
      };
    };
    const { data } = await ask(callerOf(store, ALL, { collections: { documents, may: ALL } }).store, '{ docs(where: { _id: { eq: "a" } }) { lines { sku marks } } }');
    expect(data).toEqual({ docs: [{ lines: [{ sku: "x", marks: [] }, { sku: "y", marks: [] }] }] });
  });

  it("throws a fault of the store", async () => {
    const fault = new Error("the disk is gone");
    const store = await open();
    const documents: GraphqlCollections["documents"] = (name) => ({ ...store.documents(name), query: () => Promise.reject(fault) });
    expect(await rejects(() => ask(callerOf(store, ALL, { collections: { documents, may: ALL } }).store, "{ docs { title } }"), "a fault")).toBe(fault);
  });
});

describe("the fields that no query reads", () => {
  const schemaWith = async (...fields: readonly FieldRecord[]): Promise<string | undefined> => graphqlSchemaText(callerOf(await open(documentCatalog({ fields }), {})).store);
  const TITLE = fieldRecord("title", { type: "string" });
  const LIST = { type: "array", items: { type: "object" } } as const;

  it("are not in the schema", async () => {
    expect(graphqlSchemaText(callerOf(await open()).store)).not.toMatch(/\b(?:bag|grid|free|old)\b/);
    // An object and a list with no readable field have no type
    const text = await schemaWith(TITLE, fieldRecord("box", { type: "object" }), fieldRecord("any", {}, { parent: "fld-box0000000" }), fieldRecord("rows", LIST), fieldRecord("one", {}, { parent: "fld-rows000000" }), fieldRecord("open", LIST), fieldRecord("mix", { type: "array" }));
    expect(text).toContain("title");
    expect(text).not.toMatch(/\b(?:box|rows|open|mix)\b/);
  });

  it("include two fields with one path, because a name can have a dot", async () => {
    const text = await schemaWith(TITLE, fieldRecord("buyer", { type: "object" }), fieldRecord("mail", { type: "string" }, BUYER), fieldRecord("city", { type: "string" }, BUYER), fieldRecord("dotted", { type: "string" }, { name: "buyer.mail" }), fieldRecord("point", { type: "string" }, { name: "a.b" }));
    expect(text).not.toContain("mail");
    expect(text).toContain("a_b: String");
    expect(text).toContain("city: String");
  });

  it("include a collection and a list whose field takes the name of the id or of the place", async () => {
    expect(await schemaWith(TITLE, fieldRecord("own", { type: "string" }, { name: "_id" }))).toBeUndefined();
    const text = await schemaWith(TITLE, fieldRecord("rows", LIST), fieldRecord("place", { type: "number" }, { parent: "fld-rows000000", name: "_place" }));
    expect(text).toContain("title: String");
    expect(text).not.toContain("rows");
  });
});
