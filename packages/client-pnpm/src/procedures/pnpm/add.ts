/**
 * pnpm.add procedure
 *
 * Add packages using pnpm.
 */

import type { ProcedureContext } from "@procedures/client";
import { pnpmArg, runPnpm, selectionArgs, type PnpmHostOptions } from "./shared.js";
import type { PnpmAddInput, PnpmCommandOutput } from "../../types.js";

/**
 * Add packages using pnpm
 *
 * With `options.lease`, the lease of the host runs the command.
 *
 * @example
 * // Add a package
 * await client.call(["pnpm", "add"], {
 *   packages: ["lodash"],
 * });
 *
 * @example
 * // Add as dev dependency
 * await client.call(["pnpm", "add"], {
 *   packages: ["vitest", "@types/node"],
 *   dev: true,
 * });
 */
export async function pnpmAdd(
  input: PnpmAddInput,
  ctx: ProcedureContext,
  options: PnpmHostOptions = {}
): Promise<PnpmCommandOutput> {
  {
    const args: string[] = [...selectionArgs(input), "add", ...input.packages.map((p) => pnpmArg("package", p))];

    // Add flags
    if (input.dev) args.push("--save-dev");
    if (input.global) args.push("--global");

    return runPnpm(args, input, ctx, options);
  }
}
