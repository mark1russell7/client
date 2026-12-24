/**
 * The family of the stores of documents. A store gives `DocumentRecords`: some small steps on its records. The family
 * makes the versions, the end times, the conflicts and the blocks from them, so an adapter holds only the calls of its product.
 */

import { VersionConflictError } from "@procedures/client/query";
import type { DocumentEntry, DocumentSpan, StoreDocuments, StoreIndex } from "../contract/documents.js";
import type { PageOptions } from "../contract/key-space.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { inBlocks, type DocumentForm } from "./form.js";
import type { DocumentPlan } from "./query.js";

/** One document as a store keeps it. The times are in milliseconds. */
export interface DocumentRecord extends DocumentEntry {
  readonly ends?: number | undefined;
  readonly at?: number | undefined;
}

/**
 * The result of a write of a record.
 *
 * - `done`: the store wrote the record.
 * - `there`: a record with the id is in the store.
 * - `missing`: no record has the id and the expected version.
 * - `key`: a different record has the values of a key.
 */
export type WriteOutcome = "done" | "there" | "missing" | "key";

/** The small steps of a store of documents. Each method is one step, and a record whose time ended can still be there. */
export interface DocumentRecords {
  read(id: string): Promise<DocumentRecord | undefined>;
  /** This method writes a new record. It gives `there` when a record has the id. */
  insert(record: DocumentRecord): Promise<WriteOutcome>;
  /** This method writes over the record with the id. With a version, it writes only over that version. Without it, it also writes a new record. */
  overwrite(record: DocumentRecord, version?: string): Promise<WriteOutcome>;
  /** This method removes the record with the id, and tells if it was there. With a version, it removes only that version. */
  remove(id: string, version?: string): Promise<boolean>;
  /** This method removes the records whose time ended. */
  sweep(now: number): Promise<void>;
  /** This method gives a page of the records whose time did not end, in the order of the code points of their ids. */
  page(page: PageOptions & { readonly limit: number }, now: number): Promise<readonly DocumentRecord[]>;
  search(words: readonly string[], limit: number, now: number): Promise<readonly DocumentRecord[]>;
  span(span: DocumentSpan & { readonly limit: number }, now: number): Promise<readonly DocumentRecord[]>;
  indexes(): Promise<readonly StoreIndex[]>;
  /** This method does a plan of a query over the records whose time did not end. A store with no query of its own has no such method, and the core does the plan. */
  query?(plan: DocumentPlan, now: number): ReturnType<NonNullable<StoreDocuments["query"]>>;
}

/** The documents that the family makes. The query is there when the store has one. */
export type FamilyDocuments = Required<Omit<StoreDocuments, "query">> & Pick<StoreDocuments, "query">;

/** The clock and the versions of a store of documents. */
export interface DocumentFamilyOptions {
  /** The clock in milliseconds. */
  readonly now: () => number;
  /** This function gives a version that no document had. */
  readonly version: () => string;
}

const entryOf = ({ id, value, version }: DocumentRecord): DocumentEntry => ({ id, value, version });
/** This function throws the conflict of a write with its expected version. The conflict has the current document. */
export const documentConflict = (id: string, expected: string | null, current: DocumentRecord | undefined): never => {
  throw new VersionConflictError([{ id, expected, ...(current === undefined ? { found: false as const } : { found: true as const, value: entryOf(current) }) }]);
};

/** This function makes the documents of a container from the small steps of a store. */
export function documentFamily(records: DocumentRecords, form: () => DocumentForm, { now, version: next }: DocumentFamilyOptions): FamilyDocuments {
  /** This function gives a record whose time did not end. */
  const current = async (id: string): Promise<DocumentRecord | undefined> => {
    const found = await records.read(id);
    return found?.ends !== undefined && found.ends <= now() ? undefined : found;
  };
  /** This function does a write. A record whose time ended can hold the id or a key, so it goes, and the write starts one time again. */
  const write = async (run: () => Promise<WriteOutcome>): Promise<Exclude<WriteOutcome, "key">> => {
    let done = await run();
    if (done === "key" || done === "there") {
      await records.sweep(now());
      done = await run();
    }
    if (done === "key") throw new DatastoreRefusal("BAD_ROWS", "A document breaks a rule of the catalog: a different document has the values of a key");
    return done;
  };
  return {
    get: async (id) => {
      const found = await current(id);
      return found && entryOf(found);
    },
    set: async (id, value, { expectedVersion, seconds, from, at }) => {
      const record: DocumentRecord = { id, value, version: next(), ...(seconds === undefined ? {} : { ends: (from ?? now()) + seconds * 1000 }), ...(at === undefined ? {} : { at }) };
      if (inBlocks(form()) || expectedVersion === null) {
        if ((await write(() => records.insert(record))) === "done") return;
        if (expectedVersion === null) documentConflict(id, null, await current(id));
        throw new DatastoreRefusal("BAD_ROWS", "A container with a size limit or a field of the time writes a document one time, and a document has this id");
      }
      if (expectedVersion === undefined) {
        await write(() => records.overwrite(record));
        return;
      }
      const found = await current(id);
      if (found?.version !== expectedVersion || (await write(() => records.overwrite(record, expectedVersion))) !== "done") documentConflict(id, expectedVersion, found?.version === expectedVersion ? await current(id) : found);
    },
    delete: async (id, { expectedVersion } = {}) => {
      const found = await current(id);
      if (expectedVersion === undefined) return found !== undefined && records.remove(id);
      if (expectedVersion === null) return found === undefined ? false : documentConflict(id, null, found);
      if (found?.version !== expectedVersion) documentConflict(id, expectedVersion, found);
      return (await records.remove(id, expectedVersion)) || documentConflict(id, expectedVersion, await current(id));
    },
    list: async (page) => (await records.page(page, now())).map(entryOf),
    search: async (words, limit) => (await records.search(words, limit, now())).map(entryOf),
    span: async (span) => (await records.span(span, now())).map(entryOf),
    indexes: () => records.indexes(),
    ...(records.query && { query: (plan) => records.query!(plan, now()) }),
  };
}
