/**
 * The watch of the gate row of the partition store: `--jobs <folder> ... [--days <n>] [--now <ISO time>]`. The gate gives a
 * warning, and not an error, when the runner has no steady disk. So a gate that never reads looks like a gate that passes.
 * The nightly run on main gives the records of its last runs to this script. The exit code is 1 when a case has no read in
 * the last 7 days, and when the newest job of a case blocks.
 */

import { parseArgs } from "node:util";
import { awakeOf } from "./partition-awake-rule.js";
import { loadPartitionJobs, readLimits } from "./partition-limits.js";

const { values } = parseArgs({ options: { jobs: { type: "string", multiple: true }, days: { type: "string" }, now: { type: "string" } } });
if (values.jobs === undefined) throw new RangeError("this watch needs --jobs");
const now = values.now === undefined ? new Date() : new Date(values.now);
const limits = readLimits();
const reads = awakeOf(loadPartitionJobs(values.jobs).jobs, limits, now, values.days === undefined ? undefined : Number(values.days));
for (const { note } of reads) console.log(note);
for (const { note } of reads.filter((read) => !read.awake)) console.log(`::error title=The partition gate row sleeps::${note}`);
for (const { note } of reads.filter((read) => read.blocks)) console.log(`::error title=The store of main blocks::${note}`);
process.exit(reads.every((read) => read.awake && !read.blocks) ? 0 : 1);
