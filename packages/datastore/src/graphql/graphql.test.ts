/** The adapter of a GraphQL service: its definitions in the catalog, its queries, its mutations and its subscriptions. The service is a fake. */

import { rejects } from "@mark1russell7/rigor-testkit";
import fc from "fast-check";
import { expect, it } from "vitest";
import { FakeError, fakeGraphql, type FakeService, type Resolvers } from "../../test/fake-graphql.js";
import { EMPTY, fieldLines, imported, rowsOf } from "../../test/imports.js";
import { applyChanges, recordsIn } from "../catalog/index.js";
import { memoryAdapter } from "../memory/index.js";
import { openDatastore, type DatastoreRow, type StoreChange } from "../contract/index.js";
import { importChanges } from "../source/index.js";
import { graphqlAdapter, graphqlAnswer, graphqlDraft, GraphqlError, graphqlPost, graphqlSchemaOf, readGraphqlSchema, type GraphqlAdapterOptions } from "./index.js";

const LIBRARY = `
  scalar DateTime  scalar URL  scalar Slug
  enum Genre { NOVEL ESSAY }
  interface Node { id: ID! }
  union Found = Author | Book
  type Shelf { name: String }
  type Author implements Node { id: ID! name: String! born: Int site: URL bio(lang: String!): String books(first: Int): [Book!]! }
  type Book implements Node { id: ID! title: String! genre: Genre pages: Int price: Float inPrint: Boolean tags: [String!] added: DateTime slug: Slug author: Author shelf: Shelf }
  type PageInfo { hasNextPage: Boolean! endCursor: String }
  type BookEdge { node: Book }
  type BookConnection { edges: [BookEdge] pageInfo: PageInfo! totalCount: Int }
  input TextOps { eq: String in: [String!] gt: String }
  input IntOps { eq: Int gte: Int lt: Int }
  input LinkOps { id: TextOps }
  input BookFilter { title: TextOps pages: IntOps genre: Genre author: LinkOps }
  type UserError { message: String! field: String }
  type BookPayload { book: Book userErrors: [UserError!]! }
  input NewBook { id: ID! title: String! genre: Genre pages: Int price: Float inPrint: Boolean tags: [String!] authorId: ID }
  input BookPatch { title: String genre: Genre pages: Int price: Float inPrint: Boolean tags: [String!] authorId: ID }
  type Query { books(first: Int, after: String, filter: BookFilter): BookConnection! book(id: ID!): Book authors(name: String, limit: Int, skip: Int): [Author!]! search(text: String!): [Found!] }
  type Mutation { createBook(input: NewBook!): BookPayload! updateBook(id: ID!, patch: BookPatch!): BookPayload! deleteBook(id: ID!): Boolean search(text: String): Boolean }
  type Subscription { bookCreated: Book! bookUpdated: Book! bookDeleted: Book! authorChanged: Author! authorDeleted: ID! }`;

type Bag = Record<string, unknown>;
interface Filter {
  readonly title?: { readonly eq?: string; readonly in?: readonly string[] };
  readonly pages?: { readonly eq?: number; readonly gte?: number; readonly lt?: number };
  readonly genre?: string;
  readonly author?: { readonly id: { readonly eq?: string; readonly in?: readonly string[] } };
}
const NOVEL = { id: "b1", title: "Emma", genre: "NOVEL", pages: 474, price: 9.5, inPrint: true, tags: ["love"], added: "2026-01-02T08:00:00.000Z", slug: { a: 1 }, authorId: "7" };
const BOOKS: readonly Bag[] = [NOVEL, { id: "b2", title: "Persuasion", genre: "NOVEL", pages: 249, authorId: "7" }, { id: "b3", title: "Walden", genre: "ESSAY", pages: 352, authorId: "8" }, { id: "b4", title: "Notes" }];
const AUTHORS: readonly Bag[] = [{ id: 7, name: "Jane", born: 1775, site: "https://example.com/jane" }, { id: 8, name: "Henry", born: 1817 }];

const isIn = (test: { readonly eq?: string; readonly in?: readonly string[] } | undefined, value: unknown): boolean => (test?.eq === undefined || test.eq === value) && (test?.in?.includes(value as string) ?? true);

