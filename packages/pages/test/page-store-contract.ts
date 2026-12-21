/**
 * The contract of a store of the pages as one test suite. The memory store of the tests and each adapter of a host get
 * the same suite. An adapter that breaks a rule of `PageStore` fails a case.
 *
 * - A read gives the stored documents of one page, and no document of a different page.
 * - A commit writes all its documents or none.
 * - A commit writes nothing when the page is absent, when its version is not `head`, or when the proposal has a different state.
 * - Of two commits with the same head, one commit writes.
 */

import { describe, expect, it } from "vitest";
import { proposalId, versionId } from "@mark1russell7/coeval/versions";
import { diffValues, type PageValue, type StoredPage } from "@mark1russell7/render-page";
import type { PageProposal, PageStore, PageVersion, PageWrite } from "../src/page-store.js";
import { GARDEN, pageOf } from "./pages.js";

/** This function makes a store with the pages, each with the document of its version 1. */
export type PageStoreFactory = (pages: readonly StoredPage[]) => PageStore | Promise<PageStore>;

/** The time of each later document. */
const LATER = "2026-12-02T00:00:00.000Z";

/** The pages of the suite: `garden` and `orchard`, both of version 1. */
export const CONTRACT_PAGES: readonly StoredPage[] = [pageOf("garden", "garden", GARDEN), pageOf("orchard", "orchard", { ...GARDEN, title: "Orchard" })];

/** This function gives the next page of a page, with a new title, and the document of its version. */
export function nextOf(page: StoredPage, title: string): { readonly page: StoredPage; readonly version: PageVersion } {
  const value: PageValue = { ...page.value, title };
  const version = page.version + 1;
  return {
    page: { ...page, version, updated: LATER, value },
    version: { id: versionId(page.id, version), page: page.id, version, changes: diffValues(page.value, value), at: LATER, by: "ana" },
  };
}

/** This function gives a proposal of a page. A decided proposal has an end. */
export function proposalOf(page: string, number: number, decided = false): PageProposal {
  return {
    id: proposalId(page, number),
    page,
    number,
    base: 1,
    at: LATER,
    by: "ben",
    note: `Proposal ${number}`,
    changes: [{ op: "title.set", title: `Title ${number}` }],
    decisions: [decided ? "kept" : "open"],
    ...(decided ? { decided: { at: LATER, by: "ana", version: 2 } } : {}),
  };
}

/** This function gives the documents of a list in the order of their ids, so two stores compare in any order. */
export const byId = <T extends { readonly id: string }>(list: readonly unknown[]): T[] => [...(list as T[])].sort((a, b) => a.id.localeCompare(b.id));

