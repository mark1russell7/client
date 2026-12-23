/**
 * The procedures that work on an open store: `datastore.store.change` changes its definitions, and `datastore.document.*`
 * reads the documents of a container through an index.
 *
 * The host gives an open store for a caller and a use. With no such part, each call has the answer `NOT_FOUND`. Thus a
 * host opens its stores with a decision of its own only.
 */

import { createProcedure, pathToKey, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import type { ZodType } from "zod";
import type { SchemaChange } from "../catalog/change.js";
import type { Datastore } from "../contract/datastore.js";
import type { Documents } from "../contract/documents.js";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { DATASTORE_ATTRIBUTES, observed, type CallReport } from "../telemetry.js";
import {
  CHANGE_ROWS,
  DocumentIndexesOutputSchema,
  DocumentListOutputSchema,
  DocumentPlaceSchema,
  DocumentSearchInputSchema,
  DocumentSpanInputSchema,
  OPEN_STORE_CODES,
  StoreChangeInputSchema,
  StoreChangeOutputSchema,
  type DocumentIndexesOutput,
  type DocumentListOutput,
  type DocumentPlace,
  type DocumentSearchInput,
  type DocumentSpanInput,
  type OpenStoreRefusal,
  type StoreChangeInput,
  type StoreChangeOutput,
} from "./procedure-schemas.js";

/** The use of an open store: a read of the documents of one container, or a change of the definitions of the store. */
export type OpenStoreUse = { readonly store: string; readonly use: "read"; readonly container: string } | { readonly store: string; readonly use: "define" };

/** An open store, as the procedures use it. Its option `changes` is `schemaAlgebra` of the entry `./catalog`. */
export type OpenHostStore = Pick<Datastore<SchemaChange>, "change" | "documents">;

/**
 * This function of a host gives an open store when the caller of the context has the right for the use. It gives
 * `undefined` for a store that is not there and for a caller with no right. The two cases have one answer.
 */
export type OpenStoreHost = (use: OpenStoreUse, context: ProcedureContext) => OpenHostStore | undefined | Promise<OpenHostStore | undefined>;

const READ: Effects = { reads: ["datastore"], writes: [], idempotent: true, destructive: false };
/** A change can drop a container with its data. */
const DEFINE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true };

const NOT_FOUND: OpenStoreRefusal = { ok: false, code: "NOT_FOUND", message: "The host gives no such store or container to this caller" };

/** This function gives the refusal of an error, or throws the error again when it is a fault. */
function refusalOf(error: unknown): OpenStoreRefusal {
  const { code, message } = error as { readonly code?: unknown; readonly message: string };
  const known = OPEN_STORE_CODES.find((one) => one === code);
  if (known === undefined || !isDatastoreRefusal(error)) throw error;
  const capability = error instanceof DatastoreRefusal ? error.capability : undefined;
  return { ok: false, code: known, message, ...(capability !== undefined && { capability }) };
}

type Answer = StoreChangeOutput | DocumentListOutput | DocumentIndexesOutput;

/** This function gives the report of an answer: counts and codes, and no name or value. The operation of the store gives the log record of a refusal. */
function reportOf(answer: Answer): CallReport {
  if (!answer.ok) {
    const codes = { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] };
    return { outcome: "problems", spanAttributes: "problems" in answer ? { ...codes, [DATASTORE_ATTRIBUTES.problems]: answer.problems.length } : codes };
  }
  return { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: "records" in answer ? answer.records : "documents" in answer ? answer.documents.length : answer.indexes.length } };
}

/** This function makes `datastore.store.change` and the procedures `datastore.document.*` for the stores of a host. */
export function openStoreProcedures(openStoreOf: OpenStoreHost | undefined): AnyProcedure[] {
  /** This function makes one procedure. A refusal is an answer, and a fault goes to the caller. */
  const procedure = <I, O extends Answer>(
    path: string[],
    [input, output]: readonly [ZodType<I>, ZodType<O | OpenStoreRefusal>],
    meta: { readonly description: string; readonly tags: string[]; readonly args: string[]; readonly effects: Effects },
    useOf: (input: I) => OpenStoreUse,
    run: (store: OpenHostStore, input: I) => Promise<O>,
  ): AnyProcedure =>
    createProcedure()
      .path(path)
      .input(input)
      .output(output)
      .meta({ ...meta, shorts: {}, output: "json" })
      .handler(async (own: I, context: ProcedureContext) =>
        observed(
          pathToKey(path),
          async (): Promise<O | OpenStoreRefusal> => {
            const store = await openStoreOf?.(useOf(own), context);
            return store === undefined ? NOT_FOUND : run(store, own).catch(refusalOf);
          },
          reportOf,
        ),
      )
      .build();
  /** This function makes one read of the documents of a container. */
  const onDocuments = <I extends DocumentPlace, O extends DocumentListOutput | DocumentIndexesOutput>(
    name: string,
    schemas: readonly [ZodType<I>, ZodType<O | OpenStoreRefusal>],
    args: string[],
    description: string,
    run: (documents: Documents, input: I) => Promise<O>,
  ): AnyProcedure =>
    procedure(
      ["datastore", "document", name],
      schemas,
      { description, tags: ["datastore", "document", name], args: ["store", "container", ...args], effects: READ },
      ({ store, container }) => ({ store, container, use: "read" }),
      async (store, input) => run(store.documents(input.container), input),
    );

  return [
    procedure<StoreChangeInput, StoreChangeOutput>(
      ["datastore", "store", "change"],
      [StoreChangeInputSchema, StoreChangeOutputSchema],
      {
        description:
          "Change the definitions of an open store with typed changes: make, change or drop a container or a table with its fields, rules, keys, indexes and limits. The store does all of the changes or none. A row that breaks a new rule is a problem",
        tags: ["datastore", "store", "change", "definitions"],
        args: ["store", "changes"],
        effects: DEFINE,
      },
      ({ store }) => ({ store, use: "define" }),
      async (store, { changes }) => {
        const answer = await store.change(changes);
        return answer.ok ? answer : { ok: false, code: "PROBLEMS", problems: answer.problems, rows: (answer.rows ?? []).slice(0, CHANGE_ROWS) };
      },
    ),
    onDocuments<DocumentSearchInput, DocumentListOutput>(
      "search",
      [DocumentSearchInputSchema, DocumentListOutputSchema],
      ["text"],
      "Give the documents of a container with one of the words of a text. The container needs an index of the kind text",
      async (documents, { text, limit }) => ({ ok: true, documents: await documents.search(text, { limit }) }),
    ),
    onDocuments<DocumentSpanInput, DocumentListOutput>(
      "span",
      [DocumentSpanInputSchema, DocumentListOutputSchema],
      ["from", "to"],
      "Give the documents of a span of time, in the order of their times. The container needs a field of the time",
      async (documents, { from, to, limit }) => ({ ok: true, documents: await documents.span({ from, to, limit }) }),
    ),
    onDocuments<DocumentPlace, DocumentIndexesOutput>(
      "indexes",
      [DocumentPlaceSchema, DocumentIndexesOutputSchema],
      [],
      "Give the keys and the indexes that the store holds for a container of documents. It reads no document",
      async (documents) => ({ ok: true, indexes: await documents.indexes() }),
    ),
  ];
}
