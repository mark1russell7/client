/**
 * The procedures of @procedures/datastore as data. An import of this file registers nothing.
 *
 * - `datastore.catalog.check` gives the problems of a catalog. The logic is the function `checkCatalog` of the entry
 *   `@procedures/datastore/catalog`. The procedure is pure: it reads no store.
 * - `datastore.catalog.change` applies typed changes to a catalog, and gives the new catalog with the undo. It is pure too:
 *   the caller keeps the catalog.
 * - `datastore.catalog.fromSchemas` and `datastore.catalog.toSchemas` move the schema documents to a catalog, and back. They
 *   are the functions of the entry `@procedures/datastore/move`. They are pure, so a call is a dry run.
 * - `datastore.capabilities` gives the capability list of one store of the host. It reads no row.
 * - `datastore.file.list` and `datastore.file.read` give the files of a cell and their bytes, under the rights of the row.
 *
 * Each host gives its stores to `createDatastoreModule`. The default module has no store.
 */

import { createProcedure, defineModule, pathToKey, registerModules, PROCEDURE_REGISTRY, PURE_EFFECTS, type AnyProcedure, type Effects, type ProcedureContext, type ProcedureModule, type ProcedureRegistry } from "@procedures/client";
import { base64Size } from "@procedures/media";
import { changeText, readCatalog } from "./catalog/algebra.js";
import type { SchemaChange } from "./catalog/change.js";
import { applyEach, undoOne } from "./catalog/changes.js";
import { checkCatalog } from "./catalog/check.js";
import { catalogOfSchemas, schemasOfCatalog, type CatalogOfSchemas, type SchemasOfCatalog } from "./move/move.js";
import { listFiles, readFile, type FileCellHost } from "./file-cell/read.js";
import { DATASTORE_ATTRIBUTES, observed, type CallReport } from "./telemetry.js";
import type { Datastore } from "./contract/datastore.js";
import {
  CapabilitiesInputSchema,
  CapabilitiesOutputSchema,
  CatalogChangeInputSchema,
  CatalogChangeOutputSchema,
  CatalogCheckInputSchema,
  CatalogCheckOutputSchema,
  CatalogFromSchemasInputSchema,
  CatalogFromSchemasOutputSchema,
  CatalogToSchemasOutputSchema,
  FileListInputSchema,
  FileListOutputSchema,
  FileReadInputSchema,
  FileReadOutputSchema,
  type CapabilitiesInput,
  type CapabilitiesOutput,
  type CatalogChangeInput,
  type CatalogChangeOutput,
  type CatalogCheckInput,
  type CatalogFromSchemasInput,
  type FileListInput,
  type FileReadInput,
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
          ...(answer.ok
            ? {}
            : {
                [DATASTORE_ATTRIBUTES.problems]: answer.problems.length,
                [DATASTORE_ATTRIBUTES.problemCodes]: [...new Set(answer.problems.map(({ code }) => code))],
                [DATASTORE_ATTRIBUTES.rules]: [...new Set(answer.problems.flatMap(({ problem }) => (problem === undefined ? [] : [problem.rule])))],
              }),
        },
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

/** The path of `datastore.capabilities`. */
const CAPABILITIES_PATH = ["datastore", "capabilities"];

/** The effects of a procedure that reads only the settings of the host. */
const HOST_READ: Effects = { reads: [], writes: [], idempotent: true, destructive: false };

/** An open store, as the procedures use it. */
export type HostStore = Pick<Datastore, "system" | "capabilities">;

/** The settings of a host. */
export interface DatastoreHostOptions {
  /**
   * This function gives an open store by its id, for the caller of the context. It gives `undefined` for an id with no
   * store, and for a store that the caller cannot see. The two cases have one answer, so a caller does not learn which
   * stores there are.
   */
  readonly storeOf?: (id: string, context: ProcedureContext) => HostStore | undefined | Promise<HostStore | undefined>;
  /** The files of the cells: the row of a cell for a caller, and the store of the media documents. With no such part, no cell has a file. */
  readonly files?: FileCellHost;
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

/** This function makes the module with the procedures `datastore.*` for the stores of a host. */
export function createDatastoreModule(options: DatastoreHostOptions = {}): ProcedureModule {
  return defineModule(DATASTORE_MODULE_NAME, [catalogCheckProcedure, catalogChangeProcedure, catalogFromSchemasProcedure, catalogToSchemasProcedure, capabilitiesProcedure(options), ...fileProcedures(options)]);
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
