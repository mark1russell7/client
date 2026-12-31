/**
 * The entry `@procedures/datastore/contract`: the interface of a store adapter, and the capabilities of a store as data.
 * `openDatastore` gives the collections of the client from a catalog and an adapter.
 * The live queries have one message format, one apply rule and five transport strategies.
 */

export * from "./capabilities.js";
export * from "./capability-rows.js";
export * from "./closed.js";
export * from "./adapter.js";
export * from "./faults.js";
export * from "./refusal.js";
export {
  STREAM_BYTES,
  type Bucket,
  type FileContent,
  type FileDeleteOptions,
  type FileGetOptions,
  type FileInfo,
  type FileMetadata,
  type FilePutOptions,
  type FileRange,
  type FileSource,
  type FileStream,
  type FileStreamOptions,
  type StoreBucket,
} from "./bucket.js";
export { containerTables, placeOf, storedOf, type ContainerTables, type TablePlace, type TableSource } from "./container-tables.js";
export { CORE_SEARCH, CORE_SETS } from "./definition-lines.js";
export { featureRecords, storeFeature, type StoreFeature } from "./features.js";
export {
  NATIVE_ROWS,
  NATIVE_ROWS_LIMIT,
  type Native,
  type NativeAnswer,
  type NativeCall,
  type NativeOptions,
  type NativeRow,
  type NativeRun,
  type NativeValue,
  type NativeWriteAnswer,
  type StoreNative,
  type StoreNativeAnswer,
} from "./native.js";
export { catalogHash, changeNeeds, definitionNeeds } from "./definitions.js";
export {
  PAGE_LIMIT,
  type EntryChange,
  type EntryListener,
  type ExpectedOptions,
  type KeyEntry,
  type KeySpace,
  type KeySpaceEntry,
  type KeyWriteOptions,
  type NamedKeyEntry,
  type PageOptions,
  type StopFeed,
  type StoreKeySpace,
  type StorePage,
} from "./key-space.js";
export { compareNames } from "./order.js";
export type { DocumentEntry, Documents, DocumentSpan, DocumentValue, DocumentWriteOptions, StoreDocuments, StoreDocumentWrite, StoreIndex } from "./documents.js";
export type { DocumentField, DocumentForm, DocumentPart, DocumentPath, DocumentRule } from "../document/form.js";
export {
  documentMapping,
  MAPPING_CASES,
  MAPPING_CHOICES,
  MAPPING_COLUMNS,
  MAPPING_FORMAT,
  mappingRecords,
  withMappedTables,
  type DocumentMapping,
  type MappedColumn,
  type MappedTable,
  type MappedType,
  type MappingAnswer,
  type MappingCase,
  type MappingChoice,
  type MappingNote,
  type MappingRecords,
} from "../document/mapping.js";
export { documentOfRows, MappedRowsError, rowsOfDocument, type AsideReason, type AsideValue, type DocumentRows, type MappedRows } from "../document/table-rows.js";
export { KEY_DOCUMENT_LINES, keyDocuments } from "../document/keys.js";
export { mappedDocuments, type MappedDocuments } from "../document/mapped.js";
export {
  DOCUMENT_CELLS,
  DOCUMENT_NAME,
  DOCUMENT_QUERY_FORMAT,
  finishDocuments,
  prepareDocumentQuery,
  type DocumentListStep,
  type DocumentPlan,
  type DocumentPlanAnswer,
  type DocumentPlanCell,
  type DocumentPlanList,
  type DocumentQuery,
} from "../document/query.js";
export type { GraphForm, GraphKind, GraphPair } from "../graph/form.js";
export type { EdgeEnd, EdgeEntry, EdgeInput, Edges, GraphData, GraphWriteOptions, NodeEntry, Nodes, StoreEnds, StoreGraph, StoreGraphEntry } from "./graphs.js";
export * from "./datastore.js";
export { TRANSACTION_LEVELS, type ContainerData, type DataRecord, type DatastoreWrite, type DataWrite, type TransactionLevel } from "./operations.js";
export type { SearchRequest, SearchResult, SearchRow } from "./search.js";
export { explainQuery, type ConditionTakers, type PlanCondition, type QueryExplanation } from "./explain.js";
export { PLAN_STEPS, type PlanStep, type PlanStepName } from "./planner.js";
export * from "./live/index.js";
