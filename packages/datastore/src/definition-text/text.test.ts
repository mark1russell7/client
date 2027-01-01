/**
 * The tests of the definition texts: the same change in three languages gives the same typed changes, a text of a catalog
 * gives the catalog back, and a wrong text gives its line and the reason.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { catalogOf, catalogs, fullCatalogs } from "../../test/arbitraries.js";
import { applyChanges, checkCatalog, isLive, type Catalog, type SchemaChange } from "../catalog/index.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { draftOf } from "./draft.js";
import { DEFINITION_LANGUAGES, MAX_DEFINITION_TEXT, planOfText, textOfCatalog, type DefinitionLanguage, type DefinitionPlan } from "./index.js";

const EMPTY: Catalog = { workspace: "contract", tables: [], columns: [], links: [] };
const [PEOPLE, TASKS, NOTES] = ["tbl-people0000", "tbl-tasks00000", "tbl-notes00000"];

/** This function gives a plan with no problem. */
const good = (plan: DefinitionPlan): Extract<DefinitionPlan, { ok: true }> => {
  if (!plan.ok) throw new Error(`the text has problems: ${JSON.stringify(plan.problems)}`);
  return plan;
};

/** This function changes the text of the fixture catalog, as a person does. Each old part is in the text one time. */
function edited(language: DefinitionLanguage, edits: readonly (readonly [string, string])[], catalog = CONTRACT_CATALOG): string {
  let { text } = textOfCatalog(language, catalog);
  for (const [from, to] of edits) {
    expect(text.split(from), from).toHaveLength(2);
    text = text.replace(from, () => to);
  }
  return text;
}

/** The parts of a catalog that a text shows, by name. */
const shownIn = (catalog: Catalog) =>
  draftOf(catalog)
    .map(({ name, title, columns }) => ({ name, title, columns: columns.map(({ name: own, type, required, link }) => ({ name: own, type, required, link })) }))
    .sort((a, b) => (a.name < b.name ? -1 : 1));

type Edits = readonly (readonly [string, string])[];

