/**
 * The tests of an SQL store with a real server behind a network with faults. A proxy of rigor-proxy is between the pool and the server, and
 * a seeded plan of rigor-chaos cuts, resets and delays its connections. The pool then opens the next connection, as after a restart of the
 * server. The checks are the same as for the engine in memory, and an adapter with no proxy tells what the store has.
 */

import { faultPlan } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { Catalog } from "../src/catalog/index.js";
import { openDatastore, storeFaultCode, type StoreAdapter } from "../src/contract/index.js";
import { CONTRACT_CATALOG, PEOPLE } from "../src/testing/fixtures.js";
import { checkFaultyChange, checkFaultyWrites, FAULT_ALGEBRA, FAULT_BATCHES } from "./fault-checks.js";

/** The options of `describeServerFaults`. */
export interface ServerFaultsOptions {
  /** The address of the server. With an empty text, no test starts. */
  readonly url: string;
  /** This function gives the name of a new, empty place: a schema or a database. */
  readonly place: () => string;
  /** This function opens an adapter on a place through an address. The end of the adapter closes its connections. */
  readonly open: (url: string, catalog: Catalog, place: string) => Promise<StoreAdapter>;
}

const SEEDS = [1, 2, 3, 4, 5];
/** The connections of a plan. The connections after them have no fault, so each loop of a test ends. */
const CONNECTIONS = 24;

/** This function adds the tests of an SQL store behind a network with faults. */
export function describeServerFaults(name: string, { url, place, open }: ServerFaultsOptions): void {
  /** This function starts a proxy with a seeded plan, and opens an adapter through it. A fault at the open is a fault of the connection, and it gets a new try. */
  async function openBehindFaults(seed: number, at: string): Promise<{ readonly adapter: StoreAdapter; readonly faults: () => number; readonly close: () => Promise<void> }> {
    const { hostname, port } = new URL(url);
    const plan = faultPlan({ connections: CONNECTIONS, perConnection: 1, kinds: { cut: 2, reset: 2, delay: 1 }, within: { frame: 24 }, ranges: { delayMs: [1, 20], delayForMs: [1, 20] } }, seed);
    const proxy = await startFaultProxy({ target: { host: hostname, port: Number(port) }, plan });
    const own = new URL(url);
    [own.hostname, own.port] = ["127.0.0.1", String(proxy.port)];
    for (let tries = 0; ; tries++) {
      try {
        const adapter = await open(own.href, CONTRACT_CATALOG, at);
        return {
          adapter,
          faults: () => proxy.records.length,
          close: async () => {
            await adapter.close();
            await proxy.close();
          },
        };
      } catch (error) {
        if (tries < CONNECTIONS && storeFaultCode(error) !== undefined) continue;
        await proxy.close();
        throw error;
      }
    }
  }

  describe.runIf(url !== "")(`${name} behind a network with faults`, () => {
    it("loses no write with a success answer, and leaves each other batch whole or not there", { timeout: 180_000 }, async () => {
      let faults = 0;
      for (const seed of SEEDS) {
        const at = place();
        const direct = await open(url, CONTRACT_CATALOG, at);
        const behind = await openBehindFaults(seed, at);
        await checkFaultyWrites(openDatastore({ catalog: CONTRACT_CATALOG, adapter: behind.adapter }), direct, fc.sample(FAULT_BATCHES, { seed, numRuns: 8 }).flat(), { faults: 0, kept: 0 });
        faults += behind.faults();
        await behind.close();
        await direct.close();
      }
      // The plans reach the work: each seed gives some faults.
      expect(faults).toBeGreaterThan(SEEDS.length);
    });

    it("ends each change of the definitions when a person tries the same change again", { timeout: 180_000 }, async () => {
      for (const seed of SEEDS) {
        const at = place();
        const direct = await open(url, CONTRACT_CATALOG, at);
        await openDatastore({ catalog: CONTRACT_CATALOG, adapter: direct, changes: FAULT_ALGEBRA }).change([]);
        await direct.write([{ type: "set", collection: "s-people", id: "p1", row: PEOPLE[0]! }]);
        const behind = await openBehindFaults(seed, at);
        await checkFaultyChange(openDatastore({ catalog: CONTRACT_CATALOG, adapter: behind.adapter, changes: FAULT_ALGEBRA }), (catalog) => open(url, catalog, at), CONNECTIONS);
        await behind.close();
        await direct.close();
      }
    });
  });
}
