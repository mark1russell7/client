/**
 * The engine of the saved apps: it reads, checks, saves, proposes, publishes and removes an app from its record.
 *
 * - The host gives the store, the model of the workspaces and the functions that know its own facts. The engine keeps no state.
 * - Each write is one commit of the store over the record that the engine read. After a lost race the engine reads again and decides again.
 * - A caller with no read of a workspace gets the answer of an absent workspace. A reader sees only what is live.
 * - An agent proposes, and a person decides. An agent gives an app no need that the saved app does not have.
 * - A refusal is an answer with a code and problems. A store that fails, or gives a bad document, is an error.
 * - The code of a folder app runs only when the host gives `code`. It has only the rights that the app and the caller both have.
 */

import { conflictOf, decide, decideProblemText } from "@mark1russell7/coeval/versions";
import { isRecord } from "@mark1russell7/optional/read";
import { pointerText } from "@mark1russell7/optional/schema";
import { subjectOf as accessSubjectOf, type AccessSubject } from "@procedures/access";
import { canIn, workspaceById, type WorkspaceModel, type WorkspaceSubject } from "@procedures/access/workspaces";
import { InvocationError, pathToKey, type Principal } from "@procedures/client";
import { withinBudget, type BudgetClock } from "@procedures/client/observed";
import { APP_CHANGES, appChangeText, applyAppChanges, diffApps, emptyApp, readAppChange, readAppDoc, type AppChange } from "../changes.js";
import { asApp } from "../app-context.js";
import { checkApp } from "../check.js";
import { isGranted, operationWrites, rightsOfHost } from "../code.js";
import { DEFAULT_APP_RIGHTS } from "../families.js";
import { checkNeeds } from "../needs.js";
import { observedCode } from "../telemetry.js";
import type { AppManifest, AppSource } from "../types.js";
import { appFileOf, copyNameOf, readAppText, type AppFile } from "./carry.js";
import { historyRows, manifestAt, openChecks, proposalDoc, versionDoc, type AppProposalDoc, type AppProposalRow, type AppVersionDoc, type AppVersionRow, type ManifestProblem } from "./history.js";
import { anchored, withoutDropped } from "./links.js";
import { placeProblems, type AppWorkspaceFacts } from "./parts.js";
import { previewOfApp, type AppPreview, type AppPreviewAt } from "./preview.js";
import { cardOf, needKeys, newNeeds, unnamedNeeds, type AppCard, type NeedKey } from "./publish.js";
import { AppCodeError, AppCodeTimeout, AppStoreCallError, AppStoreError } from "./errors.js";
import { roleViewOf } from "./role-view.js";
import { APP_CODE_PATH, AppScopeRefusal, procedureOfFactory, runAppProcedure, type AppCallContext, type AppCodeHost, type AppScope } from "./scope.js";
import { guardedStore, storeBudget, storedApp, storedApps, storedHistory, storedProposals, storeGuard, type AppBookmark, type AppRecord, type AppStore } from "./store.js";

/** The most open proposals of one app. */
export const MAX_OPEN_PROPOSALS = 100;

/** The days that a removed app stays in the store, when the host gives no number. */
export const REMOVED_DAYS = 60;

/** The most characters of the bookmark of a version. */
export const MAX_BOOKMARK = 80;

/** The time budget of an own procedure of an app in milliseconds, when the host gives no number. */
export const CODE_BUDGET_MS = 30_000;

/** The times that the engine does a write again after a lost race. */
const WRITE_TRIES = 3;

const DAY_MS = 86_400_000;

/** The settings of the host of the engine. */
export interface AppsHostOptions {
  /** The store of the apps. */
  readonly store: AppStore;
  /** The model of the workspaces, or a function that gives it. The engine asks the function at each call. */
  readonly workspaces: WorkspaceModel | (() => WorkspaceModel | Promise<WorkspaceModel>);
  /** The subject of the principal of a call. The default is `subjectOf` of `@procedures/access`. */
  readonly subjectOf?: ((principal: Principal | undefined) => AccessSubject) | undefined;
  /** The apps of a workspace that are folders of the host. They are live, and the engine does not write them. */
  readonly folders?: ((workspace: string) => readonly AppManifest[] | Promise<readonly AppManifest[]>) | undefined;
  /** The check of the host for a manifest that passes the check of this package. A `code` is a fixed word, because a metric has it. */
  readonly check?: ((manifest: AppManifest, workspace: string) => readonly ManifestProblem[]) | undefined;
  /**
   * The facts of a workspace for the preview of an app: its tables, its workflows and the addresses of the parts. The default
   * is a workspace with no table. The host gives only facts that the principal can read.
   */
  readonly facts?: ((app: AppFactsPlace, principal: Principal | undefined) => AppWorkspaceFacts | Promise<AppWorkspaceFacts>) | undefined;
  /** The host of the code of the folder apps. With no such host, `apps.call` and `apps.callWrite` refuse each call. */
  readonly code?: AppCodeHost | undefined;
  /** The days that a removed app stays. The default is 60. */
  readonly removedDays?: number | undefined;
  /** The time budget of each call of the store and of the host, in milliseconds. The default is 5000. */
  readonly storeBudgetMs?: number | undefined;
  /**
   * The time budget of an own procedure of an app, in milliseconds. The default is 30000. After it the caller gets an
   * `AppCodeTimeout`, the signal of the handler aborts, and the client of the handler sends no more calls.
   */
  readonly codeBudgetMs?: number | undefined;
  /** The timer of the time budgets. The default is the timer of the platform. */
  readonly storeClock?: BudgetClock | undefined;
  /** The time in milliseconds. The default is `Date.now`. */
  readonly clock?: (() => number) | undefined;
}

/** The code of a refusal. `NOT_FOUND` is also the answer for a part that the caller cannot read. */
export type AppRefusalCode = "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "INVALID";

/** An answer that is a refusal. The engine wrote nothing. */
export interface AppRefusal {
  /** This value is false for a refusal. */
  readonly ok: false;
  /** The code of the refusal. */
  readonly code: AppRefusalCode;
  /** The problems, each with a JSON Pointer to the bad part of the input. */
  readonly problems: readonly ManifestProblem[];
  /** The head version, for a conflict with it. */
  readonly head?: number;
  /** The number of the last save, for a conflict with it. */
  readonly rev?: number;
  /** The keys of the needs that the caller cannot give, or that a publish must name. */
  readonly needs?: readonly NeedKey[];
}

/** The state of an app: it only has proposals, it has a draft and no live version, or it is live. */
export type AppState = "proposed" | "draft" | "live";

/** The place of an app: its workspace and its name. */
export interface AppPlace {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The name of the app. */
  readonly name: string;
}

/** The app of a request for facts. A draft of a new app has no name. */
export interface AppFactsPlace {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The name of the app, when it has one. */
  readonly name?: string;
  /** `folder` for an app of the host. A folder app keeps its own records, so a table of the workspace is not its table. */
  readonly source: AppSource;
}

/** The input of `apps.list`. */
export interface AppsListInput {
  /** The id of the workspace. The default is each workspace that the caller reads. */
  readonly workspace?: string | undefined;
}