/** The same change in each language, and the typed changes. An id that starts with `new` is of a new record. */
const SAME: readonly { name: string; graphql: Edits; sql: string; json: Edits; ops: readonly Partial<SchemaChange>[] }[] = [
  {
    name: "a new table with a link",
    graphql: [["type documents {", 'type plants {\n  title: String!\n  owner: people! @link(back: "plants", onDelete: cascade)\n  height: Float\n}\n\ntype documents {']],
    sql: "CREATE TABLE plants (title text NOT NULL, owner text NOT NULL CONSTRAINT plants REFERENCES people ON DELETE CASCADE, height numeric);",
    json: [['    "documents": {', '    "plants": {"type": "object", "properties": {"title": {"type": "string"}, "owner": {"$ref": "#/$defs/people", "x-link": {"back": "plants", "onDelete": "cascade"}}, "height": {"type": "number"}}, "required": ["title", "owner"]},\n    "documents": {']],
    ops: [{ op: "add-table", name: "plants", title: "plants" }, { op: "add-column", name: "title", type: "text", required: true }, { op: "add-link", cardinality: "one-to-many", onDelete: "cascade" }, { op: "set-column", required: true }, { op: "add-column", name: "height", type: "number" }],
  },
  {
    name: "a link with no more parts",
    graphql: [["  text: String\n", "  text: String\n  about: tasks\n"], ["  person: people @link(back: \"notes\", onDelete: cascade)\n", ""], ["  about: tasks\n", '  person: people @link(back: "notes", onDelete: cascade)\n  about: tasks\n']],
    sql: "ALTER TABLE notes ADD about text REFERENCES tasks",
    json: [['"person": {"$ref":"#/$defs/people","x-link":{"back":"notes","onDelete":"cascade"}}', '"person": {"$ref":"#/$defs/people"}, "about": {"$ref":"#/$defs/tasks"}']],
    ops: [{ op: "add-link", cardinality: "one-to-many", onDelete: "refuse", left: { table: TASKS!, name: "notes" } }],
  },
  {
    name: "a new column of each kind",
    graphql: [["  page: Link\n", '  page: Link\n  size: Int\n  day: Date\n  open: Boolean\n  site: Link\n  photo: Cell @type(name: "file")\n']],
    sql: 'ALTER TABLE people ADD COLUMN size int, ADD day date, ADD COLUMN open bool, ADD COLUMN site link; ALTER TABLE people ADD photo "file"',
    json: [['"page": {"type":"string","format":"uri"}', '"page": {"type":"string","format":"uri"}, "size": {"type": "integer"}, "day": {"type": "string", "format": "date"}, "open": {"type": "boolean"}, "site": {"type": "string", "format": "uri"}, "photo": {"x-type": "file"}']],
    ops: [["size", "number"], ["day", "date"], ["open", "yes-no"], ["site", "link"], ["photo", "file"]].map(([name, type]) => ({ op: "add-column", table: PEOPLE!, name: name!, type: type! })),
  },
  {
    name: "a rename of a table and a column",
    graphql: [["type people {", 'type persons @was(name: "people") {'], ["  born: Date", '  birthday: Date @was(name: "born")'], ["owner: people", "owner: persons"], ["helper: people", "helper: persons"], ['person: people @link(back: "notes"', 'person: persons @link(back: "notes"'], ['person: people @link(back: "badge"', 'person: persons @link(back: "badge"']],
    sql: "ALTER TABLE people RENAME TO persons; ALTER TABLE persons RENAME COLUMN born TO birthday;",
    json: [['"people": {', '"persons": {"x-was": "people",'], ['"born": {', '"birthday": {"x-was": "born",'], ['#/$defs/people","x-link":{"back":"owned"', '#/$defs/persons","x-link":{"back":"owned"'], ['#/$defs/people","x-link":{"back":"helped"', '#/$defs/persons","x-link":{"back":"helped"'], ['#/$defs/people","x-link":{"back":"notes"', '#/$defs/persons","x-link":{"back":"notes"'], ['#/$defs/people","x-link":{"back":"badge"', '#/$defs/persons","x-link":{"back":"badge"']],
    ops: [{ op: "rename-table", table: PEOPLE!, name: "persons" }, { op: "rename-column", name: "birthday" }],
  },
  {
    name: "a title",
    graphql: [["type people {", '"The \\"team\\", and it\'s good"\ntype people {']],
    sql: "COMMENT ON TABLE people IS 'The \"team\", and it''s good'",
    json: [['"people": {', '"people": {"title": "The \\"team\\", and it\'s good",']],
    ops: [{ op: "rename-table", table: PEOPLE!, name: "people", title: "The \"team\", and it's good" }],
  },
  {
    name: "a type and the required cells",
    graphql: [["  name: String!", "  name: String"], ["  age: Float", "  age: String!"]],
    sql: "ALTER TABLE people ALTER COLUMN name DROP NOT NULL, ALTER age SET DATA TYPE varchar, ALTER COLUMN age SET NOT NULL",
    json: [['"required": ["name"]', '"required": ["age"]'], ['"age": {"type":"number"}', '"age": {"type":"string"}']],
    ops: [{ op: "set-column", required: false }, { op: "set-column", type: "text", required: true }],
  },
  {
    name: "a rule, a cardinality and a name of a link",
    graphql: [['owner: people @link(back: "owned", onDelete: refuse)', 'owner: people @link(back: "mine", one: true, onDelete: cascade)']],
    sql: "ALTER TABLE tasks ADD CONSTRAINT mine FOREIGN KEY (owner) REFERENCES people ON DELETE CASCADE, ADD UNIQUE (owner)",
    json: [['"x-link":{"back":"owned","onDelete":"refuse"}', '"x-link":{"back":"mine","one":true,"onDelete":"cascade"}']],
    ops: [{ op: "rename-end", side: "left", name: "mine" }, { op: "set-link", cardinality: "one-to-one", onDelete: "cascade" }],
  },
  {
    name: "a link to a different table",
    graphql: [['helper: people @link(back: "helped", onDelete: clear)', 'helper: teams @link(back: "helped", onDelete: clear)']],
    sql: "ALTER TABLE tasks ADD FOREIGN KEY (helper) REFERENCES teams ON DELETE SET NULL",
    json: [['#/$defs/people","x-link":{"back":"helped"', '#/$defs/teams","x-link":{"back":"helped"']],
    ops: [{ op: "drop-link" }, { op: "add-link", onDelete: "clear" }],
  },
  {
    name: "a column that becomes a link, and a link that becomes a column",
    graphql: [["  title: String\n  points", "  title: teams\n  points"], ['  person: people @link(back: "notes", onDelete: cascade)', "  person: String"]],
    sql: "ALTER TABLE tasks ADD FOREIGN KEY (title) REFERENCES teams; ALTER TABLE notes ALTER COLUMN person TYPE text",
    json: [['"title": {"type":"string"},\n        "points"', '"title": {"$ref": "#/$defs/teams"},\n        "points"'], ['{"$ref":"#/$defs/people","x-link":{"back":"notes","onDelete":"cascade"}}', '{"type": "string"}']],
    ops: [{ op: "drop-link" }, { op: "drop-column" }, { op: "add-link", onDelete: "refuse" }, { op: "add-column", table: NOTES!, type: "text" }, ...[{ op: "move-column" }, { op: "move-column" }, { op: "move-column" }, { op: "move-column" }] as const],
  },
  {
    name: "a drop of a column, a link and a table",
    graphql: [["  born: Date\n", ""], ['  helper: people @link(back: "helped", onDelete: clear)\n', ""], ['type notes {\n  text: String\n  person: people @link(back: "notes", onDelete: cascade)\n}\n', ""]],
    sql: "ALTER TABLE people DROP COLUMN born; ALTER TABLE tasks DROP helper; DROP TABLE notes",
    json: [['        "born": {"type":"string","format":"date"},\n', ""], [',\n        "helper": {"$ref":"#/$defs/people","x-link":{"back":"helped","onDelete":"clear"}}', ""], ['    "notes": {\n      "type": "object",\n      "properties": {\n        "text": {"type":"string"},\n        "person": {"$ref":"#/$defs/people","x-link":{"back":"notes","onDelete":"cascade"}}\n      }\n    },\n', ""]],
    ops: [{ op: "drop-link" }, { op: "drop-link" }, { op: "drop-column" }, { op: "drop-table", table: NOTES! }],
  },
];

