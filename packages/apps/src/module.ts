/**
 * The procedures of @procedures/apps as data. Importing this file registers nothing.
 *
 * - `apps.check` checks a manifest of `app/1` and gives each problem with the path of its field.
 * - `apps.describe` gives what an app has: its shapes, the powers that each shape can have, its operations, roles and needs.
 * - `apps.ofArtifact` reads the `artifact.json` of a folder as a manifest, and names each field that it did not map.
 * - `apps.families` gives the procedure families of the SDK, with the schemas of the procedures that the host has.
 * - `apps.rightsOfCall` gives the rights of a call of an app, and the procedures that they permit.
 * - `apps.checkNeeds` gives the needs of a proposal of an agent that the saved app does not have, and the least needs.
 * - `apps.diff` gives the typed changes from one manifest to another (the entry `/changes`).
 * - `apps.applyChanges` applies typed changes to a manifest, or gives the problem of the first change that does not fit.
 * - `apps.checkInstructions` checks a text of instructions that has no manifest.
 * - `apps.nextSteps` gives two or three changes that a person can ask an agent for, with no call of a model.
 *
 * Each procedure writes nothing. `apps.families`, `apps.check` and `apps.rightsOfCall` read the registry of the call, and the others read nothing. Each call has a span, a duration and a count of problems, gaps or extra needs.
 */

import * as z from "zod";
import {
  createProcedure,
  defineModule,
  describeRegistry,
  loadAllIn,
  registerModules,
  PROCEDURE_REGISTRY,
  PURE_EFFECTS,
  REGISTRY_READ_EFFECTS,
  type ProcedureContext,
  type ProcedureModule,
  type ProcedureRegistry,
} from "@procedures/client";
import { appOfArtifact, type ArtifactApp } from "./artifact.js";
import { applyAppChanges, diffApps, readAppDoc, type AppChange, type AppChangeProblem } from "./changes.js";
import { checkApp, describeApp, type AppNode } from "./check.js";
import { AppsError } from "./errors.js";
import { appRightsOf, rightsOfCall, servedFamilies, type AppRights, type ServedFamily } from "./families.js";
import { APP_CHANGE_LIMIT, APP_LIST_LIMIT, sizeProblem } from "./size.js";
import { checkNeeds, extraCount, type NeedsCheck } from "./needs.js";
import { MAX_NEXT_STEPS, nextSteps, type NextStep } from "./next-steps.js";
import { instructionsProblem } from "./style.js";
import { countExtraNeeds, countGaps, countProblems, observed } from "./telemetry.js";
import type { AppCheck, AppDescription, AppManifest, AppNeeds, AppSource } from "./types.js";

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
  source: z.enum(["folder", "saved"]).optional().describe("The source of the manifest. A saved app can have no components and no procedures. The default is folder"),
  open: z.array(z.string()).max(APP_LIST_LIMIT).optional().describe("The names of the procedures that the host opens to an app. The default is each procedure of apps.families"),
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
  rights: z.array(z.string()).describe("The rights that the app needs"),
  components: z.array(z.string()).describe("The names of the components of the app"),
  procedures: z.array(z.string()).describe("The names of the procedures of the app"),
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

const AppsFamiliesInputSchema = z.object({});

const AppsFamiliesOutputSchema = z.object({
  families: z.array(
    z.object({
      name: z.string(),
      title: z.string(),
      procedures: z.array(
        z.object({
          name: z.string(),
          right: z.string().describe("The right that a call needs, for example tables.read"),
          served: z.boolean().describe("True when this host has the procedure and shows it to the caller"),
          description: z.string().optional(),
          input: z.unknown().optional().describe("The JSON Schema of the input"),
          output: z.unknown().optional().describe("The JSON Schema of the output"),
        }),
      ),
    }),
  ),
});

const AppsRightsOfCallInputSchema = z.object({
  needs: z.looseObject({ rights: z.array(z.string()).optional() }).describe("The needs part of the manifest of the app"),
  callerRights: z.array(z.string()).describe("The rights of the caller, for example tables.read"),
});

