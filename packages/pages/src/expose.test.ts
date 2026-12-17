/**
 * The expose rule on the sources of a draw: a page and a block start no procedure that their caller cannot call. The
 * telemetry tells the count of the refused parts, with no name of a procedure.
 */

import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import fc from "fast-check";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { invokePath, outputValue } from "@procedures/client";
import { as, GARDEN, memoryStore, pageOf, rowSource, rowsOf, testHost } from "../test/pages.js";
import { exposeRefusal, type ExposeRule } from "./expose.js";
import type { PageCache } from "./page-sources.js";
import { PAGES_SCOPE } from "./telemetry.js";

const WORDS = "you cannot call the procedure of this source";
const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  unregister = capture.register();
});
beforeEach(() => capture.reset());
afterAll(async () => {
  unregister();
  await capture.shutdown();
});

/** An expose rule that closes the named procedures. */
const closing =
  (...closed: string[]): ExposeRule =>
  (path) =>
    !closed.includes(path.join("."));

/** This function calls a procedure as `ana` with an expose rule, and gives its output. */
const callWith = async (host: ReturnType<typeof testHost>, key: string, input: unknown, expose?: ExposeRule): Promise<any> =>
  outputValue(await invokePath(key.split("."), input, { registry: host.registry, principal: as("ana"), ...(expose === undefined ? {} : { expose }) }));

const spanOf = async (name: string) => (await capture.spans()).find((span) => span.name === name && span.instrumentationScope.name === PAGES_SCOPE);

describe("the expose rule of a page", () => {
  it("refuses each binding whose procedure the caller cannot call, and the block shows the words", async () => {
    const host = testHost();
    const drawn = await callWith(host, "pages.draw", { id: "garden" }, closing("rows.read"));
    expect(drawn.plans.find((plan: { block: string }) => plan.block === "own")).toEqual({ kind: "missing", block: "own", missing: WORDS, fallback: "none" });
    expect(drawn.failures.map((f: { binding: string; code: string }) => [f.binding, f.code])).toEqual([
      ["own", "REFUSED"],
      ["rain", "REFUSED"],
      ["trees", "REFUSED"],
    ]);
    expect(host.output.calls).toEqual([]);
    expect((await spanOf("pages.draw"))?.attributes["procedures.pages.refused"]).toBe(3);
    // A refusal is not a failure of the host, so it gives no log record
    expect(await capture.logRecords()).toEqual([]);
  });

  it("does not ask the host for the workspaces, and does not read the cache", async () => {
    const cache: PageCache = { get: vi.fn(() => ({ output: { rows: [{ from: "kept" }] } })), set: vi.fn() };
    const workspaces = vi.fn(() => ["garden"]);
    const host = testHost({ pages: { cache, sources: { procedure: { workspaces, cached: true, read: () => ({ rows: [{ from: "read" }] }) } } } });
    const drawn = await callWith(host, "pages.draw", { id: "garden" }, closing("rows.read"));
    expect(JSON.stringify(drawn)).not.toMatch(/"kept"|"read"/);
    expect(cache.get).not.toHaveBeenCalled();
    expect(workspaces).not.toHaveBeenCalled();
    // With an open rule, the same page gives the rows of the cache
    expect(JSON.stringify(await callWith(host, "pages.draw", { id: "garden" }, closing()))).toContain('"kept"');
  });

  it("refuses an action whose procedure the caller cannot call, and the state stays the same", async () => {
    const host = testHost();
    const drawn = await callWith(host, "pages.draw", { id: "garden", action: { id: "count", event: {} } }, closing("rows.count"));
    expect(drawn.state.count).toBe(0);
    expect(drawn.failures).toContainEqual(expect.objectContaining({ action: "count", code: "REFUSED" }));
    expect(host.output.calls).not.toContain("count:garden");
  });

  it("withholds the binding and the action in pages.read", async () => {
    const read = await callWith(testHost(), "pages.read", { id: "garden" }, closing("rows.read", "rows.count"));
    expect(read.page.value.bindings).toEqual({});
    expect(read.withheld).toContainEqual({ binding: "own", words: WORDS });
    expect(read.withheld).toContainEqual({ action: "count", words: WORDS });
  });

  it("changes nothing for a caller with no expose rule", async () => {
    expect(await callWith(testHost(), "pages.draw", { id: "garden" })).toEqual(await callWith(testHost(), "pages.draw", { id: "garden" }, closing()));
  });

  it("gives rows only from the open procedures, for each seeded rule and each state of the cache", async () => {
    const value = { ...GARDEN, layout: { column: [{ block: "a" }, { block: "b" }] }, blocks: { a: { view: "table", bind: "a" }, b: { view: "table", bind: "b" } }, actions: [] };
    const second = { ...rowsOf("weather"), source: { kind: "procedure", name: "rows.count", args: { workspace: "weather" } } };
    await fc.assert(
      fc.asyncProperty(fc.subarray(["rows.read", "rows.count"]), fc.boolean(), async (closed, cached) => {
        const host = testHost({
          store: memoryStore(pageOf("garden", "garden", { ...value, bindings: { a: rowsOf("garden"), b: second } })),
          pages: { sources: { procedure: cached ? { workspaces: rowSource.workspaces, cached, read: () => ({ rows: [{ from: "x" }] }) } : rowSource } },
        });
        host.output.count = { rows: [{ from: "x" }] };
        const drawn = await callWith(host, "pages.draw", { id: "garden" }, closing(...closed));
        const kinds = Object.fromEntries(drawn.plans.map((plan: { block: string; kind: string }) => [plan.block, plan.kind]));
        expect(kinds).toEqual({ a: closed.includes("rows.read") ? "missing" : "draw", b: closed.includes("rows.count") ? "missing" : "draw" });
      }),
      { seed: seedOf("pages: the expose rule of a draw"), numRuns: 50 },
    );
  });
});

describe("the expose rule of components.draw", () => {
  const block = (kind: string) => ({ id: "table", props: {}, binding: { ...rowsOf("garden"), source: { kind, name: "rows.read", args: {} } } });

  it("starts no adapter for a procedure that the caller cannot call", async () => {
    const read = vi.fn(async () => ({ rows: [{ from: "x" }] }));
    const host = testHost({ host: { adapters: { procedure: { read } } } });
    const refused = await callWith(host, "components.draw", block("procedure"), closing("rows.read"));
    expect(refused).toEqual({ ok: false, problems: [{ pointer: "/binding/source/name", words: WORDS }] });
    expect(read).not.toHaveBeenCalled();
    expect(await callWith(host, "components.draw", block("procedure"), closing())).toMatchObject({ ok: true });
    expect(read).toHaveBeenCalledTimes(1);
  });

  it("does not apply to a source of another kind, because its name is not a procedure", () => {
    expect(exposeRefusal({ kind: "memory", name: "rows.read" }, () => false)).toBeUndefined();
  });
});
