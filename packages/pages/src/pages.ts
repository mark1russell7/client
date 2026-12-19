/**
 * The server half of `pages.read`, `pages.change` and `pages.draw`.
 *
 * - A caller that cannot read the workspace of a page gets `NOT_FOUND`, the same answer as for a page that is absent.
 * - A page gives only the sources that the caller and the workspace of the page read (`page-rights.ts`).
 * - A change names the version that it read. An old version gives `CONFLICT`, and the store stays the same.
 * - No function here makes or removes a page, and no change sets the workspace of a page.
 *
 * The form of a page, its changes and its draw plan come from `@mark1russell7/render-page`. The versions and the
 * proposals come from the entry `/versions` of `@mark1russell7/coeval`.
 */

import { err, ok, type Result } from "@mark1russell7/optional";
import type { Fields } from "@mark1russell7/optional/read";
import { schemaChecker } from "@mark1russell7/optional/schema";
import { changeWords, conflictOf, decide, decideProblemText, proposalId, versionId, type ProposalDecision } from "@mark1russell7/coeval/versions";
import {
  changeProblems,
  checkWrite,
  initialState,
  nextStored,
  pageAlgebra,
  planPage,
  procedureName,
  runAction,
  shows,
  type BlockPlan,
  type CallMark,
  type DrawFacts,
  type HostFacts,
  type PageAction,
  type PageChange,
  type PageProblem,
  type PageValue,
  type ProcedureFacts,
  type ProcedureLookup,
  type StoredPage,
} from "@mark1russell7/render-page";
import type { Binding, Bound, SourceRequest, StepCut } from "@mark1russell7/splay/bind";
import { SHAPES } from "@mark1russell7/splay/shapes";
import { keyToPath, resolveIn, type ProcedureContext } from "@procedures/client";
import { subjectOf as accessSubjectOf, type AccessSubject } from "@procedures/access";
import type { WorkspaceModel } from "@procedures/access/workspaces";
import { findMediaRefs, type MediaHolder } from "@procedures/media";
import { cutRows, drawBlock, readBinding, rowCount, type BudgetClock, type DrawHost } from "./draw.js";
import { PROCEDURE_SOURCE } from "./expose.js";
import { drawLimits, type DrawLimits } from "./limits.js";
import { actionView, type JsonValue } from "./page-actions.js";
import { pageRights, type PageRights } from "./page-rights.js";
import { bindingRequest, readOpenSource, requestRefusal, type PageCache, type PageSource, type SourceHost } from "./page-sources.js";
import { guardedStore, guardedWorkspaces, storeBudget, storedPage, storedProposals, storedVersions, valueAt, type PageProposal, type PageStore, type PageVersion, type PageWrite } from "./page-store.js";
import { HIDDEN_TEXT, HIDDEN_TEXT_WORDS, hideTexts, holdsWorkspace, markerPointers, namesWorkspace } from "./page-texts.js";
import { recordCallFailure } from "./telemetry.js";

/** The settings of the pages of a host. */
export interface PagesStoreOptions {
  /** The store of the pages. */
  readonly store: PageStore;
  /** The time budget of each call of the store, in milliseconds. The default is 5000. */
  readonly storeBudgetMs?: number;
  /** The timer of the store budget. The default is the timer of the platform. A test gives a fake clock of `@mark1russell7/algebra/clock`. */
  readonly storeClock?: BudgetClock;
  /**
   * The model of the workspaces, or a function that gives it for each call. It decides each right. The function has the
   * time budget of the store. A function that fails or passes the budget gives a `PageStoreCallError`.
   */
  readonly workspaces: WorkspaceModel | (() => WorkspaceModel | Promise<WorkspaceModel>);
  /** The subject of the principal of a call. The default is `subjectOf` of `@procedures/access`. */
  readonly subjectOf?: (principal: ProcedureContext["principal"]) => AccessSubject;
  /** The source of each kind. A binding of a kind with no source is refused. The default is no source. */
  readonly sources?: Readonly<Record<string, PageSource>>;
  /** The cache of the outputs of the sources with `cached: true`. With no cache, each read goes to the source. */
  readonly cache?: PageCache;
  /**
   * The facts of each procedure for the read rule of the actions. The default reads the registry of the call: the
   * effects of a read procedure have an empty list `writes`, and its metadata has `page: true`.
   */
  readonly procedures?: ProcedureLookup;
}

