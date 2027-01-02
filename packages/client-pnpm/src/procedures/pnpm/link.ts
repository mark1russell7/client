/**
 * pnpm.link procedure
 *
 * Link packages using pnpm.
 */

import type { ProcedureContext } from "@procedures/client";
import { pnpmArg, runPnpm } from "./shared.js";
import type { PnpmLinkInput, PnpmCommandOutput } from "../../types.js";

/**
 * Link packages using pnpm
 *
 * pnpm 12 needs the path, and it refuses `global`. pnpm 10 links the working directory globally for
 * a call with no path.
 *
 * @example
 * // Link the package of a folder into the project
 * await ctx.client.call(["pnpm", "link"], {
 *   path: "../other-package",
 * });
 */
export async function pnpmLink(
  input: PnpmLinkInput,
  ctx: ProcedureContext
): Promise<PnpmCommandOutput> {
  const args: string[] = ["link"];

  // Add path if specified
  if (input.path !== undefined) {
    args.push(pnpmArg("path", input.path));
  }

  // Add flags
  if (input.global) args.push("--global");

  return runPnpm(args, input, ctx);
}
