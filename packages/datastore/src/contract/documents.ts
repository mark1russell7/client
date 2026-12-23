/**
 * The documents of a container of the shape `document`. A store gives the interface `StoreDocuments`. The core holds the
 * fields, the rules and the settings of the container, and the store gets them as a `DocumentForm`.
 */

import type { QueryCell, QueryResult } from "@mark1russell7/coeval/query";
import { documentProblems, timeAt } from "../document/check.js";
import { inBlocks, type DocumentForm } from "../document/form.js";
import type { DocumentPlan } from "../document/query.js";
import { DatastoreRefusal } from "./refusal.js";
import { pageOf, refuseEntry, secondsOf, type ContainerHost, type ExpectedOptions, type PageOptions } from "./key-space.js";

/** The value of a document: its fields by their stored names. */
export type DocumentValue = Readonly<Record<string, unknown>>;

/** One document of a container. */
export interface DocumentEntry {
  readonly id: string;
  readonly value: DocumentValue;
  /** The version of the document. Each write gives a new one. */
  readonly version: string;
}

/** The options of a write of a document. */
export interface DocumentWriteOptions {
  /** The time in seconds after which the store has no such document. The default is the time limit of the container. */
  readonly seconds?: number | undefined;
  /** The version of the current document, or `null` for no document. The write then needs the capability `document-swap`. */
  readonly expectedVersion?: string | null | undefined;
}

/** What a store gets with a write of a document. The times are in milliseconds. */
export interface StoreDocumentWrite {
  readonly expectedVersion?: string | null | undefined;
  /** The time in seconds after which the store has no such document. */
  readonly seconds?: number | undefined;
  /** The start of the time. The default is the time of the write. */
  readonly from?: number | undefined;
  /** The time of the document, for a container with a field of the time. */
  readonly at?: number | undefined;
}

/** A part of the documents in the order of their times. The times are in milliseconds, and `to` is not in the part. */
export interface DocumentSpan {
  readonly from?: number | undefined;
  readonly to?: number | undefined;
  readonly limit?: number | undefined;
}

/** One index that a store holds for a container. */
export interface StoreIndex {
  /** The id of the record of the key or of the index. */
  readonly id: string;
  readonly kind: "key" | "value" | "text";
}

/** The documents of one container in a store. The core checks each call before the store gets it. */
export interface StoreDocuments {
  /** This method gives a document, or nothing. */
  get(id: string): Promise<DocumentEntry | undefined>;
  /**
   * This method writes a document. A container in blocks writes a document one time.
   *
   * @throws VersionConflictError when the current document does not have the expected version. DatastoreRefusal when a
   *   different document has the values of a key. Then nothing changes.
   */
  set(id: string, value: DocumentValue, options: StoreDocumentWrite): Promise<void>;
  /**
   * This method removes a document, and tells if it was there.
   *
   * @throws VersionConflictError when the current document does not have the expected version. Then nothing changes.
   */
  delete(id: string, options?: ExpectedOptions): Promise<boolean>;
  /** This method gives a page of documents, in the order of the code points of their ids. A store with the capability `document-list` has it. */
  list?(page: PageOptions & { readonly limit: number }): Promise<readonly DocumentEntry[]>;
  /** This method gives the documents with one of the words in the fields of the index of the words. A store with the capability `document-search` has it. */
  search?(words: readonly string[], limit: number): Promise<readonly DocumentEntry[]>;
  /** This method gives the documents of a span in the order of their times. A store with the capability `document-time` has it. */
  span?(span: DocumentSpan & { readonly limit: number }): Promise<readonly DocumentEntry[]>;
  /** This method gives the current keys and indexes of the store. A store with the capability `document-index` has it. */
  indexes?(): Promise<readonly StoreIndex[]>;
  /**
   * This method does a query over the documents, with each step over a list. It gives the cells of each row in the order of the
   * columns of the plan. A store with the level `store` for the capability `nested` has it.
   */
  query?(plan: DocumentPlan): Promise<readonly (readonly (QueryCell | null)[])[]>;
}

/** The documents of one container, as a caller of the datastore uses them. */
export interface Documents {
  /** This method gives a document with its version, or nothing. */
  get(id: string): Promise<DocumentEntry | undefined>;
  /**
   * This method writes a document. The keys of the value are the stored names of the fields.
   *
   * @throws DatastoreRefusal when the document breaks a rule of the container, and VersionConflictError when the document
   *   has a newer version
   */
  set(id: string, value: DocumentValue, options?: DocumentWriteOptions): Promise<void>;
  /**
   * This method removes a document, and tells if it was there.
   *
   * @throws VersionConflictError when the document does not have the expected version
   */
  delete(id: string, options?: ExpectedOptions): Promise<boolean>;
  /** This method gives a page of documents in the order of their ids. */
  list(page?: PageOptions): Promise<readonly DocumentEntry[]>;
  /** This method gives the documents with one of the words of a text. The container needs an index of the words. */
  search(text: string, options?: { readonly limit?: number | undefined }): Promise<readonly DocumentEntry[]>;
  /** This method gives the documents of a span of time, in the order of their times. The container needs a field of the time. */
  span(span?: DocumentSpan): Promise<readonly DocumentEntry[]>;
  /** This method gives the keys and the indexes that the store holds for the container. */
  indexes(): Promise<readonly StoreIndex[]>;
  /**
   * This method gives the result of a `document-query/1` document with the names of a person. A path goes into nested fields, and a
   * step over a list gives a row for each item. A bad query gives its problems.
   *
   * @throws DatastoreRefusal with the code `NO_CAPABILITY` when no program does the query
   */
  query(query: unknown): Promise<QueryResult>;
}