/** The things of the host that the three procedures use. */
export interface PagesHost {
  readonly draw: DrawHost;
  readonly pages?: PagesStoreOptions | undefined;
}

/** The code of a refused call: a word for a program. The problems have the words for a person. */
export type PageRefusalCode = "NOT_FOUND" | "FORBIDDEN" | "CONFLICT" | "INVALID";

/** The answer of a refused call. */
export interface PageRefusal {
  readonly ok: false;
  readonly code: PageRefusalCode;
  readonly problems: readonly PageProblem[];
  /** The head version of the page. A refusal with the code `CONFLICT` has it. */
  readonly head?: number;
}

/**
 * A part of a page that the caller does not get, with the reason: a binding by its key, an action by its id, a text by
 * its pointer, or a text of a proposal by its number. A withheld action that is in the page has hidden arguments
 * (`HIDDEN_ARGUMENTS`). A hidden text has a marker in its place (`HIDDEN_TEXT` or `HIDDEN_VALUE`). The words name no
 * workspace.
 */
export interface WithheldPart {
  readonly binding?: string;
  readonly action?: string;
  readonly proposal?: number;
  /** The JSON Pointer of a hidden text: in the value of the page, or in the proposal. */
  readonly pointer?: string;
  readonly words: string;
}

/** An open proposal of a page, with the words of each change. */
export interface ProposalView {
  readonly number: number;
  readonly base: number;
  readonly at: string;
  readonly by: string;
  readonly note: string;
  /** The words of each change, in the order of the changes. `pages.change` keeps a change by its position. */
  readonly words: readonly string[];
}

/** The input of `pages.read`. */
export interface PagesReadInput {
  readonly id: string;
  readonly version?: number | undefined;
}

/** The answer of `pages.read`. */
export type PagesReadOutput =
  | {
      readonly ok: true;
      /** The page. Its value has no withheld binding. A withheld action is absent, or it has hidden arguments. */
      readonly page: StoredPage;
      /** The head version. `pages.change` needs it as its base. */
      readonly head: number;
      readonly withheld: readonly WithheldPart[];
      readonly proposals: readonly ProposalView[];
    }
  | PageRefusal;

/** The input of `pages.change`: the changes of a save or a proposal, or the decision of a proposal. */
export interface PagesChangeInput {
  readonly id: string;
  readonly base: number;
  readonly changes?: readonly unknown[] | undefined;
  readonly propose?: { readonly note: string } | undefined;
  readonly decide?: { readonly proposal: number; readonly keep: readonly number[] } | undefined;
}

/** The answer of `pages.change`. It has no page, because a writer can have no right to a source of it. */
export type PagesChangeOutput =
  | {
      readonly ok: true;
      /** The head version after the call. */
      readonly version: number;
      readonly updated: string;
      /** The words of each change of the new version or the new proposal. */
      readonly words: readonly string[];
      /** The number of the proposal that the call made or decided. */
      readonly proposal?: number;
    }
  | PageRefusal;

/** The input of `pages.draw`. */
export interface PagesDrawInput {
  readonly id: string;
  readonly version?: number | undefined;
  readonly state?: Record<string, unknown> | undefined;
  readonly action?: { readonly id: string; readonly event?: unknown } | undefined;
}

/**
 * The code of a failed part of a draw.
 *
 * - `REFUSED`: a rule refuses the source or the action.
 * - `SOURCE`: the read failed, or its rows do not fit the binding.
 * - `BAD_OUTPUT`: the output of a call does not fit the JSON Schema of its state field.
 */
export type DrawFailureCode = "REFUSED" | "SOURCE" | "BAD_OUTPUT";

/** A failed part of a draw: a binding or an action. */
export interface DrawFailure {
  readonly binding?: string;
  readonly action?: string;
  readonly code: DrawFailureCode;
  readonly problems: readonly PageProblem[];
}

/** The answer of `pages.draw`. */
export type PagesDrawOutput =
  | {
      readonly ok: true;
      readonly id: string;
      readonly version: number;
      readonly title: string;
      /** The value of each state field, after the action. The next draw sends it back. */
      readonly state: Readonly<Record<string, unknown>>;
      /** The plan of each block, in the order of the layout. A block with no data has the plan `missing`. */
      readonly plans: readonly BlockPlan[];
      readonly failures: readonly DrawFailure[];
      /** The time of the reading, as an ISO 8601 text. */
      readonly at: string;
    }
  | PageRefusal;

