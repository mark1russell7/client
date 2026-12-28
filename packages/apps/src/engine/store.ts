/**
 * The store of the saved apps, as a parameter. The host gives an adapter of its own store, and this package keeps no app.
 *
 * - An app has one record, its version documents and its proposal documents. The record has the manifest of the head version.
 * - The store gives plain data. This file checks each document before the engine uses it.
 * - Each write names the number of the record that it read. The store refuses the write when the record has a different number.
 * - Each call of the store has a time budget. A store that fails or gives no answer is an `AppStoreCallError` for the caller.
 *
 * The versions and the proposals have the forms of the entry `/versions` of `@mark1russell7/coeval`.
 */

import type { Result } from "@mark1russell7/optional";
import { decodeArray, decodeFields, decodeOptional, decoderOf, pathText, type Decoder } from "@mark1russell7/optional/read";
import { readProposal, readVersion } from "@mark1russell7/coeval/versions";
import { withinBudget, type BudgetClock } from "@procedures/client/observed";
import { isAppChange, readAppDoc, type AppChange } from "../changes.js";
import { observedStore } from "../telemetry.js";
import type { AppManifest } from "../types.js";
import { AppStoreCallError, AppStoreError, type AppStoreOperation } from "./errors.js";
import { historyOf, type AppHistoryDocs, type AppProposalDoc, type AppVersionDoc } from "./history.js";
import type { AppCard } from "./publish.js";

/** The live version of an app: the manifest that its readers get. */
export interface AppLive {
  /** The number of the version. */
  readonly version: number;
  /** The manifest of the version. */
  readonly manifest: AppManifest;
  /** The person who made it live. */
  readonly by: string;
  /** The time of the publish. */
  readonly at: string;
}

/** The bookmark of a version: a title that a person gave it. */
export interface AppBookmark {
  /** The number of the version. */
  readonly version: number;
  /** The title. */
  readonly title: string;
  /** The person who gave the title. */
  readonly by: string;
  /** The time of the title. */
  readonly at: string;
}

/** The record of one app. The store keeps one for each app name of a workspace. */
export interface AppRecord {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The name of the app. */
  readonly name: string;
  /** The number of the last write of the record: 1 for the first one. Each write adds 1. */
  readonly seq: number;
  /** The number of the last save. It is 0 for an app that only has proposals. */
  readonly rev: number;
  /** The head version. It is 0 for an app that the host saved before it had versions. */
  readonly head: number;
  /** The manifest of the head version, or null for an app that only has proposals. */
  readonly manifest: AppManifest | null;
  /** The person of the last save, or of the first proposal of an app with no save. */
  readonly by: string;
  /** The time of that save or proposal. */
  readonly at: string;
  /** The number of the last proposal. It is 0 for an app with no proposal. */
  readonly proposals: number;
  /** The number of the open proposals. */
  readonly open: number;
  /** The live version, or null for an app that is not live. */
  readonly live: AppLive | null;
  /** The card of the last publish, or null. */
  readonly card: AppCard | null;
  /** The version that was live at the last end of a publish, or null. */
  readonly was: number | null;
  /** The person and the time of a remove, or null. */
  readonly removed: { readonly by: string; readonly at: string } | null;
  /** The bookmarks of the versions, one for each version at most. A record with no bookmark has no such field. */
  readonly bookmarks?: readonly AppBookmark[];
}

/** One write of an app. The store writes all its documents, or none. */
export interface AppWrite {
  /** The id of the workspace. */
  readonly workspace: string;
  /** The name of the app. */
  readonly name: string;
  /** The number that the stored record must have. It is 0 when the store must have no record. */
  readonly seq: number;
  /** The next record. Its number is `seq` + 1. */
  readonly record: AppRecord;
  /** The new version documents. The store must have none of them. */
  readonly versions: readonly AppVersionDoc[];
  /** A new proposal document, or the next state of a stored one. */
  readonly proposal?: AppProposalDoc;
}

/** The store of the apps of a host. Each function can give a promise. */
export interface AppStore {
  /** This function gives the record of an app, or `undefined`. */
  readonly app: (workspace: string, name: string) => unknown;
  /** This function gives the records of a workspace, in any order. The removed apps are in the list. */
  readonly apps: (workspace: string) => readonly unknown[] | Promise<readonly unknown[]>;
  /** This function gives the version documents of an app, in any order. */
  readonly versions: (workspace: string, name: string) => readonly unknown[] | Promise<readonly unknown[]>;
  /** This function gives the proposal documents of an app, in any order. */
  readonly proposals: (workspace: string, name: string) => readonly unknown[] | Promise<readonly unknown[]>;
  /**
   * This function writes the documents of a write in one transaction. It gives true after the write. It gives false, and
   * writes nothing, when the record has a different number, or when the store has one of the new versions.
   */
  readonly commit: (write: AppWrite) => boolean | Promise<boolean>;
}