/** One app in the answer of `apps.list`. A reader gets no field of the draft. */
export interface AppRow extends AppPlace {
  /** The title of the app. An app that only has proposals has its name here. */
  readonly title: string;
  /** The owner of the app, or null for an app that only has proposals. */
  readonly owner: string | null;
  /** `saved` for an app of the store, and `folder` for an app of the host. */
  readonly source: "saved" | "folder";
  /** The state of the app. */
  readonly state: AppState;
  /** The live version, or null. */
  readonly live?: number | null;
  /** The card of the last publish, or null. */
  readonly card?: AppCard | null;
  /** The number of the last save. */
  readonly rev?: number;
  /** The head version. */
  readonly head?: number;
  /** The number of the open proposals. */
  readonly open?: number;
  /** The person of the last save, or of the first proposal. */
  readonly by?: string;
  /** The time of the last save, or of the first proposal. */
  readonly at?: string;
}

/** The answer of `apps.list`. */
export interface AppsListAnswer {
  readonly ok: true;
  /** The workspaces of the answer. `write` is true when the caller can write there. */
  readonly workspaces: readonly { readonly id: string; readonly title: string; readonly write: boolean }[];
  /** The apps, in the order of the workspaces and of the names. */
  readonly apps: readonly AppRow[];
  /** The number of the records that do not pass the check of the store. Only a writer gets the number. */
  readonly unread: number;
}

/** The input of `apps.read`. */
export interface AppsReadInput extends AppPlace {
  /** The version. The default is the draft for a writer, and the live version for a reader. */
  readonly version?: number | undefined;
}

/** The answer of `apps.read`. A reader gets no field of the draft. */
export interface AppsReadAnswer extends AppPlace {
  readonly ok: true;
  /** `saved` for an app of the store, and `folder` for an app of the host. */
  readonly source: "saved" | "folder";
  /** The state of the app. */
  readonly state: AppState;
  /** The manifest of the version. */
  readonly manifest: AppManifest;
  /** The version of the manifest. A read of the draft has none. */
  readonly version?: number;
  /** The live version, or null. */
  readonly live?: number | null;
  /** The card of the last publish, or null. */
  readonly card?: AppCard | null;
  /** The number of the last save. The next save names it. */
  readonly rev?: number;
  /** The head version. A proposal, a decide and a publish name it. */
  readonly head?: number;
  /** The number of the open proposals. */
  readonly open?: number;
  /** The version that was live before, or null. */
  readonly was?: number | null;
}

/** The input of `apps.save`. */
export interface AppsSaveInput {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The manifest of `app/1`, as JSON. Its identity has the name of the app. */
  readonly manifest: unknown;
  /** The number of the save that the writer read. A new app gives none. */
  readonly rev?: number | undefined;
}

/** The answer of `apps.save`. */
export interface AppsSaveAnswer {
  readonly ok: true;
  /** The name of the app. */
  readonly name: string;
  /** The number of this save. */
  readonly rev: number;
  /** The new version, or null when the save changes nothing. */
  readonly version: number | null;
}

/** The input of `apps.history`. */
export type AppsHistoryInput = AppPlace;

/** One proposal in the answer of `apps.history`. An open proposal has the problems of its result. */
export interface AppHistoryProposal extends AppProposalRow {
  /** For each change of an open proposal: the problems of its part. */
  readonly checks?: readonly (readonly ManifestProblem[])[];
  /** The problems of an open proposal that no change gives. */
  readonly problems?: readonly ManifestProblem[];
}

/** One version in the answer of `apps.history`. */
export interface AppHistoryVersion extends AppVersionRow {
  /** The bookmark that a person gave the version. */
  readonly bookmark?: Omit<AppBookmark, "version">;
}

/** The answer of `apps.history`. A reader gets the live version and empty lists. */
export interface AppsHistoryAnswer {
  readonly ok: true;
  /** The head version. A reader gets the live version. */
  readonly head: number;
  /** The live version, or null. */
  readonly live: number | null;
  /** The versions, the newest first. */
  readonly versions: readonly AppHistoryVersion[];
  /** The proposals: the open ones first, and the newest first. */
  readonly proposals: readonly AppHistoryProposal[];
  /** This value is true when the caller can propose. */
  readonly canPropose: boolean;
  /** This value is true when the caller can decide. */
  readonly canDecide: boolean;
}

/** The input of `apps.propose`: a manifest, typed changes or an older version. */
export interface AppsProposeInput extends AppPlace {
  /** The head version that the writer read. A new app can give none. */
  readonly base?: number | undefined;
  /** The next manifest of `app/1`, as JSON. */
  readonly manifest?: unknown;
  /** Typed changes to the head version. */
  readonly changes?: readonly unknown[] | undefined;
  /** The number of an older version to go back to. */
  readonly back?: number | undefined;
  /** The reason, for the person who decides. */
  readonly note?: string | undefined;
}

/** The answer of `apps.propose`. */
export interface AppsProposeAnswer {
  readonly ok: true;
  /** The number of the proposal. */
  readonly number: number;
  /** The version that the proposal is against. */
  readonly base: number;
  /** The words of each change. */
  readonly words: readonly string[];
}

/** The input of `apps.decide`. */
export interface AppsDecideInput extends AppPlace {
  /** The number of the proposal. */
  readonly number: number;
  /** The head version that the person read. */
  readonly head: number;
  /** The positions of the changes to keep. Each other change is dropped. */
  readonly keep: readonly number[];
}

/** The answer of `apps.decide`. */
export interface AppsDecideAnswer {
  readonly ok: true;
  /** The number of the proposal. */
  readonly number: number;
  /** The new version, or null when the decide makes none. */
  readonly version: number | null;
  /** The count of the kept changes. */
  readonly kept: number;
  /** The count of the dropped changes. */
  readonly dropped: number;
  /** The number of the last save. */
  readonly rev: number;
}

/** The input of `apps.publish`. */
export interface AppsPublishInput extends AppPlace {
  /** The head version that the person read. This version goes live. */
  readonly head: number;
  /** The key of each new need that the person accepts. */
  readonly needs?: readonly string[] | undefined;
  /** The new icon of the card, or null for none. The default is the last one. */
  readonly icon?: string | null | undefined;
  /** The new picture of the card, or null for none. The default is the last one. */
  readonly picture?: string | null | undefined;
}

/** The answer of `apps.publish`. */
export interface AppsPublishAnswer {
  readonly ok: true;
  /** The live version. */
  readonly version: number;
  /** The card of the live version. */
  readonly card: AppCard;
  /** The keys of the needs that the last live version did not have. */
  readonly needs: readonly NeedKey[];
}

/** The input of `apps.unpublish`. */
export interface AppsUnpublishInput extends AppPlace {
  /** The live version that the person read. */
  readonly version: number;
}

/** The answer of `apps.unpublish`. */
export interface AppsUnpublishAnswer {
  readonly ok: true;
  /** The version that was live. */
  readonly was: number;
}

/** The input of `apps.remove` and of `apps.restore`. */
export interface AppsRevInput extends AppPlace {
  /** The number of the save that the person read. */
  readonly rev: number;
}

/** The answer of `apps.remove`. */
export interface AppsRemoveAnswer {
  readonly ok: true;
  /** The time until which a person can restore the app. */
  readonly until: string;
}

/** The input of `apps.removed`. */
export interface AppsRemovedInput {
  /** The id of the workspace. */
  readonly workspace: string;
}

