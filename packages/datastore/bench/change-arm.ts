/**
 * One child of the speed gate of the typed changes, in its own process: `--case <id>`. It calls `applyChanges` or
 * `diffCatalogs` on the made-up catalog, and prints the JSON line of `freshRun`.
 *
 * - `ms` is the median time of one call over the samples.
 * - `hash` is the hash of the answer. Two children with different answers stop the run.
 * - `--slow <factor>` is the flip test of the gate. At the largest size, each sample waits until its time is `factor` times
 *   its real time, so a run with it must block.
 */

import { parseArgs } from "node:util";
import { canonicalHash } from "@mark1russell7/rigor-generators";
import { median } from "@mark1russell7/rigor-statistics";
import { applyChanges, diffCatalogs } from "../src/catalog/index.js";
import { benchCatalog, benchChanges, BUDGET_SIZE, parseCase } from "./change-cases.js";

const WARM_CALLS = 10;
const SAMPLES = 15;

const { values } = parseArgs({ options: { case: { type: "string" }, slow: { type: "string", default: "1" } } });
const { operation, columns } = parseCase(values.case ?? "");
const factor = Number(values.slow);
if (!Number.isFinite(factor) || factor < 1) throw new RangeError(`--slow is a number of 1 or more, not ${values.slow}`);
const slow = columns === BUDGET_SIZE ? factor : 1;

const before = benchCatalog(columns);
const changes = benchChanges();
const applied = applyChanges(before, changes);
if (applied.tag === "err") throw new Error("the changes of the gate do not fit the catalog");
const after = applied.value;
const call = (): unknown => (operation === "apply" ? applyChanges(before, changes) : diffCatalogs(before, after));

const answer = call();
for (let i = 0; i < WARM_CALLS; i++) call();

const samples: number[] = [];
for (let i = 0; i < SAMPLES; i++) {
  const start = performance.now();
  call();
  const end = start + (performance.now() - start) * slow;
  while (performance.now() < end);
  samples.push(performance.now() - start);
}
console.log(JSON.stringify({ ms: median(samples), hash: canonicalHash(answer) }));
