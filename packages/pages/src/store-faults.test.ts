/**
 * The faults of the store of the pages. A fault plan of rigor-chaos holds or cuts the calls of the store adapter, and
 * each test reads the error record that a caller gets over a transport. A fault gives that record in the time budget, with
 * no text of the store, and with the flag that tells if the same call is safe to do again.
 */

import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import { context } from "@opentelemetry/api";
import { AsyncLocalStorageContextManager } from "@opentelemetry/context-async-hooks";
import { faultPlan, faultPlanOf, type Fault, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import { captureTelemetry } from "@mark1russell7/rigor-testkit/otel";
import { Client, createRegistry, defineModule, PortTransport, ProcedureServer } from "@procedures/client";
import { faultyStore, STORE_SECRET } from "../test/faulty-store.js";
import { GARDEN, memoryStore, MODEL, PAGE_CATALOG, pageOf, rowProcedures, rowSource, type MemoryStore } from "../test/pages.js";
import { createPagesModule } from "./module.js";
import { PAGES_ATTRIBUTES, PAGES_FAILURE_EVENT, PAGES_SCOPE, PAGES_STORE_SPAN } from "./telemetry.js";

/** The time budget of a call of the store in the tests, and a hold that is much longer. */
const BUDGET_MS = 40;
const LONG_MS = 60_000;

const CHANGE = { id: "garden", base: 1, changes: [{ op: "title.set", title: "Beds" }] };
const PROPOSAL = { ...CHANGE, propose: { note: "a new title" } };

const capture = captureTelemetry();
let unregister: () => void = () => undefined;
const cleanups: (() => unknown)[] = [];

beforeAll(() => {
  context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
  unregister = capture.register();
});
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
  await capture.reset();
});
afterAll(async () => {
  unregister();
  await capture.shutdown();
  context.disable();
});

/** The host behind a message port, with a store that applies the plan. */
async function hostWith(plan: FaultPlan, budgetMs = BUDGET_MS) {
  const store: MemoryStore = memoryStore(pageOf("garden", "garden", GARDEN));
  const faulty = faultyStore(store, plan);
  const registry = createRegistry(
    createPagesModule({ catalog: PAGE_CATALOG, pages: { store: faulty, storeBudgetMs: budgetMs, workspaces: MODEL, subjectOf: () => ({ user: "ana" }), sources: { procedure: rowSource } } }),
    defineModule("rows", rowProcedures({ count: 1, calls: [] })),
  );
  const server = new ProcedureServer({ registry });
  server.registerFromRegistry();
  await server.start();
  const { port1, port2 } = new MessageChannel();
  const serverSide = new PortTransport(port1, { serve: server });
  const clientSide = new PortTransport(port2);
  cleanups.push(() => server.stop(), () => serverSide.close(), () => clientSide.close(), () => (port1.close(), port2.close()));
  const client = new Client(clientSide);
  return { store, calls: faulty.calls, call: (operation: string, input: unknown): Promise<any> => client.call({ service: "pages", operation }, input) };
}

/** The error record of a call that fails: the fields that a caller gets. */
async function errorOf(call: Promise<unknown>): Promise<Record<string, unknown>> {
  try {
    await call;
  } catch (error) {
    const { code, retryable, message } = error as Record<string, unknown>;
    return { code, retryable, message };
  }
  throw new Error("the call gave an answer, and the test expects an error");
}

const fault = (connection: number, direction: Fault["direction"], kind: "cut" | "reset" | "stall" | "delay"): Fault => {
  const at = { frame: 0 };
  if (kind === "delay") return { connection, direction, at, kind, ms: LONG_MS, forMs: LONG_MS };
  return kind === "stall" ? { connection, direction, at, kind, ms: LONG_MS } : { connection, direction, at, kind };
};

const KINDS = [
  { kind: "delay", code: "STORE_TIMEOUT", words: "gave no answer in its time budget", type: "STORE_TIMEOUT" },
  { kind: "stall", code: "STORE_TIMEOUT", words: "gave no answer in its time budget", type: "STORE_TIMEOUT" },
  { kind: "cut", code: "STORE_FAILED", words: "failed", type: "EPIPE" },
  { kind: "reset", code: "STORE_FAILED", words: "failed", type: "ECONNRESET" },
] as const;

/** The calls of the store, for each procedure. A fault on each one gives an error record. */
const CALLS = [
  { operation: "read", input: { id: "garden" }, store: ["page", "proposals"] },
  { operation: "draw", input: { id: "garden" }, store: ["page"] },
  { operation: "change", input: CHANGE, store: ["page", "commit"] },
  { operation: "change", input: PROPOSAL, store: ["page", "proposals", "commit"] },
] as const;