/** This function tells if a value is a record of fields. */
const isFields = (value: unknown): value is Fields => value !== null && typeof value === "object" && !Array.isArray(value);

/** This function gives the answer of a refused call. */
const refused = (code: PageRefusalCode, problems: readonly PageProblem[], head?: number): PageRefusal => ({ ok: false, code, problems, ...(head === undefined ? {} : { head }) });

/** The answer for a page that is absent, and for a page that the caller cannot read. */
const notFound = (): PageRefusal => refused("NOT_FOUND", [{ pointer: "/id", words: "no page has this id, or you cannot read it" }]);

/** The answer for a write that read an old version. */
const conflict = (head: number): PageRefusal =>
  refused("CONFLICT", [{ pointer: "/base", words: `the page or its proposal changed. The head version is ${head}: read the page again` }], head);

/** A page that the caller reads, with the rights of the caller through it. */
interface OpenPage {
  readonly options: PagesStoreOptions;
  readonly shapes: Pick<HostFacts, "shapes">;
  readonly page: StoredPage;
  readonly rights: PageRights;
}

/** This function gives the page with the rights of the caller, or `undefined` when the caller gets no page. */
async function openPage(host: PagesHost, id: string, ctx: ProcedureContext): Promise<OpenPage | undefined> {
  return openStored(host.pages, shapesOf(host), id, ctx);
}

/** This function gives the page of the store with the rights of the caller, or `undefined` when the caller gets no page. */
async function openStored(pages: PagesStoreOptions | undefined, shapes: Pick<HostFacts, "shapes">, id: string, ctx: ProcedureContext): Promise<OpenPage | undefined> {
  if (pages === undefined) return undefined;
  const budgetMs = storeBudget(pages.storeBudgetMs);
  const options = { ...pages, store: guardedStore(pages.store, budgetMs, pages.storeClock) };
  const page = await storedPage(options.store, id, shapes);
  if (page === undefined) return undefined;
  const model = typeof options.workspaces === "function" ? await guardedWorkspaces(options.workspaces, budgetMs, pages.storeClock) : options.workspaces;
  const rights = pageRights(model, (options.subjectOf ?? accessSubjectOf)(ctx.principal), page.workspace);
  return rights.read ? { options, shapes, page, rights } : undefined;
}

/** This function gives the shapes of the host as an option of render-page. */
const shapesOf = (host: PagesHost): Pick<HostFacts, "shapes"> => (host.draw.shapes === undefined ? {} : { shapes: host.draw.shapes });

/** This function gives the limits of the host. */
const limitsOf = (host: PagesHost): DrawLimits => host.draw.limits ?? drawLimits();

/** This function gives the time of the clock of the host as an ISO 8601 text. */
const timeOf = (host: PagesHost): string => new Date((host.draw.clock ?? Date.now)()).toISOString();

/** This function gives the names of the procedures that the actions and the bindings of a page name. */
function procedureNames(value: PageValue): Set<string> {
  const names = new Set<string>();
  for (const action of value.actions) {
    const name = "call" in action.command ? procedureName(action.command.call.type) : undefined;
    if (name !== undefined) names.add(name);
  }
  for (const binding of Object.values(value.bindings)) if (binding.source.kind === PROCEDURE_SOURCE) names.add(binding.source.name);
  return names;
}

/**
 * This function gives the facts of the procedures of a page: the lookup of the host, or the registry of the call. A
 * procedure with no known effects counts as a write, so the rule fails closed.
 */
async function procedureFacts(options: PagesStoreOptions, value: PageValue, ctx: ProcedureContext): Promise<ProcedureLookup> {
  if (options.procedures !== undefined) return options.procedures;
  const facts = new Map<string, ProcedureFacts>();
  const registry = ctx.registry;
  if (registry !== undefined) {
    for (const name of procedureNames(value)) {
      const metadata = (await resolveIn(registry, keyToPath(name)))?.metadata;
      if (metadata === undefined) continue;
      const reads = metadata.effects?.writes?.length === 0 && metadata.effects.destructive !== true;
      facts.set(name, { effect: reads ? "read" : "write", page: metadata["page"] === true });
    }
  }
  return (name) => facts.get(name);
}

