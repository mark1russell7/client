/**
 * The slowest cases of a JSON report of vitest (reporter `json`). The job of the storage tests writes one report for each
 * run, so each CI run records the time of each case, and a case that comes near its limit shows before it fails.
 *
 * Use: `node --import tsx test/slowest-cases.ts <folder of the reports> [count]`. The text goes to the summary of the job.
 */

import { readdirSync, readFileSync, realpathSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

/** One case of a report. */
export interface CaseTime {
  readonly file: string;
  readonly name: string;
  readonly ms: number;
  /** True on a case that failed. A case that passed does not have the field. */
  readonly failed?: true;
}

/** This function reads the cases with a time from the text of a JSON report of vitest. Text that is no report gives no case. */
export function casesOf(reportText: string): CaseTime[] {
  let report: unknown;
  try {
    report = JSON.parse(reportText);
  } catch {
    return [];
  }
  const files = (report as { testResults?: unknown } | null)?.testResults;
  if (!Array.isArray(files)) return [];
  const cases: CaseTime[] = [];
  for (const file of files as Array<{ name?: unknown; assertionResults?: unknown }>) {
    if (typeof file?.name !== "string" || !Array.isArray(file.assertionResults)) continue;
    for (const result of file.assertionResults as Array<{ fullName?: unknown; title?: unknown; duration?: unknown; status?: unknown }>) {
      const name = typeof result?.fullName === "string" ? result.fullName : result?.title;
      const failed = result?.status === "failed";
      // A case that failed counts also with no time
      const ms = typeof result?.duration === "number" ? result.duration : failed ? 0 : undefined;
      if (typeof name !== "string" || ms === undefined || result.status === "pending" || result.status === "skipped") continue;
      cases.push({ file: file.name, name, ms, ...(failed ? { failed } : {}) });
    }
  }
  return cases;
}

/** This function gives the `count` slowest cases, the slowest first. Equal times keep their order. */
export function slowestCases(cases: readonly CaseTime[], count: number): CaseTime[] {
  return cases
    .map((value, index) => ({ value, index }))
    .sort((a, b) => b.value.ms - a.value.ms || a.index - b.index)
    .slice(0, Math.max(0, count))
    .map(({ value }) => value);
}

/** This function writes the slowest cases as a Markdown table. The path of a file is the part after `/src/` or `/test/`. */
export function slowestTable(cases: readonly CaseTime[], limitMs: number): string {
  const rows = cases.map((value) => {
    const file = value.file.replace(/^.*\/((?:src|test)\/)/, "$1");
    return `| ${value.ms.toFixed(0)} | ${Math.round((100 * value.ms) / limitMs)}% | \`${file}\` | ${value.name.replaceAll("|", "\\|")} |`;
  });
  return ["| ms | of the limit | file | case |", "| ---: | ---: | --- | --- |", ...rows].join("\n");
}

// The real paths, so that the script also starts through a link
if (process.argv[1] !== undefined && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const folder = process.argv[2];
  if (folder === undefined) throw new Error("Give the folder of the reports");
  const count = Number(process.argv[3] ?? 15);
  const all = readdirSync(folder)
    .filter((name) => name.endsWith(".json"))
    .flatMap((name) => casesOf(readFileSync(join(folder, name), "utf8")));
  // The default limit of vitest, 5000 ms, is the scale of the last column
  console.log(slowestTable(slowestCases(all, count), 5000));
}
