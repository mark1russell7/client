/**
 * The child process of the HTTP heap test: a host and four clients in one process, over loopback.
 *
 * `node --expose-gc --import tsx bench/http-heap-arm.ts --calls <n> --windows <n> [--leak <object|pointer|table>] [--gate]`
 *
 * It sends `calls` calls as a warm-up, then `calls` calls in each window. Before the first window, after `middleWindow`
 * and after the last window, the process is at rest and it takes a heap snapshot. The line of the result has the bytes
 * for each call in each of the two parts, and `objectsPerCall` is the least of the two. The steps are the steps of the
 * soak (`src/soak.test.ts`): values, streams that the reader stops, calls that the caller aborts, and quiet streams.
 *
 * With `--leak`, the handler keeps something for each call, so a test can show that the gate finds a leak: a small
 * `object`, a `pointer` in a list, or a number in a `table`. With `--gate`, the exit code is 1 when the run is above a
 * limit of `http-heap-limit.ts`: the growth of the objects, and, in a long run, the growth after the engine has its
 * lists. The field `failures` names each such limit.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { setFlagsFromString, writeHeapSnapshot } from "node:v8";
import express from "express";
import * as z from "zod";
import { HttpTransport } from "../src/adapters/http/client/transport.js";
import { HttpServerTransport } from "../src/adapters/http/server/transport.js";
import { Client } from "../src/client/client.js";
import { ms } from "../src/duration.js";
import { createProcedure } from "../src/procedures/define.js";
import { createRegistry } from "../src/procedures/module.js";
import { pathToMethod } from "../src/server/method.js";
import { ProcedureServer } from "../src/server/procedure-server.js";
import { heapGrowth, heapSizes, type HeapSizes, type HeapSnapshot } from "./heap-growth.js";
import { heapFailures, leakPerCall, middleWindow, tailPerCall } from "./http-heap-limit.js";

const { values } = parseArgs({ options: { calls: { type: "string", default: "10000" }, windows: { type: "string", default: "4" }, leak: { type: "string" }, gate: { type: "boolean", default: false } } });
const calls = Number(values.calls);
const windows = Number(values.windows);
if (!Number.isInteger(calls) || calls < 1 || !Number.isInteger(windows) || windows < 3) throw new RangeError("--calls is a whole number from 1, and --windows is a whole number from 3");
if (values.leak !== undefined && !["object", "pointer", "table"].includes(values.leak)) throw new RangeError("--leak is object, pointer or table");
const gc = (globalThis as { gc?: () => void }).gc;
if (gc === undefined) throw new Error("this process needs --expose-gc");

// `tsx` turns the source maps on. Node.js then parses the map of each file of an error stack at the first read of the
// stack, and keeps it: one map had 13 bytes for each call of 24,000. It is not an object of a call.
process.setSourceMapsEnabled(false);

// V8 drops the bytecode of a function that did not run for some collections, with the constants of its module. On Node.js 26
// that took 57 kB in one window of approximately a half of the runs. A leak in the same window then looks smaller than it is.
setFlagsFromString("--no-flush-bytecode");

const CLIENTS = 4;
const kept: object[] = [];
const table = new Set<number>();
const sleep = (time: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, time));

/** This function waits `time` milliseconds, or until the signal aborts. */
function pause(time: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve) => {
    const done = (): void => {
      clearTimeout(timer);
      signal?.removeEventListener("abort", done);
      resolve();
    };
    const timer = setTimeout(done, time);
    signal?.addEventListener("abort", done, { once: true });
  });
}

const effects = { reads: [], writes: [] };
const registry = createRegistry({
  name: "heap",
  procedures: [
    createProcedure()
      .path(["heap", "echo"])
      .input(z.object({ n: z.number() }))
      .output(z.number())
      .meta({ effects })
      .handler(async ({ n }) => {
        if (values.leak === "object") kept.push({ n });
        if (values.leak === "pointer") kept.push(effects);
        if (values.leak === "table") table.add(table.size);
        return n;
      })
      .build(),
    createProcedure()
      .path(["heap", "slow"])
      .input(z.object({}))
      .output(z.string())
      .meta({ effects })
      .handler(async (_input, ctx) => {
        await pause(200, ctx.signal);
        return "done";
      })
      .build(),
    createProcedure()
      .path(["heap", "items"])
      .input(z.object({ to: z.number(), gap: z.number() }))
      .output(z.number())
      .meta({ effects })
      .handler(async function* (input: { to: number; gap: number }, ctx: { signal?: AbortSignal }) {
        for (let n = 1; n <= input.to; n++) {
          if (n > 1 && input.gap > 0) await pause(input.gap, ctx.signal);
          if (ctx.signal?.aborted) return;
          yield n;
        }
      } as never)
      .build(),
  ],
});

const host = new ProcedureServer({ registry, autoRegister: true });
const app = express();
const http = createServer(app);
host.addTransport(new HttpServerTransport(host, { app, httpServer: http, keepAlive: ms(5) }));
await host.start();
await new Promise<void>((resolve) => http.listen(0, "127.0.0.1", () => resolve()));
const baseUrl = `http://127.0.0.1:${(http.address() as AddressInfo).port}/api`;
const clients = Array.from({ length: CLIENTS }, () => new Client({ transport: new HttpTransport({ baseUrl }), throwOnError: true }));