/** This function gives the things that each read of a source of the page needs. */
async function sourceHost(host: PagesHost, open: OpenPage, value: PageValue, ctx: ProcedureContext): Promise<SourceHost> {
  const { options, rights } = open;
  return {
    sources: options.sources ?? {},
    cache: options.cache,
    procedures: await procedureFacts(options, value, ctx),
    rights,
    expose: ctx.expose,
    budgetMs: limitsOf(host).readBudgetMs,
    call: (name, input) => ctx.client.call(keyToPath(name), input),
  };
}

/** This function gives the stored page at a version, or `undefined` for a version that the page does not have. */
async function pageAt(open: OpenPage, version: number | undefined): Promise<StoredPage | undefined> {
  const { options, page } = open;
  if (version === undefined || version === page.version) return page;
  if (version > page.version) return undefined;
  const versions = await storedVersions(options.store, page.id);
  const value = valueAt(versions, version);
  const updated = versions.find((doc) => doc.version === version)?.at ?? page.updated;
  return { ...page, version, updated, value };
}

/** The refusal of a version that the page does not have. */
const noVersion = (page: StoredPage): PageRefusal => refused("INVALID", [{ pointer: "/version", words: `the page has the versions 1 to ${page.version}` }]);

/**
 * This function reads a page as the caller. The answer has no binding whose source the rule refuses. An action that names
 * a workspace that the caller cannot read keeps its place with hidden arguments (`page-actions.ts`). Each other text that
 * names such a workspace has a marker in its place (`page-texts.ts`). The list `withheld` has the place and the reason
 * of each one. The arguments get the initial state.
 */
export async function readPageAs(host: PagesHost, input: PagesReadInput, ctx: ProcedureContext): Promise<PagesReadOutput> {
  const open = await openPage(host, input.id, ctx);
  if (open === undefined) return notFound();
  const page = await pageAt(open, input.version);
  if (page === undefined) return noVersion(open.page);

  const sources = await sourceHost(host, open, page.value, ctx);
  const state = initialState(page.value);
  const bindings: Record<string, Binding> = {};
  const withheld: WithheldPart[] = [];
  const { hidden } = open.rights;
  for (const [key, binding] of Object.entries(page.value.bindings)) {
    const request = await bindingRequest(binding, state, sources);
    // A binding is one part: a text in its steps or its map that names a hidden workspace withholds all of it
    if (request.tag === "ok" && holdsWorkspace(binding, hidden)) withheld.push({ binding: key, words: HIDDEN_TEXT_WORDS });
    else if (request.tag === "ok") bindings[key] = binding;
    else withheld.push({ binding: key, words: request.error });
  }
  const actions: PageAction[] = [];
  for (const stored of page.value.actions) {
    const { action, words } = await actionView(stored, state, sources);
    if (action !== undefined) actions.push(action);
    if (words !== undefined) withheld.push({ action: stored.id, words });
  }
  const texts = hideTexts({ ...page.value, bindings, actions }, hidden);
  withheld.push(...texts.hidden.map((part) => ({ ...part, words: HIDDEN_TEXT_WORDS })));
  const proposals = await openProposals(open, withheld);
  return { ok: true, page: { ...page, value: texts.value }, head: open.page.version, withheld, proposals };
}

/** This function gives a text, or the hidden text with its place in `withheld` when it names a hidden workspace. */
function proposalText(text: string, open: OpenPage, part: Omit<WithheldPart, "words">, withheld: WithheldPart[]): string {
  if (!namesWorkspace(text, open.rights.hidden)) return text;
  withheld.push({ ...part, words: HIDDEN_TEXT_WORDS });
  return HIDDEN_TEXT;
}

/**
 * This function gives the open proposals of a page, with the words of each change. A note or words that name a hidden
 * workspace have the hidden text in their place, and their place goes into `withheld`.
 */
async function openProposals(open: OpenPage, withheld: WithheldPart[]): Promise<ProposalView[]> {
  const { store } = open.options;
  const proposals = (await storedProposals(store, open.page.id)).filter((proposal) => proposal.decided === undefined);
  if (proposals.length === 0) return [];
  const versions = await storedVersions(store, open.page.id);
  return proposals.map(({ number, base, at, by, note, changes }) => ({
    number,
    base,
    at,
    by,
    note: proposalText(note, open, { proposal: number, pointer: "/note" }, withheld),
    words: changeWords(pageAlgebra, valueAt(versions, base), changes).map((words, index) => proposalText(words, open, { proposal: number, pointer: `/words/${index}` }, withheld)),
  }));
}