const AppsRightsOfCallOutputSchema = z.object({
  rights: z.array(z.string()).describe("The rights that the app needs and the caller has"),
  procedures: z.array(z.string()).describe("The procedures of the families that the rights permit"),
});

// The objects are strict: the check refuses a kind of need that it does not know, so no need passes with no rule
const needs = z.strictObject({
  powers: z.record(z.string(), z.array(z.string())).describe("The line of each power, with the names of its shapes or operations"),
  apps: z.array(z.strictObject({ name: z.string(), version: z.string().describe("The range of versions") })),
  rights: z.array(z.string()).optional(),
});

const AppsCheckNeedsInputSchema = z.object({
  needs: needs.describe("The needs part of the manifest of the proposal"),
  saved: needs.optional().describe("The needs of the saved app. Give none for a new app or a removed app"),
});

const AppsCheckNeedsOutputSchema = z.object({
  ok: z.boolean().describe("True when the proposal has no extra need"),
  least: needs.describe("Each need of the proposal that the saved app has too"),
  extra: needs.required().describe("Each need of the proposal that the saved app does not have"),
  message: z.string().optional().describe("The words of the refusal"),
});

const changeProblem = z.object({
  pointer: z.string().describe("The JSON Pointer of the bad part of the input"),
  message: z.string(),
});

const AppsDiffInputSchema = z.object({
  before: manifest.describe("The first manifest of app/1, as JSON"),
  after: manifest.describe("The second manifest of app/1, as JSON"),
});

const AppsDiffOutputSchema = z.object({
  ok: z.boolean().describe("True when the two manifests have a diff"),
  changes: z.array(z.looseObject({ op: z.string() })).describe("The changes from the first manifest to the second one. An apply of them to the first one gives the second one"),
  problems: z.array(changeProblem).describe("The problems of the two manifests. The pointer starts with /before or /after"),
});

const AppsApplyChangesInputSchema = z.object({
  manifest: manifest.describe("The manifest of app/1 that the changes apply to, as JSON"),
  changes: z.array(z.unknown()).max(APP_CHANGE_LIMIT).describe(`The changes, in order: set, add, remove, edit or rename. One call takes ${APP_CHANGE_LIMIT} changes at most`),
});

const AppsApplyChangesOutputSchema = z.object({
  ok: z.boolean().describe("True when each change fits"),
  manifest: z.looseObject({ format: z.string() }).nullable().describe("The manifest after the changes, or null when a change does not fit"),
  problems: z.array(changeProblem).describe("The problem of the first change that does not fit, of the size of the changes or of their result, or of the manifest. The pointer starts with /changes or /manifest"),
});

const AppsNextStepsInputSchema = z.object({
  manifest,
  workflows: z
    .array(z.object({ operation: z.string().describe("The name of the operation that the workflow gives"), title: z.string() }))
    .max(APP_LIST_LIMIT)
    .optional()
    .describe("The saved workflows that the app can use"),
});

const AppsNextStepsOutputSchema = z.object({
  ok: z.boolean().describe("True when the manifest has the form of app/1"),
  steps: z
    .array(z.object({ title: z.string().describe("The words of the button"), text: z.string().describe("The full ask for the agent") }))
    .max(MAX_NEXT_STEPS)
    .describe("The next steps, the gaps of the app first"),
  problems: z.array(changeProblem).describe("The problems of the manifest. The pointer starts with /manifest"),
});

const AppsCheckInstructionsInputSchema = z.object({
  text: z.string().describe("The text of the instructions"),
});

const AppsCheckInstructionsOutputSchema = z.object({
  ok: z.boolean().describe("True when a manifest can have this text as its instructions"),
  problem: z.string().nullable().describe("The problem of the text in words, or null for a good text"),
});

/** The input of `apps.checkInstructions`. */
export interface AppsCheckInstructionsInput {
  /** The text of the instructions. */
  readonly text: string;
}

