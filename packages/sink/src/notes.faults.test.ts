/**
 * The fault tests of the note writes: `sink.addNote`, `sink.changeNote` and `sink.deleteNote` through
 * `defaultSinkWriteFetch()`. A fault proxy of `rigor-proxy` stands between the client and a stub sink on the loopback, and
 * it applies the plans of `rigor-chaos`.
 *
 * - A drawn plan of each seed puts delays, cuts, resets, split frames and lost frames into the connections. Each call
 *   gives the exact answer of the sink or a typed error. The client sends an add one time, so a failed add gives at most
 *   one note. A change is safe to send again. A delete that lost its answer finds no note at its retry.
 * - A written plan gives each answer of a sick server one time, and each one gives its own code.
 *
 * No assertion reads a time of a run.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { faultPlan, faultPlanOf } from "@mark1russell7/rigor-chaos";
import { startFaultProxy, type FaultProxy } from "@mark1russell7/rigor-proxy";
import { createRegistry, invokePath, outputValue } from "@procedures/client";
import { afterEach, describe, expect, it } from "vitest";
import { SinkAnswerError, SINK_TOO_OLD } from "./api.js";
import { defaultSinkWriteFetch } from "./call.js";
import { createSinkModule } from "./module.js";
import { startFakeSink } from "../test/chart-events.js";

const NOW = 1_764_000_000_000;

const stops: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function gives the three calls through the proxy, with only its port allowed. */
function callsOf(proxy: FaultProxy, timeoutMs: number) {
  const module = createSinkModule({ writeFetch: defaultSinkWriteFetch([`127.0.0.1:${proxy.port}`]), noteHeaders: () => ({ authorization: "Bearer t1" }) });
  const registry = createRegistry(module);
  const baseUrl = `http://127.0.0.1:${proxy.port}`;
  const call = async (name: string, input: object): Promise<unknown> => outputValue(await invokePath(["sink", name], { ...input, baseUrl, timeoutMs }, { registry }), ["sink", name]);
  return {
    add: (text: string) => call("addNote", { timeMs: NOW, text }),
    change: (id: number, text: string) => call("changeNote", { id, text }),
    remove: (id: number) => call("deleteNote", { id }),
  };
}

/** This function gives the error of a call, or `undefined` when the call gives a value. */
const failureOf = (call: Promise<unknown>): Promise<unknown> =>
  call.then(
    () => undefined,
    (error: unknown) => error,
  );

/** This function tells if an error is one of the typed errors of a failed call. */
function isTypedFailure(error: unknown): boolean {
  if (error instanceof SinkAnswerError) return true;
  return error instanceof Error && /^The sink at http:\/\/127\.0\.0\.1:\d+ did not answer: (no answer in \d+ ms|the request failed)\. Is the sink started\?$/.test(error.message);
}

