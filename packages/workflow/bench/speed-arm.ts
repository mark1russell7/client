/**
 * One child of the speed gate, in its own process: `--case <id> [--eager]`. It calls one procedure `workflow.*` on the
 * seeded workflow of the case and prints the JSON line of `freshRun`.
 *
 * - `ms` is the median time of one call over the samples. No SDK of OpenTelemetry is in the process.
 * - `cpuMs` is the CPU time of one call, user and system, as the mean over the samples. The capacity laws use it.
 * - `hash` is the hash of the answer. Two children with different answers stop the run.
 * - `--eager` is the flip test of the gate: each operation makes the catalog of the host, so `renameJob` must block.
 */

import { parseArgs } from "node:util";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { invokePath, outputValue } from "@procedures/client";
import { benchHost, benchInput, benchWorkflow, parseCase } from "./speed-cases.js";

/**
 * The warm-up of a child: at least this count of calls and at least this time. A count alone ends in the middle of the work
 * of the JIT compiler for some sizes: then the samples of one size run code that is not optimized, the samples of the next
 * size run optimized code, and the growth between the two sizes is not the growth of the procedure.
 */
const WARM_CALLS = 30;
const WARM_MS = 1000;
const SAMPLES = 30;
/** The least time of one sample in milliseconds. A sample repeats a short call until it takes this time. */
const SAMPLE_MS = 5;

const { values } = parseArgs({ options: { case: { type: "string" }, eager: { type: "boolean", default: false } } });
const { operation, jobs } = parseCase(values.case ?? "");

const registry = benchHost(operation, values.eager);
const input = benchInput(operation, benchWorkflow(jobs));
const call = async (): Promise<unknown> => outputValue(await invokePath(["workflow", operation], input, { registry }));

const answer = (await call()) as { readonly ok: boolean };
if (!answer.ok) throw new Error(`workflow.${operation} did not take the seeded workflow: ${JSON.stringify(answer).slice(0, 500)}`);
const warmEnd = performance.now() + WARM_MS;
for (let i = 0; i < WARM_CALLS || performance.now() < warmEnd; i++) await call();

const start = performance.now();
await call();
const repeat = Math.max(1, Math.ceil(SAMPLE_MS / Math.max(performance.now() - start, 0.01)));

const samples: number[] = [];
let cpu = 0;
for (let sample = 0; sample < SAMPLES; sample++) {
  const cpuBefore = process.cpuUsage();
  const before = performance.now();
  for (let i = 0; i < repeat; i++) await call();
  samples.push((performance.now() - before) / repeat);
  const used = process.cpuUsage(cpuBefore);
  cpu += (used.user + used.system) / 1000 / repeat;
}
console.log(JSON.stringify({ ms: median(samples), cpuMs: cpu / SAMPLES, hash: canonicalHash(answer) }));
