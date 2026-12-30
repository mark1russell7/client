/**
 * The entry `@procedures/datastore/entries`: the save and the delete of entries that a person changes on a page. An entry is a
 * document, a key or a file.
 *
 * - `entrySource` gives the reads and the writes of a container in one form.
 * - `saveEntries` and `deleteEntries` test each entry before the first write: its id, its version, its value and the right to write
 *   each field. So a refusal before the first write changes nothing.
 * - A store has no transaction over documents, keys or files. A stop in the middle keeps the entries before it, and the words tell their count.
 * - A document has the names of its fields as a person sees them, and the store has the stored names.
 * - A save with no value and with `seconds` changes only the time limit. The value `null` gives the limit of the container.
 * - A time limit can end an entry. So a change of the limit needs the same right as a delete: the right to write each field.
 * - A save of the value of a document keeps an end that the limit of its container cannot give.
 *
 * The functions are plain and operate in a browser. Over an open datastore, each save and each delete is one operation in the telemetry, also when it is refused.
 */

import type { Catalog } from "../catalog/records.js";
import type { ContainerRecord, FieldRecord } from "../catalog/shapes.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { fieldsUnder } from "../define/part.js";
import { problemText, storedDocument } from "../define/names.js";
import { StoreUnavailable, type StoreReason } from "../faults/index.js";
import { fileBytes } from "../frames/answers.js";
import { changedFields, entryFault, writeEach, writtenText, type EntryFault, type EntryValue } from "../frames/entries.js";
import { secondsLeft } from "../time/left.js";
import { ENTRY_WORDS, entrySource, type EntryShape, type EntrySource, type EntryStore, type EntryWrite } from "./source.js";

export { ENTRY_WORDS, entrySource, isEntryShape, type EntryPage, type EntryShape, type EntrySource, type EntryStore, type EntryWrite, type StoreEntry } from "./source.js";

/** The largest file of a save, when the host gives no other count. The bytes go through one JSON message. */
export const MOST_FILE_BYTES: number = 8 * 1024 * 1024;

/**
 * The codes of the refusal of an entry.
 *
 * - `CONFLICT`: the entry has a newer version, or a new entry has an id that the container has.
 * - `NO_RIGHT`: the caller has no right to write a field.
 * - `BAD_ENTRY`: the entry breaks a rule of its form or of the catalog.
 */
export type EntryRefusalCode = "CONFLICT" | "NO_RIGHT" | "BAD_ENTRY";

/** The refusal of a save or a delete, in words for a person. The words tell what changed. */
export class EntryRefusal extends Error {
  override readonly name = "EntryRefusal";
  /** A retry of the same call is refused again. */
  readonly retryable = false;
  readonly code: EntryRefusalCode;
  /** The field that the caller cannot write, for `NO_RIGHT`. A field that the caller does not see is not here. */
  readonly field?: FieldRecord;

  constructor(code: EntryRefusalCode, message: string, { field, ...options }: ErrorOptions & { readonly field?: FieldRecord | undefined } = {}) {
    super(message, options);
    this.code = code;
    if (field !== undefined) this.field = field;
  }
}

/** The container of a save or a delete, and what the caller can do with it. */
export interface EntryWork {
  readonly store: EntryStore;
  /** The full catalog of the store. */
  readonly catalog: Catalog;
  /** The part of the catalog that the caller reads (`readablePart`). A field out of it has no name in an answer. */
  readonly part: Catalog;
  readonly container: ContainerRecord & { readonly shape: EntryShape };
  /** This function tells if the caller has the right to write a field of the first level. The default permits each field. */
  readonly canWrite?: (field: FieldRecord) => boolean;
  /** This function gives the reason of a fault of the store. An error with no reason goes out as it is. */
  readonly reasonOf?: (error: unknown) => StoreReason | undefined;
}

/** What a save needs more than a delete. */
export interface SaveWork extends EntryWork {
  /** The end times of the entries, in milliseconds, by the id. `entryEnds` of `@procedures/datastore/sqlite-file` gives them. */
  readonly ends?: ReadonlyMap<string, number>;
  /** The most bytes of one file. The default is `MOST_FILE_BYTES`. */
  readonly most?: number;
  /** This function makes the id of a new document. The default is a random UUID. */
  readonly newId?: () => string;
  /** The clock of the time limits, in milliseconds. The default is `Date.now`. */
  readonly now?: () => number;
}

/** One entry of a save. An entry with no version is new. */
export interface SavedEntry extends EntryValue {
  /** The id. A new document can have none. */
  readonly id?: string | undefined;
  /** The version of the read of the caller. */
  readonly version?: string | number | undefined;
}

