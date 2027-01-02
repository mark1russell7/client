/**
 * @procedures/pnpm
 *
 * Wraps pnpm commands as procedures using client-shell.
 *
 * @example
 * ```typescript
 * import { Client, createRegistry, LocalTransport } from "@procedures/client";
 * import { pnpmModule } from "@procedures/pnpm/module";
 *
 * const client = new Client(new LocalTransport({ registry: createRegistry(pnpmModule) }));
 *
 * // Install dependencies
 * await client.exec(["pnpm", "install"], {});
 *
 * // Add a package
 * await client.exec(["pnpm", "add"], {
 *   packages: ["lodash"],
 *   dev: true,
 * });
 *
 * // Link a package
 * await client.exec(["pnpm", "link"], {
 *   path: "../other-package",
 * });
 * ```
 */

// Types
export type {
  PnpmInstallInput,
  PnpmAddInput,
  PnpmRemoveInput,
  PnpmLinkInput,
  PnpmRunInput,
  PnpmCommandOutput,
  PnpmJsonOutput,
  PnpmExecInput,
  PnpmListInput,
  PnpmWhyInput,
  PnpmOutdatedInput,
  PnpmUpdateInput,
  PnpmPackInput,
  PnpmStorePathInput,
  PnpmStorePathOutput,
  PnpmExecOutput,
  PnpmListOutput,
  PnpmWhyOutput,
  PnpmOutdatedOutput,
  PnpmUpdateOutput,
  PnpmPackOutput,
} from "./types.js";

export {
  PnpmInstallInputSchema,
  PnpmAddInputSchema,
  PnpmRemoveInputSchema,
  PnpmLinkInputSchema,
  PnpmRunInputSchema,
  PnpmExecInputSchema,
  PnpmListInputSchema,
  PnpmWhyInputSchema,
  PnpmOutdatedInputSchema,
  PnpmUpdateInputSchema,
  PnpmPackInputSchema,
  PnpmStorePathInputSchema,
  PnpmCommandOutputSchema,
  PnpmJsonOutputSchema,
  PnpmStorePathOutputSchema,
} from "./types.js";

// Procedures
export {
  pnpmInstall,
  pnpmAdd,
  pnpmRemove,
  pnpmLink,
  pnpmRun,
  pnpmExec,
  pnpmList,
  pnpmWhy,
  pnpmOutdated,
  pnpmUpdate,
  pnpmPack,
  pnpmStorePath,
} from "./procedures/pnpm/index.js";

// How the procedures find pnpm (no shell): other packages that run pnpm use it too
export { installedPnpmVersion, pnpmErrorCode, resolvePnpm, type PnpmHostOptions } from "./procedures/pnpm/shared.js";

// The telemetry of each command: the operation of the span and the metric, and the lease attribute
export { PNPM_LEASE_ATTRIBUTE, PNPM_OPERATIONS, pnpmOperation, type PnpmOperation } from "./procedures/pnpm/shared.js";

// Registration, and the module of a host with a lease
export { createPnpmModule, registerPnpmProcedures } from "./module.js";
