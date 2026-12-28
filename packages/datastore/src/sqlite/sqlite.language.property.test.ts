/**
 * The properties of the SQLite adapter over the full query language and over a live file.
 *
 * - Each query gives the rows of the memory adapter, for each split of its steps between SQLite and the core, and on a file.
 *   The queries have each step of the language, also `distinct` and `sets`.
 * - A file that follows a walk of changes of its catalog has the rows of the memory adapter, and the tables of a new file.
 *   A change that needs a capability with the level `none` in SQLite gives a refusal, and it changes nothing. A change of a
 *   feature that SQLite has gives a refusal too, because this host gives no right to it.
 *
 * The seeds come from `rigor-generators`, so each run checks the same cases.
 */

import { seedOf } from "@mark1russell7/rigor-generators";
import { openDatabase } from "@mark1russell7/sqlite";
import fc from "fast-check";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { schemaAlgebra } from "../catalog/index.js";
import { isLive, type Catalog } from "../catalog/records.js";
import type { CapabilityId } from "../contract/capabilities.js";
import { DatastoreRefusal, openDatastore, type StoreAdapter } from "../contract/index.js";
import { memoryAdapter } from "../memory/index.js";
import { fullCatalogs } from "../../test/arbitraries.js";
import { contents, sortedRows, stepOn, steps, tablesOf } from "../../test/cases.js";
import { changeOf, steps as changeSteps } from "../../test/changes.js";
import { queryNumbers, queryOf } from "../../test/queries.js";
import { META_TABLE, sqliteAdapter, sqlTables } from "./index.js";

/** The catalogs that have a table with a live column. */
const cases = fullCatalogs.filter((catalog) => tablesOf(catalog).length > 0 && catalog.columns.some(isLive));

/** This function gives an adapter with the level `core` for some capabilities, so the planner gives these steps to the core. */
const weaker = (adapter: StoreAdapter, ids: readonly CapabilityId[]): StoreAdapter => ({
  ...adapter,
  capabilities: { ...adapter.capabilities, ...Object.fromEntries(ids.map((id) => [id, { ...adapter.capabilities[id], level: "core" }])) },
});

/** A commit of a test file does not wait for the disk. The disk of a CI runner makes each wait long. */
const QUICK = { synchronous: "OFF" } as const;

/** The capabilities that the core does in each split. The first list is the capability list of the adapter. */
const SPLITS: readonly (readonly CapabilityId[])[] = [[], ["totals"], ["filter"], ["link"], ["filter", "totals"], ["filter", "totals", "link"]];

describe("a query on SQLite", () => {
  it("gives the rows of the memory adapter for each part of the language, at each split of its steps", async () => {
    const seen = new Set<string>();
    const ops = new Set<string>();
    await fc.assert(
      fc.asyncProperty(cases, steps, fc.array(queryNumbers, { minLength: 2, maxLength: 6 }), async (catalog, plan, numbers) => {
        const memory = openDatastore({ catalog, adapter: memoryAdapter() });
        const adapter = sqliteAdapter({ catalog });
        // The splits share one database in memory. The last store has the same rows in a file on the disk.
        const folder = mkdtempSync(join(tmpdir(), "datastore-query-"));
        const onDisk = openDatastore({ catalog, adapter: sqliteAdapter({ catalog, path: join(folder, "store.db"), open: QUICK }) });
        const stores = [...SPLITS.map((ids) => openDatastore({ catalog, adapter: weaker(adapter, ids) })), onDisk];
        try {
          for (const step of plan) {
            const outcomes = [await stepOn(stores[0]!, catalog, step), await stepOn(onDisk, catalog, step)];
            const outcome = await stepOn(memory, catalog, step);
            expect(outcomes, `the outcome of ${JSON.stringify(step)}`).toEqual([outcome, outcome]);
          }
          for (const one of numbers) {
            const query = queryOf(catalog, one);
            if (query === undefined) continue;
            const expected = await memory.query(query);
            if (!expected.ok) throw new Error(`the query ${JSON.stringify(query)} gave problems: ${JSON.stringify(expected.problems)}`);
            if (expected.rows.length > 0) for (const part of Object.keys(query)) seen.add(part);
            for (const { op } of (query as { sets?: readonly { op: string }[] }).sets ?? []) if (expected.rows.length > 0) ops.add(op);
            for (const [index, store] of stores.entries()) {
              const result = await store.query(query);
              if (!result.ok) throw new Error(`the split ${index} of ${JSON.stringify(query)} gave problems: ${JSON.stringify(result.problems)}`);
              expect(result.columns).toEqual(expected.columns);
              expect(sortedRows(query, result.rows), `the split ${index} of ${JSON.stringify(query)}`).toEqual(sortedRows(query, expected.rows));
            }
          }
        } finally {
          await Promise.all([memory, ...stores].map((store) => store.close()));
          rmSync(folder, { recursive: true, force: true });
        }
      }),
      { seed: seedOf("datastore: each query at each split"), numRuns: 60 },
    );
    expect([...seen].sort()).toEqual(["compute", "distinct", "format", "from", "group", "joins", "limit", "order", "select", "sets", "where"]);
    expect([...ops].sort()).toEqual(["except", "intersect", "union", "union-all"]);
  });
});

