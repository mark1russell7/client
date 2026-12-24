/**
 * The plan of the features on the dialects of the servers. The tests examine the statements of a change, its refusals and its undo.
 * The contract tests do the same plans on the real servers.
 */

import { describe, expect, it } from "vitest";
import type { Catalog } from "../../catalog/records.js";
import type { FeatureRecord } from "../../catalog/shapes.js";
import type { StoreFeature } from "../../contract/features.js";
import { MARIADB_DIALECT, MYSQL_DIALECT } from "../../mysql/dialect.js";
import { postgresDialect } from "../../postgres/dialect.js";
import { SQLITE_DIALECT } from "../../sqlite/dialect.js";
import { CONTRACT_CATALOG } from "../../testing/fixtures.js";
import type { SqlDialect } from "../dialect.js";
import { featurePlan, undoUnits, type FeatureState } from "./plan.js";
import { readCreate, readItem } from "./read.js";
import { mentions, tokensOf } from "./tokens.js";
import { clausesOfTable, featureUnits, type FeatureUnit } from "./units.js";
import { dropText, makeText } from "./write.js";

const POSTGRES = postgresDialect({ schema: "garden", writer: "w" });
const NOTHING: FeatureState = { units: [], found: [] };

type Fields = Partial<FeatureRecord> & Pick<FeatureRecord, "kind">;
/** This function makes a record of a feature. Its stored name is its name. */
const record = (name: string, fields: Fields): FeatureRecord => ({ id: `fea-${name.padEnd(10, "0")}`, name, stored: name, ...fields });
const catalogOf = (...features: FeatureRecord[]): Catalog => ({ ...CONTRACT_CATALOG, features });
const unitsOf = (dialect: SqlDialect, ...features: FeatureRecord[]): readonly FeatureUnit[] => featureUnits(dialect, catalogOf(...features));

/** The statements of a plan that change the store, with no row of the table of the adapter. */
const texts = (statements: readonly { readonly text: string }[]): string[] => statements.map(({ text }) => text).filter((text) => !/_datastore_features|search_path/.test(text));
const planOf = (dialect: SqlDialect, wanted: readonly FeatureUnit[], state: FeatureState, isChanged = false): string[] => {
  const { first, last } = featurePlan(dialect, wanted, state, isChanged);
  return texts([...first, ...last]);
};
const refusal = (words: string): Error => expect.objectContaining({ code: "BAD_CATALOG", message: expect.stringContaining(words) }) as Error;

const BEDS = record("beds", { kind: "table", text: "(id int, width int)" });
const WIDE = record("wide", { kind: "check", container: BEDS.id, text: "width > 0" });
const AREA = record("area", { kind: "generated", container: BEDS.id, type: "int", text: "width * 2", kept: true });
const TICKET = record("ticket", { kind: "sequence", sequence: { start: "1", step: "1" } });
const NAMES = record("names", { kind: "view", text: "AS SELECT width FROM beds" });

describe("a change of a feature with rows", () => {
  it("changes the numbers of a sequence in place", () => {
    const units = unitsOf(POSTGRES, TICKET);
    expect(planOf(POSTGRES, units, NOTHING)).toEqual(['CREATE SEQUENCE "garden"."ticket" START WITH 1 INCREMENT BY 1']);
    const next = unitsOf(POSTGRES, { ...TICKET, type: "integer", sequence: { start: "1", step: "5" } });
    expect(planOf(POSTGRES, next, { units, found: [] })).toEqual(['ALTER SEQUENCE "garden"."ticket" AS integer START WITH 1 INCREMENT BY 5']);
    expect(planOf(POSTGRES, unitsOf(POSTGRES, { ...TICKET, sequence: {} }), { units, found: [] })).toEqual(['ALTER SEQUENCE "garden"."ticket"']);
  });

  it("adds and drops only the lines of a table that changed", () => {
    const units = unitsOf(POSTGRES, BEDS, WIDE);
    const next = unitsOf(POSTGRES, BEDS, { ...WIDE, text: "width > 5" }, AREA);
    expect(planOf(POSTGRES, next, { units, found: [] })).toEqual([
      'ALTER TABLE "garden"."beds" DROP CONSTRAINT "wide"',
      'ALTER TABLE "garden"."beds" ADD CONSTRAINT "wide" CHECK (width > 5)',
      'ALTER TABLE "garden"."beds" ADD COLUMN "area" int GENERATED ALWAYS AS (width * 2) STORED',
    ]);
    expect(planOf(POSTGRES, unitsOf(POSTGRES, BEDS), { units: next, found: [] }).sort()).toEqual(['ALTER TABLE "garden"."beds" DROP COLUMN "area"', 'ALTER TABLE "garden"."beds" DROP CONSTRAINT "wide"']);
  });

  it("is refused when the text of the table changes, and always when a store copies its tables", () => {
    const other = { ...BEDS, text: "(id int, width bigint)" };
    expect(() => planOf(POSTGRES, unitsOf(POSTGRES, other), { units: unitsOf(POSTGRES, BEDS), found: [] })).toThrow(refusal('"beds" has a text of the store'));
    expect(() => planOf(SQLITE_DIALECT, unitsOf(SQLITE_DIALECT, BEDS, WIDE), { units: unitsOf(SQLITE_DIALECT, BEDS), found: [] })).toThrow(refusal("Make a new table"));
  });

  it("does not drop the rows when the catalog drops it", () => {
    expect(planOf(POSTGRES, [], { units: unitsOf(POSTGRES, BEDS, TICKET), found: [] })).toEqual([]);
  });
});

