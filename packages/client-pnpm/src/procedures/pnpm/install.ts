/**
 * pnpm.install procedure
 *
 * Install packages using pnpm.
 */

import type { ProcedureContext } from "@procedures/client";
import { pnpmArg, runPnpm, selectionArgs, type PnpmHostOptions } from "./shared.js";
import type { PnpmInstallInput, PnpmCommandOutput } from "../../types.js";

/**
 * Install packages using pnpm
 *
 * With `options.lease`, the lease of the host runs the command.
 *
 * @example
 * // Install all dependencies from package.json
 * await client.call(["pnpm", "install"], {});
 *
 * @example
 * // Install specific packages as dev dependencies
 * await client.call(["pnpm", "install"], {
 *   packages: ["vitest", "@types/node"],
 *   dev: true,
 * });
 */
export async function pnpmInstall(
  input: PnpmInstallInput,
  ctx: ProcedureContext,
  options: PnpmHostOptions = {}
): Promise<PnpmCommandOutput> {
  {
    if (input.frozen && input.noFrozen) throw new Error("pnpm.install takes frozen or noFrozen, and not the two.");
    const args: string[] = [...selectionArgs(input), "install"];

    // Add packages if specified
    if (input.packages && input.packages.length > 0) {
      args.push(...input.packages.map((p) => pnpmArg("package", p)));
    }

    // Add flags
    if (input.dev) args.push("--save-dev");
    if (input.frozen) args.push("--frozen-lockfile");
    if (input.noFrozen) args.push("--no-frozen-lockfile");
    if (input.offline) args.push("--offline");
    if (input.preferOffline) args.push("--prefer-offline");
    if (input.ignoreScripts) args.push("--ignore-scripts");
    if (input.lockfileOnly) args.push("--lockfile-only");

    return runPnpm(args, input, ctx, options);
  }
}
