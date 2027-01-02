/**
 * The procedures of @procedures/datastore as data. An import of this file registers nothing.
 *
 * - `datastore.catalog.check` gives the problems of a catalog. The logic is the function `checkCatalog` of the entry
 *   `@procedures/datastore/catalog`. The procedure is pure: it reads no store.
 * - `datastore.catalog.change` applies typed changes to a catalog, and gives the new catalog with the undo. It is pure too:
 *   the caller keeps the catalog.
 * - `datastore.catalog.needs` gives the capabilities that typed changes need, with the lines of a store of the host. It
 *   changes nothing.
 * - `datastore.catalog.fromSchemas` and `datastore.catalog.toSchemas` move the schema documents to a catalog, and back. They
 *   are the functions of the entry `@procedures/datastore/move`. They are pure, so a call is a dry run.
 * - `datastore.catalog.fromRows` reads a catalog back from the rows of its tables in a store. It is the function `catalogOfRows`,
 *   and it is pure.
 * - `datastore.catalog.fromGraphql` gives the typed changes that put the schema of a GraphQL service into a catalog. It is pure:
 *   the caller asks the service, and it applies the changes.
 * - `datastore.catalog.toText` writes a catalog as a text in GraphQL, SQL or JSON Schema. `datastore.catalog.fromText` gives the
 *   typed changes from a catalog to such a text. They are the functions of the entry `@procedures/datastore/definition-text`,
 *   and they are pure.
 * - `datastore.catalog.part` gives the part of a catalog that a reader sees. `datastore.document.toNames` gives a stored document
 *   with the names of today, and `datastore.document.toStored` gives the stored names again. They are the functions of the entry
 *   `@procedures/datastore/define`, and they are pure.
 * - `datastore.catalog.tables` gives the tables that a query reads from the containers of the other shapes. It is the function
 *   `typeTables` of the entry `@procedures/datastore/frames`, and it is pure.
 * - `datastore.access.check` gives the access rules of a store with their ids, and `datastore.access.name` gives them with the
 *   names of today. `datastore.access.reach` gives the rights of one person. They are the functions of the entry
 *   `@procedures/datastore/access`, and they are pure.
 * - `datastore.fault.list` gives the reasons for which a store does not answer, in words for a person. They are the words of the
 *   entry `@procedures/datastore/faults`, and it is pure.
 * - `datastore.capabilities` gives the capability list of one store of the host. It reads no row.
 * - `datastore.file.list` and `datastore.file.read` give the files of a cell and their bytes, under the rights of the row.
 * - `datastore.data.get`, `list`, `stream`, `write`, `writeMany`, `patch`, `delete` and `transact` operate on the records of
 *   a container of any shape. They open only the containers that the host gives with its option `dataOf`.
 * - `datastore.query.bind`, `datastore.query.name` and `datastore.query.expand` change the spelling of a saved query, over the
 *   catalog of a store. The logic is the functions `bindQuery`, `nameQuery` and `expandQuery` of `@mark1russell7/coeval/query`.
 * - `datastore.explain` gives the plan of a query for a store of the host: the program that does each step, and its words. It reads no row.
 * - `datastore.search` gives the best rows of an index of a store of the host: by words, or by the nearest vectors.
 * - `datastore.store.change` changes the definitions of an open store with typed changes.
 * - `datastore.feature.list` gives the features of an SQL store as records. `datastore.native.read` and `datastore.native.write` give a
 *   store a text in its own language, in a session of reads or after a confirm.
 * - `datastore.document.search`, `datastore.document.span` and `datastore.document.indexes` read the documents of a container
 *   through its indexes, and the list of the indexes. `datastore.document.query` gives the rows of a query over nested fields and lists.
 * - `datastore.document.map` gives the mapping of a container of documents to tables, with the rows of documents.
 *   `datastore.document.unmap` gives the documents of the rows again. They are pure.
 * - `datastore.graphql.schema` gives the GraphQL schema of a store for the caller. `datastore.graphql.query` answers a GraphQL
 *   query, and `datastore.graphql.mutate` a mutation. They open only the stores that the host gives with its option `graphqlOf`.
 * - `datastore.graph.get`, `list`, `find` and `indexes` read the nodes and the edges of a graph container. `datastore.graph.set`
 *   and `datastore.graph.delete` write one of them. These two write rows, as `datastore.data.*` and `datastore.graphql.mutate`.
 * - `datastore.key.scan`, `datastore.key.set` and `datastore.key.add` are the operations that only a key space has.
 *   `datastore.bucket.read`, `put`, `versions`, `delete`, `restore` and `sweep` are the operations that only a bucket has.
 *   `datastore.data.*` has the other operations of keys and files.
 * - `datastore.entries.save` and `datastore.entries.delete` save and delete documents, keys or files after a check of each one. They are
 *   the functions of the entry `@procedures/datastore/entries`, and they open only the containers that the host gives with `entriesOf`.
 * - `datastore.store.import` reads the definitions of a store, and gives the change that adds them to the catalog.
 *   `datastore.store.drift` gives each difference of the two. They change nothing: refer to `@procedures/datastore/import`.
 * - `datastore.migration.plan` makes the plan of typed changes for a live store, and `datastore.migration.run` does its steps.
 *   Refer to `@procedures/datastore/migrate`. Only the owner of a store has these four procedures: refer to `ownerOf`.
 *
 * Each host gives its stores to `createDatastoreModule`. The default module has no store.
 */

