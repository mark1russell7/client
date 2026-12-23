/**
 * The procedures of the engine as data. An import of this file registers nothing.
 *
 * - `apps.list`, `apps.read` and `apps.history` read the apps of a workspace.
 * - `apps.save`, `apps.remove`, `apps.removed` and `apps.restore` write an app and keep a removed one.
 * - `apps.propose` keeps a proposal, and `apps.decide` keeps some of its changes.
 * - `apps.publish` makes a version live for the readers, and `apps.unpublish` ends it.
 *
 * `createAppsModule` gives them with the pure procedures of `./module`. Each call has a span and a duration. A refusal is an
 * answer with `ok: false`, and it adds a point to the counter `apps.call.refusals`.
 */

import * as z from "zod";
import { createProcedure, defineModule, RAW_INPUT_TAG, type AnyProcedure, type Effects, type ProcedureContext, type ProcedureModule } from "@procedures/client";
import type { Attributes } from "@opentelemetry/api";
import { appsModule } from "../module.js";
import { APP_NAME_PATTERN } from "../schema.js";
import { APP_CHANGE_LIMIT, APP_LIST_LIMIT, APP_VALUE_LIMIT } from "../size.js";
import { countExtraNeeds, countProblems, countRefusal, observed } from "../telemetry.js";
import { createAppEngine, type AppEngine, type AppOperation, type AppRefusal, type AppsHostOptions } from "./engine.js";

const whole = (min: number): z.ZodNumber => z.number().int().min(min);
const WORKSPACE = z.string().min(1).max(200).describe("The id of the workspace");
const NAME = z.string().regex(new RegExp(APP_NAME_PATTERN)).describe("The name of the app");
const REV = whole(0).describe("The number of the last save, from apps.read");
const HEAD = whole(0).describe("The head version, from apps.read or apps.history");
const MANIFEST = z.looseObject({ format: z.string() });
const CARD = z.object({ title: z.string(), icon: z.string().nullable(), picture: z.string().nullable() });
const PROBLEM = z.object({ pointer: z.string().describe("The JSON Pointer of the bad part of the input"), message: z.string(), code: z.string().optional() });
const STATE = z.enum(["proposed", "draft", "live"]);
const SOURCE = z.enum(["saved", "folder"]);
const DECISION = z.enum(["open", "kept", "dropped"]);

const REFUSAL = z.object({
  ok: z.literal(false),
  code: z.enum(["NOT_FOUND", "FORBIDDEN", "CONFLICT", "INVALID"]),
  problems: z.array(PROBLEM),
  head: z.number().optional().describe("The head version, for a conflict with it"),
  rev: z.number().optional().describe("The number of the last save, for a conflict with it"),
  needs: z.array(z.string()).optional().describe("The keys of the needs that the caller cannot give, or that a publish must name"),
});

const INPUTS = {
  list: z.strictObject({ workspace: WORKSPACE.optional().describe("The id of the workspace. The default is each workspace that you read") }),
  read: z.strictObject({ workspace: WORKSPACE, name: NAME, version: whole(0).optional().describe("The version. The default is the draft for a writer, and the live version for a reader") }),
  save: z.strictObject({ workspace: WORKSPACE, manifest: z.unknown().describe("The manifest of app/1, as JSON"), rev: REV.optional().describe("The number of the last save, from apps.read. A new app gives none") }),
  history: z.strictObject({ workspace: WORKSPACE, name: NAME }),
  propose: z.strictObject({
    workspace: WORKSPACE,
    name: NAME,
    base: HEAD.optional().describe("The head version that you read. A new app can give none"),
    manifest: z.unknown().optional().describe("The next manifest of app/1, as JSON. Give one of manifest, changes and back"),
    changes: z.array(z.unknown()).max(APP_CHANGE_LIMIT).optional().describe("Typed changes to the head version: set, add, remove, edit or rename"),
    back: whole(0).optional().describe("The number of an older version to go back to"),
    note: z.string().max(2000).optional().describe("The reason, for the person who decides"),
  }),
  decide: z.strictObject({
    workspace: WORKSPACE,
    name: NAME,
    number: whole(1).describe("The number of the proposal"),
    head: HEAD,
    keep: z.array(whole(0)).max(APP_VALUE_LIMIT).describe("The positions of the changes to keep, from 0. Each other change is dropped"),
  }),
  publish: z.strictObject({
    workspace: WORKSPACE,
    name: NAME,
    head: HEAD,
    needs: z.array(z.string()).max(APP_LIST_LIMIT).optional().describe("The key of each new need that you accept. A refusal gives the keys"),
    icon: z.string().nullable().optional().describe("One or two characters for the card, or null for none. The default is the last one"),
    picture: z.string().nullable().optional().describe("The path of an image of the host for the card, or null for none. The default is the last one"),
  }),
  unpublish: z.strictObject({ workspace: WORKSPACE, name: NAME, version: whole(0).describe("The live version, from apps.read") }),
  remove: z.strictObject({ workspace: WORKSPACE, name: NAME, rev: REV }),
  removed: z.strictObject({ workspace: WORKSPACE }),
  restore: z.strictObject({ workspace: WORKSPACE, name: NAME, rev: REV.describe("The number of the last save, from apps.removed") }),
} as const satisfies Record<keyof AppEngine, z.ZodType>;

