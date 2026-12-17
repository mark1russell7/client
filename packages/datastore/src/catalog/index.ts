/**
 * The entry `@procedures/datastore/catalog`: the catalog of a datastore as data. It has plain functions with no store,
 * no I/O and no telemetry.
 */

export * from "./records.js";
export * from "./check.js";
export * from "./self.js";
export * from "./readers.js";
export * from "./change.js";
export { applyChanges, CHANGE_PROBLEM_CODES, undoChanges, type ChangeProblem, type ChangeProblemCode } from "./changes.js";
export * from "./algebra.js";