import { bindQuery, expandQuery, nameQuery, type QueryCatalog, type QueryDocument } from "@mark1russell7/coeval/query";
import { createProcedure, defineModule, pathToKey, registerModules, PROCEDURE_REGISTRY, PURE_EFFECTS, type AnyProcedure, type Effects, type ProcedureContext, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { base64Size } from "@procedures/media";
import { carryRights } from "@procedures/access/app-rights";
import { DATASTORE_RIGHTS } from "./app-rights.js";
import { catalogOfRows, changeText, readCatalog } from "./catalog/algebra.js";
import type { SchemaChange } from "./catalog/change.js";
import type { Catalog } from "./catalog/records.js";
import { applyChanges, applyEach, undoOne } from "./catalog/changes.js";
import { checkCatalog } from "./catalog/check.js";
import type { ChangeProblem } from "./catalog/step.js";
import { accessProcedures } from "./access/procedures.js";
import { bucketProcedures, type UploadHost } from "./blob/procedures.js";
import { defineProcedures } from "./define/procedures.js";
import { faultProcedures } from "./faults/procedures.js";
import { textProcedures } from "./definition-text/procedures.js";
import { mappingProcedures } from "./document/mapping-procedures.js";
import { documentProcedures, openProcedures, type OpenStoreHost } from "./document/procedures.js";
import { entriesProcedures, type EntriesHost } from "./entries/procedures.js";
import { graphProcedures } from "./graph/procedures.js";
import { graphqlProcedures, type GraphqlHost } from "./graphql-face/procedures.js";
import { catalogOfSchemas, schemasOfCatalog, type CatalogOfSchemas, type SchemasOfCatalog } from "./move/move.js";
import { nativeProcedures, type CallerOf } from "./native/procedures.js";
import { dataProcedures, type DataHost } from "./data/procedures.js";
import { keyProcedures } from "./key/procedures.js";
import { listFiles, readFile, type FileCellHost } from "./file-cell/read.js";
import { changeNeeds } from "./contract/definitions.js";
import { explainQuery } from "./contract/explain.js";
import { DatastoreRefusal } from "./contract/refusal.js";
import { ownerProcedures, type OwnerHostOptions } from "./owner.js";
import { graphqlDraft } from "./graphql/definitions.js";
import { graphqlSchemaOf, type GraphqlSchema } from "./graphql/schema.js";
import { importChanges } from "./source/import.js";
import { DATASTORE_ATTRIBUTES, observed, planAttributes, type CallReport } from "./telemetry.js";
import type { Datastore } from "./contract/datastore.js";
import { planText } from "./query-text/index.js";
import {
  CapabilitiesInputSchema,
  CapabilitiesOutputSchema,
  CatalogChangeInputSchema,
  CatalogChangeOutputSchema,
  CatalogCheckInputSchema,
  CatalogCheckOutputSchema,
  CatalogFromGraphqlInputSchema,
  CatalogFromGraphqlOutputSchema,
  CatalogFromRowsInputSchema,
  CatalogFromRowsOutputSchema,
  CatalogFromSchemasInputSchema,
  CatalogFromSchemasOutputSchema,
  CatalogNeedsInputSchema,
  CatalogNeedsOutputSchema,
  CatalogToSchemasOutputSchema,
  ExplainInputSchema,
  ExplainOutputSchema,
  FileListInputSchema,
  FileListOutputSchema,
  FileReadInputSchema,
  FileReadOutputSchema,
  QueryNamesInputSchema,
  QueryNamesOutputSchema,
  SEARCH_REFUSALS,
  SearchInputSchema,
  SearchOutputSchema,
  type CapabilitiesInput,
  type CapabilitiesOutput,
  type CatalogChangeInput,
  type CatalogChangeOutput,
  type CatalogCheckInput,
  type CatalogFromGraphqlInput,
  type CatalogFromGraphqlOutput,
  type CatalogFromRowsInput,
  type CatalogFromRowsOutput,
  type CatalogFromSchemasInput,
  type CatalogNeedsInput,
  type CatalogNeedsOutput,
  type ExplainInput,
  type ExplainOutput,
  type FileListInput,
  type FileReadInput,
  type QueryNamesInput,
  type QueryNamesOutput,
  type SearchInput,
  type SearchOutput,
} from "./types.js";

/** The name of the module. */
export const DATASTORE_MODULE_NAME = "@procedures/datastore";

/** The path of `datastore.catalog.check`. */
const CHECK_PATH = ["datastore", "catalog", "check"];

const catalogCheckProcedure: AnyProcedure = createProcedure()
  .path(CHECK_PATH)
  .input(CatalogCheckInputSchema)
  .output(CatalogCheckOutputSchema)
  .meta({
    description: "Check the catalog of a datastore: its ids, names, links, delete rules, views and formulas. Each problem has its rule, its record and its path",
    tags: ["datastore", "catalog", "check"],
    args: ["catalog"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async ({ catalog }: CatalogCheckInput) =>
    observed(
      pathToKey(CHECK_PATH),
      () => checkCatalog(catalog),
      ({ ok, problems }) => ({
        outcome: ok ? "ok" : "problems",
        spanAttributes: { [DATASTORE_ATTRIBUTES.problems]: problems.length, [DATASTORE_ATTRIBUTES.rules]: [...new Set(problems.map(({ rule }) => rule))] },
      }),
    ),
  )
  .build();

/** The path of `datastore.catalog.change`. */
const CHANGE_PATH = ["datastore", "catalog", "change"];

/** This function applies typed changes to a catalog. One pass gives the new catalog, and the words and the undo of the changes. */
function changeCatalog({ catalog, changes }: CatalogChangeInput): CatalogChangeOutput {
  const read = readCatalog(catalog.workspace, catalog);
  if (read.tag === "err") return { ok: false, problems: read.error };
  const words: string[] = [];
  const undo: SchemaChange[] = [];
  const applied = applyEach(read.value, changes, (before, change, after) => {
    words.push(changeText(change, before));
    undo.push(undoOne(before, change, after));
  });
  return applied.tag === "err" ? { ok: false, problems: applied.error } : { ok: true, catalog: applied.value, words, undo: undo.reverse() };
}

/** This function gives the attributes of the problems of a catalog: their count, their codes and the broken rules. */
const problemAttributes = (problems: readonly ChangeProblem[]): CallReport["spanAttributes"] => ({
  [DATASTORE_ATTRIBUTES.problems]: problems.length,
  [DATASTORE_ATTRIBUTES.problemCodes]: [...new Set(problems.map(({ code }) => code))],
  [DATASTORE_ATTRIBUTES.rules]: [...new Set(problems.flatMap(({ problem }) => (problem === undefined ? [] : [problem.rule])))],
});

const catalogChangeProcedure: AnyProcedure = createProcedure()
  .path(CHANGE_PATH)
  .input(CatalogChangeInputSchema)
  .output(CatalogChangeOutputSchema)
  .meta({
    description: "Apply typed changes to the catalog of a datastore, for example a rename, a new column or a drop. The answer has the new catalog, the words of each change and the undo, or the problems. It stores nothing",
    tags: ["datastore", "catalog", "change", "undo"],
    args: ["catalog", "changes"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input: CatalogChangeInput) =>
    observed(
      pathToKey(CHANGE_PATH),
      () => changeCatalog(input),
      (answer) => ({
        outcome: answer.ok ? "ok" : "problems",
        spanAttributes: {
          [DATASTORE_ATTRIBUTES.changes]: input.changes.length,
          [DATASTORE_ATTRIBUTES.changeKinds]: [...new Set(input.changes.map(({ op }) => op))],
          ...(answer.ok ? {} : problemAttributes(answer.problems)),
        },
      }),
    ),
  )
  .build();

/** The path of `datastore.catalog.fromRows`. */
const FROM_ROWS_PATH = ["datastore", "catalog", "fromRows"];

/** This function reads a catalog back from the rows of its tables. */
function catalogFromRows({ workspace, rows }: CatalogFromRowsInput): CatalogFromRowsOutput {
  const read = catalogOfRows(workspace, rows);
  return read.tag === "err" ? { ok: false, problems: read.error } : { ok: true, catalog: read.value };
}

const catalogFromRowsProcedure: AnyProcedure = createProcedure()
  .path(FROM_ROWS_PATH)
  .input(CatalogFromRowsInputSchema)
  .output(CatalogFromRowsOutputSchema)
  .meta({
    description: "Read a catalog back from the rows of its tables in a store, for example catalog-tables and catalog-columns. A table that the store does not have is a collection with no record. The answer has the catalog, or the problems. It reads no store",
    tags: ["datastore", "catalog", "rows"],
    args: ["workspace", "rows"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input: CatalogFromRowsInput) =>
    observed(
      pathToKey(FROM_ROWS_PATH),
      () => catalogFromRows(input),
      (answer) => ({
        outcome: answer.ok ? "ok" : "problems",
        spanAttributes: answer.ok ? { [DATASTORE_ATTRIBUTES.tables]: answer.catalog.tables.length, [DATASTORE_ATTRIBUTES.columns]: answer.catalog.columns.length, [DATASTORE_ATTRIBUTES.links]: answer.catalog.links.length } : problemAttributes(answer.problems),
      }),
    ),
  )
  .build();

/** This function gives the report of a move: the counts of its records, and the codes of its refusals. */
function moveReport({ ok, counts, refusals }: CatalogOfSchemas | SchemasOfCatalog): CallReport {
  return {
    outcome: ok ? "ok" : "refused",
    spanAttributes: {
      [DATASTORE_ATTRIBUTES.documents]: counts.documents,
      [DATASTORE_ATTRIBUTES.tables]: counts.tables,
      [DATASTORE_ATTRIBUTES.columns]: counts.columns,
      [DATASTORE_ATTRIBUTES.links]: counts.links,
      [DATASTORE_ATTRIBUTES.refusals]: counts.refusals,
      [DATASTORE_ATTRIBUTES.codes]: [...new Set(refusals.map(({ code }) => code))],
    },
  };
}

/** The path of `datastore.catalog.fromSchemas`. */
const FROM_SCHEMAS_PATH = ["datastore", "catalog", "fromSchemas"];

const catalogFromSchemasProcedure: AnyProcedure = createProcedure()
  .path(FROM_SCHEMAS_PATH)
  .input(CatalogFromSchemasInputSchema)
  .output(CatalogFromSchemasOutputSchema)
  .meta({
    description: "Make the catalog of a workspace from its schema documents, with the counts of the tables, columns, links and refusals. It writes nothing, so a call is a dry run. A field with no place in the catalog is a refusal",
    tags: ["datastore", "catalog", "schema", "move"],
    args: ["workspace", "documents"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async ({ workspace, documents }: CatalogFromSchemasInput) => observed(pathToKey(FROM_SCHEMAS_PATH), () => catalogOfSchemas(workspace, documents), moveReport))
  .build();

/** The path of `datastore.catalog.toSchemas`. */
const TO_SCHEMAS_PATH = ["datastore", "catalog", "toSchemas"];

const catalogToSchemasProcedure: AnyProcedure = createProcedure()
  .path(TO_SCHEMAS_PATH)
  .input(CatalogCheckInputSchema)
  .output(CatalogToSchemasOutputSchema)
  .meta({
    description: "Make the schema documents of a catalog, one for each table. It is the inverse of datastore.catalog.fromSchemas. A record or a field with no place in the documents is a refusal, for example a view or the person of a column",
    tags: ["datastore", "catalog", "schema", "move"],
    args: ["catalog"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async ({ catalog }: CatalogCheckInput) => observed(pathToKey(TO_SCHEMAS_PATH), () => schemasOfCatalog(catalog), moveReport))
  .build();

/** The path of `datastore.catalog.fromGraphql`. */
const FROM_GRAPHQL_PATH = ["datastore", "catalog", "fromGraphql"];

/** This function gives the answer for an error of the expected type. An other error is a fault of the code, so it goes on. */
function answerOf(error: unknown, expected: typeof TypeError | typeof RangeError, code: "BAD_INTROSPECTION" | "NO_CONTAINER"): CatalogFromGraphqlOutput {
  if (!(error instanceof expected)) throw error;
  return { ok: false, code, message: error.message };
}

/** This function gives the changes that put a GraphQL service into a catalog. A bad introspection is an answer. */
function changesOfGraphql({ catalog, name, title = name, container, introspection }: CatalogFromGraphqlInput): CatalogFromGraphqlOutput {
  let schema: GraphqlSchema;
  try {
    schema = graphqlSchemaOf(introspection);
  } catch (error) {
    return answerOf(error, TypeError, "BAD_INTROSPECTION");
  }
  const draft = graphqlDraft({ name, title, schema });
  try {
    return { ok: true, changes: importChanges(catalog, draft, { container }), counts: { types: draft.types.length, operations: draft.operations?.length ?? 0 } };
  } catch (error) {
    return answerOf(error, RangeError, "NO_CONTAINER");
  }
}

const catalogFromGraphqlProcedure: AnyProcedure = createProcedure()
  .path(FROM_GRAPHQL_PATH)
  .input(CatalogFromGraphqlInputSchema)
  .output(CatalogFromGraphqlOutputSchema)
  .meta({
    description: "Give the typed changes that put the schema of a GraphQL service into a catalog: its types, its fields and its operations. A second import keeps the names that a person gave. It calls no service and it stores nothing, so apply the changes with datastore.catalog.change",
    tags: ["datastore", "catalog", "graphql", "import"],
    args: ["catalog", "name", "introspection"],
    shorts: {},
    output: "json",
    effects: PURE_EFFECTS,
  })
  .handler(async (input: CatalogFromGraphqlInput) =>
    observed(
      pathToKey(FROM_GRAPHQL_PATH),
      () => changesOfGraphql(input),
      (answer) =>
        answer.ok
          ? { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.changes]: answer.changes.length } }
          : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } },
    ),
  )
  .build();

/** The path of `datastore.capabilities`. */
const CAPABILITIES_PATH = ["datastore", "capabilities"];

/** The effects of a procedure that reads only the settings of the host. */
const HOST_READ: Effects = { reads: [], writes: [], idempotent: true, destructive: false };

/** The effects of a procedure that reads the catalog of a store, and no row. */
const CATALOG_READ: Effects = { reads: ["datastore"], writes: [], idempotent: true, destructive: false };

/**
 * An open store, as the procedures use it. The procedures `datastore.query.*` read its `catalog`. A store with no catalog
 * gives them the code `NOT_FOUND`. The procedure `datastore.explain` reads its `takesOf` when it
 * is there.
 */
export type HostStore = Pick<Datastore, "system" | "capabilities"> & { readonly catalog?: Catalog | undefined } & Partial<Pick<Datastore, "takesOf">>;

/** The search of an open store, as `datastore.search` uses it. */
export type HostSearch = Pick<Datastore, "system" | "search">;

/** The settings of a host. */
export interface DatastoreHostOptions extends OwnerHostOptions {
  /**
   * This function gives an open store by its id, for the caller of the context. It gives `undefined` for an id with no
   * store, and for a store that the caller cannot see. The two cases have one answer, so a caller does not learn which
   * stores there are.
   */
  readonly storeOf?: (id: string, context: ProcedureContext) => HostStore | undefined | Promise<HostStore | undefined>;
  /**
   * This function gives the search of a store by its id, for the caller of the context. The result has the cells of rows, so
   * the host gives it only to a caller that can read each row of the store. With no such function, no store has a search.
   */
  readonly searchOf?: (id: string, context: ProcedureContext) => HostSearch | undefined | Promise<HostSearch | undefined>;
  /** The files of the cells: the row of a cell for a caller, and the store of the media documents. With no such part, no cell has a file. */
  readonly files?: FileCellHost;
  /** The store of a container for a caller and an access. With no such part, `datastore.data.*` opens no container. */
  readonly dataOf?: DataHost;
  /**
   * The open store for a caller and a use. A use is a read or a write of a container, or a use of the full store.
   * With no such part, `datastore.store.change`, `datastore.document.*`, `datastore.graph.*`, `datastore.key.*`,
   * `datastore.bucket.*`, `datastore.feature.*` and `datastore.native.*` open no store.
   */
  readonly openStoreOf?: OpenStoreHost;
  /** The store, the container and the rights of a caller for `datastore.entries.*`. With no such part, these procedures save and delete nothing. */
  readonly entriesOf?: EntriesHost;
  /** The media store of an upload for a caller. With no such part, `datastore.bucket.put` takes only the bytes of its input. */
  readonly uploadsOf?: UploadHost;
  /** The store for the GraphQL requests of a caller, with the rights of the caller. With no such part, `datastore.graphql.*` opens no store. */
  readonly graphqlOf?: GraphqlHost;
  /** This function names the caller of a text in the language of a store, for the record of its run. */
  readonly callerOf?: CallerOf;
}

/** This function makes the procedure `datastore.capabilities` for the stores of a host. */
const capabilitiesProcedure = ({ storeOf }: DatastoreHostOptions): AnyProcedure =>
  createProcedure()
    .path(CAPABILITIES_PATH)
    .input(CapabilitiesInputSchema)
    .output(CapabilitiesOutputSchema)
    .meta({
      description: "Give the capability list of a store: for each capability, who does the work (the store, the core or no program), how, and the evidence",
      tags: ["datastore", "store", "capabilities"],
      args: ["store"],
      shorts: {},
      output: "json",
      effects: HOST_READ,
    })
    .handler(async ({ store: id }: CapabilitiesInput, context: ProcedureContext) =>
      observed(
        pathToKey(CAPABILITIES_PATH),
        async (): Promise<CapabilitiesOutput> => {
          const store = await storeOf?.(id, context);
          return store === undefined ? { ok: false, code: "NOT_FOUND" } : { ok: true, system: store.system, capabilities: store.capabilities };
        },
        (answer) => (answer.ok ? { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.system]: answer.system } } : { outcome: "problems" }),
      ),
    )
    .build();

/** The path of `datastore.catalog.needs`. */
const NEEDS_PATH = ["datastore", "catalog", "needs"];

/** This function gives the capabilities that typed changes need. With a store, each one has its line in the list of the store. */
async function needsOfChanges({ storeOf }: DatastoreHostOptions, input: CatalogNeedsInput, context: ProcedureContext): Promise<CatalogNeedsOutput> {
  const store = input.store === undefined ? undefined : await storeOf?.(input.store, context);
  const catalog = input.catalog ?? store?.catalog;
  if (catalog === undefined || (input.store !== undefined && store === undefined)) return { ok: false, code: "NOT_FOUND" };
  const applied = applyChanges(catalog, input.changes);
  if (applied.tag === "err") return { ok: false, problems: applied.error };
  const needs = changeNeeds(catalog, applied.value).map((capability) => ({ capability, ...(store !== undefined && { line: store.capabilities[capability] }) }));
  return { ok: true, needs, noData: [] };
}

/** This function gives the report of the needs: the count of the changes, the codes of the problems, and no name or id. */
function needsReport(changes: number, answer: CatalogNeedsOutput): CallReport {
  const own = { [DATASTORE_ATTRIBUTES.changes]: changes };
  if (answer.ok) return { outcome: "ok", spanAttributes: own };
  const codes = "code" in answer ? [answer.code] : [...new Set(answer.problems.map(({ code }) => code))];
  return { outcome: "problems", spanAttributes: { ...own, [DATASTORE_ATTRIBUTES.problemCodes]: codes } };
}

/** This function makes the procedure `datastore.catalog.needs` for the stores of a host. */
const catalogNeedsProcedure = (options: DatastoreHostOptions): AnyProcedure =>
  createProcedure()
    .path(NEEDS_PATH)
    .input(CatalogNeedsInputSchema)
    .output(CatalogNeedsOutputSchema)
    .meta({
      description: "Give the capabilities that typed changes of a catalog need, for example define-key for a new key. With a store, each capability has its level: the store, the core or no program. It changes nothing",
      tags: ["datastore", "catalog", "change", "capabilities"],
      args: ["changes"],
      shorts: {},
      output: "json",
      effects: CATALOG_READ,
    })
    .handler(async (input: CatalogNeedsInput, context: ProcedureContext) => observed(pathToKey(NEEDS_PATH), () => needsOfChanges(options, input, context), (answer) => needsReport(input.changes.length, answer)))
    .build();

/** The path of `datastore.file.list`. */
const FILE_LIST_PATH = ["datastore", "file", "list"];

/** The path of `datastore.file.read`. */
const FILE_READ_PATH = ["datastore", "file", "read"];

/** The effects of a read of a file cell: it reads the row, and the media documents. */
const FILE_READ: Effects = { reads: ["datastore", "media"], writes: [], idempotent: true, destructive: false };

/** This function makes the procedures `datastore.file.*` for the cells of a host. */
const fileProcedures = ({ files }: DatastoreHostOptions): AnyProcedure[] => [
  createProcedure()
    .path(FILE_LIST_PATH)
    .input(FileListInputSchema)
    .output(FileListOutputSchema)
    .meta({
      description: "Give the files of a cell of a file column: the name, the type, the size and the state of each one. A caller with no right on the row gets NOT_FOUND",
      tags: ["datastore", "file", "cell"],
      args: ["store", "table", "row", "column"],
      shorts: {},
      output: "json",
      effects: FILE_READ,
    })
    .handler(async (input: FileListInput, context: ProcedureContext) =>
      observed(
        pathToKey(FILE_LIST_PATH),
        () => listFiles(files, input, context),
        (answer) =>
          answer.ok
            ? { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.files]: answer.files.length, [DATASTORE_ATTRIBUTES.problems]: answer.missing.length } }
            : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } },
      ),
    )
    .build(),
  createProcedure()
    .path(FILE_READ_PATH)
    .input(FileReadInputSchema)
    .output(FileReadOutputSchema)
    .meta({
      description: "Give a range of the bytes of one file of a cell, at most 4 MiB in one call. A caller with no right on the row gets NOT_FOUND and no bytes",
      tags: ["datastore", "file", "cell", "read"],
      args: ["store", "table", "row", "column", "document"],
      shorts: {},
      output: "json",
      effects: FILE_READ,
    })
    .handler(async (input: FileReadInput, context: ProcedureContext) =>
      observed(
        pathToKey(FILE_READ_PATH),
        () => readFile(files, input, context),
        (answer) =>
          answer.ok
            ? { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.fileBytes]: base64Size(answer.base64) } }
            : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } },
      ),
    )
    .build(),
];

