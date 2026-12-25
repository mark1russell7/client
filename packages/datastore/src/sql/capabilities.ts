/** The capability list of an adapter on the SQL layer. The layer gives the lines that each SQL store has, and an adapter gives the words of its product. */

import type { CapabilityLine, CapabilityList, DifferenceId } from "../contract/capabilities.js";
import { CORE_DEFINITIONS, CORE_INDEX, CORE_SEARCH, CORE_SETS, NO_NATIVE_LINES, NO_CALL, NO_FEATURE_LINES, ONE_NAMESPACE, TABLES_ONLY, type FeatureLine } from "../contract/definition-lines.js";
import type { SqlDialect } from "./dialect.js";

/** This function makes a line that a contract test shows. */
export const contractLine = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The reason of a step that the query document does not have. */
const NO_STEP = "The query document has no such step.";

/** The words of a product for the lines that the layer does with its features. */
export interface SqlWords {
  /** The name of the product, for example `SQLite`. */
  readonly product: string;
  readonly values: string;
  /** The words of the check of a link. Without it, the core holds the links and the unique values. */
  readonly keys?: string;
  readonly container: string;
  readonly type: string;
  /** The line of the feed: the store tells the changes of other programs, or it does not. */
  readonly feed: CapabilityLine;
  /** The known differences of the totals of the product, next to the order of the texts. */
  readonly totals?: readonly DifferenceId[];
  /** The words at the end of each line of a definition that the store changes. For example: it has no rollback. */
  readonly definitions?: string;
  /** The reason for each kind of a feature that the product does not have. Without it, the adapter keeps no features. */
  readonly without?: Readonly<Partial<Record<FeatureLine, string>>>;
  /** The words of the namespaces of a product. Without it, the adapter keeps each table in one place. */
  readonly namespaces?: string;
  /** The words of the session that the store holds to reads. Without it, the adapter takes no text. */
  readonly reads?: string;
}

/** This function gives the words of the parts of a dialect. The parts are its features, its namespaces, its sessions for a text, and a definition change with no rollback. */
export const dialectWords = ({ features, native, placed, rollsBack }: Pick<SqlDialect, "features" | "native" | "placed" | "rollsBack">): Pick<SqlWords, "without" | "reads" | "definitions" | "namespaces"> => ({
  ...(!rollsBack && { definitions: "The change commits at once, and it has no rollback." }),
  ...(features !== undefined && { without: features.without }),
  ...(native !== undefined && { reads: native.how }),
  ...(placed !== undefined && { namespaces: "Each namespace is a schema of its own, next to the schema of the other tables." }),
});

/** This function gives the lines of the features of a product. A kind that it does not have has its reason. */
const featureLines = (product: string, without: Readonly<Partial<Record<FeatureLine, string>>>): Readonly<Record<FeatureLine, CapabilityLine>> =>
  Object.fromEntries(
    (Object.keys(NO_FEATURE_LINES) as FeatureLine[]).map((id) => {
      const reason = without[id];
      return [id, reason === undefined ? contractLine("store", `The adapter gives the definition to ${product}, and reads it from the lists of the store.`) : contractLine("none", reason)];
    }),
  ) as Record<FeatureLine, CapabilityLine>;

/** This function gives the capability list of an adapter on the SQL layer. */
export function sqlCapabilities({ product, values, keys, container, type, feed, totals = [], definitions, without, namespaces, reads }: SqlWords): CapabilityList {
  const compiled = contractLine("store", `The SQL layer writes the SQL text, and ${product} does the query.`);
  const batch = contractLine("store", `One transaction of ${product} does the writes of a batch.`);
  const changed = (level: CapabilityLine["level"], how: string): CapabilityLine => contractLine(level, definitions === undefined ? how : `${how} ${definitions}`);
  return {
    "filter": { ...compiled, how: `${compiled.how} Rows with equal values of the order have no fixed order.`, differs: ["text-order"] },
    "totals": { ...compiled, differs: ["text-order", ...totals] },
    "link": compiled,
    ...CORE_SETS,
    "path": contractLine("none", NO_STEP),
    "nested": contractLine("none", NO_STEP),
    ...CORE_SEARCH,
    "commit": batch,
    "version": contractLine("store", "The version is a hash of the row, and the transaction tests it before the writes."),
    "values": contractLine("core", `The core reads the types of the catalog before the write. ${values}`),
    "unique": keys === undefined ? contractLine("core", "The core reads the rows of the table before the write.") : contractLine("store", "A unique index holds each key, each link from one to one and each pair of a join table."),
    "keys": keys === undefined ? contractLine("core", "The core reads the other table, and follows the delete rule.") : contractLine("store", `A foreign key with the delete rule of the link. ${keys}`),
    "feed": feed,
    "kept": contractLine("none", "No program keeps the result of a view."),
    "index": contractLine("none", "The datastore has no call that indexes a column. The adapter indexes each ref column."),
    "explain": contractLine("none", "The datastore does not give its plan."),
    "one-record": contractLine("store", `One transaction of ${product} writes a row.`),
    "one-container": batch,
    "define-container": changed("store", container),
    "define-field": changed("store", "The adapter adds a column to the table."),
    "define-type": changed("core", `The core reads the rows, and refuses a type that does not accept a cell. ${type}`),
    "define-key": keys === undefined ? changed("core", "The core reads the rows of the table before the change and before each write.") : changed("store", `The adapter makes a unique index. ${product} refuses it when two rows have one value.`),
    "define-link": keys === undefined ? changed("core", "The core reads the two tables before the change and before each write.") : changed("store", "The adapter makes a foreign key with the delete rule of the link."),
    ...CORE_DEFINITIONS,
    ...CORE_INDEX,
    ...NO_CALL,
    ...ONE_NAMESPACE,
    ...(namespaces !== undefined && {
      "define-namespace": changed("store", namespaces),
      "define-move": changed("store", "The table goes to the schema of its new namespace, with its rows, its indexes and its links."),
    }),
    ...TABLES_ONLY,
    ...NO_FEATURE_LINES,
    ...(without !== undefined && featureLines(product, without)),
    ...NO_NATIVE_LINES,
    ...(reads !== undefined && {
      "native-read": contractLine("store", reads),
      "native-write": contractLine("store", `One transaction of ${product} does the text, after the caller confirms it.`),
    }),
  };
}
