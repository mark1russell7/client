/**
 * The tests of the changes, the versions, the proposals and the draws of a page. Each test calls the procedures, with a
 * store in memory.
 */

import { describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { createRegistry, invokePath, outputValue, pathToKey } from "@procedures/client";
import { CHANGE_OPS, type PageValue } from "@mark1russell7/render-page";
import { as, FIRST, GARDEN, memoryStore, pageOf, rowsOf, rowSource, testHost } from "../test/pages.js";
import { createPagesModule, createPagesProcedures } from "./module.js";

const NOW = "2026-12-16T00:00:00.000Z";
const title = (text: string) => ({ op: "title.set", title: text });

describe("pages.change", () => {
  it("saves the changes as a new version, and the old version stays", async () => {
    const host = testHost();
    const saved = await host.call("pages.change", { id: "garden", base: 1, changes: [title("Beds")] }, "ben");
    expect(saved).toMatchObject({ ok: true, version: 2, updated: NOW });
    expect(saved.words).toHaveLength(1);
    expect(host.store.versionDocs.get("garden-v2")).toEqual({ id: "garden-v2", page: "garden", version: 2, changes: [title("Beds")], at: NOW, by: "ben" });

    const head = await host.call("pages.read", { id: "garden" }, "ana");
    expect([head.page.version, head.page.value.title, head.head]).toEqual([2, "Beds", 2]);
    const old = await host.call("pages.read", { id: "garden", version: 1 }, "ana");
    expect([old.page.version, old.page.value.title, old.page.updated, old.head]).toEqual([1, "Garden", FIRST, 2]);
    expect(await host.call("pages.draw", { id: "garden", version: 1 }, "ana")).toMatchObject({ ok: true, version: 1, title: "Garden" });
    for (const key of ["pages.read", "pages.draw"]) expect(await host.call(key, { id: "garden", version: 3 }, "ana")).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/version" }] });
  });

  it("gives CONFLICT for an old base, and writes nothing", async () => {
    const host = testHost();
    await host.call("pages.change", { id: "garden", base: 1, changes: [title("First")] }, "ana");
    const before = host.store.writes.length;
    for (const more of [{}, { propose: { note: "a late idea" } }]) {
      expect(await host.call("pages.change", { id: "garden", base: 1, changes: [title("Late")], ...more }, "ben")).toMatchObject({ ok: false, code: "CONFLICT", head: 2 });
    }
    expect(host.store.writes).toHaveLength(before);
    expect(host.store.pages.get("garden")?.value.title).toBe("First");
  });

  it("gives CONFLICT when another writer commits between the read and the write", async () => {
    const store = memoryStore(pageOf("garden", "garden", GARDEN));
    const host = testHost({ store: { ...store, commit: (write) => {
      const page = store.pages.get("garden")!;
      if (page.version === 1) store.pages.set("garden", { ...page, version: 2 });
      return store.commit(write);
    } } });
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [title("Beds")] }, "ana")).toMatchObject({ ok: false, code: "CONFLICT", head: 2 });
    expect(store.pages.get("garden")?.value.title).toBe("Garden");
  });

  it("needs the right to write the workspace of the page", async () => {
    const host = testHost();
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [title("Beds")] }, "cleo")).toMatchObject({ ok: false, code: "FORBIDDEN" });
    expect(host.store.writes).toEqual([]);
  });

  it("refuses a change with a bad form, a result that is no page and a component that the catalog lacks", async () => {
    const host = testHost();
    const change = (...changes: unknown[]) => host.call("pages.change", { id: "garden", base: 1, changes }, "ana");
    expect(await change({ op: "page.remove" })).toMatchObject({ ok: false, code: "INVALID" });
    expect(await change({ op: "binding.remove", key: "own" })).toMatchObject({ ok: false, code: "INVALID" });
    expect(await change({ op: "block.set", key: "own", field: "view", value: "no-such-view" })).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/value/blocks/own/view" }] });
    // An action of a page starts no write
    const action = { id: "drop", label: "Drop", on: { block: "pick", event: "pick" }, command: { call: { type: ["rows", "drop"], value: { workspace: "garden" } } } };
    expect(await change({ op: "action.set", action })).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/value/actions/3/command/call/type" }] });
    expect(host.store.writes).toEqual([]);
  });

  it("makes no version for changes that change nothing", async () => {
    const host = testHost();
    expect(await host.call("pages.change", { id: "garden", base: 1, changes: [title("Garden")] }, "ana")).toEqual({ ok: true, version: 1, updated: FIRST, words: [] });
    expect(host.store.writes).toEqual([]);
  });

  it("takes changes or a decision, and not the two", async () => {
    const host = testHost();
    for (const input of [{}, { changes: [title("a")], decide: { proposal: 1, keep: [] } }, { decide: { proposal: 1, keep: [] }, propose: { note: "n" } }]) {
      await expect(host.call("pages.change", { id: "garden", base: 1, ...input }, "ana")).rejects.toThrow();
    }
  });

  it("gives an error for a bad document of the store, with no content in its message", async () => {
    const store = memoryStore(pageOf("garden", "garden", { ...GARDEN, title: 7 as never }));
    await expect(testHost({ store }).call("pages.read", { id: "garden" }, "ana")).rejects.toThrow("The store gave a bad page: /value/title");
  });
});