/** The catalog of the stores is a good catalog of coeval. The type checker stops the build when the two forms differ. */
const asQueryCatalog = (catalog: Catalog): QueryCatalog => catalog;

/** The three changes of the spelling of a query: the function of coeval, and the words of the procedure. */
const QUERY_SPELLINGS = [
  {
    path: ["datastore", "query", "bind"],
    run: bindQuery,
    description:
      "Give the stored form of a query/1 document: each name of a table, a column and a link becomes the id of its record. A rename does not change the result, so keep it in a store. A bad query gives each problem with its JSON Pointer",
    tags: ["bind", "ids"],
  },
  {
    path: ["datastore", "query", "name"],
    run: nameQuery,
    description: "Give a stored query with the current names of the catalog. It is the inverse of datastore.query.bind. A record that the catalog does not have is a problem",
    tags: ["name", "rename"],
  },
  {
    path: ["datastore", "query", "expand"],
    run: expandQuery,
    description: "Change each step along a link of a query to the plain joins of query/1. It takes a query with names or with ids, and it keeps the spelling",
    tags: ["expand", "joins", "links"],
  },
] as const;

/** This function gives the report of a change of spelling: the count of the problems, and no name, id or value. */
function spellingReport(answer: QueryNamesOutput): CallReport {
  if (answer.ok) return { outcome: "ok" };
  return "code" in answer
    ? { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } }
    : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problems]: answer.problems.length } };
}

