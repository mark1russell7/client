/**
 * The store of the pages, as a parameter. The host gives an adapter of its own store, and this package keeps no page.
 *
 * - The store gives plain data. This file checks each document before a procedure uses it.
 * - A write names the head version that it read. The store refuses the write when the page has a different version.
 * - The store has no function that makes or removes a page. `commit` writes only a page that the store has.
 * - Each call of the store has a time budget. A store that fails or gives no answer is a `PageStoreCallError` for the caller.
 *
 * The versions and the proposals have the forms of the entry `/versions` of `@mark1russell7/coeval`.
 */

import type { Result } from "@mark1russell7/optional";
import { readProposal, readVersion, replayAt, type ProposalDoc, type VersionDoc } from "@mark1russell7/coeval/versions";
import { isPageChange, pageAlgebra, readPage, type PageChange, type PageValue, type ReadOptions, type StoredPage } from "@mark1russell7/render-page";
import { DrawBudgetError, withinBudget, type BudgetClock } from "./draw.js";
import { observedStore } from "./telemetry.js";

/** A version document of a page. Its field `page` has the id of the page. */
export type PageVersion = VersionDoc<PageChange, "page">;

/** A proposal document of a page. Its field `page` has the id of the page. */
export type PageProposal = ProposalDoc<PageChange, "page">;

/** One write of a page. The store writes all its documents, or none. */
export interface PageWrite {
  /** The id of the page. */
  readonly id: string;
  /** The version that the stored page must have. With another version, or with no page, the store writes nothing. */
  readonly head: number;
  /** The next page. A write of a proposal only has no page. */
  readonly page?: StoredPage;
  /** The document of the new version. It comes with each next page. */
  readonly version?: PageVersion;
  /**
   * A proposal document, and the state that the store must have before the write. `absent`: no proposal has the id.
   * `open`: the proposal with the id has no end. With another state, the store writes nothing.
   */
  readonly proposal?: { readonly before: "absent" | "open"; readonly doc: PageProposal };
}

/** The store of the pages of a host. Each function can give a promise. */
export interface PageStore {
  /** This function gives the stored page with the id, or `undefined`. */
  readonly page: (id: string) => unknown;
  /** This function gives the version documents of a page, in any order. */
  readonly versions: (id: string) => readonly unknown[] | Promise<readonly unknown[]>;
  /** This function gives the proposal documents of a page, in any order. */
  readonly proposals: (id: string) => readonly unknown[] | Promise<readonly unknown[]>;
  /**
   * This function writes the documents of a write in one transaction. It gives true after the write. It gives false, and
   * writes nothing, when the page is absent, its version is not `head`, or the state of the proposal is different.
   */
  readonly commit: (write: PageWrite) => boolean | Promise<boolean>;
}

/** The error of a document of the store that does not pass its check. The message holds pointers and no content. */
export class PageStoreError extends Error {
  override readonly name = "PageStoreError";
  /** The code of the error. */
  readonly code = "BAD_STORE";
}

/** A function of the store of the pages, or `workspaces`: the function of the host that gives the model of the workspaces. */
export type PageStoreOperation = keyof PageStore | "workspaces";

/** The default time budget of each call of the store, in milliseconds. */
const STORE_BUDGET_MS = 5_000;

/** This function gives the time budget of each call of the store. A budget that is not a positive finite number is an error. */
export function storeBudget(given: number = STORE_BUDGET_MS): number {
  if (!Number.isFinite(given) || given <= 0) throw new RangeError(`The time budget storeBudgetMs must be a positive finite number, found ${String(given)}`);
  return given;
}

/** The words of a failed call of the store, for each code. */
const CALL_WORDS = { STORE_TIMEOUT: "gave no answer in its time budget", STORE_FAILED: "failed" } as const;

/**
 * The error of a call of the store that failed, or that passed its time budget.
 *
 * - The message holds no text of the store, because that text can be private. The field `cause` has the first error for
 *   the code of the host, and no face sends it to a caller.
 * - A failed read is retryable. A failed write is not, because the store can have the write and lose only its answer.
 */
export class PageStoreCallError extends Error {
  override readonly name = "PageStoreCallError";
  /** The code: `STORE_TIMEOUT` after the time budget, and `STORE_FAILED` for an error of the store. */
  readonly code: "STORE_TIMEOUT" | "STORE_FAILED";
  /** The function of the store. */
  readonly operation: PageStoreOperation;
  /** True when the caller can do the same call again. */
  readonly retryable: boolean;
  constructor(operation: PageStoreOperation, cause: unknown) {
    const code = cause instanceof DrawBudgetError ? "STORE_TIMEOUT" : "STORE_FAILED";
    const write = operation === "commit";
    super(`The store of the pages ${CALL_WORDS[code]} (${operation})${write ? ". It is not known if the store has the write: read the page again" : ""}`, { cause });
    this.code = code;
    this.operation = operation;
    this.retryable = !write;
  }
}

