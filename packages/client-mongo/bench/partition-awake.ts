/**
 * The watch of the gate row of the partition store: `--jobs <folder> ... [--days <n>] [--now <ISO time>]`. The gate gives a
 * warning, and not an error, when the runner has no steady disk. So a gate that never reads looks like a gate that passes.
 * The nightly run on main gives the records of its last runs to this script. The exit code is 1 when a case has no read in
 * the last 7 days.
 */

import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { awakeOf } from "./partition-awake-rule.js";
import { loadPartitionJobs, type PartitionLimitsFile } from "./partition-limits.js";

const { values } = parseArgs({ options: { jobs: { type: "string", multiple: true }, days: { type: "string" }, now: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this watch needs --jobs");
const now = values.now === undefined ? new Date() : new Date(values.now);
const limitsPath = fileURLToPath(new URL("partition-limits.json", import.meta.url));
const limits = existsSync(limitsPath) ? (JSON.parse(readFileSync(limitsPath, "utf8")) as PartitionLimitsFile) : null;
const reads = awakeOf(loadPartitionJobs(values.jobs).jobs, limits, now, values.days === undefined ? undefined : Number(values.days));
for (const { note } of reads) console.log(note);
for (const { note } of reads.filter((read) => !read.awake)) console.log(`::error title=The partition gate row sleeps::${note}`);
process.exit(reads.every((read) => read.awake) ? 0 : 1);