/** This function makes the procedures `datastore.query.*`. Each one reads the catalog of its input, or the current catalog of a store of the host. */
const queryProcedures = ({ storeOf }: DatastoreHostOptions): AnyProcedure[] =>
  QUERY_SPELLINGS.map(({ path, run, description, tags }) =>
    createProcedure()
      .path([...path])
      .input(QueryNamesInputSchema)
      .output(QueryNamesOutputSchema)
      .meta({ description, tags: ["datastore", "query", ...tags], args: ["query"], shorts: {}, output: "json", effects: CATALOG_READ })
      .handler(async (input: QueryNamesInput, context: ProcedureContext) =>
        observed(
          pathToKey([...path]),
          async (): Promise<QueryNamesOutput> => {
            const catalog = input.catalog ?? (input.store === undefined ? undefined : (await storeOf?.(input.store, context))?.catalog);
            if (catalog === undefined) return { ok: false, code: "NOT_FOUND" };
            const answer = run(input.query, asQueryCatalog(catalog));
            return answer.ok ? { ok: true, query: answer.query as unknown as Readonly<Record<string, unknown>> } : { ok: false, problems: answer.problems };
          },
          spellingReport,
        ),
      )
      .build(),
  );

/** The path of `datastore.explain`. */
const EXPLAIN_PATH = ["datastore", "explain"];

