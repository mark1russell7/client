/**
 * Type definitions of the procedures of this package
 *
 * mark procedure new adds the types of each new procedure here.
 */

import * as z from "zod";
import type { NpmFacts, RepoLag } from "./lag.js";
import type { OsvRow } from "./osv.js";
import { cliToolJsonOutputSchema, cliToolOutputFields, cliToolOutputSchema, type CliToolOutput } from "@procedures/shell/cli";

// =============================================================================
// The result of an npm command
// =============================================================================

/**
 * The result of an npm command: the shared result of a CLI tool (`@procedures/shell/cli`). A
 * failed command does not throw: `success` is false.
 */
export interface NpmCommandOutput extends CliToolOutput {}

/** The result of an npm command that writes JSON: `data` is its parsed standard output. */
export interface NpmJsonOutput extends NpmCommandOutput {
  data?: unknown;
}

const commandFields = cliToolOutputFields("npm");

export const NpmCommandOutputSchema: z.ZodType<NpmCommandOutput> = cliToolOutputSchema("npm");

export const NpmJsonOutputSchema: z.ZodType<NpmJsonOutput> = cliToolJsonOutputSchema("npm");

// The fields that several inputs share
const PACKAGE = z.string().describe("The package, for example zod, @scope/name or zod@4");
const REGISTRY = z.string().optional().describe("The URL of the registry (default: the registry of the npm configuration)");
const OTP = z.string().optional().describe("A one-time password, when the account has two-factor authentication");
const CONFIRM = z.literal(true).describe("Must be true: the call changes the registry for each user of the package");
const CWD = z.string().optional().describe("Working directory");
const TIMEOUT = z.number().optional().describe("Timeout in milliseconds");

// =============================================================================
// npm.view Types - Read the fields of a package of the npm registry
// =============================================================================

