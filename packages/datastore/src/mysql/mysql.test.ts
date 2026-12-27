/**
 * The MySQL adapter with a pool of the tests: the product from the version, the strict mode, the statements of a connection, and the
 * differences between MySQL and MariaDB. The file `mysql.contract.test.ts` has the tests with real servers.
 */

import { describe, expect, it } from "vitest";
import { CAPABILITY_IDS } from "../contract/index.js";
import { dialectWords } from "../sql/capabilities.js";
import type { SqlDialect } from "../sql/index.js";
import { mysqlDatabases } from "../../test/mysql-databases.js";
import { CONTRACT_CATALOG, PEOPLE } from "../testing/fixtures.js";
import { MARIADB_CAPABILITIES, MARIADB_DIALECT, MYSQL_CAPABILITIES, MYSQL_DIALECT, mysqlAdapter, type MysqlPool } from "./index.js";

const STRICT = "ONLY_FULL_GROUP_BY,STRICT_TRANS_TABLES,NO_ENGINE_SUBSTITUTION";

/** This function makes a pool that keeps its statements. `fail` can throw before a statement. */
function fakePool({ version = "8.4.3", mode = STRICT, fail = () => undefined, answers = {} }: { readonly version?: string; readonly mode?: string; readonly fail?: (sql: string) => void; readonly answers?: Readonly<Record<string, object>> } = {}) {
  const queries: string[] = [];
  const executed: (readonly [string, readonly unknown[]])[] = [];
  const ends: string[] = [];
  /** This function gives the answer to a statement. A frame gets its lock. */
  const answer = (sql: string): readonly [unknown, unknown] => {
    fail(sql);
    if (answers[sql] !== undefined) return [answers[sql], undefined];
    if (sql.startsWith("SELECT VERSION()")) return [[{ version, mode }], []];
    if (sql.startsWith("SELECT GET_LOCK")) return [[{ locked: 1 }], []];
    return sql.startsWith("SELECT") ? [[], []] : [{ affectedRows: 1 }, undefined];
  };
  const pool: MysqlPool = {
    getConnection: async () => ({
      query: async (sql) => {
        queries.push(sql);
        return answer(sql);
      },
      execute: async (sql, values) => {
        executed.push([sql, values]);
        return answer(sql);
      },
      release: () => void ends.push("release"),
      destroy: () => void ends.push("destroy"),
    }),
  };
  return { pool, queries, executed, ends };
}

