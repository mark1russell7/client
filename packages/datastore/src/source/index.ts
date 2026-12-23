/**
 * The entry `@procedures/datastore/source`: the parts of an adapter of a system of others, for example a log or a service.
 *
 * - `sourceAdapter` makes an adapter from the pages of the system. The core evaluates each query.
 * - `importChanges` compares the definitions of the system with a catalog, and gives the typed change of the catalog.
 */

export type { PageSource } from "../contract/page-source.js";
export { sourceAdapter, sourceCapabilities, type SourceAdapterOptions } from "./adapter.js";
export { importChanges, type ContainerDraft, type FieldDraft, type ImportOptions, type OperationDraft, type TypeDraft } from "./import.js";
export { fieldsOfSchema, valueOfSchema } from "./json-fields.js";