describe("the faults of the store of the pages", () => {
  for (const { kind, code, words, type } of KINDS) {
    for (const { operation, input, store } of CALLS) {
      store.forEach((name, index) => {
        it(`gives ${code} for a ${kind} of ${name} in pages.${operation} (${store.length} calls)`, async () => {
          const host = await hostWith(faultPlanOf([fault(index, "up", kind)]));
          const write = name === "commit";
          expect(await errorOf(host.call(operation, input))).toEqual({
            code,
            retryable: !write,
            message: `The store of the pages ${words} (${name})${write ? ". It is not known if the store has the write: read the page again" : ""}`,
          });
          expect(host.calls).toEqual(store.slice(0, index + 1));
          expect(host.store.writes).toEqual([]);

          const spans = (await capture.spans()).filter((span) => span.instrumentationScope.name === PAGES_SCOPE);
          const call = spans.find((span) => span.name === `pages.${operation}`);
          const failed = spans.filter((span) => span.name === PAGES_STORE_SPAN && span.attributes[PAGES_ATTRIBUTES.outcome] === "error");
          expect(failed.map((span) => [span.attributes[PAGES_ATTRIBUTES.storeOperation], span.attributes[PAGES_ATTRIBUTES.errorType], span.parentSpanContext?.spanId])).toEqual([[name, type, call?.spanContext().spanId]]);
          const records = (await capture.logRecords()).filter((record) => record.eventName === PAGES_FAILURE_EVENT);
          expect(records.map((record) => [record.attributes[PAGES_ATTRIBUTES.errorType], record.spanContext?.spanId])).toEqual([[type, failed[0]?.spanContext().spanId], [code, call?.spanContext().spanId]]);
          const told = [spans.map((span) => [span.attributes, span.events, span.status]), records.map((record) => [record.body, record.attributes])];
          expect(JSON.stringify(told)).not.toContain(STORE_SECRET);
        });
      });
    }
  }

  it("gives the answer for a delay in the time budget", async () => {
    const plan = faultPlanOf([{ connection: 0, direction: "down", at: { frame: 0 }, kind: "delay", ms: 5, forMs: 5 }]);
    const host = await hostWith(plan, 5_000);
    expect(await host.call("read", { id: "garden" })).toMatchObject({ ok: true, head: 1 });
  });

  it("gives the answer of a second read after a cut, because a read is retryable", async () => {
    const host = await hostWith(faultPlanOf([fault(0, "up", "cut")]));
    expect(await errorOf(host.call("read", { id: "garden" }))).toMatchObject({ retryable: true });
    expect(await host.call("read", { id: "garden" })).toMatchObject({ ok: true, head: 1 });
  });

  it("makes no second version when the store has the write and its answer is lost", async () => {
    for (const { kind, code } of KINDS) {
      // The connection 1 is the commit, and the fault is on its answer
      const host = await hostWith(faultPlanOf([fault(1, "down", kind)]));
      expect(await errorOf(host.call("change", CHANGE))).toMatchObject({ code, retryable: false });
      expect(host.store.pages.get("garden")?.version).toBe(2);
      expect(await host.call("change", CHANGE)).toMatchObject({ ok: false, code: "CONFLICT", head: 2 });
      expect(host.store.versionDocs.size).toBe(2);
    }
  });

  it("gives an answer or an error record for each plan, and a page that agrees with its versions (seeded property)", async () => {
    const seed = seedOf("pages: store faults");
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 1_000_000 }), async (planSeed) => {
        const plan = faultPlan({ connections: 6, perConnection: 1, kinds: { delay: 1, stall: 1, cut: 2, reset: 2 }, within: { frame: 1 }, ranges: { delayMs: [LONG_MS, LONG_MS], delayForMs: [1, 1], stallMs: [LONG_MS, LONG_MS] } }, planSeed);
        // Each second call of the store has no fault, so a part of the calls gives an answer
        const host = await hostWith({ ...plan, faults: plan.faults.filter(({ connection }) => connection % 2 === planSeed % 2) }, 10);
        for (const [operation, input] of [["read", { id: "garden" }], ["change", CHANGE], ["draw", { id: "garden" }]] as const) {
          const told = await host.call(operation, input).then(
            (answer) => answer,
            (error: unknown) => {
              const { code, retryable, message } = error as Record<string, unknown>;
              expect(["STORE_TIMEOUT", "STORE_FAILED"]).toContain(code);
              expect(retryable).toBe(!String(message).includes("(commit)"));
              return message;
            },
          );
          expect(JSON.stringify(told)).not.toContain(STORE_SECRET);
        }
        const page = host.store.pages.get("garden");
        expect(host.store.versionDocs.size).toBe(page?.version);
        expect(page?.value.title).toBe(page?.version === 2 ? "Beds" : "Garden");
      }),
      { seed, numRuns: 40 },
    );
  });
});

describe("the time budget of the store", () => {
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("refuses the budget %s at the start of the host", (storeBudgetMs) => {
    const pages = { store: memoryStore(pageOf("garden", "garden", GARDEN)), workspaces: MODEL, storeBudgetMs };
    expect(() => createPagesModule({ catalog: PAGE_CATALOG, pages })).toThrow(RangeError);
  });
});
