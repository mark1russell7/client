/**
 * The read rule of the pages: a reader gets no source of a workspace that the reader cannot read, and no source of a
 * workspace that the page cannot read. The examples go through the procedures. A seeded property compares each answer with
 * an oracle that reads only the members and the grants of a random model.
 */

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import type { WorkspaceModel } from "@procedures/access/workspaces";
import { readPage, type PageValue } from "@mark1russell7/render-page";
import { GARDEN, memoryStore, MODEL, pageOf, rowsOf, rowSource, testHost } from "../test/pages.js";
import { HIDDEN_ARGUMENTS } from "./page-actions.js";
import type { PagesStoreOptions } from "./pages.js";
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
    expect(ben.read.page.value.actions.map((action: { id: string }) => action.id)).toEqual(["count", "count-trees", "choose"]);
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

describe("the hidden arguments of an action", () => {
  const on = { block: "pick", event: "pick" };
  const counts = (id: string, value: unknown): PageValue["actions"][number] => ({ id, label: "Count", on, command: { call: { type: ["rows", "count"], value: value as never }, into: "count" } });
  const bed = { type: "ref", value: ["event", "id"] };
  const hostOf = (actions: PageValue["actions"], pages: Partial<PagesStoreOptions> = {}) =>
    testHost({ store: memoryStore(pageOf("garden", "garden", { ...GARDEN, actions })), pages: { workspaces: OPEN, ...pages } });
  /** This function gives the arguments of each action, as one reader gets them. */
  const argumentsOf = async (host: ReturnType<typeof testHost>, who: string): Promise<Record<string, unknown>> => {
    const read = await host.call("pages.read", { id: "garden" }, who);
    const checked = readPage(read.page);
    const problems = checked.tag === "err" ? checked.error.filter(({ pointer }) => pointer.startsWith("/value/actions")) : [];
    expect(problems, "the problems of the actions").toEqual([]);
    return Object.fromEntries(read.page.value.actions.map((action: { id: string; command: { call: { value: unknown } } }) => [action.id, action.command.call.value]));
  };

  it("shows the arguments to the reader with the right, and the marker to the reader with no right", async () => {
    const fixed = { workspace: "orchard" };
    const late = { workspace: "orchard", bed };
    const own = { workspace: "garden", bed };
    const actions = [counts("fixed", fixed), counts("late", late), counts("own", own)];
    const host = hostOf(actions);
    expect(await argumentsOf(host, "ana")).toEqual({ fixed, late, own });
    expect(await argumentsOf(host, "ben")).toEqual({ fixed: HIDDEN_ARGUMENTS, late: HIDDEN_ARGUMENTS, own });
    const ben = await host.call("pages.read", { id: "garden" }, "ben");
    expect(JSON.stringify(ben)).not.toContain("orchard");
    expect(ben.page.value.actions[1]).toEqual({ ...actions[1], command: { call: { type: ["rows", "count"], value: HIDDEN_ARGUMENTS }, into: "count" } });
    expect(ben.withheld.filter((part: { action?: string }) => part.action !== undefined)).toEqual([{ action: "fixed", words: REASON }, { action: "late", words: REASON }]);
  });

  it("starts an action with hidden arguments from the stored page, with the rule at its start", async () => {
    const host = hostOf([counts("late", { workspace: "orchard", bed })]);
    const act = (who: string) => host.call("pages.draw", { id: "garden", action: { id: "late", event: { id: "bed-1" } } }, who);
    expect((await act("ana")).state.count).toBe(3);
    expect(await act("ben")).toMatchObject({ state: { count: 0 }, failures: expect.arrayContaining([expect.objectContaining({ action: "late", code: "REFUSED" })]) });
    expect(host.output.calls.filter((name) => name.startsWith("count"))).toEqual(["count:orchard"]);
  });

  it("finds a name in a list, in a literal document, in a key and in an argument that the source overlooks", async () => {
    const actions = [
      counts("list", { workspace: "garden", more: [bed, "orchard"] }),
      counts("literal", { workspace: "garden", more: { type: "lit", value: { of: "orchard" } }, bed }),
      counts("key", { workspace: "garden", more: { orchard: 1 } }),
      counts("state", { workspace: { type: "ref", value: ["names", "state", "place"] }, bed }),
    ];
    const value: PageValue = { ...GARDEN, actions, state: { ...GARDEN.state, place: { schema: { type: "string" }, initial: "orchard" } } };
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)), pages: { workspaces: OPEN } });
    expect(await argumentsOf(host, "ben")).toEqual(Object.fromEntries(actions.map(({ id }) => [id, HIDDEN_ARGUMENTS])));
    expect(Object.values(await argumentsOf(host, "ana"))).not.toContainEqual(HIDDEN_ARGUMENTS);
  });

  it("keeps the arguments when the workspace comes from the event, and hides them when the host cannot tell", async () => {
    const actions = [counts("any", { workspace: bed, size: 2 })];
    // The source gives the text `undefined` for the absent argument. It is no workspace
    expect(await argumentsOf(hostOf(actions), "ben")).toEqual({ any: { workspace: bed, size: 2 } });
    const silent = hostOf(actions, { sources: { procedure: { workspaces: () => [], read: () => 1 } } });
    expect(await argumentsOf(silent, "ben")).toEqual({ any: { workspace: bed, size: 2 } });
    // The source knows that the fixed argument belongs to a workspace, and its name is not in the arguments
    const knows = hostOf(actions, { sources: { procedure: { workspaces: ({ args }) => (args["size"] === 2 ? ["orchard"] : ["garden"]), read: () => 1 } } });
    expect(await argumentsOf(knows, "ben")).toEqual({ any: HIDDEN_ARGUMENTS });
    for (const sources of [{ procedure: { workspaces: () => Promise.reject(new Error("no record")), read: () => 1 } }, {}]) {
      expect(await argumentsOf(hostOf(actions, { sources }), "ana")).toEqual({ any: HIDDEN_ARGUMENTS });
    }
  });

  it("hides a name that is no workspace as it hides a workspace that the reader cannot read", async () => {
    const actions = [counts("fixed", { workspace: "no-such" }), counts("late", { workspace: "no-such", bed })];
    expect(await argumentsOf(hostOf(actions), "ana")).toEqual({ fixed: HIDDEN_ARGUMENTS, late: HIDDEN_ARGUMENTS });
  });

  it("removes an action whose procedure is refused", async () => {
    const drop = { ...counts("drop", { workspace: "garden" }), command: { call: { type: ["rows", "drop"], value: { workspace: "garden" } } } } as PageValue["actions"][number];
    const read = await hostOf([drop]).call("pages.read", { id: "garden" }, "ana");
    expect(read.page.value.actions).toEqual([]);
    expect(read.withheld.map((part: { action?: string }) => part.action)).toContain("drop");
  });

  it("refuses to save the marker over the stored arguments, and keeps the other changes of the action open", async () => {
    const host = hostOf([counts("late", { workspace: "orchard", bed })]);
    const [action] = (await host.call("pages.read", { id: "garden" }, "ben")).page.value.actions;
    for (const more of [{}, { propose: { note: "a new label" } }]) {
      const saved = await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "title.set", title: "Beds" }, { op: "action.set", action: { ...action, label: "New" } }], ...more }, "ben");
      expect(saved).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/changes/1/action/command/call/value" }] });
    }
    expect(host.store.writes).toEqual([]);
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [{ op: "action.remove", id: "late" }] }, "ben")).toMatchObject({ ok: true, version: 2 });
  });

  it("shows no name of an unreadable workspace in the actions, for each place of the name (seeded property)", async () => {
    const leaf = fc.constantFrom<unknown>("garden", "orchard", "weather", 1, null, bed, { type: "lit", value: ["orchard"] });
    const args = fc.record({ workspace: fc.constantFrom<unknown>("garden", "orchard", "weather", bed), more: fc.oneof(leaf, fc.array(leaf, { maxLength: 3 }), fc.dictionary(fc.constantFrom("a", "b", "weather"), leaf, { maxKeys: 2 })) });
    await fc.assert(
      fc.asyncProperty(args, async (value) => {
        const host = hostOf([counts("any", value)]);
        const named = /orchard|weather/.test(JSON.stringify(value));
        expect(await argumentsOf(host, "ben")).toEqual({ any: named ? HIDDEN_ARGUMENTS : value });
        expect(await argumentsOf(host, "ana")).toEqual({ any: value });
      }),
      { seed: seedOf("pages read rule: hidden arguments"), numRuns: 150 },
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