describe("the same change in the three languages", () => {
  it.each(SAME)("gives the same typed changes: $name", ({ graphql, sql, json, ops }) => {
    const texts = { "graphql": edited("graphql", graphql), sql, "json-schema": edited("json-schema", json) };
    const plans = DEFINITION_LANGUAGES.map((language) => good(planOfText(language, texts[language], CONTRACT_CATALOG)));
    expect(plans[0]!.changes).toMatchObject(ops);
    expect(plans[0]!.changes).toHaveLength(ops.length);
    for (const plan of plans) {
      expect(plan).toEqual(plans[0]);
      expect(plan.words).toHaveLength(ops.length);
      expect(applyChanges(CONTRACT_CATALOG, plan.changes)).toEqual({ tag: "ok", value: plan.catalog });
      expect(checkCatalog(plan.catalog).problems).toEqual([]);
      const back = applyChanges(plan.catalog, plan.undo);
      expect(back.tag === "ok" && shownIn(back.value)).toEqual(shownIn(CONTRACT_CATALOG));
    }
  });

  it("gives no change after the text is in the catalog, also with the name before a rename", () => {
    for (const { graphql, json } of SAME) {
      for (const [language, text] of [["graphql", edited("graphql", graphql)], ["json-schema", edited("json-schema", json)]] as const) {
        const { catalog } = good(planOfText(language, text, CONTRACT_CATALOG));
        expect(good(planOfText(language, text, catalog)).changes).toEqual([]);
      }
    }
  });

  it("gives a new id to a record whose id a record had before", () => {
    const { catalog } = good(planOfText("sql", "CREATE TABLE plants (title text)", CONTRACT_CATALOG));
    const [again] = good(planOfText("sql", "DROP TABLE plants; CREATE TABLE plants (title text)", catalog)).changes.filter(({ op }) => op === "add-table") as { id: string }[];
    expect(catalog.tables.map(({ id }) => id)).not.toContain(again!.id);
  });

  it("does renames that wait for each other in the correct order", () => {
    const text = edited("graphql", [["type notes {", 'type badges @was(name: "notes") {'], ["type badges {", 'type labels @was(name: "badges") {']]);
    expect(good(planOfText("graphql", text, CONTRACT_CATALOG)).words).toEqual(['Rename the table "badges" to "labels"', 'Rename the table "notes" to "badges"']);
  });

  it("does a long chain of renames, in each direction", () => {
    const names = Array.from({ length: 40 }, (_, index) => `a${index}`);
    const { catalog } = good(planOfText("sql", names.map((name) => `CREATE TABLE ${name} ();`).join(""), EMPTY));
    const shift = (from: number, to: number): string => names.map((_name, index) => `type a${index + to} @was(name: "a${index + from}")`).join("\n");
    const up = good(planOfText("graphql", shift(0, 1), catalog));
    expect(up.changes).toHaveLength(names.length);
    expect(good(planOfText("graphql", shift(1, 0), up.catalog)).changes).toHaveLength(names.length);
  });

  it("gives a name to the other side of a link when the name of the table is taken", () => {
    const { catalog } = good(planOfText("sql", "CREATE TABLE owned (a text REFERENCES people, b text REFERENCES people, owned_b text REFERENCES owned)", CONTRACT_CATALOG));
    expect(catalog.links.slice(-3).map(({ left }) => left.name)).toEqual(["owned_a", "owned_b", "owned"]);
  });

  it("moves the columns to the order of the text, and a formula stays at its place", () => {
    const formula = { id: "col-formula000", table: PEOPLE!, name: "twice", stored: "twice", type: "formula", order: 1.5, result: "number", program: { tag: "lit", value: 2 } };
    const catalog = { ...CONTRACT_CATALOG, columns: [...CONTRACT_CATALOG.columns, formula] };
    const text = edited("graphql", [["  name: String!\n  age: Float\n", "  age: Float\n  name: String!\n"]], catalog);
    const plan = good(planOfText("graphql", text, catalog));
    expect(plan.changes).toMatchObject([{ op: "move-column", order: 0 }, { op: "move-column", order: 1 }]);
    expect(textOfCatalog("graphql", catalog).kept).toEqual(["members", "people.twice"]);
  });

  it("gives different places to columns that have one place", () => {
    const catalog = { ...CONTRACT_CATALOG, columns: CONTRACT_CATALOG.columns.map((column) => ({ ...column, order: 3 })) };
    const text = edited("graphql", [["  text: String\n", ""], ['onDelete: cascade)\n', "onDelete: cascade)\n  text: String\n"]], catalog);
    expect(good(planOfText("graphql", text, catalog)).changes).toMatchObject([{ op: "move-column", order: 4 }]);
  });
});