/** This function makes the fake library, with its books. */
function library(list: readonly Bag[] = BOOKS): FakeService & { readonly books: Map<string, Bag> } {
  const books = new Map(list.map((one) => [one["id"] as string, { ...one }]));
  const save = (id: string, cells: Bag, event: string) => {
    if (cells["title"] === "") return { userErrors: [{ message: "A book needs a title" }] };
    const next = { ...books.get(id), ...cells, id };
    books.set(id, next);
    service.publish(event, next);
    return { book: next, userErrors: [] };
  };
  const resolvers: Resolvers = {
    "Query.books": ({ first = 2, after, filter = {} }) => {
      const { title, pages, genre, author } = filter as Filter;
      const found = [...books.values()].filter((one) => {
        const count = one["pages"] as number | undefined;
        const isCount = pages === undefined || (count !== undefined && count === (pages.eq ?? count) && count >= (pages.gte ?? count) && count < (pages.lt ?? Infinity));
        return isIn(title, one["title"]) && isIn(author?.id, one["authorId"]) && isCount && (genre === undefined || genre === one["genre"]);
      });
      const start = after === undefined ? 0 : Number(after);
      // This service gives no more than two objects, also when a request asks for more.
      const end = start + Math.min(first as number, 2);
      return { edges: found.slice(start, end).map((node) => ({ node })), pageInfo: { hasNextPage: end < found.length, endCursor: String(end) } };
    },
    "Query.book": ({ id }) => {
      if (id === "secret") throw new FakeError("No access to a private book", "FORBIDDEN");
      const book = books.get(id as string);
      if (book === undefined) throw new FakeError("There is no such book", "NOT_FOUND");
      return book;
    },
    "Query.authors": ({ name, limit = 50, skip = 0 }) => AUTHORS.filter((one) => name === undefined || one["name"] === name).slice(skip as number, (skip as number) + Math.min(limit as number, 1)),
    "Book.author": (_args, book) => AUTHORS.find(({ id }) => String(id) === book["authorId"]),
    "Mutation.createBook": ({ input }) => save((input as Bag)["id"] as string, input as Bag, "bookCreated"),
    "Mutation.updateBook": ({ id, patch }) => save(id as string, patch as Bag, "bookUpdated"),
    "Mutation.deleteBook": ({ id }) => {
      const book = books.get(id as string);
      if (book?.["title"] === "Walden") return false;
      books.delete(id as string);
      service.publish("bookDeleted", book);
      return true;
    },
  };
  const service = fakeGraphql(LIBRARY, resolvers);
  return { ...service, books };
}

const SCHEMA = await readGraphqlSchema(library().call);
const CATALOG = imported(EMPTY, graphqlDraft({ name: "library", title: "The library", schema: SCHEMA }));
const CONTAINER = recordsIn(CATALOG, "containers")[0]!.id;

/** This function opens the library as a store. */
function opened(service = library(), options: Partial<GraphqlAdapterOptions> = {}) {
  const store = openDatastore({ catalog: CATALOG, adapter: graphqlAdapter({ schema: SCHEMA, call: service.call, subscribe: service.subscribe, container: CONTAINER, ...options }) });
  service.requests.length = 0;
  return { store, service };
}

/** This function makes an adapter for a small service. The table has the name of its type. */
async function small(sdl: string, resolvers: Resolvers = {}, options: Partial<GraphqlAdapterOptions> = {}) {
  const service = fakeGraphql(sdl, resolvers);
  const schema = await readGraphqlSchema(service.call);
  service.requests.length = 0;
  return { adapter: graphqlAdapter({ schema, call: service.call, subscribe: service.subscribe, ...options }), service };
}

const bookRow = (id: string, values: DatastoreRow["values"]): DatastoreRow => ({ id, values });
const refusal = async (what: string, run: () => Promise<unknown>): Promise<string> => {
  const error = (await rejects(run, what)) as Error & { code: string };
  return `${error.code}: ${error.message}`;
};

it("shows the types, the fields and the operations of the service in the catalog", () => {
  const lines = fieldLines(CATALOG);
  expect(lines.filter((one) => /^(?:type|operation)/.test(one))).toMatchInlineSnapshot(`
    [
      "type DateTime string date-time",
      "type URL string uri",
      "type Slug scalar",
      "type Genre string enum",
      "type Node object interface",
      "type Found object union",
      "type Shelf object",
      "type Author object",
      "type Book object",
      "type PageInfo object",
      "type BookEdge object",
      "type BookConnection object",
      "type TextOps object input",
      "type IntOps object input",
      "type LinkOps object input",
      "type BookFilter object input",
      "type UserError object",
      "type BookPayload object",
      "type NewBook object input",
      "type BookPatch object input",
      "operation books object of BookConnection required query",
      "operation book object of Book query",
      "operation authors array of Author required query",
      "operation search array of Found query",
      "operation createBook object of BookPayload required mutation",
      "operation updateBook object of BookPayload required mutation",
      "operation deleteBook boolean mutation",
      "operation mutation.search boolean mutation",
      "operation bookCreated object of Book required subscription",
      "operation bookUpdated object of Book required subscription",
      "operation bookDeleted object of Book required subscription",
      "operation authorChanged object of Author required subscription",
      "operation authorDeleted string required subscription",
    ]
  `);
  expect(lines.filter((one) => /^(?:field|argument) (?:Author|books|mutation)/.test(one))).toMatchInlineSnapshot(`
    [
      "field Author > id string required",
      "field Author > name string required",
      "field Author > born integer",
      "field Author > site string uri of URL",
      "field Author > bio string",
      "argument Author > bio > lang string required",
      "field Author > books array of Book required",
      "argument Author > books > first integer",
      "argument books > first integer",
      "argument books > after string",
      "argument books > filter object of BookFilter",
      "argument mutation.search > text string",
    ]
  `);
  expect(lines).toContain("field Genre > ESSAY");
  expect(lines).toContain("field Book > tags array");
});

