/**
 * The soak tests of the WebSocket transport and of the HTTP transport (roadmap R32). They start
 * only with `SOAK_MINUTES`: the nightly workflow gives each of them 10 minutes.
 *
 * WebSocket: clients send a mix of calls for the whole time: values, streams that the reader
 * stops, aborts, calls of the server to the client, short subscriptions to remote events, and
 * reconnects. Each client also keeps one subscription for the whole time: it resubscribes after
 * each reconnect (`documentation/EVENTS.md`). At the end, each call has an answer, the maps of the
 * two sides are empty, no listener stays on the bus, and the heap did not leak.
 *
 * HTTP: clients send values, streams that the reader stops, aborts, and quiet NDJSON streams with
 * keep-alive lines between their items. At the end, no request is open, no keep-alive timer
 * stays, and the heap did not leak.
 *
 * Node runs the tests with `--expose-gc`, so the heap is measured after a collection.
 *
 * The leak (roadmap O99): the loops start for a warm-up, the first tenth of the time. Then they
 * stop, and the heap is measured at rest. The loops start again until the end, and the heap is
 * measured at rest again. The leak is the growth between the two measures. In the warm-up, each
 * kind of step occurs many times, so its compiled code and its lazy state are in the first measure.
 * Before O99, the gate measured from a cold start: the cost of the first steps counted as growth,
 * and a change that added to that cost turned the gate red with no leak. The record keeps the
 * growth from the cold start (`heapBeforeMb`, `heapAfterMb`).
 *
 * The middle (roadmap O99): the loops also stop at the middle of the time after the warm-up, and
 * the heap is measured at rest (`heapMidMb`). The record gives the growth of each half
 * (`firstHalfMb`, `secondHalfMb`). A leak that grows with the time gives two halves of the same
 * size. A state with a bound gives its growth in the first half, and the second half stays near 0.
 *
 * The second half (roadmap O99): 5 nightly runs on main give its limits. The runs are run
 * 44214941138 (jobs 1 to 3), run 44223778146 and run 44444867016. Their runs had 3 CPU models: two
 * AMD EPYC models and one Intel Xeon model.
 * - The second half of WebSocket stays near 0, from -0.23 to 0.16 MB. Its growth has a bound.
 * - The two halves of HTTP have the same size in each run, from 0.18 to 0.32 MB. The HTTP heap
 *   grows by approximately 3 bytes for each call. No object of a call stays: the growth is in the
 *   engine, in the lists of the compiled code that depends on each shape. It ends after
 *   approximately 200,000 calls, and a soak of 10 minutes sends approximately 180,000. `bench/http-heap-arm.ts`
 *   shows it with three heap snapshots, and `bench/http-heap.test.ts` is the gate of the objects.
 * - The limit of the second half of HTTP stays 0.4 MB. Six nightly runs from 12-19 to 12-28 gave 0.05 to 0.32 MB, and the
 *   rule gives 0.6 MB for them. A soak of 10 minutes stops before the growth ends, so a lower limit has no support.
 *   The nightly run of 350,000 calls has the stricter gate: after 200,000 calls, the heap grows by less than
 *   `TAIL_BYTES_PER_CALL` for each call.
 */

import { describe, it, expect } from "vitest";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { cpus } from "node:os";
import express from "express";
import * as z from "zod";
import { Client } from "./client/client.js";
import { WebSocketTransport } from "./adapters/websocket/client/transport.js";
import { WebSocketServerTransport } from "./adapters/websocket/server/transport.js";
import { HttpTransport } from "./adapters/http/client/transport.js";
import { HttpServerTransport } from "./adapters/http/server/transport.js";
import { createProcedure } from "./procedures/define.js";
import { createRegistry } from "./procedures/module.js";
import { ProcedureServer } from "./server/procedure-server.js";
import { pathToMethod } from "./server/method.js";
import { createEventBus } from "./events/bus.js";
import { ms } from "./duration.js";
import { countingClock } from "../test/counting-clock.js";
import { failureLimit, gateLimit } from "../test/failure-limit.js";