describe("a change of a type", () => {
  const MOOD = record("mood", { kind: "type", text: "AS ENUM ('calm', 'it''s fine, (really)')" });
  const NOTES = record("a notes", { kind: "table", text: "(id int, mood mood, moods mood[])" });
  const to = (text: string): string[] => planOf(POSTGRES, unitsOf(POSTGRES, { ...MOOD, text }, NOTES), { units: unitsOf(POSTGRES, MOOD, NOTES), found: [] });

  it("comes before the tables that use it, and stays when the catalog drops it", () => {
    const units = unitsOf(POSTGRES, NOTES, MOOD);
    expect(planOf(POSTGRES, units, NOTHING)).toEqual([`CREATE TYPE "garden"."mood" AS ENUM ('calm', 'it''s fine, (really)')`, 'CREATE TABLE "garden"."a notes" (id int, mood mood, moods mood[])']);
    expect(planOf(POSTGRES, [], { units, found: [] })).toEqual([]);
    // A table that changes does not take a type away from the rows that have it.
    expect(planOf(POSTGRES, units, { units, found: [] }, true)).toEqual([]);
  });

  it("adds each new value at its place, and keeps the rows", () => {
    expect(to("AS ENUM ('glad', 'calm', 'so so', 'it''s fine, (really)', 'sad')")).toEqual([
      `ALTER TYPE "garden"."mood" ADD VALUE 'glad' BEFORE 'calm'`,
      `ALTER TYPE "garden"."mood" ADD VALUE 'so so' BEFORE 'it''s fine, (really)'`,
      `ALTER TYPE "garden"."mood" ADD VALUE 'sad'`,
    ]);
    expect(to("as enum('calm','it''s fine, (really)')")).toEqual([]);
    expect(to(String.raw`AS ENUM ('calm', 'it''s fine, (really)', E'a\\b')`)).toEqual([String.raw`ALTER TYPE "garden"."mood" ADD VALUE E'a\\b'`]);
  });

  it.each(["AS ENUM ('calm')", "AS ENUM ('it''s fine, (really)', 'calm')", "AS (a int)"])("is refused when a value goes or moves: %s", (text) => {
    expect(() => to(text)).toThrow(refusal('The type "mood" only gets new values'));
  });

  it("with parts is refused when its parts change", () => {
    const [first, next] = ["AS (a int)", "AS (a int, b int)"].map((text) => unitsOf(POSTGRES, record("size", { kind: "type", text })));
    expect(() => planOf(POSTGRES, next!, { units: first!, found: [] })).toThrow(refusal('The type "size" only gets new values'));
  });

  it("goes with its own statement", () => {
    expect(dropText(POSTGRES, { kind: "type", stored: "mood" })).toBe('DROP TYPE IF EXISTS "garden"."mood"');
  });

  it.each([["MySQL", MYSQL_DIALECT], ["SQLite", SQLITE_DIALECT]] as const)("is refused on %s, which has none", (_name, dialect) => {
    expect(() => unitsOf(dialect, MOOD)).toThrow(refusal("mood"));
  });
});

