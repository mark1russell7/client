/** The checks of the documents of a store, the reads that a write disturbs, and the race of the writes (`store.ts`). */

import { describe, expect, it } from "vitest";
import { STOCK, titled } from "../../test/apps.js";
import { savedRecord } from "../../test/app-store-contract.js";
import { memoryAppStore, testHost, type MemoryAppStore, type TestHost } from "../../test/engine.js";
import type { AppStore } from "./store.js";

/** This function gives a host with the app `stock` in two versions and one open proposal. */
async function stockHost(store: MemoryAppStore = memoryAppStore()): Promise<TestHost> {
  const host = testHost({ store });
  await host.call("save", { manifest: STOCK });
  await host.call("save", { manifest: titled("Parts"), rev: 1 });
  expect(await host.call("propose", { name: "stock", base: 2, back: 1 })).toMatchObject({ ok: true, number: 1 });
  return host;
}

const BAD_STORE = { code: "BAD_STORE" };

describe("the check of an app record", () => {
  const GOOD = savedRecord("garden", "stock", { manifest: STOCK });
  const LIVE = { version: 1, manifest: STOCK, by: "ana", at: GOOD.at };

  it.each([
    ["no record", 7, "$"],
    ["seq", { ...GOOD, seq: 0 }, "$.seq"],
    ["rev", { ...GOOD, rev: -1 }, "$.rev"],
    ["head", { ...GOOD, head: 1.5 }, "$.head"],
    ["manifest", { ...GOOD, manifest: { format: "app/2" } }, "$.manifest"],
    ["by", { ...GOOD, by: "" }, "$.by"],
    ["at", { ...GOOD, at: "soon" }, "$.at"],
    ["open", { ...GOOD, open: "1" }, "$.open"],
    ["live", { ...GOOD, live: { ...LIVE, version: 0 } }, "$.live.version"],
    ["the manifest of live", { ...GOOD, live: { ...LIVE, manifest: {} } }, "$.live.manifest"],
    ["card", { ...GOOD, card: { icon: null, picture: null } }, "$.card.title"],
    ["was", { ...GOOD, was: 0 }, "$.was"],
    ["removed", { ...GOOD, removed: { by: "ana" } }, "$.removed.at"],
    ["the name in the manifest", { ...GOOD, manifest: titled("x", { ...STOCK, identity: { ...STOCK.identity, name: "tools" } }) }, "$.manifest.identity.name"],
  ])("refuses a bad part: %s", async (_what, record, path) => {
    const store = { ...memoryAppStore(), app: () => record };
    await expect(testHost({ store }).call("read", { name: "stock" })).rejects.toMatchObject({ ...BAD_STORE, message: `The store gave a bad app record: ${path}` });
  });

  it("refuses the record of a different app or workspace", async () => {
    for (const record of [savedRecord("garden", "tools"), savedRecord("orchard", "stock")]) {
      await expect(testHost({ store: { ...memoryAppStore(), app: () => record } }).call("read", { name: "stock" })).rejects.toMatchObject({ ...BAD_STORE, message: "The store gave the record of a different app" });
    }
  });

  it("reads null as no app, and an absent part of a record as null", async () => {
    expect(await testHost({ store: { ...memoryAppStore(), app: () => null } }).call("read", { name: "stock" })).toMatchObject({ ok: false, code: "NOT_FOUND" });
    const { live: _live, card: _card, was: _was, removed: _removed, ...short } = GOOD;
    expect(await testHost({ store: { ...memoryAppStore(), app: () => short } }).call("read", { name: "stock" })).toMatchObject({ ok: true, live: null, card: null, was: null });
  });

  it("counts a bad record in the list of a writer, and shows the other apps", async () => {
    const store = memoryAppStore(savedRecord("garden", "tools"), savedRecord("garden", "beds"));
    const host = testHost({ store: { ...store, apps: (workspace) => [{ name: "secret" }, ...(store.apps(workspace) as unknown[])] } });
    const mine = await host.call("list", {});
    expect([mine.apps.map(({ name }: any) => name), mine.unread]).toEqual([["beds", "tools"], 1]);
    expect(await host.call("list", {}, "cleo")).toMatchObject({ ok: true, unread: 0 });
  });
});