/** This function gives the page after the changes, or the refusal. The check includes the facts of the host. */
async function nextPage(host: PagesHost, open: OpenPage, changes: readonly PageChange[], at: string, ctx: ProcedureContext): Promise<Result<StoredPage, PageRefusal>> {
  const next = nextStored(open.page, changes, at);
  if (next.tag === "err") return err(refused("INVALID", next.error));
  const procedures = await procedureFacts(open.options, next.value.value, ctx);
  const checked = checkWrite(next.value, { catalog: host.draw.catalog, procedures, ...shapesOf(host) });
  if (checked.tag === "err") return err(refused("INVALID", checked.error));
  const files = fileProblems(checked.value.value);
  return files.length > 0 ? err(refused("INVALID", files)) : checked;
}

/** This function gives the problems of the file references in the blocks of a page, with the check of the media core. */
function fileProblems(value: PageValue): PageProblem[] {
  const found = findMediaRefs(filePart(value));
  return found.tag === "ok" ? [] : found.error.map(({ at, message }) => ({ pointer: at, words: message }));
}

/** The part of a page that holds its file references: the blocks. A reader of the page reads each block. */
const filePart = (value: PageValue): { readonly blocks: PageValue["blocks"] } => ({ blocks: value.blocks });

/**
 * This function gives the holder of the pages for `media.ref.read`. A reader of a page reads the files that its blocks
 * reference, at the head version. The path of a file starts with `/blocks`, for example `/blocks/hero/props/image`. A
 * caller that cannot read the workspace of the page gets no file. Give it the same settings as `createPagesModule`.
 */
export function pageMediaHolder(pages: PagesStoreOptions, shapes?: HostFacts["shapes"]): MediaHolder {
  storeBudget(pages.storeBudgetMs);
  const facts: Pick<HostFacts, "shapes"> = shapes === undefined ? {} : { shapes };
  return async (id, ctx) => {
    const open = await openStored(pages, facts, id, ctx);
    return open === undefined ? undefined : filePart(open.page.value);
  };
}

/**
 * This function saves the changes of a page as a new version, keeps them as a proposal, or decides a proposal. It
 * needs the right to write the workspace of the page. It does not make a page: the store writes only onto `base`.
 */
export async function changePageAs(host: PagesHost, input: PagesChangeInput, ctx: ProcedureContext): Promise<PagesChangeOutput> {
  const open = await openPage(host, input.id, ctx);
  if (open === undefined) return notFound();
  const { page, rights } = open;
  if (!rights.write) return refused("FORBIDDEN", [{ pointer: "/id", words: "you read this page, but you cannot write its workspace" }]);
  if (conflictOf(input.base, page.version) !== undefined) return conflict(page.version);

  const at = timeOf(host);
  const by = ctx.principal?.id ?? "anonymous";
  if (input.decide !== undefined) return decideProposal(host, open, input.decide, { at, by }, ctx);

  const problems = (input.changes ?? []).flatMap((change, index) => changeProblems(change, index));
  if (problems.length > 0) return refused("INVALID", problems);
  const changes = (input.changes ?? []) as readonly PageChange[];
  const marked = changes.flatMap((change, index) => markerPointers(change, `/changes/${index}`)).map((pointer) => ({ pointer, words: "this part is hidden from you, so you cannot save it" }));
  if (marked.length > 0) return refused("INVALID", marked);
  if (input.propose !== undefined && markerPointers(input.propose.note, "/propose/note").length > 0) return refused("INVALID", [{ pointer: "/propose/note", words: "this part is hidden from you, so you cannot save it" }]);
  const next = await nextPage(host, open, changes, at, ctx);
  if (next.tag === "err") return next.error;
  const same = next.value.version === page.version;
  const words = same ? [] : changeWords(pageAlgebra, page.value, changes);

  if (input.propose !== undefined) {
    if (same) return refused("INVALID", [{ pointer: "/changes", words: "the changes change nothing, so they make no proposal" }]);
    const number = (await storedProposals(open.options.store, page.id)).reduce((most, proposal) => Math.max(most, proposal.number), 0) + 1;
    const decisions = changes.map((): ProposalDecision => "open");
    const doc: PageProposal = { id: proposalId(page.id, number), page: page.id, number, base: page.version, at, by, note: input.propose.note, changes, decisions };
    return commit(open, { id: page.id, head: page.version, proposal: { before: "absent", doc } }, { ok: true, version: page.version, updated: page.updated, words, proposal: number });
  }
  if (same) return { ok: true, version: page.version, updated: page.updated, words };
  return commit(open, { id: page.id, head: page.version, ...newVersion(next.value, changes, { at, by }) }, { ok: true, version: next.value.version, updated: at, words });
}

