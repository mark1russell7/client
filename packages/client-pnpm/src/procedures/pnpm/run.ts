/**
 * pnpm.run procedure
 *
 * Run package scripts using pnpm.
 */

import type { ProcedureContext } from "@procedures/client";
import { pnpmArg, runPnpm, selectionArgs } from "./shared.js";
import type { PnpmRunInput, PnpmCommandOutput } from "../../types.js";

/**
 * Run a package script using pnpm
 *
 * @example
 * // Run build script
 * await client.call(["pnpm", "run"], {
 *   script: "build",
 * });
 *
 * @example
 * // Run test with arguments
 * await client.call(["pnpm", "run"], {
 *   script: "test",
 *   args: ["--watch"],
 * });
 */
export async function pnpmRun(
  input: PnpmRunInput,
  ctx: ProcedureContext
): Promise<PnpmCommandOutput> {
  {
    const args: string[] = [...selectionArgs(input), "run", pnpmArg("script", input.script)];

    // pnpm gives each word after the script to the script. A "--" here goes to the script too, and
    // many programs then read its options as names of files
    args.push(...(input.args ?? []));

    return runPnpm(args, input, ctx);
  }
}