const minutes = Number(process.env["SOAK_MINUTES"] ?? 0);
/**
 * The limits of the soak come from 5 runs of 10 minutes, not from numbers set by feel (roadmap
 * O85). The runs are the matrix of nightly run 41371616323 (2026-11-02, jobs 1 to 5). Each run
 * wrote its values in the line `soak-measure`, and the artifacts soak-measure-1 to -5 keep them.
 * The two limits of the leak come from nightly run 43826835627 (2026-11-16, jobs 1 to 5, roadmap
 * O99). Its runs had 4 CPU models: two Intel Xeon models and two AMD EPYC models.
 *
 * The rule of the maintainer (2026-11-02, roadmap O88), which `gateLimit` applies. The spread is
 * the highest run minus the lowest run. The rule has no factor and no fixed margin.
 * - A limit of growth (the heap, the failures) is the worst run plus the spread, rounded up.
 * - A floor (the calls) is the worst run minus the spread, rounded down to a thousand. The floor
 *   is for 10 minutes: the test scales it with `SOAK_MINUTES`.
 * - The HTTP failures (0 in the 5 runs) use the rule of three and a Poisson limit (`failureLimit`).
 *
 * The checks of an exact count (the maps, the open subscriptions, the timers) and the checks that
 * a value is above 0 do not have a measured limit.
 */
const LIMITS = {
  ws: {
    // The leak in MB, from the warm-up to the end. 1.62 + (1.62 - 1.12) = 2.12, so 2.2 (O99).
    leakMb: gateLimit([1.28, 1.62, 1.49, 1.12, 1.28], "ceiling", 0.1),
    // The growth of the second half in MB. 0.16 + (0.16 + 0.23) = 0.55, so 0.6 (O99).
    secondHalfMb: gateLimit([-0.19, 0.16, -0.21, -0.02, -0.23], "ceiling", 0.1),
    // The calls. 961695 - (1096935 - 961695) = 826455, so 826000 (O85: 641000).
    calls: gateLimit([966_963, 1_096_935, 961_695, 1_092_157, 968_772], "floor", 1000),
    // The failures for each reconnect. 0.937 + (0.937 - 0.922) = 0.952, so 0.96 (O85: 1.5).
    failuresPerReconnect: gateLimit([0.937, 0.927, 0.928, 0.922, 0.936], "ceiling", 0.01),
  },
  http: {
    // The leak in MB, from the warm-up to the end. 0.58 + (0.58 - 0.5) = 0.66, so 0.7 (O99).
    leakMb: gateLimit([0.5, 0.51, 0.53, 0.53, 0.58], "ceiling", 0.1),
    // The growth of the second half in MB. 0.25 + (0.25 - 0.18) = 0.32, so 0.4 (O99). The engine makes this growth.
    secondHalfMb: gateLimit([0.21, 0.2, 0.24, 0.18, 0.25], "ceiling", 0.1),
    // The calls. 175003 - (187858 - 175003) = 162148, so 162000 (O85: 116000).
    calls: gateLimit([177_093, 187_858, 175_583, 187_641, 175_003], "floor", 1000),
    // The sums of the 5 runs: their calls and their failures (0). `failureLimit` gives the limit of
    // the failures of a run from these sums and the calls of the run (roadmap O88, before: 1 for each 1000 calls).
    measured: { calls: 177_093 + 187_858 + 175_583 + 187_641 + 175_003, failures: 0 },
  },
};
/** `SOAK_HEAP_MB` sets the limits of the heap (the leak and the second half), in megabytes, for a run by hand. */
const heapOverride = process.env["SOAK_HEAP_MB"] ? Number(process.env["SOAK_HEAP_MB"]) : undefined;
/** The warm-up is this part of the time of a soak (O99) */
const WARMUP_SHARE = 0.1;
/** This function gives the middle of the time from the end of the warm-up to the end (O99). */
const middleOf = (warmEnd: number, end: number) => warmEnd + (end - warmEnd) / 2;
/** This function gives the growth of each half from three measures at rest, in megabytes (O99). */
const halves = (warm: number, middle: number, last: number) => ({ heapMidMb: middle, firstHalfMb: middle - warm, secondHalfMb: last - middle });
/** The CPU model of the runner, for the record: a limit covers the CPU models of its runs */
const cpu = cpus()[0]?.model.trim() ?? "unknown";
const CLIENTS = 4;
const read = { reads: [], writes: [] };
const sleep = (time: number) => new Promise((resolve) => setTimeout(resolve, time));

