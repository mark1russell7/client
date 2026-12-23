/**
 * The fault tests of the silence writes: `sink.addSilence` and `sink.endSilence` through `defaultSinkWriteFetch()`. A
 * fault proxy of `rigor-proxy` stands between the client and a stub sink on the loopback, and it applies the plans of
 * `rigor-chaos`.
 *
 * - A drawn plan of each seed puts delays, cuts, resets, split frames and lost frames into the connections. Each call
 *   gives the exact answer of the sink or a typed error. An add that fails is not sent again by the client: the sink
 *   gets at most one add for each call. An end is safe to send again, so its retries end each silence.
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

const HOUR = 3_600_000;
const NOW = 1_764_000_000_000;
const MATCHERS = [{ label: "alertname", op: "=", value: "shop-errors" }];

const stops: (() => Promise<void>)[] = [];

afterEach(async () => {
  for (const stop of stops.splice(0).reverse()) await stop();
});

/** This function gives the two calls through the proxy, with only its port allowed. */
function callsOf(proxy: FaultProxy, timeoutMs: number) {
  const module = createSinkModule({ writeFetch: defaultSinkWriteFetch([`127.0.0.1:${proxy.port}`]), silenceHeaders: () => ({ authorization: "Bearer t1" }) });
  const registry = createRegistry(module);
  const baseUrl = `http://127.0.0.1:${proxy.port}`;
  const call = async (name: string, input: object): Promise<unknown> => outputValue(await invokePath(["sink", name], { ...input, baseUrl, timeoutMs }, { registry }), ["sink", name]);
  return {
    add: (comment: string) => call("addSilence", { matchers: MATCHERS, endsMs: NOW + HOUR, comment }),
    end: (id: string) => call("endSilence", { id }),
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

describe.each([1, 2, 3])("the silence writes under the drawn faults of the seed %i", (seed) => {
  it("sends each add at most one time, and ends each silence after retries", async () => {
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
      `sink-silences-${seed}`,
    );
    const proxy = await startFaultProxy({ target: { port: sink.port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const { add, end } = callsOf(proxy, 1_500);

    let failures = 0;
    for (let at = 0; at < 12; at += 1) {
      const comment = `add ${at}`;
      try {
        expect(await add(comment)).toEqual([...sink.silences.values()].find((silence) => silence.comment === comment));
      } catch (error) {
        if (!isTypedFailure(error)) throw error;
        failures += 1;
      }
      // A failed add can be in the sink or not. It is there at most one time, because the client sends it one time.
      expect([...sink.silences.values()].filter((silence) => silence.comment === comment).length, comment).toBeLessThanOrEqual(1);
    }
    for (const { id } of [...sink.silences.values()]) {
      let ended = false;
      for (let tries = 0; tries < 40 && !ended; tries += 1) {
        const error = await failureOf(end(id));
        ended = error === undefined;
        if (!ended && !isTypedFailure(error)) throw error;
        if (!ended) failures += 1;
      }
      expect(ended, id).toBe(true);
      expect(sink.silences.get(id)?.endsMs).toBe(NOW);
    }
    expect(sink.silences.size).toBeGreaterThan(0);
    expect(proxy.records.length).toBeGreaterThan(0);
    expect(failures).toBeGreaterThan(0);
  }, 120_000);
});

describe("the silence writes under a written plan of a sick server", () => {
  it("gives the code of each sick answer", async () => {
    let requests = 0;
    const server: Server = createServer((_req, res) => {
      requests += 1;
      res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify({ id: "s1" }));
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
      answer(1, 503, "busy"),
      answer(2, 200, '{"id": '),
      answer(3, 404, "Not Found"),
      answer(4, 409, JSON.stringify({ error: "the sink has no alert rule" })),
      { connection: 5, direction: "up", at: { byte: 0 }, kind: "reset" },
      { connection: 6, direction: "down", at: { frame: 0 }, kind: "stall", ms: 5_000 },
    ]);
    const proxy = await startFaultProxy({ target: { port: (server.address() as AddressInfo).port }, plan, protocol: "http" });
    stops.push(() => proxy.close());
    const { add, end } = callsOf(proxy, 500);

    expect(await failureOf(add("a"))).toMatchObject({ code: "SINK_SILENCE_FAILED", status: 503, retryable: false });
    expect(await failureOf(end("s1"))).toMatchObject({ code: "SINK_SILENCE_FAILED", status: 503, retryable: true });
    expect(await failureOf(end("s1"))).toMatchObject({ code: "SINK_SILENCE_FAILED", status: 200, message: expect.stringContaining("unknown shape") });
    expect(await failureOf(end("s1"))).toMatchObject({ code: SINK_TOO_OLD, needs: "0.6.0" });
    expect(await failureOf(add("a"))).toMatchObject({ code: "SINK_SILENCE_CONFLICT", message: expect.stringContaining("no alert rule") });
    expect(requests).toBe(0);
    expect(await failureOf(end("s1"))).toMatchObject({ message: expect.stringMatching(/did not answer: the request failed/) });
    expect(await failureOf(end("s1"))).toMatchObject({ message: expect.stringMatching(/did not answer: no answer in 500 ms/) });
    // The plan has no fault for the next connection, so the end gives its answer.
    expect(await end("s1")).toEqual({ id: "s1" });
    expect(proxy.records.map((record) => record.kind)).toEqual(["answer", "answer", "answer", "answer", "answer", "reset", "stall"]);
  }, 60_000);
});
