/**
 * The heap gate of a step of `client.chain`. It counts bytes in a new process, and a count of bytes does not depend on the load
 * of the computer. The bytes of a real host are in the heap mode of `scripts/server-request.ts`.
 *
 * This file imports no source of the package. Thus a mutation run does not start it: the mutation tool adds code to the
 * sources, and the added code allocates 10,000 bytes a step.
 */

import { execFile } from "node:child_process";
import { join } from "node:path";
import { promisify } from "node:util";
import { describe, expect, it } from "vitest";
import { CHAIN_HEAP_FLAGS, CHAIN_HEAP_LIMIT, CHAIN_HEAP_NODE, type ChainStepHeap } from "./chain-step-heap-limit.js";

describe.runIf(Number.parseInt(process.versions.node, 10) >= CHAIN_HEAP_NODE)("the bytes of a step of client.chain", () => {
  const packageFolder = join(import.meta.dirname, "..");
  // CI gives the spread of ten processes. One process is enough for a quick check: the spread is less than 1 %.
  const runs = process.env["CI"] ? 10 : 1;

  /** The bytes of a step, from a new process. */
  async function stepBytes(): Promise<number> {
    const { stdout } = await promisify(execFile)(process.execPath, [...CHAIN_HEAP_FLAGS, "bench/chain-step-heap-arm.ts"], { cwd: packageFolder });
    return (JSON.parse(stdout.split("chain-step-heap ").at(-1)!) as ChainStepHeap).step;
  }

  it("are not more than the limit", async () => {
    const steps: number[] = [];
    for (let run = 0; run < runs; run++) steps.push(await stepBytes());
    const least = Math.min(...steps);
    const most = Math.max(...steps);
    console.log(`chain-step-heap: ${runs} runs, ${Math.round(least)} to ${Math.round(most)} bytes a step, limit ${CHAIN_HEAP_LIMIT}, Node.js ${process.version}`);
    expect(most).toBeLessThanOrEqual(CHAIN_HEAP_LIMIT);
    // A count far below the limit is an arm that ran no steps, or a limit that is too high for the tree
    expect(least).toBeGreaterThan(CHAIN_HEAP_LIMIT / 2);
  }, 120_000);
});
