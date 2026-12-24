/**
 * The DuckDB adapter with an instance of the tests: its statements, the views of the files, the queue of the writes and the
 * refusals. The file `duckdb.contract.test.ts` has the tests with a real DuckDB.
 */

import { mkdir, mkdtemp, readFile, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rejects } from "@mark1russell7/rigor-testkit";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { folderAdapter } from "../folder/index.js";
import { SHAPES_CATALOG } from "../testing/shape-proofs.js";
import { native, read, write, type SqlRecord } from "../sql/index.js";
import { openDatastore } from "../contract/index.js";
import { CONTRACT_CATALOG, PEOPLE, TO_CATALOG } from "../testing/fixtures.js";
import { bucketFiles, DUCKDB_CAPABILITIES, DUCKDB_DIALECT, duckdbAdapter, type DuckdbInstance } from "./index.js";
import { connectionOf } from "./pool.js";

/** This function makes an instance that keeps its statements. `answer` gives the rows of a statement, or an error. */
function fakeInstance(answer: (sql: string) => readonly SqlRecord[] | Promise<readonly SqlRecord[]> = () => []) {
  const sent: { sql: string; values?: readonly unknown[] }[] = [];
  const state = { open: 0 };
  const instance: DuckdbInstance = {
    connect: async () => {
      state.open += 1;
      return {
        prepare: async (sql) => {
          const one: { sql: string; values?: readonly unknown[] } = { sql };
          sent.push(one);
          return {
            bind: (values) => void (one.values = values),
            runAndReadAll: async () => {
              const rows = [...(await answer(sql))];
              return { getRowObjectsJson: () => rows };
            },
          };
        },
        closeSync: () => void (state.open -= 1),
      };
    },
  };
  return { instance, sent, state, texts: () => sent.map(({ sql }) => sql) };
}

const PERSON = { type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! } as const;
const FILES = { "s-people": { format: "parquet", paths: ["it's/*.parquet"], id: "number" } } as const;

describe("a connection", () => {
  it("binds the values, and takes the count of a write out of its rows", async () => {
    const { instance, sent, state } = fakeInstance((sql) => (sql.startsWith("SELECT") ? [{ Count: "7" }] : sql.startsWith("DELETE") ? [{ Count: "3" }] : [{ a: 1 }]));
    const connection = await connectionOf(instance);
    expect(await connection.run(read("SELECT 7 AS Count"))).toEqual({ rows: [{ Count: "7" }], changes: 0 });
    expect(await connection.run(write("DELETE $1", ["x"]))).toEqual({ rows: [], changes: 3 });
    expect(await connection.run(native("UPDATE RETURNING a"))).toEqual({ rows: [{ a: 1 }], changes: 0 });
    expect(sent).toEqual([{ sql: "SELECT 7 AS Count" }, { sql: "DELETE $1", values: ["x"] }, { sql: "UPDATE RETURNING a" }]);
    connection.release(false);
    expect(state.open).toBe(0);
  });
});