describe("the adapter", () => {
  it.each([
    ["8.4.3", MYSQL_CAPABILITIES, "utf8mb4_0900_bin"],
    ["11.4.4-MariaDB-ubu2404", MARIADB_CAPABILITIES, "utf8mb4_nopad_bin"],
  ])("finds the product of the version %s", async (version, capabilities, collation) => {
    const { pool, queries, ends } = fakePool({ version });
    const adapter = await mysqlAdapter({ catalog: CONTRACT_CATALOG, pool });
    expect(adapter.capabilities).toBe(capabilities);
    const tables = queries.filter((sql) => sql.startsWith("CREATE TABLE"));
    expect(tables.length).toBeGreaterThan(CONTRACT_CATALOG.tables.length);
    // The server commits each definition, so an open has few more of them than tables. A statement for each index and each key made 52.
    expect(queries.filter((sql) => /^(?:CREATE|ALTER)/.test(sql)).length - tables.length).toBeLessThan(4);
    for (const sql of tables) expect(sql).toContain(`COLLATE ${collation}`);
    // The definitions are behind the lock of the database, and there is no transaction around them.
    expect(queries[1]).toMatch(/^SELECT GET_LOCK/);
    expect(queries.at(-1)).toMatch(/^SELECT RELEASE_LOCK/);
    expect(queries).not.toContain("START TRANSACTION");
    expect(new Set(ends)).toEqual(new Set(["release"]));
    expect(adapter.observe).toBeUndefined();
    await adapter.close();
  });

  it("refuses a session that takes a bad value with only a warning", async () => {
    const { pool, queries, ends } = fakePool({ mode: "NO_ENGINE_SUBSTITUTION" });
    await expect(mysqlAdapter({ catalog: CONTRACT_CATALOG, pool })).rejects.toMatchObject({ code: "BAD_ADAPTER", message: expect.stringContaining("STRICT_TRANS_TABLES") });
    expect(queries).toHaveLength(1);
    expect(ends).toEqual(["release"]);
  });

  it("sends the values of a write with a prepared statement in one transaction", async () => {
    const { pool, queries, executed } = fakePool();
    const adapter = await mysqlAdapter({ catalog: CONTRACT_CATALOG, pool });
    queries.length = 0;
    await adapter.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }]);
    expect(queries.slice(0, 2)).toEqual(["SET TRANSACTION ISOLATION LEVEL REPEATABLE READ", "START TRANSACTION"]);
    expect(queries.at(-1)).toBe("COMMIT");
    expect(executed.some(([sql, values]) => sql.startsWith("INSERT INTO `s-people`") && values.includes("p1"))).toBe(true);
    await adapter.close();
  });

  it("sends the text of a person as one prepared statement, and a result with no count changed nothing", async () => {
    const { pool, queries, executed } = fakePool({ answers: { "UPDATE a": {}, "UPDATE b": { affectedRows: 3 } } });
    const adapter = await mysqlAdapter({ catalog: CONTRACT_CATALOG, pool });
    queries.length = 0;
    expect([await adapter.native!.write("UPDATE a", [], 11), await adapter.native!.write("UPDATE b", [], 11)]).toEqual([{ rows: [], changes: 0 }, { rows: [], changes: 3 }]);
    expect([executed, queries]).toEqual([[["UPDATE a", []], ["UPDATE b", []]], ["BEGIN", "COMMIT", "BEGIN", "COMMIT"]]);
    await adapter.close();
  });

  it("closes a lost connection, also in the first question to the server, and sends no more statements to it", async () => {
    const cut = Object.assign(new Error("Connection lost: The server closed the connection."), { code: "PROTOCOL_CONNECTION_LOST" });
    const first = fakePool({ fail: () => { throw cut; } });
    await expect(mysqlAdapter({ catalog: CONTRACT_CATALOG, pool: first.pool })).rejects.toBe(cut);
    expect([first.queries.length, first.ends]).toEqual([1, ["destroy"]]);

    let isLost = false;
    const { pool, queries, ends } = fakePool({ fail: (sql) => { if (isLost && !sql.startsWith("SET")) throw cut; } });
    const adapter = await mysqlAdapter({ catalog: CONTRACT_CATALOG, pool });
    [ends.length, queries.length, isLost] = [0, 0, true];
    await expect(adapter.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }])).rejects.toBe(cut);
    await expect(adapter.collection("s-people").get("p1")).rejects.toBe(cut);
    expect(ends).toEqual(["destroy", "destroy"]);
    expect(queries).not.toContain("ROLLBACK");
    await adapter.close();
  });

  it("does not use a connection again when its rollback fails", async () => {
    let isLost = false;
    const { pool, ends } = fakePool({
      fail: (sql) => {
        if (isLost && !sql.startsWith("S")) throw new Error("the server closed the connection");
      },
    });
    const adapter = await mysqlAdapter({ catalog: CONTRACT_CATALOG, pool });
    ends.length = 0;
    isLost = true;
    await expect(adapter.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }])).rejects.toThrow("the server closed the connection");
    expect(ends).toEqual(["destroy"]);
    await adapter.close();
  });
});

