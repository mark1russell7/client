/**
 * npm.advisories procedure
 *
 * Read the ids of the security advisories of npm packages from OSV. Each request goes through `http.request`, so it has
 * the host policy, the size limit and the span of that procedure.
 */

import type { ProcedureContext } from "@procedures/client";
import type { HttpRequestInput, HttpRequestOutput } from "@procedures/http";
import { assertExistingPackageName } from "../../measures/shared.js";
import { readOsvAdvisories } from "../../osv.js";
import type { NpmAdvisoriesInput, NpmAdvisoriesOutput } from "../../types.js";

/**
 * Read the ids of the security advisories of npm packages from OSV
 *
 * @example
 * ```typescript
 * const { advisories } = await client.call(["npm", "advisories"], { packages: ["minimist", "@scope/name"] });
 * ```
 */
export async function npmAdvisories(input: NpmAdvisoriesInput, ctx: ProcedureContext): Promise<NpmAdvisoriesOutput> {
  // OSV gives no advisory for a name that cannot exist, and the package then looks safe
  input.packages.forEach(assertExistingPackageName);
  const advisories = await readOsvAdvisories(async (url, init) => {
    const response = await ctx.client.call<HttpRequestInput, HttpRequestOutput>(["http", "request"], { url, ...init, redirect: "error", timeoutMs: input.timeout });
    return { status: response.status, text: async () => String(response.body) };
  }, input.packages);
  return { advisories };
}