describe("the adapter", () => {
  it("makes the sequence and the tables in one transaction, with no key and no index", async () => {
    const { instance, texts, state } = fakeInstance();
    const adapter = await duckdbAdapter({ catalog: CONTRACT_CATALOG, instance });
    const all = texts();
    expect(all[0]).toBe("BEGIN TRANSACTION");
    expect(all[2]).toBe('CREATE SEQUENCE "_datastore_places"');
    expect(all.find((sql) => sql.startsWith('CREATE TABLE "s-people"'))).toContain("nextval('_datastore_places')");
    expect(all.filter((sql) => /FOREIGN KEY|REFERENCES|CREATE (?:UNIQUE )?INDEX|CREATE OR REPLACE VIEW/.test(sql))).toEqual([]);
    expect(adapter.capabilities).toBe(DUCKDB_CAPABILITIES);
    expect(["unique", "keys", "define-key", "define-link"].map((id) => DUCKDB_CAPABILITIES[id as "keys"].level)).toEqual(["core", "core", "core", "core"]);
    expect(state.open).toBe(0);
    await adapter.close();
  });

  it("reads the files of a table through a view, and refuses a write to it", async () => {
    const { instance, texts, sent } = fakeInstance();
    const adapter = await duckdbAdapter({ catalog: CONTRACT_CATALOG, instance, files: FILES });
    expect(texts().some((sql) => sql.startsWith('CREATE TABLE "s-people"'))).toBe(false);
    const view = texts().find((sql) => sql.startsWith("CREATE OR REPLACE VIEW"))!;
    expect(view).toMatch(/^CREATE OR REPLACE VIEW "s-people" AS SELECT CAST\("number" AS VARCHAR\) AS "_id"/);
    expect(view).toContain('CAST("s_age" AS DOUBLE) AS "s_age"');
    expect(view).toContain('row_number() OVER () AS "_seq"');
    expect(view).toMatch(/FROM read_parquet\(\['it''s\/\*\.parquet'\]\)$/);
    sent.length = 0;
    expect(await rejects(() => adapter.write([PERSON]), "a write to a file table")).toMatchObject({ code: "READ_ONLY", message: expect.stringMatching(/s-people.*files/) });
    expect(sent).toEqual([]);
    await adapter.write([{ ...PERSON, collection: "s-teams" }]);
    expect(texts().some((sql) => sql.startsWith('INSERT INTO "s-teams"'))).toBe(true);
  });

  it("numbers the rows of files with no id column", async () => {
    const { instance, texts } = fakeInstance();
    await duckdbAdapter({ catalog: CONTRACT_CATALOG, instance, files: { "s-people": { format: "csv", paths: ["a.csv", "b.csv"] } } });
    expect(texts().find((sql) => sql.startsWith("CREATE OR REPLACE VIEW"))).toMatch(/SELECT CAST\(row_number\(\) OVER \(\) AS VARCHAR\) AS "_id".* FROM read_csv\(\['a\.csv', 'b\.csv'\]\)$/);
  });

  it("reads a column of a JSON file as JSON, and an empty cell stays empty", async () => {
    const { instance, texts } = fakeInstance();
    await duckdbAdapter({ catalog: CONTRACT_CATALOG, instance, files: { "s-documents": { format: "json", paths: ["a.json"] } } });
    expect(texts().find((sql) => sql.startsWith("CREATE OR REPLACE VIEW"))).toMatch(/\(CASE WHEN "s_body" IS NOT NULL THEN to_json\("s_body"\) END\) AS "s_body".* FROM read_json\(\['a\.json'\]\)$/);
  });

  it("refuses files for a table that the catalog does not have", async () => {
    const call = () => duckdbAdapter({ catalog: CONTRACT_CATALOG, instance: fakeInstance().instance, files: { "s-none": FILES["s-people"] } });
    expect(await rejects(call, "files with no table")).toMatchObject({ code: "BAD_CATALOG", message: expect.stringMatching(/s-none/) });
  });

  it("does the writes of two adapters of one instance one after the other", async () => {
    let [active, most] = [0, 0];
    const { instance } = fakeInstance(async (sql) => {
      if (sql === "BEGIN TRANSACTION") most = Math.max(most, (active += 1));
      await new Promise((resolve) => void setTimeout(resolve, 0));
      if (sql === "COMMIT" || sql === "ROLLBACK") active -= 1;
      return [];
    });
    const adapters = await Promise.all([1, 2].map(() => duckdbAdapter({ catalog: CONTRACT_CATALOG, instance })));
    await Promise.all(adapters.map((adapter) => adapter.write([PERSON])));
    expect([active, most]).toEqual([0, 1]);
  });
});

describe("the files of a file store", () => {
  let root = "";
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "duckdb-files-"));
  });
  afterEach(() => rm(root, { recursive: true, force: true }));

  it("get a local path for each file, and a file with no change is not copied again", async () => {
    const [store, folder] = [join(root, "store"), join(root, "copies")];
    await Promise.all([mkdir(store), mkdir(folder)]);
    const files = openDatastore({ catalog: SHAPES_CATALOG, adapter: await folderAdapter({ root: store }) });
    const papers = files.bucket("papers");
    const type = "application/vnd.apache.parquet";
    await papers.put("a [1]*.parquet", Buffer.from("first"), { type });
    await papers.put("b.parquet", Buffer.from("second"), { type });
    const names = ["a [1]*.parquet", "b.parquet"];
    const first = await bucketFiles(papers, { names, folder, format: "parquet", id: "visit" });
    expect(first).toEqual({ format: "parquet", id: "visit", paths: [expect.stringMatching(/^[^*?[]+\.parquet$/), expect.stringMatching(/\.parquet$/)] });
    expect(await Promise.all(first.paths.map((path) => readFile(path, "utf8")))).toEqual(["first", "second"]);

    const made = await Promise.all(first.paths.map(async (path) => (await stat(path)).ino));
    await papers.put("b.parquet", Buffer.from("third"), { type });
    const next = await bucketFiles(papers, { names, folder, format: "parquet" });
    expect(await Promise.all(next.paths.map((path) => readFile(path, "utf8")))).toEqual(["first", "third"]);
    expect([next.paths[0], (await stat(next.paths[0]!)).ino, next.paths[1] === first.paths[1]]).toEqual([first.paths[0], made[0], false]);
    expect(await rejects(() => bucketFiles(papers, { names: ["none.csv"], folder, format: "csv" }), "a file that is not there")).toMatchObject({ code: "BAD_ROWS", message: expect.stringMatching(/none\.csv/) });
    await files.close();
  });
});

