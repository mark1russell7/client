/**
 * The contract test of the live queries: the same writes over each of the five transport strategies, with the fault plans
 * of rigor-chaos. Each reader must end with the rows of the query.
 *
 * - `websocket`, `http-stream`, `long-poll` and `poll` go through a real server on 127.0.0.1 and the fault proxy of
 *   rigor-proxy. The proxy applies the plan to the frames from the server to the reader: cuts, delays, repeats and a new order.
 * - `local` is a call in process through a `LocalTransport`. The frame link of rigor-proxy applies the same plan to its messages.
 *
 * A seed of rigor-generators fixes the writes and the plan of each run.
 */

import { afterAll, beforeAll, describe, expect, it } from "vitest";
import fc from "fast-check";
import express from "express";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { faultPlan, faultPlanOf, type Fault, type FaultPlan } from "@mark1russell7/rigor-chaos";
import { seedOf } from "@mark1russell7/rigor-generators";
import { frameLinkOf, startFaultProxy, type FaultRecord } from "@mark1russell7/rigor-proxy";
import { Client, createRegistry, HttpTransport, LocalTransport, ms, ProcedureServer, realClock } from "@procedures/client";
import { HttpServerTransport, WebSocketServerTransport, WebSocketTransport } from "@procedures/client/node";
import { liveQueryProcedures } from "./procedures.js";
import { LIVE_STRATEGIES, longPollStrategy, pollStrategy, readLiveQuery, streamStrategy, type LiveCaller, type LiveStrategy, type LiveStrategyName } from "./reader.js";
import { memoryLiveSource, type LiveSourceWrite, type MemoryLiveSource } from "./source.js";
import type { LiveMessage, LiveSignal } from "./format.js";
import { applyLiveMessage, emptyLiveState, liveRows, liveSince } from "./apply.js";
import { liveOpening } from "./source.js";

const PATH = ["test", "live"];
/** Few ids, so two changes of one id often come close together, and a new order can put an older version last. */
const IDS = ["a", "b", "c"];
/** The runs of each strategy. Each run has its own writes and plan. */
const RUNS = 5;

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The source of the current run. The procedures read it at each call. */
let current: MemoryLiveSource = memoryLiveSource();
const registry = createRegistry();
for (const procedure of liveQueryProcedures({ path: PATH, sourceOf: () => current, beatMs: 100, words: "the test rows" })) registry.register(procedure);

const servers: Server[] = [];
let httpPort = 0;
let wsPort = 0;

async function listen(server: Server): Promise<number> {
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  servers.push(server);
  return (server.address() as AddressInfo).port;
}

beforeAll(async () => {
  const procedures = new ProcedureServer({ registry, autoRegister: true });
  const app = express();
  app.use(express.json());
  const http = createServer(app);
  procedures.addTransport(new HttpServerTransport(procedures, { app, httpServer: http, basePath: "/api" }));
  const ws = createServer();
  procedures.addTransport(new WebSocketServerTransport(procedures, { server: ws, path: "/ws" }));
  await procedures.start();
  httpPort = await listen(http);
  wsPort = await listen(ws);
});