describe("the text of a catalog", () => {
  /** A catalog with only the parts that a text shows. Each name gets an end of its own, so a name can have each character. */
  const plain = (catalog: Catalog, ends: readonly string[]): Catalog => {
    const joins = new Set(catalog.links.filter(({ cardinality }) => cardinality === "many-to-many").map(({ id }) => id));
    const tables = catalog.tables.filter(({ kind }) => kind === "table");
    const own = new Set(tables.map(({ id }) => id));
    let count = 0;
    const named = <T extends { readonly name: string }>(record: T): T => ({ ...record, name: `${record.name}${ends.length === 0 ? "" : ends[(count += 1) % ends.length]}` });
    return {
      ...catalog,
      tables: tables.map(named),
      columns: catalog.columns.filter((column) => own.has(column.table) && column.type !== "formula" && isLive(column)).map(named),
      links: catalog.links.filter((link) => !joins.has(link.id)).map((link) => ({ ...link, left: { ...link.left, name: named({ name: link.left.name! }).name } })),
    };
  };
  const ends = fc.array(fc.string({ unit: "grapheme", maxLength: 6 }).filter((end) => end.isWellFormed()), { maxLength: 5 });

  it("gives the same catalog again in each language, with names of each character", () => {
    let links = 0;
    fc.assert(
      fc.property(catalogs, ends, (drawn, own) => {
        const catalog = plain(drawn, own);
        links += catalog.links.length;
        for (const language of DEFINITION_LANGUAGES) {
          const { text, kept } = textOfCatalog(language, catalog);
          expect(kept).toEqual([]);
          const made = good(planOfText(language, text, { ...EMPTY, workspace: "w" }));
          expect(shownIn(made.catalog), text).toEqual(shownIn(catalog));
          if (language !== "sql") expect(good(planOfText(language, text, catalog)).changes, text).toEqual([]);
        }
      }),
      { seed: seedOf("definition text: round trip"), numRuns: 60 },
    );
    expect(links).toBeGreaterThan(20);
  });

  it("reads the reference to a table as a JSON Pointer in the fragment form", () => {
    const text = (ref: string): string => `{"$defs": {"a/b": {"type": "object"}, "c": {"type": "object", "properties": {"to": {"$ref": ${JSON.stringify(ref)}}}}}}`;
    expect(good(planOfText("json-schema", text("#/$defs/a~1b"), EMPTY)).catalog.links).toHaveLength(1);
    expect(good(planOfText("json-schema", text("#/$defs/a%7E1b"), EMPTY)).catalog.links).toHaveLength(1);
    // The percent escape is decoded first, so this is the key "b" in the table "a"
    for (const ref of ["#/$defs/a%2Fb", "#/$defs/a~2b", "#/$defs/a/b"]) expect(planOfText("json-schema", text(ref), EMPTY), ref).toMatchObject({ ok: false });
  });

  it("changes nothing in a catalog with views, formulas and join tables", () => {
    fc.assert(
      fc.property(fullCatalogs, (catalog) => {
        for (const language of ["graphql", "json-schema"] as const) expect(good(planOfText(language, textOfCatalog(language, catalog).text, catalog)).changes).toEqual([]);
      }),
      { seed: seedOf("definition text: kept parts"), numRuns: 30 },
    );
  });

  it("brings each catalog to each other catalog, with the same changes in the two full texts", () => {
    let [changed, refused] = [0, 0];
    fc.assert(
      fc.property(catalogs, catalogs, (one, two) => {
        const [before, after] = [plain(one, []), plain(two, [])];
        const [plan, other] = (["graphql", "json-schema"] as const).map((language) => planOfText(language, textOfCatalog(language, after).text, before));
        expect(plan!.ok).toBe(other!.ok);
        if (!plan!.ok) {
          // Two names that change places need a name between them
          expect(plan!.problems.every(({ problem }) => problem.includes("(C2)")), JSON.stringify(plan!.problems)).toBe(true);
          refused += 1;
          return;
        }
        changed += plan!.changes.length;
        expect(plan).toEqual(other);
        expect(shownIn(plan!.catalog)).toEqual(shownIn(after));
      }),
      { seed: seedOf("definition text: two catalogs"), numRuns: 60 },
    );
    expect(changed).toBeGreaterThan(200);
    expect(refused).toBeLessThan(6);
  });

  it("is empty for a catalog with no table, and an empty text drops each table", () => {
    const none = catalogOf({ tables: [], links: [], views: [], formulas: [] });
    expect(DEFINITION_LANGUAGES.map((language) => good(planOfText(language, textOfCatalog(language, none).text, none)).changes)).toEqual([[], [], []]);
    expect(good(planOfText("sql", " -- nothing\n /* at all */ ;;", CONTRACT_CATALOG)).changes).toEqual([]);
    const { changes } = good(planOfText("graphql", "# nothing\n", good(planOfText("sql", "CREATE TABLE a (b text); CREATE TABLE c ()", none)).catalog));
    expect(changes.map(({ op }) => op)).toEqual(["drop-table", "drop-table"]);
  });
});