describe("the databases of the tests with a real server", () => {
  it("lets each of two programs wait until the server has their new database", async () => {
    const steps: string[] = [];
    let create = (): void => undefined;
    const held = new Promise<void>((resolve) => {
      create = resolve;
    });
    const { pool, queries } = fakePool();
    const slow: MysqlPool = {
      getConnection: async () => {
        const connection = await pool.getConnection();
        return {
          ...connection,
          query: async (sql) => {
            await held;
            steps.push(sql);
            return connection.query(sql);
          },
        };
      },
    };
    const databases = mysqlDatabases(slow, []);
    const opened = ["first", "second"].map((program) => databases.make("garden").then(() => steps.push(program)));
    // The server is slow, so a program that does not wait gets its turn here.
    await new Promise((resolve) => void setImmediate(resolve));
    create();
    await Promise.all(opened);
    expect(steps).toEqual(["CREATE DATABASE `garden`", "first", "second"]);
    await databases.drop();
    expect(queries).toEqual(["CREATE DATABASE `garden`", "DROP DATABASE `garden`"]);
  });

  it("sends the first statements before the first database, and an error of one of them stops nothing", async () => {
    const steps: string[] = [];
    const { pool } = fakePool();
    const server: MysqlPool = {
      getConnection: async () => ({
        ...(await pool.getConnection()),
        query: async (sql) => {
          steps.push(sql);
          if (sql === "SET bad") throw new Error("the server does not know it");
          return [[], []];
        },
      }),
    };
    const databases = mysqlDatabases(server, ["SET good", "SET bad"]);
    await databases.make("garden");
    expect(steps).toEqual(["SET good", "SET bad", "CREATE DATABASE `garden`"]);
  });
});

describe("the capability lists", () => {
  it.each([["MySQL", MYSQL_CAPABILITIES], ["MariaDB", MARIADB_CAPABILITIES]])("of %s tell that a definition change has no rollback, at each definition that the store does", (_name, list) => {
    const lines = CAPABILITY_IDS.filter((id) => list[id].how.endsWith("The change commits at once, and it has no rollback."));
    expect(lines).toEqual(["define-container", "define-field", "define-type", "define-key", "define-link"]);
  });

  it("take the words from the dialect, so a store with a rollback does not have them", () => {
    expect(dialectWords({ ...MYSQL_DIALECT, rollsBack: false }).definitions).toMatch(/no rollback/);
    expect(dialectWords({ ...MYSQL_DIALECT, rollsBack: true }).definitions).toBeUndefined();
  });
});

describe("the dialects", () => {
  it.each([
    [1451, "link"],
    [1452, "link"],
    [1062, "unique"],
    [1205, "retry"],
    [1213, "retry"],
    [1020, "retry"],
    [1406, "value"],
    [1690, "range"],
    [1146, undefined],
  ])("give the error %i the fault %s", (errno, fault) => {
    for (const dialect of [MYSQL_DIALECT, MARIADB_DIALECT]) expect(dialect.faultOf({ errno })).toBe(fault);
  });

  it("give no fault for an error with no number", () => {
    expect(MYSQL_DIALECT.faultOf(new Error("lost"))).toBeUndefined();
    expect(MYSQL_DIALECT.faultOf(undefined)).toBeUndefined();
  });

  it("have the same data, but for the name, the collation, the JSON column, the features and the index of a long text", () => {
    /** The data of a dialect, with the result of each function that a product can change. */
    const facts = (dialect: SqlDialect): Record<string, unknown> => ({ ...(JSON.parse(JSON.stringify(dialect)) as object), unique: dialect.uniquePart("x", "text"), uniqueId: dialect.uniquePart("x", "id"), typed: dialect.expressions.typed("?", "text") });
    const [mysql, maria] = [facts(MYSQL_DIALECT), facts(MARIADB_DIALECT)];
    expect(Object.keys(mysql).filter((key) => JSON.stringify(mysql[key]) !== JSON.stringify(maria[key]))).toEqual(["system", "types", "tableOptions", "state", "features", "unique", "typed"]);
  });

  it("give each cell a new form for a change of its type", () => {
    const { toJson, cast, ofJson, jsonText } = MYSQL_DIALECT.conversions;
    expect([toJson("c", "yes-no"), toJson("c", "number"), toJson("c", "text")]).toEqual(["IF(c, 'true', 'false')", "CAST(c AS CHAR)", "JSON_QUOTE(c)"]);
    expect([cast("c", "yes-no"), cast("c", "number"), cast("c", "text")]).toEqual(["(c = 'true')", "CAST(c AS DOUBLE)", "CAST(c AS CHAR)"]);
    expect(ofJson("c")).toContain("JSON_UNQUOTE(c)");
    expect(jsonText("c")).toBe("CAST(c AS CHAR)");
  });
});