describe("a change of a feature with no rows", () => {
  it("drops the features that use it, and makes them again in the order of their use", () => {
    const user = record("counts", { kind: "view", text: "AS SELECT count(*) FROM names" });
    const units = unitsOf(POSTGRES, BEDS, NAMES, user);
    const next = unitsOf(POSTGRES, BEDS, { ...NAMES, text: "AS SELECT id FROM beds" }, user);
    expect(planOf(POSTGRES, next, { units, found: [] })).toEqual([
      'DROP VIEW IF EXISTS "garden"."counts"',
      'DROP VIEW IF EXISTS "garden"."names"',
      'CREATE VIEW "garden"."names" AS SELECT id FROM beds',
      'CREATE VIEW "garden"."counts" AS SELECT count(*) FROM names',
    ]);
    expect(planOf(POSTGRES, units, { units, found: [] })).toEqual([]);
    // A table that changes can be in the text of each of them.
    expect(planOf(POSTGRES, units, { units, found: [] }, true)).toHaveLength(4);
  });

  it("takes a feature that the store has already, and refuses a different one with its name", () => {
    const units = unitsOf(POSTGRES, NAMES);
    const found: StoreFeature[] = units.map(({ feature }) => feature);
    expect(planOf(POSTGRES, units, { units: [], found })).toEqual([]);
    expect(() => planOf(POSTGRES, units, { units: [], found: [{ ...found[0]!, text: "AS SELECT 1" }] })).toThrow(refusal('different definition with the name "names"'));
  });

  it("keeps a feature whose words in the catalog are now the words of the store", () => {
    const next = unitsOf(POSTGRES, { ...NAMES, text: "AS SELECT beds.width FROM beds" });
    const plan = featurePlan(POSTGRES, next, { units: unitsOf(POSTGRES, NAMES), found: next.map(({ feature }) => feature) });
    expect([texts([...plan.first, ...plan.last]), plan.last.some(({ text }) => text.startsWith("INSERT INTO") && text.includes("_datastore_features"))]).toEqual([[], true]);
  });
});

describe("a failed change on a store with no rollback", () => {
  it("drops the tables that the change made, the last one first, and leaves the older ones", () => {
    const rooms = record("rooms", { kind: "table", text: "(bed int, FOREIGN KEY (bed) REFERENCES beds (id))" });
    const [first, now] = [unitsOf(MYSQL_DIALECT, BEDS), unitsOf(MYSQL_DIALECT, BEDS, rooms, record("lists", { kind: "table", text: "(room int, FOREIGN KEY (room) REFERENCES rooms (bed))" }), NAMES)];
    expect(texts(undoUnits(MYSQL_DIALECT, now, first))).toEqual(["DROP TABLE IF EXISTS `lists`", "DROP TABLE IF EXISTS `rooms`"]);
    expect(undoUnits(MYSQL_DIALECT, now, first).filter(({ text }) => text.startsWith("DELETE FROM")).map(({ parameters }) => parameters)).toEqual([["fea-lists00000"], ["fea-rooms00000"]]);
  });
});

describe("a feature that a store cannot keep", () => {
  const HASH = "PARTITION BY HASH (id) PARTITIONS 2";
  it.each<readonly [string, SqlDialect, readonly FeatureRecord[]]>([
    ["The adapter keeps tables only", { ...POSTGRES, features: undefined } as unknown as SqlDialect, [NAMES]],
    ["parts of a table", POSTGRES, [NAMES, { ...WIDE, container: NAMES.id }]],
    ["Only a table with its own text", MYSQL_DIALECT, [record("s-people", { kind: "partition", container: "tbl-people0000", text: HASH })]],
    ["Its table is not in the catalog", POSTGRES, [record("by width", { kind: "index", container: "tbl-lost000000", text: "(width)" })]],
    ["a table with a list of columns", POSTGRES, [{ ...BEDS, text: "AS SELECT 1 AS width" }, WIDE]],
    ["a parenthesis with no partner", POSTGRES, [{ ...WIDE, text: "width > 0) , CHECK (1 = 1" }, BEDS]],
    ["a parenthesis with no partner", POSTGRES, [{ ...WIDE, text: "lower(" }, BEDS]],
  ])("is refused with the reason: %s", (words, dialect, features) => {
    expect(() => unitsOf(dialect, ...features)).toThrow(refusal(words));
  });

  it("is the filter of an index on a product with no such index", () => {
    expect(() => unitsOf(MARIADB_DIALECT, BEDS, record("by width", { kind: "index", container: BEDS.id, text: "(width)", where: "width > 1" }))).toThrow(refusal("by width"));
  });
});

describe("the text of a table", () => {
  it("has its partitions after its options, and its lines at their places", () => {
    const beds = { ...BEDS, text: "(id int, width int, PRIMARY KEY (id)) ENGINE=InnoDB" };
    const divided = record("beds", { id: "fea-parts00000", kind: "partition", container: BEDS.id, text: "PARTITION BY HASH (id) PARTITIONS 2" });
    const statement = (...features: FeatureRecord[]): string[] => planOf(MYSQL_DIALECT, unitsOf(MYSQL_DIALECT, beds, ...features), NOTHING);
    expect(statement(divided)).toEqual(["CREATE TABLE `beds` (id int, width int, PRIMARY KEY (id)) ENGINE=InnoDB PARTITION BY HASH (id) PARTITIONS 2"]);
    // A column with no place comes before the first rule, and a check with no place is the last line.
    expect(statement(divided, WIDE, AREA)).toEqual([
      "CREATE TABLE `beds` (id int, width int, `area` int GENERATED ALWAYS AS (width * 2) STORED, PRIMARY KEY (id), CONSTRAINT `wide` CHECK (width > 0)) ENGINE=InnoDB PARTITION BY HASH (id) PARTITIONS 2",
    ]);
  });

  it("has the lines of a table of the catalog, the columns first, only when the store copies its tables", () => {
    const lines = [WIDE, { ...AREA, kept: false }].map((line) => ({ ...line, container: "tbl-people0000" }));
    expect(clausesOfTable(SQLITE_DIALECT, catalogOf(...lines), "tbl-people0000")).toEqual(['"area" int GENERATED ALWAYS AS (width * 2) VIRTUAL', 'CONSTRAINT "wide" CHECK (width > 0)']);
    expect(clausesOfTable(POSTGRES, catalogOf(...lines), "tbl-people0000")).toEqual([]);
  });
});