/** This function gives the plan of a query for a store of the host. A step that no program does is an answer. */
async function explainStore({ storeOf }: DatastoreHostOptions, { store: id, query }: ExplainInput, context: ProcedureContext): Promise<ExplainOutput> {
  const store = await storeOf?.(id, context);
  if (store?.catalog === undefined) return { ok: false, code: "NOT_FOUND" };
  try {
    const answer = explainQuery(query, store.catalog, store.capabilities, store.takesOf);
    if (!answer.ok) return answer;
    const { lines, whole } = planText(query as unknown as QueryDocument, answer.steps, store.capabilities);
    return { ...answer, system: store.system, lines, whole };
  } catch (error) {
    if (!(error instanceof DatastoreRefusal) || error.capability === undefined) throw error;
    return { ok: false, code: "NO_CAPABILITY", capability: error.capability, message: error.message };
  }
}

/** This function gives the report of a plan: the steps of the store and of the core, and no name of the query. */
function explainReport(answer: ExplainOutput): CallReport {
  if (answer.ok) return { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.system]: answer.system, ...planAttributes(answer.steps) } };
  if (!("code" in answer)) return { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problems]: answer.problems.length } };
  return answer.code === "NO_CAPABILITY"
    ? { outcome: "refused", spanAttributes: { [DATASTORE_ATTRIBUTES.capability]: answer.capability } }
    : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } };
}

