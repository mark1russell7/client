/**
 * The read rule of the pages: a reader gets no source of a workspace that the reader cannot read, and no source of a
 * workspace that the page cannot read. The examples go through the procedures. A seeded property compares each answer with
 * an oracle that reads only the members and the grants of a random model.
 */

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import type { WorkspaceModel } from "@procedures/access/workspaces";
import type { PageValue } from "@mark1russell7/render-page";
import { GARDEN, memoryStore, MODEL, pageOf, rowsOf, rowSource, testHost } from "../test/pages.js";
import { sourceCacheKey, type PageCache, type PageSource } from "./page-sources.js";

/** The grant that lets the page read `orchard` too. Then only the rights of the reader hide the rows. */
const OPEN: WorkspaceModel = { ...MODEL, grants: [...MODEL.grants, { from: "garden", to: "orchard", access: ["read"] }] };

const REASON = "the source has data of a workspace that you or this page cannot read";

/** This function gives the bindings of `pages.read` and the blocks with rows of `pages.draw` for one reader. */
async function seen(host: ReturnType<typeof testHost>, who: string) {
  const read = await host.call("pages.read", { id: "garden" }, who);
  const drawn = await host.call("pages.draw", { id: "garden" }, who);
  if (!read.ok || !drawn.ok) return { read, drawn, bindings: [], rows: [] };
  const rows = drawn.plans.filter((plan: { block: string; data?: unknown }) => plan.block !== "pick" && plan.data !== undefined).map((plan: { block: string }) => plan.block);
  return { read, drawn, bindings: Object.keys(read.page.value.bindings), rows };
}

