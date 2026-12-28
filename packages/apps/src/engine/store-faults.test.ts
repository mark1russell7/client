/**
 * The faults of the store of the apps. A fault plan of rigor-chaos holds or cuts the calls of the store adapter, and
 * each test reads the error record that a caller gets over a transport. A fault gives that record in the time budget, with
 * no text of the store, and with the flag that tells if the same call is safe to do again.
 */

import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { faultPlan, faultPlanOf, type Fault, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, createRegistry, PortTransport } from "@procedures/client";
import { ProcedureServer } from "@procedures/client/server";
import { STOCK, titled } from "../../test/apps.js";
import { HEALTH, HOST_PROCEDURES } from "../../test/code-samples.js";
import { captureOfFile, textOfSignals } from "../../test/capture.js";
import { memoryAppStore, MODEL, NOW, testHost } from "../../test/engine.js";
import { faultyAppStore, STORE_SECRET } from "../../test/faulty-store.js";
import { APPS_FAILURE_EVENT, APPS_STORE_SPAN } from "../telemetry.js";
import { createAppsModule } from "./index.js";

/** The time budget of a call of the store in the tests, and a hold that is much longer. */
const BUDGET_MS = 40;
const LONG_MS = 60_000;

const { capture, appSpans } = captureOfFile();
const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** The host behind a message port, with a store that applies the plan. The store has two versions of `stock` and one open proposal. */
async function hostWith(plan: FaultPlan, budgetMs = BUDGET_MS) {
  const store = memoryAppStore();
  const before = testHost({ store });
  await before.call("save", { manifest: STOCK });
  await before.call("save", { manifest: titled("Parts"), rev: 1 });
  await before.call("propose", { name: "stock", base: 2, back: 1 });
  store.writes.length = 0;
  await capture.reset();
  const faulty = faultyAppStore(store, plan);
  const registry = createRegistry(createAppsModule({ store: faulty, storeBudgetMs: budgetMs, workspaces: MODEL, subjectOf: () => ({ user: "ana" }), clock: () => NOW }));
  const server = new ProcedureServer({ registry });
  server.registerFromRegistry();
  await server.start();
  const { port1, port2 } = new MessageChannel();
  const serverSide = new PortTransport(port1, { serve: server });
  const clientSide = new PortTransport(port2);
  cleanups.push(() => server.stop(), () => serverSide.close(), () => clientSide.close(), () => (port1.close(), port2.close()));
  const client = new Client(clientSide);
  return { store, calls: faulty.calls, call: (operation: string, input: object): Promise<any> => client.call({ service: "apps", operation }, { workspace: "garden", ...input }) };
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
  { kind: "cut", code: "STORE_FAILED", words: "failed", type: "TypeError" },
  { kind: "reset", code: "STORE_FAILED", words: "failed", type: "TypeError" },
] as const;

const SAVE = { manifest: titled("Bins"), rev: 2 };

/** The calls of the store, for each kind of procedure. A fault on each one gives an error record. */
const CALLS = [
  { operation: "list", input: {}, store: ["apps"] },
  { operation: "read", input: { name: "stock" }, store: ["app"] },
  { operation: "history", input: { name: "stock" }, store: ["app", "versions", "proposals"] },
  { operation: "save", input: SAVE, store: ["app", "commit"] },
  { operation: "decide", input: { name: "stock", number: 1, head: 2, keep: [0] }, store: ["app", "proposals", "commit"] },
] as const;

