/**
 * The check of the file of frozen limits of the gate row: `[--before <file>] [--limits <file>]`. The script fails on a fault of
 * the file and on another measure. With the file of the base as `--before`, it also fails on a larger limit with no new reason.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { limitFaults, limitMoves, type PartitionLimitsFile } from "./partition-limits.js";

const { values } = parseArgs({ options: { before: { type: "string" }, limits: { type: "string" } } });
const read = (path: string): PartitionLimitsFile => JSON.parse(readFileSync(path, "utf8")) as PartitionLimitsFile;

const head = read(values.limits ?? fileURLToPath(new URL("partition-limits.json", import.meta.url)));
const faults = limitFaults(head);
if (values.before !== undefined) {
  const { changes, refused } = limitMoves(read(values.before), head);
  for (const change of changes) console.log(change);
  faults.push(...refused);
}
for (const fault of faults) console.error(`fault: ${fault}`);
console.log(faults.length === 0 ? "The file of limits is valid." : `The file of limits has ${faults.length} faults.`);
process.exit(faults.length === 0 ? 0 : 1);
