/**
 * The interface of a store adapter. An adapter works with stored names and ids only. The names of a person stay in the
 * core, so no adapter has a rename.
 */

import type { QueryCell, QueryDocument } from "@mark1russell7/coeval/query";
import type { CollectionStorage, StorageChangeEvent, StorageWriteOptions } from "@procedures/collections";
import type { Catalog } from "../catalog/records.js";
import type { StoreDefinitions } from "../import/definitions.js";
import type { StoreBucket } from "./bucket.js";
import { CAPABILITY_IDS, CAPABILITY_NEEDS, CORE_CAPABILITIES, EVIDENCE, LEVELS, type CapabilityId, type CapabilityLine, type CapabilityList } from "./capabilities.js";
import type { DocumentForm } from "../document/form.js";
import type { GraphForm } from "../graph/form.js";
import type { StoreDocuments } from "./documents.js";
import type { StoreFeature } from "./features.js";
import type { StoreNative } from "./native.js";
import type { StoreGraph } from "./graphs.js";
import type { StoreKeySpace } from "./key-space.js";

/** One row of a table: its id, and its cells by the stored name of each column. An empty cell has no key, or the value `null`. */
export interface DatastoreRow {
  readonly id: string;
  readonly values: Readonly<Record<string, unknown>>;
}

/** The reads of one collection of a store. Each `CollectionStorage` has them. */
export type StoreCollection = Pick<
  CollectionStorage<DatastoreRow>,
  "get" | "getAll" | "getBatch" | "find" | "has" | "size" | "getEntries" | "getIds" | "getChangesSince" | "query" | "getMetadata"
>;

/** The precondition of a write: the version of the current row, or `null` for no row. */
interface Expected {
  readonly expectedVersion?: string | null | undefined;
}

/** One write of a batch. `collection` is the stored name of a table. */
export type StoreWrite =
  | ({ readonly type: "set"; readonly collection: string; readonly id: string; readonly row: DatastoreRow } & Expected)
  | ({ readonly type: "delete"; readonly collection: string; readonly id: string } & Expected)
  | { readonly type: "clear"; readonly collection: string };

/** One change of the feed: a change of a collection, with the stored name of its table. */
export type StoreChange = StorageChangeEvent<DatastoreRow> & { readonly collection: string };

/** One column of a query: its stored name and its type. A `ref` column has `table`, the name in the query of the table that it points to. */
export interface StorePlanColumn {
  readonly stored: string;
  readonly type: string;
  readonly table?: string | undefined;
}

/** One table of a query: its stored name, and its columns by the name in the query. */
export interface StorePlanTable {
  readonly collection: string;
  readonly columns: Readonly<Record<string, StorePlanColumn>>;
}

/**
 * A query that the store does. The query has names, and `tables` gives the stored name of each one. It can have only
 * the first steps of the query of a person: the planner keeps the later steps for the core.
 */
export interface StorePlan {
  /** A good `query/1` document: the core checked it against the tables. */
  readonly query: QueryDocument;
  readonly tables: Readonly<Record<string, StorePlanTable>>;
  /**
   * The most rows that the core takes. The plan has it when the core does more steps with the rows. A store can stop at one
   * row more, and the core then stops the query.
   */
  readonly maxRows?: number | undefined;
}

/** The operators of a condition that a store can take. */
export const CONDITION_OPERATORS = ["$eq", "$in", "$gt", "$gte", "$lt", "$lte"] as const;

/** One condition that each row of a narrowed read follows. */
export interface StoreCondition {
  /** The stored name of the column, or `_id` for the id of the row. */
  readonly column: string;
  /** The type of the column. The order of a text is the order of its code units, and a store can have a different one. */
  readonly type: string;
  readonly operator: (typeof CONDITION_OPERATORS)[number];
  /** The value, or the list of the values of `$in`. No value is `null`. */
  readonly value: unknown;
}

/** A read of a collection that needs only the rows of some conditions. */
export interface StoreRead {
  readonly collection: string;
  /** Each condition holds for the rows that the core needs. */
  readonly where: readonly StoreCondition[];
  /** The most rows that the core takes. The store can stop at one row more. */
  readonly maxRows: number;
}

/** A change of the catalog that the store must follow, for example with a column or an index. */
export interface StoreReshape {
  readonly before: Catalog;
  readonly after: Catalog;
}

/** One container of the shape `key`, `file`, `document` or `graph`. The id does not change, so a rename or a move of the container moves no data. */
export interface StoreContainer {
  readonly id: string;
  /** The stored name. Two containers of different namespaces can have the same one. */
  readonly stored: string;
}