/** What the documents of a container get from the open datastore. */
export interface DocumentHost extends ContainerHost<StoreDocuments> {
  /** This function gives the current form of the container. */
  readonly form: () => DocumentForm;
  /** This function does a query over the documents, in the store or in the core. */
  readonly query: (query: unknown) => Promise<QueryResult>;
}

/** This function gives the different words of a text in small letters. A word has letters and digits. */
export const wordsOf = (text: string): string[] => [...new Set(text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [])];

/** This function refuses a call that the settings of the container do not permit. */
const refuseCall = (form: DocumentForm, problem: string): never => refuseEntry(form.id, "", problem);

/**
 * This function refuses a document that breaks a rule of its container.
 *
 * @throws DatastoreRefusal with the code `BAD_ROWS` and each problem
 */
export function refuseBadDocument(form: DocumentForm, id: string, value: DocumentValue): void {
  if (id === "") refuseEntry(form.id, id, "the id is empty");
  const problems = documentProblems(form, value);
  if (problems.length === 0) return;
  throw new DatastoreRefusal("BAD_ROWS", `A document breaks a rule of the catalog: ${[...new Set(problems.map(({ problem }) => problem))].join(". ")}`, {
    problems: problems.map((problem) => ({ capability: "values", table: form.id, row: id, ...problem })),
  });
}

/** This function makes the documents of one container with the checks of the core. */
export function documentsOf({ record, form, source, need, read, write, query }: DocumentHost): Documents {
  /** This function gives the options of the end of a document, and refuses them for a store that keeps each document. */
  const endOf = (id: string, value: DocumentValue, seconds: number | undefined): Pick<StoreDocumentWrite, "seconds" | "from"> => {
    const { timeLimit, timeField, sizeLimit } = form();
    if (seconds !== undefined && (timeField !== undefined || sizeLimit !== undefined)) refuseEntry(record().id, id, "a container with a size limit or a field of the time gives no document its own end");
    const time = secondsOf(record(), id, seconds);
    if (time === undefined) return {};
    need("document-expiry");
    // An own time of the write starts now. The limit of the container starts at its field, and an empty field gives no end.
    if (seconds !== undefined || timeLimit?.field === undefined) return { seconds: time };
    const from = timeAt(value, timeLimit.field);
    return from === undefined ? {} : { seconds: time, from };
  };
  return {
    get: async (id) => {
      record();
      return read("get", () => source.get(id));
    },
    set: (id, value, { seconds, expectedVersion } = {}) =>
      write("set", () => {
        record();
        refuseBadDocument(form(), id, value);
        if (expectedVersion !== undefined) need("document-swap");
        const { timeField } = form();
        const at = timeField === undefined ? undefined : timeAt(value, timeField);
        const options = { ...endOf(id, value, seconds), ...(at === undefined ? {} : { at }), ...(expectedVersion === undefined ? {} : { expectedVersion }) };
        return () => source.set(id, value, options);
      }),
    delete: (id, { expectedVersion } = {}) =>
      write("delete", () => {
        if (inBlocks(form())) refuseEntry(record().id, id, "a container with a size limit or a field of the time keeps each document until its end");
        if (expectedVersion === undefined) return () => source.delete(id);
        need("document-swap");
        return () => source.delete(id, { expectedVersion });
      }),
    list: async (page = {}) => {
      record();
      need("document-list");
      const own = pageOf(page);
      return read("list", () => source.list!(own));
    },
    search: async (text, { limit } = {}) => {
      need("document-search");
      const own = form();
      if (!own.indexes.some(({ kind }) => kind === "text")) refuseCall(own, "the container has no index of the words");
      const page = pageOf({ limit });
      const words = wordsOf(text);
      return words.length === 0 ? [] : read("search", () => source.search!(words, page.limit));
    },
    span: async (span = {}) => {
      need("document-time");
      const own = form();
      if (own.timeField === undefined) refuseCall(own, "the container has no field of the time");
      const page = pageOf({ limit: span.limit });
      return read("span", () => source.span!({ ...span, limit: page.limit }));
    },
    indexes: async () => {
      record();
      need("document-index");
      return read("indexes", () => source.indexes!());
    },
    query,
  };
}