/** One removed app that a person can restore. */
export interface RemovedApp {
  /** The name of the app. */
  readonly name: string;
  /** The title of the app. */
  readonly title: string;
  /** The number of the last save. `apps.restore` names it. */
  readonly rev: number;
  /** The count of the versions. */
  readonly versions: number;
  /** The person who removed the app. */
  readonly by: string;
  /** The time of the remove. */
  readonly at: string;
  /** The time until which a person can restore the app. */
  readonly until: string;
  /** The days that are left, a part of a day as one day. */
  readonly daysLeft: number;
}

/** The answer of `apps.removed`. */
export interface AppsRemovedAnswer {
  readonly ok: true;
  /** The removed apps, in the order of their names. */
  readonly apps: readonly RemovedApp[];
}

/** The answer of `apps.restore`. */
export interface AppsRestoreAnswer {
  readonly ok: true;
  /** The number of the save that the restore made. */
  readonly rev: number;
}

/** The input of `apps.preview`: the name of an app, a manifest that is not saved, or the two. */
export interface AppsPreviewInput {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The name of the app. A manifest of a new app gives none. */
  readonly name?: string | undefined;
  /** The version. The default is the last version that the caller reads. */
  readonly version?: number | undefined;
  /** A manifest of `app/1` that is not saved, as JSON. */
  readonly manifest?: unknown;
  /** The role that sees the preview. The default is the whole app. */
  readonly role?: string | undefined;
}

/** The answer of `apps.preview`. */
export interface AppsPreviewAnswer extends AppPreview {
  readonly ok: true;
}

/** The input of `apps.call` and of `apps.callWrite`. */
export interface AppsCallInput extends AppPlace {
  /** The name of the operation. The app has a procedure of its own with this name. */
  readonly operation: string;
  /** The input of the procedure. */
  readonly input?: unknown;
}

/** The answer of `apps.call` and of `apps.callWrite`. */
export interface AppsCallAnswer {
  readonly ok: true;
  /** The output of the procedure. A stream gives its last item. */
  readonly output?: unknown;
}

/** The input of `apps.download`. */
export type AppsDownloadInput = AppsReadInput;

/** The answer of `apps.download`. */
export interface AppsDownloadAnswer extends AppFile {
  readonly ok: true;
}

/** The input of `apps.import`. */
export interface AppsImportInput {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The text of the file of an app. */
  readonly text: string;
  /** The name of the new app. The default is the name in the text. */
  readonly name?: string | undefined;
}

/** The input of `apps.copy`. */
export interface AppsCopyInput extends AppPlace {
  /** The id of the workspace of the copy. The default is the workspace of the app. */
  readonly to?: string | undefined;
  /** The name of the copy. The default is the name of the app and `-copy`, with a number when the workspace has that name. */
  readonly as?: string | undefined;
  /** The title of the copy. The default is the title of the app and `(copy)`. */
  readonly title?: string | undefined;
}

/** The answer of `apps.copy`. */
export interface AppsCopyAnswer extends AppPlace {
  readonly ok: true;
  /** The number of the save. */
  readonly rev: number;
  /** The first version of the copy. */
  readonly version: number;
}

/** The input of `apps.bookmark`. */
export interface AppsBookmarkInput extends AppPlace {
  /** The number of the version. */
  readonly version: number;
  /** The title of the bookmark. An empty title removes the bookmark. */
  readonly title: string;
}

/** The answer of `apps.bookmark`. */
export interface AppsBookmarkAnswer {
  readonly ok: true;
  /** The bookmark, or null when the call removed it. */
  readonly bookmark: AppBookmark | null;
}

/** An operation that runs the code of an app. The context has the client of the caller, because each call of the code goes through it. */
export type AppCallOperation = (input: AppsCallInput, principal: Principal | undefined, context: AppCallContext) => Promise<AppsCallAnswer | AppRefusal>;

/** One operation of the engine: it takes the input and the principal of the call. */
export type AppOperation<Input, Answer> = (input: Input, principal?: Principal) => Promise<Answer | AppRefusal>;

/** The operations of the engine. Each one is the procedure `apps.<name>`. */
export interface AppEngine {
  /** This operation gives the apps that the caller reads. */
  readonly list: AppOperation<AppsListInput, AppsListAnswer>;
  /** This operation gives one app: the draft or an older version for a writer, and the live version for a reader. */
  readonly read: AppOperation<AppsReadInput, AppsReadAnswer>;
  /** This operation saves the manifest of an app as a new version. */
  readonly save: AppOperation<AppsSaveInput, AppsSaveAnswer>;
  /** This operation gives the versions and the proposals of an app. */
  readonly history: AppOperation<AppsHistoryInput, AppsHistoryAnswer>;
  /** This operation keeps a proposal for an app. */
  readonly propose: AppOperation<AppsProposeInput, AppsProposeAnswer>;
  /** This operation keeps some changes of a proposal, and drops the others. */
  readonly decide: AppOperation<AppsDecideInput, AppsDecideAnswer>;
  /** This operation makes the head version live. */
  readonly publish: AppOperation<AppsPublishInput, AppsPublishAnswer>;
  /** This operation ends the live version. */
  readonly unpublish: AppOperation<AppsUnpublishInput, AppsUnpublishAnswer>;
  /** This operation removes an app. The store keeps it for some days. */
  readonly remove: AppOperation<AppsRevInput, AppsRemoveAnswer>;
  /** This operation gives the removed apps that a person can restore. */
  readonly removed: AppOperation<AppsRemovedInput, AppsRemovedAnswer>;
  /** This operation gives a removed app back as a draft. */
  readonly restore: AppOperation<AppsRevInput, AppsRestoreAnswer>;
  /** This operation gives what a page shows of an app: at a version, as one of its roles, or of a new manifest. */
  readonly preview: AppOperation<AppsPreviewInput, AppsPreviewAnswer>;
  /** This operation runs the own procedure of a folder app for an operation that writes nothing. */
  readonly call: AppCallOperation;
  /** This operation runs the own procedure of a folder app for an operation that writes. */
  readonly callWrite: AppCallOperation;
  /** This operation gives the file of an app: its manifest as JSON. */
  readonly download: AppOperation<AppsDownloadInput, AppsDownloadAnswer>;
  /** This operation saves the file of an app as a new app. */
  readonly import: AppOperation<AppsImportInput, AppsSaveAnswer>;
  /** This operation saves a copy of an app that the caller reads as a new app. */
  readonly copy: AppOperation<AppsCopyInput, AppsCopyAnswer>;
  /** This operation gives a version a title, or removes it. */
  readonly bookmark: AppOperation<AppsBookmarkInput, AppsBookmarkAnswer>;
}

/** The caller of an operation in one workspace that the caller reads. */
interface Caller {
  readonly workspace: string;
  /** The id of the person or of the agent, for the documents. */
  readonly by: string;
  /** True when the caller can write in the workspace. */
  readonly write: boolean;
  /** True for a caller that proposes and does not decide. */
  readonly agent: boolean;
}

/** An app with a saved manifest that is not removed. */
type SavedRecord = AppRecord & { readonly manifest: AppManifest };

/** A write that the engine is ready to do: the next record, its documents and the answer after the write. */
interface Planned<Answer> {
  readonly next: Omit<AppRecord, keyof AppPlace | "seq">;
  readonly versions?: readonly AppVersionDoc[];
  readonly proposal?: AppProposalDoc;
  readonly answer: Answer;
}

