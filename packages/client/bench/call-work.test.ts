/**
 * The gate of the work of the core calls. It counts function calls and reads no clock, so the
 * load of the computer does not change its result. The child process is `call-work-arm.ts`.
 */
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { CALL_WORK_CASES, CALL_WORK_FLAGS, CALL_WORK_LIMITS, CALL_WORK_NODE, type CallWork, type CallWorkCase } from "./call-work-limit.js";

const packageFolder = fileURLToPath(new URL("..", import.meta.url));

/** This function gives the work of one call of a case, from a new process. */
async function workOf(name: CallWorkCase): Promise<CallWork> {
  const { stdout } = await promisify(execFile)(process.execPath, [...CALL_WORK_FLAGS, "bench/call-work-arm.ts", "--case", name], { cwd: packageFolder });
  return JSON.parse(stdout.split("call-work ").at(-1)!) as CallWork;
}

describe.runIf(Number.parseInt(process.versions.node, 10) >= CALL_WORK_NODE)("the work of a core call", () => {
  it.each(CALL_WORK_CASES)("%s makes no more function calls than its limit", async (name) => {
    const work = await workOf(name);
    expect(work.functionCalls, JSON.stringify(work.top)).toBeLessThanOrEqual(CALL_WORK_LIMITS[name]);
    // A count of almost zero is a case that did not run
    expect(work.functionCalls).toBeGreaterThan(CALL_WORK_LIMITS[name] / 2);
  }, 60_000);
});