it("gives no change for the same schema, and follows a changed one", async () => {
  expect(importChanges(CATALOG, graphqlDraft({ name: "library", title: "The library", schema: SCHEMA }))).toEqual([]);
  const next = await readGraphqlSchema(fakeGraphql(LIBRARY.replace("price: Float inPrint: Boolean tags: [String!] added", "cost: Float inPrint: Boolean tags: [String!] added"), {}).call);
  const changes = importChanges(CATALOG, graphqlDraft({ name: "library", title: "The library", schema: next }));
  const result = applyChanges(CATALOG, changes);
  const books = result.tag === "ok" ? fieldLines(result.value).filter((one) => one.startsWith("field Book >")) : [];
  expect(books).toContain("field Book > cost number");
  expect(books).not.toContain("field Book > price number");
});

it("runs a query with a filter and a link, and tells who does each condition", async () => {
  const { store, service } = opened();
  const query = {
    format: "query/1",
    from: { table: "book" },
    joins: [{ table: "author", on: [{ left: "book.author", right: "author._id" }] }],
    where: { "book.pages": { $gte: 200, $lt: 400 }, "book.genre": "NOVEL", "book.price": { $exists: false }, "book.inPrint": { $in: [true] }, "author.name": "Jane", "author.born": { $lt: 1800 } },
    select: [{ column: "book.title", as: "title" }, { column: "author.name", as: "author" }],
  };
  const { "book.inPrint": _print, ...where } = query.where;
  expect(await rowsOf(store, { ...query, where })).toEqual([{ title: "Persuasion", author: "Jane" }]);
  expect(service.requests.map(({ query: text, variables }) => ({ text, variables }))).toMatchInlineSnapshot(`
    [
      {
        "text": "query Datastore_books($first: Int, $filter: BookFilter) { result: books(first: $first, filter: $filter) { edges { node { id title genre pages price inPrint tags added slug author { id } } } pageInfo { hasNextPage endCursor } } }",
        "variables": {
          "filter": {
            "genre": "NOVEL",
            "pages": {
              "gte": 200,
              "lt": 400,
            },
          },
          "first": 100,
        },
      },
      {
        "text": "query Datastore_authors($name: String, $limit: Int) { result: authors(name: $name, limit: $limit) { id name born site } }",
        "variables": {
          "limit": 100,
          "name": "Jane",
        },
      },
      {
        "text": "query Datastore_authors($name: String, $limit: Int, $skip: Int) { result: authors(name: $name, limit: $limit, skip: $skip) { id name born site } }",
        "variables": {
          "limit": 100,
          "name": "Jane",
          "skip": 1,
        },
      },
    ]
  `);
  const plan = await store.explain(query);
  expect(plan.ok && plan.conditions).toMatchInlineSnapshot(`
    [
      {
        "by": "store",
        "column": "pages",
        "operator": "$gte",
        "table": "book",
      },
      {
        "by": "store",
        "column": "pages",
        "operator": "$lt",
        "table": "book",
      },
      {
        "by": "store",
        "column": "genre",
        "operator": "$eq",
        "table": "book",
      },
      {
        "by": "core",
        "column": "inPrint",
        "operator": "$in",
        "table": "book",
        "why": "The query books has no filter in for the field inPrint",
      },
      {
        "by": "store",
        "column": "name",
        "operator": "$eq",
        "table": "author",
      },
      {
        "by": "core",
        "column": "born",
        "operator": "$lt",
        "table": "author",
        "why": "The query authors has no filter lt for the field born",
      },
    ]
  `);
});

it("takes the filters of a link and of a list, and reads one object by its id", async () => {
  const { store, service } = opened();
  const titles = async (where: object) => (await rowsOf(store, { from: { table: "book" }, where, order: [{ column: "book.title" }], select: [{ column: "book.title", as: "title" }] })).map((row) => (row as { title: string }).title);
  expect(await titles({ "book.author": "7", "book.title": { $in: ["Emma", "Walden"] } })).toEqual(["Emma"]);
  expect(service.requests[0]!.variables).toEqual({ first: 100, filter: { author: { id: { eq: "7" } }, title: { in: ["Emma", "Walden"] } } });
  service.requests.length = 0;
  expect(await titles({ "book._id": "b3" })).toEqual(["Walden"]);
  expect(service.requests).toHaveLength(1);
  expect(service.requests[0]).toMatchObject({ operationName: "Datastore_book", variables: { id: "b3" } });
  // The core does the filters that the service does not have.
  expect(await titles({ "book.title": { $gt: "F" }, "book.pages": { $gt: 300 } })).toEqual(["Walden"]);
});