describe("the read rule of a page", () => {
  it("gives a reader no source of a workspace that the reader cannot read", async () => {
    const host = testHost({ pages: { workspaces: OPEN } });
    const ben = await seen(host, "ben");
    expect(ben.bindings).toEqual(["own"]);
    expect(ben.read.withheld).toEqual([
      { binding: "rain", words: REASON },
      { binding: "trees", words: REASON },
      { action: "count-trees", words: REASON },
    ]);
    expect(ben.read.page.value.actions.map((action: { id: string }) => action.id)).toEqual(["count", "choose"]);
    expect(JSON.stringify(ben.read)).not.toMatch(/weather|orchard/);
    expect(ben.rows).toEqual(["own"]);
    expect(JSON.stringify(ben.drawn)).not.toMatch(/row-of-weather|row-of-orchard/);
    expect(ben.drawn.plans.find((plan: { block: string }) => plan.block === "trees")).toEqual({ kind: "missing", block: "trees", missing: REASON, fallback: "none" });
    expect(ben.drawn.failures.map((f: { binding: string; code: string }) => [f.binding, f.code])).toEqual([
      ["rain", "REFUSED"],
      ["trees", "REFUSED"],
    ]);
    // The rule runs before the read: the procedures of the hidden rows did not start
    expect(host.output.calls).toEqual(["read:garden"]);

    const ana = await seen(host, "ana");
    expect(ana.bindings).toEqual(["own", "rain", "trees"]);
    expect(ana.rows).toEqual(["own", "rain", "trees"]);
  });

  it("gives a reader with many rights no more than the page can read", async () => {
    // ana reads orchard, but no grant lets the workspace of the page read it
    const ana = await seen(testHost(), "ana");
    expect(ana.bindings).toEqual(["own", "rain"]);
    expect(ana.rows).toEqual(["own", "rain"]);
  });

  it("gives the same answer for an absent page and for a page that the caller cannot read", async () => {
    const host = testHost();
    for (const key of ["pages.read", "pages.draw"]) {
      const hidden = await host.call(key, { id: "garden" }, "dov");
      expect(hidden).toEqual(await host.call(key, { id: "no-such-page" }, "dov"));
      expect(hidden).toMatchObject({ ok: false, code: "NOT_FOUND" });
      // A call with no principal is anonymous
      expect(await host.call(key, { id: "garden" })).toEqual(hidden);
    }
    const change = { base: 1, changes: [{ op: "title.set", title: "Mine" }] };
    expect(await host.call("pages.change", { id: "garden", ...change }, "dov")).toEqual(await host.call("pages.change", { id: "no-such-page", ...change }, "dov"));
  });

  it("applies the rule to the argument that the state gives, not only to the stored page", async () => {
    const value: PageValue = {
      ...GARDEN,
      layout: { block: "own" },
      blocks: { own: { view: "table", bind: "own" } },
      bindings: { own: { ...rowsOf("garden"), source: { kind: "procedure", name: "rows.read", args: { workspace: { $state: "place" } } } } },
      actions: [],
      state: { place: { schema: { type: "string" }, initial: "garden" } },
    };
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)), pages: { workspaces: OPEN } });
    expect(await host.call("pages.draw", { id: "garden" }, "ben")).toMatchObject({ plans: [{ kind: "draw" }] });
    const moved = await host.call("pages.draw", { id: "garden", state: { place: "orchard" } }, "ben");
    expect(moved.plans).toEqual([{ kind: "missing", block: "own", missing: REASON, fallback: "none" }]);
    expect(host.output.calls).toEqual(["read:garden"]);
  });

  it("applies the rule to an action and to an older version", async () => {
    const host = testHost({ pages: { workspaces: OPEN } });
    const acted = await host.call("pages.draw", { id: "garden", action: { id: "count-trees", event: {} } }, "ben");
    expect(acted.state.count).toBe(0);
    expect(acted.failures[0]).toMatchObject({ action: "count-trees", code: "REFUSED", problems: [{ words: REASON }] });
    expect(host.output.calls).not.toContain("count:orchard");

    await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "block.remove", key: "trees" }, { op: "binding.remove", key: "trees" }] }, "ana");
    const old = await host.call("pages.read", { id: "garden", version: 1 }, "ben");
    expect(Object.keys(old.page.value.bindings)).toEqual(["own"]);
    expect(old.withheld.map((item: { binding?: string; action?: string }) => item.binding ?? item.action)).toEqual(["rain", "trees", "count-trees"]);
  });

  it("refuses a source with no workspace, a source of an unknown kind, a write and a procedure with no flag", async () => {
    const source = (kind: string, name: string): PageValue["bindings"][string] => ({ ...rowsOf("garden"), source: { kind, name, args: { workspace: "garden" } } });
    const value: PageValue = {
      ...GARDEN,
      layout: { column: ["a", "b", "c", "d", "e"].map((block) => ({ block })) },
      blocks: Object.fromEntries(["a", "b", "c", "d", "e"].map((key) => [key, { view: "table", bind: key }])),
      bindings: { a: source("open", "x"), b: source("file", "x"), c: source("procedure", "rows.drop"), d: source("procedure", "rows.hidden"), e: source("broken", "x") },
      actions: [],
    };
    const open = vi.fn(() => [{ a: 1 }]);
    const broken: PageSource = { workspaces: () => Promise.reject(new Error("no record")), read: open };
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)), pages: { sources: { procedure: rowSource, open: { workspaces: () => [], read: open }, broken } } });
    const drawn = await host.call("pages.draw", { id: "garden" }, "ana");
    expect(drawn.plans.map((plan: { kind: string }) => plan.kind)).toEqual(["missing", "missing", "missing", "missing", "missing"]);
    expect(drawn.failures.map((failure: { code: string }) => failure.code)).toEqual(Array(5).fill("REFUSED"));
    expect(open).not.toHaveBeenCalled();
    expect(host.output.calls).toEqual([]);
  });

  it("gives each reader the intersection of the rights, for each model (seeded property)", async () => {
    const ids = ["w0", "w1", "w2", "w3"] as const;
    const subset = fc.subarray([...ids]);
    await fc.assert(
      fc.asyncProperty(subset, subset, subset, fc.boolean(), async (reader, writer, grants, joined) => {
        // The reader is a reader of the workspaces in `reader`, and a member of those in `writer`
        const model: WorkspaceModel = {
          ...MODEL,
          workspaces: ids.map((id) => ({
            id,
            title: id,
            budget: { share: 25 },
            members: [...(writer.includes(id) ? [{ person: "ana", role: "member" as const }] : []), ...(reader.includes(id) ? [{ person: "ana", role: "reader" as const }] : [])],
          })),
          // A grant of `write` only gives no read, and a grant does not chain
          grants: [...grants.filter((id) => id !== "w0").map((to) => ({ from: "w0", to, access: ["read" as const] })), ...(joined ? [{ from: "w1", to: "w2", access: ["read" as const] }] : [])],
        };
        const value: PageValue = {
          title: "Any",
          layout: { column: ids.map((block) => ({ block })) },
          blocks: Object.fromEntries(ids.map((id) => [id, { view: "table", bind: id }])),
          bindings: Object.fromEntries(ids.map((id) => [id, rowsOf(id)])),
          actions: [],
          state: {},
        };
        const host = testHost({ store: memoryStore(pageOf("garden", "w0", value)), pages: { workspaces: model } });
        const personReads = (id: string): boolean => reader.includes(id as never) || writer.includes(id as never);
        const pageReads = (id: string): boolean => id === "w0" || grants.includes(id as never);
        const expected = personReads("w0") ? ids.filter((id) => personReads(id) && pageReads(id)) : [];
        const got = await seen(host, "ana");
        expect(got.read.ok).toBe(personReads("w0"));
        expect(got.bindings).toEqual(expected);
        expect(got.rows).toEqual(expected);
        expect(host.output.calls).toEqual(expected.map((id) => `read:${id}`));
      }),
      { seed: seedOf("pages read rule: intersection"), numRuns: 80 },
    );
  });
});

