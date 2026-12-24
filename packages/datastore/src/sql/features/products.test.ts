/**
 * The readers of the features and the sessions of Postgres, MySQL and MariaDB, on the texts that the real servers give. The job `sql` of
 * CI does the full round trip on the servers.
 */

import { describe, expect, it } from "vitest";
import { checkCatalog } from "../../catalog/check.js";
import { featureRecords, storeFeature, type StoreFeature } from "../../contract/features.js";
import { MARIADB_DIALECT, MYSQL_DIALECT } from "../../mysql/dialect.js";
import { postgresDialect } from "../../postgres/dialect.js";
import { CONTRACT_CATALOG } from "../../testing/fixtures.js";
import type { SqlDialect } from "../dialect.js";
import { runNow, type SqlRecord, type SqlStatement } from "../program.js";
import { SQLITE_NATIVE } from "../native/sqlite.js";
import { plainTable } from "./mysql.js";
import { readFeatures } from "./plan.js";
import { featureUnits } from "./units.js";
import { dropText, makeText } from "./write.js";

const POSTGRES = postgresDialect({ schema: "My garden", writer: "w" });

/** This function reads the features of a store that answers each statement with some rows. */
const readWith = (dialect: SqlDialect, answer: (statement: SqlStatement) => readonly SqlRecord[], owned: readonly string[] = []): readonly StoreFeature[] =>
  runNow(readFeatures(dialect, new Set(owned)), (statement) => ({ rows: answer(statement), changes: 0 }));

/** The statements that `SHOW CREATE` of MySQL gives, by the word and the name of the object. */
const MYSQL_TEXTS: Readonly<Record<string, string>> = {
  "TABLE log": "CREATE TABLE `log` (\n  `at` int NOT NULL AUTO_INCREMENT,\n  `words` text,\n  PRIMARY KEY (`at`),\n  KEY `start of words` (`words`(10))\n) ENGINE=InnoDB AUTO_INCREMENT=7 DEFAULT CHARSET=utf8mb4",
  "TABLE plants": "CREATE TABLE `plants` (\n  `id` int NOT NULL,\n  `bed` int DEFAULT NULL COMMENT 'a; b /*!1 c */ AUTO_INCREMENT=3',\n  `size` double GENERATED ALWAYS AS ((`id` * 2)) STORED,\n  PRIMARY KEY (`id`),\n  UNIQUE KEY `one` (((`id` + 1))) /*!80000 INVISIBLE */,\n  KEY `of bed` (`bed`),\n  FULLTEXT KEY `words` (`name`),\n  CONSTRAINT `of bed` FOREIGN KEY (`bed`) REFERENCES `beds` (`id`),\n  CONSTRAINT `big` CHECK ((`id` > 0)) /*!80016 NOT ENFORCED */\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4\n/*!50100 PARTITION BY HASH (`id`)\nPARTITIONS 2 */",
  "VIEW live": "CREATE ALGORITHM=UNDEFINED DEFINER=`root`@`%` SQL SECURITY DEFINER VIEW `live` AS select 1 AS `a`",
  "TRIGGER planted": "CREATE DEFINER=`root`@`localhost` TRIGGER `planted` AFTER INSERT ON `plants` FOR EACH ROW BEGIN SET @a = 1; SET @b = 2; END",
  "FUNCTION loud": "CREATE DEFINER=`root`@`%` FUNCTION `loud`(words VARCHAR(50)) RETURNS varchar(60) CHARSET utf8mb4\n    DETERMINISTIC\nRETURN UPPER(words)",
  "PROCEDURE clear_log": "CREATE DEFINER=`root`@`%` PROCEDURE `clear_log`()\nBEGIN DELETE FROM log; END",
  "SEQUENCE ticket": "CREATE SEQUENCE `ticket` start with 100 minvalue 1 maxvalue 9223372036854775806 increment by 10 cache 5 nocycle ENGINE=InnoDB",
};
const HELD = [{ owner: "log", name: "at" }, { owner: "plants", name: "bed" }];