/** This function gives the next page and its version document for a write. */
function newVersion(next: StoredPage, changes: readonly PageChange[], who: { readonly at: string; readonly by: string }): Pick<Required<PageWrite>, "page" | "version"> {
  const version: PageVersion = { id: versionId(next.id, next.version), page: next.id, version: next.version, changes, ...who };
  return { page: next, version };
}

/** This function writes the documents. The store refuses the write when the page or the proposal changed after the read. */
async function commit(open: OpenPage, write: PageWrite, answer: PagesChangeOutput): Promise<PagesChangeOutput> {
  if (await open.options.store.commit(write)) return answer;
  const now = await storedPage(open.options.store, open.page.id, open.shapes);
  return now === undefined ? notFound() : conflict(now.version);
}

/** This function keeps the named changes of a proposal and drops the others. Each change has its own decision. */
async function decideProposal(
  host: PagesHost,
  open: OpenPage,
  input: NonNullable<PagesChangeInput["decide"]>,
  who: { readonly at: string; readonly by: string },
  ctx: ProcedureContext,
): Promise<PagesChangeOutput> {
  const { page } = open;
  const proposal = (await storedProposals(open.options.store, page.id)).find((doc) => doc.number === input.proposal);
  if (proposal === undefined) return refused("INVALID", [{ pointer: "/decide/proposal", words: `the page has no proposal ${input.proposal}` }]);
  const decision = decide(pageAlgebra, page.value, proposal, input.keep);
  if (decision.tag === "err") return refused("INVALID", [{ pointer: "/decide", words: decideProblemText(pageAlgebra, decision.error) }]);
  const { changes, decisions } = decision.value;
  const next = await nextPage(host, open, changes, who.at, ctx);
  if (next.tag === "err") return next.error;
  const made = next.value.version !== page.version;
  const doc: PageProposal = { ...proposal, decisions, decided: { ...who, version: made ? next.value.version : null } };
  return commit(
    open,
    { id: page.id, head: page.version, ...(made ? newVersion(next.value, changes, who) : {}), proposal: { before: "open", doc } },
    { ok: true, version: next.value.version, updated: next.value.updated, words: made ? changeWords(pageAlgebra, page.value, changes) : [], proposal: proposal.number },
  );
}

/** This function gives the problems of state values: each value needs a state field of the page, and it fits its schema. */
function stateProblems(value: PageValue, state: Fields): PageProblem[] {
  const out: PageProblem[] = [];
  for (const [key, given] of Object.entries(state)) {
    const at = `/state/${key.replaceAll("~", "~0").replaceAll("/", "~1")}`;
    const field = Object.hasOwn(value.state, key) ? value.state[key] : undefined;
    if (field === undefined) out.push({ pointer: at, words: "the page has no state field with this name" });
    else out.push(...schemaProblems(field.schema, given, at));
  }
  return out;
}

/** This function checks a value against a JSON Schema. A problem has the keyword and the pointer, and not the value. */
function schemaProblems(schema: unknown, value: unknown, at: string): PageProblem[] {
  const checker = schemaChecker(schema);
  if (checker.tag === "err") return [{ pointer: at, words: "the schema of the state field is bad" }];
  const fits = checker.value(value);
  return fits.tag === "ok" ? [] : fits.error.map((error) => ({ pointer: `${at}${error.pointer}`, words: `the value does not fit the schema of the state field (${error.keyword})` }));
}

/** The result of an action: the state after it, and the failure when it has one. */
interface ActionResult {
  readonly state: Readonly<Record<string, JsonValue>>;
  readonly failure?: DrawFailure;
}

/**
 * This function runs one action of a page. A call goes through the same rule as a binding with the kind `procedure`.
 * The output goes into its state field only when it fits the JSON Schema of the field. A failure keeps the old state.
 */
