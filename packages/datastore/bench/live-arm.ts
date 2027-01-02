/**
 * One child of the live bench, in its own process: `--expose-gc --case <id> [--seconds <n>] [--slow <ms>]`. It holds the
 * server of the query, opens the queries, does the writes of the case at their times, and prints the JSON line of `freshRun`.
 *
 * - `ms` is the median delay of a write, and `delays` has the delay of each write.
 * - `cpuMsPerSecond` is the CPU time of the server process for each second of the window.
 * - `bytes` is the growth of the memory of the server process from no open query to the end of the window, after a
 *   collection of the garbage.
 * - `hash` is the hash of the final rows. Two children with different rows stop the run.
 * - `--slow <ms>` is the flip test of the gate: each message gets to its reader later by that time.
 *
 * At a top rung, a computer can be too slow. The child then prints `{"skipped": <reason>}`, and `freshRun` skips the case.
 * At each other rung, the same fault is an error.
 *
 * The strategy `local` has its readers in the server process, because it is a call in process.
 */

import { fork } from "node:child_process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { memoryLiveSource } from "../src/contract/live/source.js";
import { isTop, LIMIT_MS, parseCase, rateOf, ROWS, writesFor, writesOf } from "./live-cases.js";
import { machineMs, openQueries, registryOf, serve } from "./live-rig.js";
import type { FromReaders, ToReaders } from "./live-readers.js";

/** The longest wait for the last delay after the window, in milliseconds. */
const TAIL_MS = 3_000;

const { values } = parseArgs({ options: { case: { type: "string" }, seconds: { type: "string", default: "12" }, slow: { type: "string", default: "0" } } });
const id = values.case ?? "";
const { strategy, rung, open } = parseCase(id);
const seconds = Number(values.seconds);
const slowMs = Number(values.slow);
if (!(seconds > 0) || !(slowMs >= 0)) throw new RangeError("--seconds is more than 0, and --slow is 0 or more");
const gc = (globalThis as { gc?: () => void }).gc;
if (gc === undefined) throw new Error("this process needs --expose-gc");

/** This function ends a child whose computer is too slow for the case. */
function tooSlow(reason: string): Promise<never> {
  if (!isTop(id)) throw new Error(`${id}: ${reason}`);
  return new Promise(() => void process.stdout.write(`${JSON.stringify({ skipped: reason })}\n`, () => process.exit(0)));
}

const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** This function gives the live memory of the process after a collection. The callbacks of a collection can free more objects. */
async function memory(): Promise<number> {
  for (let turn = 0; turn < 3; turn++) {
    gc!();
    await sleep(20);
  }
  const { heapUsed, external } = process.memoryUsage();
  return heapUsed + external;
}

const { windowMs, writes } = writesFor(id, writesOf(rung, seconds));
const source = memoryLiveSource();
const registry = registryOf(source);

/** The readers of the run, in this process or in their own. */
interface Readers {
  delays(writtenAt: readonly number[]): Promise<{ readonly delays: readonly (number | null)[]; readonly sessions: number }>;
  close(): void;
}

async function startReaders(): Promise<Readers> {
  if (strategy === "local") {
    const queries = openQueries(strategy, { registry }, open, slowMs);
    await queries.ready;
    return { delays: async (writtenAt) => ({ delays: queries.delays(writtenAt), sessions: queries.sessions() }), close: () => undefined };
  }
  const { port, close } = await serve(strategy, registry);
  const child = fork(fileURLToPath(new URL("live-readers.ts", import.meta.url)), [], { stdio: ["ignore", "ignore", "inherit", "ipc"] });
  const ask = <T extends FromReaders["type"]>(message: ToReaders, type: T): Promise<Extract<FromReaders, { type: T }>> =>
    new Promise((resolve, reject) => {
      const ended = (code: number | null): void => reject(new Error(`the process of the readers ended with the code ${code}`));
      child.once("exit", ended);
      child.once("message", (reply: FromReaders) => {
        child.off("exit", ended);
        if (reply.type === type) resolve(reply as Extract<FromReaders, { type: T }>);
        else reject(new Error(`the readers answered ${reply.type}, not ${type}`));
      });
      child.send(message);
    });
  await ask({ type: "open", strategy, port, count: open, slowMs }, "ready");
  return {
    delays: (writtenAt) => ask({ type: "delays", writtenAt }, "delays"),
    close: () => {
      child.disconnect();
      close();
    },
  };
}

// The rows are there before the first query opens, and they are not writes of the window
for (let n = 0; n < ROWS; n++) source.write({ type: "set", id: `row-${n}`, values: { n: -1 } });
const idle = await memory();
const readers = await startReaders();
await sleep(1_000);

const cpuBefore = process.cpuUsage();
const start = machineMs();
const writtenAt: number[] = Array.from({ length: ROWS }, () => start);
for (const { at, write } of writes) {
  const wait = start + at - machineMs();
  if (wait > 0) await sleep(wait);
  else {
    // A writer that is late lets the server send its messages before the next write
    await new Promise((resolve) => setImmediate(resolve));
    if (isTop(id) && -wait > LIMIT_MS) await tooSlow(`a write was ${Math.round(-wait)} ms late after ${Math.round(at)} ms, so the server cannot take ${Math.round(rateOf(rung))} changes a second`);
  }
  writtenAt.push(machineMs());
  source.write(write);
}
await sleep(Math.max(0, start + windowMs - machineMs()));
const cpu = process.cpuUsage(cpuBefore);
const windowSeconds = (machineMs() - start) / 1_000;
const bytes = (await memory()) - idle;

// A write near the end of the window can still be on its way
const until = machineMs() + TAIL_MS + slowMs;
let read = await readers.delays(writtenAt);
while (read.delays.slice(ROWS).includes(null) && machineMs() < until) {
  await sleep(100);
  read = await readers.delays(writtenAt);
}
const delays = read.delays.slice(ROWS);
readers.close();
const lost = delays.filter((delay) => delay === null).length;
if (lost > 0) await tooSlow(`${lost} of ${delays.length} writes did not get to each query`);
if (read.sessions !== open) await tooSlow(`${open} queries opened ${read.sessions} sessions`);
// A queue that grows has no steady delay, so its law has no meaning
const end = median(delays.slice(-Math.ceil(delays.length / 4)) as number[]);
if (isTop(id) && end > LIMIT_MS) await tooSlow(`the median delay at the end of the window is ${Math.round(end)} ms, so the messages wait in a queue that grows`);

const line = { ms: median(delays as number[]), hash: canonicalHash(source.rows().map(({ id: row, values: { n } }) => [row, n])), delays, cpuMsPerSecond: (cpu.user + cpu.system) / 1_000 / windowSeconds, bytes };
process.stdout.write(`${JSON.stringify(line)}\n`, () => process.exit(0));
