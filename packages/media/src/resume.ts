/**
 * The uploads that go on after a reload of the page or a lost network: the entry `./resume`. It operates in a browser.
 *
 * - `uploadKept()` writes the upload in a journal before its first call, and removes it at the end. The journal of a
 *   browser is `indexedDbUploadJournal()`.
 * - `resumeUploads()` starts each upload of the journal again. It asks `media.status` for the ranges of the store, and sends
 *   only the missing chunks.
 * - `keepUploadsGoing()` starts them when the page loads, when the network is back, and again after a wait.
 *
 * Two tabs do not send one upload at the same time: each upload runs under a lock with its name. The lock of a browser
 * is the Web Locks API, and the browser frees the lock of a tab that closes.
 *
 * ```ts
 * const journal = indexedDbUploadJournal();
 * const going = keepUploadsGoing(call, { journal });
 * await uploadKept(call, { journal, name: "shelf-3", document, files: [{ id, source: file }] });
 * ```
 */

import { wallClock, type WallClock } from "@mark1russell7/algebra/clock";
import { realClock } from "@mark1russell7/service/clock";
import { IdbStoreConnection, type IndexedDbOptions } from "@procedures/store/indexeddb";
import type { MediaDocument } from "./document.js";
import { createOwnerToken } from "./media-store.js";
import { browserNetwork } from "./network.js";
import { bytesOfFiles, isOpenMediaUpload, openUploadsOf, type MediaUploadJournal, type OpenMediaFile, type OpenMediaUpload } from "./open-uploads.js";
import { noteJournalFailure } from "./telemetry.js";
import { MediaUploadError, uploadMedia, type MediaCall, type MediaUploadResult, type UploadMediaOptions } from "./upload.js";
import { abortController } from "./web.js";

export {
  memoryUploadJournal,
  type MediaBlob,
  type MediaFileHandle,
  type MediaFileSource,
  type MediaUploadJournal,
  type OpenMediaFile,
  type OpenMediaUpload,
} from "./open-uploads.js";

/** The default name of the IndexedDB database of the open uploads. */
export const DEFAULT_UPLOAD_DATABASE = "procedures-media-uploads";

/** The options of `indexedDbUploadJournal()`. */
export interface IndexedDbUploadJournalOptions extends IndexedDbOptions {
  /** The name of the database. Two hosts or two persons on one origin need two names. The default is `DEFAULT_UPLOAD_DATABASE`. */
  readonly database?: string | undefined;
}

/** The object store of the records in a transaction. */
type UploadRecords = Parameters<Parameters<IdbStoreConnection["run"]>[1]>[0];

/**
 * This function gives a journal in IndexedDB. The browser keeps the files of a record with it, also after the page
 * closes. A write is durable when its promise resolves.
 */
export function indexedDbUploadJournal(options: IndexedDbUploadJournalOptions = {}): MediaUploadJournal & { close(): Promise<void> } {
  const store = new IdbStoreConnection(options.database ?? DEFAULT_UPLOAD_DATABASE, "uploads", { keyPath: "name" }, options.indexedDB);
  /** This function runs a step in one transaction, when the record of the name has the token. */
  const change = (name: string, token: string, step: (uploads: UploadRecords) => unknown): Promise<void> =>
    store.run("readwrite", (uploads, fail) => {
      const found = uploads.get(name);
      found.onsuccess = () => {
        try {
          if (isOpenMediaUpload(found.result) && found.result.token === token) step(uploads);
        } catch (error) {
          fail(error);
        }
      };
      return () => undefined;
    });
  return {
    put: (upload) =>
      store.run("readwrite", (uploads) => {
        uploads.put(upload);
        return () => undefined;
      }),
    list: () =>
      store.run("readonly", (uploads) => {
        const all = uploads.getAll();
        return () => openUploadsOf(all.result);
      }),
    update: (upload) => change(upload.name, upload.token, (uploads) => uploads.put(upload)),
    remove: (name, token) => change(name, token, (uploads) => uploads.delete(name)),
    clear: () =>
      store.run("readwrite", (uploads) => {
        uploads.clear();
        return () => undefined;
      }),
    close: () => store.close(),
  };
}

