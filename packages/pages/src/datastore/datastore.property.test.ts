/**
 * This test compares the store of the pages on a datastore with the memory store of the tests, the model of `PageStore`.
 * For each list of commits, the two stores give the same answers and the same documents.
 */

import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { versionId } from "@mark1russell7/coeval/versions";
import { seedOf } from "@mark1russell7/rigor-generators";
import type { PageStore, PageWrite } from "../page-store.js";
import { byId, CONTRACT_PAGES, proposalOf } from "../../test/page-store-contract.js";
import { memoryStore } from "../../test/pages.js";
import { pageDatastore } from "../../test/page-datastore.js";
import { datastorePageStore } from "./index.js";

/** The ids of the pages of the commits. The page `meadow` is not in the stores. */
const IDS = ["garden", "orchard", "meadow"] as const;

/** One commit as data. */
interface Step {
  readonly id: (typeof IDS)[number];
  readonly head: number;
  readonly title: string | undefined;
  readonly proposal: { readonly number: number; readonly before: "absent" | "open"; readonly decided: boolean } | undefined;
}

const steps = fc.array(
  fc.record({
    id: fc.constantFrom(...IDS),
    head: fc.integer({ min: 1, max: 4 }),
    title: fc.option(fc.constantFrom("Beds", "Paths", "Trees"), { nil: undefined }),
    proposal: fc.option(fc.record({ number: fc.integer({ min: 1, max: 2 }), before: fc.constantFrom("absent" as const, "open" as const), decided: fc.boolean() }), { nil: undefined }),
  }),
  { maxLength: 12 },
);

/** This function gives the write of a step. A step with no title and no proposal writes the same page again. */
function writeOf(step: Step): PageWrite {
  const template = CONTRACT_PAGES[0]!;
  const version = step.head + 1;
  const page = { ...template, id: step.id, version, value: { ...template.value, title: step.title ?? template.value.title } };
  const withPage = step.title !== undefined || step.proposal === undefined;
  return {
    id: step.id,
    head: step.head,
    ...(withPage ? { page, version: { id: versionId(step.id, version), page: step.id, version, changes: [], at: template.updated, by: "ana" } } : {}),
    ...(step.proposal === undefined ? {} : { proposal: { before: step.proposal.before, doc: proposalOf(step.id, step.proposal.number, step.proposal.decided) } }),
  };
}

/** This function gives all the documents of a store, for each page id. */
const documentsOf = async (store: PageStore) =>
  Promise.all(IDS.map(async (id) => ({ page: (await store.page(id)) ?? null, versions: byId(await store.versions(id)), proposals: byId(await store.proposals(id)) })));

describe("the store of the pages on a datastore", () => {
  it("gives the answers and the documents of the memory store for each list of commits", async () => {
    await fc.assert(
      fc.asyncProperty(steps, async (list) => {
        const model = memoryStore(...CONTRACT_PAGES);
        const store = datastorePageStore(await pageDatastore(CONTRACT_PAGES));
        for (const step of list) {
          const write = writeOf(step);
          expect(await store.commit(write), JSON.stringify(step)).toBe(await model.commit(write));
        }
        expect(await documentsOf(store)).toEqual(await documentsOf(model));
      }),
      { seed: seedOf("pages: the store on a datastore"), numRuns: 60 },
    );
  });
});
