/**
 * The tests of the GraphQL face. A GraphQL query and the same query in SQL give the same rows. A field that the caller cannot
 * read is in no part of an answer. A request above a limit reads no row.
 */

import { parseSql } from "@mark1russell7/coeval/query";
import { rejects } from "@mark1russell7/rigor-testkit";
import { getIntrospectionQuery } from "graphql";
import { describe, expect, it } from "vitest";
import { CORPUS, CORPUS_ROWS } from "../../test/query-corpus.js";
import type { Catalog } from "../catalog/index.js";
import { openDatastore, type Datastore, type DatastoreWrite, type StoreAdapter } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { sqliteAdapter } from "../sqlite/index.js";
import { CONTRACT_CATALOG, row } from "../testing/fixtures.js";
import { graphqlSchemaText, runGraphql, type GraphqlAnswer, type GraphqlLimits, type GraphqlRequest, type GraphqlStore } from "./index.js";

const set = (table: string, id: string, cells: Readonly<Record<string, unknown>>): DatastoreWrite => ({ type: "set", table, id, row: row(id, cells) });

const LINKED: readonly DatastoreWrite[] = [
  set("notes", "n1", { text: "One", person: "p1" }),
  set("badges", "b1", { code: "A-1", person: "p1" }),
  set("teams", "x1", { title: "Roots" }),
  set("teams", "x2", { title: "Leaves" }),
  set("members", "m1", { left: "p1", right: "x1" }),
  set("members", "m2", { left: "p2", right: "x1" }),
  set("members", "m3", { left: "p1", right: "x2" }),
];

const filled = async (adapter: StoreAdapter = memoryAdapter(), catalog: Catalog = CONTRACT_CATALOG): Promise<Datastore> => {
  const store = openDatastore({ catalog, adapter });
  await store.write([...CORPUS_ROWS, ...LINKED]);
  return store;
};

type May = GraphqlStore["may"];
const ALL: May = () => true;
/** This function gives a store for a caller. The class of the store has its methods on the object, so a copy keeps them. */
const forCaller = (store: Datastore, may: May = ALL, limits: GraphqlLimits = {}): GraphqlStore => ({ ...store, catalog: store.catalog, may, limits });
/** A caller who cannot see the names in `hidden`: `people` is a table, and `people.age` is a column. */
const without =
  (...hidden: readonly string[]): May =>
  (_use, table, column) =>
    !hidden.includes(column === undefined ? table.name : `${table.name}.${column.name}`);
const reader: May = (use) => use === "read";

const ask = async (store: GraphqlStore, query: string, variables?: GraphqlRequest["variables"]): Promise<GraphqlAnswer> => (await runGraphql(store, { query, variables }, "query")).answer;
const change = async (store: GraphqlStore, query: string): Promise<GraphqlAnswer> => (await runGraphql(store, { query }, "mutation")).answer;
const codes = ({ errors = [] }: GraphqlAnswer): string[] => errors.map(({ extensions }) => extensions.code);
/** This function counts the queries that a store gets. */
const counted = (store: Datastore, may: May = ALL, limits: GraphqlLimits = {}): { readonly store: GraphqlStore; readonly queries: unknown[] } => {
  const queries: unknown[] = [];
  return { queries, store: { ...forCaller(store, may, limits), query: (query) => (queries.push(query), store.query(query)) } };
};

const sqlRows = async (store: Datastore, sql: string): Promise<unknown> => {
  const parsed = parseSql(sql);
  if (!parsed.ok) throw new Error(JSON.stringify(parsed));
  const answer = await store.query(parsed.query);
  if (!answer.ok) throw new Error(JSON.stringify(answer));
  return answer.rows;
};