/** The locks of the uploads: one upload with a name runs at a time. */
export interface MediaUploadLocks {
  /** This function runs the work under the lock of the name. It gives undefined, with no run, when another tab or call has the lock. */
  run<T>(name: string, work: () => Promise<T>): Promise<{ readonly value: T } | undefined>;
}

interface LockManager {
  request<T>(name: string, options: { readonly ifAvailable: true }, work: (lock: unknown) => Promise<T>): Promise<T>;
}

/** The names of the uploads of this process, for a platform with no Web Locks API. */
const running = new Set<string>();

/**
 * This function gives the locks of the browser (the Web Locks API), so the tabs of one origin share them. On a platform
 * without the API, the locks hold in this process only.
 */
export function uploadLocks(): MediaUploadLocks {
  const locks = (globalThis as unknown as { readonly navigator?: { readonly locks?: LockManager } }).navigator?.locks;
  if (locks !== undefined) {
    return { run: (name, work) => locks.request(`procedures-media-upload:${name}`, { ifAvailable: true }, async (lock) => (lock === null ? undefined : { value: await work() })) };
  }
  return {
    async run(name, work) {
      if (running.has(name)) return undefined;
      running.add(name);
      try {
        return { value: await work() };
      } finally {
        running.delete(name);
      }
    },
  };
}

/** The options that a new upload and the start of the old uploads share. */
interface KeptOptions extends Omit<UploadMediaOptions, "name" | "document" | "bytesOf" | "start" | "token" | "onStored"> {
  /** The journal of the open uploads. */
  readonly journal: MediaUploadJournal;
  /** The locks of the uploads. The default is `uploadLocks()`. */
  readonly locks?: MediaUploadLocks | undefined;
  /** The clock of the instant of a record. The default is `wallClock()` of algebra. */
  readonly wall?: WallClock | undefined;
}

/** The options of `uploadKept()`. */
export interface UploadKeptOptions extends KeptOptions {
  /** The name of the document in the store. */
  readonly name: string;
  /** The document. */
  readonly document: MediaDocument;
  /** The files of the document whose bytes the store can ask for. */
  readonly files: readonly OpenMediaFile[];
  /** The owner token of the document. The default is the token of the open upload with this name in the journal, or a new token. */
  readonly token?: string | undefined;
}

/** The answer of `uploadKept()`. */
export interface KeptUploadResult extends MediaUploadResult {
  /** False when the journal did not take the upload, for example with a full disk. Such an upload does not go on after a reload. */
  readonly kept: boolean;
}

/**
 * The codes of the errors that each new start of an upload gives again. The upload leaves the journal. Each other error
 * keeps the upload: a cut, a stop, an ended session or a file with no permission.
 */
const ENDED_CODES: ReadonlySet<unknown> = new Set(["BAD_HASH", "BAD_BYTES", "NO_FILE", "NOT_OWNER", "NO_DOCUMENT", "BAD_DOCUMENT", "SIZE_CONFLICT", "VALIDATION_ERROR", "BAD_REQUEST"]);

const isEnded = (error: unknown): boolean => ENDED_CODES.has((error as { readonly code?: unknown } | null | undefined)?.code);

/** This function runs one step of the journal. A journal that fails does not stop an upload: the failure is a log record, and the result is false. */
async function noted(step: "put" | "stored" | "remove", run: () => Promise<void>): Promise<boolean> {
  try {
    await run();
    return true;
  } catch (error) {
    noteJournalFailure(step, error);
    return false;
  }
}

/** This function gives the records of the journal. A journal that does not give them is a log record, and the error goes to the caller. */
async function listed(journal: MediaUploadJournal): Promise<readonly OpenMediaUpload[]> {
  try {
    return await journal.list();
  } catch (error) {
    noteJournalFailure("list", error);
    throw error;
  }
}

/** This function writes that the store has the document, when the journal still has the record of this upload. */
async function markStored(journal: MediaUploadJournal, upload: OpenMediaUpload): Promise<void> {
  const stored = { ...upload, stored: true };
  if (journal.update !== undefined) return journal.update(stored);
  if ((await journal.list()).some(({ name, token }) => name === upload.name && token === upload.token)) await journal.put(stored);
}

/** The loops of `keepUploadsGoing()` of this page, by their journal. */
const loops = new WeakMap<MediaUploadJournal, Set<() => void>>();