/** This function answers as a server of MySQL with some objects. */
const mysqlServer = (texts: Readonly<Record<string, string>> = MYSQL_TEXTS) => ({ text }: SqlStatement): readonly SqlRecord[] => {
  if (text.includes("key_column_usage")) return HELD;
  if (text.includes("information_schema")) return [...Object.keys(texts), "TABLE _datastore_meta"].map((one) => ({ kind: one.split(" ")[0], name: one.slice(one.indexOf(" ") + 1) }));
  const [, kind, name] = /^SHOW CREATE (\w+) `(.*)`$/.exec(text)!;
  return [{ Name: name, Text: texts[`${kind} ${name}`]! }];
};

describe("the features of MySQL and MariaDB", () => {
  it("come from the statements of the store, with no text for one server only", () => {
    const found = readWith(MYSQL_DIALECT, mysqlServer());
    expect(found).toEqual([
      { kind: "table", stored: "log", text: "(`at` int NOT NULL AUTO_INCREMENT, `words` text, PRIMARY KEY (`at`)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4" },
      { kind: "index", stored: "start of words", owner: "log", text: "(`words`(10))" },
      {
        kind: "table",
        stored: "plants",
        text: "(`id` int NOT NULL, `bed` int DEFAULT NULL COMMENT 'a; b /*!1 c */ AUTO_INCREMENT=3', PRIMARY KEY (`id`), KEY `of bed` (`bed`), CONSTRAINT `of bed` FOREIGN KEY (`bed`) REFERENCES `beds` (`id`)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
      },
      { kind: "generated", stored: "size", owner: "plants", type: "double", text: "(`id` * 2)", kept: true, position: 2 },
      { kind: "index", stored: "one", owner: "plants", unique: true, text: "(((`id` + 1)))   INVISIBLE" },
      { kind: "index", stored: "words", owner: "plants", head: "FULLTEXT", text: "(`name`)" },
      { kind: "check", stored: "big", owner: "plants", text: "(`id` > 0)", options: "NOT ENFORCED", position: 6 },
      { kind: "partition", stored: "plants", owner: "plants", text: "PARTITION BY HASH (`id`)\nPARTITIONS 2" },
      { kind: "view", stored: "live", head: "ALGORITHM=UNDEFINED SQL SECURITY DEFINER", text: "AS select 1 AS `a`" },
      { kind: "trigger", stored: "planted", owner: "plants", event: "AFTER INSERT", text: "FOR EACH ROW BEGIN SET @a = 1; SET @b = 2; END" },
      { kind: "routine", stored: "loud", routine: "function", text: "(words VARCHAR(50)) RETURNS varchar(60) CHARSET utf8mb4\n    DETERMINISTIC\nRETURN UPPER(words)" },
      { kind: "routine", stored: "clear_log", routine: "procedure", text: "()\nBEGIN DELETE FROM log; END" },
      { kind: "sequence", stored: "ticket", sequence: { start: "100", least: "1", most: "9223372036854775806", step: "10", cache: "5" } },
    ]);
  });

  it("give statements that the reader reads as the same features", () => {
    const found = readWith(MARIADB_DIALECT, mysqlServer());
    const parts = found.filter(({ kind, owner }) => owner === "plants" && ["generated", "check", "partition"].includes(kind));
    const texts = Object.fromEntries(
      found.filter((one) => !parts.includes(one) && one.kind !== "index").map((one) => {
        const word = one.kind === "routine" ? one.routine!.toUpperCase() : one.kind.toUpperCase();
        return [`${word} ${one.stored}`, makeText(MARIADB_DIALECT, one, one.stored === "plants" ? parts : [])];
      }),
    );
    expect(readWith(MARIADB_DIALECT, mysqlServer(texts))).toEqual(found.filter(({ kind }) => kind !== "index"));
  });

  it("have no place in the list of a table of the catalog", () => {
    const [size] = readWith(MYSQL_DIALECT, mysqlServer(), ["plants"]).filter(({ kind }) => kind === "generated");
    expect(size).not.toHaveProperty("position");
  });

  it("are refused when the user cannot read one of them, so no import loses it", () => {
    expect(() => readWith(MYSQL_DIALECT, (statement) => (statement.text.startsWith("SHOW CREATE FUNCTION") ? [{ "Create Function": null }] : mysqlServer()(statement)))).toThrow(expect.objectContaining({ code: "NO_RIGHT", message: expect.stringContaining("loud") }) as Error);
    // An object that a different program drops at the same time has no row.
    expect(() => readWith(MYSQL_DIALECT, (statement) => (statement.text.startsWith("SHOW CREATE VIEW") ? [] : mysqlServer()(statement)))).toThrow(expect.objectContaining({ code: "NO_RIGHT", message: expect.stringContaining("live") }) as Error);
  });

  it("keep a table with no count and no part for a newer version as it is", () => {
    expect(plainTable("CREATE TABLE `a` (`b` int)")).toBe("CREATE TABLE `a` (`b` int)");
    expect(plainTable("CREATE TABLE `a` (`b` int) /*M!100616 PAGE_COMPRESSED=1 */")).toBe("CREATE TABLE `a` (`b` int)   PAGE_COMPRESSED=1  ");
  });

  it("go with the words of the product", () => {
    expect(dropText(MYSQL_DIALECT, { kind: "check", stored: "big", owner: "plants" })).toBe("ALTER TABLE `plants` DROP CHECK `big`");
    expect(dropText(MARIADB_DIALECT, { kind: "check", stored: "big", owner: "plants" })).toBe("ALTER TABLE `plants` DROP CONSTRAINT `big`");
    expect(dropText(MYSQL_DIALECT, { kind: "trigger", stored: "planted", owner: "plants" })).toBe("DROP TRIGGER IF EXISTS `planted`");
  });
});