/** This function makes the procedure `datastore.explain` for the stores of a host. */
const explainProcedure = (options: DatastoreHostOptions): AnyProcedure =>
  createProcedure()
    .path(EXPLAIN_PATH)
    .input(ExplainInputSchema)
    .output(ExplainOutputSchema)
    .meta({
      description: "Give the plan of a query for a store: the steps that the store does and the steps that the core does. A step that no program does gives the capability and the reason. It reads no row",
      tags: ["datastore", "query", "explain", "plan"],
      args: ["store", "query"],
      shorts: {},
      output: "json",
      effects: CATALOG_READ,
    })
    .handler(async (input: ExplainInput, context: ProcedureContext) => observed(pathToKey(EXPLAIN_PATH), () => explainStore(options, input, context), explainReport))
    .build();

/** The effects of a procedure that reads rows of a store. */
const ROW_READ: Effects = { reads: ["datastore"], writes: [], idempotent: true, destructive: false };

/** The path of `datastore.search`. */
const SEARCH_PATH = ["datastore", "search"];

/** This function searches a table of a store of the host. A refusal of the rules is an answer. */
async function searchStore({ searchOf }: DatastoreHostOptions, { store: id, ...request }: SearchInput, context: ProcedureContext): Promise<SearchOutput> {
  const store = await searchOf?.(id, context);
  if (store === undefined) return { ok: false, code: "NOT_FOUND" };
  try {
    return { ok: true, system: store.system, rows: (await store.search(request)).rows };
  } catch (error) {
    const code = error instanceof DatastoreRefusal ? SEARCH_REFUSALS.find((one) => one === error.code) : undefined;
    if (code === undefined) throw error;
    const { capability, message } = error as DatastoreRefusal;
    return { ok: false, code, ...(capability === undefined ? {} : { capability }), message };
  }
}