describe("a live file that follows a walk of changes", () => {
  /** This function gives each table and each index of a file, as the adapter keeps them. */
  const shapeOf = (file: string, catalog: Catalog): unknown => {
    const db = openDatabase(file, { wal: false, readOnly: true });
    try {
      const live = new Set(sqlTables(catalog).keys());
      const tables = db.prepare(`SELECT stored, ddl FROM "${META_TABLE}" ORDER BY stored`).all() as { stored: string; ddl: string }[];
      const indexes = db.prepare("SELECT tbl_name AS stored, name, sql FROM sqlite_schema WHERE type = 'index' AND sql IS NOT NULL ORDER BY name").all() as { stored: string }[];
      expect(db.prepare("PRAGMA foreign_key_check").all()).toEqual([]);
      return [tables, indexes].map((list) => (list as { stored: string }[]).filter(({ stored }) => live.has(stored)));
    } finally {
      db.close();
    }
  };

  // Each walk makes two files on the disk. Each part draws the same 300 walks and does its own third of them.
  // Thus no part comes near the time limit of a test under coverage.
  const PARTS = [0, 1, 2];
  let changed = 0;
  let heldByStore = 0;
  const refused = new Set<string>();

  it.each(PARTS)("has the rows of the memory adapter after each change, and the tables of a new file at the end (part %i)", async (part) => {
    let drawn = 0;
    let hasFault = false;
    await fc.assert(
      fc.asyncProperty(cases, steps, changeSteps, async (catalog, plan, list) => {
        // After a fault, each smaller case runs, so the part finds the smallest one.
        if (!hasFault && drawn++ % PARTS.length !== part) return;
        const folder = mkdtempSync(join(tmpdir(), "datastore-walk-"));
        const file = join(folder, "store.db");
        const memory = openDatastore({ catalog, adapter: memoryAdapter(), changes: schemaAlgebra("walk") });
        const adapter = sqliteAdapter({ catalog, path: file, open: QUICK });
        const sqlite = openDatastore({ catalog, adapter, changes: schemaAlgebra("walk") });
        let now = catalog;
        try {
          for (const step of plan) expect(await stepOn(sqlite, catalog, step)).toBe(await stepOn(memory, catalog, step));
          for (const [n, step] of list.entries()) {
            const change = changeOf(now, step, n);
            const answerOf = (dryRun: boolean) => sqlite.change([change], { dryRun }).catch((error: unknown) => (error instanceof DatastoreRefusal ? error : Promise.reject(error)));
            const dry = await answerOf(true);
            const result = await answerOf(false);
            if (result instanceof DatastoreRefusal) {
              // The list of the adapter tells each refusal before the change, and a refusal changes nothing
              const isMissing = adapter.capabilities[result.capability!].level === "none";
              expect(result, `the refusal of ${JSON.stringify(change)}`).toMatchObject(isMissing ? { code: "NO_CAPABILITY" } : { code: "NO_RIGHT", capability: expect.stringMatching(/^feature-/) });
              expect(dry, `the dry run of ${JSON.stringify(change)}`).toMatchObject({ code: result.code, capability: result.capability });
              expect(sqlite.catalog).toEqual(now);
              expect(await contents(sqlite, now), `the rows after the refusal of ${JSON.stringify(change)}`).toEqual(await contents(memory, now));
              refused.add(result.capability!);
              continue;
            }
            const expected = await memory.change([change]);
            expect(dry, `the dry run of ${JSON.stringify(change)}`).toEqual(expected);
            // SQLite holds the unique values and the links, so a commit has its words. The dry run has the rows.
            const isOfStore = !expected.ok && expected.rows !== undefined && expected.rows.every(({ capability }) => capability === "unique" || capability === "keys");
            expect(result, `the result of ${JSON.stringify(change)}`).toEqual(isOfStore ? { ok: false, problems: [expect.stringMatching(/^A row (?:of the store )?breaks a /)] } : expected);
            if (isOfStore) heldByStore += 1;
            if (!expected.ok) continue;
            now = expected.catalog;
            changed += 1;
            expect(await contents(sqlite, now), `the rows after ${JSON.stringify(change)}`).toEqual(await contents(memory, now));
          }
          await sqlite.close();
          // The shape after the walk is the shape of a file that the last catalog makes.
          const fresh = join(folder, "fresh.db");
          await sqliteAdapter({ catalog: now, path: fresh, open: QUICK }).close();
          expect(shapeOf(file, now)).toEqual(shapeOf(fresh, now));
          const again = openDatastore({ catalog: now, adapter: sqliteAdapter({ catalog: now, path: file, open: QUICK }) });
          expect(await contents(again, now)).toEqual(await contents(memory, now));
          await again.close();
        } catch (error) {
          hasFault = true;
          throw error;
        } finally {
          await Promise.all([memory.close(), sqlite.close()]);
          rmSync(folder, { recursive: true, force: true });
        }
      }),
      { seed: seedOf("datastore: a live file follows its catalog"), numRuns: 300 },
    );
  });

  it("changes the catalog, meets a rule of the store and meets each refusal in the walks of all parts", () => {
    expect(changed).toBeGreaterThan(40);
    expect(heldByStore).toBeGreaterThan(0);
    expect([...refused].sort()).toEqual(["define-namespace", "document-value", "event-rows", "feature-check", "feature-generated", "feature-index", "feature-kept-view", "feature-partition", "feature-routine", "feature-sequence", "feature-table", "feature-trigger", "feature-type", "feature-view", "file-value", "graph-value", "index", "time-rows", "type-rows"]);
  });
});
