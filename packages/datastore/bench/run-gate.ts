/** The run of a gate command in a test: the exit code and the gate record of each outcome. */

import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { readGateRecord, type GateRecord } from "@mark1russell7/rigor-bench";

/** This function runs the command of a gate on the jobs, and gives its exit code and the gate record that it writes. */
export function runGate(command: string, gate: string, jobs: readonly { readonly job: string }[], ...args: readonly string[]): { readonly status: number | null; readonly record: GateRecord } {
  const folder = mkdtempSync(join(tmpdir(), "gate-record-"));
  try {
    for (const job of jobs) writeFileSync(join(folder, `${job.job}.json`), JSON.stringify(job));
    const records = join(folder, "records");
    const env = { ...process.env, GATE_RECORD_DIR: records, GITHUB_STEP_SUMMARY: "" };
    const { status } = spawnSync(process.execPath, ["--import", "tsx", command, ...args, "--jobs", folder], { cwd: fileURLToPath(new URL("..", import.meta.url)), env });
    return { status, record: readGateRecord(JSON.parse(readFileSync(join(records, `${gate}.json`), "utf8"))) };
  } finally {
    rmSync(folder, { recursive: true });
  }
}
