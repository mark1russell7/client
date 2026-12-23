/** The capability list of an adapter on the SQL layer. The layer gives the lines that each SQL store has, and an adapter gives the words of its product. */

import type { CapabilityLine, CapabilityList, DifferenceId } from "../contract/capabilities.js";
import { CORE_DEFINITIONS, CORE_INDEX, CORE_SEARCH, NO_CALL, ONE_NAMESPACE, TABLES_ONLY } from "../contract/definition-lines.js";

/** This function makes a line that a contract test shows. */
export const contractLine = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The reason of a step that the query document does not have. */
const NO_STEP = "The query document has no such step.";

/** The words of a product for the lines that the layer does with its features. */
export interface SqlWords {
  /** The name of the product, for example `SQLite`. */
  readonly product: string;
  readonly values: string;
  readonly keys: string;
  readonly container: string;
  readonly type: string;
  /** The line of the feed: the store tells the changes of other programs, or it does not. */
  readonly feed: CapabilityLine;
  /** The known differences of the totals of the product, next to the order of the texts. */
  readonly totals?: readonly DifferenceId[];
  /** The words at the end of each line of a definition that the store changes. For example: it has no rollback. */
  readonly definitions?: string;
}

/** This function gives the capability list of an adapter on the SQL layer. */
export function sqlCapabilities({ product, values, keys, container, type, feed, totals = [], definitions }: SqlWords): CapabilityList {
  const compiled = contractLine("store", `The SQL layer writes the SQL text, and ${product} does the query.`);
  const batch = contractLine("store", `One transaction of ${product} does the writes of a batch.`);
  const changed = (level: CapabilityLine["level"], how: string): CapabilityLine => contractLine(level, definitions === undefined ? how : `${how} ${definitions}`);
  return {
    "filter": { ...compiled, how: `${compiled.how} Rows with equal values of the order have no fixed order.`, differs: ["text-order"] },
    "totals": { ...compiled, differs: ["text-order", ...totals] },
    "link": compiled,
    "full-join": contractLine("none", NO_STEP),
    "sets": contractLine("none", NO_STEP),
    "path": contractLine("none", NO_STEP),
    "nested": contractLine("none", NO_STEP),
    ...CORE_SEARCH,
    "commit": batch,
    "version": contractLine("store", "The version is a hash of the row, and the transaction tests it before the writes."),
    "values": contractLine("core", `The core reads the types of the catalog before the write. ${values}`),
    "unique": contractLine("store", "A unique index holds each key, each link from one to one and each pair of a join table."),
    "keys": contractLine("store", `A foreign key with the delete rule of the link. ${keys}`),
    "feed": feed,
    "kept": contractLine("none", "No program keeps the result of a view."),
    "index": contractLine("none", "The datastore has no call that indexes a column. The adapter indexes each ref column."),
    "explain": contractLine("none", "The datastore does not give its plan."),
    "one-record": contractLine("store", `One transaction of ${product} writes a row.`),
    "one-container": batch,
    "define-container": changed("store", container),
    "define-field": changed("store", "The adapter adds a column to the table."),
    "define-type": changed("core", `The core reads the rows, and refuses a type that does not accept a cell. ${type}`),
    "define-key": changed("store", `The adapter makes a unique index. ${product} refuses it when two rows have one value.`),
    "define-link": changed("store", "The adapter makes a foreign key with the delete rule of the link."),
    ...CORE_DEFINITIONS,
    ...CORE_INDEX,
    ...NO_CALL,
    ...ONE_NAMESPACE,
    ...TABLES_ONLY,
  };
}
