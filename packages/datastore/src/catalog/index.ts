/**
 * The entry `@procedures/datastore/catalog`: the catalog of a datastore as data. It has plain functions with no store,
 * no I/O and no telemetry.
 */

export * from "./records.js";
export * from "./shapes.js";
export * from "./check.js";
export { CATALOG_OF_CATALOG, catalogRows, type CatalogCell, type CatalogRow, type CatalogTableName, type StoredCatalogRows } from "./self.js";
export * from "./readers.js";
export { usersOf, type ShapeUser } from "./shape-refs.js";
export * from "./change.js";
export { CHANGE_PROBLEM_CODES, type ChangeProblem, type ChangeProblemCode } from "./step.js";
export { applyChanges, undoChanges } from "./changes.js";
export * from "./algebra.js";