/** The adapter of one store. */
export interface StoreAdapter {
  /** The kind of the store, as `db.system.name` of the semantic conventions. For example: `sqlite`. */
  readonly system: string;
  /** The capability list of this store, with its current settings. */
  readonly capabilities: CapabilityList;
  /** The reason why the store is open for reads only. With it, the core refuses each write before a call to the store. */
  readonly readOnly?: string | undefined;
  /** This method gives the reads of one table, by its stored name. A table with no row is an empty collection. */
  collection(stored: string): StoreCollection;
  /**
   * This method does the writes of a batch in their order, all or none.
   *
   * @returns For each write, `true` when it changed the store. A set is always `true`.
   * @throws VersionConflictError when a row does not have its expected version. Then the batch changes nothing.
   */
  write(batch: readonly StoreWrite[], options?: StorageWriteOptions): Promise<readonly boolean[]>;
  /** This method gives the version of a row. A store with the capability `version` has it. */
  versionOf?(row: DatastoreRow): string | undefined;
  /** This method gives the rows of a query. A store with the level `store` for a read capability has it. */
  run?(plan: StorePlan): Promise<readonly Readonly<Record<string, QueryCell | null>>[]>;
  /**
   * This method gives the rows of a collection for the core, and it can use the conditions to give fewer rows. It can give
   * rows that do not follow them, because the core evaluates the query again.
   */
  select?(read: StoreRead): Promise<readonly DatastoreRow[]>;
  /** This method tells if `select` uses a condition: `true`, or the reason why the core does it. */
  takes?(collection: string, condition: StoreCondition): true | string;
  /**
   * This method makes the store follow a change of the catalog. It starts before the commit of the catalog. A second start
   * with the same change does nothing, because a commit that fails leaves the work of the first start.
   */
  reshape?(change: StoreReshape): Promise<void>;
  /** This method sends each commit to a listener, as one batch. A store with the capability `feed` has it. */
  observe?(listener: (changes: readonly StoreChange[]) => void): () => void;
  /** This method gives the keys of one container of the shape `key`. A store with the capability `key-value` has it. */
  keySpace?(container: StoreContainer): StoreKeySpace;
  /** This method gives the files of one container of the shape `file`. A store with the capability `file-value` has it. */
  bucket?(container: StoreContainer): StoreBucket;
  /**
   * This method gives the documents of one container of the shape `document`. The function `form` gives the current form of
   * the container. A store with the capability `document-value` has it.
   */
  documents?(container: StoreContainer, form: () => DocumentForm): StoreDocuments;
  /**
   * This method gives the nodes and the edges of one container of the shape `graph`. The function `form` gives the current
   * kinds of the container. A store with the capability `graph-value` has it.
   */
  graph?(container: StoreContainer, form: () => GraphForm): StoreGraph;
  /** This method reads the features of the store from its own definitions. A store with a capability of the group `feature` has it. */
  features?(): Promise<readonly StoreFeature[]>;
  /** The sessions for a text in the language of the store. A store with the capability `native-read` has them. */
  readonly native?: StoreNative;
  /**
   * This method reads the definitions that the store has at this time: its containers with their fields, keys, indexes and links. It
   * changes nothing. A reader of `./import` gives it to an adapter.
   */
  definitions?(): Promise<StoreDefinitions>;
  /** This method ends the use of the store. A second call does nothing. */
  close(): Promise<void>;
}

/** A problem of the capability list of an adapter. */
export interface AdapterProblem {
  /** The line with the problem. It can be an id that is not a capability. */
  readonly capability: string;
  readonly problem: string;
}

/** The method that an adapter must have for the level `store` of a capability. */
const METHODS: Readonly<Partial<Record<CapabilityId, "run" | "observe" | "versionOf" | "keySpace" | "bucket" | "documents" | "graph" | "features" | "native">>> = {
  "filter": "run",
  "totals": "run",
  "link": "run",
  "full-join": "run",
  "sets": "run",
  "path": "run",
  "nested": "documents",
  "version": "versionOf",
  "feed": "observe",
  "key-value": "keySpace",
  "file-value": "bucket",
  "document-value": "documents",
  "graph-value": "graph",
  "feature-table": "features",
  "feature-view": "features",
  "feature-kept-view": "features",
  "feature-check": "features",
  "feature-generated": "features",
  "feature-sequence": "features",
  "feature-index": "features",
  "feature-partial-index": "features",
  "feature-partition": "features",
  "feature-trigger": "features",
  "feature-routine": "features",
  "feature-type": "features",
  "native-read": "native",
  "native-write": "native",
};

/** This function gives the problem of one line, or nothing. */
function lineProblem(adapter: StoreAdapter, id: CapabilityId): string | undefined {
  const line = adapter.capabilities[id] as CapabilityLine | undefined;
  if (line === undefined) return "the list has no line for it";
  if (!LEVELS.includes(line.level)) return `its level is not one of ${LEVELS.join(", ")}`;
  if (!EVIDENCE.includes(line.evidence)) return `its evidence is not one of ${EVIDENCE.join(", ")}`;
  if (typeof line.how !== "string" || line.how.trim() === "") return "its line has no words of how";
  if (line.level === "core" && !CORE_CAPABILITIES.includes(id)) return "the core cannot do it";
  const missing = line.level === "none" ? undefined : CAPABILITY_NEEDS[id]?.find((need) => (adapter.capabilities[need] as CapabilityLine | undefined)?.level === "none");
  if (missing !== undefined) return `it needs the capability ${missing}, and the level of ${missing} is none`;
  const method = METHODS[id];
  if (line.level === "store" && method !== undefined && adapter[method] === undefined) return `the adapter has no method ${method}`;
  return undefined;
}

/**
 * This function gives the problems of the capability list of an adapter that need no store. These are a missing line and a
 * line of a wrong form. They are also a level that the adapter or the core cannot have, and a line with no line below it.
 * The contract tests find the other problems.
 */
export function adapterProblems(adapter: StoreAdapter): AdapterProblem[] {
  const unknown = Object.keys(adapter.capabilities).filter((id) => !(CAPABILITY_IDS as readonly string[]).includes(id));
  return [
    ...CAPABILITY_IDS.flatMap((capability) => {
      const problem = lineProblem(adapter, capability);
      return problem === undefined ? [] : [{ capability, problem }];
    }),
    ...unknown.map((capability) => ({ capability, problem: "it is not a capability" })),
  ];
}