const good = <Shape extends z.ZodRawShape>(shape: Shape) => z.discriminatedUnion("ok", [z.object({ ok: z.literal(true), ...shape }), REFUSAL]);

const OUTPUTS = {
  list: good({
    workspaces: z.array(z.object({ id: z.string(), title: z.string(), write: z.boolean() })),
    apps: z.array(
      z.object({
        workspace: z.string(),
        name: z.string(),
        title: z.string(),
        owner: z.string().nullable(),
        source: SOURCE,
        state: STATE,
        live: z.number().nullable().optional(),
        card: CARD.nullable().optional(),
        rev: z.number().optional(),
        head: z.number().optional(),
        open: z.number().optional().describe("The number of the open proposals"),
        by: z.string().optional(),
        at: z.string().optional(),
      }),
    ),
    unread: z.number().describe("The number of the records that the engine cannot read"),
  }),
  read: good({
    workspace: z.string(),
    name: z.string(),
    source: SOURCE,
    state: STATE,
    manifest: MANIFEST,
    version: z.number().optional(),
    live: z.number().nullable().optional(),
    card: CARD.nullable().optional(),
    rev: z.number().optional(),
    head: z.number().optional(),
    open: z.number().optional(),
    was: z.number().nullable().optional(),
  }),
  save: good({ name: z.string(), rev: z.number(), version: z.number().nullable().describe("The new version, or null when the save changes nothing") }),
  history: good({
    head: z.number(),
    live: z.number().nullable(),
    versions: z.array(z.object({ version: z.number(), at: z.string(), by: z.string(), words: z.array(z.string()) })),
    proposals: z.array(
      z.object({
        number: z.number(),
        base: z.number(),
        at: z.string(),
        by: z.string(),
        note: z.string(),
        words: z.array(z.string()),
        decisions: z.array(DECISION),
        fits: z.array(z.boolean()).optional().describe("For each change of an open proposal: true when it fits the head version"),
        needs: z.array(z.array(z.number())).optional().describe("For each change of an open proposal: the positions of the changes that it needs"),
        always: z.array(z.number()).optional().describe("The positions of the changes that each other change needs"),
        decided: z.object({ at: z.string(), by: z.string(), version: z.number().nullable() }).optional(),
        checks: z.array(z.array(PROBLEM)).optional().describe("For each change of an open proposal: the problems of its part"),
        problems: z.array(PROBLEM).optional().describe("The problems of an open proposal that no change gives"),
      }),
    ),
    canPropose: z.boolean(),
    canDecide: z.boolean(),
  }),
  propose: good({ number: z.number(), base: z.number(), words: z.array(z.string()) }),
  decide: good({ number: z.number(), version: z.number().nullable(), kept: z.number(), dropped: z.number(), rev: z.number() }),
  publish: good({ version: z.number(), card: CARD, needs: z.array(z.string()) }),
  unpublish: good({ was: z.number() }),
  remove: good({ until: z.string() }),
  removed: good({
    apps: z.array(z.object({ name: z.string(), title: z.string(), rev: z.number(), versions: z.number(), by: z.string(), at: z.string(), until: z.string(), daysLeft: z.number() })),
  }),
  restore: good({ rev: z.number() }),
} as const satisfies Record<keyof AppEngine, z.ZodType>;

const READS: Effects = { reads: ["apps"], writes: [], idempotent: true, destructive: false };
const WRITES: Effects = { reads: ["apps"], writes: ["apps"], idempotent: false, destructive: false };

/** The good answer of an operation. */
type Good<Operation extends keyof AppEngine> = Exclude<Awaited<ReturnType<AppEngine[Operation]>>, AppRefusal>;

/** The parts of the procedure of an operation that are not its schemas. */
interface Operation<Name extends keyof AppEngine> {
  readonly description: string;
  readonly args: readonly string[];
  readonly effects: Effects;
  /** The input has data of an app. A ref in it does not start. */
  readonly raw?: true;
  /** The attributes of the span for a good answer: counts and versions, and no name. */
  readonly note: (answer: Good<Name>) => Attributes;
}

const PLACE = ["workspace", "name"] as const;