/** The rows that the lists of Postgres give, by a word of the statement. */
const POSTGRES_ROWS: readonly (readonly [string, readonly SqlRecord[]])[] = [
  ["'CREATE SEQUENCE '", [{ text: "CREATE SEQUENCE ticket AS integer START WITH 100 INCREMENT BY -10 MINVALUE 1 MAXVALUE 1000 CACHE 5 CYCLE" }]],
  ["c.relpersistence", [
    { text: `CREATE UNLOGGED TABLE "Plant bed" (id integer GENERATED ALWAYS AS IDENTITY (START WITH 7 INCREMENT BY 1) NOT NULL, name text COLLATE pg_catalog."C" DEFAULT 'a'::text, area double precision GENERATED ALWAYS AS ((width * (2)::double precision)) STORED, CONSTRAINT "wide; enough" CHECK (width > 0::double precision AND name <> ')'::text), CONSTRAINT "Plant bed_pkey" PRIMARY KEY (id)) WITH (fillfactor=70)` },
    { text: "CREATE TABLE visits (day date NOT NULL) PARTITION BY RANGE (day)" },
    { text: "CREATE TABLE _datastore_features (id text)" },
  ]],
  ["pg_get_viewdef", [{ text: "CREATE VIEW live WITH (security_barrier=true) AS  SELECT 1 AS a" }, { text: "CREATE MATERIALIZED VIEW kept AS  SELECT 1 AS a" }]],
  ["pg_get_indexdef", [{ text: `CREATE UNIQUE INDEX "live name" ON ONLY "My garden"."Plant bed" USING btree (lower(name), id DESC NULLS LAST) INCLUDE (area) WHERE (NOT dead)` }]],
  ["pg_get_triggerdef", [{ text: `CREATE CONSTRAINT TRIGGER planted AFTER INSERT OR UPDATE OF name ON "Plant bed" DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW WHEN (new.name IS NOT NULL) EXECUTE FUNCTION planted()` }, { text: `CREATE TRIGGER "feed:1" AFTER INSERT ON live FOR EACH ROW EXECUTE FUNCTION "tell:1"()` }]],
  ["pg_get_functiondef", [{ text: `CREATE OR REPLACE FUNCTION "My garden".loud(words text)\n RETURNS text\n LANGUAGE sql\nAS $function$ SELECT upper(words) || ';' $function$\n`, arguments: "words text" }]],
  ["relpartbound", [{ stored: "visits_2026", owner: "visits", text: "FOR VALUES FROM ('2026-01-01') TO ('2027-01-01')" }]],
];
const TYPE_ROWS = [{ text: "CREATE TYPE mood AS ENUM ('calm', 'it''s')" }, { text: 'CREATE TYPE "Plant size" AS (tall integer, words text[])' }];
const postgresServer = ({ text }: SqlStatement): readonly SqlRecord[] => POSTGRES_ROWS.find(([word]) => text.includes(word))?.[1] ?? [];

