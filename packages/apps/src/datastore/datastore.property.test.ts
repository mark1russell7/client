/**
 * This test compares the store of the apps on a datastore with the memory store of the tests, the model of `AppStore`.
 * For each list of commits, the two stores give the same answers and the same documents.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { appDatastore } from "../../test/app-datastore.js";
import { documentsOf, savedRecord } from "../../test/app-store-contract.js";
import { memoryAppStore } from "../../test/engine.js";
import { proposalDoc, versionDoc, type AppRecord, type AppStore, type AppWrite } from "../engine/index.js";
import { datastoreAppStore } from "./index.js";

const AT = "2026-12-01T00:00:00.000Z";
const PLACES = [["garden", "stock"], ["garden", "tools"], ["orchard", "stock"], ["garden/stock", "a"]] as const;

const steps = fc.array(
  fc.record({
    place: fc.constantFrom(...PLACES),
    seq: fc.integer({ min: 0, max: 4 }),
    versions: fc.uniqueArray(fc.integer({ min: 1, max: 4 }), { maxLength: 2 }),
    proposal: fc.option(fc.record({ number: fc.integer({ min: 1, max: 2 }), note: fc.constantFrom("", "a reason") }), { nil: undefined }),
  }),
  { maxLength: 12 },
);

type Step = typeof steps extends fc.Arbitrary<(infer Item)[]> ? Item : never;

/** This function gives the write of a step. The write can have an old number or a version that the store has. */
const writeOf = ({ place: [workspace, name], seq, versions, proposal }: Step): AppWrite => ({
  workspace,
  name,
  seq,
  record: savedRecord(workspace, name, { seq: seq + 1 }),
  versions: versions.map((version) => versionDoc(name, version, [], "ana", AT)),
  ...(proposal === undefined ? {} : { proposal: proposalDoc(name, proposal.number, 1, [], "ben", AT, proposal.note) }),
});

/** This function gives all the documents of a store, for each app and each workspace. */
const allOf = async (store: AppStore): Promise<unknown> => ({
  docs: await Promise.all(PLACES.map(async ([workspace, name]) => documentsOf(store, workspace, name))),
  lists: await Promise.all(["garden", "orchard", "garden/stock"].map(async (workspace) => ((await store.apps(workspace)) as AppRecord[]).map(({ name, seq }) => `${name} ${seq}`).sort())),
});

describe("the store of the apps on a datastore", () => {
  it("gives the answers and the documents of the memory store for each list of commits", async () => {
    let written = 0;
    await fc.assert(
      fc.asyncProperty(steps, async (list) => {
        const model = memoryAppStore();
        const store = datastoreAppStore(appDatastore());
        for (const step of list) {
          const answer = await model.commit(writeOf(step));
          expect(await store.commit(writeOf(step)), JSON.stringify(step)).toBe(answer);
          if (answer) written++;
        }
        expect(await allOf(store)).toEqual(await allOf(model));
      }),
      { seed: seedOf("apps: the store on a datastore"), numRuns: 60 },
    );
    // The lists are not all refusals
    expect(written).toBeGreaterThan(40);
  });
});
