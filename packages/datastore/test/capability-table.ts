/** The file with the table of the capabilities, and the option of the contract tests that compares it with the results. */

import { readFileSync } from "node:fs";

/** The path of the table. */
export const TABLE_FILE = new URL("../CAPABILITIES.md", import.meta.url);

/** This function gives the option `table` of the contract tests for a column of the file. */
export const tableOf = (column: string): { readonly text: string; readonly column: string } => ({ text: readFileSync(TABLE_FILE, "utf8"), column });
