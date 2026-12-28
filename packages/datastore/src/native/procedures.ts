/**
 * The procedures of the parts that are special to one store: `datastore.feature.list` gives its features, and `datastore.native.*`
 * give it a text in its own language.
 *
 * The host decides each use, and the open store has the rights of its options too. The record of a run has the caller that the host
 * names. An input cannot name the caller.
 */

import type { AnyProcedure, Effects, ProcedureContext } from "@procedures/client";
import { StoreFault } from "../contract/faults.js";
import type { NativeCall } from "../contract/native.js";
import { isDatastoreRefusal } from "../contract/refusal.js";
import { READ_EFFECTS, type MakeOpenProcedure } from "../document/procedures.js";
import {
  FeatureListInputSchema,
  FeatureListOutputSchema,
  NativeReadInputSchema,
  NativeReadOutputSchema,
  NativeWriteInputSchema,
  NativeWriteOutputSchema,
  type FeatureListInput,
  type FeatureListOutput,
  type NativeReadInput,
  type NativeReadOutput,
  type NativeWriteInput,
  type NativeWriteOutput,
  type StoreErrorAnswer,
} from "./procedure-schemas.js";

/** This function of a host gives the caller of a context, for the records of the runs. */
export type CallerOf = (context: ProcedureContext) => string | undefined;

/** A text can do each write that the store permits. */
const WRITE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true };

/**
 * This function gives the answer for an error with a code of the store. A person reads it and corrects the text. Each other error
 * goes on. A fault of the connection goes on too: its code, its next step and `retryable` reach the caller, as in each other call.
 */
function storeErrorOf(error: unknown): StoreErrorAnswer {
  const { code, message } = error as { readonly code?: unknown; readonly message: string };
  if (isDatastoreRefusal(error) || error instanceof StoreFault || code === undefined) throw error;
  return { ok: false, code: "STORE_ERROR", message };
}

/** This function makes `datastore.feature.list`, `datastore.native.read` and `datastore.native.write`. */
export function nativeProcedures(make: MakeOpenProcedure, callerOf: CallerOf = () => undefined): AnyProcedure[] {
  const callOf = ({ values, limit }: NativeReadInput, context: ProcedureContext): NativeCall => ({ values, limit, by: callerOf(context) });
  return [
    make<FeatureListInput, FeatureListOutput>(
      ["datastore", "feature", "list"],
      [FeatureListInputSchema, FeatureListOutputSchema],
      {
        description: "Give the features of an SQL store as records: views, checks, generated columns, sequences, indexes, partitions, triggers and routines. A part that only the store knows is a text with its dialect",
        tags: ["datastore", "feature", "list"],
        args: ["store"],
        effects: READ_EFFECTS,
      },
      ({ store }) => ({ store, use: "features" }),
      async (store) => ({ ok: true, features: await store.features() }),
      ({ features }) => features.length,
    ),
    make<NativeReadInput, NativeReadOutput>(
      ["datastore", "native", "read"],
      [NativeReadInputSchema, NativeReadOutputSchema],
      {
        description: "Give a store a text in its own language, in a session of reads. The store refuses a write in the text. Each run has a record",
        tags: ["datastore", "native", "read", "sql"],
        args: ["store", "text"],
        effects: READ_EFFECTS,
      },
      ({ store }) => ({ store, use: "native-read" }),
      async (store, input, context) => store.native.read(input.text, callOf(input, context)).then((answer) => ({ ok: true, ...answer }) as const, storeErrorOf),
      ({ rows }) => rows.length,
    ),
    make<NativeWriteInput, NativeWriteOutput>(
      ["datastore", "native", "write"],
      [NativeWriteInputSchema, NativeWriteOutputSchema],
      {
        description: "Give a store a text in its own language that writes. The first call changes nothing and gives a confirm text. The second call with the confirm text does the write. Each run has a record",
        tags: ["datastore", "native", "write", "sql"],
        args: ["store", "text"],
        effects: WRITE,
      },
      ({ store }) => ({ store, use: "native-write" }),
      async (store, input, context) => store.native.write(input.text, { ...callOf(input, context), confirm: input.confirm }).then((answer) => ({ ok: true, ...answer }) as const, storeErrorOf),
      (answer) => (answer.done ? answer.changes : 0),
    ),
  ];
}