/**
 * This function does one call of the store, or of the function `workspaces` of the host. The call has a time budget, a
 * span and a point of the store histogram. A call that fails gives a `PageStoreCallError`. An answer after the budget is
 * lost.
 */
async function guardedCall<T>(operation: PageStoreOperation, run: () => T | Promise<T>, budgetMs: number, clock?: BudgetClock): Promise<T> {
  const failure = (error: unknown): PageStoreCallError => (error instanceof PageStoreCallError ? error : new PageStoreCallError(operation, error));
  // The telemetry has the code of a passed budget, and the class of each other error of the store
  const timed = (): Promise<T> =>
    withinBudget(run, budgetMs, "A call of the store of the pages", clock).catch((error: unknown) => {
      throw error instanceof DrawBudgetError ? failure(error) : error;
    });
  try {
    return await observedStore(operation, timed);
  } catch (error) {
    throw failure(error);
  }
}

/**
 * This function gives a store whose calls have a time budget, a span and a point of the store histogram. A call that
 * fails gives a `PageStoreCallError`. An answer that comes after the budget is lost.
 */
export function guardedStore(store: PageStore, budgetMs: number, clock?: BudgetClock): PageStore {
  return {
    page: (id) => guardedCall("page", () => store.page(id), budgetMs, clock),
    versions: (id) => guardedCall("versions", () => store.versions(id), budgetMs, clock),
    proposals: (id) => guardedCall("proposals", () => store.proposals(id), budgetMs, clock),
    commit: (write) => guardedCall("commit", () => store.commit(write), budgetMs, clock),
  };
}

/**
 * This function gives the model of the workspaces from the function of the host, with the time budget of the store. A
 * host that fails or gives no answer in time gives a `PageStoreCallError` with the operation `workspaces`.
 */
export function guardedWorkspaces<T>(workspaces: () => T | Promise<T>, budgetMs: number, clock?: BudgetClock): Promise<T> {
  return guardedCall("workspaces", workspaces, budgetMs, clock);
}

/** This function gives the checked page with the id, or `undefined` when the store has none. */
export async function storedPage(store: PageStore, id: string, options: ReadOptions): Promise<StoredPage | undefined> {
  const data = await store.page(id);
  if (data === undefined || data === null) return undefined;
  const read = readPage(data, options);
  if (read.tag === "err") throw new PageStoreError(`The store gave a bad page: ${read.error.map((p) => p.pointer || "/").join(", ")}`);
  if (read.value.id !== id) throw new PageStoreError("The store gave a page with a different id");
  return read.value;
}

/** This function gives the checked documents of a list, or a `PageStoreError` for the first bad one. */
function checkedDocs<T extends { readonly page: string }>(what: string, id: string, list: readonly unknown[], read: (data: unknown) => Result<T, readonly { path: string }[]>): T[] {
  return list.map((data) => {
    const doc = read(data);
    if (doc.tag === "err") throw new PageStoreError(`The store gave a bad ${what}: ${doc.error.map((p) => p.path || "/").join(", ")}`);
    if (doc.value.page !== id) throw new PageStoreError(`The store gave a ${what} of a different page`);
    return doc.value;
  });
}

/** This function gives the checked version documents of a page. */
export async function storedVersions(store: PageStore, id: string): Promise<PageVersion[]> {
  return checkedDocs("version", id, await store.versions(id), (data) => readVersion<PageChange, "page">(data, { subject: "page", isChange: isPageChange }));
}

/** This function gives the checked proposal documents of a page, in the order of their numbers. */
export async function storedProposals(store: PageStore, id: string): Promise<PageProposal[]> {
  const list = checkedDocs("proposal", id, await store.proposals(id), (data) => readProposal<PageChange, "page">(data, { subject: "page", isChange: isPageChange }));
  return list.sort((a, b) => a.number - b.number);
}

/** This function gives the value of a page at a version: the replay of the version documents 1 to `version`. */
export function valueAt(versions: readonly PageVersion[], version: number): PageValue {
  const replayed = replayAt(pageAlgebra, versions, version);
  if (replayed.tag === "err") throw new PageStoreError(`The version documents do not give version ${version} (${replayed.error.kind})`);
  return replayed.value;
}
