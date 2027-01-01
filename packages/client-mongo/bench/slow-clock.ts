/**
 * The slow partition bench on a fake clock: the real `ViewMaterializer` with each form of the places of `test/pass-arms.ts`. The numbers
 * are exact, and they are the same on each computer. They have no cost of a server, so a limit of time comes from `slow-run.ts` only.
 *
 * The script `slow-clock-report.ts` prints one line for each case.
 */

import { quantile } from "@mark1russell7/rigor-statistics";
import { SLOW_RUN_MS } from "../src/storage/pass-slots.js";
import { fakeViews } from "../test/fake-views.js";
import { PASS_ARMS, type PassArm } from "../test/pass-arms.js";
import { PARTITIONS, PROBE_EVERY_MS, PROBES, SLOW_MS } from "./slow-cases.js";

/** The time of a run of a view of a normal partition. */
const FAST_MS = 20;

/** The views of a slow partition with many short views, and the time of one of them. No view is slow, but the pass is. */
const SHORT_VIEWS = 10;
const SHORT_MS = 900;

/** The kind of the slow partitions: `known` had a slow run before, `new` has its first slow run, and `many` has many short views. */
export type SlowKind = "known" | "new" | "many";

/** The kinds of the slow partitions. */
export const SLOW_KINDS: readonly SlowKind[] = ["known", "new", "many"];

/** One case of the bench. */
export interface SlowClockCase {
  readonly arm: PassArm;
  readonly kind: SlowKind;
  readonly slow: number;
  /** The count of all partitions. */
  readonly partitions?: number;
}

/** The time from a change in a normal partition to the end of its pass, in milliseconds of the fake clock. */
export interface SlowClockFigures {
  readonly p50: number;
  readonly p95: number;
  readonly p99: number;
  readonly worst: number;
  /** The time until the passes of all slow partitions end. */
  readonly slowEnd: number;
}

/** This function runs one case. The slow partitions change first, and a new normal partition changes each `PROBE_EVERY_MS`. */
export async function slowClock({ arm, kind, slow, partitions = PARTITIONS }: SlowClockCase): Promise<SlowClockFigures> {
  const partitionOf = (index: number): string => `t${index}`;
  const slowNames = Array.from({ length: slow }, (_, index) => partitionOf(index));
  const isSlow = new Set(slowNames);
  const short = Array.from({ length: SHORT_VIEWS }, (_, index) => `short-${index}`);
  const views = await fakeViews({
    views: new Map(Array.from({ length: partitions }, (_, index) => [partitionOf(index), kind === "many" && index < slow ? short : ["view"]])),
    runMs: (partition) => (!isSlow.has(partition) ? FAST_MS : kind === "many" ? SHORT_MS : SLOW_MS),
  });
  const places = PASS_ARMS[arm](32, views.clock);
  if (kind === "known") for (const name of slowNames) places.note(name, "view", SLOW_RUN_MS + 1);
  views.materializer["passes"] = places as (typeof views.materializer)["passes"];
  const began = views.clock.now();
  views.change(...slowNames);
  const sent = new Map<string, number>();
  for (let index = 0; index < PROBES; index++) {
    const name = partitionOf(slow + index);
    sent.set(name, views.clock.now());
    views.change(name);
    await views.clock.advance(PROBE_EVERY_MS);
  }
  while (views.materializer.inFlight() > 0) await views.clock.advance(PROBE_EVERY_MS);
  const times = views.runs.filter((run) => !isSlow.has(run.partition)).map((run) => run.end - sent.get(run.partition)!);
  if (times.length !== PROBES) throw new Error(`the normal partitions had ${times.length} runs, not ${PROBES}`);
  const slowEnd = Math.max(0, ...views.runs.filter((run) => isSlow.has(run.partition)).map((run) => run.end - began));
  await views.end();
  return { p50: quantile(times, 0.5), p95: quantile(times, 0.95), p99: quantile(times, 0.99), worst: Math.max(...times), slowEnd };
}
