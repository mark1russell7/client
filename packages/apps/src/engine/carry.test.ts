/** The tests of an app as a file (`apps.download`, `apps.import`), of a copy of an app (`apps.copy`), and of the bookmarks of its versions. */

import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { READING_LIST, STOCK, titled } from "../../test/apps.js";
import { HEALTH, HOST_PROCEDURES } from "../../test/code-samples.js";
import { MODEL, NOW, testHost, type TestHost } from "../../test/engine.js";
import { APP_NAME_PATTERN } from "../schema.js";
import { appFileOf, copyNameOf, MAX_APP_TEXT, readAppText } from "./carry.js";
import { createAppEngine } from "./engine.js";

const place = { name: "stock" };

/** This function gives a host with a live stock app and a newer draft of it. */
async function hostOfStock(more: Parameters<typeof testHost>[0] = {}): Promise<TestHost> {
  const host = testHost(more);
  await host.call("save", { manifest: STOCK });
  await host.call("publish", { ...place, head: 1, needs: ["power:search:parts"] });
  await host.call("save", { manifest: titled("Next stock"), rev: 1 });
  return host;
}

describe("the file of an app", () => {
  it("goes from one workspace to another with the same manifest. A bad text gives one problem with no part of the text", () => {
    fc.assert(
      fc.property(fc.string(), (title) => {
        const { text, file } = appFileOf(titled(title));
        expect(file).toBe("stock.app.json");
        expect(readAppText(text)).toEqual({ tag: "ok", value: JSON.parse(JSON.stringify(titled(title))) });
      }),
    );
    expect(readAppText("{ secret")).toEqual({ tag: "err", error: { pointer: "/text", message: "The text is not JSON." } });
  });

  it("gives the draft and an older version to a writer, and the live version to a reader", async () => {
    const host = await hostOfStock();
    expect(await host.call("download", place)).toEqual({ ok: true, ...appFileOf(titled("Next stock")) });
    expect(await host.call("download", { ...place, version: 1 })).toEqual({ ok: true, ...appFileOf(STOCK) });
    expect(await host.call("download", place, "cleo")).toEqual({ ok: true, ...appFileOf(STOCK) });
    expect(await host.call("download", { ...place, version: 2 }, "cleo")).toMatchObject({ ok: false, code: "NOT_FOUND", problems: [{ pointer: "/version" }] });
    expect(await host.call("download", place, "dov")).toMatchObject({ ok: false, code: "NOT_FOUND" });
  });
});

