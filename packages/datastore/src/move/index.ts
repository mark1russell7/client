/**
 * The entry `@procedures/datastore/move`: the move from the schema documents to the catalog, and back. It has plain
 * functions with no store, no I/O and no telemetry.
 */

export { SCHEMA_DOCUMENT_KIND, type SchemaDocument, type SchemaField } from "./documents.js";
export * from "./move.js";