describe("the features of Postgres", () => {
  const found = readWith(POSTGRES, postgresServer);

  it("come from the lists of the store", () => {
    expect(found).toEqual([
      { kind: "sequence", stored: "ticket", type: "integer", sequence: { start: "100", step: "-10", least: "1", most: "1000", cache: "5", cycle: true } },
      { kind: "table", stored: "Plant bed", head: "UNLOGGED", text: `(id integer GENERATED ALWAYS AS IDENTITY (START WITH 7 INCREMENT BY 1) NOT NULL, name text COLLATE pg_catalog."C" DEFAULT 'a'::text, CONSTRAINT "Plant bed_pkey" PRIMARY KEY (id)) WITH (fillfactor=70)` },
      { kind: "generated", stored: "area", owner: "Plant bed", type: "double precision", text: "(width * (2)::double precision)", kept: true, position: 2 },
      { kind: "check", stored: "wide; enough", owner: "Plant bed", text: "width > 0::double precision AND name <> ')'::text", position: 3 },
      { kind: "table", stored: "visits", text: "(day date NOT NULL)" },
      { kind: "partition", stored: "visits", owner: "visits", text: "PARTITION BY RANGE (day)" },
      { kind: "view", stored: "live", text: "WITH (security_barrier=true) AS  SELECT 1 AS a" },
      { kind: "kept-view", stored: "kept", text: "AS  SELECT 1 AS a" },
      { kind: "index", stored: "live name", owner: "Plant bed", unique: true, text: "USING btree (lower(name), id DESC NULLS LAST) INCLUDE (area)", where: "(NOT dead)" },
      { kind: "trigger", stored: "planted", owner: "Plant bed", head: "CONSTRAINT", event: "AFTER INSERT OR UPDATE OF name", text: "DEFERRABLE INITIALLY IMMEDIATE FOR EACH ROW WHEN (new.name IS NOT NULL) EXECUTE FUNCTION planted()" },
      { kind: "routine", stored: "loud", routine: "function", arguments: "words text", text: "(words text)\n RETURNS text\n LANGUAGE sql\nAS $function$ SELECT upper(words) || ';' $function$" },
      { kind: "partition", stored: "visits_2026", owner: "visits", text: "FOR VALUES FROM ('2026-01-01') TO ('2027-01-01')" },
    ]);
  });

  it("have the types that a table can use", () => {
    const types = readWith(POSTGRES, (statement) => (statement.text.includes("pg_enum") ? TYPE_ROWS : []));
    expect(types).toEqual([{ kind: "type", stored: "mood", text: "AS ENUM ('calm', 'it''s')" }, { kind: "type", stored: "Plant size", text: "AS (tall integer, words text[])" }]);
    expect(types.map((one) => makeText(POSTGRES, one))).toEqual([`CREATE TYPE "My garden"."mood" AS ENUM ('calm', 'it''s')`, 'CREATE TYPE "My garden"."Plant size" AS (tall integer, words text[])']);
  });

  it("give statements in the schema of the adapter", () => {
    const [bed, area, check] = found.filter(({ stored, owner }) => stored === "Plant bed" || owner === "Plant bed") as [StoreFeature, StoreFeature, StoreFeature];
    expect(makeText(POSTGRES, bed, [area, check])).toBe(
      `CREATE UNLOGGED TABLE "My garden"."Plant bed" (id integer GENERATED ALWAYS AS IDENTITY (START WITH 7 INCREMENT BY 1) NOT NULL, name text COLLATE pg_catalog."C" DEFAULT 'a'::text, "area" double precision GENERATED ALWAYS AS ((width * (2)::double precision)) STORED, CONSTRAINT "wide; enough" CHECK (width > 0::double precision AND name <> ')'::text), CONSTRAINT "Plant bed_pkey" PRIMARY KEY (id)) WITH (fillfactor=70)`,
    );
    const statementOf = (name: string): string => makeText(POSTGRES, found.find(({ stored }) => stored === name)!);
    expect(statementOf("live name")).toBe(`CREATE UNIQUE INDEX "live name" ON "My garden"."Plant bed" USING btree (lower(name), id DESC NULLS LAST) INCLUDE (area) WHERE (NOT dead)`);
    expect(statementOf("visits_2026")).toBe(`CREATE TABLE "My garden"."visits_2026" PARTITION OF "My garden"."visits" FOR VALUES FROM ('2026-01-01') TO ('2027-01-01')`);
    expect(statementOf("ticket")).toBe(`CREATE SEQUENCE "My garden"."ticket" AS integer START WITH 100 INCREMENT BY -10 MINVALUE 1 MAXVALUE 1000 CACHE 5 CYCLE`);
    expect(statementOf("kept")).toBe(`CREATE MATERIALIZED VIEW "My garden"."kept" AS  SELECT 1 AS a`);
  });

  it("make a partition of a partition after its owner, also when its name comes first", () => {
    const part: StoreFeature = { kind: "partition", stored: "a_hash", owner: "visits_2026", text: "FOR VALUES WITH (MODULUS 1, REMAINDER 0)" };
    const divided = found.map((one) => (one.stored === "visits_2026" ? { ...one, text: `${one.text!} PARTITION BY HASH (guests)` } : one));
    const catalog = { ...CONTRACT_CATALOG, features: featureRecords(CONTRACT_CATALOG, POSTGRES.system, [part, ...divided]) };
    expect(checkCatalog(catalog).problems).toEqual([]);
    const units = featureUnits(POSTGRES, catalog).filter(({ feature }) => [feature.stored, feature.owner].some((name) => name?.startsWith("visits")));
    expect(units.map(({ feature, clauses }) => makeText(POSTGRES, feature, clauses))).toEqual([
      'CREATE TABLE "My garden"."visits" (day date NOT NULL) PARTITION BY RANGE (day)',
      `CREATE TABLE "My garden"."visits_2026" PARTITION OF "My garden"."visits" FOR VALUES FROM ('2026-01-01') TO ('2027-01-01') PARTITION BY HASH (guests)`,
      'CREATE TABLE "My garden"."a_hash" PARTITION OF "My garden"."visits_2026" FOR VALUES WITH (MODULUS 1, REMAINDER 0)',
    ]);
  });

  it("make an index of a table before the indexes of its partitions, at each depth", () => {
    const partition = (stored: string, owner: string, text: string): StoreFeature => ({ kind: "partition", stored, owner, text });
    const index = (stored: string, owner: string): StoreFeature => ({ kind: "index", stored, owner, head: "btree", text: "(day)" });
    const indexes = [index("a_days", "a_hash"), index("b_days", "visits_2026"), index("c_days", "visits"), index("d_days", "a_hash")];
    const parts = [partition("a_hash", "visits_2026", "FOR VALUES WITH (MODULUS 1, REMAINDER 0)")];
    const divided = found.map((one) => (one.stored === "visits_2026" ? { ...one, text: `${one.text!} PARTITION BY HASH (day)` } : one));
    const catalog = { ...CONTRACT_CATALOG, features: featureRecords(CONTRACT_CATALOG, POSTGRES.system, [...indexes, ...parts, ...divided]) };
    const made = featureUnits(POSTGRES, catalog).map(({ feature }) => feature.stored);
    // Postgres takes an equal index of a partition as a part of a new index of its table, and that index then goes from the list.
    expect(made.filter((name) => name.endsWith("_days"))).toEqual(["c_days", "b_days", "a_days", "d_days"]);
  });

  it("go with the names of their tables and the types of their arguments", () => {
    const drop = (name: string): string => dropText(POSTGRES, found.find(({ stored }) => stored === name)!);
    expect(["planted", "loud", "kept", "ticket", "live name"].map(drop)).toEqual([
      `DROP TRIGGER IF EXISTS "planted" ON "My garden"."Plant bed"`,
      `DROP FUNCTION IF EXISTS "My garden"."loud"(words text)`,
      `DROP MATERIALIZED VIEW IF EXISTS "My garden"."kept"`,
      `DROP SEQUENCE IF EXISTS "My garden"."ticket"`,
      `DROP INDEX "My garden"."live name"`,
    ]);
    expect(dropText(POSTGRES, storeFeature({ id: "fea-x000000000", name: "x", stored: "x", kind: "routine", routine: "procedure", text: "() AS ''" }, undefined))).toBe(`DROP PROCEDURE IF EXISTS "My garden"."x"`);
  });
});

