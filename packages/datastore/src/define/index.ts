/**
 * The entry `@procedures/datastore/define`: the definitions of a store of any shape for a page. It gives the part of a catalog
 * that a reader sees, the names in a document, and the changes of a define form.
 *
 * The functions are plain and operate in a browser. They load no schema and no adapter.
 */

export { fieldsUnder, liveContainers, plainContainers, readablePart, type CatalogReads, type PlainContainer, type PlainField } from "./part.js";
export { describedTables, storedFields, type DescribedColumn, type DescribedTable } from "./describe.js";
export { namedDocument, problemText, storedDocument, type DocumentNames, type DocumentProblem, type StoredDocument } from "./names.js";
export { changedRecords, containersById, readChanges, withoutStamp, type ReadChanges } from "./changes.js";
