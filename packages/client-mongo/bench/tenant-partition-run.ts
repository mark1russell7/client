/**
 * One job of the suite `tenant-partition`, the gate of a counter and a write queue for each partition: the store with that
 * option beside the control of 100 collections, at the rungs of 400 to 8,000 writes a second.
 *
 * With `--case` for a case of the gate row, this script starts a job of the gate row instead. That job compares the store
 * of this tree with the store of its base commit. `partition-job.ts` has its options and its form.
 */

import { parseArgs } from "node:util";
import { partitionJob } from "./partition-job.js";
import { PARTITION_GATE_CASES } from "./partition-pairs.js";
import { PARTITION_CASES } from "./tenant-cases.js";
import { runTenantJob } from "./tenant-job.js";

const { values } = parseArgs({ options: { case: { type: "string" } }, strict: false });
if (typeof values.case === "string" && PARTITION_GATE_CASES.includes(values.case)) await partitionJob();
else await runTenantJob(PARTITION_CASES, "control", ["partition"]);