describe("apps.import", () => {
  const text = appFileOf(STOCK).text;

  it("saves the file of an app as version 1 of a new draft, and keeps its owner", async () => {
    const host = testHost();
    expect(await host.call("import", { text }, "ben")).toEqual({ ok: true, name: "stock", rev: 1, version: 1 });
    expect(await host.call("read", place)).toMatchObject({ manifest: STOCK, state: "draft", live: null });
    expect(await host.call("import", { text, name: "stock-two" })).toMatchObject({ ok: true, name: "stock-two" });
    expect(await host.call("read", { name: "stock-two" })).toMatchObject({ manifest: { ...STOCK, identity: { ...STOCK.identity, name: "stock-two" } } });
  });

  it("refuses a name that the workspace has: of an app, a removed app, a proposal or a folder", async () => {
    const host = await hostOfStock({ folders: () => [READING_LIST] });
    expect(await host.call("import", { text })).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/text/identity/name" }] });
    await host.call("remove", { ...place, rev: 2 });
    expect(await host.call("import", { text })).toMatchObject({ ok: false, code: "CONFLICT" });
    await host.call("propose", { name: "idea", manifest: { ...STOCK, identity: { ...STOCK.identity, name: "idea" } } });
    expect(await host.call("import", { text, name: "idea" })).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/name" }] });
    expect(await host.call("import", { text: appFileOf(READING_LIST).text })).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/text/identity/name" }] });
    expect(await host.call("import", { text, name: "reading-list" })).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/name" }] });
  });

  it("refuses a text with a problem, and writes nothing", async () => {
    const host = testHost();
    expect(await host.call("import", { text: "{" })).toEqual({ ok: false, code: "INVALID", problems: [{ pointer: "/text", message: "The text is not JSON." }] });
    for (const bad of ["null", "[]", '{"identity":3}']) {
      const { code, problems } = await host.call("import", { text: bad, name: "stock" });
      expect([code, problems.length > 0, problems.every(({ pointer }: { pointer: string }) => pointer.startsWith("/text"))], bad).toEqual(["INVALID", true, true]);
    }
    expect(await host.call("import", { text: JSON.stringify({ ...STOCK, access: { ...STOCK.access, grants: [{ role: "x", operations: ["*"] }] } }) })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/text/access/grants/0/role" }] });
    // A saved app has no code, so a folder app does not come in as a file
    expect(await host.call("import", { text: appFileOf(HEALTH).text })).toMatchObject({ ok: false, code: "INVALID" });
    await expect(host.call("import", { text: " ".repeat(MAX_APP_TEXT + 1) })).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    expect(host.store.writes).toEqual([]);
  });

  it("is for a person who writes in the workspace", async () => {
    const host = testHost();
    for (const [who, code] of [["cleo", "FORBIDDEN"], ["agent:ben", "FORBIDDEN"], ["dov", "NOT_FOUND"], [null, "NOT_FOUND"]] as const) expect(await host.call("import", { text }, who), String(who)).toMatchObject({ ok: false, code });
    expect(host.store.writes).toEqual([]);
  });
});

describe("the name of a copy", () => {
  it("is free, is a name of an app, and starts with the name of the app", () => {
    const name = fc.stringMatching(/^[a-z][a-z0-9]{0,63}$/);
    fc.assert(
      fc.property(name, fc.nat({ max: 12 }), (base, count) => {
        const taken = new Set<string>();
        for (let n = 0; n <= count; n++) {
          const next = copyNameOf(base, taken);
          expect(taken.has(next)).toBe(false);
          expect(next).toMatch(new RegExp(APP_NAME_PATTERN));
          expect(next.startsWith(base.slice(0, 50))).toBe(true);
          taken.add(next);
        }
      }),
    );
    expect(copyNameOf("stock", new Set(["stock-copy", "stock-copy-2"]))).toBe("stock-copy-3");
  });
});

describe("apps.copy", () => {
  it("saves what the caller reads as a new app of the caller, with a free name", async () => {
    const host = await hostOfStock();
    expect(await host.call("copy", place, "ben")).toEqual({ ok: true, workspace: "garden", name: "stock-copy", rev: 1, version: 1 });
    expect(await host.call("read", { name: "stock-copy" })).toMatchObject({ state: "draft", live: null, manifest: { ...STOCK, identity: { ...STOCK.identity, name: "stock-copy", title: "Next stock (copy)", owner: "ben" } } });
    expect(await host.call("copy", place)).toMatchObject({ name: "stock-copy-2" });
    expect(await host.call("copy", { ...place, as: "mine", title: "Mine" })).toMatchObject({ name: "mine" });
    expect(await host.call("read", { name: "mine" })).toMatchObject({ manifest: { identity: { title: "Mine", owner: "ana" } } });
  });

  it("goes over the name of a removed app, of a proposal and of a folder app", async () => {
    const folder = { ...STOCK, identity: { ...STOCK.identity, name: "stock-copy-2" } };
    const host = await hostOfStock({ folders: () => [folder] });
    await host.call("copy", place);
    await host.call("remove", { name: "stock-copy", rev: 1 });
    expect(await host.call("copy", place)).toMatchObject({ ok: true, name: "stock-copy-3" });
    for (const as of ["stock", "stock-copy", "stock-copy-2"]) expect(await host.call("copy", { ...place, as }), as).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/as" }] });
  });

  it("takes the next name when a different writer takes the name first, and ends after three tries", async () => {
    const host = await hostOfStock();
    const { store } = host;
    const { apps } = store;
    let hidden = 0;
    // The list of the names is old: the store has each copy already
    Object.assign(store, { apps: (workspace: string) => [...(apps(workspace) as { name: string }[])].filter(({ name }) => name === "stock" || (hidden++, false)) });
    for (const name of ["stock-copy", "stock-copy-2", "stock-copy-3"]) expect(await host.call("copy", place)).toMatchObject({ ok: true, name });
    expect(await host.call("copy", place)).toMatchObject({ ok: false, code: "CONFLICT", problems: [{ pointer: "/as" }] });
    expect(hidden).toBeGreaterThan(0);
  });

  it("goes to a different workspace that the caller writes in, and tells nothing of one that the caller cannot read", async () => {
    const both = { ...MODEL, workspaces: MODEL.workspaces.map((one) => (one.id === "orchard" ? { ...one, members: [...one.members, { person: "cleo", role: "owner" as const }, { person: "ben", role: "reader" as const }] } : one)) };
    const host = await hostOfStock({ workspaces: both });
    // A reader of the garden gets the live version, and not the draft
    expect(await host.call("copy", { ...place, to: "orchard" }, "cleo")).toEqual({ ok: true, workspace: "orchard", name: "stock-copy", rev: 1, version: 1 });
    expect(await host.call("read", { workspace: "orchard", name: "stock-copy" }, "cleo")).toMatchObject({ manifest: { identity: { title: "Stock (copy)", owner: "cleo" } } });
    expect(await host.call("copy", { ...place, to: "orchard" }, "ben")).toMatchObject({ code: "FORBIDDEN", problems: [{ pointer: "/to" }] });
    expect(await host.call("copy", { ...place, to: "orchard" })).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/to" }] });
    expect(await host.call("copy", { ...place, to: "nowhere" })).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/to" }] });
  });

  it("refuses a caller who does not read the app, a reader, and an agent", async () => {
    const host = await hostOfStock();
    for (const [who, code, pointer] of [["dov", "NOT_FOUND", "/workspace"], ["cleo", "FORBIDDEN", "/workspace"], ["agent:ben", "FORBIDDEN", ""]] as const) {
      expect(await host.call("copy", place, who), who).toMatchObject({ ok: false, code, problems: [{ pointer }] });
    }
    expect(await host.call("copy", { ...place, to: "garden" }, "agent:ben")).toMatchObject({ code: "FORBIDDEN" });
    expect(await host.call("copy", { name: "ghost" })).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/name" }] });
  });

  it("refuses an app that is not good as a saved app: a folder app with code", async () => {
    const host = testHost({ folders: (workspace) => (workspace === "garden" ? [HEALTH] : []), code: { open: HOST_PROCEDURES, load: () => Promise.reject(new Error("no load")) } });
    const answer = await host.call("copy", { name: "health" });
    expect(answer).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/name", message: expect.stringMatching(/^At "\/(components|procedures)/) }] });
  });
});