describe.each([1, 2, 3])("the note writes under the drawn faults of the seed %i", (seed) => {
  it("sends each add at most one time, and changes and deletes each note after retries", async () => {
    const sink = await startFakeSink({ token: "t1" });
    stops.push(() => sink.close());
    const plan = faultPlan(
      {
        connections: 40,
        perConnection: 1,
        kinds: { delay: 2, cut: 2, reset: 2, split: 2, drop: 1 },
        within: { frame: 3 },
        ranges: { delayMs: [1, 40], delayForMs: [10, 100], stallMs: [1, 40], splitGapMs: [0, 5], reorderHoldMs: [5, 30] },
      },
      `sink-notes-${seed}`,
    );
    const proxy = await startFaultProxy({ target: { port: sink.port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const { add, change, remove } = callsOf(proxy, 1_500);
    let failures = 0;

    /** This function repeats a call until `isDone` takes its error, or until it has no error. Another error than a typed one stops the test. */
    const repeat = async (send: () => Promise<unknown>, isDone: (error: unknown) => boolean = () => false): Promise<void> => {
      for (let tries = 0; tries < 40; tries += 1) {
        const error = await failureOf(send());
        if (error === undefined || isDone(error)) return;
        if (!isTypedFailure(error)) throw error;
        failures += 1;
      }
      throw new Error("no answer after 40 tries");
    };

    for (let at = 0; at < 12; at += 1) {
      const text = `add ${at}`;
      const held = () => [...sink.notes].filter(([, note]) => note.text === text).map(([id]) => id);
      try {
        const output = await add(text);
        expect([output]).toEqual(held().map((id) => ({ id })));
      } catch (error) {
        if (!isTypedFailure(error)) throw error;
        failures += 1;
      }
      // A failed add can be in the sink or not. It is there at most one time, because the client sends it one time.
      expect(held().length, text).toBeLessThanOrEqual(1);
    }
    const ids = [...sink.notes.keys()];
    for (const id of ids) {
      await repeat(() => change(id, `change ${id}`));
      expect(sink.notes.get(id)?.text).toBe(`change ${id}`);
      // A delete whose answer the network lost did its work, so the retry finds no note.
      await repeat(() => remove(id), (error) => (error as { code?: unknown }).code === "SINK_NOTE_NOT_FOUND");
      expect(sink.notes.has(id)).toBe(false);
    }
    expect(ids.length).toBeGreaterThan(0);
    expect(proxy.records.length).toBeGreaterThan(0);
    expect(failures).toBeGreaterThan(0);
  }, 120_000);
});

describe("the note writes under a written plan of a sick server", () => {
  it("gives the code of each sick answer", async () => {
    let requests = 0;
    const server: Server = createServer((_req, res) => {
      requests += 1;
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ message: "Annotation added", id: 7 }));
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    stops.push(
      () =>
        new Promise<void>((resolve) => {
          server.closeAllConnections();
          server.close(() => resolve());
        }),
    );
    const answer = (connection: number, status: number, body: string) =>
      ({ connection, direction: "up", at: { frame: 0 }, kind: "answer", status, fields: { "content-type": "application/json" }, body }) as const;
    const plan = faultPlanOf([
      answer(0, 503, "busy"),
      answer(1, 200, '{"id": '),
      answer(2, 404, "Not Found"),
      answer(3, 404, "Not Found"),
      answer(4, 404, JSON.stringify({ message: "Annotation not found" })),
      answer(5, 409, JSON.stringify({ message: "the sink has its most notes" })),
      { connection: 6, direction: "up", at: { byte: 0 }, kind: "reset" },
      { connection: 7, direction: "down", at: { frame: 0 }, kind: "stall", ms: 5_000 },
    ]);
    const proxy = await startFaultProxy({ target: { port: (server.address() as AddressInfo).port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const { add, change, remove } = callsOf(proxy, 500);

    expect(await failureOf(remove(7))).toMatchObject({ code: "SINK_NOTE_FAILED", status: 503, write: "deleteNote" });
    expect(await failureOf(add("a"))).toMatchObject({ code: "SINK_NOTE_FAILED", status: 200, message: expect.stringContaining("no id of the note") });
    expect(await failureOf(add("a"))).toMatchObject({ code: SINK_TOO_OLD, needs: "0.5.0" });
    expect(await failureOf(change(7, "b"))).toMatchObject({ code: SINK_TOO_OLD, needs: "0.5.0" });
    expect(await failureOf(change(7, "b"))).toMatchObject({ code: "SINK_NOTE_NOT_FOUND", write: "changeNote" });
    expect(await failureOf(add("a"))).toMatchObject({ code: "SINK_NOTES_FULL", message: expect.stringContaining("its most notes") });
    expect(requests).toBe(0);
    expect(await failureOf(change(7, "b"))).toMatchObject({ message: expect.stringMatching(/did not answer: the request failed/) });
    expect(await failureOf(remove(7))).toMatchObject({ message: expect.stringMatching(/did not answer: no answer in 500 ms/) });
    // The plan has no fault for the next connection, so the add gives its answer.
    expect(await add("a")).toEqual({ id: 7 });
    expect(proxy.records.map((record) => record.kind)).toEqual(["answer", "answer", "answer", "answer", "answer", "answer", "reset", "stall"]);
  }, 60_000);
});