function heapMb(): number {
  (globalThis as { gc?: () => void }).gc?.();
  return process.memoryUsage().heapUsed / 1024 / 1024;
}

function registry() {
  return createRegistry({
    name: "soak",
    procedures: [
      createProcedure()
        .path(["soak", "echo"])
        .input(z.object({ n: z.number() }))
        .output(z.number())
        .meta({ effects: read })
        .handler(async (input) => input.n)
        .build(),
      createProcedure()
        .path(["soak", "count"])
        .input(z.object({ to: z.number() }))
        .output(z.number())
        .meta({ effects: read })
        .handler(async function* (input: { to: number }) {
          for (let n = 1; n <= input.to; n++) yield n;
        } as never)
        .build(),
      createProcedure()
        .path(["soak", "slow"])
        .input(z.object({}))
        .output(z.string())
        .meta({ effects: read })
        .handler(async (_input, ctx) => {
          await new Promise<void>((resolve) => {
            const timer = setTimeout(resolve, 200);
            ctx.signal?.addEventListener("abort", () => {
              clearTimeout(timer);
              resolve();
            }, { once: true });
          });
          return "done";
        })
        .build(),
      // A quiet stream: a pause before each item after the first. An abort ends the pause.
      createProcedure()
        .path(["soak", "quiet"])
        .input(z.object({ items: z.number(), gap: z.number() }))
        .output(z.number())
        .meta({ effects: read })
        .handler(async function* (input: { items: number; gap: number }, ctx: { signal?: AbortSignal }) {
          for (let n = 1; n <= input.items; n++) {
            if (n > 1) await pause(input.gap, ctx.signal);
            if (ctx.signal?.aborted) return;
            yield n;
          }
        } as never)
        .build(),
    ],
  });
}

/** This function waits `time` milliseconds, or until the signal aborts. */
function pause(time: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise<void>((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, time);
    signal?.addEventListener("abort", done, { once: true });
  });
}

