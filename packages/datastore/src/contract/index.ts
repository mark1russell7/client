/**
 * The entry `@procedures/datastore/contract`: the interface of a store adapter, and the capabilities of a store as data.
 * `openDatastore` gives the collections of the client from a catalog and an adapter.
 * The live queries have one message format, one apply rule and five transport strategies.
 */

export * from "./capabilities.js";
export * from "./closed.js";
export * from "./adapter.js";
export * from "./refusal.js";
export type { Bucket, FileContent, FileGetOptions, FileInfo, FilePutOptions, FileRange, StoreBucket } from "./bucket.js";
export { changeNeeds, definitionNeeds } from "./definitions.js";
export { PAGE_LIMIT, type KeyEntry, type KeySpace, type KeyWriteOptions, type PageOptions, type StoreKeySpace } from "./key-space.js";
export type { DocumentEntry, Documents, DocumentSpan, DocumentValue, DocumentWriteOptions, StoreDocuments, StoreDocumentWrite, StoreIndex } from "./documents.js";
export type { DocumentField, DocumentForm, DocumentPart, DocumentPath, DocumentRule } from "../document/form.js";
export type { GraphForm, GraphKind, GraphPair } from "../graph/form.js";
export type { EdgeEnd, EdgeEntry, EdgeInput, Edges, GraphData, GraphWriteOptions, NodeEntry, Nodes, StoreEnds, StoreGraph, StoreGraphEntry } from "./graphs.js";
export * from "./datastore.js";
export { explainQuery, PLAN_STEPS, type PlanStep, type PlanStepName, type QueryExplanation } from "./planner.js";
export * from "./live/index.js";