/** This function sends one open upload, and removes its record when the upload ended. */
async function sendOpen(call: MediaCall, upload: OpenMediaUpload, options: KeptOptions): Promise<MediaUploadResult> {
  const { journal, locks: _locks, wall: _wall, ...rest } = options;
  try {
    const result = await uploadMedia(call, {
      ...rest,
      name: upload.name,
      document: upload.document,
      bytesOf: bytesOfFiles(upload.files),
      token: upload.token,
      start: upload.stored ? "status" : "put",
      onStored: async () => void (await noted("stored", () => markStored(journal, upload))),
    });
    // The store has each byte. A record that stays only asks the store again at the next load.
    await noted("remove", () => journal.remove(upload.name, upload.token));
    return result;
  } catch (error) {
    if (isEnded(error)) await noted("remove", () => journal.remove(upload.name, upload.token));
    throw error;
  }
}

/**
 * This function uploads a document as `uploadMedia()` does, and keeps the upload in the journal until it ends. After a
 * reload of the page, `resumeUploads()` goes on with it.
 *
 * The journal can have an open upload with the same name, for example when the person starts a failed upload again. With
 * no `token`, the new upload takes the token of that record, because the store gives the document only to its owner.
 *
 * It throws a `MediaUploadError`:
 *
 * - `BUSY`: another tab or call sends a document with the same name.
 * - `OPEN_UPLOAD`: the journal has an open upload with the same name and another token. The record stays, because it can have the
 *   only copy of its token. `journal.remove(name, token)` removes it.
 *
 * When the journal does not give its records, the upload runs and the function writes no record: `kept` is false.
 */
export async function uploadKept(call: MediaCall, options: UploadKeptOptions): Promise<KeptUploadResult> {
  const { name, document, files, token, ...rest } = options;
  const { journal, signal } = options;
  const isStopped = (): boolean => signal?.aborted === true;
  const done = await (options.locks ?? uploadLocks()).run(name, async () => {
    // With no list, the journal can have a record of this name with the only copy of its token: a put must not replace it
    const records = await listed(journal).catch(() => undefined);
    const before = records?.find((open) => open.name === name);
    if (before !== undefined && token !== undefined && before.token !== token) {
      throw new MediaUploadError("OPEN_UPLOAD", `The journal has an open upload of the document ${name} with another token`);
    }
    // A stopped upload writes no record: a sign-out can have removed the records
    if (isStopped()) throw signal?.reason ?? new MediaUploadError("ABORTED", `The signal stopped the upload of ${name}`);
    const upload: OpenMediaUpload = { name, document, files, token: token ?? before?.token ?? createOwnerToken(), stored: false, at: (options.wall ?? wallClock()).now() };
    const kept = records !== undefined && (await noted("put", () => journal.put(upload)));
    try {
      return { ...(await sendOpen(call, upload, rest)), kept };
    } catch (error) {
      // The upload stays open, so the loop of this page tries it again. A person who stopped it does not want that now.
      if (kept && !isEnded(error) && !isStopped()) for (const tryLater of loops.get(journal) ?? []) tryLater();
      throw error;
    }
  });
  if (done === undefined) throw new MediaUploadError("BUSY", `Another tab or call sends the document ${name} now`);
  return done.value;
}

/** The state of one upload after `resumeUploads()`. */
export type ResumedUpload =
  /** The store has each file of the document. */
  | { readonly name: string; readonly state: "done"; readonly result: MediaUploadResult }
  /** Another tab sends this upload at this time. */
  | { readonly name: string; readonly state: "busy" }
  /** The upload did not end, and the journal keeps it. With the code `NO_BYTES`, the person gives the file or the permission again. */
  | { readonly name: string; readonly state: "open"; readonly error: unknown }
  /** The upload cannot end, or it is too old. The journal has no record of it. `error` is absent for an old upload. */
  | { readonly name: string; readonly state: "ended"; readonly error?: unknown };

/** The options of `resumeUploads()`. */
export interface ResumeUploadsOptions extends KeptOptions {
  /** The age of the oldest upload that starts again, in milliseconds. The journal drops an older one. The default is `DEFAULT_UPLOAD_AGE_MS`. */
  readonly maxAgeMs?: number | undefined;
}

/** The default age of the oldest upload that starts again: 7 days. */
export const DEFAULT_UPLOAD_AGE_MS: number = 7 * 24 * 60 * 60 * 1000;

