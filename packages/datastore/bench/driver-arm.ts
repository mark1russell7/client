/**
 * One child of the speed gate against the drivers, in its own process: `--arm <arm> --case <id>`. It prints the JSON line of `freshRun`.
 *
 * - `ms` is the median time of one call over the samples. One sample is `CALLS` calls, one after the other.
 * - `hash` is the hash of the answers. Two children of one arm with different answers stop the run.
 * - The arm `planted` waits in each call for `PLANTED` times the limit. `--plant` gives the other arms of the datastore this delay too.
 */

import { parseArgs } from "node:util";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { openPaths } from "./driver-arms.js";
import { ARMS, LIMIT_MS, parseStoreCase, PLANTED } from "./driver-cases.js";

const CALLS = 20;
const WARM_SAMPLES = 10;
const SAMPLES = 15;

const { values } = parseArgs({ options: { arm: { type: "string" }, case: { type: "string" }, plant: { type: "boolean", default: false } } });
const { arm } = values;
if (!(ARMS as readonly (string | undefined)[]).includes(arm)) throw new RangeError(`this child needs --arm ${ARMS.join("|")}`);
const { store, operation } = parseStoreCase(values.case ?? "");
const isPlain = arm === "plain";
const delay = arm === "planted" || (values.plant && !isPlain) ? LIMIT_MS[values.case!]! * PLANTED : 0;

const paths = await openPaths(store, isPlain, process.env["MONGO_TEST_URL"]);
const answers: unknown[] = [];
const samples: number[] = [];
let n = 0;
for (let sample = 0; sample < WARM_SAMPLES + SAMPLES; sample++) {
  const start = performance.now();
  for (let i = 0; i < CALLS; i++) {
    const answer = await paths[operation](n++);
    if (i === 0) answers.push(answer);
    const stop = performance.now() + delay;
    while (performance.now() < stop);
  }
  if (sample >= WARM_SAMPLES) samples.push((performance.now() - start) / CALLS);
}
await paths.close();
console.log(JSON.stringify({ ms: median(samples), hash: canonicalHash(answers) }));