it("gives each object of each page, with its cells", async () => {
  const { store, service } = opened(library(), { pageSize: 3 });
  const books = store.collection("book");
  expect((await books.getAll()).map(({ id }) => id)).toEqual(["b1", "b2", "b3", "b4"]);
  expect(service.requests.map(({ variables }) => variables)).toEqual([{ first: 3 }, { first: 3, after: "2" }]);
  const { id: _id, authorId, ...cells } = NOVEL;
  expect(await books.get("b1")).toEqual(bookRow("b1", { ...cells, author: authorId }));
  expect(await books.get("missing")).toBeUndefined();
  expect(await rejects(() => books.get("secret"), "a private book")).toMatchObject({ name: "GraphqlError", code: "FORBIDDEN" });
  expect([...(await books.getBatch(["b2", "b9"])).keys()]).toEqual(["b2"]);
  // The authors have no query of one object, so the adapter reads the pages.
  service.requests.length = 0;
  const authors = store.collection("author");
  expect(await authors.get("8")).toEqual({ id: "8", values: { name: "Henry", born: 1817 } });
  expect(await authors.get("9")).toBeUndefined();
  expect(service.requests.map(({ variables }) => variables["skip"])).toEqual([undefined, 1, undefined, 1, 2]);
  expect([...(await authors.getBatch(["7", "8"])).keys()]).toEqual(["7", "8"]);
});

it("saves a new book and a changed one, and sends an empty cell as null", async () => {
  const { store, service } = opened();
  const books = store.collection("book");
  await books.set("b5", bookRow("b5", { title: "Lady Susan", pages: 80, author: "7", tags: null }));
  await books.set("b5", bookRow("b5", { title: "Lady Susan", genre: "NOVEL" }));
  expect(service.requests.filter(({ query }) => query.startsWith("mutation"))).toEqual([
    { operationName: "Datastore_createBook", query: "mutation Datastore_createBook($input: NewBook!) { result: createBook(input: $input) { __typename userErrors { message } } }", variables: { input: { id: "b5", title: "Lady Susan", pages: 80, authorId: "7" } } },
    { operationName: "Datastore_updateBook", query: "mutation Datastore_updateBook($id: ID!, $patch: BookPatch!) { result: updateBook(id: $id, patch: $patch) { __typename userErrors { message } } }", variables: { id: "b5", patch: { title: "Lady Susan", genre: "NOVEL", pages: null, authorId: null } } },
  ]);
  expect(await books.get("b5")).toEqual(bookRow("b5", { title: "Lady Susan", genre: "NOVEL" }));
  expect(await books.delete("b5")).toBe(true);
  expect(await books.delete("b5")).toBe(false);
  expect(await books.delete("b3")).toBe(false);
});

it("refuses a write that the service cannot do, and sends no mutation", async () => {
  const { store, service } = opened();
  const books = store.collection("book");
  const save = (values: DatastoreRow["values"], id = "b4") => () => books.set(id, bookRow(id, values));
  expect([
    await refusal("a wrong enum", save({ title: "Notes", genre: "POEM" })),
    await refusal("a part of a number", save({ title: "Notes", pages: 1.5 })),
    await refusal("a field with no input", save({ title: "Notes", added: "2026-01-02T08:00:00.000Z" })),
    await refusal("a type with no mutation", () => store.collection("author").set("9", { id: "9", values: { name: "Mary" } })),
    await refusal("a delete with no mutation", () => store.collection("author").delete("7")),
    await refusal("a clear", () => books.clear()),
    await refusal("two rows", () => books.deleteBatch(["b1", "b2"])),
    await refusal("a version", () => books.set("b1", bookRow("b1", { title: "Emma" }), { expectedVersion: null })),
  ]).toMatchInlineSnapshot(`
    [
      "READ_ONLY: The mutation updateBook has the type Genre for the field genre, and the value is not of it",
      "READ_ONLY: The mutation updateBook has the type Int for the field pages, and the value is not of it",
      "READ_ONLY: The mutation updateBook has no input for the field added",
      "READ_ONLY: The service has no mutation that makes an object of the type Author",
      "READ_ONLY: The service has no mutation that deletes an object of the type Author",
      "READ_ONLY: The service has no mutation that deletes each object of a type",
      "NO_CAPABILITY: The store cannot do this: one-container. A service has one mutation for each object, and no commit of many mutations.",
      "NO_CAPABILITY: The store cannot do this: version. A service has no common form of a version of an object.",
    ]
  `);
  expect(service.requests.filter(({ query }) => query.startsWith("mutation"))).toEqual([]);
  expect(await rejects(save({ title: "" }), "an error of the input")).toMatchObject({ code: "GRAPHQL_ERROR", message: "The service gave an error: A book needs a title" });
});

/** This function waits for the changes that the fake gives. */
const settle = async (): Promise<void> => {
  for (let turn = 0; turn < 100; turn++) await Promise.resolve();
};