describe("a text of a person", () => {
  const storeOn = async (answer: (sql: string) => readonly SqlRecord[]) => {
    const { instance, texts, sent } = fakeInstance(answer);
    const adapter = await duckdbAdapter({ catalog: CONTRACT_CATALOG, instance });
    sent.length = 0;
    return { texts, store: openDatastore({ catalog: CONTRACT_CATALOG, adapter, changes: TO_CATALOG, native: { writes: true, record: async () => undefined } }) };
  };

  it("is the source of a query in a transaction that reads", async () => {
    const { store, texts } = await storeOn((sql) => (sql.startsWith("SELECT") ? [{ a: 1 }] : []));
    expect(await store.native.read("SELECT 1 AS a -- one;\n ; ", { limit: 5 })).toEqual({ rows: [{ a: 1 }], more: false });
    expect(texts()).toEqual(["BEGIN TRANSACTION READ ONLY", "SELECT * FROM (SELECT 1 AS a -- one;\n \n) LIMIT 6", "ROLLBACK"]);
  });

  it.each([
    'Parser Error: syntax error at or near "UPDATE"\n\nLINE 1: SELECT * FROM (UPDATE a SET b = 1',
    "Parser Error: syntax error\n\nLINE 1: SELECT * FROM (  drop TABLE a",
    'TransactionContext Error: Cannot execute statement of type "INSERT" in a read-only transaction',
  ])("tells a write that DuckDB refused: %s", async (message) => {
    const { store } = await storeOn((sql) => {
      if (sql.startsWith("SELECT * FROM (")) throw new Error(message);
      return [];
    });
    expect(await rejects(() => store.native.read("one"), message)).toMatchObject({ code: "READ_ONLY" });
  });

  it("that writes gives the count of its rows and ends with a commit", async () => {
    const { store, texts } = await storeOn((sql) => (sql.startsWith("UPDATE") ? [{ Count: "2" }] : []));
    const { confirm } = (await store.native.write("UPDATE a SET b = $1", { values: [true] })) as { confirm: string };
    expect(texts()).toEqual([]);
    expect(await store.native.write("UPDATE a SET b = $1", { values: [true], confirm })).toMatchObject({ done: true, rows: [], changes: 2 });
    expect([texts().filter((sql) => sql.startsWith("UPDATE")), texts().at(-1)]).toEqual([["UPDATE a SET b = $1"], "COMMIT"]);
  });

  it("gives an error of a query as it is", async () => {
    const { store } = await storeOn((sql) => {
      if (sql.startsWith("SELECT * FROM (")) throw new Error('Catalog Error: Table with name updates does not exist! near "updates"');
      return [];
    });
    expect(String(await rejects(() => store.native.read("SELECT * FROM updates"), "a query of no table"))).toMatch(/^Error: Catalog Error/);
  });
});

describe("the dialect", () => {
  it("has the words of DuckDB for a cell, a number and an index", () => {
    const { conversions, expressions, dropIndex, uniquePart } = DUCKDB_DIALECT;
    expect([conversions.jsonText("c"), conversions.toJson("c", "text"), conversions.ofJson("c"), conversions.cast("c", "yes-no")]).toEqual(["CAST(c AS VARCHAR)", "(CASE WHEN c IS NOT NULL THEN to_json(c) END)", "(c ->> '$')", "CAST(c AS BOOLEAN)"]);
    expect([expressions.same("a", "b"), expressions.typed("$1", "number"), expressions.real("a"), expressions.finite("a"), expressions.divisor("a"), expressions.concat(["a", "b"])]).toEqual([
      "(a IS NOT DISTINCT FROM b)",
      "CAST($1 AS DOUBLE)",
      "CAST(a AS DOUBLE)",
      "(CASE WHEN isfinite(a) THEN a + 0 END)",
      "a",
      "(a || b)",
    ]);
    expect([dropIndex("t", 'by "a"'), uniquePart("c", "text")]).toEqual(['DROP INDEX "by ""a"""', "c"]);
  });

  it("makes no trigger, because the feed has no message of a different connection", () => {
    expect(DUCKDB_DIALECT.triggers("\"a\"", "a")).toEqual([]);
  });

  it.each([
    ["TransactionContext Error: Conflict on update!", "retry"],
    ["Conversion Error: Could not convert", "value"],
    ["Invalid Input Error: Malformed JSON", "value"],
    ["Out of Range Error: Overflow", "range"],
    ["Catalog Error: no table", undefined],
  ])("knows the fault of %s", (message, fault) => {
    expect(DUCKDB_DIALECT.faultOf(new Error(message))).toBe(fault);
    expect(DUCKDB_DIALECT.faultOf(message)).toBeUndefined();
  });
});
