/** The refusals of SQLite: a broken foreign key and a broken unique index as a refusal of the datastore. */

import { refusalOf as refusalOfDialect } from "../sql/adapter.js";
import { SQLITE_DIALECT } from "./dialect.js";

/** This function gives the error of a broken rule of SQLite as a refusal, or the error itself. */
export const refusalOf = (error: unknown): unknown => refusalOfDialect(SQLITE_DIALECT, error);