describe("apps.bookmark", () => {
  const mark = (host: TestHost, version: number, title: string, who = "ana"): Promise<any> => host.call("bookmark", { ...place, version, title }, who);
  const marksOf = async (host: TestHost): Promise<unknown[]> => (await host.call("history", place)).versions.map(({ version, bookmark }: { version: number; bookmark?: unknown }) => [version, bookmark]);
  const at = new Date(NOW).toISOString();

  it("gives a version a title, a new title and no title. The app has no new save", async () => {
    const host = await hostOfStock();
    expect(await mark(host, 2, "  Before the sale ", "ben")).toEqual({ ok: true, bookmark: { version: 2, title: "Before the sale", by: "ben", at } });
    expect(await mark(host, 1, "First")).toMatchObject({ ok: true });
    expect(await marksOf(host)).toEqual([[2, { title: "Before the sale", by: "ben", at }], [1, { title: "First", by: "ana", at }]]);
    expect(await mark(host, 2, "The sale")).toMatchObject({ bookmark: { title: "The sale", by: "ana" } });
    expect(await mark(host, 1, " ")).toEqual({ ok: true, bookmark: null });
    expect(await marksOf(host)).toEqual([[2, { title: "The sale", by: "ana", at }], [1, undefined]]);
    expect(await mark(host, 2, "")).toEqual({ ok: true, bookmark: null });
    expect([...host.store.records.values()][0]).not.toHaveProperty("bookmarks");
    expect(await host.call("read", place)).toMatchObject({ rev: 2, head: 2 });
  });

  it("stays after a save, a publish, a remove and a restore", async () => {
    const host = await hostOfStock();
    await mark(host, 1, "First");
    await host.call("save", { manifest: titled("Third"), rev: 2 });
    await host.call("publish", { ...place, head: 3 });
    await host.call("remove", { ...place, rev: 3 });
    await host.call("restore", { ...place, rev: 3 });
    expect(await marksOf(host)).toEqual([[3, undefined], [2, undefined], [1, { title: "First", by: "ana", at }]]);
  });

  it("refuses a version that the app does not have, a long title, no change, and a caller who does not decide", async () => {
    const host = await hostOfStock();
    const writes = host.store.writes.length;
    expect(await mark(host, 3, "No")).toMatchObject({ code: "NOT_FOUND", problems: [{ pointer: "/version" }] });
    await expect(mark(host, 1, "x".repeat(81))).rejects.toMatchObject({ code: "VALIDATION_ERROR" });
    const engine = createAppEngine({ store: host.store, workspaces: MODEL });
    expect(await engine.bookmark({ workspace: "garden", ...place, version: 1, title: "x".repeat(81) }, { id: "ana", via: "test" })).toMatchObject({ code: "INVALID", problems: [{ pointer: "/title" }] });
    expect(await mark(host, 1, "")).toMatchObject({ code: "INVALID", problems: [{ pointer: "/title" }] });
    for (const [who, code] of [["cleo", "FORBIDDEN"], ["agent:ben", "FORBIDDEN"], ["dov", "NOT_FOUND"]] as const) expect(await mark(host, 1, "Mine", who), who).toMatchObject({ code });
    expect(host.store.writes).toHaveLength(writes);
    expect(await mark(host, 1, "x".repeat(80))).toMatchObject({ ok: true });
    expect(await mark(host, 1, "x".repeat(80))).toMatchObject({ code: "INVALID" });
  });

  it("gives an app that the host saved before the versions its version 1 first", async () => {
    const host = testHost();
    await host.call("save", { manifest: STOCK });
    const [[key, record] = []] = [...host.store.records];
    host.store.records.set(key!, { ...record!, head: 0 });
    host.store.versionDocs.clear();
    expect(await mark(host, 1, "Old")).toMatchObject({ ok: true });
    expect(await marksOf(host)).toEqual([[1, { title: "Old", by: "ana", at }]]);
  });

  it("is an error of the store when a bookmark in a record is bad", async () => {
    const host = await hostOfStock();
    const [[key, record] = []] = [...host.store.records];
    for (const bookmarks of [{}, [{ version: 1 }], [{ version: "1", title: "a", by: "ana", at }]]) {
      host.store.records.set(key!, { ...record!, bookmarks } as never);
      await expect(host.call("history", place)).rejects.toMatchObject({ code: "BAD_STORE" });
    }
  });
});
