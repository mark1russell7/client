/** A temporary measurement of the time of a server. It leaves the branch before the review. */

import { it } from "vitest";
import { checkMigrationCuts } from "../../test/migration-cuts.js";
import { mysqlPool } from "../../test/mysql-wire.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { mysqlAdapter, type MysqlConnection, type MysqlPool } from "./index.js";

const url = process.env["MEASURE_URL"] ?? "";
const name = process.env["MEASURE_NAME"] ?? "";
const settings = (process.env["MEASURE_SET"] ?? "").split(";").filter(Boolean);
const session = (process.env["MEASURE_SESSION"] ?? "").split(";").filter(Boolean);
const OPENS = 10;

const kindOf = (sql: string): string => {
  const words = sql.replace(/`[^`]*`/g, "").split(/[\s(]+/);
  if (sql.startsWith("ALTER TABLE")) return /ADD CONSTRAINT/.test(sql) ? "ADD KEY" : /ADD COLUMN/.test(sql) ? "ADD COLUMN" : /DROP COLUMN/.test(sql) ? "DROP COLUMN" : "ALTER";
  if (sql.startsWith("SELECT 'column'")) return "STATE";
  if (sql.includes("information_schema")) return "FEATURES";
  return words.slice(0, words[0] === "SELECT" || words[0] === "WITH" ? 1 : 2).join(" ");
};

it.runIf(url !== "")(`measures ${name}`, { timeout: 600_000 }, async () => {
  const server = mysqlPool({ url });
  const admin = await server.getConnection();
  const rows = async (sql: string): Promise<Record<string, unknown>[]> => {
    try {
      const [result] = await admin.query(sql);
      return Array.isArray(result) ? (result as Record<string, unknown>[]) : [];
    } catch (error) {
      return [{ error: String(error) }];
    }
  };
  for (const one of settings) console.log(one, JSON.stringify(await rows(one)));
  const kinds = new Map<string, { n: number; ms: number }>();
  const timed = async <T,>(kind: string, work: () => Promise<T>): Promise<T> => {
    const from = performance.now();
    try {
      return await work();
    } finally {
      const now = kinds.get(kind) ?? { n: 0, ms: 0 };
      kinds.set(kind, { n: now.n + 1, ms: now.ms + performance.now() - from });
    }
  };
  const pools: ReturnType<typeof mysqlPool>[] = [];
  const made: string[] = [];
  const ready = new WeakSet<object>();
  const open = async () => {
    const database = `m_${Date.now().toString(36)}_${made.length}`;
    made.push(database);
    await timed("CREATE DATABASE", () => admin.query(`CREATE DATABASE \`${database}\``));
    const pool = mysqlPool({ url, database });
    pools.push(pool);
    const wrapped: MysqlPool = {
      getConnection: async (): Promise<MysqlConnection> => {
        const one = await timed("CONNECT", () => pool.getConnection());
        if (session.length > 0 && !ready.has(one)) for (const sql of session) await one.query(sql);
        return { ...one, query: (sql) => timed(kindOf(sql), () => one.query(sql)), execute: (sql, values) => timed(kindOf(sql), () => one.execute(sql, values)) };
      },
    };
    const adapter = await mysqlAdapter({ catalog: CONTRACT_CATALOG, pool: wrapped });
    return { ...adapter, close: async () => { await adapter.close(); pool.end(); } };
  };
  const status = async (): Promise<Map<string, number>> => new Map((await rows("SHOW GLOBAL STATUS")).map((row) => [String(row["Variable_name"]), Number(row["Value"])]));
  const files = async (): Promise<Map<string, number[]>> =>
    new Map((await rows("SELECT event_name AS name, count_misc AS n, sum_timer_misc / 1000000000 AS ms, sum_timer_write / 1000000000 AS wms FROM performance_schema.file_summary_by_event_name")).map((row) => [String(row["name"]), [Number(row["n"]), Number(row["ms"]), Number(row["wms"])]]));
  const report = async (title: string, work: () => Promise<void>): Promise<void> => {
    kinds.clear();
    const [before, filesBefore] = [await status(), await files()];
    const from = performance.now();
    await work();
    const ms = performance.now() - from;
    const [after, filesAfter] = [await status(), await files()];
    const lines = [...kinds].sort((a, b) => b[1].ms - a[1].ms).map(([kind, { n, ms: sum }]) => `   ${kind.padEnd(22)} n=${String(n).padStart(5)} sum=${sum.toFixed(0).padStart(6)} ms mean=${(sum / n).toFixed(2)} ms`);
    const moved = [...after].filter(([key]) => /fsyncs|Handler_commit|Com_commit|Com_create|Com_alter|log_writes|Binlog_cache_use|Binlog_commits|data_writes|Questions/.test(key)).map(([key, value]) => [key, value - (before.get(key) ?? 0)] as const).filter(([, value]) => value > 0);
    const synced = [...filesAfter].map(([key, [n = 0, t = 0, w = 0]]) => [key, n - (filesBefore.get(key)?.[0] ?? 0), t - (filesBefore.get(key)?.[1] ?? 0), w - (filesBefore.get(key)?.[2] ?? 0)] as const).filter(([, , t, w]) => t + w > 5).sort((a, b) => b[2] - a[2]);
    console.log([`== ${name} | ${title}: ${ms.toFixed(0)} ms, ${(ms / OPENS).toFixed(0)} ms for one store`, ...lines, `   status ${moved.map(([key, value]) => `${key}=${value}`).join(" ")}`, ...synced.slice(0, 8).map(([key, n, t, w]) => `   file ${key} misc=${n} misc_ms=${t.toFixed(0)} write_ms=${w.toFixed(0)}`)].join("\n"));
  };
  console.log(name, JSON.stringify((await rows("SHOW GLOBAL VARIABLES WHERE Variable_name IN ('version','log_bin','sync_binlog','innodb_flush_log_at_trx_commit','innodb_flush_method','innodb_doublewrite','innodb_redo_log_capacity','innodb_log_file_size','innodb_buffer_pool_size','performance_schema','skip_name_resolve','foreign_key_checks','innodb_file_per_table','datadir')")).map((row) => Object.values(row).join("="))));
  await (await open()).close();
  await report("open", async () => {
    for (let index = 0; index < OPENS; index++) await (await open()).close();
  });
  await report("migration cuts", async () => {
    let count = 0;
    const stop = new Error("enough");
    await checkMigrationCuts(async () => {
      if (count++ >= OPENS) throw stop;
      return open();
    }).catch((error: unknown) => {
      if (error !== stop) throw error;
    });
  });
  await report("drop", async () => {
    for (const database of made) await timed("DROP DATABASE", () => admin.query(`DROP DATABASE \`${database}\``));
  });
  for (const pool of pools) pool.end();
  admin.release();
  server.end();
});