it("gives each change of the service, and an own write has its origin", async () => {
  const { store, service } = opened();
  const [books, authors]: unknown[][] = [[], []];
  const stops = [store.collection("book").observe!((changes) => books!.push(...changes)), store.collection("author").observe!((changes) => authors!.push(...changes))];
  expect(service.open()).toBe(5);
  const susan = bookRow("b5", { title: "Lady Susan", author: "7" });
  await store.collection("book").set("b5", susan, { origin: "tab-1" });
  service.publish("bookUpdated", { id: "b5", title: "Lady Susan", authorId: "7" });
  service.publish("bookUpdated", null);
  service.publish("authorChanged", AUTHORS[1]);
  service.publish("authorDeleted", 8);
  await store.collection("book").delete("b5", { origin: "tab-2" });
  await settle();
  expect(books).toEqual([{ type: "set", id: "b5", value: susan, origin: "tab-1" }, { type: "set", id: "b5", value: susan }, { type: "delete", id: "b5", origin: "tab-2" }]);
  expect(authors).toEqual([{ type: "set", id: "8", value: { id: "8", values: { name: "Henry", born: 1817 } } }, { type: "delete", id: "8" }]);
  stops[0]!();
  expect(service.open()).toBe(5);
  stops[1]!();
  expect(service.open()).toBe(0);
  store.collection("book").observe!(() => undefined);
  expect(service.open()).toBe(5);
  await store.close();
  expect(service.open()).toBe(0);
});

it("forgets the origin of a write that failed, and of the oldest write with no change", async () => {
  const { adapter, service } = await small(
    "type Pen { id: ID! ink: String } type Query { pen(id: ID!): Pen } type Mutation { savePen(id: ID!, ink: String): Boolean deletePen(id: ID!): Boolean } type Subscription { penSaved: Pen penDeleted: ID }",
    { "Query.pen": () => null, "Mutation.savePen": ({ id }) => { if (id === "bad") throw new Error("no"); return true; } },
    { types: { pens: "Pen", others: "Pen" } },
  );
  const seen: StoreChange[] = [];
  adapter.observe!((changes) => seen.push(...changes));
  const save = (id: string) => adapter.write([{ type: "set", collection: "pens", id, row: { id, values: { ink: "red" } } }], { origin: "me" });
  await rejects(() => save("bad"), "a mutation that fails");
  for (let n = 0; n <= 1000; n++) await save(`p${n}`);
  for (const id of ["bad", "p0", "p1"]) service.publish("penSaved", { id, ink: "red" });
  await settle();
  expect(seen.map((change) => [change.collection, change.type === "clear" ? "" : change.id, change.origin])).toEqual([
    ["pens", "bad", undefined], ["others", "bad", undefined], ["pens", "p0", undefined], ["others", "p0", undefined], ["pens", "p1", "me"], ["others", "p1", "me"],
  ]);
});

it("tells why a service has no feed or takes no write", async () => {
  const pen = "type Pen { id: ID! ink: String } type Query { pens: [Pen] }";
  const lines = async (sdl: string, options?: Partial<GraphqlAdapterOptions>) => {
    const { adapter } = await small(sdl, {}, options);
    return [adapter.capabilities["one-record"].level, adapter.capabilities.feed.level, adapter.capabilities.feed.how, adapter.observe === undefined];
  };
  const events = (names: string) => `${pen} type Subscription { ${names} }`;
  expect([
    await lines(pen, { subscribe: undefined }),
    await lines(pen),
    await lines(pen, { container: "ctr-0000000000" }),
    await lines(events("penCreated: Pen penDeleted: ID"), { types: { a: "Pen" } }),
    await lines(events("penCreated: Pen penUpdated: Pen"), { types: { a: "Pen" } }),
    await lines(events("penCreated: Pen penUpdated: Pen penRemoved: Pen"), { types: { a: "Pen" } }),
    await lines(events("ink: Pen gone: ID"), { types: { a: "Pen" }, operations: { Pen: { changed: ["ink"], deleted: ["gone"] } } }),
  ]).toMatchInlineSnapshot(`
    [
      [
        "none",
        "none",
        "The adapter has no transport for a subscription.",
        true,
      ],
      [
        "none",
        "none",
        "The feed needs the id of the container of the service.",
        true,
      ],
      [
        "none",
        "none",
        "The service has no subscription for each new, changed and deleted object of Pen.",
        true,
      ],
      [
        "none",
        "none",
        "The service has no subscription for each new, changed and deleted object of Pen.",
        true,
      ],
      [
        "none",
        "none",
        "The service has no subscription for each new, changed and deleted object of Pen.",
        true,
      ],
      [
        "none",
        "store",
        "The subscriptions of the service tell each change.",
        false,
      ],
      [
        "none",
        "store",
        "The subscriptions of the service tell each change.",
        false,
      ],
    ]
  `);
});

it("refuses the rows of a type with no usable list, with the reason", async () => {
  const reason = async (query: string, more = "") => {
    const { adapter } = await small(`type Pen { id: ID! ink: String } ${more} type Query { ${query} }`);
    return refusal(query, () => adapter.collection("Pen").getAll());
  };
  expect([
    await reason("ink: String"),
    await reason("pens: Pen"),
    await reason("pens(limit: Int): [Pen]"),
    await reason("pens(shop: ID!): [Pen]"),
    await reason("pens(first: Int, after: String): PenPage", "type PenPage { nodes: [Pen] }"),
  ]).toMatchInlineSnapshot(`
    [
      "NO_CAPABILITY: The service has no query with the name of a list of Pen",
      "NO_CAPABILITY: The query pens gives no list of Pen",
      "NO_CAPABILITY: The query pens has a limit and no next page, so objects can be missing with no sign",
      "NO_CAPABILITY: The query pens needs an argument that the datastore does not have",
      "NO_CAPABILITY: The query pens has a limit and no next page, so objects can be missing with no sign",
    ]
  `);
  const { adapter } = await small("type Pen { id: ID! } type Query { pens: [Pen] }");
  expect(await refusal("a type that is not there", () => adapter.collection("Cup").getAll())).toBe("NO_CAPABILITY: The service has no type Cup with an id");
  expect(adapter.takes!("Pen", { column: "ink", type: "text", operator: "$eq", value: "red" })).toBe("The type Pen has no field ink");
  const noList = await small("type Pen { id: ID! ink: String } type Query { ink: String }");
  expect(noList.adapter.takes!("Pen", { column: "ink", type: "text", operator: "$eq", value: "red" })).toBe("The service has no query with the name of a list of Pen");
});

