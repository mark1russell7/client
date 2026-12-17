/**
 * One child of the speed gate of the pages, in its own process: `--case <id>`. It calls `pages.read` or `pages.draw` on
 * the seeded page, with the store and the rows in memory, and prints the JSON line of `freshRun`.
 *
 * - `ms` is the median time of one call over the samples. No SDK of OpenTelemetry is in the process.
 * - `hash` is the hash of the answer. Two children with different answers stop the run.
 * - `--slow <factor>` is the flip test of the gate. At 50 blocks, each sample waits until its time is `factor` times its
 *   real time, so a run with it must block.
 */

import { parseArgs } from "node:util";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { memoryStore, pageOf, testHost } from "../test/pages.js";
import { benchPage, BUDGET_SIZE, parseCase } from "./page-cases.js";

const WARM_CALLS = 100;
const SAMPLES = 60;

const { values } = parseArgs({ options: { case: { type: "string" }, slow: { type: "string", default: "1" } } });
const { operation, blocks } = parseCase(values.case ?? "");
const factor = Number(values.slow);
if (!Number.isFinite(factor) || factor < 1) throw new RangeError(`--slow is a number of 1 or more, not ${values.slow}`);
const slow = blocks === BUDGET_SIZE ? factor : 1;

const host = testHost({ store: memoryStore(pageOf("garden", "garden", benchPage(blocks))) });
const call = (): Promise<{ readonly ok: boolean }> => host.call(`pages.${operation}`, { id: "garden" }, "ana");

const answer = await call();
if (!answer.ok) throw new Error(`pages.${operation} refused the seeded page`);
for (let i = 0; i < WARM_CALLS; i++) await call();

const samples: number[] = [];
for (let i = 0; i < SAMPLES; i++) {
  const start = performance.now();
  await call();
  const end = start + (performance.now() - start) * slow;
  while (performance.now() < end);
  samples.push(performance.now() - start);
}
console.log(JSON.stringify({ ms: median(samples), hash: canonicalHash(answer) }));