describe("the proposals of a page", () => {
  const changes = [title("Beds"), { op: "block.remove", key: "rain" }, { op: "binding.remove", key: "rain" }];

  it("keeps and drops the changes one by one", async () => {
    const host = testHost();
    const proposed = await host.call("pages.change", { id: "garden", base: 1, changes, propose: { note: "Less rain" } }, "ben");
    expect(proposed).toMatchObject({ ok: true, version: 1, proposal: 1 });
    expect(host.store.pages.get("garden")?.version).toBe(1);

    const read = await host.call("pages.read", { id: "garden" }, "ana");
    expect(read.proposals).toEqual([{ number: 1, base: 1, at: NOW, by: "ben", note: "Less rain", words: proposed.words }]);
    expect(read.proposals[0].words).toHaveLength(3);

    const decided = await host.call("pages.change", { id: "garden", base: 1, decide: { proposal: 1, keep: [0] } }, "ana");
    expect(decided).toMatchObject({ ok: true, version: 2, proposal: 1 });
    expect(host.store.pages.get("garden")?.value).toEqual({ ...GARDEN, title: "Beds" });
    expect(host.store.proposalDocs.get("garden-p1")).toMatchObject({ decisions: ["kept", "dropped", "dropped"], decided: { by: "ana", at: NOW, version: 2 } });
    expect((await host.call("pages.read", { id: "garden" }, "ana")).proposals).toEqual([]);

    expect(await host.call("pages.change", { id: "garden", base: 2, decide: { proposal: 1, keep: [0] } }, "ana")).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/decide" }] });
  });

  it("makes no version when it keeps no change, and no page that fails the check", async () => {
    const host = testHost();
    await host.call("pages.change", { id: "garden", base: 1, changes, propose: { note: "" } }, "ben");
    // The binding goes, but its block stays: the result is no page
    expect(await host.call("pages.change", { id: "garden", base: 1, decide: { proposal: 1, keep: [2] } }, "ana")).toMatchObject({ ok: false, code: "INVALID" });
    expect(await host.call("pages.change", { id: "garden", base: 1, decide: { proposal: 1, keep: [9] } }, "ana")).toMatchObject({ ok: false, code: "INVALID" });
    expect(await host.call("pages.change", { id: "garden", base: 1, decide: { proposal: 4, keep: [0] } }, "ana")).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/decide/proposal" }] });
    expect(await host.call("pages.change", { id: "garden", base: 1, decide: { proposal: 1, keep: [] } }, "ana")).toEqual({ ok: true, version: 1, updated: FIRST, words: [], proposal: 1 });
    expect(host.store.proposalDocs.get("garden-p1")).toMatchObject({ decided: { version: null } });
    expect(host.store.versionDocs.size).toBe(1);
  });

  it("gives a new number to each proposal", async () => {
    const host = testHost();
    for (const number of [1, 2]) expect(await host.call("pages.change", { id: "garden", base: 1, changes: [title(`Title ${number}`)], propose: { note: "" } }, "ben")).toMatchObject({ proposal: number });
    expect((await host.call("pages.read", { id: "garden" }, "ben")).proposals.map((proposal: { number: number }) => proposal.number)).toEqual([1, 2]);
  });
});