/** A GraphQL query and the same query in SQL. The fields of a link have a name with `_` in SQL. */
const SAME: readonly (readonly [words: string, graphql: string, sql: string])[] = [
  ["all rows of a table", "{ people { id: _id name age born active page } }", "select _id as id, name as name, age as age, born as born, active as active, page as page from people order by _id"],
  ["a filter with two conditions", '{ people(where: { age: { gte: 24 }, active: { ne: false } }) { id: _id } }', "select _id as id from people where age >= 24 and (active <> false or active is null) order by _id"],
  ["one of two conditions", '{ people(where: { _or: [{ name: { eq: "Ada" } }, { age: { lt: 0 } }] }) { name } }', "select name as name from people where name = 'Ada' or age < 0 order by _id"],
  ["an empty cell", "{ people(where: { age: { exists: false } }) { name } }", "select name as name from people where age is null order by _id"],
  ["an order from the end with a limit", "{ people(order: [{ column: age, direction: desc }], limit: 3) { name age } }", "select name as name, age as age from people order by age desc, _id limit 3"],
  ["the row of a link", "{ tasks(where: { owner: { exists: true } }) { title owner { name } } }", "select t.title as title, p.name as owner_name from tasks t join people p on t.owner = p._id order by t._id"],
];

/** This function gives the rows of an answer with one level: the fields of a link have the name of the link before them. */
const flat = (answer: GraphqlAnswer): unknown => {
  expect(answer.errors).toBeUndefined();
  const [rows] = Object.values(answer.data!) as [readonly Readonly<Record<string, unknown>>[]];
  return rows.map((one) => Object.fromEntries(Object.entries(one).flatMap(([name, value]) => (value !== null && typeof value === "object" ? Object.entries(value).map(([inner, cell]) => [`${name}_${inner}`, cell]) : [[name, value]]))));
};