/** The default time budget of each call of the store, in milliseconds. */
const STORE_BUDGET_MS = 5_000;

/** This function gives the time budget of each call of the store. A budget that is not a positive finite number is an error. */
export function storeBudget(given: number = STORE_BUDGET_MS): number {
  if (!Number.isFinite(given) || given <= 0) throw new RangeError(`The time budget storeBudgetMs must be a positive finite number, found ${String(given)}`);
  return given;
}

/** The guard of the calls of a host: it does one call with the time budget, a span and a point of the store histogram. */
export type StoreGuard = <T>(operation: AppStoreOperation, run: () => T | Promise<T>) => Promise<T>;

/**
 * This function gives the guard for a time budget. A call that fails gives an `AppStoreCallError`. An answer after the budget is lost.
 */
export function storeGuard(budgetMs: number, clock?: BudgetClock): StoreGuard {
  return async (operation, run) => {
    const late = (): AppStoreCallError => new AppStoreCallError(operation, "STORE_TIMEOUT");
    try {
      // The span has the code of a passed budget, and the class of each other error of the store.
      return await observedStore(operation, () => withinBudget(run, budgetMs, late, clock));
    } catch (error) {
      throw error instanceof AppStoreCallError ? error : new AppStoreCallError(operation, "STORE_FAILED", error);
    }
  };
}

/** This function gives a store with each call behind a guard. */
export function guardedStore(store: AppStore, guard: StoreGuard): AppStore {
  return {
    app: (workspace, name) => guard("app", () => store.app(workspace, name)),
    apps: (workspace) => guard("apps", () => store.apps(workspace)),
    versions: (workspace, name) => guard("versions", () => store.versions(workspace, name)),
    proposals: (workspace, name) => guard("proposals", () => store.proposals(workspace, name)),
    commit: (write) => guard("commit", () => store.commit(write)),
  };
}

const text = decoderOf((value) => (typeof value === "string" ? value : undefined), "text");
const person = decoderOf((value) => (typeof value === "string" && value !== "" ? value : undefined), "the id of a person");
const time = decoderOf((value) => (typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : undefined), "a time");
const manifest = decoderOf((value) => {
  const read = readAppDoc(value);
  return read.tag === "ok" ? read.value : undefined;
}, "a manifest of app/1");

/** This function gives the decoder of a whole number that is not less than `min`. */
const wholeFrom = (min: number): Decoder<number> => decoderOf((value) => (Number.isSafeInteger(value) && (value as number) >= min ? (value as number) : undefined), `a whole number from ${min}`);

/** This function gives the decoder of a value that can be null. An absent value is null too. */
const orNull = <T>(decoder: Decoder<T>): Decoder<T | null> => {
  const optional = decodeOptional(decoder);
  return (value) => {
    const read = optional(value);
    return read.tag === "ok" ? { ...read, value: read.value ?? null } : read;
  };
};

const decodeRecord = decodeFields({
  workspace: text,
  name: text,
  seq: wholeFrom(1),
  rev: wholeFrom(0),
  head: wholeFrom(0),
  manifest: orNull(manifest),
  by: person,
  at: time,
  proposals: wholeFrom(0),
  open: wholeFrom(0),
  live: orNull(decodeFields({ version: wholeFrom(1), manifest, by: person, at: time })),
  card: orNull(decodeFields({ title: text, icon: orNull(text), picture: orNull(text) })),
  was: orNull(wholeFrom(1)),
  removed: orNull(decodeFields({ by: person, at: time })),
  bookmarks: decodeOptional(decodeArray(decodeFields({ version: wholeFrom(1), title: text, by: person, at: time }))),
});

