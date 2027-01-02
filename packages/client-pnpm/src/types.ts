/**
 * Type definitions for client-pnpm procedures
 *
 * client-pnpm wraps pnpm commands as procedures using client-shell.
 */

import * as z from "zod";
import { cliToolJsonOutputSchema, cliToolOutputSchema, type CliToolOutput } from "@procedures/shell/cli";

// =============================================================================
// Shared Output Type
// =============================================================================

/** The result of a pnpm command: the shared result of a CLI tool (`@procedures/shell/cli`). */
export interface PnpmCommandOutput extends CliToolOutput {}

/** The result of a pnpm command that writes JSON: `data` is its parsed standard output. */
export interface PnpmJsonOutput extends PnpmCommandOutput {
  /** The parsed JSON of the standard output. It is absent when the output is not JSON. */
  data?: unknown;
}

// =============================================================================
// The selection of the workspace packages (roadmap R41)
// =============================================================================

/** `--filter=<selector>` for each selector: pnpm runs the command in the packages that match. */
const FILTER = z
  .array(z.string())
  .optional()
  .describe("Run in the workspace packages that these pnpm selectors match, for example @scope/app or ./packages/** (--filter)");

/** `--recursive`: pnpm runs the command in each package of the workspace. */
const RECURSIVE = z.boolean().optional().describe("Run in each package of the workspace (--recursive)");

/** `--fail-if-no-match`: without it, pnpm gives success when the selectors match no package. */
const FAIL_IF_NO_MATCH = z
  .boolean()
  .optional()
  .describe("Fail when the filter matches no package (--fail-if-no-match). Without it, pnpm then does nothing and gives success");

/** The folder in which pnpm starts. */
const CWD = z.string().optional().describe("Working directory");

/** The time limit, with the rule of `shell.run`: a negative number is refused. */
const TIMEOUT = z.number().min(0).optional().describe("Timeout in milliseconds. At the timeout, pnpm and its children end. 0 is no limit");

/** `--prod`: pnpm takes the kinds that the options name, so the two options together give the two kinds. */
const PROD = z.boolean().optional().describe("Only the dependencies, not the dev dependencies (--prod). With dev: the two kinds");

/** `--dev`, for a command that reads or updates the dependencies. */
const DEV = z.boolean().optional().describe("Only the dev dependencies (--dev). With prod: the two kinds");

// =============================================================================
// pnpm.install Types
// =============================================================================

export const PnpmInstallInputSchema: z.ZodObject<{
  packages: z.ZodOptional<z.ZodArray<z.ZodString>>;
  dev: z.ZodOptional<z.ZodBoolean>;
  frozen: z.ZodOptional<z.ZodBoolean>;
  noFrozen: z.ZodOptional<z.ZodBoolean>;
  offline: z.ZodOptional<z.ZodBoolean>;
  preferOffline: z.ZodOptional<z.ZodBoolean>;
  ignoreScripts: z.ZodOptional<z.ZodBoolean>;
  lockfileOnly: z.ZodOptional<z.ZodBoolean>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).optional().describe("Packages to install. If not provided, installs from package.json"),
  dev: z.boolean().optional().describe("Save the packages as dev dependencies (--save-dev). It needs packages"),
  frozen: z.boolean().optional().describe("Use frozen lockfile (--frozen-lockfile)"),
  noFrozen: z.boolean().optional().describe("Change the lockfile when it does not fit package.json, also in CI (--no-frozen-lockfile). With packages, pnpm does this without the option"),
  offline: z.boolean().optional().describe("Read the packages from the store only, and fail for a package that is not there (--offline)"),
  preferOffline: z.boolean().optional().describe("Ask the registry only for the data that the store does not have (--prefer-offline)"),
  ignoreScripts: z.boolean().optional().describe("Start no lifecycle script (--ignore-scripts)"),
  lockfileOnly: z.boolean().optional().describe("Write the lockfile, and change no node_modules (--lockfile-only)"),
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
})
  .refine((input) => !(input.frozen === true && input.noFrozen === true), { message: "pnpm.install takes frozen or noFrozen, and not the two", path: ["noFrozen"] })
  .refine((input) => !(input.dev === true && (input.packages ?? []).length === 0), { message: "pnpm.install takes dev only with packages: it saves them as dev dependencies", path: ["dev"] });

export type PnpmInstallInput = z.infer<typeof PnpmInstallInputSchema>;

// =============================================================================
// pnpm.add Types
// =============================================================================

