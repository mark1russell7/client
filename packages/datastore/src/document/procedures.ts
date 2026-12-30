/**
 * The procedures that work on an open store: `datastore.store.change` changes its definitions, and `datastore.document.*`
 * reads the documents of a container through an index.
 *
 * The host gives an open store for a caller and a use. With no such part, each call has the answer `NOT_FOUND`. Thus a
 * host opens its stores with a decision of its own only.
 */

import type { Attributes } from "@opentelemetry/api";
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
  DocumentQueryInputSchema,
  DocumentQueryOutputSchema,
  DocumentSearchInputSchema,
  DocumentSpanInputSchema,
  OPEN_STORE_CODES,
  StoreChangeInputSchema,
  StoreChangeOutputSchema,
  type DocumentIndexesOutput,
  type DocumentListOutput,
  type DocumentPlace,
  type DocumentQueryInput,
  type DocumentQueryOutput,
  type DocumentSearchInput,
  type DocumentSpanInput,
  type OpenStoreRefusal,
  type StoreChangeInput,
  type StoreChangeOutput,
} from "./procedure-schemas.js";

/**
 * The use of an open store. It is a read or a write of the data of one container, or a use of the full store:
 *
 * - `define`: a change of the definitions.
 * - `features`: a read of the features, for example the views and the triggers.
 * - `native-read` and `native-write`: a text in the language of the store. It can use each table, so no rule of a container holds it.
 */
export type OpenStoreUse = { readonly store: string; readonly use: "read" | "write"; readonly container: string } | { readonly store: string; readonly use: "define" | "features" | "native-read" | "native-write" };

/** An open store, as the procedures use it. Its option `changes` is `schemaAlgebra` of the entry `./catalog`. */
export type OpenHostStore = Pick<Datastore<SchemaChange>, "change" | "documents" | "graph" | "keySpace" | "bucket" | "features" | "native">;

/**
 * This function of a host gives an open store when the caller of the context has the right for the use. It gives
 * `undefined` for a store that is not there and for a caller with no right. The two cases have one answer.
 */
export type OpenStoreHost = (use: OpenStoreUse, context: ProcedureContext) => OpenHostStore | undefined | Promise<OpenHostStore | undefined>;

/** The effects of a procedure that reads an open store. */
export const READ_EFFECTS: Effects = { reads: ["datastore"], writes: [], idempotent: true, destructive: false };
/** A change can drop a container with its data. */
const DEFINE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true };

/** The answer for a store or a container that the host does not give. */
export const OPEN_NOT_FOUND: OpenStoreRefusal = { ok: false, code: "NOT_FOUND", message: "The host gives no such store or container to this caller" };

/** This function gives the refusal of an error, or throws the error again when it is a fault. */
export function openRefusalOf(error: unknown): OpenStoreRefusal {
  const { code, message } = error as { readonly code?: unknown; readonly message: string };
  const known = OPEN_STORE_CODES.find((one) => one === code);
  if (known === undefined || !isDatastoreRefusal(error)) throw error;
  const capability = error instanceof DatastoreRefusal ? error.capability : undefined;
  return { ok: false, code: known, message, ...(capability !== undefined && { capability }) };
}

/** The answer of a procedure of an open store. */
export type OpenAnswer = { readonly ok: true } | OpenStoreRefusal | { readonly ok: false; readonly code: "STORE_ERROR" } | { readonly ok: false; readonly code: "PROBLEMS"; readonly problems: readonly unknown[] };

/** This function gives the number of the rows of a good answer, or the span attributes with its counts. */
export type CountOf<O> = (answer: Extract<O, { readonly ok: true }>) => number | Attributes;

/** This function gives the report of an answer: counts and codes, and no name or value. The operation of the store gives the log record of a refusal. */
function reportOf<O extends OpenAnswer>(answer: O | OpenStoreRefusal, count: CountOf<O>): CallReport {
  if (!answer.ok) {
    const codes = { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] };
    return { outcome: "problems", spanAttributes: "problems" in answer ? { ...codes, [DATASTORE_ATTRIBUTES.problems]: answer.problems.length } : codes };
  }
  const own = count(answer as Extract<O, { readonly ok: true }>);
  return { outcome: "ok", spanAttributes: typeof own === "number" ? { [DATASTORE_ATTRIBUTES.rows]: own } : own };
}

/** This function makes one procedure of an open store. A refusal is an answer, and a fault goes to the caller. `count` gives the counts of the report. */
export type MakeOpenProcedure = <I, O extends OpenAnswer>(
  path: string[],
  schemas: readonly [ZodType<I>, ZodType<O | OpenStoreRefusal>],
  meta: { readonly description: string; readonly tags: string[]; readonly args: string[]; readonly effects: Effects },
  useOf: (input: I) => OpenStoreUse,
  run: (store: OpenHostStore, input: I, context: ProcedureContext) => Promise<O>,
  count: CountOf<O>,
) => AnyProcedure;