/**
 * This function starts each upload of the journal again, one after the other, the oldest first. It sends only the
 * chunks that the store does not have. An upload that fails does not stop the next one.
 */
export async function resumeUploads(call: MediaCall, options: ResumeUploadsOptions): Promise<readonly ResumedUpload[]> {
  const { maxAgeMs = DEFAULT_UPLOAD_AGE_MS, ...rest } = options;
  const { journal } = options;
  const locks = options.locks ?? uploadLocks();
  const now = (options.wall ?? wallClock()).now();
  const states: ResumedUpload[] = [];
  for (const { name } of await listed(journal)) {
    if (options.signal?.aborted === true) break;
    const state = await locks.run(name, async (): Promise<ResumedUpload | undefined> => {
      // The lock is ours now: another tab can have ended the upload after the list
      const upload = (await listed(journal)).find((open) => open.name === name);
      if (upload === undefined) return undefined;
      if (now - upload.at > maxAgeMs) {
        await noted("remove", () => journal.remove(name, upload.token));
        return { name, state: "ended" };
      }
      try {
        return { name, state: "done", result: await sendOpen(call, upload, rest) };
      } catch (error) {
        return { name, state: isEnded(error) ? "ended" : "open", error };
      }
    });
    if (state === undefined) states.push({ name, state: "busy" });
    else if (state.value !== undefined) states.push(state.value);
  }
  return states;
}

/** The options of `keepUploadsGoing()`. */
export interface KeepUploadsOptions extends ResumeUploadsOptions {
  /** The wait before a new start when an upload stays open, in milliseconds. The default is 60 seconds. */
  readonly againMs?: number | undefined;
  /** This function gets the state of each upload after each start. */
  readonly onResumed?: ((states: readonly ResumedUpload[]) => void) | undefined;
  /** This function gets the error of a journal that does not open. The function tries again after `againMs`. */
  readonly onError?: ((error: unknown) => void) | undefined;
}

/** The running uploads of `keepUploadsGoing()`. */
export interface KeptUploads {
  /** This function starts the open uploads at once, for example after a sign-in. A start that runs is not started a second time. */
  resume(): Promise<void>;
  /** This function stops the uploads. The journal keeps each open one. */
  stop(): void;
}

/**
 * This function goes on with the open uploads, at once and when the network is back. While an upload stays open or
 * another tab has it, the function tries again after `againMs`. An `uploadKept()` of this page with the same journal object
 * that stays open also gets this new try. A page starts the function one time when it loads.
 */
export function keepUploadsGoing(call: MediaCall, options: KeepUploadsOptions): KeptUploads {
  const { againMs = 60_000, onResumed, onError, signal, ...rest } = options;
  const clock = options.clock ?? realClock;
  const stopper = abortController();
  let cancel: (() => void) | undefined;
  let running: Promise<void> | undefined;

  /** This function starts the open uploads after `againMs`, when no start waits. */
  const later = (): void => {
    if (!stopper.signal.aborted) cancel ??= clock.after(againMs, () => {
      cancel = undefined;
      // A start that runs now can have read the journal before the record of the upload
      if (running === undefined) void resume();
      else later();
    });
  };
  const run = async (): Promise<void> => {
    cancel?.();
    cancel = undefined;
    try {
      const states = await resumeUploads(call, { ...rest, signal: stopper.signal });
      if (states.some(({ state }) => state === "open" || state === "busy")) later();
      if (!stopper.signal.aborted) onResumed?.(states);
    } catch (error) {
      later();
      onError?.(error);
    }
  };
  const resume = (): Promise<void> => {
    if (stopper.signal.aborted) return Promise.resolve();
    return (running ??= run().finally(() => (running = undefined)));
  };

  const forget = (options.network ?? browserNetwork())?.onOnline(() => void resume());
  const waiting = loops.get(options.journal) ?? new Set();
  loops.set(options.journal, waiting.add(later));
  const stop = (): void => {
    cancel?.();
    forget?.();
    waiting.delete(later);
    signal?.removeEventListener("abort", stop);
    stopper.abort(signal?.reason);
  };
  if (signal?.aborted === true) stop();
  else {
    signal?.addEventListener("abort", stop, { once: true });
    void resume();
  }
  return { resume, stop };
}