export const PnpmAddInputSchema: z.ZodObject<{
  packages: z.ZodArray<z.ZodString>;
  dev: z.ZodOptional<z.ZodBoolean>;
  global: z.ZodOptional<z.ZodBoolean>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).min(1).describe("Packages to add"),
  dev: z.boolean().optional().describe("Save as dev dependency"),
  global: z.boolean().optional().describe("Install globally"),
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmAddInput = z.infer<typeof PnpmAddInputSchema>;

// =============================================================================
// pnpm.remove Types
// =============================================================================

export const PnpmRemoveInputSchema: z.ZodObject<{
  packages: z.ZodArray<z.ZodString>;
  global: z.ZodOptional<z.ZodBoolean>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).min(1).describe("Packages to remove"),
  global: z.boolean().optional().describe("Remove from global"),
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmRemoveInput = z.infer<typeof PnpmRemoveInputSchema>;

// =============================================================================
// pnpm.link Types
// =============================================================================

export const PnpmLinkInputSchema: z.ZodObject<{
  path: z.ZodOptional<z.ZodString>;
  global: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  path: z.string().optional().describe("The path of the package to link. pnpm 12 needs it. Without a path, pnpm 10 links the working directory globally"),
  global: z.boolean().optional().describe("Link globally (--global), for pnpm 10 and older. pnpm 12 refuses the option"),
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmLinkInput = z.infer<typeof PnpmLinkInputSchema>;

// =============================================================================
// pnpm.run Types
// =============================================================================

export const PnpmRunInputSchema: z.ZodObject<{
  script: z.ZodString;
  args: z.ZodOptional<z.ZodArray<z.ZodString>>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  script: z.string().describe("Script name to run"),
  args: z.array(z.string()).optional().describe("Additional arguments to pass to the script"),
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmRunInput = z.infer<typeof PnpmRunInputSchema>;

// =============================================================================
// pnpm.store.path Types - Get pnpm store path for snapshot/restore
// =============================================================================

export const PnpmStorePathInputSchema: z.ZodObject<{
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  cwd: z.string().optional().describe("Working directory (affects store path on some configurations)"),
  timeout: TIMEOUT,
});

export type PnpmStorePathInput = z.infer<typeof PnpmStorePathInputSchema>;

export interface PnpmStorePathOutput {
  /** Absolute path to the pnpm store */
  path: string;
  /** Whether store exists */
  exists: boolean;
  /** Platform (win32, darwin, linux) */
  platform: string;
  /** True when pnpm gave the path. False: pnpm gave no path, and `path` is the default path of the platform */
  success: boolean;
  /** The exit code of pnpm */
  exitCode: number;
  /** The standard error of pnpm: the reason of a failure */
  stderr: string;
}

// Output schemas (roadmap 2.1). Loose objects: a field that a schema does not name stays in the
// result (a strict schema would remove it when the output is validated).

/** The result of a pnpm command: each command with no JSON output gives it. */
export const PnpmCommandOutputSchema: z.ZodType<PnpmCommandOutput> = cliToolOutputSchema("pnpm");

export const PnpmStorePathOutputSchema: z.ZodType<PnpmStorePathOutput> = z.looseObject({
  path: z.string().describe("The absolute path of the pnpm store"),
  exists: z.boolean().describe("True when the store folder exists"),
  platform: z.string().describe("The platform (win32, darwin, linux)"),
  success: z.boolean().describe("True when pnpm gave the path. False: pnpm gave no path, and path is the default path of the platform"),
  exitCode: z.number().describe("The exit code of pnpm"),
  stderr: z.string().describe("The standard error of pnpm: the reason of a failure"),
});

/** The result of a pnpm command that writes JSON: list, why, outdated and pack give it. */
export const PnpmJsonOutputSchema: z.ZodType<PnpmJsonOutput> = cliToolJsonOutputSchema("pnpm");

// =============================================================================
// pnpm.exec Types - Run a program of the dependencies (roadmap R41)
// =============================================================================

export const PnpmExecInputSchema: z.ZodObject<{
  command: z.ZodString;
  args: z.ZodOptional<z.ZodArray<z.ZodString>>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  command: z.string().describe("The program, for example tsc or eslint. pnpm finds it in node_modules/.bin"),
  args: z.array(z.string()).optional().describe("The arguments of the program. No shell reads them"),
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmExecInput = z.infer<typeof PnpmExecInputSchema>;

export type PnpmExecOutput = PnpmCommandOutput;

export const PnpmExecOutputSchema: z.ZodType<PnpmExecOutput> = PnpmCommandOutputSchema;

// =============================================================================
// pnpm.list Types - The installed packages as JSON (roadmap R41)
// =============================================================================

export const PnpmListInputSchema: z.ZodObject<{
  packages: z.ZodOptional<z.ZodArray<z.ZodString>>;
  depth: z.ZodOptional<z.ZodNumber>;
  prod: z.ZodOptional<z.ZodBoolean>;
  dev: z.ZodOptional<z.ZodBoolean>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).optional().describe("List only these packages (names or patterns)"),
  depth: z.number().int().min(0).optional().describe("The depth of the dependency tree (default: 0, the direct dependencies)"),
  prod: PROD,
  dev: DEV,
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmListInput = z.infer<typeof PnpmListInputSchema>;

export type PnpmListOutput = PnpmJsonOutput;

export const PnpmListOutputSchema: z.ZodType<PnpmListOutput> = PnpmJsonOutputSchema;

// =============================================================================
// pnpm.why Types - Why a package is installed (roadmap R41)
// =============================================================================

export const PnpmWhyInputSchema: z.ZodObject<{
  packages: z.ZodArray<z.ZodString>;
  depth: z.ZodOptional<z.ZodNumber>;
  prod: z.ZodOptional<z.ZodBoolean>;
  dev: z.ZodOptional<z.ZodBoolean>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).min(1).describe("The packages (names or patterns)"),
  depth: z.number().int().min(0).optional().describe("The depth of the dependency tree"),
  prod: PROD,
  dev: DEV,
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmWhyInput = z.infer<typeof PnpmWhyInputSchema>;

export type PnpmWhyOutput = PnpmJsonOutput;

export const PnpmWhyOutputSchema: z.ZodType<PnpmWhyOutput> = PnpmJsonOutputSchema;

// =============================================================================
// pnpm.outdated Types - The outdated packages (roadmap R41)
// =============================================================================

export const PnpmOutdatedInputSchema: z.ZodObject<{
  packages: z.ZodOptional<z.ZodArray<z.ZodString>>;
  prod: z.ZodOptional<z.ZodBoolean>;
  dev: z.ZodOptional<z.ZodBoolean>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).optional().describe("Examine only these packages (names or patterns)"),
  prod: PROD,
  dev: DEV,
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmOutdatedInput = z.infer<typeof PnpmOutdatedInputSchema>;

export type PnpmOutdatedOutput = PnpmJsonOutput;

export const PnpmOutdatedOutputSchema: z.ZodType<PnpmOutdatedOutput> = PnpmJsonOutputSchema;

// =============================================================================
// pnpm.update Types - Update packages (roadmap R41)
// =============================================================================

export const PnpmUpdateInputSchema: z.ZodObject<{
  packages: z.ZodOptional<z.ZodArray<z.ZodString>>;
  latest: z.ZodOptional<z.ZodBoolean>;
  prod: z.ZodOptional<z.ZodBoolean>;
  dev: z.ZodOptional<z.ZodBoolean>;
  filter: z.ZodOptional<z.ZodArray<z.ZodString>>;
  recursive: z.ZodOptional<z.ZodBoolean>;
  failIfNoMatch: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).optional().describe("Update only these packages (names or patterns). Default: all"),
  latest: z.boolean().optional().describe("Update to the latest versions, also out of the ranges of package.json (--latest)"),
  prod: PROD,
  dev: DEV,
  filter: FILTER,
  recursive: RECURSIVE,
  failIfNoMatch: FAIL_IF_NO_MATCH,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type PnpmUpdateInput = z.infer<typeof PnpmUpdateInputSchema>;

export type PnpmUpdateOutput = PnpmCommandOutput;

export const PnpmUpdateOutputSchema: z.ZodType<PnpmUpdateOutput> = PnpmCommandOutputSchema;

// =============================================================================
// pnpm.pack Types - A tarball of the package (roadmap R41)
// =============================================================================

export const PnpmPackInputSchema: z.ZodObject<{
  destination: z.ZodOptional<z.ZodString>;
  dryRun: z.ZodOptional<z.ZodBoolean>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  destination: z.string().optional().describe("The folder of the tarball (default: the folder of the package)"),
  dryRun: z.boolean().optional().describe("Give the files of the tarball, and write no tarball (--dry-run, default: false)"),
  cwd: z.string().optional().describe("The folder of the package"),
  timeout: TIMEOUT,
});

export type PnpmPackInput = z.infer<typeof PnpmPackInputSchema>;

export type PnpmPackOutput = PnpmJsonOutput;

export const PnpmPackOutputSchema: z.ZodType<PnpmPackOutput> = PnpmJsonOutputSchema;
