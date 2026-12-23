/**
 * The steps of the longest block of a sliced publish (roadmap CLI-137). The bench `Event fan-out` says how long the block
 * is, and this probe says what fills it. It has no gate. Only CI starts it at 100,000 subscribers: the heap is over 2 GB.
 *
 * Each child opens real subscriptions and publishes one event 7 times. The first 2 publishes warm the code. For each gap
 * between two tasks, the child reads these parts:
 *
 * - `handlers`: the calls of one slice. Each call puts the event in the queue of a subscription.
 * - `microtasks`: the rest of the gap, where the subscribers get the item and make their frames.
 * - `gc`: the GC events in the gap, by kind. They are in the two parts above.
 * - `traced`: the longest pause in the gap from `--trace-gc`. The first run on CI had long gaps with no GC event of
 *   `perf_hooks`, and this trace is the second witness.
 * - `cpu` and `faults`: the CPU time of the process and the page faults. A long gap with no CPU time is a wait.
 *
 * `--young <MB>` gives each half of the young generation this size (`--max-semi-space-size`). With it, a block that comes
 * from minor GC events moves.
 *
 * Start it with `node --import tsx bench/block-steps.ts --subscribers 10000 --children 5 --out steps.json`.
 */

import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { constants, PerformanceObserver } from "node:perf_hooks";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { median } from "@mark1russell7/rigor-statistics";
import { createEventBus } from "../src/events/bus.js";
import { EventPublisher } from "../src/events/publisher.js";
import type { EventItem } from "../src/events/remote.js";
import { invokeProcedure } from "../src/procedures/invoke.js";
import { gapSteps, pauseIn, tracedPauses, type GapRead, type GapSteps, type GcRead, type TracedPause } from "./block-steps-read.js";
import { SLICE_SIZE } from "./fan-out-cases.js";

const WARM_PUBLISHES = 2;
const TIMED_PUBLISHES = 5;
const TOPIC = "orders.created";
const PAYLOAD = { id: "order-1", tenant: "t-1", version: 7, changed: ["status", "total"] };

const GC_KINDS: ReadonlyMap<number, string> = new Map([
  [constants.NODE_PERFORMANCE_GC_MINOR, "minor"],
  [constants.NODE_PERFORMANCE_GC_MAJOR, "major"],
  [constants.NODE_PERFORMANCE_GC_INCREMENTAL, "incremental"],
  [constants.NODE_PERFORMANCE_GC_WEAKCB, "weak callbacks"],
]);

const { values } = parseArgs({
  options: { child: { type: "boolean" }, subscribers: { type: "string", default: "10000" }, children: { type: "string", default: "5" }, young: { type: "string" }, out: { type: "string" } },
});
const subscribers = Number(values.subscribers);
const children = Number(values.children);
if (!Number.isInteger(subscribers) || subscribers < 1 || !Number.isInteger(children) || children < 1) throw new RangeError("--subscribers and --children are whole numbers from 1 up");

/** The longest gap of each timed publish, and the median gap of all of them. */
interface ChildSteps {
  readonly longest: readonly GapSteps[];
  readonly medianGapMs: number;
  readonly heapMb: number;
}

/** The read of a child, with the pause of the V8 trace in each of the longest gaps. */
interface TracedSteps extends ChildSteps {
  readonly longest: readonly (GapSteps & { readonly traced: TracedPause | undefined })[];
}