/** This function adds the contract suite for the stores of a factory. */
export function describePageStoreContract(name: string, create: PageStoreFactory): void {
  const [garden, orchard] = CONTRACT_PAGES as [StoredPage, StoredPage];
  const store = (): Promise<PageStore> => Promise.resolve(create(CONTRACT_PAGES));
  const next = nextOf(garden, "Beds");
  const pageWrite = (head = 1): PageWrite => ({ id: garden.id, head, page: next.page, version: next.version });

  describe(`the contract of a store of the pages: ${name}`, () => {
    it("gives each stored page, and nothing for a page that the store does not have", async () => {
      const pages = await store();
      expect(await pages.page("garden")).toEqual(garden);
      expect(await pages.page("orchard")).toEqual(orchard);
      expect(await pages.page("meadow")).toBeUndefined();
    });

    it("gives the documents of one page, and no document of a different page", async () => {
      const pages = await store();
      expect(byId<PageVersion>(await pages.versions("garden")).map(({ id, page }) => [id, page])).toEqual([[versionId("garden", 1), "garden"]]);
      expect(await pages.versions("meadow")).toEqual([]);
      expect(await pages.proposals("garden")).toEqual([]);
    });

    it("writes the next page and its version when the page has the head version", async () => {
      const pages = await store();
      expect(await pages.commit(pageWrite())).toBe(true);
      expect(await pages.page("garden")).toEqual(next.page);
      expect(byId<PageVersion>(await pages.versions("garden"))).toEqual(byId([await firstOf(pages), next.version]));
      expect(await pages.page("orchard")).toEqual(orchard);
      expect(await pages.versions("orchard")).toHaveLength(1);
    });

    it("writes nothing when the page has a different version, or when the store does not have the page", async () => {
      const pages = await store();
      expect(await pages.commit(pageWrite(2))).toBe(false);
      expect(await pages.commit({ ...pageWrite(), id: "meadow" })).toBe(false);
      expect(await pages.page("garden")).toEqual(garden);
      expect(await pages.versions("garden")).toHaveLength(1);
      expect(await pages.page("meadow")).toBeUndefined();
      expect(await pages.versions("meadow")).toEqual([]);
    });

    it("writes a new proposal only when no proposal has its id", async () => {
      const pages = await store();
      const doc = proposalOf("garden", 1);
      expect(await pages.commit({ id: "garden", head: 1, proposal: { before: "absent", doc } })).toBe(true);
      expect(await pages.proposals("garden")).toEqual([doc]);
      expect(await pages.commit({ id: "garden", head: 1, proposal: { before: "absent", doc: { ...doc, note: "Again" } } })).toBe(false);
      expect(await pages.proposals("garden")).toEqual([doc]);
      expect(await pages.proposals("orchard")).toEqual([]);
      // A proposal with no page holds the page as it is
      expect(await pages.page("garden")).toEqual(garden);
    });

    it("writes over an open proposal, and writes nothing over a decided proposal or a missing one", async () => {
      const pages = await store();
      const doc = proposalOf("garden", 1);
      const decided = proposalOf("garden", 1, true);
      expect(await pages.commit({ id: "garden", head: 1, proposal: { before: "open", doc } })).toBe(false);
      expect(await pages.commit({ id: "garden", head: 1, proposal: { before: "absent", doc } })).toBe(true);
      expect(await pages.commit({ id: "garden", head: 1, page: next.page, version: next.version, proposal: { before: "open", doc: decided } })).toBe(true);
      expect([await pages.page("garden"), await pages.proposals("garden")]).toEqual([next.page, [decided]]);
      expect(await pages.commit({ id: "garden", head: 2, proposal: { before: "open", doc: { ...decided, note: "Again" } } })).toBe(false);
      expect(await pages.proposals("garden")).toEqual([decided]);
    });

    it("writes no part of a commit that it refuses", async () => {
      const pages = await store();
      const doc = proposalOf("garden", 1);
      // The page has the head, but the proposal is not open
      expect(await pages.commit({ ...pageWrite(), proposal: { before: "open", doc } })).toBe(false);
      expect([await pages.page("garden"), await pages.versions("garden"), await pages.proposals("garden")]).toEqual([garden, [await firstOf(pages)], []]);
      // The proposal is absent, but the page has a different head
      expect(await pages.commit({ id: "garden", head: 3, proposal: { before: "absent", doc } })).toBe(false);
      expect(await pages.proposals("garden")).toEqual([]);
    });

    it("lets one of two commits with the same head write", async () => {
      const pages = await store();
      const other = nextOf(garden, "Paths");
      const results = await Promise.all([pages.commit(pageWrite()), pages.commit({ id: "garden", head: 1, page: other.page, version: other.version })]);
      expect(results.filter(Boolean)).toHaveLength(1);
      expect(await pages.page("garden")).toEqual(results[0] ? next.page : other.page);
      expect(await pages.versions("garden")).toHaveLength(2);
    });

    it("lets one of a commit of a page and a commit of a proposal with the same head write", async () => {
      const pages = await store();
      const doc = proposalOf("garden", 1);
      const [paged, proposed] = await Promise.all([pages.commit(pageWrite()), pages.commit({ id: "garden", head: 1, proposal: { before: "absent", doc } })]);
      expect([paged, proposed].filter(Boolean)).toHaveLength(1);
      // The page and the proposals are the documents of the commit that wrote, and of no other commit
      expect([await pages.page("garden"), await pages.proposals("garden")]).toEqual(paged ? [next.page, []] : [garden, [doc]]);
    });
  });
}

/** This function gives the document of version 1 of the page `garden` from a store. */
async function firstOf(pages: PageStore): Promise<PageVersion> {
  const docs = byId<PageVersion>(await pages.versions("garden"));
  return docs.find((doc) => doc.version === 1)!;
}