/** The output of `apps.checkInstructions`. */
export interface AppsCheckInstructionsOutput {
  /** This value is true when a manifest can have this text as its instructions. */
  readonly ok: boolean;
  /** The problem of the text in words, or `null` for a good text. */
  readonly problem: string | null;
}

/** The input of `apps.nextSteps`. */
export interface AppsNextStepsInput {
  /** The manifest of `app/1`, as JSON. */
  readonly manifest: unknown;
  /** The saved workflows that the app can use. */
  readonly workflows?: readonly { readonly operation: string; readonly title: string }[] | undefined;
}

/** The output of `apps.nextSteps`. */
export interface AppsNextStepsOutput {
  /** This value is true when the manifest has the form of `app/1`. */
  readonly ok: boolean;
  /** Two or three next steps, or none for a manifest with a problem. */
  readonly steps: readonly NextStep[];
  /** The problems of the manifest. The pointer starts with `/manifest`. */
  readonly problems: readonly AppChangeProblem[];
}

/** The input of `apps.diff`. */
export interface AppsDiffInput {
  /** The first manifest of `app/1`, as JSON. */
  readonly before: unknown;
  /** The second manifest of `app/1`, as JSON. */
  readonly after: unknown;
}

/** The output of `apps.diff`. */
export interface AppsDiffOutput {
  /** This value is true when the two manifests have a diff. */
  readonly ok: boolean;
  /** The changes from the first manifest to the second one. */
  readonly changes: readonly AppChange[];
  /** The problems of the two manifests. The pointer starts with `/before` or `/after`. */
  readonly problems: readonly AppChangeProblem[];
}

/** The input of `apps.applyChanges`. */
export interface AppsApplyChangesInput {
  /** The manifest of `app/1` that the changes apply to, as JSON. */
  readonly manifest: unknown;
  /** The changes, in order. One call takes `APP_CHANGE_LIMIT` (1000) changes at most. */
  readonly changes: readonly unknown[];
}

/** The output of `apps.applyChanges`. */
export interface AppsApplyChangesOutput {
  /** This value is true when each change fits. */
  readonly ok: boolean;
  /** The manifest after the changes, or `null` when a change does not fit. */
  readonly manifest: AppManifest | null;
  /** The problem of the first change that does not fit, of the size of the changes or of their result, or of the manifest. */
  readonly problems: readonly AppChangeProblem[];
}

/** This function puts a part name before the pointer of each problem, for example `/before`. */
const under = (part: string, problems: readonly AppChangeProblem[]): AppChangeProblem[] => problems.map((problem) => ({ pointer: `/${part}${problem.pointer}`, message: problem.message }));