/** One entry of a delete, with the version of the read of the caller. */
export interface DeletedEntry {
  readonly id: string;
  readonly version: string | number;
}

const NOTHING = "Nothing changed.";

const permitAll = (): boolean => true;

/** The words of each fault of an entry. `one` is the entry in words, for example `The file "a.txt"`. */
const FAULT_WORDS: Readonly<Record<EntryFault, (one: string) => string>> = {
  "no-value": (one) => `${one} has no value.`,
  "no-data": (one) => `${one} has no data.`,
  "value-of-file": (one) => `${one} has the field value. Give its bytes in the field data.`,
  "file-fields": (one) => `${one} has a field of a file. Only a file has the fields data, type and size.`,
};

const bad = (message: string): EntryRefusal => new EntryRefusal("BAD_ENTRY", `${message} ${NOTHING}`);

/** This function gives the refusal of an old version, or of a new entry whose id the container has. */
const conflict = (word: string, id: string, isNew: boolean, cause?: unknown): EntryRefusal =>
  new EntryRefusal(
    "CONFLICT",
    isNew ? `The container has the ${word} "${id}" already. ${NOTHING} Read it, then change it.` : `Another person or program changed the ${word} "${id}" after your read. ${NOTHING} Read it again, then make your change again.`,
    { cause },
  );

const isConflict = (error: unknown): boolean => (error as { readonly code?: unknown } | null | undefined)?.code === "VERSION_CONFLICT";

/** This function does the writes one after the other, and gives the words of the entry that stopped them. */
async function eachEntry<T extends { readonly id: string }>({ container, part, reasonOf }: EntryWork, entries: readonly T[], write: (entry: T) => Promise<unknown>): Promise<void> {
  const { stopped, ...count } = await writeEach(entries, write);
  if (stopped === undefined) return;
  const { entry: { id }, error: cause } = stopped;
  const name = `the ${ENTRY_WORDS[container.shape]} "${id}"`;
  const words = writtenText(count, name);
  const isFirst = count.done === 0;
  if (isConflict(cause)) throw isFirst ? conflict(ENTRY_WORDS[container.shape], id, false, cause) : new EntryRefusal("CONFLICT", `Another person or program changed an entry during your call. ${words}`, { cause });
  if (cause instanceof DatastoreRefusal) {
    // A problem of a column has the id of a field, and a person needs its name.
    const reason = cause.problems.some(({ column }) => column !== undefined) ? problemText(part, cause.problems) : cause.message;
    throw new EntryRefusal("BAD_ENTRY", isFirst ? `T${name.slice(1)}: ${reason}. ${words}` : `${words} The reason: ${reason}.`, { cause });
  }
  const reason = isFirst ? undefined : reasonOf?.(cause);
  throw reason === undefined ? cause : new StoreUnavailable(reason, { done: words }, { cause });
}

/** This function refuses a work that can remove a full entry, when the caller cannot write each field. A field that the caller does not see is one of them. */
function needEachField({ catalog, part, container, canWrite = permitAll }: EntryWork, what: string): void {
  const seen = new Set(fieldsUnder(part, container.id).map(({ id }) => id));
  const field = fieldsUnder(catalog, container.id).find((one) => !seen.has(one.id) || !canWrite(one));
  if (field !== undefined) throw new EntryRefusal("NO_RIGHT", `You have no right to write a field of "${container.name}", so you cannot ${what}. ${NOTHING}`, { field: seen.has(field.id) ? field : undefined });
}

/** This function does a save or a delete as one operation of the telemetry of the store. The outcome `refused` is for a refusal of an entry. */
const operation = <T>({ store }: EntryWork, name: "save-entries" | "delete-entries", entries: number, run: () => Promise<T>): Promise<T> =>
  store.observed === undefined ? run() : store.observed(name, entries, run, (error) => error instanceof EntryRefusal);