const refuse = (code: AppRefusalCode, pointer: string, message: string, more: Partial<AppRefusal> = {}): AppRefusal => ({ ok: false, code, problems: [{ pointer, message }], ...more });
const invalid = (problems: readonly ManifestProblem[]): AppRefusal => ({ ok: false, code: "INVALID", problems });

/** The refusals that must not tell if an app or a workspace is there. Thus their words are fixed. */
const NO_WORKSPACE = refuse("NOT_FOUND", "/workspace", "The host has no such workspace, or you cannot read it.");
const NO_APP = refuse("NOT_FOUND", "/name", "The workspace has no such app, or you cannot read it.");
const NO_WRITE = refuse("FORBIDDEN", "/workspace", "You can read this workspace, and you cannot write in it.");
const NO_AGENT = refuse("FORBIDDEN", "", "An agent proposes a change of an app with apps.propose. A person decides, saves, publishes and removes.");

/** This function puts a part of the input before the pointer of each problem. The default is `/manifest`. */
const ofManifest = (problems: readonly ManifestProblem[], part = "/manifest"): ManifestProblem[] => problems.map((problem) => ({ ...problem, pointer: `${part}${problem.pointer}` }));

/** The facts of a workspace when the host gives none. */
const NO_FACTS: AppWorkspaceFacts = { tables: new Set<string>() };

const isSaved = (record: AppRecord | undefined): record is SavedRecord => record !== undefined && record.manifest !== null && record.removed === null;

const stateOf = (record: AppRecord): AppState => (record.live !== null ? "live" : record.manifest === null ? "proposed" : "draft");

/** The record of an app before its first write. */
const newRecord = (by: string, at: string): Planned<never>["next"] => ({ rev: 0, head: 0, manifest: null, by, at, proposals: 0, open: 0, live: null, card: null, was: null, removed: null });

/** The id in `by` of an agent: `agent`, or `agent:` with its person or its workspace. A decide reads it for the gate of the needs. */
const AGENT = "agent";
const isAgentId = (by: string): boolean => by === AGENT || by.startsWith(`${AGENT}:`);

/** This function gives the refusal for the needs that an agent cannot give, or `undefined`. */
function extraNeedsOf(manifest: AppManifest, saved: AppManifest | null | undefined): AppRefusal | undefined {
  const { ok, extra, message = "" } = checkNeeds(manifest, saved?.needs);
  return ok ? undefined : refuse("FORBIDDEN", "/manifest/needs", `This proposal gives the app a new need: ${message}`, { needs: needKeys(extra) });
}

/** This function gives the refusal of a write over a different save. */
const oldSave = (rev: number): AppRefusal => refuse("CONFLICT", "/rev", `The app has the save ${rev}. Read the app again, then give this number in "rev".`, { rev });

/** This function gives the refusal of a write over a different head version, or `undefined`. */
const oldHead = (pointer: string, read: number, head: number): AppRefusal | undefined =>
  conflictOf(read, head) === undefined ? undefined : refuse("CONFLICT", pointer, `The head version of the app is ${head}. Read the app again.`, { head });

const byName = (a: { readonly name: string }, b: { readonly name: string }): number => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0);

/**
 * This function makes the engine of the saved apps with the settings of the host.
 *
 * ```ts
 * const engine = createAppEngine({ store: datastoreAppStore(datastore), workspaces: model });
 * await engine.save({ workspace: "garden", manifest }, principal);
 * ```
 *
 * @throws RangeError when a time budget or the days of a removed app are not positive finite numbers. A name in `code.open` that no family has gives the same error.
 */