/** This function publishes in this process and gives the steps of the gaps. */
async function measure(): Promise<ChildSteps> {
  /** The handler time of the slice in the gap that is open now. */
  let handlers = 0;
  const schedule = (slice: () => void): void =>
    void setImmediate(() => {
      const start = performance.now();
      slice();
      handlers += performance.now() - start;
    });
  const bus = createEventBus({ fanOut: { sliceSize: SLICE_SIZE, schedule } });
  const publisher = new EventPublisher({ bus, topics: ["*"], buffer: 8 });
  let frames = 0;
  let bytes = 0;
  let allFrames: (() => void) | undefined;
  const read = async (items: AsyncGenerator<EventItem, void, undefined>): Promise<void> => {
    for await (const item of items) {
      bytes += JSON.stringify(item).length;
      if (++frames === subscribers) allFrames?.();
    }
  };
  const { signal } = new AbortController();
  for (let i = 0; i < subscribers; i++) {
    const output = await invokeProcedure(publisher.procedure, { topics: [TOPIC] }, { signal });
    if (output.kind !== "stream") throw new Error("events.subscribe gives a stream");
    const items = output.items as AsyncGenerator<EventItem, void, undefined>;
    await items.next();
    void read(items);
  }

  const gcs: GcRead[] = [];
  const observer = new PerformanceObserver((list) => {
    for (const entry of list.getEntries()) {
      const { kind } = (entry as unknown as { readonly detail: { readonly kind: number } }).detail;
      gcs.push({ start: entry.startTime, ms: entry.duration, kind: GC_KINDS.get(kind) ?? `kind ${String(kind)}` });
    }
  });
  observer.observe({ entryTypes: ["gc"] });

  const nextTask = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));
  const publishes: GapRead[][] = [];
  for (let i = 0; i < WARM_PUBLISHES + TIMED_PUBLISHES; i++) {
    frames = 0;
    await nextTask();
    const delivered = new Promise<void>((resolve) => (allFrames = resolve));
    const gaps: GapRead[] = [];
    let probing = true;
    let last = performance.now();
    let usage = process.resourceUsage();
    handlers = 0;
    const probe = (): void => {
      const now = performance.now();
      const next = process.resourceUsage();
      const cpuMs = (next.userCPUTime + next.systemCPUTime - usage.userCPUTime - usage.systemCPUTime) / 1000;
      gaps.push({ start: last, end: now, handlersMs: handlers, cpuMs, faults: next.minorPageFault + next.majorPageFault - usage.minorPageFault - usage.majorPageFault });
      handlers = 0;
      last = now;
      usage = next;
      if (probing) setImmediate(probe);
    };
    setImmediate(probe);
    publisher.publish(TOPIC, PAYLOAD);
    await delivered;
    await nextTask();
    await nextTask();
    probing = false;
    if (i >= WARM_PUBLISHES) publishes.push(gaps);
  }
  // The observer gives the GC events in a later task
  await new Promise((resolve) => setTimeout(resolve, 50));
  observer.disconnect();
  if (bytes === 0) throw new Error("no frame");
  const longest = publishes.map((gaps) => gapSteps(gaps.reduce((worst, gap) => (gap.end - gap.start > worst.end - worst.start ? gap : worst)), gcs));
  return { longest, medianGapMs: median(publishes.flat().map((gap) => gap.end - gap.start)), heapMb: Math.round(process.memoryUsage().heapUsed / 1e6) };
}

if (values.child) {
  console.log(JSON.stringify(await measure()));
  process.exit(0);
}

const flags = ["--import", "tsx", "--trace-gc", ...(values.young === undefined ? [] : [`--max-semi-space-size=${values.young}`])];
const reads = Array.from({ length: children }, (): TracedSteps => {
  const text = execFileSync(process.execPath, [...flags, fileURLToPath(import.meta.url), "--child", "--subscribers", String(subscribers)], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "inherit"] });
  const steps = JSON.parse(text.trim().split("\n").at(-1)!) as ChildSteps;
  const pauses = tracedPauses(text);
  return { ...steps, longest: steps.longest.map((gap) => ({ ...gap, traced: pauseIn(gap, pauses) })) };
});
const ms = (value: number): string => value.toFixed(1);
console.log(`${String(subscribers)} subscribers, young generation ${values.young ?? "default"}, heap ${String(median(reads.map((read) => read.heapMb)))} MB, median gap ${ms(median(reads.map((read) => read.medianGapMs)))} ms`);
for (const [child, { longest }] of reads.entries()) {
  for (const gap of longest) {
    const gc = Object.entries(gap.gc).map(([kind, one]) => `${kind} ${ms(one.ms)} (${String(one.count)})`);
    console.log(`  child ${String(child + 1)}: longest gap ${ms(gap.ms)} ms = GC ${ms(gap.gcMs)} [${gc.join(", ")}] + rest ${ms(gap.restMs)}, V8 trace ${gap.traced === undefined ? "no pause" : `${gap.traced.kind} ${ms(gap.traced.ms)}`}, handlers ${ms(gap.handlersMs)}, CPU ${ms(gap.cpuMs)}, page faults ${String(gap.faults)}`);
  }
}
if (values.out !== undefined) writeFileSync(values.out, `${JSON.stringify({ cpu: cpus()[0]?.model, node: process.version, subscribers, sliceSize: SLICE_SIZE, young: values.young, reads }, null, 2)}\n`);