describe.each<[string, () => StoreAdapter]>([
  ["memory", () => memoryAdapter()],
  ["SQLite", () => sqliteAdapter({ catalog: CONTRACT_CATALOG })],
])("the GraphQL face of a store in %s", (_name, adapter) => {
  it.each(SAME)("gives the same rows as SQL: %s", async (_words, graphql, sql) => {
    const store = await filled(adapter());
    const rows = flat(await ask(forCaller(store), graphql));
    expect(rows).toEqual(await sqlRows(store, sql));
    expect(rows).not.toEqual([]);
  });

  it("gives the same rows as the query document for each filter of the corpus", async () => {
    const store = await filled(adapter());
    let count = 0;
    const own = (filter: Readonly<Record<string, unknown>>): Record<string, unknown> =>
      Object.fromEntries(
        Object.entries(filter).map(([key, value]) => {
          if (key.startsWith("$")) return [`_${key.slice(1)}`, (value as Readonly<Record<string, unknown>>[]).map(own)];
          const condition = value !== null && typeof value === "object" ? Object.entries(value) : [["$eq", value]];
          return [key.slice("people.".length), Object.fromEntries(condition.map(([operator, operand]) => [(operator as string).slice(1), operand]))];
        }),
      );
    for (const [name, query] of Object.entries(CORPUS)) {
      const { where, compute, group, joins, from } = query as { readonly where?: Readonly<Record<string, unknown>>; readonly compute?: unknown; readonly group?: unknown; readonly joins?: unknown; readonly from: { readonly table: string } };
      // The filter `$not` is inside a condition, and GraphQL has `_nor` for it.
      if (where === undefined || compute !== undefined || group !== undefined || joins !== undefined || from.table !== "people" || JSON.stringify(where).includes("$not")) continue;
      const known = await store.query({ format: "query/1", from: { table: "people" }, where, order: [{ column: "people._id" }], select: [{ column: "people._id", as: "id" }] });
      expect(await ask(forCaller(store), "query ($where: people_filter) { people(where: $where) { id: _id } }", { where: own(where) }), name).toEqual({ data: { people: known.ok && known.rows } });
      count++;
    }
    expect(count).toBeGreaterThan(15);
  });

  it("gives the lists of each link, with one query for each list and not for each row", async () => {
    const { store, queries } = counted(await filled(adapter()));
    const query = `{
      people(where: { _id: { in: ["p1", "p2", "p3"] } }) {
        name
        owned(order: [{ column: points }], limit: 1) { title helper { name } }
        badge { code }
        teams { title members { _id } }
      }
    }`;
    expect(await ask(store, query)).toEqual({
      data: {
        people: [
          { name: "Ada", owned: [{ title: "Water", helper: { name: "ada" } }], badge: { code: "A-1" }, teams: [{ title: "Roots", members: [{ _id: "p1" }, { _id: "p2" }] }, { title: "Leaves", members: [{ _id: "p1" }] }] },
          { name: "ada", owned: [{ title: null, helper: null }], badge: null, teams: [{ title: "Roots", members: [{ _id: "p1" }, { _id: "p2" }] }] },
          { name: "ada ", owned: [], badge: null, teams: [] },
        ],
      },
    });
    expect(queries).toHaveLength(6);
  });

  it("adds, changes and deletes a row", async () => {
    const store = await filled(adapter());
    const face = forCaller(store);
    expect(await change(face, 'mutation { people_add(_id: "p20", values: { name: "Eve", age: 3, born: "2020-02-29", page: null }) { _id name age born page } }')).toEqual({ data: { people_add: { _id: "p20", name: "Eve", age: 3, born: "2020-02-29", page: null } } });
    expect(await change(face, 'mutation { tasks_add(_id: "t20", values: { title: "Sow", owner: "p20" }) { owner { name } } }')).toEqual({ data: { tasks_add: { owner: { name: "Eve" } } } });
    expect(await change(face, 'mutation { people_change(_id: "p20", values: { age: null }) { name age owned { title } } }')).toEqual({ data: { people_change: { name: "Eve", age: null, owned: [{ title: "Sow" }] } } });
    expect(await change(face, 'mutation { people_change(_id: "p99", values: { age: 1 }) { name } }')).toEqual({ data: { people_change: null } });
    expect(await change(face, 'mutation { a: tasks_delete(_id: "t20") b: tasks_delete(_id: "t20") c: people_delete(_id: "p20") }')).toEqual({ data: { a: true, b: false, c: true } });
    expect((await store.collection("people").get("p20")) ?? undefined).toBeUndefined();
  });

  it("refuses a write that breaks a rule, and names the field", async () => {
    const store = await filled(adapter());
    const face = forCaller(store);
    const taken = await change(face, 'mutation { people_add(_id: "p1", values: { name: "Other" }) { _id } }');
    expect([taken.data, codes(taken)]).toEqual([{ people_add: null }, ["ROW_EXISTS"]]);
    expect((await store.collection("people").get("p1"))!.values).toMatchObject({ s_name: "Ada" });
    expect(await change(face, 'mutation { people_add(_id: "p21", values: { age: 1 }) { _id } }')).toMatchObject({ data: { people_add: null }, errors: [{ path: ["people_add"], extensions: { code: "BAD_ROWS", problems: [{ field: "name" }] } }] });
    expect(codes(await change(face, 'mutation { people_delete(_id: "p1") }'))).toEqual(["BAD_ROWS"]);
    expect(codes(await change(face, 'mutation { people_add(_id: "", values: { name: "x" }) { _id } }'))).toEqual(["BAD_ROWS"]);
    expect(await store.collection("people").has("p21")).toBe(false);
  });
});