/** This function gives the report of a search: the count of the rows, or the code of the refusal. It has no word of the search. */
function searchReport(answer: SearchOutput): CallReport {
  if (answer.ok) return { outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.system]: answer.system, [DATASTORE_ATTRIBUTES.rows]: answer.rows.length } };
  return { outcome: "message" in answer ? "refused" : "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } };
}

/** This function makes the procedure `datastore.search` for the stores of a host. */
const searchProcedure = (options: DatastoreHostOptions): AnyProcedure =>
  createProcedure()
    .path(SEARCH_PATH)
    .input(SearchInputSchema)
    .output(SearchOutputSchema)
    .meta({
      description: "Give the best rows of an index of a table: by the words of its texts, or by the nearest vectors. A vector of a different model is refused, because its rank is wrong",
      tags: ["datastore", "search", "words", "vector"],
      args: ["store", "table", "index", "words"],
      shorts: {},
      output: "json",
      effects: ROW_READ,
    })
    .handler(async (input: SearchInput, context: ProcedureContext) => observed(pathToKey(SEARCH_PATH), () => searchStore(options, input, context), searchReport))
    .build();

/** This function makes the module with the procedures `datastore.*` for the stores of a host. */
export function createDatastoreModule(options: DatastoreHostOptions = {}): ProcedureModule {
  const make = openProcedures(options.openStoreOf);
  return defineModule(DATASTORE_MODULE_NAME, carryRights([catalogCheckProcedure, catalogChangeProcedure, catalogFromRowsProcedure, catalogFromSchemasProcedure, catalogToSchemasProcedure, catalogFromGraphqlProcedure, ...textProcedures, ...defineProcedures, ...accessProcedures, ...faultProcedures, catalogNeedsProcedure(options), capabilitiesProcedure(options), ...fileProcedures(options), ...dataProcedures(options.dataOf), ...queryProcedures(options), explainProcedure(options), searchProcedure(options), ...documentProcedures(make), ...mappingProcedures, ...graphProcedures(make), ...keyProcedures(make), ...bucketProcedures(make, options.uploadsOf), ...entriesProcedures(options.entriesOf), ...graphqlProcedures(options.graphqlOf), ...ownerProcedures(options), ...nativeProcedures(make, options.callerOf)], DATASTORE_RIGHTS));
}

/** The module with the procedures `datastore.*` and no store. */
export const datastoreModule: ProcedureModule = /* @__PURE__ */ createDatastoreModule();

export default datastoreModule;

/**
 * This function registers the procedures of @procedures/datastore in a registry. The default is the
 * global registry.
 */
export function registerDatastoreProcedures(registry: ProcedureRegistry = PROCEDURE_REGISTRY): void {
  registerModules(registry, [datastoreModule]);
}
