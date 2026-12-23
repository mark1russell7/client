/** The engine of the saved apps (`engine.ts`), through its procedures and a store in memory. */

import { describe, expect, it } from "vitest";
import { appWith, READING_LIST, STOCK, titled } from "../../test/apps.js";
import { savedRecord } from "../../test/app-store-contract.js";
import { DAY_MS, memoryAppStore, NOW, testHost, type TestHost } from "../../test/engine.js";
import { appItemKey, type AppChange } from "../changes.js";
import { APP_CHANGE_LIMIT } from "../size.js";
import type { AppManifest } from "../types.js";
import { MAX_OPEN_PROPOSALS } from "./engine.js";

/** The note of the needs gate. */
const EXTRA_NEED: AppManifest = { ...STOCK, needs: { ...STOCK.needs, rights: ["tables.read"] } };

/** This function gives a host with the saved app `stock`. */
async function savedHost(more: Parameters<typeof testHost>[0] = {}): Promise<TestHost> {
  const host = testHost(more);
  expect(await host.call("save", { manifest: STOCK })).toMatchObject({ ok: true, rev: 1, version: 1 });
  return host;
}

/** This function gives the parts of an answer that is a refusal: its code and the pointers of its problems. */
const refusal = (answer: { ok: boolean; code?: string; problems?: { pointer: string }[] }): unknown[] => [answer.ok, answer.code, answer.problems?.map(({ pointer }) => pointer)];

describe("the acceptance of the engine", () => {
  it("lets a second host with an empty store open an app and save a new version of it", async () => {
    const first = await savedHost();
    await first.call("publish", { name: "stock", head: 1, needs: ["power:search:parts"] });
    const { manifest } = await first.call("read", { name: "stock" }, "cleo");

    const second = testHost();
    expect(await second.call("list", {})).toMatchObject({ ok: true, apps: [] });
    expect(await second.call("save", { manifest })).toMatchObject({ ok: true, rev: 1, version: 1 });
    const opened = await second.call("read", { name: "stock" });
    expect(opened).toMatchObject({ ok: true, state: "draft", rev: 1, head: 1, manifest: STOCK });
    expect(await second.call("save", { manifest: titled("Parts", opened.manifest), rev: opened.rev })).toEqual({ ok: true, name: "stock", rev: 2, version: 2 });
    expect(await second.call("read", { name: "stock" })).toMatchObject({ head: 2, manifest: titled("Parts") });
    expect(await second.call("read", { name: "stock", version: 1 })).toMatchObject({ version: 1, manifest: STOCK });
    // The first host has its own store, so it stays as it was.
    expect(await first.call("read", { name: "stock" })).toMatchObject({ head: 1, manifest: STOCK });
  });
});

