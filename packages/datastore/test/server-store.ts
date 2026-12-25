/**
 * The tests of an SQL store with a real server, next to the contract tests: the queries of the corpus, random batches, the changes of
 * a type, texts that a store can change, two programs at the same time, and documents in the tables of a mapping. Each case gets a new place: a schema or a database.
 */

import { describe, expect, it } from "vitest";
import type { Catalog } from "../src/catalog/records.js";
import { openDatastore, type DatastoreRow, type StoreAdapter } from "../src/contract/index.js";
import { memoryAdapter } from "../src/memory/index.js";
import { CONTRACT_CATALOG, row } from "../src/testing/fixtures.js";
import { tableContender } from "../src/testing/index.js";
import { checkBatches, type BatchOptions } from "./batches.js";
import { checkMigrationCuts } from "./migration-cuts.js";
import { CORPUS_ROWS, corpusResults } from "./query-corpus.js";
import { itAgreesWithTheReference } from "./server-differential.js";
import { checkTypeChange, TYPE_CHANGES, typedCatalog } from "./type-changes.js";

/** The options of `describeServerStore`. */
export interface ServerStoreOptions {
  /** True: the server is there. Without it, no test starts. */
  readonly live: boolean;
  /** This function gives the name of a new, empty place. */
  readonly place: () => string;
  /** This function opens an adapter on a place. Two adapters on one place are two programs. */
  readonly open: (catalog: Catalog, place: string) => Promise<StoreAdapter>;
  readonly checkedAt: BatchOptions["checkedAt"];
}

/** This function adds the tests of an SQL store with a server. */
export function describeServerStore(name: string, { live, place, open, checkedAt }: ServerStoreOptions): void {
  describe.runIf(live)(`${name} on a real server`, () => {
    /** This function does the work with an adapter on a new place, and closes the adapter. */
    const withAdapter = async (catalog: Catalog, work: (adapter: StoreAdapter) => Promise<void>): Promise<void> => {
      const adapter = await open(catalog, place());
      try {
        await work(adapter);
      } finally {
        await adapter.close();
      }
    };

    it("gives the rows of the reference evaluator for each query of the corpus", () =>
      withAdapter(CONTRACT_CATALOG, async (adapter) => {
        const [reference, store] = [memoryAdapter(), adapter].map((one) => openDatastore({ catalog: CONTRACT_CATALOG, adapter: one }));
        await reference!.write(CORPUS_ROWS);
        await store!.write(CORPUS_ROWS);
        expect(await corpusResults(store!)).toEqual(await corpusResults(reference!));
      }));

    itAgreesWithTheReference(tableContender(name, (catalog) => open(catalog, place())));

    it(`does random batches as ${checkedAt === "core" ? "the memory store" : "SQLite"} does them`, { timeout: 120_000 }, () => withAdapter(CONTRACT_CATALOG, (adapter) => checkBatches({ adapter, checkedAt, runs: 40 })));

    it.each(TYPE_CHANGES)("gives each cell its new form from %s to %s", (from, to, values) => withAdapter(typedCatalog(from), (adapter) => checkTypeChange(adapter, from, to, values)));

    it("leaves a stated state after a cut at each call of a migration, and a plan of the rest ends it", { timeout: 300_000 }, async () => {
      expect([...(await checkMigrationCuts(() => open(CONTRACT_CATALOG, place())))].sort()).toEqual([0, 1, 2, 3]);
    });

    it("keeps each text, each id and each JSON value as it is", () =>
      withAdapter(CONTRACT_CATALOG, async (adapter) => {
        const rows: DatastoreRow[] = ["a", "A", "a ", "\u00E1", "\u{1F33B}", "it's", "back\\slash", "100%_"].map((id) => row(id, { title: `${id}\n\t"${id}"` }));
        const documents: DatastoreRow[] = [{ deep: [{ a: null, b: [1.5, -2, 1e21, "\u{1F33B}", "\\u0041", true] }] }, "a text", 5, false, []].map((body, index) => row(`d${index}`, { body }));
        const long = row("long", { title: "\u00E9".repeat(100_000) });
        await adapter.write([...rows, long].map((one) => ({ type: "set", collection: "s-teams", id: one.id, row: one })));
        await adapter.write(documents.map((one) => ({ type: "set", collection: "s-documents", id: one.id, row: one })));
        expect(await adapter.collection("s-teams").getAll()).toEqual([...rows, long]);
        expect(await adapter.collection("s-documents").getAll()).toEqual(documents);
        expect(await adapter.collection("s-teams").get("A ")).toBeUndefined();
      }));

    it("keeps a cell with no column in the catalog", () =>
      withAdapter(CONTRACT_CATALOG, async (adapter) => {
        const one: DatastoreRow = { id: "g1", values: { s_title: "Garden", s_new: { a: [1] } } };
        await adapter.write([{ type: "set", collection: "s-teams", id: "g1", row: one }]);
        expect(await adapter.collection("s-teams").get("g1")).toEqual(one);
      }));

    it("opens a new place for two programs at the same time", async () => {
      const where = place();
      const adapters = await Promise.all([open(CONTRACT_CATALOG, where), open(CONTRACT_CATALOG, where)]);
      await adapters[0]!.write([{ type: "set", collection: "s-teams", id: "g1", row: row("g1", { title: "Garden" }) }]);
      expect(await adapters[1]!.collection("s-teams").getAll()).toEqual([row("g1", { title: "Garden" })]);
      await Promise.all(adapters.map((adapter) => adapter.close()));
    });

    it("loses no write of two programs that change one row with its version", { timeout: 60_000 }, async () => {
      const where = place();
      const adapters = await Promise.all([open(CONTRACT_CATALOG, where), open(CONTRACT_CATALOG, where)]);
      await adapters[0]!.write([{ type: "set", collection: "s-people", id: "p1", row: row("p1", { name: "Ada", age: 0 }) }]);
      /** This function adds one to the row, and tries again after a write of a different program. */
      const add = async (adapter: StoreAdapter): Promise<void> => {
        for (;;) {
          const now = (await adapter.collection("s-people").get("p1"))!;
          const next = row("p1", { name: "Ada", age: (now.values["s_age"] as number) + 1 });
          try {
            await adapter.write([{ type: "set", collection: "s-people", id: "p1", row: next, expectedVersion: adapter.versionOf!(now) }]);
            return;
          } catch (error) {
            if ((error as { code?: string }).code !== "VERSION_CONFLICT") throw error;
          }
        }
      };
      await Promise.all(Array.from({ length: 12 }, (_, index) => add(adapters[index % 2]!)));
      expect((await adapters[1]!.collection("s-people").get("p1"))!.values["s_age"]).toBe(12);
      await Promise.all(adapters.map((adapter) => adapter.close()));
    });
  });
}