describe.runIf(minutes > 0)("the WebSocket transport under load (R32)", () => {
  it(`keeps its maps empty and its heap flat for ${minutes} minutes`, async () => {
    // The remote events (EVENTS.md): each client keeps one subscription for the whole time, and
    // makes short ones in its loop
    const bus = createEventBus();
    const host = new ProcedureServer({ registry: registry(), autoRegister: true, events: { bus, topics: ["soak.*"] } });
    const http = createServer();
    const wsServer = new WebSocketServerTransport(host, { server: http, path: "/ws" });
    host.addTransport(wsServer);
    await host.start();
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
    const port = (http.address() as AddressInfo).port;

    // Each client also serves soak.* to the server: the server calls back over the connection
    const clientServer = new ProcedureServer({ registry: registry(), autoRegister: true });
    const transports = Array.from(
      { length: CLIENTS },
      () => new WebSocketTransport({ url: `ws://127.0.0.1:${port}/ws`, serve: clientServer, reconnect: { enabled: true } }),
    );
    const clients = transports.map((transport) => new Client({ transport, throwOnError: true }));
    const end = Date.now() + minutes * 60_000;
    const counts = { calls: 0, failures: 0, reconnects: 0 };

    const until = async (check: () => boolean, limit = 10_000) => {
      const stop = Date.now() + limit;
      while (!check() && Date.now() < stop) await sleep(10);
      return check();
    };
    await until(() => transports.every((transport) => transport.isConnected()));

    // The long subscriptions: they resubscribe after each reconnect
    const ticks = transports.map(() => 0);
    const confirmations = transports.map(() => 0);
    const reconnectsOf = transports.map(() => 0);
    const subscriptions = transports.map((transport, index) =>
      transport.subscribe("soak.ticks", () => void ticks[index]!++, { onSubscribed: () => void confirmations[index]!++ }),
    );
    await Promise.all(subscriptions.map((subscription) => subscription.ready));
    let tick = 0;
    const ticker = setInterval(() => host.publish("soak.ticks", ++tick), 20);
    await sleep(500);
    const heapBefore = heapMb();
    const warmEnd = Date.now() + minutes * 60_000 * WARMUP_SHARE;

    // The step of each client goes on after the rest of the warm-up
    const steps = clients.map(() => 0);
    const loop = async (index: number, stopAt: number) => {
      const client = clients[index]!;
      const transport = transports[index]!;
      while (Date.now() < stopAt) {
        const step = ++steps[index]!;
        try {
          if (step % 500 === 0) {
            // A reconnect: the connection drops, and the client opens a new one
            counts.reconnects++;
            reconnectsOf[index]!++;
            (transport as unknown as { ws?: { close(): void } }).ws?.close();
            await until(() => transport.isConnected());
          } else if (step % 17 === 0) {
            // A short subscription: the confirmation, one event, the unsubscribe
            const topic = `soak.echo.${index}`;
            let got = false;
            const subscription = transport.subscribe(topic, (data) => void (got = got || data === step));
            try {
              await subscription.ready;
              host.publish(topic, step);
              if (!(await until(() => got, 5000))) throw new Error("the event of a short subscription did not come");
            } finally {
              subscription();
            }
          } else if (step % 7 === 0) {
            for await (const item of client.stream<unknown, number>(pathToMethod(["soak", "count"]), { to: 1000 })) {
              if (item === 3) break;
            }
          } else if (step % 11 === 0) {
            const controller = new AbortController();
            const call = client.call(pathToMethod(["soak", "slow"]), {}, { signal: controller.signal });
            setTimeout(() => controller.abort(), 5);
            await call.catch(() => undefined);
          } else if (step % 13 === 0) {
            // A call of the server to the client over one connection (roadmap R24)
            const ids = [...(wsServer as unknown as { channels: Map<string, unknown> }).channels.keys()];
            const id = ids[index % Math.max(1, ids.length)];
            if (id) expect(await wsServer.callClient(id, ["soak", "echo"], { n: step })).toBe(step);
          } else {
            expect(await client.call(pathToMethod(["soak", "echo"]), { n: step })).toBe(step);
          }
          counts.calls++;
        } catch {
          // A call that a reconnect cut fails: count it, and go on
          counts.failures++;
        }
      }
    };
    // A rest: the loops stopped, the ticks and the long subscriptions go on. The last step of a loop
    // can be a short subscription. Its unsubscribe sends a cancel, and the server closes the
    // subscription when the cancel arrives. Thus the rest waits for the cancels in flight (O84). A
    // subscription that stays open keeps the count above the number of clients.
    const rest = async () => {
      await until(() => host.publisher!.subscriptions === transports.length, 5000);
      await sleep(1000);
      return heapMb();
    };
    await Promise.all(clients.map((_, index) => loop(index, warmEnd)));
    const heapWarm = await rest();
    await Promise.all(clients.map((_, index) => loop(index, middleOf(warmEnd, end))));
    const heapMid = await rest();
    await Promise.all(clients.map((_, index) => loop(index, end)));
    const heapEnd = await rest();

    clearInterval(ticker);
    await until(() => host.publisher!.subscriptions === transports.length, 5000);
    // The long subscriptions end: their calls leave the maps of the two sides
    const publisherBefore = host.publisher!.subscriptions;
    for (const subscription of subscriptions) subscription();
    await sleep(1000);
    const heapAfter = heapMb();
    const events = { ticks, confirmations, reconnectsOf, publisherBefore, publisherAfter: host.publisher!.subscriptions, channels: bus.channels() };
    const pending = transports.map((transport) => (transport as unknown as { pendingRequests: Map<string, unknown> }).pendingRequests.size);
    const channels = (wsServer as unknown as {
      channels: Map<string, { incoming: { size: number; credits: Map<string, unknown> }; outgoing: { size: number } }>;
    }).channels;
    const serverMaps = [...channels.values()].map((channel) => channel.incoming.size + channel.incoming.credits.size + channel.outgoing.size);
    // One line that the nightly keeps in its artifact soak-measure-<run> (O85)
    const heap = {
      heapBeforeMb: heapBefore,
      heapWarmMb: heapWarm,
      heapEndMb: heapEnd,
      heapAfterMb: heapAfter,
      leakMb: heapEnd - heapWarm,
      ...halves(heapWarm, heapMid, heapEnd),
    };
    console.log(`soak-measure ws ${JSON.stringify({ ...counts, ...heap, cpu, pending, serverMaps, events })}`);

    for (const transport of transports) await transport.close();
    await host.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));

    expect(counts.calls).toBeGreaterThanOrEqual((LIMITS.ws.calls * minutes) / 10);
    // Only a call that a reconnect cut can fail
    expect(counts.failures).toBeLessThanOrEqual(counts.reconnects * LIMITS.ws.failuresPerReconnect);
    expect(pending).toEqual(transports.map(() => 0));
    expect(serverMaps.every((size) => size === 0)).toBe(true);
    expect(host.callsInFlight).toBe(0);
    expect(heap.leakMb).toBeLessThan(heapOverride ?? LIMITS.ws.leakMb);
    // A leak that grows with the time gives a second half near the first half (O99)
    expect(heap.secondHalfMb).toBeLessThan(heapOverride ?? LIMITS.ws.secondHalfMb);
    // Each long subscription got events, and it resubscribed after each reconnect of its client
    for (let index = 0; index < transports.length; index++) {
      expect(ticks[index]).toBeGreaterThan(0);
      expect(confirmations[index]).toBeGreaterThanOrEqual(reconnectsOf[index]! + 1);
    }
    // The open subscriptions are only the long ones, and no listener stays after the unsubscribe
    expect(events.publisherBefore).toBe(transports.length);
    expect(events.publisherAfter).toBe(0);
    expect(events.channels).toEqual([]);
  }, (minutes + 2) * 60_000);
});