/** This function checks one entry of a save, and gives the part of it that the store writes. */
function readyEntry(work: SaveWork, id: string, entry: SavedEntry, old: Awaited<ReturnType<EntrySource["current"]>>): EntryWrite {
  const { catalog, part, container, canWrite = permitAll, ends, most = MOST_FILE_BYTES, now = Date.now } = work;
  const { shape, timeLimit: limit } = container;
  const name = `The ${ENTRY_WORDS[shape]} "${id}"`;
  const base = { expectedVersion: old?.version ?? null, ...(typeof entry.seconds === "number" ? { seconds: entry.seconds } : {}) };
  const fault = entryFault(shape, entry, old !== undefined);
  if (fault !== undefined) throw bad(FAULT_WORDS[fault](name));
  if (old !== undefined && entry.seconds !== undefined) needEachField(work, "change the time limit of its entries");
  if (shape === "file") {
    if (entry.data === undefined) return base;
    const read = fileBytes(entry.data, { size: entry.size, most });
    if (!read.ok) throw bad(`${name}: ${read.problem}`);
    return { ...base, bytes: read.bytes, ...(entry.type === undefined ? {} : { type: entry.type }) };
  }
  if (!Object.hasOwn(entry, "value")) return { ...base, value: old?.value };
  if (shape === "key") return { ...base, value: entry.value };
  const read = storedDocument({ catalog, part, container: container.id }, entry.value, old?.value);
  if (!read.ok) throw bad(`${name}: ${read.problem}`);
  const field = changedFields(fieldsUnder(part, container.id), old?.value, read.value).find((one) => !canWrite(one));
  if (field !== undefined) throw new EntryRefusal("NO_RIGHT", `You have no right to write the field "${field.name}" of "${container.name}". ${NOTHING}`, { field });
  // The limit of the container starts again at a save. An end that is later than that is an end of the document itself.
  const [end, time] = [old === undefined ? undefined : ends?.get(id), now()];
  const isOwn = entry.seconds === undefined && end !== undefined && (limit === undefined || (limit.field === undefined && end > time + limit.seconds * 1000));
  return { ...base, value: read.value, ...(isOwn ? { seconds: secondsLeft(end, time) } : {}) };
}

/** This function gives a random id from the Web Crypto of the host. The types of this package name no host. */
const randomId = (): string => (globalThis as unknown as { readonly crypto: { randomUUID(): string } }).crypto.randomUUID();

/**
 * This function saves entries of one container, and gives their ids in the order of the call.
 *
 * @throws EntryRefusal when an entry has an old version, a bad value, or a field that the caller cannot write
 * @throws StoreUnavailable when the store stops after the first write, and `reasonOf` knows the fault
 */
export function saveEntries(work: SaveWork, entries: readonly SavedEntry[]): Promise<readonly string[]> {
  return operation(work, "save-entries", entries.length, () => save(work, entries));
}

/** This function is `saveEntries` with no telemetry of its own. */
async function save(work: SaveWork, entries: readonly SavedEntry[]): Promise<readonly string[]> {
  const { store, container, newId = randomId } = work;
  const word = ENTRY_WORDS[container.shape];
  const source = entrySource(store, container);
  const ready = new Map<string, EntryWrite>();
  for (const entry of entries) {
    if (entry.id === undefined && container.shape !== "document") throw bad(`Give each ${word} its id.`);
    const id = entry.id ?? newId();
    if (ready.has(id)) throw bad(`The call has the ${word} "${id}" two times.`);
    const old = await source.current(id);
    if (old?.version !== (entry.version === undefined ? undefined : String(entry.version))) throw conflict(word, id, entry.version === undefined);
    ready.set(id, readyEntry(work, id, entry, old));
  }
  await eachEntry(work, [...ready].map(([id, entry]) => ({ id, entry })), ({ id, entry }) => source.set(id, entry));
  return [...ready.keys()];
}

/**
 * This function deletes entries of one container, and gives their count. A delete takes each field of an entry. So the caller needs
 * the right to write each field, also a field that it does not see.
 *
 * @throws EntryRefusal when an entry has an old version or is in the call two times, or when the caller cannot write a field
 * @throws StoreUnavailable when the store stops after the first delete, and `reasonOf` knows the fault
 */
export function deleteEntries(work: EntryWork, entries: readonly DeletedEntry[]): Promise<number> {
  return operation(work, "delete-entries", entries.length, () => remove(work, entries));
}

/** This function is `deleteEntries` with no telemetry of its own. */
async function remove(work: EntryWork, entries: readonly DeletedEntry[]): Promise<number> {
  const { store, container } = work;
  needEachField(work, "delete its entries");
  const word = ENTRY_WORDS[container.shape];
  const source = entrySource(store, container);
  const seen = new Set<string>();
  for (const { id, version } of entries) {
    if (seen.has(id)) throw bad(`The call has the ${word} "${id}" two times.`);
    seen.add(id);
    if ((await source.current(id))?.version !== String(version)) throw conflict(word, id, false);
  }
  await eachEntry(work, entries, ({ id, version }) => source.delete(id, String(version)));
  return entries.length;
}
