/**
 * The entry `@procedures/datastore/contract`: the interface of a store adapter, and the capabilities of a store as data.
 * `openDatastore` gives the collections of the client from a catalog and an adapter.
 * The live queries have one message format, one apply rule and five transport strategies.
 */

export * from "./capabilities.js";
export * from "./closed.js";
export * from "./adapter.js";
export * from "./refusal.js";
export * from "./datastore.js";
export { explainQuery, PLAN_STEPS, type PlanStep, type PlanStepName, type QueryExplanation } from "./planner.js";
export * from "./live/index.js";