describe("the life of a page", () => {
  it("has no procedure that makes or removes a page", () => {
    const names = createPagesProcedures().map((procedure) => pathToKey(procedure.path)).filter((name) => name.startsWith("pages."));
    expect(names.sort()).toEqual(["pages.change", "pages.draw", "pages.read"]);
    expect(CHANGE_OPS.filter((op) => /page|workspace/.test(op))).toEqual([]);
  });

  it("makes no page for an absent id, and sets no store key of a page (seeded property)", async () => {
    const keys = fc.constantFrom("workspace", "id", "version", "edition", "format", "updated");
    const extra = fc.dictionary(keys, fc.constantFrom("orchard", "other", 9), { minKeys: 1 });
    const change = fc.oneof(
      fc.string({ minLength: 1, maxLength: 20 }).map(title),
      fc.tuple(fc.string({ minLength: 1, maxLength: 20 }), extra).map(([text, more]) => ({ ...title(text), ...more })),
      fc.tuple(keys, fc.constantFrom("orchard", "other")).map(([key, value]) => ({ op: `${key}.set`, [key]: value, value })),
      extra.map((more) => ({ op: "state.set", key: "workspace", field: { schema: {}, initial: 1 }, ...more })),
    );
    await fc.assert(
      fc.asyncProperty(fc.array(change, { minLength: 1, maxLength: 4 }), fc.constantFrom("garden", "new-page"), fc.boolean(), async (changes, id, propose) => {
        const host = testHost();
        const first = host.store.pages.get("garden")!;
        await host.call("pages.change", { id, base: 1, changes, ...(propose ? { propose: { note: "" } } : {}) }, "ana");
        expect([...host.store.pages.keys()]).toEqual(["garden"]);
        const { value: _value, version, updated: _updated, ...store } = host.store.pages.get("garden")!;
        const { value: _first, version: _one, updated: _at, ...before } = first;
        expect(store).toEqual(before);
        expect([1, 2]).toContain(version);
        if (id === "new-page") expect(host.store.writes).toEqual([]);
      }),
      { seed: seedOf("pages change: store keys"), numRuns: 100 },
    );
  });

  it("gives NOT_FOUND from each procedure of a host with no store", async () => {
    const registry = createRegistry(createPagesModule());
    for (const [key, input] of Object.entries({ read: {}, draw: {}, change: { base: 1, changes: [title("a")] } })) {
      expect(await outputValue(await invokePath(["pages", key], { id: "garden", ...input }, { registry, principal: as("ana") }))).toMatchObject({ ok: false, code: "NOT_FOUND" });
    }
  });
});

