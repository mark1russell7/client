/** The tests of `apps.preview`: each state of an app, a role, a draft with a bad form, and what a reader can see. */

import { describe, expect, it } from "vitest";
import { READING_LIST, STOCK, titled } from "../../test/apps.js";
import { testHost } from "../../test/engine.js";
import type { AppManifest } from "../types.js";
import { previewOfApp, roleViewOf, type AppFactsPlace, type AppWorkspaceFacts } from "./index.js";

const FACTS: AppWorkspaceFacts = {
  tables: new Set(["books"]),
  workflowOf: (operation) => (operation === "books.add" ? { id: "add", found: true } : undefined),
  link: ({ kind, name }) => `/${kind}/${name}`,
};
const name = "reading-list";
const place = { name };
const NEXT = titled("Books to read", READING_LIST);

/** This function gives a host with two versions of the reading list. */
async function hostOfBooks(more: Parameters<typeof testHost>[0] = {}): Promise<ReturnType<typeof testHost>> {
  const host = testHost({ facts: () => FACTS, ...more });
  await host.call("save", { manifest: READING_LIST });
  await host.call("save", { manifest: NEXT, rev: 1 });
  return host;
}

describe("apps.preview", () => {
  it("gives the head version with the rows and the addresses of the workspace", async () => {
    const host = await hostOfBooks();
    expect(await host.call("preview", place)).toEqual({
      ok: true,
      app: { workspace: "garden", name, title: "Books to read", version: "0.1.0" },
      state: "head",
      version: 2,
      head: 2,
      page: `/page/${name}`,
      tables: [{ name: "books", rows: true, href: "/table/books", fields: [{ name: "title", type: "text" }, { name: "author", type: "text" }, { name: "status", type: "choice" }] }],
      views: [
        { name: "long-books", kind: "list", reads: ["books"], note: "The books that take a long time." },
        { name: "books-by-status", kind: "list", reads: ["books"], note: "The books in groups by their status." },
      ],
      workflows: [{ name: "add", href: "/workflow/add", note: "Adds a book." }],
      roles: [
        { name: "owner", href: null, note: "Calls each operation." },
        { name: "reader", href: null, note: "Calls 2 operations." },
      ],
      problems: 0,
      theme: null,
      role: null,
    });
    expect(await host.call("preview", { ...place, version: 2 })).toMatchObject({ state: "head", version: 2 });
  });

  it("gives an older version with no rows of now and no address", async () => {
    const host = await hostOfBooks();
    const old = await host.call("preview", { ...place, version: 1 });
    expect(old).toMatchObject({ state: "version", version: 1, head: 2, app: { title: "Reading list" }, tables: [{ rows: false, href: null }], workflows: [{ href: null }] });
    expect(await host.call("preview", { ...place, version: 3 })).toMatchObject({ ok: false, code: "NOT_FOUND", problems: [{ pointer: "/version" }] });
  });

  it("gives a manifest that is not saved, and writes nothing", async () => {
    const host = await hostOfBooks();
    const writes = host.store.writes.length;
    expect(await host.call("preview", { ...place, manifest: titled("Draft", READING_LIST) })).toMatchObject({ state: "draft", version: null, head: 2, app: { name, title: "Draft" }, problems: 0 });
    expect(await host.call("preview", { manifest: STOCK })).toMatchObject({ state: "draft", version: null, head: null, app: { name: "stock" }, problems: 2, tables: [{ rows: false }, { rows: false }] });
    expect(host.store.writes).toHaveLength(writes);
  });

  it("gives a manifest with a bad form its title and the count of its problems, and no parts", async () => {
    const host = testHost();
    const bad = { format: "app/1", identity: { title: "Half" } };
    const preview = await host.call("preview", { manifest: bad, role: "owner" });
    expect(preview).toMatchObject({ ok: true, state: "draft", app: { name: "draft", title: "Half", version: "0.0.0" }, page: null, tables: [], views: [], workflows: [], roles: [], role: null });
    expect(preview.problems).toBeGreaterThan(0);
    expect(await host.call("preview", { manifest: null })).toMatchObject({ ok: true, app: { name: "draft", title: "draft" } });
    await host.call("save", { manifest: READING_LIST });
    expect(await host.call("preview", { ...place, manifest: null })).toMatchObject({ state: "draft", app: { name, title: name }, tables: [] });
  });

  it("gives only the parts of a role, with no address", async () => {
    const host = await hostOfBooks();
    const reader = await host.call("preview", { ...place, role: "reader" });
    expect(reader).toMatchObject({ role: "reader", page: null, workflows: [], roles: [{ name: "reader" }], tables: [{ name: "books", rows: true, href: null }] });
    const writer: AppManifest = { ...READING_LIST, access: { roles: [{ name: "writer" }], grants: [{ role: "writer", operations: ["books.add"] }] } };
    expect(await host.call("preview", { manifest: writer, role: "writer" })).toMatchObject({ views: [], workflows: [{ name: "add", href: null }], tables: [{ rows: false, closed: true, href: null }] });
    expect(await host.call("preview", { ...place, role: "nobody" })).toMatchObject({ ok: false, code: "NOT_FOUND", problems: [{ pointer: "/role" }] });
  });

  it("gives a reader the live version, and tells nothing of a draft", async () => {
    const host = await hostOfBooks();
    expect(await host.call("preview", place, "cleo")).toMatchObject({ ok: false, code: "NOT_FOUND" });
    await host.call("publish", { ...place, head: 2 });
    await host.call("save", { manifest: titled("Secret plan", READING_LIST), rev: 2 });
    expect(await host.call("preview", place, "cleo")).toMatchObject({ state: "head", version: 2, head: 2, app: { title: "Books to read" } });
    expect(await host.call("preview", { ...place, version: 3 }, "cleo")).toMatchObject({ ok: false, problems: [{ pointer: "/version" }] });
    expect(await host.call("preview", { manifest: STOCK }, "dov")).toMatchObject({ ok: false, code: "NOT_FOUND", problems: [{ pointer: "/workspace" }] });
  });

  it("counts a need of a draft app as a problem for a reader, and as no problem for a writer", async () => {
    const host = testHost();
    await host.call("save", { manifest: STOCK });
    const needs = { ...READING_LIST, needs: { powers: {}, apps: [{ name: "stock", version: "^1.0.0" }] } };
    expect(await host.call("preview", { manifest: needs })).toMatchObject({ problems: 0 });
    expect(await host.call("preview", { manifest: needs }, "cleo")).toMatchObject({ problems: 1 });
    await host.call("publish", { name: "stock", head: 1, needs: ["power:search:parts"] });
    expect(await host.call("preview", { manifest: needs }, "cleo")).toMatchObject({ problems: 0 });
  });

  it("gives a folder app no version, and asks the host for the facts of its place", async () => {
    const asked: [AppFactsPlace, string | undefined][] = [];
    const host = testHost({
      folders: () => [READING_LIST],
      facts: (app, principal) => {
        asked.push([app, principal?.id]);
        return { ...FACTS, tables: new Set() };
      },
    });
    expect(await host.call("preview", place, "cleo")).toMatchObject({ state: "folder", version: null, head: null, problems: 0, page: `/page/${name}`, tables: [{ rows: false, href: null }] });
    await host.call("preview", { manifest: STOCK });
    expect(asked).toEqual([
      [{ workspace: "garden", name, source: "folder" }, "cleo"],
      [{ workspace: "garden", source: "saved" }, "ana"],
    ]);
  });

  it("gives an app of a host with no facts no rows, and no problem of a table", async () => {
    const host = testHost();
    await host.call("save", { manifest: STOCK });
    expect(await host.call("preview", { name: "stock" })).toMatchObject({ problems: 0, page: null, tables: [{ rows: false }, { rows: false }] });
  });

  it("gives an app that the host saved before the versions no version", async () => {
    const host = await hostOfBooks();
    const [key, record] = [...host.store.records][0]!;
    host.store.records.set(key, { ...record, head: 0 });
    expect(await host.call("preview", place)).toMatchObject({ state: "head", version: null, head: null });
  });

  it("refuses an input with no app, and a version of a manifest that is not saved", async () => {
    const host = await hostOfBooks();
    for (const [input, pointer] of [[{}, ""], [{ version: 1, manifest: STOCK }, "/version"], [{ ...place, version: 1, manifest: STOCK }, "/version"]] as const) {
      expect(await host.call("preview", input)).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer }] });
    }
  });

  it("shows other rows that the host gives: of a test, or of an older version", () => {
    const facts = { workspace: "garden", name, manifest: READING_LIST, good: READING_LIST, problems: 0, facts: FACTS };
    const old = previewOfApp({ ...facts, at: { state: "version", version: 1, head: 2 }, rows: new Set(["books"]) });
    expect(old.tables).toMatchObject([{ rows: true, href: null }]);
    const test = previewOfApp({ ...facts, at: { state: "head", version: 1, head: 1 }, rows: new Set() });
    expect([test.tables[0], test.workflows[0]]).toMatchObject([{ rows: false, href: null }, { href: null }]);
    const role = previewOfApp({ ...facts, at: { state: "head", version: 1, head: 1 }, rows: new Set(["books"]), role: roleViewOf(READING_LIST, "reader") });
    expect(role).toMatchObject({ role: "reader", tables: [{ rows: true, href: null }] });
  });
});
