/** The interface of a graph store: the nodes and the edges that the adapter of the entry `@procedures/datastore/graph` needs. */

import type { StoreNative } from "../contract/native.js";
import type { GraphRecord, GraphShape, GraphWalk } from "./model.js";

/** One read of the rows of a table. Without `ids`, it is each row. */
export interface GraphRead {
  readonly shape: GraphShape;
  readonly ids?: readonly string[];
}

/** One page of the rows of a table, in the order of the code points of their ids. */
export interface GraphPage {
  /** The start of each id. The default is each id. */
  readonly prefix?: string | undefined;
  /** The page starts after this id. */
  readonly after?: string | undefined;
  readonly limit: number;
}

/** One step of a commit. */
export type GraphStep =
  | { readonly type: "set"; readonly shape: GraphShape; readonly record: GraphRecord }
  | { readonly type: "delete"; readonly shape: GraphShape; readonly id: string }
  | { readonly type: "clear"; readonly shape: GraphShape }
  /** This step removes the edges of a table before its rows get a different shape. The nodes stay. */
  | { readonly type: "unlink"; readonly shape: GraphShape }
  /** This step keeps the shape of a table, so the next start of the adapter knows it. */
  | { readonly type: "shape"; readonly stored: string; readonly shape: GraphShape };

/** One path of a walk. `nodes` has one id more than `edges`. */
export interface GraphPath {
  /** The ids of the rows of the path, in the order of the steps. */
  readonly nodes: readonly string[];
  /** The edges between the rows. The edge of a `ref` column has the id of the row with the cell, and no data. */
  readonly edges: readonly GraphPathEdge[];
}

/** One edge of a path. */
export interface GraphPathEdge {
  /** The id of the row that holds the link. */
  readonly id: string;
  /** The data of the link: the other cells of the row of a join table, by stored name. */
  readonly properties: Readonly<Record<string, unknown>>;
}

/**
 * A store of nodes and edges. `sqliteGraph` makes one on SQLite, and a program can give a different one.
 *
 * Each read gives the store between two commits. It does not give a part of a commit, for example a row with old and new cells. A server
 * with the isolation level "read committed" can show such a part, so its store takes a lock or reads a snapshot.
 */
export interface GraphStore {
  /** The kind of the store, as `db.system.name` of the semantic conventions. */
  readonly system: string;
  /** This method gives the shape of each table that a commit kept, by the stored name of the table. */
  shapes(): Promise<ReadonlyMap<string, GraphShape>>;
  /** This method gives rows of a table in the order of their first write. */
  read(read: GraphRead): Promise<readonly GraphRecord[]>;
  /** This method gives a page of the rows of a table. It reads no other row of a large table. */
  page(shape: GraphShape, page: GraphPage): Promise<readonly GraphRecord[]>;
  /** This method gives the ids of the rows of a table in the order of their first write. */
  ids(shape: GraphShape): Promise<readonly string[]>;
  /**
   * This method does a commit: it gives the rows of `reads` to `plan`, and it does the steps of the plan in their order. It does all
   * of them or none. No other commit is between the reads and the steps. An error of `plan` ends the commit with no change.
   *
   * @returns For each step, `true` when it changed the store. A set is always `true`.
   * @throws DatastoreRefusal with the code `BAD_ROWS` when an edge has no node at an end after the last step
   */
  commit(reads: readonly GraphRead[], plan: (rows: readonly (readonly GraphRecord[])[]) => readonly GraphStep[]): Promise<readonly boolean[]>;
  /**
   * This method gives the paths of a walk, `limit` at most, in any order. A path can use one edge more than one time, as a
   * join of a query can.
   */
  walk(walk: GraphWalk, limit: number): Promise<readonly GraphPath[]>;
  /** The sessions for a text in the language of the store, for example Cypher. A store that cannot hold a text to reads does not have them. */
  readonly native?: StoreNative;
  /** This method ends the use of the store. A second call does nothing. */
  close(): Promise<void>;
}
