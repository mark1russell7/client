/**
 * The round trip of the features of a store with a real server: a place with each kind of a feature goes into a catalog.
 * The catalog makes a new place, and the two places have the same features and do the same work. It also tries to leave a session of reads.
 */

import { rejects } from "@mark1russell7/rigor-testkit";
import { describe, expect, it } from "vitest";
import type { Catalog } from "../src/catalog/records.js";
import { openDatastore, type Datastore, type StoreAdapter } from "../src/contract/index.js";
import { TO_CATALOG } from "../src/testing/fixtures.js";

const EMPTY: Catalog = { workspace: "features", tables: [], columns: [], links: [] };

/** The options of `describeFeatures`. */
export interface FeatureStoreOptions {
  readonly live: boolean;
  /** This function gives the name of a new, empty place. */
  readonly place: () => string;
  readonly open: (catalog: Catalog, place: string) => Promise<StoreAdapter>;
  /** This function does one statement in a place with no adapter, and gives its rows. */
  readonly ask: (place: string, sql: string) => Promise<readonly unknown[]>;
  /** The statements that make each kind of a feature that the store has. */
  readonly definitions: readonly string[];
  /** The kinds and the names that the reader must find. */
  readonly found: readonly string[];
  /** The statements that use each feature. The store refuses some of them. */
  readonly uses: readonly string[];
  /** The texts that try to write in a session of reads. Each one must fail. */
  readonly escapes: readonly string[];
  /** The query of the rows that an escape changes. */
  readonly rows: string;
}

/** This function adds the tests of the features of a store with a server. */
export function describeFeatures(name: string, { live, place, open, ask, definitions, found, uses, escapes, rows }: FeatureStoreOptions): void {
  describe.runIf(live)(`the features of ${name} on a real server`, () => {
    const store = async (where: string, catalog: Catalog): Promise<Datastore<Catalog>> =>
      openDatastore({ catalog, adapter: await open(catalog, where), changes: TO_CATALOG, features: true, native: { record: async () => undefined } });

    /** This function gives the answer of each statement: its rows, or the code of its error. */
    const behaviour = async (where: string): Promise<unknown> => {
      const answers: unknown[] = [];
      for (const sql of uses) answers.push([sql, await ask(where, sql).catch((error: { code?: string; errno?: number }) => `refused ${error.code ?? error.errno}`)]);
      return answers;
    };

    /** This function makes a place with each feature. The adapter makes the place itself. */
    const filled = async (): Promise<string> => {
      const where = place();
      await (await store(where, EMPTY)).close();
      for (const sql of definitions) await ask(where, sql);
      return where;
    };

    it("come back from an import and an export of a place with each of them", { timeout: 60_000 }, async () => {
      const [first, second] = [await filled(), place()];
      const source = await store(first, EMPTY);
      const features = await source.features();
      await source.close();
      expect(features.map(({ kind, stored }) => `${kind} ${stored}`)).toEqual(found);

      const catalog: Catalog = { ...EMPTY, features };
      const target = await store(second, EMPTY);
      expect(await target.change([catalog])).toMatchObject({ ok: true });
      expect(await target.features()).toEqual(features);
      await target.close();
      expect(await behaviour(second)).toEqual(await behaviour(first));
      // A second open with the same catalog changes nothing, and the first place takes the catalog that came from it.
      for (const where of [first, second]) {
        const again = await store(where, catalog);
        expect(await again.features()).toEqual(features);
        await again.close();
      }
    });

    it("cannot write from a text that reads", { timeout: 60_000 }, async () => {
      const where = await filled();
      const reader = await store(where, EMPTY);
      const before = await ask(where, rows);
      for (const text of escapes) await rejects(() => reader.native.read(text), text);
      expect(await ask(where, rows)).toEqual(before);
      // The next read has a new session, so a text cannot change the settings of a later one.
      expect(await reader.native.read(rows)).toMatchObject({ more: false });
      await reader.close();
    });
  });
}