describe("the statements of a feature", () => {
  it("make and drop a routine and a partition", () => {
    const routine: StoreFeature = { kind: "routine", stored: "clear", routine: "procedure", text: "() BEGIN END" };
    expect([makeText(MYSQL_DIALECT, routine), dropText(MYSQL_DIALECT, routine)]).toEqual(["CREATE PROCEDURE `clear` () BEGIN END", "DROP PROCEDURE IF EXISTS `clear`"]);
    expect(dropText(POSTGRES, { kind: "partition", stored: "y2026", owner: "visits" })).toBe('DROP TABLE IF EXISTS "garden"."y2026"');
    expect(makeText(POSTGRES, { kind: "sequence", stored: "s" })).toBe('CREATE SEQUENCE "garden"."s"');
  });
});

describe("the reader of a definition", () => {
  it.each(["`root`@`%`", "CURRENT_USER()", "CURRENT_USER", "ada"])("does not keep the person who made it: %s", (person) => {
    expect(readCreate(MYSQL_DIALECT.features!.marks, `CREATE DEFINER=${person} SQL SECURITY INVOKER VIEW names AS SELECT 1`)).toEqual([{ kind: "view", stored: "names", head: "SQL SECURITY INVOKER", text: "AS SELECT 1" }]);
  });

  it("has the name after the words that ask for a definition that is not there", () => {
    expect(readCreate(MYSQL_DIALECT.features!.marks, "CREATE VIEW IF NOT EXISTS names AS SELECT 1")).toEqual([{ kind: "view", stored: "names", text: "AS SELECT 1" }]);
  });

  it("gives no feature for a statement that the reader does not know", () => {
    for (const sql of ["GRANT SELECT ON names TO ada", "CREATE ROLE ada", "DROP VIEW names"]) expect(readCreate(MYSQL_DIALECT.features!.marks, sql), sql).toEqual([]);
  });
});

describe("the tokens of a text", () => {
  const MARKS = { names: '"[', escapes: false };
  const partsOf = (sql: string, escapes = false): (readonly [string, string])[] => tokensOf({ ...MARKS, escapes }, sql).map(({ kind, value }) => [kind, value] as const);

  it("know a quote in a quote, a text between dollar signs and a text with escapes", () => {
    expect(partsOf(`"a""b" [c]]d] 'it''s'`)).toEqual([["name", 'a"b'], ["name", "c]d"], ["text", "'it''s'"]]);
    expect(partsOf("$tag$ ' ; $tag$ $1")).toEqual([["text", "$tag$ ' ; $tag$"], ["word", "$1"]]);
    expect(partsOf(String.raw`E'a\' ;' x`)).toEqual([["word", "E"], ["text", String.raw`E'a\' ;'`.slice(1)], ["word", "X"]]);
    expect(partsOf(String.raw`'a\' ;'`, true)).toEqual([["text", String.raw`'a\' ;'`]]);
  });

  it("end at the end of a text that has no end of its quote or its comment", () => {
    expect(partsOf("'open ; ")).toEqual([["text", "'open ; "]]);
    expect(partsOf("a /* ; ")).toEqual([["word", "A"]]);
    expect(partsOf("a -- ; ")).toEqual([["word", "A"]]);
    expect(partsOf("$a$ ; ")).toEqual([["text", "$a$ ; "]]);
  });

  it("find a name only as a full word", () => {
    expect([mentions("FROM beds_old, Beds", "beds"), mentions("FROM beds_old", "beds"), mentions("", "beds")]).toEqual([true, false, false]);
  });

  it("give no feature for a rule or a plain column of a table", () => {
    expect(["PRIMARY KEY (id)", "id int DEFAULT 1"].map((item) => readItem(MARKS, "beds", item))).toEqual([undefined, undefined]);
    expect(readItem(MARKS, "beds", "twice AS (id * 2) NOT NULL")).toEqual({ kind: "generated", stored: "twice", owner: "beds", text: "id * 2", kept: false, options: "NOT NULL" });
  });
});
