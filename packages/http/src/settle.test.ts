/**
 * The end of a call on a faulty network. One rule holds for each public entry and each fault: the call settles in its time with an
 * error that has a code, the connection to the server closes, and the signal and the timers of the call are free.
 */

import { getEventListeners } from "node:events";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import type { Fault, FaultAction, FaultPoint } from "@mark1russell7/rigor-chaos";
import { startFaultProxy } from "@mark1russell7/rigor-proxy";
import { createHostFetch } from "./host-fetch.js";
import { httpSettings } from "./module.js";
import { httpJson, httpNdjson, httpRequest, httpSse } from "./procedures/http/index.js";
import type { ScopeContext } from "./scope.js";

const settings = httpSettings({ allow: ["127.0.0.1"] });
const hostFetch = createHostFetch({ allow: ["127.0.0.1"] });

/** This function reads a stream to its end. */
async function drain(items: AsyncIterable<unknown>): Promise<void> {
  for await (const item of items) void item;
}

/** The public entries: each one sends one request, and reads the whole answer. */
const ENTRIES: Record<string, (url: string, ctx: ScopeContext, timeoutMs: number) => Promise<unknown>> = {
  "http.request": (url, ctx, timeoutMs) => httpRequest({ url, timeoutMs }, ctx, settings),
  "http.json": (url, ctx, timeoutMs) => httpJson({ url, timeoutMs }, ctx, settings),
  "http.ndjson": async (url, ctx, timeoutMs) => drain(await httpNdjson({ url, timeoutMs }, ctx, settings)),
  "http.sse": async (url, ctx, timeoutMs) => drain(await httpSse({ url, timeoutMs }, ctx, settings)),
  createHostFetch: (url, ctx, timeoutMs) => hostFetch(url, { signal: ctx.signal, timeoutMs }),
};

let server: Server;
let port: number;

beforeAll(async () => {
  server = createServer((request, response) => {
    if (request.url === "/wait") return;
    response.writeHead(request.url === "/missing" ? 404 : 200, { "content-type": "text/event-stream", "content-length": "1000" });
    if (request.url === "/part") response.write("\n");
    // Blank lines are good NDJSON, a good event stream and white space of JSON
    else response.end("\n".repeat(1000));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  port = (server.address() as AddressInfo).port;
});
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));

const cleanups: Array<() => unknown> = [];
afterEach(async () => {
  for (const cleanup of cleanups.splice(0)) await cleanup();
});

/** The connections that the server has now. */
const connections = (): Promise<number> => new Promise((resolve, reject) => server.getConnections((error, count) => (error ? reject(error) : resolve(count))));
/** The timers of the process that run now and keep it open. */
const timers = (): number => process.getActiveResourcesInfo().filter((name) => name === "Timeout").length;
const errorOf = (promise: Promise<unknown>): Promise<unknown> => promise.then(() => undefined, (error: unknown) => error);

const FAULTS: ReadonlyArray<readonly [name: string, code: "CONNECTION" | "TIMEOUT", fault: Omit<FaultPoint, "connection"> & FaultAction]> = [
  ["a reset before the answer", "CONNECTION", { direction: "up", at: { byte: 0 }, kind: "reset" }],
  ["a cut before the answer", "CONNECTION", { direction: "up", at: { byte: 0 }, kind: "cut" }],
  ["a reset in the middle of the answer", "CONNECTION", { direction: "down", at: { byte: 600 }, kind: "reset" }],
  ["a cut in the middle of the answer", "CONNECTION", { direction: "down", at: { byte: 600 }, kind: "cut" }],
  ["a stall before the answer", "TIMEOUT", { direction: "down", at: { byte: 0 }, kind: "stall", ms: 600_000 }],
  ["a stall in the middle of the answer", "TIMEOUT", { direction: "down", at: { byte: 600 }, kind: "stall", ms: 600_000 }],
];

describe.each(Object.keys(ENTRIES))("%s on a faulty network", (entry) => {
  it.each(FAULTS)("settles at %s with the code %s, and keeps no connection", async (_name, code, fault) => {
    const plan = { format: "rigor-faults/1", seed: null, faults: [{ connection: 0, ...fault } as Fault] } as const;
    const proxy = await startFaultProxy({ target: { port }, plan });
    cleanups.push(() => proxy.close());
    const signal = new AbortController().signal;
    const error = await errorOf(ENTRIES[entry]!(`http://127.0.0.1:${proxy.port}/`, { signal }, code === "TIMEOUT" ? 300 : 5_000));
    expect(proxy.records).toHaveLength(1);
    if (entry === "createHostFetch" && code === "TIMEOUT") expect(error).toMatchObject({ name: "TimeoutError" });
    else expect(error).toMatchObject({ code });
    expect(getEventListeners(signal, "abort")).toEqual([]);
    await vi.waitFor(async () => expect(await connections()).toBe(0));
  });
});

describe("the end of a call", () => {
  /** Each way to end a call: the path of the request, and what the caller does. */
  const ENDS: ReadonlyArray<readonly [name: string, run: (url: string, stop: AbortController) => Promise<unknown>]> = [
    ["a good answer of http.request", (url, { signal }) => httpRequest({ url }, { signal }, settings)],
    ["a good answer of http.json", (url, { signal }) => httpJson({ url }, { signal }, settings)],
    ["a status that is an error", (url, { signal }) => httpJson({ url: `${url}missing` }, { signal }, settings)],
    ["a body that is too large", (url, { signal }) => httpRequest({ url, maxResponseBytes: 10 }, { signal }, settings)],
    ["a refused host", (_url, { signal }) => httpRequest({ url: "http://10.0.0.1/" }, { signal }, settings)],
    ["the time limit", (url, { signal }) => httpRequest({ url: `${url}wait`, timeoutMs: 50 }, { signal }, settings)],
    ["the abort of the caller", (url, stop) => {
      setTimeout(() => stop.abort(), 50);
      return httpRequest({ url: `${url}wait` }, { signal: stop.signal }, settings);
    }],
    ["the end of a stream", async (url, { signal }) => drain(await httpNdjson({ url, timeoutMs: 60_000, idleTimeoutMs: 60_000 }, { signal }, settings))],
    ["the status of a stream that is an error", (url, { signal }) => httpSse({ url: `${url}missing`, timeoutMs: 60_000 }, { signal }, settings)],
    ["a reader that stops before the first item", async (url, { signal }) => (await httpSse({ url: `${url}part`, timeoutMs: 60_000, idleTimeoutMs: 60_000 }, { signal }, settings)).return(undefined)],
    ["a reader that stops while it waits", async (url, stop) => {
      const items = await httpNdjson({ url: `${url}part`, timeoutMs: 60_000, idleTimeoutMs: 60_000 }, { signal: stop.signal }, settings);
      const next = errorOf(items.next());
      setTimeout(() => stop.abort(), 50);
      await next;
    }],
  ];

  it.each(ENDS)("frees the signal, the timers and the connection after %s", async (_name, run) => {
    const before = timers();
    const stop = new AbortController();
    await errorOf(run(`http://127.0.0.1:${port}/`, stop));
    expect(getEventListeners(stop.signal, "abort")).toEqual([]);
    await vi.waitFor(async () => expect(await connections()).toBe(0));
    // The wait above has a timer of its own, so the count comes after it
    await vi.waitFor(() => expect(timers()).toBeLessThanOrEqual(before));
  });
});