describe("the rights of a caller", () => {
  it("keep a hidden column and a hidden table out of the schema, the answer, the filter, the order and the introspection", async () => {
    const face = forCaller(await filled(), without("people.age", "tasks", "members.right", "badges.person"));
    const schema = graphqlSchemaText(face)!;
    expect(schema).toContain("type people ");
    for (const hidden of [/\bage\b/, /tasks/, /owned/, /helped/, /\bright\b/, /\bbadge\b/]) expect(schema).not.toMatch(hidden);
    // The step from people to teams needs the two columns of the join table.
    for (const query of [
      "{ people { age } }",
      "{ people(where: { age: { gt: 1 } }) { name } }",
      "{ people(order: [{ column: age }]) { name } }",
      "{ people { owned { title } } }",
      "{ people { teams { title } } }",
      "{ people { badge { code } } }",
      "{ tasks { title } }",
    ]) {
      const answer = await ask(face, query);
      expect([answer.data, [...new Set(codes(answer))]], query).toEqual([undefined, ["BAD_REQUEST"]]);
    }
    const introspection = JSON.stringify(await ask(face, getIntrospectionQuery()));
    expect(introspection).toContain('"people"');
    expect(introspection).not.toMatch(/"age"|"tasks/);
    expect(await ask(face, '{ people(where: { name: { eq: "Ada" } }) { name } }')).toEqual({ data: { people: [{ name: "Ada" }] } });
  });

  it("give no mutation to a caller who only reads, and keep the hidden cells of a changed row", async () => {
    const store = await filled();
    expect(graphqlSchemaText(forCaller(store, reader))).not.toContain("Mutation");
    expect(codes(await change(forCaller(store, reader), 'mutation { people_delete(_id: "p3") }'))).toEqual(["BAD_REQUEST"]);

    const some = forCaller(store, (use, table, column) => (use === "write" ? table.name === "people" && column?.name !== "born" : without("people.age")(use, table, column)));
    expect(codes(await change(some, 'mutation { people_change(_id: "p1", values: { born: "2000-01-01" }) { _id } }'))).toEqual(["BAD_REQUEST"]);
    expect(codes(await change(some, 'mutation { people_change(_id: "p1", values: { age: 1 }) { _id } }'))).toEqual(["BAD_REQUEST"]);
    expect(codes(await change(some, 'mutation { tasks_delete(_id: "t4") }'))).toEqual(["BAD_REQUEST"]);
    expect(await change(some, 'mutation { people_change(_id: "p1", values: { name: "Ada L." }) { name born } }')).toEqual({ data: { people_change: { name: "Ada L.", born: "1990-12-10" } } });
    expect((await store.collection("people").get("p1"))!.values).toEqual({ s_name: "Ada L.", s_age: 36, s_born: "1990-12-10", s_active: true, s_page: "https://example.com/ada" });
  });

  it("do not name a hidden column in the error of a write", async () => {
    const answer = await change(forCaller(await filled(), without("people.name")), 'mutation { people_add(_id: "p22", values: { age: 1 }) { _id } }');
    expect(codes(answer)).toEqual(["BAD_ROWS"]);
    expect(JSON.stringify(answer)).not.toContain("name");
  });

  it("give no schema to a caller who can read no table", async () => {
    const face = forCaller(await filled(), () => false);
    expect(graphqlSchemaText(face)).toBeUndefined();
    expect(codes(await ask(face, "{ people { name } }"))).toEqual(["NO_TABLE"]);
  });
});

describe("the limits of a request", () => {
  const deep = "{ people { owned { helper { owned { helper { owned { helper { owned { title } } } } } } } } }";
  const spread = "query { people { ...a } } fragment a on people { owned { ...b } } fragment b on tasks { helper { owned { helper { owned { helper { owned { title } } } } } } }";
  const inline = "{ people { ... on people { owned { ... { helper { owned { helper { owned { helper { owned { title } } } } } } } } } } }";
  const endless = "query { people { ...a } } fragment a on people { owned { helper { ...a } } }";

  it.each([["a deep list", deep], ["a deep fragment", spread], ["a deep inline fragment", inline], ["a fragment in itself", endless]])("refuse %s before a read", async (_words, query) => {
    const { store, queries } = counted(await filled());
    const answer = await ask(store, query);
    expect([answer.data, codes(answer)]).toEqual([undefined, ["TOO_DEEP"]]);
    expect(queries).toEqual([]);
  });

  it("permit a request at the limit, and take the limit of the host", async () => {
    const store = await filled();
    const query = "{ people { owned { helper { name } } } }";
    expect((await runGraphql(forCaller(store, ALL, { depth: 4 }), { query }, "query")).depth).toBe(4);
    expect(codes(await ask(forCaller(store, ALL, { depth: 4 }), query))).toEqual([]);
    expect(codes(await ask(forCaller(store, ALL, { depth: 3 }), query))).toEqual(["TOO_DEEP"]);
  });

  it("refuse too many fields, also of fragments that double each other", async () => {
    const { store, queries } = counted(await filled());
    const doubled = Array.from({ length: 40 }, (_, index) => `fragment f${index} on people { ...f${index + 1} ...f${index + 1} }`).join(" ");
    expect(codes(await ask(store, `{ people { ...f0 } } ${doubled} fragment f40 on people { name }`))).toEqual(["TOO_LARGE"]);
    expect(codes(await ask(store, `{ ${Array.from({ length: 300 }, (_, index) => `a${index}: people { name }`).join(" ")} }`))).toEqual(["TOO_LARGE"]);
    expect(codes(await ask(store, `{ ${"people { name } ".repeat(2000)} }`))).toEqual(["BAD_SYNTAX"]);
    expect(queries).toEqual([]);
  });

  it("refuse a request that reads too many rows, and cut no list in silence", async () => {
    const store = await filled();
    expect((await ask(forCaller(store, ALL, { rows: 9 }), "{ people { name } }")).errors).toBeUndefined();
    const answer = await ask(forCaller(store, ALL, { rows: 8 }), "{ people { name } }");
    expect([answer.data, codes(answer)]).toEqual([null, ["TOO_MANY_ROWS"]]);
    // The rows of each list of the request are in one count.
    expect(codes(await ask(forCaller(store, ALL, { rows: 12 }), "{ people { name } tasks { title } }"))).toEqual(["TOO_MANY_ROWS"]);
    expect(codes(await ask(forCaller(store, ALL, { rows: 8 }), "{ people(limit: 8) { name } }"))).toEqual([]);
    expect((await runGraphql(forCaller(store), { query: "{ people { name owned { title } } }" }, "query")).rows).toBe(13);
  });

  it("refuse a deep introspection, and permit the one of the tools", async () => {
    const face = forCaller(await filled());
    expect((await ask(face, getIntrospectionQuery())).errors).toBeUndefined();
    const types = (depth: number): string => (depth === 0 ? "name" : `name fields { type { ${types(depth - 1)} } }`);
    expect(codes(await ask(face, `{ __schema { types { ${types(6)} } } }`))).toContain("BAD_REQUEST");
  });
});

describe("a request", () => {
  it("reads the links of more rows than one list of the filter language has", async () => {
    const store = await filled();
    const ids = Array.from({ length: 600 }, (_, index) => `q${String(index).padStart(3, "0")}`);
    await store.write(ids.flatMap((id) => [set("people", id, { name: id }), set("tasks", `t-${id}`, { title: id, owner: id })]));
    const answer = await ask(forCaller(store), '{ people(where: { _id: { gte: "q" } }) { name owned { title owner { name } } } }');
    expect(answer).toEqual({ data: { people: ids.map((id) => ({ name: id, owned: [{ title: id, owner: { name: id } }] })) } });
  });

  it("has variables, aliases, fragments and conditions", async () => {
    const face = forCaller(await filled());
    const query = `query One($id: ID!, $more: Boolean!) {
      first: people(where: { _id: { eq: $id } }) { ...own owned { title } owned { points } age @include(if: $more) born @skip(if: $more) __typename }
      tasks(limit: 1) { ... @include(if: $more) { title } }
    }
    query Two { people { name } }
    fragment own on people { called: name }`;
    const run = async (operationName: string | undefined, variables: Readonly<Record<string, unknown>>): Promise<GraphqlAnswer> => (await runGraphql(face, { query, variables, operationName }, "query")).answer;
    expect(await run("One", { id: "p1", more: true })).toEqual({ data: { first: [{ called: "Ada", owned: [{ title: "Dig", points: 5 }, { title: "Water", points: 2 }], age: 36, __typename: "people" }], tasks: [{ title: "Dig" }] } });
    expect(await run("One", { id: "p1", more: false })).toMatchObject({ data: { first: [{ born: "1990-12-10" }], tasks: [{}] } });
    for (const [name, variables] of [[undefined, {}], ["Three", {}], ["One", {}]] as const) expect(codes(await run(name, variables)), String(name)).toContain("BAD_REQUEST");
  });

  it("gives each error with its place and its code", async () => {
    const face = forCaller(await filled());
    expect(await ask(face, "{ people { name }")).toMatchObject({ errors: [{ locations: [{ line: 1, column: 18 }], extensions: { code: "BAD_SYNTAX" } }] });
    expect(await ask(face, "{\n  people { nam }\n}")).toMatchObject({ errors: [{ locations: [{ line: 2, column: 12 }], extensions: { code: "BAD_REQUEST" } }] });
    expect(codes(await ask(face, 'mutation { people_delete(_id: "p1") }'))).toEqual(["NOT_PERMITTED"]);
    expect(codes(await change(face, "{ people { name } }"))).toEqual(["NOT_PERMITTED"]);
    for (const args of ["limit: 0", "limit: -1", "limit: 10001", "where: { name: null }", 'where: { born: { eq: "2020-02-30" } }', "where: { _or: [] }"]) {
      expect(codes(await ask(face, `{ people(${args}) { name } }`)), args).toEqual(["BAD_REQUEST"]);
    }
    expect((await ask(face, "{ people(where: {}, limit: 1) { name } }")).errors).toBeUndefined();
    expect((await ask(face, "{ people(where: { name: {} }, limit: 1) { name } }")).errors).toBeUndefined();
  });

  it("throws a fault of the store, and does not hide it in the answer", async () => {
    const store = await filled();
    const fault = new Error("the disk is gone");
    const broken: GraphqlStore = { ...forCaller(store), query: () => Promise.reject(fault) };
    expect(await rejects(() => ask(broken, "{ people { name } }"), "a fault of a read")).toBe(fault);
  });

  it("gives the code of a conflict and of a store that is open for reads only", async () => {
    const store = await filled();
    const data = store.data("people");
    const conflict = Object.assign(new Error("changed"), { code: "VERSION_CONFLICT" });
    const face: GraphqlStore = { ...forCaller(store), data: () => ({ ...data, patch: () => Promise.reject(conflict) }) };
    expect(codes(await change(face, 'mutation { people_change(_id: "p1", values: { age: 1 }) { _id } }'))).toEqual(["VERSION_CONFLICT"]);
    const adapter = memoryAdapter();
    const closed = openDatastore({ catalog: CONTRACT_CATALOG, adapter: { ...adapter, readOnly: "A copy." } });
    expect(codes(await change(forCaller(closed), 'mutation { people_add(_id: "p1", values: { name: "x" }) { _id } }'))).toEqual(["READ_ONLY"]);
  });
});

describe("the names of a schema", () => {
  const table = (id: string, name: string) => ({ id: `tbl-${id.padEnd(10, "0")}`, name, title: name, kind: "table" as const, stored: id });
  const column = (owner: string, id: string, name: string, order: number, type = "text") => ({ id: `col-${id.padEnd(10, "0")}`, table: `tbl-${owner.padEnd(10, "0")}`, name, stored: id, type, order });

  it("take the place of a character that GraphQL does not permit, and stay different", async () => {
    const catalog: Catalog = {
      workspace: "names",
      tables: [table("one", "plant-list"), table("two", "Big Table"), table("three", "query")],
      columns: [column("one", "a", "first name", 0), column("one", "b", "first_name", 1), column("one", "c", "true", 2), column("one", "d", "é", 3), column("one", "e", "2nd", 4), column("one", "f", "__x", 5), column("one", "g", "body", 6, "json"), column("three", "h", "text", 0)],
      links: [],
    };
    const store = openDatastore({ catalog, adapter: memoryAdapter() });
    await store.write([{ type: "set", table: "plant-list", id: "1", row: { id: "1", values: { a: "A", b: "B", c: "C", d: "D", e: "E", f: "F", g: [1] } } }]);
    const face = forCaller(store);
    expect(await ask(face, "{ plant_list(order: [{ column: true_ }, { column: first_name_ }], where: { first_name_: { eq: \"B\" } }) { first_name first_name_ true x _2nd _x } }")).toEqual({ data: { plant_list: [{ first_name: "A", first_name_: "B", true: "C", x: "D", _2nd: "E", _x: "F" }] } });
    const schema = graphqlSchemaText(face)!;
    // `query/1` cannot read a table with a space in its name, or a cell of the type json.
    expect(schema).not.toMatch(/Big|body/);
  });

  it("are in the text of the schema, with the links and the mutations", async () => {
    expect(graphqlSchemaText(forCaller(await filled(), without("documents", "teams", "members", "badges", "notes", "people.page", "people.born", "people.active")))).toMatchInlineSnapshot(`
      "type Query {
        """people"""
        people(
          where: people_filter

          """The rows with equal cells have the order of their ids"""
          order: [people_order!]

          """
          The most rows for each parent. Without it, the field gives all the rows
          """
          limit: Int
        ): [people!]!

        """tasks"""
        tasks(
          where: tasks_filter

          """The rows with equal cells have the order of their ids"""
          order: [tasks_order!]

          """
          The most rows for each parent. Without it, the field gives all the rows
          """
          limit: Int
        ): [tasks!]!
      }

      """people"""
      type people {
        _id: ID!
        name: String!
        age: Float
        owned(
          where: tasks_filter

          """The rows with equal cells have the order of their ids"""
          order: [tasks_order!]

          """
          The most rows for each parent. Without it, the field gives all the rows
          """
          limit: Int
        ): [tasks!]!
        helped(
          where: tasks_filter

          """The rows with equal cells have the order of their ids"""
          order: [tasks_order!]

          """
          The most rows for each parent. Without it, the field gives all the rows
          """
          limit: Int
        ): [tasks!]!
      }

      """tasks"""
      type tasks {
        _id: ID!
        title: String
        points: Float
        owner: people
        helper: people
      }

      """
      The conditions of a row. Each one must be true. A condition of a link is on the id of its row
      """
      input tasks_filter {
        _id: ID_filter
        title: String_filter
        points: Float_filter
        owner: ID_filter
        helper: ID_filter
        _and: [tasks_filter!]
        _or: [tasks_filter!]
        _nor: [tasks_filter!]
      }

      """The conditions of a cell. Each one must be true"""
      input ID_filter {
        eq: ID
        ne: ID
        gt: ID
        gte: ID
        lt: ID
        lte: ID
        in: [ID]
        nin: [ID]
        exists: Boolean
      }

      """The conditions of a cell. Each one must be true"""
      input String_filter {
        eq: String
        ne: String
        gt: String
        gte: String
        lt: String
        lte: String
        in: [String]
        nin: [String]
        exists: Boolean
      }

      """The conditions of a cell. Each one must be true"""
      input Float_filter {
        eq: Float
        ne: Float
        gt: Float
        gte: Float
        lt: Float
        lte: Float
        in: [Float]
        nin: [Float]
        exists: Boolean
      }

      input tasks_order {
        column: tasks_column!
        direction: order_direction = asc
      }

      enum tasks_column {
        _id
        title
        points
        owner
        helper
      }

      enum order_direction {
        asc
        desc
      }

      """
      The conditions of a row. Each one must be true. A condition of a link is on the id of its row
      """
      input people_filter {
        _id: ID_filter
        name: String_filter
        age: Float_filter
        _and: [people_filter!]
        _or: [people_filter!]
        _nor: [people_filter!]
      }

      input people_order {
        column: people_column!
        direction: order_direction = asc
      }

      enum people_column {
        _id
        name
        age
      }

      type Mutation {
        """Add a row. A row with the same id refuses the call"""
        people_add(_id: ID!, values: people_values!): people

        """
        Change some cells of a row, and give the new row. It gives null when no row has the id
        """
        people_change(_id: ID!, values: people_values!): people

        """
        Remove a row, and tell if it was there. The delete rules of the links apply
        """
        people_delete(_id: ID!): Boolean!

        """Add a row. A row with the same id refuses the call"""
        tasks_add(_id: ID!, values: tasks_values!): tasks

        """
        Change some cells of a row, and give the new row. It gives null when no row has the id
        """
        tasks_change(_id: ID!, values: tasks_values!): tasks

        """
        Remove a row, and tell if it was there. The delete rules of the links apply
        """
        tasks_delete(_id: ID!): Boolean!
      }

      """
      The new cells of a row. The value null makes a cell empty. The value of a link is the id of its row
      """
      input people_values {
        name: String
        age: Float
      }

      """
      The new cells of a row. The value null makes a cell empty. The value of a link is the id of its row
      """
      input tasks_values {
        title: String
        points: Float
        owner: ID
        helper: ID
      }"
    `);
  });
});
