/**
 * pnpm.remove procedure
 *
 * Remove packages using pnpm.
 */

import type { ProcedureContext } from "@procedures/client";
import { pnpmArg, runPnpm, selectionArgs, type PnpmHostOptions } from "./shared.js";
import type { PnpmRemoveInput, PnpmCommandOutput } from "../../types.js";

/**
 * Remove packages using pnpm
 *
 * With `options.lease`, the lease of the host runs the command.
 *
 * @example
 * // Remove packages
 * await client.call(["pnpm", "remove"], {
 *   packages: ["lodash"],
 * });
 */
export async function pnpmRemove(
  input: PnpmRemoveInput,
  ctx: ProcedureContext,
  options: PnpmHostOptions = {}
): Promise<PnpmCommandOutput> {
  {
    const args: string[] = [...selectionArgs(input), "remove", ...input.packages.map((p) => pnpmArg("package", p))];

    // Add flags
    if (input.global) args.push("--global");

    return runPnpm(args, input, ctx, options);
  }
}