/** This function gives the checked record of the data. Data with a bad field, or of a different app, gives an `AppStoreError`. */
export function checkedRecord(data: unknown, workspace: string, name?: string): AppRecord {
  const read = decodeRecord(data);
  if (read.tag === "err") throw new AppStoreError(`The store gave a bad app record: ${pathText(read.error.path)}`);
  const { bookmarks, ...fields } = read.value;
  const record: AppRecord = bookmarks === undefined ? fields : { ...fields, bookmarks };
  if (record.workspace !== workspace || (name !== undefined && record.name !== name)) throw new AppStoreError("The store gave the record of a different app");
  if (record.manifest !== null && record.manifest.identity.name !== record.name) throw new AppStoreError("The store gave a bad app record: $.manifest.identity.name");
  return record;
}

/** This function gives the checked record of an app, or `undefined` when the store has none. */
export async function storedApp(store: AppStore, workspace: string, name: string): Promise<AppRecord | undefined> {
  const data = await store.app(workspace, name);
  return data === undefined || data === null ? undefined : checkedRecord(data, workspace, name);
}

/** The records of a workspace, and the number of the records that do not pass the check. */
export interface StoredApps {
  /** The good records, in the order of their names. */
  readonly records: readonly AppRecord[];
  /** The number of the bad records. One bad record does not hide the other apps. */
  readonly unread: number;
}

/** This function gives the records of a workspace. It counts a record that does not pass the check, and goes on. */
export async function storedApps(store: AppStore, workspace: string): Promise<StoredApps> {
  const list = await store.apps(workspace);
  const records = list.flatMap((data) => {
    try {
      return [checkedRecord(data, workspace)];
    } catch (error) {
      if (error instanceof AppStoreError) return [];
      throw error;
    }
  });
  return { records: records.sort((a, b) => (a.name < b.name ? -1 : 1)), unread: list.length - records.length };
}

/** This function gives the checked documents of a list, or an `AppStoreError` for the first bad one. */
function checkedDocs<T extends { readonly app: string }>(what: string, name: string, list: readonly unknown[], read: (data: unknown) => Result<T, readonly { path: string }[]>): T[] {
  return list.map((data) => {
    const doc = read(data);
    if (doc.tag === "err") throw new AppStoreError(`The store gave a bad ${what}: ${doc.error.map((problem) => problem.path || "/").join(", ")}`);
    if (doc.value.app !== name) throw new AppStoreError(`The store gave a ${what} of a different app`);
    return doc.value;
  });
}

/** The forms of the documents of an app, for the readers of coeval. */
const FORMS = { subject: "app", isChange: isAppChange } as const;

/** This function gives the checked version documents of an app. */
export const storedVersions = async (store: AppStore, workspace: string, name: string): Promise<AppVersionDoc[]> =>
  checkedDocs("version", name, await store.versions(workspace, name), (data) => readVersion<AppChange, "app">(data, FORMS));

/** This function gives the checked proposal documents of an app. */
export const storedProposals = async (store: AppStore, workspace: string, name: string): Promise<AppProposalDoc[]> =>
  checkedDocs("proposal", name, await store.proposals(workspace, name), (data) => readProposal<AppChange, "app">(data, FORMS));

/** The times that the engine reads the documents of an app again when a write comes between its reads. */
export const READ_TRIES = 3;

/** This function tells if the documents agree with the record: each version to the head, each proposal, and the count of the open ones. */
const agree = (record: AppRecord, docs: AppHistoryDocs): boolean =>
  docs.versions.length === record.head &&
  docs.versions.every(({ version }, at) => version === at + 1) &&
  docs.proposals.length === record.proposals &&
  docs.proposals.every(({ number }, at) => number === at + 1) &&
  docs.proposals.filter((doc) => doc.decided === undefined).length === record.open;

/** The record of an app with its documents. */
export interface StoredHistory {
  /** The record. */
  readonly record: AppRecord;
  /** The versions and the proposals that agree with the record. */
  readonly docs: AppHistoryDocs;
}

/**
 * This function gives the record of an app with its documents, or `undefined` when the store has no record. The reads are not
 * one transaction. When a write comes between them, the function reads again. Documents that do not agree after three reads give an `AppStoreError`.
 */
export async function storedHistory(store: AppStore, workspace: string, name: string): Promise<StoredHistory | undefined> {
  for (let tries = READ_TRIES; tries > 0; tries--) {
    const record = await storedApp(store, workspace, name);
    if (record === undefined) return undefined;
    const [versions, proposals] = await Promise.all([storedVersions(store, workspace, name), storedProposals(store, workspace, name)]);
    const docs = historyOf(versions, proposals);
    if (agree(record, docs)) return { record, docs };
  }
  throw new AppStoreError("The store gave versions or proposals that do not agree with the record of the app");
}