const OPERATIONS: { readonly [Name in keyof AppEngine]: Operation<Name> } = {
  list: {
    description: "List the apps that you read: the saved apps, the proposed ones and the apps of the host, each with its state",
    args: ["workspace"],
    effects: READS,
    note: ({ apps, workspaces, unread }) => ({ "apps.app.count": apps.length, "apps.workspace.count": workspaces.length, "apps.unread.count": unread }),
  },
  read: {
    description: "Read an app: its manifest and its numbers. A writer gets the draft or an older version, and a reader gets the live version",
    args: PLACE,
    effects: READS,
    note: ({ source, state }) => ({ "apps.source": source, "apps.state": state }),
  },
  save: {
    description: "Save the manifest of an app as a new version. A new app gives no rev. An agent proposes with apps.propose",
    args: ["workspace"],
    effects: WRITES,
    raw: true,
    note: ({ version }) => ({ "apps.version.made": version !== null }),
  },
  history: {
    description: "Give the versions and the proposals of an app, with the words of each change and the problems of each open proposal",
    args: PLACE,
    effects: READS,
    note: ({ versions, proposals }) => ({ "apps.version.count": versions.length, "apps.proposal.count": proposals.length }),
  },
  propose: {
    description: "Propose a change of an app, or a new app, with a manifest, typed changes or an older version. A person decides",
    args: PLACE,
    effects: WRITES,
    raw: true,
    note: ({ words }) => ({ "apps.change.count": words.length }),
  },
  decide: {
    description: "Keep some changes of a proposal and drop the others. The kept changes make a new version",
    args: PLACE,
    effects: WRITES,
    note: ({ kept, dropped, version }) => ({ "apps.change.kept": kept, "apps.change.dropped": dropped, "apps.version.made": version !== null }),
  },
  publish: {
    description: "Make the head version of an app live for its readers. The call names each new need of the app",
    args: PLACE,
    effects: WRITES,
    note: ({ needs }) => ({ "apps.need.count": needs.length }),
  },
  unpublish: { description: "End the live version of an app. Its draft and its versions stay", args: PLACE, effects: WRITES, note: () => ({}) },
  remove: { description: "Remove an app. A person can restore it for some days", args: PLACE, effects: { ...WRITES, destructive: true }, note: () => ({}) },
  removed: { description: "List the removed apps of a workspace that a person can restore, with the days that are left", args: ["workspace"], effects: READS, note: ({ apps }) => ({ "apps.app.count": apps.length }) },
  restore: { description: "Give a removed app back as a draft, with its versions and its proposals", args: PLACE, effects: WRITES, note: () => ({}) },
};

/** This function counts a refusal: its code, the codes of its problems and the kinds of the needs that an agent cannot give. */
function countRefused(method: string, { code, problems, needs = [] }: AppRefusal): void {
  countRefusal(method, code);
  countProblems(method, problems.flatMap((problem) => problem.code ?? []));
  if (code !== "FORBIDDEN") return;
  const count = (kind: string): number => needs.filter((key) => key.startsWith(`${kind}:`)).length;
  countExtraNeeds(method, { power: count("power"), app: count("app"), right: count("right") });
}

function procedureOf<Name extends keyof AppEngine>(engine: AppEngine, name: Name): AnyProcedure {
  const { description, args, effects, raw, note: attributesOf } = OPERATIONS[name] as Operation<Name>;
  const method = `apps.${name}`;
  const run = engine[name] as unknown as AppOperation<unknown, Good<Name>>;
  return createProcedure()
    .path(["apps", name])
    .input(INPUTS[name] as z.ZodType)
    .output(OUTPUTS[name] as z.ZodType)
    .meta({ description, args: [...args], shorts: {}, output: "json", tags: ["apps", ...(raw === true ? [RAW_INPUT_TAG] : [])], effects })
    .handler(async (input: unknown, ctx: ProcedureContext) =>
      observed(method, async (note) => {
        const answer = await run(input, ctx.principal);
        note({ "apps.ok": answer.ok });
        if (answer.ok) note(attributesOf(answer as Good<Name>));
        else {
          note({ "apps.refusal.code": answer.code, "apps.problem.count": answer.problems.length });
          countRefused(method, answer);
        }
        return answer;
      }),
    )
    .build();
}

/** This function gives the procedures of an engine: one for each operation. */
export function engineProcedures(engine: AppEngine): AnyProcedure[] {
  return (Object.keys(OPERATIONS) as (keyof AppEngine)[]).map((name) => procedureOf(engine, name));
}

/**
 * This function gives the module `@procedures/apps` with the engine of a host: the pure procedures and the procedures of the saved apps.
 *
 * ```ts
 * createRegistry(createAppsModule({ store: datastoreAppStore(datastore), workspaces: model }));
 * ```
 *
 * @throws RangeError when a setting of the host is not a positive finite number.
 */
export function createAppsModule(options: AppsHostOptions): ProcedureModule {
  return defineModule("@procedures/apps", [...appsModule.procedures, ...engineProcedures(createAppEngine(options))]);
}