/** This function gives the function that makes each procedure for the open stores of a host. */
export const openProcedures =
  (openStoreOf: OpenStoreHost | undefined): MakeOpenProcedure =>
  (path, [input, output], meta, useOf, run, count) =>
    createProcedure()
      .path(path)
      .input(input)
      .output(output)
      .meta({ ...meta, shorts: {}, output: "json" })
      .handler(async (own, context: ProcedureContext) =>
        observed(
          pathToKey(path),
          async () => {
            const store = await openStoreOf?.(useOf(own), context);
            return store === undefined ? OPEN_NOT_FOUND : run(store, own, context).catch(openRefusalOf);
          },
          (answer) => reportOf(answer, count),
        ),
      )
      .build();

/** This function makes one procedure on the data of one container. `S` is the data of the shape, for example a `KeySpace`. */
export type MakeContainerProcedure<S> = <I extends DocumentPlace, O extends OpenAnswer>(
  name: string,
  schemas: readonly [ZodType<I>, ZodType<O | OpenStoreRefusal>],
  args: string[],
  effects: Effects,
  description: string,
  run: (data: S, input: I, context: ProcedureContext) => Promise<O>,
  count: CountOf<O>,
) => AnyProcedure;

/** This function gives the function that makes the procedures `datastore.<family>.*`. Their use of the store follows from their effects. */
export const containerProcedures =
  <S>(make: MakeOpenProcedure, family: string, dataOf: (store: OpenHostStore, container: string) => S): MakeContainerProcedure<S> =>
  (name, schemas, args, effects, description, run, count) =>
    make(
      ["datastore", family, name],
      schemas,
      { description, tags: ["datastore", family, name], args, effects },
      ({ store, container }) => ({ store, container, use: effects === READ_EFFECTS ? "read" : "write" }),
      async (store, input, context) => run(dataOf(store, input.container), input, context),
      count,
    );

/** This function makes `datastore.store.change` and the procedures `datastore.document.*`. */
export function documentProcedures(make: MakeOpenProcedure): AnyProcedure[] {
  /** This function makes one read of the documents of a container. */
  const onDocuments = <I extends DocumentPlace, O extends DocumentListOutput | DocumentIndexesOutput | DocumentQueryOutput>(
    name: string,
    schemas: readonly [ZodType<I>, ZodType<O | OpenStoreRefusal>],
    args: string[],
    description: string,
    run: (documents: Documents, input: I) => Promise<O>,
    count: (answer: Extract<O, { readonly ok: true }>) => number,
  ): AnyProcedure =>
    make(
      ["datastore", "document", name],
      schemas,
      { description, tags: ["datastore", "document", name], args: ["store", "container", ...args], effects: READ_EFFECTS },
      ({ store, container }) => ({ store, container, use: "read" }),
      async (store, input) => run(store.documents(input.container), input),
      count,
    );

  return [
    make<StoreChangeInput, StoreChangeOutput>(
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
      ({ records }) => records,
    ),
    onDocuments<DocumentSearchInput, DocumentListOutput>(
      "search",
      [DocumentSearchInputSchema, DocumentListOutputSchema],
      ["text"],
      "Give the documents of a container with one of the words of a text. The container needs an index of the kind text",
      async (documents, { text, limit }) => ({ ok: true, documents: await documents.search(text, { limit }) }),
      ({ documents }) => documents.length,
    ),
    onDocuments<DocumentSpanInput, DocumentListOutput>(
      "span",
      [DocumentSpanInputSchema, DocumentListOutputSchema],
      ["from", "to"],
      "Give the documents of a span of time, in the order of their times. The container needs a field of the time",
      async (documents, { from, to, limit }) => ({ ok: true, documents: await documents.span({ from, to, limit }) }),
      ({ documents }) => documents.length,
    ),
    onDocuments<DocumentQueryInput, DocumentQueryOutput>(
      "query",
      [DocumentQueryInputSchema, DocumentQueryOutputSchema],
      ["query"],
      "Give the rows of a document-query/1 document over a container of documents. It reads nested fields by their paths, and each step over a list gives a row for each item. It also has filters, groups, an order and a limit",
      async (documents, { query }) => {
        const answer = await documents.query(query);
        return answer.ok ? answer : { ok: false, code: "PROBLEMS", problems: answer.problems };
      },
      ({ rows }) => rows.length,
    ),
    onDocuments<DocumentPlace, DocumentIndexesOutput>(
      "indexes",
      [DocumentPlaceSchema, DocumentIndexesOutputSchema],
      [],
      "Give the keys and the indexes that the store holds for a container of documents. It reads no document",
      async (documents) => ({ ok: true, indexes: await documents.indexes() }),
      ({ indexes }) => indexes.length,
    ),
  ];
}
