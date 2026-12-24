/** The refusals of a datastore. A refusal is an answer of the rules: a retry of the same call gives it again. */

import type { CapabilityId } from "./capabilities.js";

/**
 * The codes of a refusal.
 *
 * - `BAD_CATALOG`: the catalog breaks a rule.
 * - `BAD_ADAPTER`: the capability list of the adapter has a problem.
 * - `NO_TABLE`: the catalog has no live table, or no live container of the shape, with the name or the id.
 * - `NO_CAPABILITY`: the call needs a capability with the level `none`.
 * - `TOO_MANY_ROWS`: the core must read more than `CORE_ROWS` rows.
 * - `BAD_ROWS`: a row, a key, a file or a document breaks a rule of the catalog.
 * - `WRONG_MODEL`: a vector is not from the model of its index.
 * - `WRONG_INDEX`: a search has words for an index of vectors, or a vector for an index of words.
 * - `NO_CHANGE_LANGUAGE`: the datastore is open without the option `changes`.
 * - `READ_ONLY`: the call is a write, and the store is open for reads only or the source of the rows takes no such write. It is also a write in a text that reads.
 * - `NO_RIGHT`: the host did not give the right to change a feature or to use a text in the language of the store.
 * - `NO_DEFINITIONS`: the adapter has no reader of the definitions of its store.
 * - `OLD_DEFINITIONS`: the store does not have the definitions that the changes, the plan or an open for reads only are for.
 * - `FOREIGN_TABLE`: the store has a table or a view of a different program with the name of a table that the adapter makes.
 */
export type DatastoreRefusalCode = "BAD_CATALOG" | "BAD_ADAPTER" | "NO_TABLE" | "NO_CAPABILITY" | "TOO_MANY_ROWS" | "BAD_ROWS" | "NO_CHANGE_LANGUAGE" | "READ_ONLY" | "NO_RIGHT" | "WRONG_MODEL" | "WRONG_INDEX" | "NO_DEFINITIONS" | "OLD_DEFINITIONS" | "FOREIGN_TABLE";

/** One problem of a row. The table and the column are ids of the catalog. For a key, a file or a document, `table` is its container and `row` is its name. */
export interface RowProblem {
  /** The capability that found the problem. */
  readonly capability: "values" | "unique" | "keys";
  readonly table: string;
  readonly row: string;
  readonly column?: string;
  /** The id of the rule record that the row breaks. */
  readonly rule?: string;
  readonly problem: string;
}

/** The error of a refused call. The call changed nothing. */
export class DatastoreRefusal extends Error {
  override readonly name = "DatastoreRefusal";
  readonly code: DatastoreRefusalCode;
  /** A retry of the same call is refused again. */
  readonly retryable = false;
  /** The capability that the call needs, for `NO_CAPABILITY`, `TOO_MANY_ROWS` and `NO_RIGHT`. */
  readonly capability?: CapabilityId;
  /** The problems of the rows, for `BAD_ROWS`. */
  readonly problems: readonly RowProblem[];

  constructor(code: DatastoreRefusalCode, message: string, details: { readonly capability?: CapabilityId; readonly problems?: readonly RowProblem[] } = {}) {
    super(message);
    this.code = code;
    if (details.capability !== undefined) this.capability = details.capability;
    this.problems = details.problems ?? [];
  }
}

/** This function tells if an error is a refusal: a `DatastoreRefusal`, or a conflict of versions. */
export function isDatastoreRefusal(error: unknown): boolean {
  return error instanceof DatastoreRefusal || (error as { code?: unknown } | null | undefined)?.code === "VERSION_CONFLICT";
}

/** This function makes the refusal of a write in a text that reads. The store itself found the write. `more` is the text of the store. */
export const refusedWrite = (more = ""): DatastoreRefusal => new DatastoreRefusal("READ_ONLY", `The store refused a write in a text that reads${more}`, { capability: "native-read" });