afterAll(async () => {
  for (const server of servers) {
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

/** The point of a fault in frames. */
const frameOf = (fault: Fault): number => ("frame" in fault.at ? fault.at.frame : 0);

/**
 * The plan of a run: faults only in the frames from the server to the reader. The spec draws the delays, the repeats, the
 * new orders and some cuts. Each run also gets a cut in its first two connections at a seeded frame, so each strategy
 * meets a cut.
 */
const planOf = (seed: number): FaultPlan => {
  const drawn = faultPlan(
    {
      connections: 400,
      perConnection: 6,
      kinds: { cut: 1, delay: 1, duplicate: 2, reorder: 4 },
      within: { frame: 40 },
      directions: ["down"],
      ranges: { delayMs: [5, 120], delayForMs: [20, 200], reorderCount: [2, 3], reorderHoldMs: [10, 80], duplicateCopies: [1, 2] },
    },
    seed,
  );
  const cuts: Fault[] = [0, 1].map((connection) => ({ connection, direction: "down", at: { frame: 3 + ((seed + connection) % 6) }, kind: "cut" }));
  const faults = [...drawn.faults, ...cuts].sort((a, b) => a.connection - b.connection || frameOf(a) - frameOf(b));
  return faultPlanOf(faults);
};

/** A queue of messages that a frame link fills. */
class MessageQueue {
  private readonly items: LiveMessage[] = [];
  private wake: (() => void) | undefined;
  private failure: Error | undefined;

  push(message: LiveMessage): void {
    this.items.push(message);
    this.wake?.();
  }

  fail(error: Error): void {
    this.failure ??= error;
    this.wake?.();
  }

  async *drain(signal: LiveSignal): AsyncGenerator<LiveMessage> {
    while (!signal.aborted) {
      const item = this.items.shift();
      if (item !== undefined) {
        yield item;
        continue;
      }
      if (this.failure !== undefined) throw this.failure;
      await new Promise<void>((resolve) => {
        this.wake = resolve;
        signal.addEventListener("abort", () => resolve(), { once: true });
      });
      this.wake = undefined;
    }
  }
}

/** The in-process caller with the faults of a plan: each stream call is one connection of the plan, through a frame link. */
function linkedCaller(inner: LiveCaller, plan: FaultPlan, records: FaultRecord[]): LiveCaller {
  let connection = 0;
  return {
    call: (method, payload, options) => inner.call(method, payload, options),
    stream<TReq, TRes>(method: Parameters<LiveCaller["stream"]>[0], payload: TReq, options?: { readonly signal?: LiveSignal }): AsyncIterable<TRes> {
      const queue = new MessageQueue();
      const link = frameLinkOf({
        plan,
        connection: connection++,
        clock: realClock,
        deliver: { up: () => undefined, down: (frame) => queue.push(JSON.parse(new TextDecoder().decode(frame)) as LiveMessage) },
      });
      const signal = options!.signal!;
      void (async () => {
        try {
          for await (const message of inner.stream<TReq, LiveMessage>(method, payload, options)) {
            if (!link.send("down", new TextEncoder().encode(JSON.stringify(message)))) break;
          }
        } catch {
          // The end of the session aborts the inner stream.
        }
        if (link.close !== undefined) queue.fail(new Error(`The link closed: ${link.close.kind}`));
      })();
      signal.addEventListener("abort", () => {
        records.push(...link.records);
        link.stop();
      });
      // A cut closes the link at a frame. The next send gives false, and the queue fails then.
      const timer = setInterval(() => {
        if (link.close !== undefined) queue.fail(new Error(`The link closed: ${link.close.kind}`));
      }, 10);
      signal.addEventListener("abort", () => clearInterval(timer));
      return queue.drain(signal) as AsyncIterable<TRes>;
    },
  };
}

/** One reader of a run: its strategy, and the end of its transport and its proxy. */
interface Rig {
  readonly strategy: LiveStrategy;
  readonly records: () => readonly FaultRecord[];
  close(): Promise<void>;
}

/** This function gives the reader side of a strategy, with the faults of the plan between the server and the reader. */
async function rigOf(name: LiveStrategyName, plan: FaultPlan): Promise<Rig> {
  if (name === "local") {
    const records: FaultRecord[] = [];
    const caller = linkedCaller(new Client(new LocalTransport({ registry })), plan, records);
    return { strategy: streamStrategy(caller, PATH, "local"), records: () => records, close: async () => undefined };
  }
  const websocket = name === "websocket";
  const proxy = await startFaultProxy({ target: { host: "127.0.0.1", port: websocket ? wsPort : httpPort }, plan, protocol: websocket ? "websocket" : "http" });
  const transport = websocket
    ? new WebSocketTransport({ url: `ws://127.0.0.1:${proxy.port}/ws`, heartbeat: { enabled: false }, reconnect: { enabled: true, initialDelay: ms(20), maxDelay: ms(200) } })
    : new HttpTransport({ baseUrl: `http://127.0.0.1:${proxy.port}/api` });
  const client = new Client(transport);
  const strategy =
    name === "long-poll" ? longPollStrategy(client, PATH, 300) : name === "poll" ? pollStrategy(client, PATH, 10) : streamStrategy(client, PATH, websocket ? "websocket" : "http-stream");
  return {
    strategy,
    records: () => proxy.records,
    close: async () => {
      await transport.close?.();
      await proxy.close();
    },
  };
}

/** This function gives the strategy, and keeps each message that the reader gets from it in `log`. */
function recorded(strategy: LiveStrategy, log: LiveMessage[]): LiveStrategy {
  return {
    name: strategy.name,
    async *open(since, signal) {
      for await (const message of strategy.open(since, signal)) {
        log.push(message);
        yield message;
      }
    },
  };
}

/**
 * This function applies the messages of a run in the reverse order to a new state, then one session from the position of
 * that state. By the apply rule, the order of the messages does not change the result, so the state has the rows of the query.
 * The replay leaves out each reset: in the reverse order, a reset drops the later rows, and a snapshot follows each reset.
 */
function replayReversed(log: readonly LiveMessage[], source: MemoryLiveSource): unknown {
  const state = emptyLiveState();
  for (const message of [...log].reverse()) if (message.type !== "reset") applyLiveMessage(state, message);
  for (const message of liveOpening(source, liveSince(state))) applyLiveMessage(state, message);
  return liveRows(state);
}

/** One write of a run. Only the open rows are in the query. */
const writeArb: fc.Arbitrary<LiveSourceWrite> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ type: fc.constant("set" as const), id: fc.constantFrom(...IDS), values: fc.record({ status: fc.constantFrom("open", "done"), n: fc.nat(99) }) }) },
  { weight: 1, arbitrary: fc.record({ type: fc.constant("delete" as const), id: fc.constantFrom(...IDS) }) },
);

