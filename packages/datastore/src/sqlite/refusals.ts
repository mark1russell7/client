/** The refusals of SQLite: a broken foreign key and a broken unique index as a refusal of the datastore. */

import { DatastoreRefusal } from "../contract/refusal.js";

/** The extended codes of SQLite for a broken foreign key and for a broken unique index. */
const FOREIGN_KEY_CODE = 787;
const UNIQUE_CODE = 2067;

/** This function gives the error of a broken rule of SQLite as a refusal, or the error itself. */
export function refusalOf(error: unknown): unknown {
  const code = (error as { errcode?: unknown } | null)?.errcode;
  if (code === FOREIGN_KEY_CODE) return new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: a link points to a missing row, or a delete leaves a link to a missing row");
  if (code === UNIQUE_CODE) return new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: a value of a key, a unique link or a pair is in the table two times");
  return error;
}
