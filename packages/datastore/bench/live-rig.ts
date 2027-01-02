/**
 * The two halves of a child of the live bench: the server of a source, and the readers of the open queries. The server and
 * the readers are in two processes, so the CPU time and the memory of the server do not hold the work of the readers.
 */

import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { Client, createRegistry, HttpTransport, LocalTransport, ProcedureServer, type ProcedureRegistry } from "@procedures/client";
import { HttpServerTransport, WebSocketServerTransport, WebSocketTransport } from "@procedures/client/node";
import express from "express";
import { liveSince } from "../src/contract/live/apply.js";
import { liveQueryProcedures } from "../src/contract/live/procedures.js";
import { longPollStrategy, pollStrategy, readLiveQuery, streamStrategy, type LiveStrategy, type LiveStrategyName } from "../src/contract/live/reader.js";
import type { LiveMessage } from "../src/contract/live/format.js";
import type { LiveSource } from "../src/contract/live/source.js";
import { POLL_MS } from "./live-cases.js";

const PATH = ["bench", "live"];

/** The time of the computer in milliseconds. Two processes of one computer read the same clock. */
export const machineMs = (): number => Number(process.hrtime.bigint()) / 1e6;

/** This function gives the registry with the two procedures of the query. */
export function registryOf(source: LiveSource): ProcedureRegistry {
  const registry = createRegistry();
  for (const procedure of liveQueryProcedures({ path: PATH, sourceOf: () => source, words: "the rows of the bench" })) registry.register(procedure);
  return registry;
}

/** This function starts the server of a strategy on 127.0.0.1, and gives its port and its end. */
export async function serve(strategy: LiveStrategyName, registry: ProcedureRegistry): Promise<{ readonly port: number; readonly close: () => void }> {
  const procedures = new ProcedureServer({ registry, autoRegister: true });
  let server: Server;
  if (strategy === "websocket") {
    server = createServer();
    procedures.addTransport(new WebSocketServerTransport(procedures, { server, path: "/ws" }));
  } else {
    const app = express();
    app.use(express.json());
    server = createServer(app);
    procedures.addTransport(new HttpServerTransport(procedures, { app, httpServer: server, basePath: "/api" }));
  }
  await procedures.start();
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
  return {
    port: (server.address() as AddressInfo).port,
    close: () => {
      server.closeAllConnections();
      server.close();
    },
  };
}

/** Where a reader finds the query: the registry of its own process, or the port of a server. */
export type Target = { readonly registry: ProcedureRegistry } | { readonly port: number };

/** This function gives the reader side of a strategy. Each call makes a client of its own, as each page has one. */
function strategyOf(name: LiveStrategyName, target: Target): LiveStrategy {
  if ("registry" in target) return streamStrategy(new Client(new LocalTransport({ registry: target.registry })), PATH, "local");
  if (name === "websocket") return streamStrategy(new Client(new WebSocketTransport({ url: `ws://127.0.0.1:${target.port}/ws`, heartbeat: { enabled: false } })), PATH, "websocket");
  const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${target.port}/api` }));
  if (name === "long-poll") return longPollStrategy(client, PATH);
  if (name === "poll") return pollStrategy(client, PATH, POLL_MS);
  return streamStrategy(client, PATH, "http-stream");
}

/** One message that is late, and the message after it. */
interface Late {
  readonly result: IteratorResult<LiveMessage>;
  readonly next?: Promise<Late>;
}

/**
 * This function makes each message of a strategy later by `ms`. It is the flip test of the gate. The delays of two messages
 * run at the same time, as on a slow network. One delay after the other adds up when a write comes before the end of the
 * last delay, and then the last writes do not get to a query in the time of the run.
 */
export function slowed(strategy: LiveStrategy, ms: number): LiveStrategy {
  return {
    name: strategy.name,
    async *open(...from) {
      const messages = strategy.open(...from)[Symbol.asyncIterator]();
      const read = async (): Promise<Late> => {
        const result = await messages.next();
        const next = result.done === true ? undefined : read();
        // The reader gets the error of the next message when it asks for that message
        next?.catch(() => undefined);
        await new Promise((resolve) => setTimeout(resolve, ms));
        return next === undefined ? { result } : { result, next };
      };
      for (let late: Promise<Late> | undefined = read(); late !== undefined; ) {
        const { result, next }: Late = await late;
        if (result.done !== true) yield result.value;
        late = next;
      }
    },
  };
}

/** The open queries of a run. */
export interface OpenQueries {
  /** This promise resolves when each query has its first rows. */
  readonly ready: Promise<unknown>;
  /** The count of the sessions of all queries. A query with no cut opens one session. */
  sessions(): number;
  /**
   * This function gives the delay of each write in milliseconds: from the write to the last query that shows it. A query
   * shows a write at the first change of its rows at or after the position of the write. A write that a query does not
   * show has no delay, and the answer is `null` for it.
   */
  delays(writtenAt: readonly number[]): (number | null)[];
}

/** This function opens `count` queries of a strategy. The position of the first write is 1. */
export function openQueries(name: LiveStrategyName, target: Target, count: number, slowMs = 0): OpenQueries {
  const queries = Array.from({ length: count }, () => {
    const seen: { readonly position: number; readonly at: number }[] = [];
    const strategy = strategyOf(name, target);
    const reader = readLiveQuery(slowMs > 0 ? slowed(strategy, slowMs) : strategy, { onChange: () => void seen.push({ position: liveSince(reader.state) ?? 0, at: machineMs() }) });
    return { reader, seen };
  });
  return {
    ready: Promise.all(queries.map(({ reader }) => reader.ready)),
    sessions: () => queries.reduce((sum, { reader }) => sum + reader.sessions, 0),
    delays: (writtenAt) => {
      const last: (number | null)[] = writtenAt.map(() => 0);
      for (const { seen } of queries) {
        // The positions of a query only grow, so one pass over its changes finds the first one for each write
        let next = 0;
        for (const [index, at] of writtenAt.entries()) {
          while (next < seen.length && seen[next]!.position <= index) next += 1;
          const before = last[index]!;
          last[index] = before === null || next === seen.length ? null : Math.max(before, seen[next]!.at - at);
        }
      }
      return last;
    },
  };
}