/** This function waits until the reader has the rows of the query, for 15 s at most. */
async function settle(read: () => unknown, want: () => unknown): Promise<void> {
  const until = Date.now() + 15_000;
  while (JSON.stringify(read()) !== JSON.stringify(want()) && Date.now() < until) await sleep(20);
}

describe("the live-query contract over five transport strategies with faults", () => {
  it("names five strategies", () => {
    expect(LIVE_STRATEGIES).toEqual(["local", "websocket", "http-stream", "long-poll", "poll"]);
  });

  for (const name of LIVE_STRATEGIES) {
    it(`${name}: each reader ends with the rows of the query`, async () => {
      const kinds = new Set<string>();
      await fc.assert(
        fc.asyncProperty(fc.array(writeArb, { minLength: 10, maxLength: 40 }), fc.nat(), fc.integer({ min: 2, max: 12 }), async (writes, planSeed, keep) => {
          current = memoryLiveSource({ admits: (values) => values["status"] === "open", keep });
          const rig = await rigOf(name, planOf(planSeed));
          const log: LiveMessage[] = [];
          const reader = readLiveQuery(recorded(rig.strategy, log), { retryMs: 30, idleMs: 1_500 });
          try {
            for (const write of writes) {
              current.write(write);
              await sleep(4);
            }
            await settle(() => reader.rows(), () => current.rows());
            expect(reader.rows()).toEqual(current.rows());
            // The messages that came over the transport give the same rows in the reverse order.
            expect(replayReversed(log, current)).toEqual(current.rows());
          } finally {
            reader.close();
            await rig.close();
            for (const { kind } of rig.records()) kinds.add(kind);
          }
        }),
        { seed: seedOf(`datastore: the live strategy ${name}`), numRuns: RUNS, endOnFailure: true },
      );
      // The readers met a cut, and a repeat or a new order of the messages.
      expect(kinds.has("cut")).toBe(true);
      expect(kinds.has("duplicate") || kinds.has("reorder")).toBe(true);
    }, 120_000);
  }
});