export const NpmViewInputSchema: z.ZodObject<{
  package: z.ZodString;
  fields: z.ZodOptional<z.ZodArray<z.ZodString>>;
  registry: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  package: PACKAGE,
  fields: z.array(z.string()).optional().describe("The fields, for example version, dist-tags or versions (default: all)"),
  registry: REGISTRY,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type NpmViewInput = z.infer<typeof NpmViewInputSchema>;

/** The result of npm.view: `data` is the JSON of `npm view --json`. */
export type NpmViewOutput = NpmJsonOutput;

export const NpmViewOutputSchema: z.ZodType<NpmViewOutput> = NpmJsonOutputSchema;

// =============================================================================
// npm.distTags.* Types - The dist-tags of a package
// =============================================================================

export const NpmDistTagsListInputSchema: z.ZodObject<{
  package: z.ZodString;
  registry: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  package: PACKAGE,
  registry: REGISTRY,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type NpmDistTagsListInput = z.infer<typeof NpmDistTagsListInputSchema>;

export interface NpmDistTagsListOutput extends NpmCommandOutput {
  /** Each dist-tag and its version, for example { latest: "1.2.0", next: "2.0.0-beta.1" } */
  tags?: Record<string, string> | undefined;
}

export const NpmDistTagsListOutputSchema: z.ZodType<NpmDistTagsListOutput> = z.looseObject({
  ...commandFields,
  tags: z.record(z.string(), z.string()).optional().describe("Each dist-tag and its version"),
});

export const NpmDistTagsAddInputSchema: z.ZodObject<{
  package: z.ZodString;
  version: z.ZodString;
  tag: z.ZodString;
  confirm: z.ZodLiteral<true>;
  otp: z.ZodOptional<z.ZodString>;
  registry: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  package: z.string().describe("The package, for example zod or @scope/name"),
  version: z.string().describe("The version that gets the tag, for example 1.2.0"),
  tag: z.string().describe("The dist-tag, for example latest or next. It moves from its earlier version"),
  confirm: CONFIRM,
  otp: OTP,
  registry: REGISTRY,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type NpmDistTagsAddInput = z.infer<typeof NpmDistTagsAddInputSchema>;

export type NpmDistTagsAddOutput = NpmCommandOutput;

export const NpmDistTagsAddOutputSchema: z.ZodType<NpmDistTagsAddOutput> = NpmCommandOutputSchema;

export const NpmDistTagsRemoveInputSchema: z.ZodObject<{
  package: z.ZodString;
  tag: z.ZodString;
  confirm: z.ZodLiteral<true>;
  otp: z.ZodOptional<z.ZodString>;
  registry: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  package: z.string().describe("The package, for example zod or @scope/name"),
  tag: z.string().describe("The dist-tag, for example next. npm refuses to remove latest"),
  confirm: CONFIRM,
  otp: OTP,
  registry: REGISTRY,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type NpmDistTagsRemoveInput = z.infer<typeof NpmDistTagsRemoveInputSchema>;

export type NpmDistTagsRemoveOutput = NpmCommandOutput;

export const NpmDistTagsRemoveOutputSchema: z.ZodType<NpmDistTagsRemoveOutput> = NpmCommandOutputSchema;

// =============================================================================
// npm.whoami Types - The user name of the npm registry
// =============================================================================

export const NpmWhoamiInputSchema: z.ZodObject<{
  registry: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  registry: REGISTRY,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type NpmWhoamiInput = z.infer<typeof NpmWhoamiInputSchema>;

export interface NpmWhoamiOutput extends NpmCommandOutput {
  /** The user name, when npm has a login for the registry */
  username?: string | undefined;
}

export const NpmWhoamiOutputSchema: z.ZodType<NpmWhoamiOutput> = z.looseObject({
  ...commandFields,
  username: z.string().optional().describe("The user name, when npm has a login for the registry"),
});

// =============================================================================
// npm.pack Types - A tarball of the package, or a dry run
// =============================================================================

export const NpmPackInputSchema: z.ZodObject<{
  dryRun: z.ZodDefault<z.ZodOptional<z.ZodBoolean>>;
  destination: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  dryRun: z.boolean().optional().default(true).describe("Only list the files of the tarball, and write no tarball (default: true)"),
  destination: z.string().optional().describe("The folder of the tarball (default: the folder of the package)"),
  cwd: z.string().optional().describe("The folder of the package"),
  timeout: TIMEOUT,
});

export type NpmPackInput = z.infer<typeof NpmPackInputSchema>;

/** The result of npm.pack: `data` is the JSON of `npm pack --json`, one entry for the package. */
export type NpmPackOutput = NpmJsonOutput;

export const NpmPackOutputSchema: z.ZodType<NpmPackOutput> = NpmJsonOutputSchema;

// =============================================================================
// npm.deprecate Types - Deprecate versions of a package in the npm registry
// =============================================================================

export const NpmDeprecateInputSchema: z.ZodObject<{
  package: z.ZodString;
  message: z.ZodString;
  confirm: z.ZodLiteral<true>;
  otp: z.ZodOptional<z.ZodString>;
  registry: z.ZodOptional<z.ZodString>;
  cwd: z.ZodOptional<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  package: z.string().describe("The package and the versions, for example my-package@<2.0.0. Without a range: all versions"),
  message: z.string().describe("The message that npm shows at each install of the versions. An empty message removes the deprecation"),
  confirm: CONFIRM,
  otp: OTP,
  registry: REGISTRY,
  cwd: CWD,
  timeout: TIMEOUT,
});

export type NpmDeprecateInput = z.infer<typeof NpmDeprecateInputSchema>;

export type NpmDeprecateOutput = NpmCommandOutput;

export const NpmDeprecateOutputSchema: z.ZodType<NpmDeprecateOutput> = NpmCommandOutputSchema;

// =============================================================================
// npm.lag Types - How far the dependencies of one lockfile are behind
// =============================================================================

const NPM_FACTS: z.ZodType<NpmFacts, NpmFacts> = z.object({
  latest: z.string().describe("The newest version of the package"),
  times: z.record(z.string(), z.string()).describe("The release date of each version, as an ISO 8601 text"),
});

export const NpmLagInputSchema: z.ZodObject<{
  repo: z.ZodString;
  lock: z.ZodUnknown;
  facts: z.ZodRecord<z.ZodString, z.ZodType<NpmFacts, NpmFacts>>;
}> = z.object({
  repo: z.string().describe("The name of the repository, for the row"),
  lock: z.unknown().describe("The pnpm lockfile as data: an object with the key importers"),
  facts: z.record(z.string(), NPM_FACTS).describe("The newest version and the release dates of each package. A package with no entry has the gap unknown"),
});

export type NpmLagInput = z.infer<typeof NpmLagInputSchema>;

/** The result of npm.lag: the counts of the repository, and each dependency that is behind. */
export type NpmLagOutput = RepoLag;

const COUNT = z.number();

export const NpmLagOutputSchema: z.ZodType<NpmLagOutput> = z.looseObject({
  repo: z.string().describe("The name of the repository"),
  deps: COUNT.describe("The dependencies. Each name and version counts one time"),
  current: COUNT.describe("The dependencies at the newest version, or after it"),
  patch: COUNT.describe("The dependencies that are a patch step behind"),
  minor: COUNT.describe("The dependencies that are a minor step behind"),
  major: COUNT.describe("The dependencies that are a major step behind. Before 1.0.0 a minor step counts as major"),
  unknown: COUNT.describe("The dependencies with no facts"),
  lagDaysSum: COUNT.describe("The sum of the days of lag"),
  behind: z
    .array(
      z.looseObject({
        importer: z.string(),
        name: z.string(),
        type: z.enum(["dependencies", "devDependencies", "optionalDependencies"]),
        specifier: z.string(),
        version: z.string(),
        latest: z.string().nullable(),
        gap: z.enum(["current", "patch", "minor", "major", "ahead", "unknown"]),
        days: z.number().nullable(),
      }),
    )
    .describe("The dependencies that are behind, the most days first"),
});

// =============================================================================
// npm.advisories Types - The security advisories of packages from OSV
// =============================================================================

export const NpmAdvisoriesInputSchema: z.ZodObject<{
  packages: z.ZodArray<z.ZodString>;
  timeout: z.ZodOptional<z.ZodNumber>;
}> = z.object({
  packages: z.array(z.string()).min(1).describe("The names of the packages, for example minimist or @scope/name. A name has no version"),
  timeout: z.number().int().positive().optional().describe("The time limit of each request in milliseconds (default: 30000)"),
});

export type NpmAdvisoriesInput = z.infer<typeof NpmAdvisoriesInputSchema>;

export interface NpmAdvisoriesOutput {
  /** One row for each package. An empty list of ids: OSV knows no advisory. */
  advisories: OsvRow[];
}

export const NpmAdvisoriesOutputSchema: z.ZodType<NpmAdvisoriesOutput> = z.object({
  advisories: z
    .array(
      z.object({
        package: z.string().describe("The name of the package"),
        ids: z.array(z.string()).describe("The ids of the advisories of all versions, for example GHSA-... An empty list: OSV knows no advisory"),
      }),
    )
    .describe("One row for each package, in the order of the input"),
});