/** The input of `apps.check`. */
export interface AppsCheckInput {
  /** The manifest of `app/1`, as JSON. */
  readonly manifest: unknown;
  /** The other apps that the platform knows. Each dependency must name one of them. */
  readonly apps?: readonly AppNode[] | undefined;
  /** The source of the manifest. The default is `folder`. A `saved` app can have no code parts. */
  readonly source?: AppSource | undefined;
  /** The names of the procedures that the host opens to an app. The default is each procedure of the families. */
  readonly open?: readonly string[] | undefined;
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

/** The output of `apps.families`. */
export interface AppsFamiliesOutput {
  /** The families, each with its procedures. */
  readonly families: readonly ServedFamily[];
}

/** The input of `apps.rightsOfCall`. */
export interface AppsRightsOfCallInput {
  /** The needs part of the manifest of the app. */
  readonly needs: { readonly rights?: readonly string[] | undefined };
  /** The names of the rights of the caller. */
  readonly callerRights: readonly string[];
}

/** The output of `apps.rightsOfCall`. */
export interface AppsRightsOfCallOutput {
  /** The rights that the app needs and the caller has. */
  readonly rights: readonly string[];
  /** The names of the procedures of the families that the rights permit. */
  readonly procedures: readonly string[];
}

/** The input of `apps.checkNeeds`. */
export interface AppsCheckNeedsInput {
  /** The needs part of the manifest of the proposal. */
  readonly needs: AppNeeds;
  /** The needs of the saved app. A new app and a removed app give none. */
  readonly saved?: AppNeeds | undefined;
}

// =============================================================================
// Handlers
// =============================================================================

/**
 * This function gives the rights of an app for the registry of a call: the list of this package, and the right that each
 * procedure of the registry carries. A procedure that the host does not expose to the caller adds no name.
 */
async function rightsIn(ctx: ProcedureContext | undefined): Promise<AppRights> {
  const registry = ctx?.registry ?? PROCEDURE_REGISTRY;
  // A lazy registry loads each package first, as for `procedure.manifest`
  await loadAllIn(registry);
  const expose = ctx?.expose;
  return appRightsOf(registry.getAll().filter((procedure) => expose === undefined || expose(procedure.path)));
}

/** The handler of `apps.check`. */
export function appsCheck(input: AppsCheckInput, ctx?: ProcedureContext): Promise<AppCheck> {
  return observed("apps.check", async (note) => {
    const appRights = await rightsIn(ctx);
    const result = checkApp(input.manifest, { apps: input.apps ?? [], source: input.source, open: input.open === undefined ? undefined : new Set(input.open), appRights });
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

/** The handler of `apps.families`. It describes only the procedures that the host exposes to the caller. */
export function appsFamilies(_input: unknown, ctx?: ProcedureContext): Promise<AppsFamiliesOutput> {
  return observed("apps.families", async (note) => {
    const registry = ctx?.registry ?? PROCEDURE_REGISTRY;
    const appRights = await rightsIn(ctx);
    const families = servedFamilies(describeRegistry(registry, ctx?.expose === undefined ? {} : { expose: ctx.expose }).procedures, appRights);
    const procedures = families.flatMap((family) => family.procedures);
    note({ "apps.family.count": families.length, "apps.procedure.count": procedures.length, "apps.procedure.served": procedures.filter((procedure) => procedure.served).length });
    return { families };
  });
}

/** The handler of `apps.rightsOfCall`. The rights that the procedures of the registry carry count too. */
export function appsRightsOfCall(input: AppsRightsOfCallInput, ctx?: ProcedureContext): Promise<AppsRightsOfCallOutput> {
  return observed("apps.rightsOfCall", async (note) => {
    const rights = rightsOfCall({ rights: input.needs.rights ?? [] }, input.callerRights);
    const procedures = (await rightsIn(ctx)).proceduresOfRights(rights);
    note({ "apps.need.count": input.needs.rights?.length ?? 0, "apps.right.count": rights.length, "apps.procedure.count": procedures.length });
    return { rights, procedures };
  });
}

/** The handler of `apps.checkNeeds`. */
export function appsCheckNeeds(input: AppsCheckNeedsInput): Promise<NeedsCheck> {
  return observed("apps.checkNeeds", (note) => {
    const result = checkNeeds({ needs: input.needs }, input.saved);
    const { extra } = result;
    note({ "apps.ok": result.ok, "apps.need.extra.count": extraCount(extra) });
    countExtraNeeds("apps.checkNeeds", {
      power: extraCount({ powers: extra.powers, apps: [], rights: [] }),
      app: extra.apps.length,
      right: extra.rights.length,
    });
    return result;
  });
}

/** The handler of `apps.diff`. A manifest that `readAppDoc` refuses gives its problems, not an error. */
export function appsDiff(input: AppsDiffInput): Promise<AppsDiffOutput> {
  return observed("apps.diff", (note) => {
    const before = readAppDoc(input.before);
    const after = readAppDoc(input.after);
    const problems = [...(before.tag === "err" ? under("before", before.error) : []), ...(after.tag === "err" ? under("after", after.error) : [])];
    const changes = before.tag === "ok" && after.tag === "ok" ? diffApps(before.value, after.value) : [];
    note({ "apps.ok": problems.length === 0, "apps.problem.count": problems.length, "apps.change.count": changes.length });
    countProblems("apps.diff", problems.map(() => "manifest"));
    return { ok: problems.length === 0, changes, problems };
  });
}

/**
 * The handler of `apps.applyChanges`. A change that does not fit gives its problem, not an error. A result that is too large
 * for `readAppDoc` also gives a problem, because no later call could read it.
 */
export function appsApplyChanges(input: AppsApplyChangesInput): Promise<AppsApplyChangesOutput> {
  return observed("apps.applyChanges", (note) => {
    const read = readAppDoc(input.manifest);
    const applied = read.tag === "ok" ? applyAppChanges(read.value, input.changes as readonly AppChange[]) : undefined;
    const large = applied?.tag === "ok" ? sizeProblem(applied.value) : undefined;
    const problems =
      read.tag === "err"
        ? under("manifest", read.error)
        : applied?.tag === "err"
          ? applied.error
          : large !== undefined
            ? [{ pointer: "/changes", message: `The manifest after the changes is too large. At "${large.pointer}": ${large.message}` }]
            : [];
    note({ "apps.ok": problems.length === 0, "apps.problem.count": problems.length, "apps.change.count": input.changes.length });
    countProblems("apps.applyChanges", problems.map(() => (read.tag === "err" ? "manifest" : "change")));
    return { ok: problems.length === 0, manifest: applied?.tag === "ok" && large === undefined ? applied.value : null, problems };
  });
}

/** The handler of `apps.checkInstructions`. A bad text gives its problem, not an error. */
export function appsCheckInstructions(input: AppsCheckInstructionsInput): Promise<AppsCheckInstructionsOutput> {
  return observed("apps.checkInstructions", (note) => {
    const problem = instructionsProblem(input.text) ?? null;
    note({ "apps.ok": problem === null, "apps.problem.count": problem === null ? 0 : 1 });
    countProblems("apps.checkInstructions", problem === null ? [] : ["instructions"]);
    return { ok: problem === null, problem };
  });
}

/** The handler of `apps.nextSteps`. A manifest that `readAppDoc` refuses gives its problems, not an error. */
export function appsNextSteps(input: AppsNextStepsInput): Promise<AppsNextStepsOutput> {
  return observed("apps.nextSteps", (note) => {
    const read = readAppDoc(input.manifest);
    const problems = read.tag === "err" ? under("manifest", read.error) : [];
    const steps = read.tag === "ok" ? nextSteps(read.value, input.workflows) : [];
    note({ "apps.ok": problems.length === 0, "apps.problem.count": problems.length, "apps.step.count": steps.length });
    countProblems("apps.nextSteps", problems.map(() => "manifest"));
    return { ok: problems.length === 0, steps, problems };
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
    description: "Check a manifest of app/1: the schema, the names, the powers, the upgrades, the cycles of dependencies and the code parts",
    tags: ["apps", "manifest", "check"],
    args: ["manifest"],
    shorts: {},
    output: "json",
    effects: REGISTRY_READ_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: AppsCheckInput, ctx?: ProcedureContext) => (await appsCheck(input, ctx)) as z.infer<typeof AppsCheckOutputSchema>)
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
    appRight: "apps.read",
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
    appRight: "apps.read",
  })
  .handler(async (input: AppsOfArtifactInput) => (await appsOfArtifact(input)) as unknown as z.infer<typeof AppsOfArtifactOutputSchema>)
  .build();

const appsFamiliesProcedure = createProcedure()
  .path(["apps", "families"])
  .input(AppsFamiliesInputSchema)
  .output(AppsFamiliesOutputSchema)
  .meta({
    description: "Give the procedure families that an app can use, with the right and the schemas of each procedure",
    tags: ["apps", "rights"],
    args: [],
    shorts: {},
    output: "json",
    effects: REGISTRY_READ_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: unknown, ctx?: ProcedureContext) => (await appsFamilies(input, ctx)) as z.infer<typeof AppsFamiliesOutputSchema>)
  .build();

const appsRightsOfCallProcedure = createProcedure()
  .path(["apps", "rightsOfCall"])
  .input(AppsRightsOfCallInputSchema)
  .output(AppsRightsOfCallOutputSchema)
  .meta({
    description: "Give the rights of a call of an app: the rights that the app needs and the caller has, with the procedures that they permit",
    tags: ["apps", "rights"],
    args: ["needs"],
    shorts: {},
    output: "json",
    effects: REGISTRY_READ_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: AppsRightsOfCallInput, ctx?: ProcedureContext) => (await appsRightsOfCall(input, ctx)) as z.infer<typeof AppsRightsOfCallOutputSchema>)
  .build();

const appsCheckNeedsProcedure = createProcedure()
  .path(["apps", "checkNeeds"])
  .input(AppsCheckNeedsInputSchema)
  .output(AppsCheckNeedsOutputSchema)
  .meta({
    description: "Check the needs of a proposal of an agent: it can add no power, app or right beyond the saved app",
    tags: ["apps", "rights", "check"],
    args: ["needs"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: z.infer<typeof AppsCheckNeedsInputSchema>) => (await appsCheckNeeds(input as AppsCheckNeedsInput)) as unknown as z.infer<typeof AppsCheckNeedsOutputSchema>)
  .build();

const appsDiffProcedure = createProcedure()
  .path(["apps", "diff"])
  .input(AppsDiffInputSchema)
  .output(AppsDiffOutputSchema)
  .meta({
    description: "Give the typed changes from one manifest of app/1 to another: the fields, the power lines and the items of each list",
    tags: ["apps", "manifest", "changes"],
    args: ["before", "after"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: AppsDiffInput) => (await appsDiff(input)) as unknown as z.infer<typeof AppsDiffOutputSchema>)
  .build();

const appsApplyChangesProcedure = createProcedure()
  .path(["apps", "applyChanges"])
  .input(AppsApplyChangesInputSchema)
  .output(AppsApplyChangesOutputSchema)
  .meta({
    description: "Apply typed changes to a manifest of app/1 in order, or give the problem of the first change that does not fit",
    tags: ["apps", "manifest", "changes"],
    args: ["manifest", "changes"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: AppsApplyChangesInput) => (await appsApplyChanges(input)) as unknown as z.infer<typeof AppsApplyChangesOutputSchema>)
  .build();

const appsCheckInstructionsProcedure = createProcedure()
  .path(["apps", "checkInstructions"])
  .input(AppsCheckInstructionsInputSchema)
  .output(AppsCheckInstructionsOutputSchema)
  .meta({
    description: "Check a text of instructions that has no manifest, with the rule of the field instructions of app/1",
    tags: ["apps", "check"],
    args: ["text"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: AppsCheckInstructionsInput) => appsCheckInstructions(input))
  .build();

const appsNextStepsProcedure = createProcedure()
  .path(["apps", "nextSteps"])
  .input(AppsNextStepsInputSchema)
  .output(AppsNextStepsOutputSchema)
  .meta({
    description: "Give two or three changes that a person can ask an agent for after a change of an app: the gaps of the app first",
    tags: ["apps", "manifest"],
    args: ["manifest"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
    appRight: "apps.read",
  })
  .handler(async (input: AppsNextStepsInput) => (await appsNextSteps(input)) as unknown as z.infer<typeof AppsNextStepsOutputSchema>)
  .build();

export const appsModule: ProcedureModule = defineModule("@procedures/apps", [
  appsCheckProcedure,
  appsDescribeProcedure,
  appsOfArtifactProcedure,
  appsFamiliesProcedure,
  appsRightsOfCallProcedure,
  appsCheckNeedsProcedure,
  appsDiffProcedure,
  appsApplyChangesProcedure,
  appsNextStepsProcedure,
  appsCheckInstructionsProcedure,
]);

export default appsModule;

/**
 * This function registers the procedures of @procedures/apps in a registry. The default is the
 * global registry.
 */
export function registerAppsProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [appsModule]);
}