export function createAppEngine(options: AppsHostOptions): AppEngine {
  const { workspaces, folders, check, facts, code, codeBudgetMs = CODE_BUDGET_MS, clock = Date.now, removedDays = REMOVED_DAYS } = options;
  if (!Number.isFinite(removedDays) || removedDays <= 0) throw new RangeError(`The days removedDays must be a positive finite number, found ${String(removedDays)}`);
  if (!Number.isFinite(codeBudgetMs) || codeBudgetMs <= 0) throw new RangeError(`The time budget codeBudgetMs must be a positive finite number, found ${String(codeBudgetMs)}`);
  // A name in `open` that no family has is a fault of the host, so it shows at the start and not at the first call
  if (code !== undefined) rightsOfHost({ open: code.open, appRights: code.appRights });
  const guard = storeGuard(storeBudget(options.storeBudgetMs), options.storeClock);
  const store = guardedStore(options.store, guard);
  const subjectOf = options.subjectOf ?? accessSubjectOf;

  const nowText = (): string => new Date(clock()).toISOString();
  const endOf = (removed: { readonly at: string }): number => Date.parse(removed.at) + removedDays * DAY_MS;

  const modelOf = async (): Promise<WorkspaceModel> => (typeof workspaces === "function" ? guard("workspaces", workspaces) : workspaces);

  /** This function gives the caller in a workspace, or `undefined` when the caller cannot read it. */
  const callerIn = (model: WorkspaceModel, workspace: string, principal: Principal | undefined): Caller | undefined => {
    const subject: WorkspaceSubject = subjectOf(principal);
    if (!canIn(model, "read", workspace, subject)) return undefined;
    const agent = subject.agent === true;
    const runsAs = subject.user ?? subject.workspace;
    const by = agent ? (runsAs === undefined ? AGENT : `${AGENT}:${runsAs}`) : (subject.user ?? "");
    // A document names its writer, so a subject with no id writes nothing
    return { workspace, by, agent, write: by !== "" && canIn(model, "write", workspace, subject) };
  };

  /** This function gives the caller, or the refusal of an absent workspace. */
  const enter = async (workspace: string, principal: Principal | undefined): Promise<Caller | AppRefusal> => callerIn(await modelOf(), workspace, principal) ?? NO_WORKSPACE;

  /** This function gives the caller of a write, or the refusal. Its answer comes before each look at an app. */
  const enterWriter = async (workspace: string, principal: Principal | undefined, agents: boolean): Promise<Caller | AppRefusal> => {
    const caller = await enter(workspace, principal);
    if ("ok" in caller) return caller;
    if (!caller.write) return NO_WRITE;
    return caller.agent && !agents ? NO_AGENT : caller;
  };

  const folderApps = async (workspace: string): Promise<readonly AppManifest[]> => (folders === undefined ? [] : guard("folders", () => folders(workspace)));
  const folderApp = async (workspace: string, name: string): Promise<AppManifest | undefined> => (await folderApps(workspace)).find((app) => app.identity.name === name);
  const isFolder = (pointer: string): AppRefusal => refuse("CONFLICT", pointer, "The host has an app in a folder with this name. Give the app a different name.");

  /**
   * This function gives the check of the manifests of an app. It reads the other apps only when `dependent` is true, because
   * only a manifest with dependencies needs them. A reader gets the check against the live apps, so its answer tells nothing of a draft.
   */
  const checkerOf = async (workspace: string, name: string, dependent: boolean, { source = "saved", reader = false }: { readonly source?: AppSource; readonly reader?: boolean } = {}): Promise<(manifest: AppManifest) => readonly ManifestProblem[]> => {
    const [saved, inFolders] = dependent ? await Promise.all([storedApps(store, workspace), folderApps(workspace)]) : [undefined, []];
    const others = (saved?.records ?? []).filter(isSaved).flatMap((record) => (reader ? (record.live?.manifest ?? []) : record.manifest));
    const apps = [...inFolders, ...others].filter((app) => app.identity.name !== name);
    return (manifest) => {
      const problems = checkApp(manifest, { source, apps, open: code?.open, appRights: code?.appRights }).problems.map(({ pointer, message, code }) => ({ pointer, message, code }));
      if (problems.length > 0) return problems;
      if (manifest.identity.name !== name) return [{ pointer: "/identity/name", message: "The app keeps its name. Save a new app for a new name." }];
      return check?.(manifest, workspace) ?? [];
    };
  };
  const problemsOf = async (workspace: string, name: string, manifest: AppManifest): Promise<readonly ManifestProblem[]> => (await checkerOf(workspace, name, manifest.needs.apps.length > 0))(manifest);

  /**
   * This function does a write. `plan` gives the write for the stored record, or a refusal. When another write wins the race,
   * the function reads the record again, and `plan` decides again with the new facts.
   */
  const write = async <Answer>(caller: Caller, name: string, plan: (record: AppRecord | undefined) => Promise<Planned<Answer> | AppRefusal>): Promise<Answer | AppRefusal> => {
    const { workspace } = caller;
    for (let tries = WRITE_TRIES; tries > 0; tries--) {
      const record = await storedApp(store, workspace, name);
      const planned = await plan(record);
      if ("ok" in planned) return planned;
      const seq = record?.seq ?? 0;
      const { next, versions = [], proposal, answer } = planned;
      const written = await store.commit({ workspace, name, seq, record: { ...next, workspace, name, seq: seq + 1 }, versions, ...(proposal === undefined ? {} : { proposal }) });
      if (written) return answer;
    }
    return refuse("CONFLICT", "", "Other writes of the app came first. Do the call again.");
  };

  /** This function gives version 1 of an app that the host saved before the versions, and nothing for each other app. */
  const firstVersion = (record: AppRecord | undefined): AppVersionDoc[] =>
    record !== undefined && record.head === 0 && record.manifest !== null ? [versionDoc(record.name, 1, diffApps(emptyApp(), record.manifest), record.by, record.at)] : [];

  const list: AppEngine["list"] = async (input, principal) => {
    const model = await modelOf();
    const wanted = input.workspace === undefined ? model.workspaces : [workspaceById(model, input.workspace)];
    const places = wanted.flatMap((workspace) => {
      const caller = workspace && callerIn(model, workspace.id, principal);
      return caller ? [{ id: workspace.id, title: workspace.title, caller }] : [];
    });
    if (input.workspace !== undefined && places.length === 0) return NO_WORKSPACE;
    const lists = await Promise.all(
      places.map(async ({ id: workspace, caller }) => {
        const [{ records, unread }, inFolders] = await Promise.all([storedApps(store, workspace), folderApps(workspace)]);
        const taken = new Set(inFolders.map((app) => app.identity.name));
        const rows = inFolders.map(({ identity: { name, title, owner } }): AppRow => ({ workspace, name, title, owner, source: "folder", state: "live" }));
        for (const record of records) {
          const { name, live, card, manifest, rev, head, open, by, at } = record;
          // An app with no save and no open proposal has nothing to show
          if (record.removed !== null || taken.has(name) || (manifest === null && open === 0)) continue;
          if (caller.write) rows.push({ workspace, name, title: manifest?.identity.title ?? name, owner: manifest?.identity.owner ?? null, source: "saved", state: stateOf(record), rev, head, live: live?.version ?? null, card, open, by, at });
          else if (live !== null) rows.push({ workspace, name, title: live.manifest.identity.title, owner: live.manifest.identity.owner, source: "saved", state: "live", live: live.version, card });
        }
        return { rows: rows.sort(byName), unread: caller.write ? unread : 0 };
      }),
    );
    return {
      ok: true,
      workspaces: places.map(({ id, title, caller }) => ({ id, title, write: caller.write })),
      apps: lists.flatMap(({ rows }) => rows),
      unread: lists.reduce((sum, { unread }) => sum + unread, 0),
    };
  };

  /** This function gives an app as a caller reads it. */
  const readAs = async (caller: Caller, { workspace, name, version }: AppsReadInput): Promise<AppsReadAnswer | AppRefusal> => {
    const [record, folder] = await Promise.all([storedApp(store, workspace, name), folderApp(workspace, name)]);
    const noVersion = refuse("NOT_FOUND", "/version", "The app has no such version, or you cannot read it.");
    if (folder !== undefined) return version === undefined ? { ok: true, workspace, name, source: "folder", state: "live", manifest: folder } : noVersion;
    if (record === undefined || record.removed !== null) return NO_APP;
    const { live, card, was, rev, head, open } = record;
    if (!caller.write) {
      if (live === null) return NO_APP;
      if (version !== undefined && version !== live.version) return noVersion;
      return { ok: true, workspace, name, source: "saved", state: "live", version: live.version, live: live.version, manifest: live.manifest, card };
    }
    if (record.manifest === null) return refuse("NOT_FOUND", "/name", "The app has no saved version. Read its proposals with apps.history.");
    const answer = { ok: true, workspace, name, source: "saved", state: stateOf(record), rev, head, manifest: record.manifest, open, live: live?.version ?? null, was, card } as const;
    if (version === undefined) return answer;
    if (version < 1 || version > head) return noVersion;
    if (version === head) return { ...answer, version };
    const stored = await storedHistory(store, workspace, name);
    const at = stored === undefined ? undefined : manifestAt(stored.docs, version);
    if (at === undefined) return NO_APP;
    if ("problem" in at) throw new AppStoreError("The store gave versions that do not give the asked version");
    return { ...answer, version, manifest: at.manifest };
  };

  const read: AppEngine["read"] = async (input, principal) => {
    const caller = await enter(input.workspace, principal);
    return "ok" in caller ? caller : readAs(caller, input);
  };

  /**
   * This function saves the data of a manifest. The pointers of its problems start with `part`. With `fresh`, the save makes
   * a new app. A workspace with a record of the name refuses it at that pointer, also for a removed app.
   */
  const saveAs = async (caller: Caller, data: unknown, { part, rev, fresh }: { readonly part: string; readonly rev?: number | undefined; readonly fresh?: string }): Promise<AppsSaveAnswer | AppRefusal> => {
    const { workspace } = caller;
    const doc = readAppDoc(data);
    if (doc.tag === "err") return invalid(ofManifest(doc.error, part));
    const manifest = doc.value;
    const { name } = manifest.identity;
    const problems = await problemsOf(workspace, name, manifest);
    if (problems.length > 0) return invalid(ofManifest(problems, part));
    if ((await folderApp(workspace, name)) !== undefined) return isFolder(fresh ?? `${part}/identity/name`);
    return write<AppsSaveAnswer>(caller, name, async (record) => {
      if (fresh !== undefined && record !== undefined) return refuse("CONFLICT", fresh, "The workspace has an app, a removed app or a proposal with this name. Give a different name.");
      if (isSaved(record) ? rev !== record.rev : rev !== undefined) {
        return isSaved(record) ? oldSave(record.rev) : refuse("CONFLICT", "/rev", 'The workspace has no saved app with this name. Save it as a new app, with no "rev".');
      }
      const [by, at] = [caller.by, nowText()];
      const before = record ?? newRecord(by, at);
      const versions = firstVersion(record);
      const changes = diffApps(before.manifest ?? emptyApp(), manifest);
      const last = before.head + versions.length;
      const version = changes.length > 0 ? last + 1 : null;
      if (version !== null) versions.push(versionDoc(name, version, changes, by, at));
      return { next: { ...before, rev: before.rev + 1, head: version ?? last, manifest, by, at, removed: null }, versions, answer: { ok: true, name, rev: before.rev + 1, version } };
    });
  };

  const save: AppEngine["save"] = async ({ workspace, manifest, rev }, principal) => {
    const caller = await enterWriter(workspace, principal, false);
    return "ok" in caller ? caller : saveAs(caller, manifest, { part: "/manifest", rev });
  };

  const history: AppEngine["history"] = async ({ workspace, name }, principal) => {
    const caller = await enter(workspace, principal);
    if ("ok" in caller) return caller;
    if (!caller.write) {
      const live = (await storedApp(store, workspace, name).then((record) => (record?.removed === null ? record.live : null)))?.version;
      return live === undefined ? NO_APP : { ok: true, head: live, live, versions: [], proposals: [], canPropose: false, canDecide: false };
    }
    const stored = await storedHistory(store, workspace, name);
    if (stored === undefined || stored.record.removed !== null) return NO_APP;
    const { record, docs } = stored;
    const head = record.manifest ?? emptyApp();
    const { versions, proposals } = historyRows(docs, head);
    const bookmarks = new Map(record.bookmarks?.map(({ version, ...bookmark }) => [version, bookmark]));
    const changesOf = new Map(docs.proposals.map((doc) => [doc.number, doc.changes]));
    const checked = await checkerOf(workspace, name, record.open > 0);
    return {
      ok: true,
      head: record.head,
      live: record.live?.version ?? null,
      versions: versions.map((row) => (bookmarks.has(row.version) ? { ...row, bookmark: bookmarks.get(row.version)! } : row)),
      proposals: proposals.map((row) => (row.decided === undefined ? { ...row, ...openChecks(changesOf.get(row.number)!, head, checked, row.fits) } : row)),
      canPropose: true,
      canDecide: !caller.agent,
    };
  };

  /** This function gives the manifest that a proposal asks for, with the typed changes of the input, or the refusal. */
  const proposed = async (input: AppsProposeInput, head: AppManifest, last: number): Promise<{ readonly manifest: AppManifest; readonly changes?: readonly AppChange[] } | AppRefusal> => {
    if (input.manifest !== undefined) {
      const doc = readAppDoc(input.manifest);
      return doc.tag === "ok" ? { manifest: doc.value } : invalid(ofManifest(doc.error));
    }
    if (input.back !== undefined) {
      const none = refuse("INVALID", "/back", `The app has no version ${input.back}.`);
      if (input.back < 1 || input.back > last) return none;
      const stored = await storedHistory(store, input.workspace, input.name);
      const at = stored === undefined ? undefined : manifestAt(stored.docs, input.back);
      return at === undefined || "problem" in at ? none : at;
    }
    const changes: AppChange[] = [];
    for (const [at, value] of input.changes!.entries()) {
      const change = readAppChange(value);
      if (change.tag === "err") return refuse("INVALID", `/changes/${at}${pointerText(change.error.path)}`, `This part is not a change of an app: it needs ${change.error.expected}.`);
      changes.push(change.value);
    }
    const applied = applyAppChanges(head, changes);
    return applied.tag === "ok" ? { manifest: applied.value, changes } : invalid(applied.error);
  };

  const propose: AppEngine["propose"] = async (input, principal) => {
    const { workspace, name, base, note } = input;
    const caller = await enterWriter(workspace, principal, true);
    if ("ok" in caller) return caller;
    if ([input.manifest, input.changes, input.back].filter((part) => part !== undefined).length !== 1) return refuse("INVALID", "", 'A proposal has one of "manifest", "changes" and "back".');
    if ((await folderApp(workspace, name)) !== undefined) return isFolder("/name");
    return write<AppsProposeAnswer>(caller, name, async (record) => {
      if (record !== undefined && record.removed !== null) return refuse("CONFLICT", "/name", "A person removed this app. A person can restore it, or save a new app with this name.");
      const [by, at] = [caller.by, nowText()];
      const before = record ?? newRecord(by, at);
      // A new app has no save that the writer can read, so its base is optional
      const old = base === undefined && before.manifest === null ? undefined : oldHead("/base", base ?? -1, before.head);
      if (old !== undefined) return old;
      if (before.open >= MAX_OPEN_PROPOSALS) return refuse("CONFLICT", "/name", `The app has ${before.open} open proposals. The limit is ${MAX_OPEN_PROPOSALS}. A person must decide some of them first.`);
      const head = before.manifest ?? emptyApp();
      const asked = await proposed(input, head, before.head);
      if ("ok" in asked) return asked;
      const problems = await problemsOf(workspace, name, asked.manifest);
      const diff = diffApps(head, asked.manifest);
      if (diff.length === 0) return refuse("INVALID", "", "This proposal changes nothing.");
      if (problems.length > 0) return invalid(ofManifest(problems));
      const extra = caller.agent ? extraNeedsOf(asked.manifest, before.manifest) : undefined;
      if (extra !== undefined) return extra;
      // The typed changes of an agent are not kept: the diff has only what they do to the head version
      const changes = caller.agent || asked.changes === undefined ? diff : asked.changes;
      const versions = record === undefined ? [versionDoc(name, 1, [], by, at)] : firstVersion(record);
      const [number, last] = [before.proposals + 1, before.head + versions.length];
      const reason = note?.trim() || (input.back === undefined ? "" : `Back to version ${input.back}.`);
      return {
        next: { ...before, head: last, proposals: number, open: before.open + 1 },
        versions,
        proposal: proposalDoc(name, number, last, changes, by, at, reason),
        answer: { ok: true, number, base: last, words: changes.map((change) => appChangeText(change)) },
      };
    });
  };

  const decideOn: AppEngine["decide"] = async ({ workspace, name, number, head: read, keep }, principal) => {
    const caller = await enterWriter(workspace, principal, false);
    if ("ok" in caller) return caller;
    return write<AppsDecideAnswer>(caller, name, async (record) => {
      if (record === undefined || record.removed !== null) return NO_APP;
      const old = oldHead("/head", read, record.head);
      if (old !== undefined) return old;
      const proposal = (await storedProposals(store, workspace, name)).find((doc) => doc.number === number);
      if (proposal === undefined) return refuse("NOT_FOUND", "/number", "The app has no such proposal.");
      const head = record.manifest ?? emptyApp();
      const kept = new Set(keep);
      const decision = decide(APP_CHANGES, head, { ...proposal, changes: anchored(proposal.changes, kept) }, kept);
      if (decision.tag === "err") {
        const problem = decision.error;
        if (problem.kind === "decided") return refuse("CONFLICT", "/number", decideProblemText(APP_CHANGES, problem));
        if (problem.kind === "position") return refuse("INVALID", "/keep", decideProblemText(APP_CHANGES, problem));
        // The pointers count the kept changes. The caller knows the positions of the proposal
        const positions = [...kept].sort((a, b) => a - b);
        const place = (pointer: string): string => pointer.replace(/^\/changes\/(\d+)/, (_all, at: string) => `/changes/${positions[Number(at)] ?? at}`);
        return { ok: false, code: "CONFLICT", problems: problem.problems.map(({ pointer, message }) => ({ pointer: place(pointer), message })), head: record.head };
      }
      const [by, at] = [caller.by, nowText()];
      const { decisions, doc } = decision.value;
      const manifest = kept.size === 0 ? head : withoutDropped(doc, proposal.changes, kept);
      const changes = diffApps(head, manifest);
      const version = changes.length > 0 ? record.head + 1 : null;
      if (version !== null) {
        const extra = isAgentId(proposal.by) ? extraNeedsOf(manifest, record.manifest) : undefined;
        if (extra !== undefined) return extra;
        const problems = await problemsOf(workspace, name, manifest);
        if (problems.length > 0) return invalid(ofManifest(problems));
      }
      const rev = version === null ? record.rev : record.rev + 1;
      const saved = version === null ? {} : { rev, head: version, manifest, by, at };
      return {
        next: { ...record, ...saved, open: Math.max(0, record.open - 1) },
        versions: version === null ? [] : [versionDoc(name, version, changes, by, at)],
        proposal: { ...proposal, decisions, decided: { at, by, version } },
        answer: { ok: true, number, version, kept: kept.size, dropped: proposal.changes.length - kept.size, rev },
      };
    });
  };

  /** This function does a write of a person to a saved app. */
  const writeSaved = async <Answer>({ workspace, name }: AppPlace, principal: Principal | undefined, plan: (record: SavedRecord, caller: Caller) => Promise<Planned<Answer> | AppRefusal>): Promise<Answer | AppRefusal> => {
    const caller = await enterWriter(workspace, principal, false);
    if ("ok" in caller) return caller;
    return write(caller, name, async (record) => (isSaved(record) ? plan(record, caller) : NO_APP));
  };

  const publish: AppEngine["publish"] = async (input, principal) =>
    writeSaved<AppsPublishAnswer>(input, principal, async (record, { by, workspace }) => {
      const old = oldHead("/head", input.head, record.head);
      if (old !== undefined) return old;
      const { manifest, live } = record;
      // The other apps and the host can be different from the time of the save
      const problems = await problemsOf(workspace, record.name, manifest);
      if (problems.length > 0) return invalid(ofManifest(problems));
      const needs = newNeeds(manifest, live?.manifest ?? null);
      const unnamed = unnamedNeeds(needs, input.needs ?? []);
      if (unnamed.length > 0) return { ok: false, code: "INVALID", problems: unnamed.map(({ message }) => ({ pointer: "/needs", message })), needs: unnamed.map(({ key }) => key) };
      const made = cardOf(manifest, input, record.card);
      if ("problems" in made) return invalid(made.problems);
      const { card } = made;
      const versions = firstVersion(record);
      const version = record.head + versions.length;
      if (live?.version === version && record.card !== null && card.title === record.card.title && card.icon === record.card.icon && card.picture === record.card.picture) {
        return refuse("INVALID", "", "This publish changes nothing: the version is live with this card.");
      }
      return { next: { ...record, head: version, live: { version, manifest, by, at: nowText() }, card, was: null }, versions, answer: { ok: true, version, card, needs } };
    });

  const unpublish: AppEngine["unpublish"] = async (input, principal) =>
    writeSaved<AppsUnpublishAnswer>(input, principal, async (record) => {
      const was = record.live?.version;
      if (was === undefined || was !== input.version) return refuse("CONFLICT", "/version", was === undefined ? "The app is not live." : `The live version of the app is ${was}.`);
      return { next: { ...record, live: null, was }, answer: { ok: true, was } };
    });

  const remove: AppEngine["remove"] = async (input, principal) =>
    writeSaved<AppsRemoveAnswer>(input, principal, async (record, { by }) => {
      if (input.rev !== record.rev) return oldSave(record.rev);
      const removed = { by, at: nowText() };
      return { next: { ...record, live: null, was: record.live?.version ?? record.was, removed }, answer: { ok: true, until: new Date(endOf(removed)).toISOString() } };
    });

  const removed: AppEngine["removed"] = async ({ workspace }, principal) => {
    const caller = await enterWriter(workspace, principal, true);
    if ("ok" in caller) return caller;
    const { records } = await storedApps(store, workspace);
    const now = clock();
    const apps = records.flatMap(({ name, manifest, rev, head, removed: gone }): RemovedApp[] => {
      if (gone === null || manifest === null || endOf(gone) <= now) return [];
      return [{ name, title: manifest.identity.title, rev, versions: head, by: gone.by, at: gone.at, until: new Date(endOf(gone)).toISOString(), daysLeft: Math.ceil((endOf(gone) - now) / DAY_MS) }];
    });
    return { ok: true, apps };
  };

  const restore: AppEngine["restore"] = async ({ workspace, name, rev: read }, principal) => {
    const caller = await enterWriter(workspace, principal, false);
    if ("ok" in caller) return caller;
    return write<AppsRestoreAnswer>(caller, name, async (record) => {
      if (record === undefined || record.removed === null || endOf(record.removed) <= clock()) return refuse("NOT_FOUND", "/name", "The workspace has no removed app with this name that a person can restore.");
      if (read !== record.rev) return oldSave(record.rev);
      if ((await folderApp(workspace, name)) !== undefined) return isFolder("/name");
      const rev = record.rev + 1;
      return { next: { ...record, rev, by: caller.by, at: nowText(), removed: null }, answer: { ok: true, rev } };
    });
  };

  const preview: AppEngine["preview"] = async ({ workspace, name, version, manifest: draft, role }, principal) => {
    if (name === undefined && draft === undefined) return refuse("INVALID", "", 'A preview has "name", "manifest" or the two.');
    if (version !== undefined && (name === undefined || draft !== undefined)) return refuse("INVALID", "/version", "A version goes with the name of an app, and not with a manifest.");
    const caller = await enter(workspace, principal);
    if ("ok" in caller) return caller;
    const found = name === undefined ? undefined : await readAs(caller, { workspace, name, version });
    if (found?.ok === false) return found;
    const source = found?.source ?? "saved";
    // An app that the host saved before the versions has the head 0, and no version has this number
    const head = (found?.head || found?.live) ?? null;
    const now = found?.version ?? head;
    const at: AppPreviewAt = draft !== undefined ? { state: "draft", version: null, head } : source === "folder" ? { state: "folder", version: null, head: null } : { state: now === head ? "head" : "version", version: now, head };
    // A draft can be bad, and also null. It is then the draft that the preview shows, and not the saved manifest
    const manifest = draft === undefined ? found?.manifest : draft;
    const doc = readAppDoc(manifest);
    const good = doc.tag === "ok" ? doc.value : undefined;
    const roleView = role === undefined || good === undefined ? undefined : roleViewOf(good, role);
    if (role !== undefined && good !== undefined && roleView === undefined) return refuse("NOT_FOUND", "/role", "The app has no such role in this state.");
    const place = facts === undefined ? NO_FACTS : await guard("facts", () => facts({ workspace, source, ...(name === undefined ? {} : { name }) }, principal));
    let problems: readonly unknown[] = doc.tag === "err" ? doc.error : [];
    if (good !== undefined) {
      const checked = await checkerOf(workspace, name ?? good.identity.name, good.needs.apps.length > 0, { source, reader: !caller.write });
      problems = [...checked(good), ...(facts === undefined || source === "folder" ? [] : placeProblems(good, place))];
    }
    return { ok: true, ...previewOfApp({ workspace, name: name ?? "draft", source, manifest, good, at, problems: problems.length, facts: place, role: roleView }) };
  };

  /** This function gives `call` or `callWrite`. The manifest decides which one runs an operation, so the declared effects of the two stay true. */
  const callerOf =
    (writes: boolean): AppCallOperation =>
    async ({ workspace, name, operation, input }, principal, context) => {
      const caller = writes ? await enterWriter(workspace, principal, true) : await enter(workspace, principal);
      if ("ok" in caller) return caller;
      const app = await readAs(caller, { workspace, name });
      if (!app.ok) return app;
      if (app.source === "saved") return refuse("INVALID", "/name", "A saved app has no code, so it has no procedure of its own.");
      if (code === undefined) return refuse("FORBIDDEN", "", "This host runs no code of an app.");
      const { manifest } = app;
      const [problem] = (await checkerOf(workspace, name, manifest.needs.apps.length > 0, { source: "folder", reader: !caller.write }))(manifest);
      if (problem !== undefined) return refuse("INVALID", "/name", `The app has a problem, so the host does not run its code. At "${problem.pointer}": ${problem.message}`);
      const part = manifest.procedures?.find((one) => one.name === operation);
      if (part === undefined) return refuse("NOT_FOUND", "/operation", "The app has no procedure of its own with this name.");
      if (!isGranted(manifest, operation)) return refuse("FORBIDDEN", "/operation", "No role of the app has a grant for this operation.");
      if (operationWrites(manifest, operation) !== writes) return refuse("INVALID", "/operation", writes ? "This operation writes nothing. Call it with apps.call." : "This operation writes. Call it with apps.callWrite.");
      const rights = manifest.needs.rights ?? [];
      return asApp(name, () =>
        observedCode(writes, async (): Promise<AppsCallAnswer | AppRefusal> => {
          const { appRights = DEFAULT_APP_RIGHTS, open } = code;
          const scope: AppScope = { workspace, rights: writes ? rights : appRights.readRights(rights), calls: part.calls, open, appRights };
          try {
            const factory = await guard("code", () => code.load({ workspace, name }, part));
            const run = (signal: AppCallContext["signal"]): Promise<unknown> => runAppProcedure(procedureOfFactory(factory), input, scope, { ...context, ...(signal === undefined ? {} : { signal }), ...(principal === undefined ? {} : { principal }) });
            const output = await withinBudget(run, codeBudgetMs, () => new AppCodeTimeout(writes), options.storeClock, context.signal);
            return { ok: true, output };
          } catch (error) {
            // The author of the app must see what is wrong with the code. The guard of the load has that error as the cause
            const fault = error instanceof AppStoreCallError ? error.cause : error;
            if (fault instanceof AppCodeError) return refuse("INVALID", "/operation", fault.message);
            if (error instanceof AppScopeRefusal) return refuse("FORBIDDEN", "/operation", error.message);
            // A call that the code makes can give the same error, so the path tells whose input is bad
            if (error instanceof InvocationError && error.code === "VALIDATION_ERROR" && pathToKey(error.path) === pathToKey(APP_CODE_PATH)) return refuse("INVALID", "/input", error.message);
            throw error;
          }
        }),
      );
    };

  const download: AppEngine["download"] = async (input, principal) => {
    const app = await read(input, principal);
    return app.ok ? { ok: true, ...appFileOf(app.manifest) } : app;
  };

  const importApp: AppEngine["import"] = async ({ workspace, text, name }, principal) => {
    const caller = await enterWriter(workspace, principal, false);
    if ("ok" in caller) return caller;
    const data = readAppText(text);
    if (data.tag === "err") return invalid([data.error]);
    const { value } = data;
    const named = name !== undefined && isRecord(value) && isRecord(value["identity"]) ? { ...value, identity: { ...value["identity"], name } } : value;
    return saveAs(caller, named, { part: "/text", fresh: name === undefined ? "/text/identity/name" : "/name" });
  };

  const copy: AppEngine["copy"] = async ({ workspace, name, to = workspace, as, title }, principal) => {
    const reader = await enter(workspace, principal);
    if ("ok" in reader) return reader;
    const caller = await enterWriter(to, principal, false);
    if ("ok" in caller) return to === workspace ? caller : { ...caller, problems: caller.problems.map((problem) => (problem.pointer === "/workspace" ? { ...problem, pointer: "/to" } : problem)) };
    const app = await readAs(reader, { workspace, name });
    if (!app.ok) return app;
    const { manifest } = app;
    const taken = new Set<string>();
    if (as === undefined) {
      const [saved, inFolders] = await Promise.all([storedApps(store, to), folderApps(to)]);
      for (const one of [...saved.records.map((record) => record.name), ...inFolders.map((folder) => folder.identity.name)]) taken.add(one);
    }
    for (let tries = WRITE_TRIES; ; tries--) {
      const free = as ?? copyNameOf(name, taken);
      const answer = await saveAs(caller, { ...manifest, identity: { ...manifest.identity, name: free, title: title ?? `${manifest.identity.title} (copy)`, owner: caller.by } }, { part: "", fresh: "/as" });
      if (answer.ok) return { ok: true, workspace: to, name: free, rev: answer.rev, version: answer.version! };
      if (answer.code === "CONFLICT" && as === undefined && tries > 1) taken.add(free);
      else return answer.code === "INVALID" ? { ...answer, problems: answer.problems.map(({ pointer, message, ...more }) => ({ ...more, pointer: "/name", message: `At "${pointer}" of the copy: ${message}` })) } : answer;
    }
  };

  const bookmark: AppEngine["bookmark"] = async (input, principal) =>
    writeSaved<AppsBookmarkAnswer>(input, principal, async (record, { by }) => {
      const { version } = input;
      const title = input.title.trim();
      if (title.length > MAX_BOOKMARK) return refuse("INVALID", "/title", `The title has ${title.length} characters. The limit is ${MAX_BOOKMARK}.`);
      const versions = firstVersion(record);
      const head = record.head + versions.length;
      if (version < 1 || version > head) return refuse("NOT_FOUND", "/version", "The app has no such version.");
      const { bookmarks = [], ...rest } = record;
      if ((bookmarks.find((one) => one.version === version)?.title ?? "") === title) return refuse("INVALID", "/title", "This bookmark changes nothing.");
      const made = title === "" ? null : { version, title, by, at: nowText() };
      const next = [...bookmarks.filter((one) => one.version !== version), ...(made === null ? [] : [made])].sort((a, b) => a.version - b.version);
      return { next: { ...rest, head, ...(next.length === 0 ? {} : { bookmarks: next }) }, versions, answer: { ok: true, bookmark: made } };
    });

  return { list, read, save, history, propose, decide: decideOn, publish, unpublish, remove, removed, restore, preview, call: callerOf(false), callWrite: callerOf(true), download, import: importApp, copy, bookmark };
}
