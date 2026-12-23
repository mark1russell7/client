/**
 * The entry `@procedures/datastore/contract`: the interface of a store adapter, and the capabilities of a store as data.
 * `openDatastore` gives the collections of the client from a catalog and an adapter.
 * The live queries have one message format, one apply rule and five transport strategies.
 */

export * from "./capabilities.js";
export * from "./closed.js";
export * from "./adapter.js";
export * from "./refusal.js";
export type { Bucket, FileContent, FileGetOptions, FileInfo, FileMetadata, FilePutOptions, FileRange, StoreBucket } from "./bucket.js";
export { containerTables, placeOf, storedOf, type ContainerTables, type TablePlace, type TableSource } from "./container-tables.js";
export { CORE_SEARCH } from "./definition-lines.js";
export { changeNeeds, definitionNeeds } from "./definitions.js";
export { PAGE_LIMIT, type KeyEntry, type KeySpace, type KeyWriteOptions, type PageOptions, type StoreKeySpace } from "./key-space.js";
export * from "./datastore.js";
export type { SearchRequest, SearchResult, SearchRow } from "./search.js";
export { explainQuery, type ConditionTakers, type PlanCondition, type QueryExplanation } from "./explain.js";
export { PLAN_STEPS, type PlanStep, type PlanStepName } from "./planner.js";
export * from "./live/index.js";