async function runPageAction(host: PagesHost, value: PageValue, action: NonNullable<PagesDrawInput["action"]>, state: ActionResult["state"], sources: SourceHost): Promise<ActionResult> {
  const fail = (code: DrawFailureCode, problems: readonly PageProblem[]): ActionResult => ({ state, failure: { action: action.id, code, problems } });
  const run = runAction(value, action.id, { event: (action.event ?? null) as JsonValue, state }, sources.procedures, shapesOf(host));
  if (run.tag === "err") return fail("REFUSED", run.error);
  if (run.value.kind === "set") return { state: { ...state, [run.value.field]: run.value.value } };

  const { procedure, input, into } = run.value;
  const at = `/actions/${value.actions.findIndex((item) => item.id === action.id)}/command`;
  if (!isFields(input)) return fail("REFUSED", [{ pointer: `${at}/call/value`, words: "expected a record as the input of the call" }]);
  const request: SourceRequest = { kind: PROCEDURE_SOURCE, name: procedure, args: input };
  const limits = limitsOf(host);
  let output: unknown;
  try {
    const refusal = await requestRefusal(request, sources);
    if (refusal !== undefined) return fail("REFUSED", [{ pointer: `${at}/call`, words: refusal }]);
    output = await readOpenSource(request, sources);
  } catch {
    // The span and the log record of the read have the error. Its message can hold private data, so it stays there
    return fail("SOURCE", [{ pointer: `${at}/call`, words: "the call failed" }]);
  }
  if (into === undefined) return { state };
  const rows = Array.isArray(output) ? output.length : rowCount(output);
  const problems =
    rows > limits.maxRows
      ? [{ pointer: `/state/${into}`, words: `expected ${limits.maxRows} rows or fewer, found ${rows}` }]
      : schemaProblems(Object.hasOwn(value.state, into) ? value.state[into]!.schema : false, output, `/state/${into}`);
  if (problems.length > 0) {
    recordCallFailure("BAD_OUTPUT", problems.length);
    return fail("BAD_OUTPUT", problems);
  }
  return { state: { ...state, [into]: output as JsonValue } };
}

/** This function gives the keys of the bindings that a draw reads: a block that its state hides reads nothing. */
function neededBindings(value: PageValue, state: ActionResult["state"]): string[] {
  const keys = new Set<string>();
  for (const block of Object.values(value.blocks)) {
    const { showIf } = block;
    if (showIf !== undefined && "bind" in showIf) keys.add(showIf.bind);
    else if (!shows(block, state)) continue;
    if (block.bind !== undefined) keys.add(block.bind);
  }
  return [...keys];
}

/** This function reads one binding with the rules and the limits. It gives the bound data or the failure. */
async function readPageBinding(host: PagesHost, key: string, binding: Binding, state: Fields, sources: SourceHost): Promise<Result<Bound, DrawFailure>> {
  const limits = limitsOf(host);
  const at = `/bindings/${key}`;
  const fail = (code: DrawFailureCode, problems: readonly PageProblem[]): Result<Bound, DrawFailure> => err({ binding: key, code, problems });
  const request = await bindingRequest(binding, state, sources);
  if (request.tag === "err") return fail("REFUSED", [{ pointer: `${at}/source`, words: request.error }]);

  const open = request.value;
  let broken = false;
  // The adapter reads the request that the rules opened, and no other request
  const read = async (): Promise<unknown> => {
    try {
      return await readOpenSource(open, sources);
    } catch (error) {
      broken = true;
      throw error;
    }
  };
  // The read has its own time budget in its span, so the second budget of the bind is longer
  const rows = await readBinding(binding, { id: key, state }, { ...host.draw, adapters: { [open.kind]: { read } } }, { ...limits, readBudgetMs: limits.readBudgetMs * 2 });
  if (rows.tag === "err") {
    if (broken) return fail("SOURCE", [{ pointer: `${at}/source`, words: "the read of the source failed" }]);
    return fail("SOURCE", rows.error.map((p) => ({ pointer: p.pointer.startsWith("/binding") ? `${at}${p.pointer.slice("/binding".length)}` : `${at}${p.pointer}`, words: p.words })));
  }
  const shape = (host.draw.shapes ?? SHAPES).find((item) => item.id === binding.shape)!;
  const cut = cutRows(rows.value.data, limits.maxRows);
  const steps = binding.steps?.length ?? 0;
  const cuts = [...rows.value.cuts, ...cut.cuts].map((item): StepCut => ({ part: item.part, limit: item.limit, total: item.total, step: item.step ?? steps }));
  return ok({ shape, data: cut.data as Bound["data"], cuts });
}

