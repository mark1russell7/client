/**
 * The procedures `datastore.entries.save` and `datastore.entries.delete`: the checked save and the checked delete of the entries
 * of a container. They are the functions `saveEntries` and `deleteEntries` for a caller in a different process.
 *
 * - A refusal is an answer with the code, the words and the field of its `EntryRefusal`. A fault goes to the caller as an error.
 * - The rights come from the host only. With no function of the host, each call has the answer `NOT_FOUND`.
 */

import { createProcedure, pathToKey, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import type { ZodType } from "zod";
import type { DocumentPlace, OpenStoreRefusal } from "../document/procedure-schemas.js";
import { OPEN_NOT_FOUND, openRefusalOf } from "../document/procedures.js";
import { DATASTORE_ATTRIBUTES, observed } from "../telemetry.js";
import { deleteEntries, EntryRefusal, saveEntries, type SaveWork } from "./index.js";
import {
  EntriesDeleteInputSchema,
  EntriesDeleteOutputSchema,
  EntriesSaveInputSchema,
  EntriesSaveOutputSchema,
  type EntriesDeleteInput,
  type EntriesDeleteOutput,
  type EntriesRefusal,
  type EntriesSaveInput,
  type EntriesSaveOutput,
} from "./procedure-schemas.js";

/** A save or a delete of entries that a caller asks for. */
export interface EntriesUse extends DocumentPlace {
  readonly use: "save" | "delete";
  /** The ids of the call. A host reads the end times of these entries for `ends`. A new document with no id is not here. */
  readonly ids: readonly string[];
}

/**
 * This function of a host gives the store, the container and the rights of a caller for a use. It gives `undefined` for a container
 * that is not there and for a caller with no right. The two cases have one answer.
 */
export type EntriesHost = (use: EntriesUse, context: ProcedureContext) => SaveWork | undefined | Promise<SaveWork | undefined>;

/** A save replaces a value, and a time limit can end an entry. A second call with the same versions is refused. */
const WRITE: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true };

/** This function gives the answer of a refusal, or throws the error again when it is a fault. */
function refusalOf(error: unknown): EntriesRefusal | OpenStoreRefusal {
  if (!(error instanceof EntryRefusal)) return openRefusalOf(error);
  const { code, message, field } = error;
  return { ok: false, code, message, ...(field !== undefined && { field: { id: field.id, name: field.name } }) };
}

/** This function makes the procedures `datastore.entries.*` with the function of a host that gives the work of a caller. */
export function entriesProcedures(entriesOf: EntriesHost | undefined): AnyProcedure[] {
  /** This function makes one procedure. Its span has the count of the entries or the code of the refusal, and no id, name or value. */
  const make = <I extends DocumentPlace & { readonly entries: readonly { readonly id?: string | undefined }[] }, O extends EntriesSaveOutput | EntriesDeleteOutput>(
    use: EntriesUse["use"],
    [input, output]: readonly [ZodType<I>, ZodType<O | EntriesRefusal | OpenStoreRefusal>],
    description: string,
    run: (work: SaveWork, input: I) => Promise<O>,
  ): AnyProcedure => {
    const path = ["datastore", "entries", use];
    return createProcedure()
      .path(path)
      .input(input)
      .output(output)
      .meta({ description, tags: path, args: ["store", "container", "entries"], shorts: {}, output: "json", effects: WRITE })
      .handler(async (own, context: ProcedureContext) =>
        observed(
          pathToKey(path),
          async (): Promise<O | EntriesRefusal | OpenStoreRefusal> => {
            const { store, container, entries } = own;
            const work = await entriesOf?.({ store, container, use, ids: entries.flatMap(({ id }) => (id === undefined ? [] : [id])) }, context);
            return work === undefined ? OPEN_NOT_FOUND : run(work, own).catch(refusalOf);
          },
          (answer) => (answer.ok ? { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: own.entries.length } } : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } }),
        ),
      )
      .build();
  };

  return [
    make<EntriesSaveInput, EntriesSaveOutput>(
      "save",
      [EntriesSaveInputSchema, EntriesSaveOutputSchema],
      "Save documents, keys or files of one container, and give their ids. Each entry has its check before the first write: its id, its version, its value and the right to write each changed field. A store has no transaction over them, so the words of a stop in the middle tell the count of the changed entries",
      async (work, { entries }) => ({ ok: true, ids: await saveEntries(work, entries) }),
    ),
    make<EntriesDeleteInput, EntriesDeleteOutput>(
      "delete",
      [EntriesDeleteInputSchema, EntriesDeleteOutputSchema],
      "Delete documents, keys or files of one container by their ids and versions, and give their count. The caller needs the right to write each field. Each entry has its check before the first delete",
      async (work, { entries }) => ({ ok: true, count: await deleteEntries(work, entries) }),
    ),
  ];
}