describe("a session of reads", () => {
  it("of SQLite needs no statement, because the authorizer of the connection holds it", () => {
    const { read, reads, isWrite } = SQLITE_NATIVE;
    expect([reads, read("SELECT 1", [], 11)]).toEqual([{ begin: [], end: [], fail: [] }, []]);
    expect([isWrite({ errcode: 23 }), isWrite({ errcode: 1 }), isWrite(null)]).toEqual([true, false, false]);
  });

  it("of Postgres takes a query through a cursor, and a different text as it is", () => {
    const { read, reads, isWrite } = POSTGRES.native!;
    expect(read("(SELECT 1) UNION SELECT $1", [5], 11).map(({ kind, text, parameters }) => [kind, text, parameters])).toEqual([["native", 'DECLARE "datastore" NO SCROLL CURSOR FOR (SELECT 1) UNION SELECT $1', [5]], ["read", 'FETCH FORWARD 11 FROM "datastore"', []]]);
    expect(read("EXPLAIN SELECT 1", [], 11).map(({ kind, text }) => [kind, text])).toEqual([["native", "EXPLAIN SELECT 1"]]);
    // The query of the place comes before the text, so the text cannot make the transaction write again.
    expect(reads.begin.map(({ kind }) => kind)).toEqual(["define", "read"]);
    expect([isWrite({ code: "25006" }), isWrite({ code: "42601" }), isWrite(null)]).toEqual([true, false, false]);
  });

  it("of MySQL sends only the texts that the store holds to reads", () => {
    const { read, reads, isWrite } = MYSQL_DIALECT.native!;
    expect(reads.begin.map(({ text }) => text)).toEqual(["SET SESSION TRANSACTION READ ONLY", "START TRANSACTION READ ONLY"]);
    expect(read("-- a note\n(select 1)", [], 11).map(({ kind, text }) => [kind, text])).toEqual([["define", "SET SESSION sql_select_limit = 11"], ["native", "-- a note\n(select 1)"]]);
    // The store refuses a usual write itself.
    expect(read("DELETE FROM log", [], 11)).toHaveLength(2);
    for (const text of ["CALL clear_log()", "/*! CALL clear_log() */", "/*!50000 BEGIN NOT ATOMIC COMMIT; */ SELECT 1", "COMMIT", "SET SESSION TRANSACTION READ WRITE", "", "`SELECT`"]) expect(() => read(text, [], 11), text).toThrow(expect.objectContaining({ code: "READ_ONLY" }) as Error);
    expect([isWrite({ errno: 1792 }), isWrite({ errno: 1064 }), isWrite(undefined)]).toEqual([true, false, false]);
  });
});
