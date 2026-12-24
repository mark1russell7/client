/**
 * The faults of the store of the comments. A fault plan of rigor-chaos holds or cuts the calls of the store, and each
 * test reads the error record that a caller gets over a transport. A fault gives that record in the time budget, with no
 * text of the store, and with the flag that tells if the same call is safe to do again.
 */

import { afterEach, describe, expect, it } from "vitest";
import fc from "fast-check";
import { fakeClock } from "@mark1russell7/algebra/clock";
import { faultPlan, faultPlanOf, type Fault, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import { Client, createRegistry, PortTransport, ProcedureServer } from "@procedures/client";
import { BEDS, commentDoc, memoryStore, MODEL, pageApp } from "../test/comments.js";
import { faultyStore, STORE_SECRET } from "../test/faulty-store.js";
import { createCommentsModule } from "./module.js";
import { CommentsHostError, hostCaller } from "./store.js";

/** The time budget of a call of the store in the tests, and a hold that is much longer. */
const BUDGET_MS = 40;
const LONG_MS = 60_000;

const cleanups: (() => unknown)[] = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

/** The host behind a message port, with a store that applies the plan. The caller is `ana`. */
async function hostWith(plan: FaultPlan, hostBudgetMs = BUDGET_MS) {
  const store = memoryStore(commentDoc("c0"));
  const faulty = faultyStore(store, plan);
  const registry = createRegistry(createCommentsModule({ store: faulty, target: pageApp, workspaces: MODEL, subjectOf: () => ({ user: "ana" }), hostBudgetMs }));
  const server = new ProcedureServer({ registry });
  server.registerFromRegistry();
  await server.start();
  const { port1, port2 } = new MessageChannel();
  const serverSide = new PortTransport(port1, { serve: server });
  const clientSide = new PortTransport(port2);
  cleanups.push(() => server.stop(), () => serverSide.close(), () => clientSide.close(), () => (port1.close(), port2.close()));
  const client = new Client(clientSide);
  return { store, calls: faulty.calls, call: (operation: string, input: unknown): Promise<any> => client.call({ service: "comments", operation }, input) };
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
  { kind: "delay", code: "HOST_TIMEOUT", words: "gave no answer in its time budget" },
  { kind: "stall", code: "HOST_TIMEOUT", words: "gave no answer in its time budget" },
  { kind: "cut", code: "HOST_FAILED", words: "failed" },
  { kind: "reset", code: "HOST_FAILED", words: "failed" },
] as const;

const SEND = { target: BEDS, thread: "c0", text: "Hello", sendId: "send-0001" };

/** The calls of the store, for each procedure. A fault on each one gives an error record. */
const CALLS = [
  { operation: "list", input: { target: BEDS }, store: ["comments", "marks"] },
  { operation: "add", input: SEND, store: ["comments", "commit"] },
  { operation: "edit", input: { target: BEDS, id: "c0", text: "Two", base: 1 }, store: ["comment", "commit"] },
  { operation: "resolve", input: { target: BEDS, thread: "c0", resolved: true }, store: ["comment", "commit"] },
  { operation: "react", input: { target: BEDS, id: "c0", reaction: "+1", on: true }, store: ["comment", "commit"] },
  { operation: "markRead", input: { target: BEDS, threads: [{ thread: "c0", last: "c0", count: 1 }] }, store: ["comments", "marks", "commit"] },
] as const;

describe("the faults of the store of the comments", () => {
  for (const { kind, code, words } of KINDS) {
    for (const { operation, input, store } of CALLS) {
      store.forEach((name, index) => {
        it(`gives ${code} for a ${kind} of ${name} in comments.${operation}`, async () => {
          const host = await hostWith(faultPlanOf([fault(index, "up", kind)]));
          const write = name === "commit";
          expect(await errorOf(host.call(operation, input))).toEqual({
            code,
            retryable: !write,
            message: `The host of the comments ${words} (${name})${write ? ". It is not known if the store has the write: read the comments again" : ""}`,
          });
          expect(host.calls[index]).toBe(name);
          expect(host.store.writes).toEqual([]);
        });
      });
    }
  }

  it("adds one comment when the store has the write, its answer is lost, and the caller sends again", async () => {
    for (const { kind, code } of KINDS) {
      // The connection 1 is the commit, and the fault is on its answer
      const host = await hostWith(faultPlanOf([fault(1, "down", kind)]));
      expect(await errorOf(host.call("add", SEND))).toMatchObject({ code, retryable: false });
      expect(await host.call("add", SEND)).toMatchObject({ ok: true, repeated: true, comment: { text: "Hello" } });
      expect(host.store.docs.size).toBe(2);
    }
  });

  it("gives an answer or an error record for each plan, and each text one time in the store (seeded property)", async () => {
    await fc.assert(
      fc.asyncProperty(fc.integer({ min: 0, max: 1_000_000 }), async (planSeed) => {
        const plan = faultPlan({ connections: 8, perConnection: 1, kinds: { delay: 1, stall: 1, cut: 2, reset: 2 }, within: { frame: 1 }, ranges: { delayMs: [LONG_MS, LONG_MS], delayForMs: [1, 1], stallMs: [LONG_MS, LONG_MS] } }, planSeed);
        const host = await hostWith({ ...plan, faults: plan.faults.filter(({ connection }) => connection % 2 === planSeed % 2) }, 10);
        // A caller sends the same comment until it gets an answer
        let answer: any;
        for (let attempt = 0; attempt < 10 && answer === undefined; attempt++) {
          answer = await host.call("add", SEND).catch((error: Record<string, unknown>) => {
            expect(["HOST_TIMEOUT", "HOST_FAILED"]).toContain(error["code"]);
            expect(error["retryable"]).toBe(!String(error["message"]).includes("(commit)"));
            expect(String(error["message"])).not.toContain(STORE_SECRET);
          });
        }
        expect(answer).toMatchObject({ ok: true });
        expect([...host.store.docs.values()].map(({ text }) => text).sort()).toEqual(["Hello", "The text of c0"]);
      }),
      { seed: seedOf("comments: store faults"), numRuns: 30 },
    );
  });
});

describe("the time budget of a call of the host", () => {
  it("ends at the budget, and not before it", async () => {
    const clock = fakeClock();
    const call = hostCaller(5_000, clock)("target", () => new Promise<never>(() => undefined));
    let ended: unknown;
    void call.catch((error: unknown) => (ended = error));
    await clock.advance(4_999);
    expect(ended).toBeUndefined();
    await clock.advance(1);
    await expect(call).rejects.toMatchObject({ name: "CommentsHostError", code: "HOST_TIMEOUT", operation: "target", retryable: true });
  });

  it("keeps the first error for the code of the host only", async () => {
    const cause = new Error(STORE_SECRET);
    const error = await hostCaller(BUDGET_MS)("comments", () => Promise.reject(cause)).catch((thrown: unknown) => thrown);
    expect(error).toBeInstanceOf(CommentsHostError);
    expect((error as Error).cause).toBe(cause);
    expect((error as Error).message).not.toContain(STORE_SECRET);
  });
});