describe.runIf(minutes > 0)("the HTTP transport under load (R32)", () => {
  it(`keeps no open request and no keep-alive timer, and its heap flat, for ${minutes} minutes`, async () => {
    const host = new ProcedureServer({ registry: registry(), autoRegister: true });
    const app = express();
    const http = createServer(app);
    // A short keep-alive time: each quiet stream gets keep-alive lines between its items
    const timers = countingClock();
    const transport = new HttpServerTransport(host, { app, httpServer: http, keepAlive: ms(20), clock: timers });
    host.addTransport(transport);
    await host.start();
    await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
    const baseUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`;
    const clients = Array.from({ length: CLIENTS }, () => new Client({ transport: new HttpTransport({ baseUrl }), throwOnError: true }));
    const end = Date.now() + minutes * 60_000;
    const counts = { calls: 0, failures: 0, quietItems: 0 };
    await sleep(500);
    const heapBefore = heapMb();
    const warmEnd = Date.now() + minutes * 60_000 * WARMUP_SHARE;

    // The step of each client goes on after the rest of the warm-up
    const steps = clients.map(() => 0);
    const loop = async (index: number, stopAt: number) => {
      const client = clients[index]!;
      while (Date.now() < stopAt) {
        const step = ++steps[index]!;
        try {
          if (step % 7 === 0) {
            for await (const item of client.stream<unknown, number>(pathToMethod(["soak", "count"]), { to: 1000 })) {
              if (item === 3) break;
            }
          } else if (step % 11 === 0) {
            const controller = new AbortController();
            const call = client.call(pathToMethod(["soak", "slow"]), {}, { signal: controller.signal });
            setTimeout(() => controller.abort(), 5);
            await call.catch(() => undefined);
          } else if (step % 13 === 0) {
            // A quiet stream to its end: the keep-alive lines between the items give no item
            const items: number[] = [];
            for await (const item of client.stream<unknown, number>(pathToMethod(["soak", "quiet"]), { items: 3, gap: 50 })) items.push(item);
            expect(items).toEqual([1, 2, 3]);
            counts.quietItems += items.length;
          } else if (step % 17 === 0) {
            // A quiet stream that the reader stops while the server is quiet
            for await (const _item of client.stream<unknown, number>(pathToMethod(["soak", "quiet"]), { items: 3, gap: 50 })) break;
          } else {
            expect(await client.call(pathToMethod(["soak", "echo"]), { n: step })).toBe(step);
          }
          counts.calls++;
        } catch {
          counts.failures++;
        }
        // A pace that leaves the ports of the closed connections time to come back
        await sleep(5);
      }
    };
    // A rest: the loops stopped, and each request ended
    const rest = async () => {
      await sleep(1000);
      return heapMb();
    };
    await Promise.all(clients.map((_, index) => loop(index, warmEnd)));
    const heapWarm = await rest();
    await Promise.all(clients.map((_, index) => loop(index, middleOf(warmEnd, end))));
    const heapMid = await rest();
    await Promise.all(clients.map((_, index) => loop(index, end)));
    const heapAfter = await rest();
    // The requests in progress of the procedure handler of the transport (CLI-3 moved them there)
    const openRequests = transport.inFlight();
    const heap = {
      heapBeforeMb: heapBefore,
      heapWarmMb: heapWarm,
      heapAfterMb: heapAfter,
      leakMb: heapAfter - heapWarm,
      ...halves(heapWarm, heapMid, heapAfter),
    };
    const report = { ...counts, ...heap, cpu, openRequests, timersLive: timers.live, timersStarted: timers.started, callsInFlight: host.callsInFlight };
    console.log(`soak-measure http ${JSON.stringify(report)}`);

    await host.stop();
    http.closeAllConnections();
    await new Promise<void>((resolve) => http.close(() => resolve()));

    expect(counts.calls).toBeGreaterThanOrEqual((LIMITS.http.calls * minutes) / 10);
    // HTTP has no reconnect: a failure is a fault, but a rare closed keep-alive connection. The 5
    // runs of O85 had 0 failures. N is the calls of this run, its successes and its failures. For
    // N = 175000, p * N = 0.6 and the limit is 3 (roadmap O88).
    expect(counts.failures).toBeLessThanOrEqual(failureLimit(LIMITS.http.measured, counts.calls + counts.failures));
    expect(counts.quietItems).toBeGreaterThan(0);
    expect(report.openRequests).toBe(0);
    expect(report.timersLive).toBe(0);
    expect(report.timersStarted).toBeGreaterThan(0);
    expect(report.callsInFlight).toBe(0);
    expect(heap.leakMb).toBeLessThan(heapOverride ?? LIMITS.http.leakMb);
    // The second half holds the growth of the engine at its rate in the 5 runs (O99, O114)
    expect(heap.secondHalfMb).toBeLessThan(heapOverride ?? LIMITS.http.secondHalfMb);
  }, (minutes + 2) * 60_000);
});