describe("apps.save", () => {
  it("makes no version when the save changes nothing, and gives a new number of the save", async () => {
    const host = await savedHost();
    expect(await host.call("save", { manifest: STOCK, rev: 1 })).toEqual({ ok: true, name: "stock", rev: 2, version: null });
    expect(await host.call("read", { name: "stock" })).toMatchObject({ head: 1, rev: 2 });
  });

  it("refuses a save over a save that the writer did not read", async () => {
    const host = await savedHost();
    for (const rev of [undefined, 0, 2]) {
      expect(await host.call("save", { manifest: titled("Parts"), ...(rev === undefined ? {} : { rev }) }), String(rev)).toMatchObject({ ok: false, code: "CONFLICT", rev: 1, problems: [{ pointer: "/rev" }] });
    }
    expect(await host.call("save", { manifest: appWith("tools"), rev: 1 })).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/rev" }] });
    expect(host.store.records.size).toBe(1);
  });

  it("refuses a manifest with a problem, with the pointer of the bad part", async () => {
    const host = testHost();
    expect(refusal(await host.call("save", { manifest: { format: "app/1" } }))).toEqual([false, "INVALID", expect.arrayContaining(["/manifest/identity"])]);
    const bad = { ...STOCK, operations: [{ name: "parts.low", reads: ["shelves"] }], access: { ...STOCK.access, grants: [] } };
    expect(await host.call("save", { manifest: bad })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/manifest/operations/0/reads/0", code: "unknown-shape" }] });
    expect(await host.call("save", { manifest: { ...STOCK, needs: { ...STOCK.needs, apps: [{ name: "seeds", version: "*" }] } } })).toMatchObject({ code: "INVALID", problems: [{ code: "unknown-app" }] });
    expect(host.store.writes).toEqual([]);
  });

  it("knows the other saved apps and the folder apps of the workspace as dependencies", async () => {
    const host = await savedHost({ folders: (workspace) => (workspace === "garden" ? [appWith("seeds")] : []) });
    const needs = { powers: {}, apps: [{ name: "seeds", version: "*" }, { name: "stock", version: "*" }] };
    expect(await host.call("save", { manifest: appWith("tools", { needs }) })).toMatchObject({ ok: true });
    // A removed app is not there for another app.
    await host.call("remove", { name: "stock", rev: 1 });
    expect(await host.call("save", { manifest: appWith("tables", { needs }) })).toMatchObject({ code: "INVALID", problems: [{ code: "unknown-app", pointer: "/manifest/needs/apps/1/name" }] });
  });

  it("refuses the name of a folder app, and an app with code parts", async () => {
    const host = testHost({ folders: () => [appWith("seeds")] });
    expect(await host.call("save", { manifest: appWith("seeds") })).toMatchObject({ code: "CONFLICT", problems: [{ pointer: "/manifest/identity/name" }] });
    expect(await host.call("save", { manifest: { ...STOCK, procedures: [{ name: "parts.low", module: "parts/low.ts", export: "low" }] } })).toMatchObject({ code: "INVALID" });
  });

  it("asks the check of the host, and gives its problems", async () => {
    const host = testHost({ check: (manifest, workspace) => (manifest.identity.owner === "ana" ? [{ pointer: "/identity/owner", message: `No owner of ${workspace}.`, code: "owner" }] : []) });
    expect(await host.call("save", { manifest: STOCK })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/manifest/identity/owner", message: "No owner of garden.", code: "owner" }] });
  });

  it("writes version 1 of an app that the host saved before the versions", async () => {
    const host = testHost({ store: memoryAppStore(savedRecord("garden", "stock", { head: 0, by: "ben", manifest: STOCK })) });
    expect(await host.call("read", { name: "stock" })).toMatchObject({ head: 0, manifest: STOCK });
    expect(await host.call("save", { manifest: titled("Parts"), rev: 1 })).toMatchObject({ ok: true, version: 2 });
    expect((await host.call("history", { name: "stock" })).versions).toMatchObject([{ version: 2, by: "ana" }, { version: 1, by: "ben" }]);
  });
});

describe("the rights of the engine", () => {
  const CALLS = [
    ["save", { manifest: titled("Parts"), rev: 1 }],
    ["propose", { name: "stock", base: 1, manifest: titled("Parts") }],
    ["decide", { name: "stock", number: 1, head: 1, keep: [0] }],
    ["publish", { name: "stock", head: 1 }],
    ["unpublish", { name: "stock", version: 1 }],
    ["remove", { name: "stock", rev: 1 }],
    ["removed", {}],
    ["restore", { name: "stock", rev: 1 }],
  ] as const;

  it("give a caller with no read of the workspace the answer of an absent workspace", async () => {
    const host = await savedHost();
    for (const [operation, input] of [...CALLS, ["read", { name: "stock" }], ["history", { name: "stock" }], ["list", {}]] as const) {
      const hidden = await host.call(operation, input, "dov");
      expect(hidden, operation).toMatchObject({ ok: false, code: "NOT_FOUND" });
      expect(await host.call(operation, input, null)).toEqual(hidden);
      expect(await host.call(operation, { ...input, workspace: "no-such" })).toEqual(hidden);
    }
    expect(host.store.writes).toHaveLength(1);
  });

  it("refuse each write of a person who only reads, with one answer for each app name", async () => {
    const host = await savedHost();
    for (const [operation, input] of CALLS) {
      const refused = await host.call(operation, input, "cleo");
      expect(refused, operation).toMatchObject({ ok: false, code: "FORBIDDEN" });
      if ("name" in input) expect(await host.call(operation, { ...input, name: "no-such" }, "cleo")).toEqual(refused);
    }
  });

  it("let an agent read a draft and propose, and nothing else", async () => {
    const host = await savedHost();
    for (const who of ["agent:ben", "agent@garden"]) {
      expect(await host.call("read", { name: "stock" }, who)).toMatchObject({ ok: true, state: "draft" });
      for (const [operation, input] of CALLS) if (operation !== "propose" && operation !== "removed") expect(await host.call(operation, input, who), operation).toMatchObject({ ok: false, code: "FORBIDDEN" });
      expect(await host.call("propose", { name: "stock", base: 1, manifest: titled(who) }, who)).toMatchObject({ ok: true });
      expect(await host.call("history", { name: "stock" }, who)).toMatchObject({ canPropose: true, canDecide: false });
    }
    expect((await host.call("history", { name: "stock" })).proposals.map(({ by }: { by: string }) => by)).toEqual(["agent:garden", "agent:ben"]);
    // An agent of a person who only reads writes no proposal.
    expect(await host.call("propose", { name: "stock", base: 1, manifest: titled("Parts") }, "agent:cleo")).toMatchObject({ code: "FORBIDDEN" });
  });

  it("show a reader only the live version, and no draft", async () => {
    const host = await savedHost();
    const read = (): Promise<any> => host.call("read", { name: "stock" }, "cleo");
    expect(await read()).toEqual(await host.call("read", { name: "no-such" }, "cleo"));
    expect((await host.call("list", {}, "cleo")).apps).toEqual([]);
    await host.call("publish", { name: "stock", head: 1, needs: ["power:search:parts"], icon: "📦" });
    await host.call("save", { manifest: titled("Secret plan"), rev: 1 });
    await host.call("propose", { name: "stock", base: 2, manifest: titled("Secret idea") });
    expect(await read()).toEqual({ ok: true, workspace: "garden", name: "stock", source: "saved", state: "live", version: 1, live: 1, manifest: STOCK, card: { title: "Stock", icon: "📦", picture: null } });
    expect(await host.call("read", { name: "stock", version: 1 }, "cleo")).toEqual(await read());
    expect(await host.call("read", { name: "stock", version: 2 }, "cleo")).toMatchObject({ ok: false, code: "NOT_FOUND" });
    expect(await host.call("history", { name: "stock" }, "cleo")).toEqual({ ok: true, head: 1, live: 1, versions: [], proposals: [], canPropose: false, canDecide: false });
    expect((await host.call("list", {}, "cleo")).apps).toEqual([{ workspace: "garden", name: "stock", title: "Stock", owner: "ana", source: "saved", state: "live", live: 1, card: { title: "Stock", icon: "📦", picture: null } }]);
  });

  it("ask the function of the host for the model at each call", async () => {
    let open = true;
    const { MODEL } = await import("../../test/engine.js");
    const host = testHost({ workspaces: async () => (open ? MODEL : { ...MODEL, workspaces: [] }) });
    expect(await host.call("list", {})).toMatchObject({ ok: true });
    open = false;
    expect(await host.call("list", {})).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("apps.list and apps.read", () => {
  it("give the apps of one workspace, or of each workspace that the caller reads", async () => {
    const host = await savedHost({ folders: (workspace) => (workspace === "garden" ? [appWith("seeds")] : []) });
    await host.call("save", { workspace: "orchard", manifest: appWith("trees") }, "dov");
    await host.call("propose", { name: "ideas", manifest: appWith("ideas") }, "ben");
    const all = await host.call("list", { workspace: undefined });
    expect(all.workspaces).toEqual([{ id: "garden", title: "Garden", write: true }]);
    expect(all.apps.map(({ name, source, state, open, rev, head }: any) => [name, source, state, open, rev, head])).toEqual([
      ["ideas", "saved", "proposed", 1, 0, 1],
      ["seeds", "folder", "live", undefined, undefined, undefined],
      ["stock", "saved", "draft", 0, 1, 1],
    ]);
    expect((await host.call("list", {}, "cleo")).workspaces).toEqual([{ id: "garden", title: "Garden", write: false }]);
    expect(all.unread).toBe(0);
  });

  it("read a folder app for each reader, and say that a proposed app has no saved version", async () => {
    const host = testHost({ folders: () => [appWith("seeds")] });
    expect(await host.call("read", { name: "seeds" }, "cleo")).toEqual({ ok: true, workspace: "garden", name: "seeds", source: "folder", state: "live", manifest: appWith("seeds") });
    expect(await host.call("read", { name: "seeds", version: 1 })).toMatchObject({ code: "NOT_FOUND" });
    await host.call("propose", { name: "ideas", manifest: appWith("ideas") }, "ben");
    expect(await host.call("read", { name: "ideas" })).toMatchObject({ code: "NOT_FOUND", problems: [{ message: expect.stringContaining("apps.history") }] });
  });

  it("read an older version, and refuse a version that the app does not have", async () => {
    const host = await savedHost();
    for (const version of [0, 2]) expect(await host.call("read", { name: "stock", version }), String(version)).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/version" }] });
  });
});

describe("apps.propose", () => {
  it("takes one of a manifest, typed changes and an older version", async () => {
    const host = await savedHost();
    await host.call("save", { manifest: titled("Parts"), rev: 1 });
    for (const parts of [{}, { manifest: STOCK, back: 1 }, { manifest: STOCK, changes: [] }]) expect(await host.call("propose", { name: "stock", base: 2, ...parts })).toMatchObject({ code: "INVALID" });
    const change = { op: "set", field: "title", before: "Parts", after: "Bins" };
    expect(await host.call("propose", { name: "stock", base: 2, changes: [change], note: " a word " })).toEqual({ ok: true, number: 1, base: 2, words: ['Set the title from "Parts" to "Bins".'] });
    expect(await host.call("propose", { name: "stock", base: 2, back: 1 })).toMatchObject({ ok: true, number: 2, words: ['Set the title from "Parts" to "Stock".'] });
    expect((await host.call("history", { name: "stock" })).proposals.map(({ note }: any) => note)).toEqual(["Back to version 1.", "a word"]);
    expect(await host.call("read", { name: "stock" })).toMatchObject({ head: 2, rev: 2, open: 2, manifest: titled("Parts") });
  });

  it("refuses an old base, a change that does not fit, a bad change, an equal manifest and another name", async () => {
    const host = await savedHost();
    const propose = (parts: object): Promise<any> => host.call("propose", { name: "stock", base: 1, ...parts });
    expect(await propose({ manifest: titled("Parts"), base: 3 })).toMatchObject({ code: "CONFLICT", head: 1, problems: [{ pointer: "/base" }] });
    expect(await propose({ manifest: titled("Parts"), base: undefined })).toMatchObject({ code: "CONFLICT", head: 1 });
    expect(await propose({ changes: [{ op: "set", field: "title", before: "Old", after: "New" }] })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/changes/0" }] });
    expect(await propose({ changes: [{ op: "paint" }] })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/changes/0/op" }] });
    expect(await propose({ manifest: STOCK })).toMatchObject({ code: "INVALID", problems: [{ message: expect.stringContaining("changes nothing") }] });
    expect(await propose({ back: 1 })).toMatchObject({ code: "INVALID" });
    expect(await propose({ back: 2 })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/back" }] });
    expect(await propose({ manifest: appWith("tools") })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/manifest/identity/name" }] });
    expect(await host.call("propose", { name: "seeds", changes: [], base: 0 })).toMatchObject({ code: "INVALID" });
    expect(host.store.writes).toHaveLength(1);
  });

  it("refuses an agent each need that the saved app does not have, and lets a person propose it", async () => {
    const host = await savedHost();
    expect(await host.call("propose", { name: "stock", base: 1, manifest: EXTRA_NEED }, "agent:ben")).toMatchObject({ ok: false, code: "FORBIDDEN", needs: ["right:tables.read"], problems: [{ pointer: "/manifest/needs", message: expect.stringContaining("tables.read") }] });
    expect(await host.call("propose", { name: "seeds", manifest: appWith("seeds") }, "agent:ben")).toMatchObject({ code: "FORBIDDEN", needs: ["power:search:parts"] });
    expect(await host.call("propose", { name: "stock", base: 1, manifest: EXTRA_NEED }, "ben")).toMatchObject({ ok: true });
    // An older version with a wider need is also an extra need for an agent.
    await host.call("save", { manifest: { ...STOCK, needs: { powers: {}, apps: [] } }, rev: 1 });
    expect(await host.call("propose", { name: "stock", base: 2, back: 1 }, "agent:ben")).toMatchObject({ code: "FORBIDDEN", needs: ["power:search:parts"] });
  });

  it("keeps a proposal of a new app, with an empty first version", async () => {
    const host = testHost();
    expect(await host.call("propose", { name: "reading-list", manifest: READING_LIST }, "agent:ben")).toMatchObject({ ok: true, number: 1, base: 1 });
    expect(await host.call("propose", { name: "reading-list", manifest: titled("Books", READING_LIST) }, "agent:ben")).toMatchObject({ ok: true, number: 2, base: 1 });
    const { head, versions, proposals } = await host.call("history", { name: "reading-list" });
    expect([head, versions.map(({ words }: any) => words), proposals.length]).toEqual([1, [[]], 2]);
    expect(proposals[0].fits.every(Boolean)).toBe(true);
  });

  it("refuses a proposal over the limit of the open ones, and too many changes", async () => {
    const full = memoryAppStore(savedRecord("garden", "stock", { manifest: STOCK, proposals: 120, open: MAX_OPEN_PROPOSALS, head: 0 }));
    expect(await testHost({ store: full }).call("propose", { name: "stock", base: 0, manifest: titled("Parts") })).toMatchObject({ code: "CONFLICT", problems: [{ message: expect.stringContaining(String(MAX_OPEN_PROPOSALS)) }] });
    await expect((await savedHost()).call("propose", { name: "stock", base: 1, changes: Array.from({ length: APP_CHANGE_LIMIT + 1 }, () => ({ op: "set" })) })).rejects.toThrow();
  });
});

describe("apps.decide", () => {
  /** This function gives a host with a proposal of a new app, and the positions of its changes. */
  async function proposed(): Promise<{ host: TestHost; changes: readonly AppChange[]; at: (list: string, key: string) => number }> {
    const host = testHost();
    await host.call("propose", { name: "reading-list", manifest: READING_LIST }, "agent:ben");
    const { changes } = host.store.proposalDocs.get("garden/reading-list/1")!;
    return { host, changes, at: (list, key) => changes.findIndex((change) => change.op === "add" && change.list === list && appItemKey(change.list, change.item) === key) };
  }

  it("keeps the changes that a person ticks, and takes the dropped operations out of the grants", async () => {
    const { host, changes, at } = await proposed();
    const dropped = new Set([at("shapes", "long-books"), at("operations", "books.long")]);
    const keep = [...changes.keys()].filter((position) => !dropped.has(position));
    expect(await host.call("decide", { name: "reading-list", number: 1, head: 1, keep })).toEqual({ ok: true, number: 1, version: 2, kept: keep.length, dropped: 2, rev: 1 });
    const { manifest, state, open } = await host.call("read", { name: "reading-list" });
    expect([state, open]).toEqual(["draft", 0]);
    expect(manifest.shapes.map(({ name }: any) => name)).toEqual(["books", "books-by-status"]);
    expect(manifest.access.grants).toEqual([{ role: "owner", operations: ["*"] }, { role: "reader", operations: ["books.by-status"] }]);
    expect((await host.call("history", { name: "reading-list" })).proposals).toMatchObject([{ number: 1, decided: { by: "ana", version: 2, at: new Date(NOW).toISOString() } }]);
  });

  it("drops each change with no new version", async () => {
    const { host } = await proposed();
    expect(await host.call("decide", { name: "reading-list", number: 1, head: 1, keep: [] })).toMatchObject({ ok: true, version: null, kept: 0, rev: 0 });
    expect(await host.call("decide", { name: "reading-list", number: 1, head: 1, keep: [] })).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/number" }] });
    // The next proposal has a new number, and the app still has no saved version.
    expect(await host.call("propose", { name: "reading-list", manifest: READING_LIST })).toMatchObject({ number: 2 });
  });

  it("refuses an old head, an absent proposal, a bad position and a result with a problem", async () => {
    const { host, at } = await proposed();
    const decide = (parts: object): Promise<any> => host.call("decide", { name: "reading-list", number: 1, head: 1, keep: [0], ...parts });
    expect(await decide({ head: 2 })).toMatchObject({ code: "CONFLICT", head: 1, problems: [{ pointer: "/head" }] });
    expect(await decide({ number: 9 })).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/number" }] });
    expect(await decide({ name: "no-such" })).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/name" }] });
    expect(await decide({ keep: [900] })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/keep" }] });
    // An operation with no table: the check of the app refuses the result.
    expect(await decide({ keep: [0, 1, 2, 3, at("operations", "books.add"), at("roles", "owner"), at("shapes", "long-books")] })).toMatchObject({ code: "INVALID", problems: expect.arrayContaining([expect.objectContaining({ code: "unknown-shape" })]) });
    expect(host.store.writes).toHaveLength(1);
  });

  it("refuses a change that does not fit the head version now", async () => {
    const host = await savedHost();
    await host.call("propose", { name: "stock", base: 1, manifest: titled("Bins") });
    await host.call("save", { manifest: titled("Parts"), rev: 1 });
    expect((await host.call("history", { name: "stock" })).proposals).toMatchObject([{ base: 1, fits: [false] }]);
    expect(await host.call("decide", { name: "stock", number: 1, head: 2, keep: [0] })).toMatchObject({ code: "CONFLICT", problems: [{ pointer: "/changes/0" }] });
  });

  it("applies the needs gate again to a proposal of an agent, on the changes that stay", async () => {
    const host = await savedHost({ store: memoryAppStore() });
    const wide = { ...STOCK, identity: { ...STOCK.identity, title: "Parts" }, needs: { ...STOCK.needs, rights: ["tables.read"] } };
    // The saved app has the right at the proposal, and a person takes it away before the decide.
    await host.call("save", { manifest: EXTRA_NEED, rev: 1 });
    await host.call("propose", { name: "stock", base: 2, changes: [{ op: "set", field: "title", before: "Stock", after: "Parts" }] }, "agent:ben");
    await host.call("save", { manifest: STOCK, rev: 2 });
    const doc = host.store.proposalDocs.get("garden/stock/1")!;
    host.store.proposalDocs.set("garden/stock/1", { ...doc, changes: [...doc.changes, { op: "set", field: "rights", before: null, after: ["tables.read"] }], decisions: ["open", "open"] });
    expect(await host.call("decide", { name: "stock", number: 1, head: 3, keep: [0, 1] })).toMatchObject({ code: "FORBIDDEN", needs: ["right:tables.read"] });
    expect(await host.call("decide", { name: "stock", number: 1, head: 3, keep: [0] })).toMatchObject({ ok: true, version: 4 });
    // A person who proposes a need can have it.
    await host.call("propose", { name: "stock", base: 4, manifest: wide }, "ben");
    expect(await host.call("decide", { name: "stock", number: 2, head: 4, keep: [0] })).toMatchObject({ ok: true, version: 5 });
  });
});

describe("apps.publish and apps.unpublish", () => {
  it("make a version live with each new need named, and take it back", async () => {
    const host = await savedHost();
    expect(await host.call("publish", { name: "stock", head: 1 })).toMatchObject({ ok: false, code: "INVALID", needs: ["power:search:parts"], problems: [{ pointer: "/needs" }] });
    expect(await host.call("publish", { name: "stock", head: 2 })).toMatchObject({ code: "CONFLICT", head: 1 });
    expect(await host.call("publish", { name: "stock", head: 1, needs: ["power:search:parts"], picture: "//example.org/a.png" })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/picture" }] });
    const card = { title: "Stock", icon: "📦", picture: "/files/stock.png" };
    expect(await host.call("publish", { name: "stock", head: 1, needs: ["power:search:parts"], icon: "📦", picture: "/files/stock.png" })).toEqual({ ok: true, version: 1, card, needs: ["power:search:parts"] });
    expect(await host.call("publish", { name: "stock", head: 1 })).toMatchObject({ code: "INVALID", problems: [{ message: expect.stringContaining("changes nothing") }] });
    // The live app has the need already, and a new icon alone is a new publish.
    expect(await host.call("publish", { name: "stock", head: 1, icon: null })).toEqual({ ok: true, version: 1, card: { ...card, icon: null }, needs: [] });
    expect(await host.call("unpublish", { name: "stock", version: 2 })).toMatchObject({ code: "CONFLICT", problems: [{ pointer: "/version" }] });
    expect(await host.call("unpublish", { name: "stock", version: 1 })).toEqual({ ok: true, was: 1 });
    expect(await host.call("unpublish", { name: "stock", version: 1 })).toMatchObject({ code: "CONFLICT" });
    expect(await host.call("read", { name: "stock" }, "cleo")).toMatchObject({ code: "NOT_FOUND" });
    expect(await host.call("read", { name: "stock" })).toMatchObject({ state: "draft", live: null, was: 1, card: { picture: "/files/stock.png" } });
  });

  it("keep the live version of the readers while the draft changes", async () => {
    const host = await savedHost();
    await host.call("publish", { name: "stock", head: 1, needs: ["power:search:parts"] });
    await host.call("save", { manifest: titled("Parts"), rev: 1 });
    expect((await host.call("read", { name: "stock" }, "cleo")).manifest).toEqual(STOCK);
    await host.call("publish", { name: "stock", head: 2 });
    expect((await host.call("read", { name: "stock" }, "cleo")).manifest).toEqual(titled("Parts"));
  });

  it("refuse a publish of an app that only has proposals, and write version 1 of an older app", async () => {
    const host = testHost({ store: memoryAppStore(savedRecord("garden", "stock", { head: 0, manifest: { ...STOCK, needs: { powers: {}, apps: [] } } })) });
    expect(await host.call("publish", { name: "stock", head: 0 })).toMatchObject({ ok: true, version: 1 });
    expect(host.store.versionDocs.size).toBe(1);
    await host.call("propose", { name: "ideas", manifest: appWith("ideas") });
    expect(await host.call("publish", { name: "ideas", head: 1 })).toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("apps.remove, apps.removed and apps.restore", () => {
  it("keep a removed app for 60 days with its versions", async () => {
    let now = NOW;
    const host = await savedHost({ clock: () => now });
    await host.call("publish", { name: "stock", head: 1, needs: ["power:search:parts"] });
    expect(await host.call("remove", { name: "stock", rev: 7 })).toMatchObject({ code: "CONFLICT", rev: 1 });
    const until = new Date(NOW + 60 * DAY_MS).toISOString();
    expect(await host.call("remove", { name: "stock", rev: 1 })).toEqual({ ok: true, until });
    for (const [operation, input] of [["read", {}], ["history", {}], ["publish", { head: 1 }], ["remove", { rev: 1 }], ["decide", { number: 1, head: 1, keep: [] }]] as const) expect(await host.call(operation, { name: "stock", ...input }), operation).toMatchObject({ code: "NOT_FOUND" });
    expect((await host.call("list", {})).apps).toEqual([]);
    now += 59 * DAY_MS;
    expect(await host.call("removed", {})).toEqual({ ok: true, apps: [{ name: "stock", title: "Stock", rev: 1, versions: 1, by: "ana", at: new Date(NOW).toISOString(), until, daysLeft: 1 }] });
    expect(await host.call("propose", { name: "stock", base: 1, manifest: titled("Parts") }, "agent:ben")).toMatchObject({ code: "CONFLICT", problems: [{ message: expect.stringContaining("removed") }] });
    expect(await host.call("restore", { name: "stock", rev: 2 })).toMatchObject({ code: "CONFLICT" });
    expect(await host.call("restore", { name: "stock", rev: 1 })).toEqual({ ok: true, rev: 2 });
    // A restore gives the draft back. A person publishes it again.
    expect(await host.call("read", { name: "stock" })).toMatchObject({ state: "draft", rev: 2, head: 1, was: 1 });
    expect(await host.call("restore", { name: "stock", rev: 2 })).toMatchObject({ code: "NOT_FOUND" });
  });

  it("give no restore after the time, and let a new save use the name again", async () => {
    let now = NOW;
    const host = await savedHost({ clock: () => now, removedDays: 1 });
    await host.call("remove", { name: "stock", rev: 1 });
    now += DAY_MS;
    expect(await host.call("removed", {})).toEqual({ ok: true, apps: [] });
    expect(await host.call("restore", { name: "stock", rev: 1 })).toMatchObject({ code: "NOT_FOUND" });
    expect(await host.call("save", { manifest: titled("Parts") })).toMatchObject({ ok: true, rev: 2, version: 2 });
    expect(await host.call("read", { name: "stock", version: 1 })).toMatchObject({ ok: true, manifest: STOCK });
  });

  it("refuse a restore over a folder app with the name", async () => {
    let folders: AppManifest[] = [];
    const host = await savedHost({ folders: () => folders });
    await host.call("remove", { name: "stock", rev: 1 });
    folders = [appWith("stock")];
    expect(await host.call("restore", { name: "stock", rev: 1 })).toMatchObject({ code: "CONFLICT", problems: [{ pointer: "/name" }] });
  });
});

describe("apps.history", () => {
  it("gives each problem of an open proposal to its change", async () => {
    const host = await savedHost({ folders: () => [appWith("seeds")] });
    await host.call("propose", { name: "stock", base: 1, manifest: { ...titled("Parts"), needs: { ...STOCK.needs, apps: [{ name: "seeds", version: "*" }] } } });
    const [proposal] = (await host.call("history", { name: "stock" })).proposals;
    expect(proposal).toMatchObject({ checks: [[], []], problems: [], fits: [true, true] });
    // The other app went away after the proposal.
    const later = testHost({ store: host.store });
    expect((await later.call("history", { name: "stock" })).proposals[0]).toMatchObject({ checks: [[], [{ code: "unknown-app" }]], problems: [] });
  });
});

describe("the settings of the host", () => {
  it("refuses a bad number of days at the start", () => {
    for (const removedDays of [0, -1, Number.NaN]) expect(() => testHost({ removedDays })).toThrow(RangeError);
  });
});