describe("the cache of the sources", () => {
  /** A cache in memory that keeps its keys. */
  const memoryCache = (): PageCache & { readonly kept: Map<string, { readonly output: unknown }> } => {
    const kept = new Map<string, { readonly output: unknown }>();
    return { kept, get: (key) => kept.get(key), set: (key, entry) => kept.set(key, entry) };
  };
  /** A source whose rows depend on the class of rights: it gives one row for each workspace of the class. */
  const classSource = (read: (names: readonly string[]) => void): PageSource => ({
    workspaces: () => ["garden"],
    cached: true,
    read: (_request, reader) => {
      read(reader.workspaces);
      return { rows: reader.workspaces.map((id) => ({ id })) };
    },
  });
  const value: PageValue = {
    ...GARDEN,
    layout: { block: "own" },
    blocks: { own: { view: "table", bind: "own" } },
    bindings: { own: { ...rowsOf("garden"), source: { kind: "class", name: "all" } } },
    actions: [],
  };

  it("keeps the rows of one class of rights from a reader of another class", async () => {
    const cache = memoryCache();
    const reads: (readonly string[])[] = [];
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)), pages: { cache, sources: { class: classSource((names) => reads.push(names)) } } });
    const rows = async (who: string) => (await host.call("pages.draw", { id: "garden" }, who)).plans[0].data.rows;
    expect(await rows("ana")).toEqual([{ id: "garden" }, { id: "weather" }]);
    expect(await rows("ben")).toEqual([{ id: "garden" }]);
    // cleo has the class of ben, and a second read of ana has her own class: the two come from the cache
    expect(await rows("cleo")).toEqual([{ id: "garden" }]);
    expect(await rows("ana")).toEqual([{ id: "garden" }, { id: "weather" }]);
    expect(reads).toEqual([["garden", "weather"], ["garden"]]);
    expect(cache.kept.size).toBe(2);
  });

  it("gives a source with a cache no way to call as the caller", async () => {
    const read = vi.fn((_request: unknown, _reader: object) => ({ rows: [] }));
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)), pages: { cache: memoryCache(), sources: { class: { workspaces: () => ["garden"], cached: true, read } } } });
    await host.call("pages.draw", { id: "garden" }, "ana");
    expect(Object.keys(read.mock.calls[0]![1])).toEqual(["workspaces"]);
  });

  it("applies the rule before a hit of the cache", async () => {
    const cache: PageCache = { get: vi.fn(() => ({ output: { rows: [{ id: "kept" }] } })), set: vi.fn() };
    const host = testHost({
      store: memoryStore(pageOf("garden", "garden", value)),
      pages: { cache, sources: { class: { workspaces: () => ["orchard"], cached: true, read: () => ({ rows: [] }) } } },
    });
    const drawn = await host.call("pages.draw", { id: "garden" }, "ana");
    expect(drawn.plans[0]).toMatchObject({ kind: "missing", missing: REASON });
    expect(cache.get).not.toHaveBeenCalled();
  });

  it("gives a different key for each class, kind, name and argument, and no argument in the key", () => {
    const request = { kind: "class", name: "all", args: { bed: "bed-1" } };
    const key = sourceCacheKey(["a", "b"], request);
    expect(sourceCacheKey(["b", "a", "a"], request)).toBe(key);
    const others = [sourceCacheKey(["a"], request), sourceCacheKey(["a", "b"], { ...request, kind: "k" }), sourceCacheKey(["a", "b"], { ...request, name: "n" }), sourceCacheKey(["a", "b"], { ...request, args: {} })];
    expect(new Set([key, ...others]).size).toBe(5);
    expect(key).not.toContain("bed-1");
  });
});
