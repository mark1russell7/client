/** A temporary measurement of the time of a server. It leaves the branch before the review. */

import pg from "pg";
import { it } from "vitest";
import { checkMigrationCuts } from "../../test/migration-cuts.js";
import { CONTRACT_CATALOG } from "../testing/fixtures.js";
import { postgresAdapter, type PostgresPool } from "./index.js";

const url = process.env["MEASURE_PG_URL"] ?? "";
const name = process.env["MEASURE_NAME"] ?? "";
const settings = (process.env["MEASURE_SET"] ?? "").split(";").filter(Boolean);
const OPENS = 10;

const kindOf = (sql: string): string => {
  if (sql.startsWith("SELECT 'column'")) return "STATE";
  if (sql.startsWith("ALTER TABLE")) return /ADD CONSTRAINT/.test(sql) ? "ADD KEY" : "ALTER";
  if (/^(?:SELECT|WITH)/.test(sql)) return sql.includes("pg_catalog") || sql.includes("pg_") ? `CATALOG ${sql.length}` : "SELECT";
  return sql.split(/\s+/).slice(0, 2).join(" ");
};

it.runIf(url !== "")(`measures ${name}`, { timeout: 600_000 }, async () => {
  const pool = new pg.Pool({ connectionString: url, max: 10 });
  for (const one of settings) await pool.query(one);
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
  const wrapped = {
    connect: async () => {
      const client = await pool.connect();
      return new Proxy(client, {
        get: (own, key) => {
          const value = Reflect.get(own, key) as unknown;
          if (key === "query") return (query: { text: string }) => timed(kindOf(query.text), () => own.query(query as never) as unknown as Promise<unknown>);
          return typeof value === "function" ? (value as (...a: unknown[]) => unknown).bind(own) : value;
        },
      });
    },
  } as unknown as PostgresPool;
  let made = 0;
  const run = Date.now().toString(36);
  const open = () => postgresAdapter({ catalog: CONTRACT_CATALOG, pool: wrapped, schema: `m ${run} ${made++}` });
  const report = async (title: string, work: () => Promise<void>): Promise<void> => {
    kinds.clear();
    const from = performance.now();
    await work();
    const ms = performance.now() - from;
    const lines = [...kinds].sort((a, b) => b[1].ms - a[1].ms).slice(0, 16).map(([kind, { n, ms: sum }]) => `   ${kind.padEnd(22)} n=${String(n).padStart(5)} sum=${sum.toFixed(0).padStart(6)} ms mean=${(sum / n).toFixed(2)} ms`);
    console.log([`== ${name} | ${title}: ${ms.toFixed(0)} ms, ${(ms / OPENS).toFixed(0)} ms for one store`, ...lines].join("\n"));
  };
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
  await pool.end();
});