const items = pathToMethod(["heap", "items"]);
async function step(client: Client, n: number): Promise<void> {
  if (n % 70 === 0) {
    for await (const item of client.stream<unknown, number>(items, { to: 1000, gap: 0 })) if (item === 3) break;
  } else if (n % 110 === 0) {
    const controller = new AbortController();
    const call = client.call(pathToMethod(["heap", "slow"]), {}, { signal: controller.signal });
    setTimeout(() => controller.abort(), 5);
    await call.catch(() => undefined);
  } else if (n % 130 === 0) {
    for await (const _item of client.stream<unknown, number>(items, { to: 3, gap: 10 }));
  } else if (n % 170 === 0) {
    for await (const _item of client.stream<unknown, number>(items, { to: 3, gap: 10 })) break;
  } else {
    await client.call(pathToMethod(["heap", "echo"]), { n });
  }
}

/** This function sends the calls of one window. */
async function send(): Promise<void> {
  await Promise.all(
    clients.map(async (client) => {
      for (let n = 1; n <= calls / CLIENTS; n++) await step(client, n);
    }),
  );
}

/** This function waits until the process is at rest, and collects the garbage. The callbacks of a collection can free more objects. */
async function rest(): Promise<number> {
  await sleep(500);
  for (let turn = 0; turn < 3; turn++) {
    gc!();
    await sleep(20);
  }
  return process.memoryUsage().heapUsed;
}

// The snapshots go to files, and the process reads them at the end. In the heap, each one is a part of the next one.
const folder = mkdtempSync(join(tmpdir(), "http-heap-"));
const sizesIn = (file: string): HeapSizes => heapSizes(JSON.parse(readFileSync(file, "utf8")) as HeapSnapshot);

await send();
await rest();
/** The snapshots before the windows, after the middle window and after the last one. */
const files = [writeHeapSnapshot(join(folder, "0.heapsnapshot"))];
const middle = middleWindow(windows);
let used = await rest();
/** The growth of `heapUsed` in each window, in bytes for each call */
const perWindow: number[] = [];
for (let window = 0; window < windows; window++) {
  await send();
  const now = await rest();
  perWindow.push((now - used) / calls);
  used = now;
  if (window + 1 === middle || window + 1 === windows) {
    files.push(writeHeapSnapshot(join(folder, `${files.length}.heapsnapshot`)));
    // The growth of the next window does not contain what the snapshot itself leaves
    used = await rest();
  }
}
const [before, between, after] = files.map(sizesIn) as [HeapSizes, HeapSizes, HeapSizes];
const growth = heapGrowth(before, after);
function big(file: string) {
  const h = JSON.parse(readFileSync(file, "utf8")) as any;
  const nf = h.snapshot.meta.node_fields, ef = h.snapshot.meta.edge_fields, N = nf.length, E = ef.length;
  const types = h.snapshot.meta.node_types[0], et = h.snapshot.meta.edge_types[0];
  const count = h.nodes.length / N; const from = new Map<number, [number, string][]>(); const want = new Set<number>();
  const nm = (i: number) => types[h.nodes[i * N]] + " " + h.strings[h.nodes[i * N + 1]].slice(0, 50);
  const list: number[] = [];
  for (let i = 0; i < count; i++) if (types[h.nodes[i * N]] === "array" && h.strings[h.nodes[i * N + 1]] === "" && h.nodes[i * N + 3] > 6000) { list.push(i); want.add(i); }
  const fill = () => { let e = 0; for (let i = 0; i < count; i++) for (let k = h.nodes[i * N + 4]; k > 0; k--, e += E) { const to = h.edges[e + 2] / N; if (want.has(to)) { const l = from.get(to) ?? []; if (l.length < 6) l.push([i, et[h.edges[e]] + ":" + (["element", "hidden"].includes(et[h.edges[e]]) ? h.edges[e + 1] : h.strings[h.edges[e + 1]].slice(0, 40))]); from.set(to, l); } } };
  fill();
  for (let d = 0; d < 3; d++) { want.clear(); for (const l of [...from.values()]) for (const [p] of l) if (!from.has(p)) want.add(p); fill(); }
  const path = (i: number, d = 0): string => d > 3 ? "" : (from.get(i) ?? []).slice(0, 2).map(([p, e]) => " <-" + e + "- [" + nm(p) + "]" + path(p, d + 1)).join(" | ");
  return list.map((i) => ({ id: h.nodes[i * N + 2], size: h.nodes[i * N + 3], path: path(i).slice(0, 500) })).sort((a, b) => b.size - a.size).slice(0, 12);
}

const bigs = files.map(big).map((l) => new Map(l.map((x) => [x.id, x])));
const changed = bigs.slice(1).map((m, i) => [...m.values()].filter((x) => bigs[i]!.get(x.id)?.size !== x.size && !x.path.includes("SourceTextModule")).map((x) => [bigs[i]!.get(x.id)?.size ?? 0, x.size, x.path.slice(0, 130)]));
const arrays = [heapGrowth(before, between), heapGrowth(between, after)].map((g) => g.top.filter((t) => !t.engine).slice(0, 3).map((t) => [t.name, t.bytes]));
const objectsPerPart = [heapGrowth(before, between).objects / (calls * middle), heapGrowth(between, after).objects / (calls * (windows - middle))] as const;
rmSync(folder, { recursive: true, force: true });
const total = calls * windows;
const objectsPerCall = leakPerCall(objectsPerPart);
const run = { calls, objectsPerCall, perWindow };
const failures = heapFailures(run);
console.log(`http-heap ${JSON.stringify({ calls, windows, objectsPerCall, objectsPerPart, arrays, changed, enginePerCall: growth.engine / total, tailPerCall: tailPerCall(run), perWindow, failures, top: growth.top })}`);
process.exit(values.gate && failures.length > 0 ? 1 : 0);