describe("the faults of the store of the apps", () => {
  for (const { kind, code, words, type } of KINDS) {
    for (const { operation, input, store } of CALLS) {
      store.forEach((name, index) => {
        it(`gives ${code} for a ${kind} of ${name} in apps.${operation}`, async () => {
          const host = await hostWith(faultPlanOf([fault(index, "up", kind)]));
          const write = name === "commit";
          expect(await errorOf(host.call(operation, input))).toEqual({
            code,
            retryable: !write,
            message: `The store of the apps ${words} (${name})${write ? ". It is not known if the store has the write: read the app again" : ""}`,
          });
          expect(host.calls.slice(0, index + 1)).toEqual(store.slice(0, index + 1));
          expect(host.store.writes).toEqual([]);

          const spans = await appSpans();
          const call = spans.find((span) => span.name === `apps.${operation}`);
          const failed = spans.filter((span) => span.name === APPS_STORE_SPAN && span.attributes["error.type"] !== undefined);
          expect(failed.map((span) => [span.attributes["apps.store.operation"], span.attributes["error.type"], span.parentSpanContext?.spanId])).toEqual([[name, type, call?.spanContext().spanId]]);
          const records = (await capture.logRecords()).filter((record) => record.eventName === APPS_FAILURE_EVENT);
          expect(records.map((record) => [record.attributes["error.type"], record.spanContext?.spanId])).toEqual([[type, failed[0]?.spanContext().spanId], [code, call?.spanContext().spanId]]);
          expect(await textOfSignals(capture)).not.toContain(STORE_SECRET);
        });
      });
    }
  }

  it("gives the answer for a delay in the time budget", async () => {
    const host = await hostWith(faultPlanOf([{ connection: 0, direction: "down", at: { frame: 0 }, kind: "delay", ms: 5, forMs: 5 }]), 5_000);
    expect(await host.call("read", { name: "stock" })).toMatchObject({ ok: true, head: 2 });
  });

  it("gives the answer of a second read after a cut, because a read is retryable", async () => {
    const host = await hostWith(faultPlanOf([fault(0, "up", "cut")]));
    expect(await errorOf(host.call("read", { name: "stock" }))).toMatchObject({ retryable: true });
    expect(await host.call("read", { name: "stock" })).toMatchObject({ ok: true, head: 2 });
  });

  it("makes no second version when the store has the write and its answer is lost", async () => {
    for (const { kind, code } of KINDS) {
      // The connection 1 is the commit, and the fault is on its answer
      const host = await hostWith(faultPlanOf([fault(1, "down", kind)]));
      expect(await errorOf(host.call("save", SAVE))).toMatchObject({ code, retryable: false });
      expect(await host.call("save", SAVE)).toMatchObject({ ok: false, code: "CONFLICT", rev: 3 });
      expect(host.store.versionDocs.size).toBe(3);
    }
  });

  it("puts a time budget on the functions of the host too", async () => {
    const never = (): Promise<never> => new Promise(() => undefined);
    const host = testHost({ storeBudgetMs: BUDGET_MS, workspaces: never });
    await expect(host.call("list", {})).rejects.toMatchObject({ code: "STORE_TIMEOUT", retryable: true, message: expect.stringContaining("(workspaces)") });
    await expect(testHost({ storeBudgetMs: BUDGET_MS, folders: never }).call("read", { name: "stock" })).rejects.toMatchObject({ code: "STORE_TIMEOUT", message: expect.stringContaining("(folders)") });
    const slow = testHost({ storeBudgetMs: BUDGET_MS, facts: never, folders: () => [HEALTH], code: { open: HOST_PROCEDURES, load: never } });
    await expect(slow.call("preview", { manifest: STOCK })).rejects.toMatchObject({ code: "STORE_TIMEOUT", message: expect.stringContaining("(facts)") });
    await expect(slow.call("call", { name: "health", operation: "health.read" })).rejects.toMatchObject({ code: "STORE_TIMEOUT", message: expect.stringContaining("(code)") });
  });

  it("gives an answer or an error record for each plan, and an app that agrees with its versions (seeded property)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 1_000_000 }), async (planSeed) => {
        const plan = faultPlan({ connections: 8, perConnection: 1, kinds: { delay: 1, stall: 1, cut: 2, reset: 2 }, within: { frame: 1 }, ranges: { delayMs: [LONG_MS, LONG_MS], delayForMs: [1, 1], stallMs: [LONG_MS, LONG_MS] } }, planSeed);
        // Each second call of the store has no fault, so a part of the calls gives an answer
        const host = await hostWith({ ...plan, faults: plan.faults.filter(({ connection }) => connection % 2 === planSeed % 2) }, 10);
        for (const [operation, input] of [["read", { name: "stock" }], ["save", SAVE], ["history", { name: "stock" }]] as const) {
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
        // The state after the faults is one state: a new engine reads each version and the head
        const after = testHost({ store: host.store });
        const { head, manifest } = await after.call("read", { name: "stock" });
        expect(manifest.identity.title).toBe(head === 3 ? "Bins" : "Parts");
        expect((await after.call("history", { name: "stock" })).versions).toHaveLength(head);
      }),
      { seed: seedOf("apps: store faults"), numRuns: 40 },
    );
  });
});

describe("the time budget of the store", () => {
  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])("refuses the budget %s at the start of the host", (storeBudgetMs) => {
    expect(() => testHost({ storeBudgetMs })).toThrow(RangeError);
  });
});