describe("the check of the versions and the proposals", () => {
  it("refuses a bad document, and a document of a different app", async () => {
    const host = await stockHost();
    const withDocs = (docs: Partial<AppStore>): Promise<unknown> => testHost({ store: { ...host.store, ...docs } }).call("history", { name: "stock" });
    const [version] = [...host.store.versionDocs.values()];
    const [proposal] = [...host.store.proposalDocs.values()];
    await expect(withDocs({ versions: () => [{ ...version, version: "1" }] })).rejects.toMatchObject({ ...BAD_STORE, message: expect.stringContaining("The store gave a bad version: /") });
    await expect(withDocs({ proposals: () => [{ ...proposal, changes: [{ op: "paint" }] }] })).rejects.toMatchObject({ ...BAD_STORE, message: expect.stringContaining("The store gave a bad proposal: /changes") });
    await expect(withDocs({ versions: () => [{ ...version, app: "tools", id: "tools-v1" }] })).rejects.toMatchObject({ ...BAD_STORE, message: "The store gave a version of a different app" });
  });

  it("refuses documents that never agree with the record, after three reads", async () => {
    const host = await stockHost();
    const { versionDocs, proposalDocs } = host.store;
    const all = { versions: [...versionDocs.values()], proposals: [...proposalDocs.values()] };
    const short: Partial<AppStore>[] = [
      { versions: () => all.versions.slice(0, 1) },
      { versions: () => [all.versions[1], all.versions[1]] },
      { proposals: () => [] },
      { proposals: () => all.proposals.map((doc) => ({ ...doc, decisions: ["dropped"], decided: { at: doc.at, by: "ana", version: null } })) },
    ];
    for (const docs of short) {
      let reads = 0;
      const store: AppStore = { ...host.store, app: (...place) => (reads++, host.store.app(...place)), ...docs };
      await expect(testHost({ store }).call("history", { name: "stock" })).rejects.toMatchObject({ ...BAD_STORE, message: expect.stringContaining("do not agree") });
      expect(reads).toBe(3);
    }
  });

  it("reads again when a write comes between the reads, and gives one state of the app", async () => {
    const host = await stockHost();
    let raced = false;
    const store: AppStore = {
      ...host.store,
      versions: async (...place) => {
        if (!raced) {
          raced = true;
          expect(await host.call("save", { manifest: titled("Bins"), rev: 2 })).toMatchObject({ ok: true, version: 3 });
        }
        return host.store.versions(...place);
      },
    };
    const history = await testHost({ store }).call("history", { name: "stock" });
    expect([history.head, history.versions.length]).toEqual([3, 3]);
  });
});

describe("the race of two writes", () => {
  it("lets one of two saves write, and gives the other one the new number", async () => {
    const host = await stockHost();
    const answers = await Promise.all(["Bins", "Boxes"].map((title) => host.call("save", { manifest: titled(title), rev: 2 })));
    expect(answers.map(({ ok }) => ok)).toEqual([true, false]);
    expect(answers[1]).toMatchObject({ code: "CONFLICT", rev: 3 });
    expect(host.store.versionDocs.size).toBe(3);
  });

  it("keeps two proposals that come at one time, each with its number", async () => {
    const host = await stockHost();
    const answers = await Promise.all(["Bins", "Boxes"].map((title) => host.call("propose", { name: "stock", base: 2, manifest: titled(title) })));
    expect(answers.map(({ number }) => number)).toEqual([2, 3]);
    expect(await host.call("read", { name: "stock" })).toMatchObject({ open: 3 });
  });

  it("gives a conflict after three lost races, and writes nothing", async () => {
    const host = await stockHost();
    let commits = 0;
    const store: AppStore = { ...host.store, commit: () => (commits++, false) };
    expect(await testHost({ store }).call("save", { manifest: titled("Bins"), rev: 2 })).toEqual({ ok: false, code: "CONFLICT", problems: [{ pointer: "", message: "Other writes of the app came first. Do the call again." }] });
    expect(commits).toBe(3);
    expect(await host.call("read", { name: "stock" })).toMatchObject({ rev: 2, manifest: titled("Parts") });
  });
});