it("reads the lists of the other forms, and stops when a page comes again", async () => {
  const pens = [{ id: 1, ink: "red" }, null, { id: 2 }];
  const ids = async (query: string, resolver: Resolvers[string], more = "", options?: Partial<GraphqlAdapterOptions>) => {
    const { adapter } = await small(`type Pen { id: Int! ink: String } ${more} type Query { ${query} }`, { [`Query.${/^\w+/.exec(query)![0]}`]: resolver }, options);
    return (await adapter.collection("Pen").getAll()).map(({ id }) => id);
  };
  const info = "type Info { hasNextPage: Boolean endCursor: String }";
  expect(await ids("allPens: [Pen]", () => pens)).toEqual(["1", "2"]);
  expect(await ids("pen_list: [Pen]", () => null)).toEqual([]);
  expect(await ids("ink: [Pen]", () => pens, "", { operations: { Pen: { list: "ink" } } })).toEqual(["1", "2"]);
  expect(await ids("pens(cursor: String): Pens", () => ({ nodes: pens, pageInfo: { hasNextPage: false } }), `type Pens { nodes: [Pen] pageInfo: Info } ${info}`)).toEqual(["1", "2"]);
  expect(await ids("pens(after: String): Pens", () => ({ edges: [null, { node: pens[0] }], pageInfo: null }), `type Pens { edges: [Edge] pageInfo: Info } type Edge { node: Pen } ${info}`)).toEqual(["1"]);
  const messageOf = async (what: string, run: () => Promise<unknown>): Promise<string> => ((await rejects(run, what)) as Error).message;
  const again = "gave the same page two times";
  expect(await messageOf("an offset with no effect", () => ids("pens(offset: Int): [Pen]", () => pens))).toContain(again);
  expect(await messageOf("a cursor with no effect", () => ids("pens(after: String): Pens", () => ({ nodes: pens, pageInfo: { hasNextPage: true, endCursor: "x" } }), `type Pens { nodes: [Pen] pageInfo: Info } ${info}`))).toContain(again);
  expect(await messageOf("one object", () => ids("pens: [Pen]", () => ({ id: 1, ink: "a" })))).toContain("gave no list");
  expect(() => graphqlAdapter({ schema: SCHEMA, call: library().call, operations: { Book: { list: "novels" } } })).toThrow("The service has no operation novels for the type Book");
});

