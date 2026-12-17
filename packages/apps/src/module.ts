/**
 * The procedures of @procedures/apps as data. Importing this file registers nothing.
 *
 * - `apps.check` checks a manifest of `app/1` and gives each problem with the path of its field.
 * - `apps.describe` gives what an app has: its shapes, the powers that each shape can have, its operations, roles and needs.
 * - `apps.ofArtifact` reads the `artifact.json` of a folder as a manifest, and names each field that it did not map.
 *
 * Each procedure is pure: it reads nothing and writes nothing. Each call has a span, a duration and a count of problems or gaps.
 */

import * as z from "zod";
import {
  createProcedure,
  defineModule,
  registerModules,
  PROCEDURE_REGISTRY,
  PURE_EFFECTS,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import { appOfArtifact, type ArtifactApp } from "./artifact.js";
import { checkApp, describeApp, type AppNode } from "./check.js";
import { AppsError } from "./errors.js";
import { countGaps, countProblems, observed } from "./telemetry.js";
import type { AppCheck, AppDescription, AppManifest } from "./types.js";

// =============================================================================
// Schemas
// =============================================================================

const manifest = z.unknown().describe("The manifest of app/1, as JSON");

/** The part of another app that the check reads: its name and the names of the apps that it needs. */
const appNode = z.looseObject({
  identity: z.looseObject({ name: z.string() }),
  needs: z.looseObject({ apps: z.array(z.looseObject({ name: z.string() })) }),
});

const problem = z.object({
  code: z.string().describe("The code of the problem, for example unknown-shape or cycle"),
  path: z.array(z.union([z.string(), z.number()])).describe("The path of the bad field"),
  pointer: z.string().describe("The JSON Pointer of the bad field"),
  message: z.string(),
});

const AppsCheckInputSchema = z.object({
  manifest,
  apps: z.array(appNode).optional().describe("The manifests of the other apps that the platform knows. Each dependency must name one of them"),
});

const AppsCheckOutputSchema = z.object({
  ok: z.boolean().describe("True when the manifest has no problem"),
  problems: z.array(problem),
});

const AppsDescribeInputSchema = z.object({ manifest });

const AppsDescribeOutputSchema = z.object({
  name: z.string(),
  title: z.string(),
  owner: z.string(),
  version: z.string(),
  shapes: z.array(
    z.object({
      name: z.string(),
      kind: z.string(),
      version: z.number().int(),
      stored: z.boolean(),
      fields: z.number().int(),
      canHave: z.array(z.string()).describe("The powers that the shape can have"),
      has: z.array(z.string()).describe("The powers that the app gives to the shape"),
    }),
  ),
  operations: z.array(z.string()),
  roles: z.array(z.string()),
  powers: z.array(z.string()),
  scheduled: z.array(z.string()).describe("The operations that the platform starts at a time"),
  apps: z.array(z.string()),
  ungranted: z.array(z.string()).describe("The operations that no grant lets a role call"),
  keepDays: z.number().int().nullable(),
  upgrades: z.number().int(),
});

const AppsOfArtifactInputSchema = z.object({
  artifact: z.unknown().describe("The value of artifact.json, as JSON"),
  folder: z.string().describe("The name of the folder. It is the name of the app"),
});

const AppsOfArtifactOutputSchema = z.object({
  manifest: z.looseObject({ format: z.string() }).describe("The manifest of app/1. apps.check accepts it"),
  gaps: z.array(
    z.object({
      code: z.enum(["no-place", "missing", "bad-value"]),
      path: z.array(z.union([z.string(), z.number()])).describe("The path of the field in artifact.json"),
      pointer: z.string().describe("The JSON Pointer of the field in artifact.json"),
      target: z.string().optional().describe("The JSON Pointer of the part of the manifest that has a stand-in or no value"),
      message: z.string(),
    }),
  ),
});

/** The input of `apps.check`. */
export interface AppsCheckInput {
  /** The manifest of `app/1`, as JSON. */
  readonly manifest: unknown;
  /** The other apps that the platform knows. Each dependency must name one of them. */
  readonly apps?: readonly AppNode[] | undefined;
}

/** The input of `apps.describe`. */
export interface AppsDescribeInput {
  /** The manifest of `app/1`, as JSON. */
  readonly manifest: unknown;
}

/** The input of `apps.ofArtifact`. */
export interface AppsOfArtifactInput {
  /** The value of `artifact.json`, as JSON. */
  readonly artifact?: unknown;
  /** The name of the folder. It is the name of the app. */
  readonly folder: string;
}

// =============================================================================
// Handlers
// =============================================================================

/** The handler of `apps.check`. */
export function appsCheck(input: AppsCheckInput): Promise<AppCheck> {
  return observed("apps.check", (note) => {
    const result = checkApp(input.manifest, { apps: input.apps ?? [] });
    note({ "apps.ok": result.ok, "apps.problem.count": result.problems.length });
    countProblems("apps.check", result.problems.map((found) => found.code));
    return result;
  });
}

/** The handler of `apps.describe`. A manifest with a problem gives an `AppsError` with the code `INVALID_MANIFEST`. */
export function appsDescribe(input: AppsDescribeInput): Promise<AppDescription> {
  return observed("apps.describe", (note) => {
    const result = checkApp(input.manifest);
    if (!result.ok) {
      const first = result.problems[0]!;
      throw new AppsError(
        "INVALID_MANIFEST",
        `The manifest has ${result.problems.length} problems. The first is at "${first.pointer}": ${first.message}`,
        result.problems,
      );
    }
    const description = describeApp(input.manifest as AppManifest);
    note({ "apps.shape.count": description.shapes.length, "apps.operation.count": description.operations.length });
    return description;
  });
}

/** The handler of `apps.ofArtifact`. */
export function appsOfArtifact(input: AppsOfArtifactInput): Promise<ArtifactApp> {
  return observed("apps.ofArtifact", (note) => {
    const app = appOfArtifact(input.artifact, input.folder);
    note({ "apps.gap.count": app.gaps.length, "apps.shape.count": app.manifest.shapes.length, "apps.operation.count": app.manifest.operations.length });
    countGaps("apps.ofArtifact", app.gaps.map((gap) => gap.code));
    return app;
  });
}

// =============================================================================
// Procedures
// =============================================================================

const appsCheckProcedure = createProcedure()
  .path(["apps", "check"])
  .input(AppsCheckInputSchema)
  .output(AppsCheckOutputSchema)
  .meta({
    description: "Check a manifest of app/1: the schema, the names, the powers, the upgrades and the cycles of dependencies",
    tags: ["apps", "manifest", "check"],
    args: ["manifest"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input: AppsCheckInput) => (await appsCheck(input)) as z.infer<typeof AppsCheckOutputSchema>)
  .build();

const appsDescribeProcedure = createProcedure()
  .path(["apps", "describe"])
  .input(AppsDescribeInputSchema)
  .output(AppsDescribeOutputSchema)
  .meta({
    description: "Describe an app of app/1: its shapes and their powers, its operations, roles, needs and upgrades",
    tags: ["apps", "manifest"],
    args: ["manifest"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input: AppsDescribeInput) => (await appsDescribe(input)) as z.infer<typeof AppsDescribeOutputSchema>)
  .build();

const appsOfArtifactProcedure = createProcedure()
  .path(["apps", "ofArtifact"])
  .input(AppsOfArtifactInputSchema)
  .output(AppsOfArtifactOutputSchema)
  .meta({
    description: "Read the artifact.json of a folder as a manifest of app/1, and name each field that has no place in it",
    tags: ["apps", "manifest"],
    args: ["artifact", "folder"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input: AppsOfArtifactInput) => (await appsOfArtifact(input)) as unknown as z.infer<typeof AppsOfArtifactOutputSchema>)
  .build();

export const appsModule: ProcedureModule = defineModule("@procedures/apps", [appsCheckProcedure, appsDescribeProcedure, appsOfArtifactProcedure]);

export default appsModule;

/**
 * This function registers the procedures of @procedures/apps in a registry. The default is the
 * global registry.
 */
export function registerAppsProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [appsModule]);
}