/** This function checks a plan again with its rows. A component whose rows do not fit gives the part `missing`. */
async function checkedPlan(host: PagesHost, value: PageValue, plan: BlockPlan): Promise<BlockPlan> {
  if (plan.kind !== "draw") return plan;
  const block = value.blocks[plan.block]!;
  const drawn = await drawBlock(host.draw, {
    id: block.major === undefined ? block.view : `${block.view}@${block.major}`,
    ...(block.props === undefined ? {} : { props: block.props }),
    ...(plan.data === undefined ? {} : { rows: plan.data }),
  });
  if (drawn.ok) return plan;
  // A block with no data draws with no rows: only its props count
  const problems = plan.data === undefined ? drawn.problems.filter((p) => p.pointer.startsWith("/props")) : drawn.problems;
  if (problems.length === 0) return plan;
  const table = plan.data !== undefined && rowCount(plan.data) <= limitsOf(host).maxRows;
  return {
    kind: "missing",
    block: plan.block,
    missing: `the view ${plan.view}: ${problems.map((p) => `${p.pointer} ${p.words}`).join("; ")}`,
    fallback: table ? "table" : "none",
    ...(table ? { data: plan.data } : {}),
    ...(plan.call === undefined ? {} : { call: plan.call }),
    ...(plan.title === undefined ? {} : { title: plan.title }),
    ...(plan.note === undefined ? {} : { note: plan.note }),
  };
}

/**
 * This function draws a page as the caller. It runs the action first, then it reads each binding that a visible block
 * uses. A source that a rule refuses gives the part `missing` with the reason, and no rows.
 */
export async function drawPageAs(host: PagesHost, input: PagesDrawInput, ctx: ProcedureContext): Promise<PagesDrawOutput> {
  const open = await openPage(host, input.id, ctx);
  if (open === undefined) return notFound();
  const page = await pageAt(open, input.version);
  if (page === undefined) return noVersion(open.page);
  const { value } = page;
  const given = input.state ?? {};
  const problems = stateProblems(value, given);
  if (problems.length > 0) return refused("INVALID", problems);

  const sources = await sourceHost(host, open, value, ctx);
  const before = { ...initialState(value), ...(given as Record<string, JsonValue>) };
  const acted = input.action === undefined ? { state: before } : await runPageAction(host, value, input.action, before, sources);
  const failures: DrawFailure[] = acted.failure === undefined ? [] : [acted.failure];

  const keys = neededBindings(value, acted.state).filter((key) => Object.hasOwn(value.bindings, key));
  const reads = await Promise.all(keys.map((key) => readPageBinding(host, key, value.bindings[key]!, acted.state, sources)));
  const bound: Record<string, NonNullable<DrawFacts["bound"]>[string]> = {};
  const reasons = new Map<string, string>();
  reads.forEach((read, index) => {
    const key = keys[index]!;
    if (read.tag === "ok") {
      bound[key] = read;
      return;
    }
    failures.push(read.error);
    reasons.set(key, read.error.problems.map((p) => p.words).join("; "));
    bound[key] = err({ stage: "source", path: [], expected: "rows", found: "undefined" });
  });

  const starter = acted.failure === undefined ? undefined : value.actions.find((action) => action.id === input.action?.id)?.on.block;
  const calls: Record<string, CallMark> = starter === undefined ? {} : { [starter]: { failed: acted.failure!.problems.map((p) => p.words).join("; ") } };
  const plans = await Promise.all(
    planPage(value, { catalog: host.draw.catalog, state: acted.state, bound, calls }).map((plan) => {
      const bind = value.blocks[plan.block]?.bind;
      const reason = bind === undefined ? undefined : reasons.get(bind);
      return plan.kind === "missing" && reason !== undefined ? { ...plan, missing: reason } : checkedPlan(host, value, plan);
    }),
  );
  return { ok: true, id: page.id, version: page.version, title: value.title, state: acted.state, plans, failures, at: timeOf(host) };
}