it("finds the arguments of the other forms of a filter and of a mutation", async () => {
  const sdl = `
    scalar JSON
    type Cup { id: Int! size: Float big: Boolean data: JSON pen: Pen note: String }
    type Pen { id: ID! }
    input One { eq: Boolean must: Int! }
    input CupKey { cupId: Int! }
    input CupCells { size: Float note: String! pen: ID }
    type CupError { reason: String }
    union CupResult = Cup | CupError
    type Query { cups(size_gte: Float, big: One, id_in: [Int!], pen_id: ID, data: JSON): [Cup] cup(id: Int!): Cup pen(id: ID!): Pen }
    type Mutation { cup_save(cup: CupCells!, where: CupKey!, data: JSON): CupResult cup_delete(where: CupKey!, reason: String!): Boolean savePen(id: ID!): Boolean }`;
  const saved: Bag[] = [];
  const cups = new Map<unknown, Bag>([[2, { id: 2, note: "old" }]]);
  const { adapter, service } = await small(sdl, {
    "Query.cup": ({ id }) => cups.get(id),
    "Query.pen": () => null,
    "Mutation.cup_save": (args) => {
      saved.push(args);
      return { __typename: (args["cup"] as Bag)["note"] === "bad" ? "CupError" : "Cup" };
    },
    "Mutation.savePen": () => false,
  });
  const takes = (column: string, operator: "$eq" | "$in" | "$gte", value: unknown, type = "number") => adapter.takes!("Cup", { column, type, operator, value });
  expect([takes("size", "$gte", 1), takes("_id", "$in", ["1", "2"]), takes("pen", "$eq", "p1"), takes("data", "$eq", { a: 1 })]).toEqual([true, true, true, true]);
  expect([takes("_id", "$in", ["1", "x"]), takes("_id", "$in", "1"), takes("big", "$eq", true), takes("size", "$gte", "1"), takes("note", "$gte", "a", "text")]).toMatchInlineSnapshot(`
    [
      "The filter of the field id has the type [Int!], and the value is not of it",
      "The filter of the field id has the type [Int!], and the value is not of it",
      "The query cups has no filter eq for the field big",
      "The filter of the field size has the type Float, and the value is not of it",
      "A service can have a different order of texts.",
    ]
  `);
  const save = (id: string, values: DatastoreRow["values"], collection = "Cup") => adapter.write([{ type: "set", collection, id, row: { id, values } }]);
  expect(await save("1", { size: 2, note: "a", pen: "p1", data: [1] })).toEqual([true]);
  expect(saved).toEqual([{ cup: { size: 2, note: "a", pen: "p1" }, where: { cupId: 1 }, data: [1] }]);
  expect([
    await refusal("a wrong id", () => save("one", { note: "a" })),
    await refusal("a required input", () => save("2", {})),
    await refusal("a field that is not there", () => save("1", { note: "a", colour: "red" })),
    await refusal("an argument with no value", () => adapter.write([{ type: "delete", collection: "Cup", id: "2" }])),
    await refusal("a type of an error", () => save("1", { note: "bad" })),
    await refusal("a mutation that does nothing", () => save("p1", {}, "Pen")),
    await refusal("two writes", () => adapter.write([{ type: "clear", collection: "Pen" }, { type: "clear", collection: "Pen" }])),
  ]).toMatchInlineSnapshot(`
    [
      "READ_ONLY: The mutation cup_save has the type Int! for the id, and the id of the row is not of it",
      "READ_ONLY: The mutation cup_save needs a value for the field note",
      "READ_ONLY: The type Cup has no field colour",
      "READ_ONLY: The mutation cup_delete of the type Cup needs an argument that a row does not have",
      "GRAPHQL_ERROR: The service gave an error: The result has the type CupError",
      "GRAPHQL_ERROR: The service gave an error: The mutation savePen did not save the object",
      "NO_CAPABILITY: A service has one mutation for each object, and no commit of many mutations.",
    ]
  `);
  expect(await adapter.write([])).toEqual([]);
  const count = service.requests.length;
  expect(await adapter.collection("Cup").get("one")).toBeUndefined();
  expect(service.requests).toHaveLength(count);
});

it("finds the operations of the names of the host, a plural with ies, and an id that is deep in the input", async () => {
  const saved: Bag[] = [];
  const sdl = `
    input Raw { a: Int }
    input Range { eq: Raw must: Boolean }
    input Deep { id: ID! ink: String! ripe: Boolean }
    input Middle { berry: Deep }
    input Outer { input: Middle }
    type Berry { id: ID! ink: String ripe: Boolean size: Float }
    type Query { berries(size: Raw, ripe: Boolean): [Berry] one(id: ID!): Berry }
    type Mutation { keep(input: Middle!): Boolean tooDeep(input: Outer!): Boolean }`;
  const open = (save: string) => small(sdl, { "Query.berries": () => [{ id: "b1" }], "Query.one": () => null, "Mutation.keep": (args) => saved.push(args) > 0 }, { operations: { Berry: { get: "one", save } } });
  const { adapter } = await open("keep");
  expect((await adapter.collection("Berry").getAll()).map(({ id }) => id)).toEqual(["b1"]);
  expect(await adapter.collection("Berry").get("b1")).toBeUndefined();
  const write = (own: typeof adapter, values: DatastoreRow["values"]) => own.write([{ type: "set", collection: "Berry", id: "b2", row: { id: "b2", values } }]);
  expect(await write(adapter, { ink: "red", ripe: true })).toEqual([true]);
  expect(saved).toEqual([{ input: { berry: { id: "b2", ink: "red", ripe: true } } }]);
  expect([
    await refusal("a text", () => write(adapter, { ink: 5 })),
    await refusal("a yes or no", () => write(adapter, { ink: "red", ripe: "yes" })),
    await refusal("an id at a depth of three", async () => write((await open("tooDeep")).adapter, { ink: "red" })),
    adapter.takes!("Berry", { column: "ripe", type: "yes-no", operator: "$eq", value: "yes" }),
    adapter.takes!("Berry", { column: "size", type: "number", operator: "$eq", value: 1 }),
  ]).toMatchInlineSnapshot(`
    [
      "READ_ONLY: The mutation keep has the type String! for the field ink, and the value is not of it",
      "READ_ONLY: The mutation keep has the type Boolean for the field ripe, and the value is not of it",
      "READ_ONLY: The mutation tooDeep takes no id, so the service gives the ids of the type Berry",
      "The filter of the field ripe has the type Boolean, and the value is not of it",
      "The query berries has no filter eq for the field size",
    ]
  `);
});

it("refuses a new object when the service gives the ids", async () => {
  const { adapter } = await small("type Pen { id: ID! ink: String } type Query { pens: [Pen] } type Mutation { createPen(ink: String): Pen }", { "Query.pens": () => [{ id: "1" }] });
  const save = (id: string) => () => adapter.write([{ type: "set", collection: "Pen", id, row: { id, values: { ink: "red" } } }]);
  expect(await refusal("a new pen", save("2"))).toBe("READ_ONLY: The mutation createPen takes no id, so the service gives the ids of the type Pen");
  expect(await refusal("an old pen", save("1"))).toBe("READ_ONLY: The service has no mutation that changes an object of the type Pen");
});

