/**
 * The proposed limits of the gate row of the partition store: `[--records <file>] [--jobs <folder> ...] --out <file>`. Each
 * option `--jobs` adds the jobs of one run, and `--records` adds the jobs of the file `partition-records.json`. The report gives the limit of
 * each case, the smallest slowdown that it finds and the change from the frozen file.
 *
 * With `--freeze --commit <sha> --date <YYYY-MM-DD> --run <id> ... --reason <text>`, this script also writes the frozen file.
 * It refuses a larger limit that has the reason of the old file. The nightly does not use `--freeze`.
 */

import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { LIMITS_FORM, PARTITION_MEASURE, limitFaults, limitMoves, loadPartitionJobs, readLimits, type PartitionLimit, type PartitionLimitsFile } from "./partition-limits.js";
import { LEAST_CHILDREN, POWER_RULE, limitsFrom, oldJobs, oldNoise, pairJobs, pairNoise } from "./partition-power.js";

const { values } = parseArgs({
  options: {
    records: { type: "string" },
    jobs: { type: "string", multiple: true, default: [] },
    out: { type: "string" },
    limits: { type: "string" },
    freeze: { type: "boolean", default: false },
    commit: { type: "string" },
    date: { type: "string" },
    run: { type: "string", multiple: true, default: [] },
    reason: { type: "string" },
  },
});
if (values.out === undefined || (values.records === undefined && values.jobs.length === 0)) throw new RangeError("this report needs --out, and --jobs or --records");

const limitsPath = values.limits ?? fileURLToPath(new URL("partition-limits.json", import.meta.url));
const frozen = readLimits(limitsPath);
const { jobs, old } = loadPartitionJobs(values.jobs);
const compact = values.records === undefined ? [] : oldJobs(values.records);
const pairs = [...jobs, ...(values.records === undefined ? [] : pairJobs(values.records))];
const limits = limitsFrom([...oldNoise(compact), ...pairNoise(pairs)]);

writeFileSync(values.out, `${JSON.stringify({ measure: PARTITION_MEASURE, rule: POWER_RULE, jobs: pairs.length + compact.length, old, limits, frozen: frozen?.cases ?? null }, null, 2)}\n`);
console.log(`${pairs.length + compact.length} jobs give the noise. ${old.length} files have the old form with no base, and they give no read.`);
for (const [name, entry] of Object.entries(limits)) {
  const now = frozen?.cases[name]?.limit;
  const words = entry === null ? `no limit, because the noise needs ${LEAST_CHILDREN} children and a limit of at most 2` : `the limit ${entry.limit} blocks ${entry.falseBlocks} of the equal stores and finds a slowdown of ${entry.finds} times, from ${entry.children} children`;
  console.log(`${name}: ${words}. The frozen limit is ${now ?? "absent"}.`);
}

if (values.freeze) {
  const cases = Object.fromEntries(Object.entries(limits).filter((entry): entry is [string, PartitionLimit] => entry[1] !== null));
  const next: PartitionLimitsFile = { form: LIMITS_FORM, measure: PARTITION_MEASURE, rule: POWER_RULE, commit: values.commit ?? "", date: values.date ?? "", runs: values.run, reason: values.reason ?? "", cases };
  const refused = [...limitFaults(next), ...(frozen === null ? [] : limitMoves(frozen, next).refused)];
  if (refused.length > 0) {
    for (const words of refused) console.error(`refused: ${words}`);
    process.exit(1);
  }
  writeFileSync(limitsPath, `${JSON.stringify(next, null, 2)}\n`);
  console.log(`The file ${limitsPath} has ${Object.keys(cases).length} cases.`);
}
