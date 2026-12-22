/**
 * This script writes the result files of the site numbers from the counts of `site-run.ts`.
 *
 *   node --import tsx bench/site-results.ts --counts <file.counts.jsonl> --out <folder>
 *
 * Each number is the median over the children of its case and arm that kept their schedule. A child that lost its
 * schedule measured its driver. The script fails when a number has no such child, or a value that is not finite.
 */

import { mkdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { median } from "@mark1russell7/rigor-statistics";
import { SITE_NUMBERS, siteNumberName, type SiteNumber } from "./site-numbers.js";
import type { TenantCount } from "./tenant-cases.js";

/** The fields of a child that a number reads. */
export type SiteRow = Pick<TenantCount, "arm" | "case" | "driverHeld" | "writesPerSecond"> & { readonly p99Ms: number | null };

/** One result file. The field `measured` is the form that the record of the site reads. */
export interface SiteResult {
  readonly measured: { readonly value: number; readonly unit: "ms" | "per-second"; readonly stat: "p99" | "rate"; readonly samples: number };
}

/** This function gives the result of one number from the children of a run. */
export function siteResultOf(number: SiteNumber, rows: readonly SiteRow[]): SiteResult {
  const name = siteNumberName(number);
  const own = rows.filter((row) => row.case === number.case && row.arm === number.arm && row.driverHeld);
  if (own.length === 0) throw new Error(`${name}: no child kept its schedule`);
  // JSON has no Infinity: a p99 of a load with too many lost writes is null in the counts.
  const values = own.map((row) => (number.stat === "rate" ? row.writesPerSecond : row.p99Ms));
  if (!values.every((value): value is number => typeof value === "number" && Number.isFinite(value))) throw new Error(`${name}: a child has no finite value`);
  return { measured: { value: median(values), unit: number.stat === "rate" ? "per-second" : "ms", stat: number.stat, samples: values.length } };
}

/** This function reads the counts of a run. */
export function siteRowsOf(text: string): SiteRow[] {
  return text.split("\n").filter((line) => line !== "").map((line) => JSON.parse(line) as SiteRow);
}

if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const { values } = parseArgs({ options: { counts: { type: "string" }, out: { type: "string" } } });
  if (values.counts === undefined || values.out === undefined) throw new RangeError("this script needs --counts and --out");
  const rows = siteRowsOf(readFileSync(values.counts, "utf8"));
  const results = SITE_NUMBERS.map((number) => ({ name: siteNumberName(number), result: siteResultOf(number, rows) }));
  mkdirSync(values.out, { recursive: true });
  for (const { name, result } of results) writeFileSync(join(values.out, `${name}.json`), `${JSON.stringify(result, null, 2)}\n`);
  console.log(`site-results: ${results.length} numbers from ${rows.length} children`);
}