/** Wrong texts: the language, the text, the place of each problem and its reason. */
const WRONG: readonly (readonly [DefinitionLanguage, string, ...(readonly [number, number, RegExp])[]])[] = [
  ["graphql", "type people {\n  name String\n}", [2, 8, /Syntax Error: Expected ":", found Name "String"/]],
  ["graphql", "type people {\n  name: Text\n  id: ID\n  body: Cell\n}", [2, 9, /has the name "Text"/], [3, 7, /has its id already/], [4, 9, /@type\(name: "…"\)/]],
  ["graphql", "type Query {\n  a: String\n}\nenum E { A }\ntype a implements B { a: String }", [1, 6, /a meaning of its own/], [4, 1, /only types/], [5, 19, /no interface/]],
  ["graphql", 'type a {\n  b: [a]\n  "A title"\n  c: String\n  d(x: Int): String\n}', [2, 6, /A list is not a column.*@link/], [3, 3, /no title of a column/], [5, 5, /no arguments/]],
  ["graphql", 'type a @key {\n  b: String @link(back: "x")\n  c: a @link(back: 1, one: "yes", onDelete: never, more: 1) @link\n  d: String @was\n  e: String @was(name: "")\n}', [1, 8, /"@key" has no meaning here/], [2, 13, /"@link" has no meaning here/], [3, 20, /takes a text/], [3, 28, /takes true or false/], [3, 45, /takes one of refuse, cascade, clear/], [3, 52, /no part "more"/], [3, 61, /comes two times/], [4, 13, /needs its part "name"/], [5, 24, /takes a text/]],
  ["graphql", 'type a @was(name: "z") {\n  b: String @was(name: "y")\n  b: Int\n}\ntype a { c: String }', [1, 6, /No table has the name "z"/], [2, 3, /No column has the name "y"/], [3, 3, /the column "b" two times/], [5, 6, /the table "a" two times/]],
  ["graphql", "type members { a: String }", [1, 6, /"members" is taken by a view, a formula or a join table/]],
  ["sql", "CREATE TABLE a (\n  b text,\n  c money\n);\nDROP TABLE nothing;", [3, 5, /needs a type.*it has money/], [5, 12, /no table "nothing"/]],
  ["sql", "SELECT 1;\nCREATE TABLE people (a text);\nCREATE TABLE b (a text", [1, 1, /needs CREATE TABLE.*it has SELECT/], [2, 14, /a table "people" already/], [3, 23, /needs \) here, and it has its end/]],
  ["sql", "CREATE TABLE a (id text PRIMARY KEY);\nCREATE TABLE a (b text DEFAULT 'x');\nCREATE TABLE a (b varchar(20));\nCREATE TABLE a (b text UNIQUE);\nCREATE TABLE a (PRIMARY KEY (b));\nCREATE TABLE a (b text CONSTRAINT x UNIQUE)", [1, 25, /has its id already/], [2, 24, /does not keep the part DEFAULT/], [3, 26, /no length of a type/], [4, 24, /only for a column with REFERENCES/], [5, 17, /has its id already/], [6, 37, /needs REFERENCES/]],
  ["sql", "CREATE TABLE a (b text REFERENCES people(id));\nCREATE TABLE a (b text REFERENCES people ON DELETE DEFAULT);\nCREATE TABLE a (b text REFERENCES people ON UPDATE CASCADE);\nCREATE TABLE a (b text, c text, FOREIGN KEY (b, c) REFERENCES people);\nCREATE TABLE a (b double)", [1, 41, /always points to the id/], [2, 52, /needs CASCADE, SET NULL/], [3, 42, /only ON DELETE/], [4, 47, /one column/], [5, 25, /needs PRECISION/]],
  ["sql", "CREATE TABLE my.a (b text);\nCREATE TABLE table (b text);\nCREATE TABLE \"\" (b text);\nALTER TABLE people SET x;\nALTER TABLE people DROP CONSTRAINT x;\nALTER TABLE people ALTER name DEFAULT 1;\nALTER TABLE people DROP COLUMN no_such;\nALTER TABLE notes RENAME TO people;\nDROP TABLE people;\nCOMMENT ON TABLE people IS NULL;\nDROP TABLE notes notes", [1, 16, /no schema before it/], [2, 14, /the name of a table here, and it has table/], [3, 14, /it has ""/], [4, 20, /needs ADD, DROP, RENAME or ALTER/], [5, 25, /Use DROP COLUMN/], [6, 31, /needs TYPE/], [7, 32, /no column "no_such"/], [8, 29, /a table "people" already/], [9, 12, /"owner" of "tasks" points to this table/], [10, 28, /single quotation marks/], [11, 18, /a semicolon/]],
  ["sql", "CREATE TABLE a (b text REFERENCES z, c text);\nALTER TABLE a ADD COLUMN c text", [1, 17, /"b" points to the table "z"/], [2, 26, /the column "c" two times/]],
  ["sql", "DROP TABLE notes /* and more", [1, 18, /it has \/\* with no end/]],
  ["sql", 'CREATE TABLE "a (b text)', [1, 14, /it has " with no end/]],
  ["json-schema", '{\n  "$defs": {\n    "a": {,}\n  }\n}', [3, 11, /not JSON: property name expected|not JSON: value expected/]],
  ["json-schema", "", [1, 1, /not JSON\. A catalog with no table is/]],
  ["json-schema", "[]", [1, 1, /The schema is an object/]],
  ["json-schema", '{"$schema": "draft-07", "title": "x"}', [1, 1, /needs "\$defs"/], [1, 13, /dialect of the text is/], [1, 25, /does not keep the keyword "title"/]],
  ["json-schema", '{"$defs": {\n"a": {},\n"b": 1,\n"c": {"type": "object", "properties": {\n"d": {"type": "null"},\n"e": {"type": "string", "format": "email"},\n"f": {"x-type": ""},\n"g": 1,\n"h": {},\n"h": {"type": "string"}}}}}', [2, 1, /needs "type": "object"/], [3, 6, /The table "b" is an object/], [5, 15, /needs a type/], [6, 35, /needs a type/], [7, 17, /is the type of the column/], [8, 6, /The column "g" is an object/], [9, 1, /needs a type/], [10, 1, /"h" comes two times/]],
  ["json-schema", '{"$defs": {"a": {"type": "object", "required": [\n"no", 1], "properties": {\n"b": {"$ref": "#/other/a"},\n"c": {"$ref": "#/$defs/a/b"},\n"d": {"$ref": "#/$defs/%"},\n"e": {"$ref": "#/$defs/z"},\n"f": {"$ref": "#/$defs/a", "x-link": {"back": 1, "one": 1, "onDelete": "never"}},\n"": {"type": "string"}}},\n"": {"type": "object", "required": 1}}}', [2, 1, /no column with this name/], [2, 7, /no column with this name/], [3, 15, /points to a table of the text/], [4, 15, /points to a table/], [5, 15, /points to a table/], [6, 1, /"e" points to the table "z"/], [7, 47, /a text/], [7, 57, /true or false/], [7, 72, /one of refuse/], [8, 1, /A column needs a name/], [9, 1, /A table needs a name/], [9, 36, /a list of names/]],
];

describe("a wrong text", () => {
  for (const [language, text, ...expected] of WRONG) it(`in ${language} shows the line and the reason: ${JSON.stringify(text)}`, () => {
    const plan = planOfText(language, text, CONTRACT_CATALOG);
    if (plan.ok) throw new Error("the text has no problem");
    expect(plan.problems.map(({ line, column }) => [line, column]), JSON.stringify(plan.problems, null, 1)).toEqual(expected.map(([line, column]) => [line, column]));
    for (const [index, [, , reason]] of expected.entries()) expect(plan.problems[index]!.problem).toMatch(reason);
  });

  it("gives a new link a name that no column of its table has", () => {
    const { catalog } = good(planOfText("sql", "CREATE TABLE a (b text NULL);\nALTER TABLE people ADD a text, ADD a_c text;\nALTER TABLE a ADD c text REFERENCES people", CONTRACT_CATALOG));
    expect(catalog.links.at(-1)).toMatchObject({ left: { table: PEOPLE, name: "a_c_" } });
    expect(catalog.columns.find(({ name }) => name === "b")).not.toHaveProperty("required");
  });

  it("shows the place of a change that the catalog refuses", () => {
    const view = { id: "tbl-view000000", name: "ages", title: "ages", kind: "view" as const, stored: "ages", query: { format: "query/1", from: { table: PEOPLE!, as: "p" }, select: [{ column: "p.col-peopage000", as: "age" }] } };
    const catalog = { ...CONTRACT_CATALOG, tables: [...CONTRACT_CATALOG.tables, view] };
    expect(planOfText("sql", "ALTER TABLE tasks DROP points;\nALTER TABLE people\n  DROP age", catalog)).toMatchObject({ ok: false, problems: [{ line: 3, column: 3, problem: expect.stringMatching(/Change or drop .*ages.* first/) }] });
    expect(planOfText("graphql", edited("graphql", [["  age: Float\n", ""]], catalog), catalog)).toMatchObject({ ok: false, problems: [{ line: 1, column: 6 }] });
    // A link from many to many is not in a text, so its table stays
    expect(planOfText("sql", "\nDROP TABLE teams", CONTRACT_CATALOG)).toMatchObject({ ok: false, problems: [{ line: 2, column: 12, problem: expect.stringContaining('"teams"') }] });
    // The table of a refused change is not there for its columns, and only the cause is a problem
    expect(planOfText("sql", 'CREATE TABLE "catalog-x" (a text)', CONTRACT_CATALOG)).toMatchObject({ ok: false, problems: [{ line: 1, column: 14, problem: expect.stringContaining("reserved") }] });
    expect(planOfText("sql", "ALTER TABLE tasks ALTER COLUMN helper SET NOT NULL", CONTRACT_CATALOG)).toMatchObject({ ok: false, problems: [{ line: 1, column: 32, problem: expect.stringContaining("(C8)") }] });
    expect(planOfText("sql", 'ALTER TABLE tasks ADD a "ref"', CONTRACT_CATALOG)).toMatchObject({ ok: false, problems: [{ line: 1, column: 23, problem: expect.stringContaining("Add a link") }] });
  });

  it("refuses two names that change places, and gives the two places", () => {
    const text = edited("graphql", [["type notes {", 'type badges @was(name: "notes") {'], ["type badges {", 'type notes @was(name: "badges") {']]);
    expect(planOfText("graphql", text, CONTRACT_CATALOG)).toMatchObject({ ok: false, problems: [{ problem: expect.stringContaining("(C2)") }, { problem: expect.stringContaining("(C2)") }] });
  });

  it("is refused when it is too long or has too many levels", () => {
    expect(planOfText("sql", " ".repeat(MAX_DEFINITION_TEXT), CONTRACT_CATALOG)).toMatchObject({ ok: true });
    expect(planOfText("sql", " ".repeat(MAX_DEFINITION_TEXT + 1), CONTRACT_CATALOG)).toMatchObject({ ok: false, problems: [{ line: 1, column: 1, problem: expect.stringContaining("100001 characters") }] });
    const tables = Array.from({ length: 2001 }, (_, index) => `CREATE TABLE a${index} ();`).join("\n");
    expect(planOfText("sql", tables, EMPTY)).toMatchObject({ ok: false, problems: [{ line: 1, column: 14, problem: expect.stringContaining("2001 changes or more, and 2000 is the most") }] });
    for (const [language, text] of [["graphql", `type a { b: ${"[".repeat(90_000)}`], ["json-schema", "[".repeat(100_000)]] as const) expect(planOfText(language, text, CONTRACT_CATALOG)).toMatchObject({ ok: false, problems: [{ line: 1 }] });
    // One pass over a text of open comments and quotations
    for (const part of ["/* ", '" ', "' ", "/*", '""', "-- "]) expect(planOfText("sql", part.repeat(30_000), CONTRACT_CATALOG)).toBeDefined();
  });

  it("counts a line end of each system as one line", () => {
    for (const end of ["\n", "\r\n", "\r"]) expect(planOfText("sql", ["-- a", "", "DROP it"].join(end).replace("-- a", "/* a */"), CONTRACT_CATALOG)).toMatchObject({ problems: [{ line: 3, column: 1 }] });
  });
});