it("makes the HTTP request of a call, and reads each answer", async () => {
  const request = { query: "query A { a }", variables: {}, operationName: "A" };
  expect(graphqlPost("https://example.com/graphql", request, { authorization: "x" })).toEqual({
    url: "https://example.com/graphql",
    method: "POST",
    headers: { "authorization": "x", "content-type": "application/json", "accept": "application/graphql-response+json, application/json;q=0.9" },
    body: JSON.stringify(request),
  });
  expect(graphqlAnswer(200, '{"data":{"a":1}}')).toEqual({ data: { a: 1 } });
  expect(graphqlAnswer(400, '{"errors":[{"message":"no","extensions":{"code":"BAD"}},"odd"]}')).toEqual({ data: undefined, errors: [{ message: "no", extensions: { code: "BAD" } }, { message: "odd" }] });
  for (const body of ["<html>", "[]", "{}"]) expect(() => graphqlAnswer(502, body)).toThrow("The service gave no GraphQL answer. Its HTTP status is 502");
  expect(new GraphqlError([]).code).toBe("GRAPHQL_ERROR");
  // Some data with an error is an error, because a missing object is not an empty one.
  const adapter = graphqlAdapter({ schema: SCHEMA, call: async () => ({ data: { result: { edges: [] } }, errors: [{ message: "a part failed" }] }) });
  expect(await rejects(() => adapter.collection("Book").getAll(), "a partial answer")).toMatchObject({ code: "GRAPHQL_ERROR" });
});

it("refuses an introspection of a wrong form", () => {
  const schema = (types: unknown[], more = {}) => ({ __schema: { queryType: null, types, ...more } });
  expect(graphqlSchemaOf(schema([]))).toEqual({ types: new Map() });
  const field = (type: unknown) => schema([{ kind: "OBJECT", name: "A", fields: [{ name: "a", type }] }]);
  for (const [data, text] of [
    [null, "no data"],
    [{}, "no __schema"],
    [schema([1]), "a type is not an object"],
    [schema([{ kind: "OBJECT" }]), "a type has no name"],
    [schema([], { queryType: {} }), "queryType has no name"],
    [field({ kind: "LIST", name: null }), "a type is not an object"],
    [field({ name: "Int" }), "a type has no kind"],
  ] as const) expect(() => graphqlSchemaOf(data)).toThrow(`The introspection of the service has a wrong form: ${text}`);
});

it("gives the same rows as a store in memory, for each query", async () => {
  const cell = <T>(value: fc.Arbitrary<T>) => fc.option(value, { nil: undefined });
  const book = fc.record({ title: fc.constantFrom("a", "b", "B", "é"), pages: cell(fc.integer({ min: 0, max: 4 })), genre: cell(fc.constantFrom("NOVEL", "ESSAY")), authorId: cell(fc.constantFrom("7", "8")) });
  const operator = fc.constantFrom("$eq", "$gt", "$gte", "$lt", "$lte");
  const condition = fc.oneof(
    fc.tuple(fc.constant("book.pages"), operator, fc.oneof(fc.integer({ min: 0, max: 4 }), fc.constant(1.5))),
    fc.tuple(fc.constant("book.title"), operator, fc.constantFrom("a", "b", "é")),
    fc.tuple(fc.constantFrom("book.title", "book.author", "book._id"), fc.constant("$in"), fc.subarray(["a", "b", "7", "8", "b0", "b1"])),
    fc.tuple(fc.constant("book.genre"), fc.constant("$eq"), fc.constantFrom("NOVEL", "POEM")),
    fc.tuple(fc.constant("book._id"), fc.constant("$eq"), fc.constantFrom("b0", "b9")),
  );
  await fc.assert(
    fc.asyncProperty(fc.array(book, { maxLength: 7 }), fc.array(condition, { minLength: 1, maxLength: 4 }), async (list, conditions) => {
      const books = list.map((one, index) => ({ ...one, id: `b${index}` }));
      const { store } = opened(library(books));
      const memory = memoryAdapter();
      const local = openDatastore({ catalog: CATALOG, adapter: { ...memory, capabilities: { ...memory.capabilities, "type-rows": store.capabilities["type-rows"] } } });
      for (const id of ["7", "8"]) await local.collection("author").set(id, { id, values: {} });
      for (const { id, authorId, ...cells } of books) await local.collection("book").set(id, bookRow(id, Object.fromEntries(Object.entries({ ...cells, author: authorId }).filter(([, value]) => value !== undefined))));
      const query = { from: { table: "book" }, where: { $and: conditions.map(([column, name, value]) => ({ [column]: { [name]: value } })) }, order: [{ column: "book._id" }], select: [{ column: "book._id", as: "id" }, { column: "book.author", as: "author" }] };
      expect(await rowsOf(store, query)).toEqual(await rowsOf(local, query));
    }),
    { seed: 17, numRuns: 150 },
  );
});
