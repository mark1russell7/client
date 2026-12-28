/**
 * The contract of a store of apps as one test suite. The memory store of the tests and each adapter of a host get the
 * same suite. An adapter that breaks a rule of `AppStore` fails a case.
 */

import { describe, expect, it } from "vitest";
import { diffApps, emptyApp } from "../src/changes.js";
import { proposalDoc, versionDoc, type AppRecord, type AppStore, type AppWrite } from "../src/engine/index.js";
import { appWith, titled } from "./apps.js";

const AT = "2026-12-01T00:00:00.000Z";

/** This function gives the record of an app after its first save, with some other fields. */
export const savedRecord = (workspace: string, name: string, parts: Partial<AppRecord> = {}): AppRecord => ({
  workspace,
  name,
  seq: 1,
  rev: 1,
  head: 1,
  manifest: appWith(name),
  by: "ana",
  at: AT,
  proposals: 0,
  open: 0,
  live: null,
  card: null,
  was: null,
  removed: null,
  ...parts,
});

/** This function gives the write of the first save of an app. */
export const firstWrite = (workspace: string, name: string): AppWrite => ({ workspace, name, seq: 0, record: savedRecord(workspace, name), versions: [versionDoc(name, 1, diffApps(emptyApp(), appWith(name)), "ana", AT)] });

/** This function gives the write of a second save, over the record with the number `seq`. */
const secondWrite = (title: string, seq = 1): AppWrite => {
  const manifest = titled(title, appWith("stock"));
  return { workspace: "garden", name: "stock", seq, record: savedRecord("garden", "stock", { seq: seq + 1, rev: 2, head: 2, manifest }), versions: [versionDoc("stock", 2, diffApps(appWith("stock"), manifest), "ben", AT)] };
};

/** This function gives the write of a proposal over the record with the number `seq`. */
const proposalWrite = (seq = 1, note = ""): AppWrite => ({
  workspace: "garden",
  name: "stock",
  seq,
  record: savedRecord("garden", "stock", { seq: seq + 1, proposals: 1, open: 1 }),
  versions: [],
  proposal: proposalDoc("stock", 1, 1, diffApps(appWith("stock"), titled("Bins", appWith("stock"))), "agent:ben", AT, note),
});

/** This function gives all the documents of an app, in a fixed order. */
export async function documentsOf(store: AppStore, workspace: string, name: string): Promise<unknown> {
  const inOrder = (docs: readonly unknown[]): unknown[] => [...(docs as { readonly id: string }[])].sort((a, b) => a.id.localeCompare(b.id));
  return { app: (await store.app(workspace, name)) ?? null, versions: inOrder(await store.versions(workspace, name)), proposals: inOrder(await store.proposals(workspace, name)) };
}

/** This function adds the contract suite for the stores of a factory. Each store of the factory is empty. */
export function describeAppStoreContract(what: string, create: () => AppStore | Promise<AppStore>): void {
  const none = { app: null, versions: [], proposals: [] };
  const withStock = async (): Promise<AppStore> => {
    const store = await create();
    expect(await store.commit(firstWrite("garden", "stock"))).toBe(true);
    return store;
  };

  describe(`the contract of a store of apps: ${what}`, () => {
    it("gives nothing for an app that it does not have", async () => {
      const store = await create();
      expect(await documentsOf(store, "garden", "stock")).toEqual(none);
      expect(await store.apps("garden")).toEqual([]);
    });

    it("gives the bookmarks of a record, and no such field after they go", async () => {
      const store = await withStock();
      const bookmarks = [{ version: 1, title: "First", by: "ana", at: AT }];
      const marked = savedRecord("garden", "stock", { seq: 2, bookmarks });
      expect(await store.commit({ workspace: "garden", name: "stock", seq: 1, record: marked, versions: [] })).toBe(true);
      expect(await store.app("garden", "stock")).toEqual(marked);
      expect(await store.commit({ workspace: "garden", name: "stock", seq: 2, record: savedRecord("garden", "stock", { seq: 3 }), versions: [] })).toBe(true);
      expect(await store.app("garden", "stock")).not.toHaveProperty("bookmarks");
    });

    it("writes the record and the versions of a new app, and gives them for this app only", async () => {
      const store = await withStock();
      const write = firstWrite("garden", "stock");
      expect(await documentsOf(store, "garden", "stock")).toEqual({ app: write.record, versions: write.versions, proposals: [] });
      expect(await documentsOf(store, "orchard", "stock")).toEqual(none);
      expect(await documentsOf(store, "garden", "stoc")).toEqual(none);
    });

    it("keeps two workspaces apart, also for apps with one name", async () => {
      const store = await withStock();
      expect(await store.commit(firstWrite("orchard", "stock"))).toBe(true);
      expect(await store.commit(firstWrite("garden", "tools"))).toBe(true);
      const names = async (workspace: string): Promise<string[]> => ((await store.apps(workspace)) as AppRecord[]).map((record) => `${record.workspace}/${record.name}`).sort();
      expect([await names("garden"), await names("orchard")]).toEqual([["garden/stock", "garden/tools"], ["orchard/stock"]]);
    });

    it("writes over a record only with its number, and writes nothing in the other case", async () => {
      const store = await withStock();
      const before = await documentsOf(store, "garden", "stock");
      expect(await store.commit(firstWrite("garden", "stock"))).toBe(false);
      expect(await store.commit(secondWrite("Bins", 2))).toBe(false);
      expect(await store.commit(proposalWrite(3))).toBe(false);
      expect(await documentsOf(store, "garden", "stock")).toEqual(before);
      expect(await store.commit({ ...secondWrite("Bins"), workspace: "orchard" })).toBe(false);
      expect(await documentsOf(store, "orchard", "stock")).toEqual(none);
      expect(await store.commit(secondWrite("Bins"))).toBe(true);
      expect(await documentsOf(store, "garden", "stock")).toMatchObject({ app: { seq: 2, head: 2 }, versions: [{ version: 1 }, { version: 2 }] });
    });

    it("writes a proposal, and then the same proposal with its end", async () => {
      const store = await withStock();
      expect(await store.commit(proposalWrite())).toBe(true);
      const { proposal } = proposalWrite();
      expect(await store.proposals("garden", "stock")).toEqual([proposal]);
      const decided = { ...proposal!, decisions: ["dropped" as const], decided: { at: AT, by: "ana", version: null } };
      expect(await store.commit({ ...proposalWrite(2), record: savedRecord("garden", "stock", { seq: 3, proposals: 1 }), proposal: decided })).toBe(true);
      expect(await store.proposals("garden", "stock")).toEqual([decided]);
    });

    it("writes no version document over a stored one, and no part of such a write", async () => {
      const store = await withStock();
      const before = await documentsOf(store, "garden", "stock");
      const write = { ...secondWrite("Bins"), versions: [{ ...firstWrite("garden", "stock").versions[0]!, by: "ben" }], proposal: proposalWrite().proposal! };
      expect(await store.commit(write)).toBe(false);
      expect(await documentsOf(store, "garden", "stock")).toEqual(before);
    });

    it("lets one of two writes over one record write", async () => {
      const store = await withStock();
      const answers = await Promise.all([store.commit(secondWrite("Bins")), store.commit(proposalWrite())]);
      expect(answers.filter(Boolean)).toHaveLength(1);
      const { app, versions, proposals } = (await documentsOf(store, "garden", "stock")) as { app: AppRecord; versions: unknown[]; proposals: unknown[] };
      expect([app.head, versions.length, proposals.length]).toEqual(answers[0] ? [2, 2, 0] : [1, 1, 1]);
    });
  });
}
