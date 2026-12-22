/**
 * The procedures of the Composer. The page loads only the procedures that run in the browser.
 * Their count follows the core of the client, not the count of the wrapped libraries. When a
 * program names another procedure, the lookup loads the packages of its namespace.
 *
 * The components of the Composer import this module and not `index.ts`, which holds the whole
 * catalog. The build stops when the chunk of the page holds the catalog (refer to
 * `build-time/start-chunks-plugin.ts`).
 */

import browserJson from "./generated/browser-procedures.js";
import { createProcedureLookup, type ProcedureLookup } from "../lib/procedure-lookup";
import type { ProcedureSummary } from "./index";

/** The data of `browser-procedures.js`: the npm name of each package is there by its folder. */
interface BrowserProcedures {
  procedures: ProcedureSummary[];
  packages: Record<string, string>;
}

const browser = browserJson as unknown as BrowserProcedures;

/** The procedures that run in the browser, so the Composer can use them, sorted by key. */
export const browserProcedures: ProcedureSummary[] = browser.procedures;

/** The procedures that the Composer knows, with the load of the others on demand. */
export const composerProcedures: ProcedureLookup = createProcedureLookup(
  browserProcedures.map((procedure) => ({ procedure, packageName: browser.packages[procedure.package] })),
  async (keys) => {
    const [{ loadPackages, packagesOfKey }, { packages }] = await Promise.all([import("./summaries"), import("./packages")]);
    const names = new Map(packages.map((pkg) => [pkg.dir, pkg.name]));
    const wanted = new Set(keys);
    const near = await loadPackages(keys.flatMap(packagesOfKey));
    return near.filter((procedure) => wanted.has(procedure.key)).map((procedure) => ({ procedure, packageName: names.get(procedure.package) }));
  },
);

/** The category of a core procedure, from its tags: "control-flow", "math", "string" and so on. */
export function categoryOf(procedure: ProcedureSummary): string {
  return procedure.tags.find((tag) => tag !== "core") ?? procedure.path[0] ?? "other";
}

/** The category of the procedure at a key, or "other" when the Composer does not have its data. */
export function categoryOfKey(key: string): string {
  const procedure = composerProcedures.get(key);
  return procedure ? categoryOf(procedure) : "other";
}
