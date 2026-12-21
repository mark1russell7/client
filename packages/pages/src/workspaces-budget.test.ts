/**
 * The time budget of the function `workspaces` of a host. A host that holds the model past the store budget gives the
 * error `STORE_TIMEOUT`, with a span and a log record, and not a held read. The fake clock of `@mark1russell7/algebra/clock`
 * moves the time, so the test waits for no real timer.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import type { WorkspaceModel } from "@procedures/access/workspaces";
import { GARDEN, memoryStore, MODEL, pageOf, testHost } from "../test/pages.js";
import { PageStoreCallError } from "./page-store.js";
import { PAGES_ATTRIBUTES, PAGES_FAILURE_EVENT, PAGES_SCOPE, PAGES_STORE_SPAN } from "./telemetry.js";

const BUDGET_MS = 5_000;

const capture = captureTelemetry();
let unregister: () => void = () => undefined;

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterEach(async () => {
  await capture.reset();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** A host whose function `workspaces` gives its answer only when the test calls `answer`. */
function stalledHost() {
  const clock = fakeClock();
  let asked = 0;
  let answer: (model: WorkspaceModel) => void = () => undefined;
  const workspaces = (): Promise<WorkspaceModel> => {
    asked += 1;
    return new Promise((resolve) => (answer = resolve));
  };
  const host = testHost({ pages: { workspaces, storeBudgetMs: BUDGET_MS, storeClock: clock } });
  return { host, clock, asked: () => asked, answer: (model: WorkspaceModel) => answer(model) };
}

/** The error of a call that fails, or the answer when it does not fail. */
const settled = (call: Promise<unknown>): Promise<unknown> => call.then((value) => ({ value }), (error: unknown) => error);

describe("the time budget of the function workspaces of a host", () => {
  it("gives STORE_TIMEOUT at the end of the store budget, and not before", async () => {
    const { host, clock, asked } = stalledHost();
    for (const operation of ["pages.read", "pages.draw", "pages.change"]) {
      const input = operation === "pages.change" ? { id: "garden", base: 1, changes: [{ op: "title.set", title: "Beds" }] } : { id: "garden" };
      let done = false;
      const call = settled(host.call(operation, input, "ana")).finally(() => (done = true));
      const before = asked();
      await vi.waitFor(() => expect(asked()).toBe(before + 1));
      await clock.advance(BUDGET_MS - 1);
      expect(done, `${operation} waits for the budget`).toBe(false);
      await clock.advance(1);
      const error = await call;
      expect(error).toBeInstanceOf(PageStoreCallError);
      expect(error).toMatchObject({ code: "STORE_TIMEOUT", operation: "workspaces", retryable: true, message: "The store of the pages gave no answer in its time budget (workspaces)" });
    }
    expect(host.store.writes).toEqual([]);
  });

  it("gives the read when the host answers within the budget", async () => {
    const { host, clock, asked, answer } = stalledHost();
    const call = host.call("pages.read", { id: "garden" }, "ana");
    await vi.waitFor(() => expect(asked()).toBe(1));
    await clock.advance(BUDGET_MS - 1);
    answer(MODEL);
    expect(await call).toMatchObject({ ok: true, head: 1 });
    expect(clock.pending).toBe(0);
  });

  it("records the stalled call in a span of the store, with a log record of the failure", async () => {
    const { host, clock, asked } = stalledHost();
    const call = settled(host.call("pages.read", { id: "garden" }, "ana"));
    await vi.waitFor(() => expect(asked()).toBe(1));
    await clock.advance(BUDGET_MS);
    expect(await call).toMatchObject({ code: "STORE_TIMEOUT" });

    const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === PAGES_SCOPE);
    const read = spans.find((span) => span.name === "pages.read");
    const stores = spans.filter((span) => span.name === PAGES_STORE_SPAN);
    expect(stores.map((span) => [span.attributes[PAGES_ATTRIBUTES.storeOperation], span.attributes[PAGES_ATTRIBUTES.outcome]])).toEqual([
      ["page", "ok"],
      ["workspaces", "error"],
    ]);
    const failed = stores[1]!;
    expect(failed.attributes[PAGES_ATTRIBUTES.errorType]).toBe("STORE_TIMEOUT");
    expect(failed.parentSpanContext?.spanId).toBe(read?.spanContext().spanId);
    expect(read?.status.code).toBe(2);
    const records = (await capture.logRecords()).filter((record) => record.eventName === PAGES_FAILURE_EVENT);
    expect(records.map((record) => [record.attributes[PAGES_ATTRIBUTES.errorType], record.spanContext?.spanId])).toEqual([
      ["STORE_TIMEOUT", failed.spanContext().spanId],
      ["STORE_TIMEOUT", read?.spanContext().spanId],
    ]);
  });
});

describe("the telemetry of the hidden texts", () => {
  it("counts the hidden texts in the span of pages.read, and the span holds no hidden name", async () => {
    const value = { ...GARDEN, title: "Orchard beds", blocks: { ...GARDEN.blocks, own: { ...GARDEN.blocks["own"]!, note: "Rows of the orchard" } } };
    const host = testHost({ store: memoryStore(pageOf("garden", "garden", value)) });
    const read = await host.call("pages.read", { id: "garden" }, "ben");
    expect(read.withheld.filter((part: { pointer?: string }) => part.pointer !== undefined)).toHaveLength(2);
    const span = (await capture.spans()).find((item) => item.instrumentationScope.name === PAGES_SCOPE && item.name === "pages.read");
    expect(span?.attributes["procedures.pages.hidden_texts"]).toBe(2);
    expect(JSON.stringify([span?.attributes, span?.events])).not.toMatch(/orchard/i);
  });
});