describe("pages.draw", () => {
  const draw = (host: ReturnType<typeof testHost>, input: object = {}) => host.call("pages.draw", { id: "garden", ...input }, "ana");
  const count = { id: "count", event: {} };

  it("gives the plan of each block, in the order of the layout, with its rows", async () => {
    const drawn = await draw(testHost());
    expect(drawn.plans.map((plan: { block: string; kind: string }) => [plan.block, plan.kind])).toEqual([["own", "draw"], ["rain", "draw"], ["trees", "missing"], ["pick", "draw"]]);
    expect(drawn.plans[0]).toMatchObject({ view: "table", major: 1, module: { export: "mount" }, data: { rows: [{ from: "row-of-garden" }] } });
    expect(drawn).toMatchObject({ ok: true, id: "garden", version: 1, title: "Garden", state: { count: 0, bed: null }, at: NOW });
  });

  it("puts the output of a call into its state field when it fits the schema", async () => {
    const host = testHost();
    const drawn = await draw(host, { action: count });
    expect(drawn.state).toEqual({ count: 3, bed: null });
    expect(drawn.failures.filter((failure: { action?: string }) => failure.action !== undefined)).toEqual([]);
    expect(host.output.calls).toContain("count:garden");
  });

  it("refuses an output that does not fit the JSON Schema of its field, and keeps the old state", async () => {
    for (const bad of ["secret-7f3a91", -1, 2.5, null, undefined, { rows: ["secret-7f3a91"] }]) {
      const host = testHost();
      host.output.count = bad;
      const drawn = await draw(host, { state: { count: 5 }, action: count });
      expect(drawn.state.count, `the state after ${JSON.stringify(bad)}`).toBe(5);
      const failure = drawn.failures.find((item: { action?: string }) => item.action === "count");
      expect(failure).toMatchObject({ code: "BAD_OUTPUT", problems: [{ pointer: "/state/count" }] });
      expect(drawn.plans.find((plan: { block: string }) => plan.block === "pick").call.failed).toContain("does not fit the schema");
      expect(JSON.stringify(drawn)).not.toContain("secret-7f3a91");
    }
  });

  it("gives an output to the state only when it fits, for each output and each schema (seeded property)", async () => {
    const schemas = { integer: Number.isInteger, string: (v: unknown) => typeof v === "string", boolean: (v: unknown) => typeof v === "boolean", array: Array.isArray } as const;
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...(Object.keys(schemas) as (keyof typeof schemas)[])), fc.oneof(fc.integer(), fc.string(), fc.boolean(), fc.constant(null), fc.array(fc.integer(), { maxLength: 3 }), fc.constant({ a: 1 })), async (type, output) => {
        const value: PageValue = { ...GARDEN, state: { ...GARDEN.state, count: { schema: { type } } } };
        const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)) });
        host.output.count = output;
        const drawn = await draw(host, { action: count });
        if (schemas[type](output)) expect(drawn.state.count).toEqual(output);
        else expect(Object.hasOwn(drawn.state, "count")).toBe(false);
      }),
      { seed: seedOf("pages draw: output check"), numRuns: 100 },
    );
  });

  it("runs a set action with the event, and refuses an unknown action and a state that does not fit", async () => {
    const host = testHost();
    expect((await draw(host, { action: { id: "choose", event: { id: "bed-1" } } })).state.bed).toBe("bed-1");
    expect((await draw(host, { action: { id: "choose", event: { id: 4 } } })).failures).toContainEqual(expect.objectContaining({ action: "choose", code: "REFUSED" }));
    expect((await draw(host, { action: { id: "no-such-action" } })).failures).toContainEqual(expect.objectContaining({ action: "no-such-action", code: "REFUSED" }));
    expect(await draw(host, { state: { count: "many" } })).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/state/count" }] });
    expect(await draw(host, { state: { other: 1 } })).toMatchObject({ ok: false, code: "INVALID", problems: [{ pointer: "/state/other" }] });
  });

  it("reads each binding one time, and no binding of a hidden block", async () => {
    const value: PageValue = {
      ...GARDEN,
      layout: { column: [{ block: "a" }, { block: "b" }, { block: "c" }] },
      blocks: { a: { view: "table", bind: "own" }, b: { view: "table", bind: "own" }, c: { view: "table", bind: "rain", showIf: { state: "bed" } } },
      bindings: { own: rowsOf("garden"), rain: rowsOf("weather") },
      actions: [],
    };
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)) });
    expect((await draw(host)).plans[2]).toEqual({ kind: "hidden", block: "c" });
    expect(host.output.calls).toEqual(["read:garden"]);
    expect((await draw(host, { state: { bed: "bed-1" } })).plans[2]).toMatchObject({ kind: "draw" });
  });

  it("holds the row limit and the time budget of each read", async () => {
    const value: PageValue = { ...GARDEN, layout: { column: [{ block: "a" }, { block: "b" }] }, blocks: { a: { view: "table", bind: "many" }, b: { view: "table", bind: "slow" } }, bindings: { many: { ...rowsOf("garden"), source: { kind: "many", name: "m" } }, slow: { ...rowsOf("garden"), source: { kind: "slow", name: "s" } } }, actions: [] };
    const host = testHost({
      store: memoryStore(pageOf("garden", "garden", value)),
      host: { limits: { maxRows: 4, readBudgetMs: 30 } },
      pages: { sources: { procedure: rowSource, many: { workspaces: () => ["garden"], read: () => ({ rows: Array.from({ length: 9 }, (_, n) => ({ n })) }) }, slow: { workspaces: () => ["garden"], read: () => new Promise(() => undefined) } } },
    });
    const drawn = await draw(host);
    expect(drawn.plans[0]).toMatchObject({ kind: "draw", cut: { shown: 4, total: 9 } });
    expect(drawn.plans[0].data.rows).toHaveLength(4);
    expect(drawn.plans[1]).toMatchObject({ kind: "missing", missing: "the read of the source failed" });
    expect(drawn.failures).toEqual([expect.objectContaining({ binding: "slow", code: "SOURCE" })]);
  });

  it("holds the time budget when the cache gives no answer, for a binding and for an action", async () => {
    const never = () => new Promise<undefined>(() => undefined);
    const value: PageValue = { ...GARDEN, layout: { column: [{ block: "own" }, { block: "pick" }] }, blocks: { own: GARDEN.blocks["own"]!, pick: GARDEN.blocks["pick"]! }, bindings: { own: rowsOf("garden") }, actions: [GARDEN.actions[0]!] };
    for (const cache of [{ get: never, set: () => undefined }, { get: () => undefined, set: never }]) {
      const host = testHost({
        store: memoryStore(pageOf("garden", "garden", value)),
        host: { limits: { readBudgetMs: 30 } },
        pages: { cache, sources: { procedure: { workspaces: () => ["garden"], cached: true, read: () => 3 } } },
      });
      const drawn = await draw(host, { action: count });
      expect(drawn.state.count).toBe(0);
      expect(drawn.failures).toEqual([
        { action: "count", code: "SOURCE", problems: [{ pointer: "/actions/0/command/call", words: "the call failed" }] },
        { binding: "own", code: "SOURCE", problems: [{ pointer: "/bindings/own/source", words: "the read of the source failed" }] },
      ]);
    }
  });

  it("gives the part missing with a table for rows that a component does not draw", async () => {
    const value: PageValue = {
      ...GARDEN,
      layout: { block: "chart" },
      blocks: { chart: { view: "chart.time-series", bind: "one", title: "Rain" } },
      // The chart needs 2 points or more, and the source gives 1
      bindings: { one: { source: { kind: "one", name: "p" }, shape: "time-series", map: { points: { fields: { time: "t", value: "v" } } } } },
      actions: [],
    };
    const read = vi.fn(() => [{ t: "2026-12-01", v: 1 }]);
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)), pages: { sources: { one: { workspaces: () => ["garden"], read } } } });
    expect((await draw(host)).plans).toEqual([expect.objectContaining({ kind: "missing", block: "chart", title: "Rain", fallback: "table", data: { points: [{ time: Date.UTC(2026, 11, 1), value: 1 }] } })]);
  });
});
