/** The host of a log for the tests: the procedures of the log over HTTP, on one port of this computer. */

import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import express from "express";
import { openDatabase } from "@mark1russell7/sqlite";
import { Client, createRegistry, defineModule, pathToMethod, ProcedureServer, type AnyProcedure } from "@procedures/client";
import { HttpTransport } from "@procedures/client/client";
import { HttpServerTransport } from "@procedures/client/node";
import { createDoorbell, openLog, type AppendResult, type EventEnvelope, type Log } from "../src/index.js";
import { eventlogProcedures, type EventlogCaller } from "../src/procedures.js";
import { ENTRY } from "./samples.js";
import { SITE, START } from "./logs.js";

export interface Host {
  readonly log: Log;
  readonly port: number;
  stop(): Promise<void>;
}

/** This function starts a host on a log file. Each caller is an administrator that appends as `site`. */
export async function startHost(file: string, port = 0, caller: EventlogCaller = { readable: "all", appender: SITE, admin: true }): Promise<Host> {
  const db = openDatabase(file);
  const doorbell = createDoorbell();
  const log = openLog({ db, catalog: [ENTRY], now: () => START, onAppend: doorbell.ring });
  const web = await serve(eventlogProcedures({ log, doorbell, callerOf: () => caller }), port);
  return {
    log,
    port: web.port,
    async stop() {
      await web.stop();
      db.close();
    },
  };
}

/** This function serves procedures over HTTP on one port of this computer. */
export async function serve(procedures: readonly AnyProcedure[], port = 0): Promise<{ readonly port: number; stop(): Promise<void> }> {
  const registry = createRegistry(defineModule("@procedures/eventlog", procedures));
  const app = express();
  const http = createServer(app);
  const server = new ProcedureServer({ registry });
  server.registerFromRegistry();
  server.addTransport(new HttpServerTransport(server, { app, httpServer: http }));
  await server.start();
  await new Promise<void>((resolve) => http.listen(port, "127.0.0.1", () => resolve()));
  return {
    port: (http.address() as AddressInfo).port,
    async stop() {
      await server.stop();
      http.closeAllConnections();
      await new Promise<void>((resolve) => http.close(() => resolve()));
    },
  };
}

/** The calls of a client of a host. Each call has a time limit, so a stalled connection is an error. */
export function clientOf(port: number): { call<T>(name: string, input: unknown): Promise<T>; send(events: readonly EventEnvelope[]): Promise<readonly AppendResult[]> } {
  const client = new Client(new HttpTransport({ baseUrl: `http://127.0.0.1:${String(port)}/api` }));
  const call = <T>(name: string, input: unknown): Promise<T> => client.call(pathToMethod(["eventlog", name]), input, { signal: AbortSignal.timeout(500) }) as Promise<T>;
  return { call, send: async (events) => (await call<{ results: AppendResult[] }>("append", { events })).results };
}
