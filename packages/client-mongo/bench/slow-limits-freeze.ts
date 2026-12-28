/**
 * The freeze of the limits of the slow partition bench: `--commit <sha> --date <YYYY-MM-DD> <report> <report> ...`, with one report
 * of `slow-report.ts` for each CI run. The script writes `slow-limits.json`. It fails with fewer than 5 runs.
 */

import { readFileSync, writeFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { slowLimits, type SlowReport } from "./slow-limits.js";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { commit: { type: "string" }, date: { type: "string" } } });
if (values.commit === undefined || values.date === undefined) throw new RangeError("this script needs --commit, --date and the reports");
const reports = positionals.map((file) => JSON.parse(readFileSync(file, "utf8")) as SlowReport);
writeFileSync(new URL("slow-limits.json", import.meta.url), `${JSON.stringify(slowLimits(reports, { commit: values.commit, date: values.date }), null, 2)}\n`);
