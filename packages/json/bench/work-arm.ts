/**
 * The child process of the work gate. It counts the work of one call of each case at each size, and it reads no clock.
 *
 * The count is the sum of the executions of each block of code (the precise coverage of V8), so it sees a loop
 * in a loop. The load of the computer does not change it. It does not see the work inside a function of the
 * engine, for example the copy of a long text. A timed run sees that work.
 */
import { Session } from "node:inspector/promises";
import { applyPatch } from "../src/patch.js";
import { parseCsv } from "../src/csv.js";
import { diffJson } from "../src/diff.js";
import { queryPath } from "../src/path.js";
import { CASES, SIZES } from "./cases.js";

const session = new Session();
session.connect();
await session.post("Profiler.enable");
await session.post("Profiler.startPreciseCoverage", { callCount: true, detailed: true });

/** This function gives the block executions of one call. */
async function workOf(call: () => unknown): Promise<number> {
  await session.post("Profiler.takePreciseCoverage");
  call();
  const { result } = await session.post("Profiler.takePreciseCoverage");
  return result
    .filter((script) => script.url !== "" && !script.url.startsWith("node:"))
    .flatMap((script) => script.functions.flatMap((each) => each.ranges))
    .reduce((sum, range) => sum + range.count, 0);
}

const work: Record<string, number[]> = {};
for (const [name, make] of Object.entries(CASES)) {
  work[name] = [];
  for (const size of SIZES) {
    const call = make({ parseCsv, diffJson, applyPatch, queryPath } as never, size);
    // The first call builds the lazy state
    call();
    work[name].push(await workOf(call));
  }
}
console.log(JSON.stringify(work));
