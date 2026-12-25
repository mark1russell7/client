/**
 * The entry `@procedures/datastore/graph`: an adapter that keeps the tables of a catalog as a graph. A table is a label, a
 * row is a node, and a link is an edge with its data as properties. The adapter works on a `GraphStore`.
 *
 * - `sqliteGraph` is the store of this entry. It keeps the nodes and the edges in one SQLite file, through
 *   `@mark1russell7/sqlite`. It operates in Node.js only.
 * - The core does the steps of a query, and it holds the rules of the links. The store does the commit and the feed.
 * - A graph container has its kinds of nodes and edges in the same store. The store refuses an edge with no node at an end.
 * - The method `path` follows links many steps in the store. A `query/1` document has no such step.
 * - A change of the catalog that makes or drops a link writes the rows of its table again. A rename writes no row.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { VersionConflictError, versionConflicts } from "@procedures/client/query";
import { StorageListeners } from "@procedures/collections";
import { changesOfBatch } from "../batch-changes.js";
import type { Catalog } from "../catalog/records.js";
import type { DatastoreRow, StoreAdapter, StoreChange, StoreCollection } from "../contract/adapter.js";
import { CORE_ROWS, type CapabilityLine, type CapabilityList } from "../contract/capabilities.js";
import { CORE_DEFINITIONS, CORE_INDEX, CORE_SEARCH, CORE_SETS, NO_CALL, NO_FEATURE_LINES, NO_NATIVE_LINES, ONE_NAMESPACE, TABLES_ONLY } from "../contract/definition-lines.js";
import { withFaults } from "../contract/faults.js";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { copyOf } from "../copy.js";
import { DATASTORE_ATTRIBUTES, datastoreTelemetry } from "../telemetry.js";
import { followParts, storeGraphOf } from "./container.js";
import { graphRecordOf, graphShapes, rowOf, walkOf, type GraphPathQuery, type GraphShape, type GraphShapes } from "./model.js";
import type { GraphPath, GraphStep, GraphStore } from "./store.js";

export { MAX_PATH_STEPS, type EdgeShape, type GraphEnd, type GraphHop, type GraphPathQuery, type GraphPathStep, type GraphRecord, type GraphShape, type GraphWalk, type NodeShape } from "./model.js";
export { sqliteGraph, type SqliteGraphOptions } from "./sqlite.js";
export type { GraphPage, GraphPath, GraphPathEdge, GraphRead, GraphStep, GraphStore } from "./store.js";

/** This function makes a line that a contract test shows. */
const line = (level: CapabilityLine["level"], how: string): CapabilityLine => ({ level, how, evidence: "contract" });

/** The reason of a step that the query document does not have. */
const NO_STEP = "The query document has no such step.";

/** The words of a read that the core does. */
const IN_CORE = "The core reads the rows of the nodes and edges, and evaluates the query.";

/** The capability list of the graph adapter. */
export const GRAPH_CAPABILITIES: CapabilityList = {
  "filter": line("core", IN_CORE),
  "totals": line("core", IN_CORE),
  "link": line("core", IN_CORE),
  ...CORE_SETS,
  "path": line("none", `${NO_STEP} The method path of the adapter follows links many steps in the store.`),
  "nested": line("none", NO_STEP),
  ...CORE_SEARCH,
  "commit": line("store", "One transaction of the graph store writes the nodes and the edges of a batch."),
  "version": line("store", "The version is a hash of the row, and the transaction tests it before the writes."),
  "values": line("core", "The core reads the types of the catalog before the write."),
  "unique": line("core", "The core reads the rows of the table before the write."),
  "keys": line("core", "The core follows the delete rule before the write. The store refuses an edge with no node at an end."),
  "feed": line("store", "The adapter tells each commit to its listeners."),
  "kept": line("none", "No program keeps the result of a view."),
  "index": line("none", "The datastore has no call that indexes a column. The store indexes the ends of each edge."),
  "explain": line("none", "The adapter does not explain its own work. The datastore gives the plan of a query."),
  "one-record": line("store", "One statement writes a node or an edge."),
  "one-container": line("store", "One transaction of the graph store writes the nodes or the edges of a batch."),
  "define-container": line("store", "The adapter gives the graph store the new shape: a kind of nodes for a table, and a kind of edges for a join table."),
  "define-field": line("core", "The core writes the record. A node keeps a cell of each column."),
  "define-type": line("core", "The core reads the rows, and refuses a type that does not accept a cell."),
  "define-key": line("core", "The core reads the rows of the table before the change and before each write."),
  "define-link": line("store", "The adapter gives the graph store the new kind of edges."),
  ...CORE_DEFINITIONS,
  ...CORE_INDEX,
  ...NO_CALL,
  ...ONE_NAMESPACE,
  ...TABLES_ONLY,
  ...NO_FEATURE_LINES,
  "native-read": line("store", "The graph store does the text in a session that reads: SQL on the tables of the nodes and the edges, or Cypher. The store refuses a write in it."),
  "native-write": line("store", "One transaction of the graph store does the text, after the caller confirms it."),
  "graph-value": line("store", "A kind of nodes is a label, and a relation of a kind of edges is a type of an edge. The core permits only the pairs of the relations."),
  "graph-ends": line("store", "The store refuses an edge with no node at an end, and a delete of a node with an edge. The commit reads the other edge of a node that permits one."),
  "graph-list": line("store", "The store reads a page of a kind by the ids."),
  "graph-swap": line("store", "The version is a hash of the node or the edge, and the commit tests it before the write."),
  "graph-key": line("store", "The adapter writes one entry node for the values of a key, in the commit of the node or the edge."),
  "graph-index": line("store", "The adapter writes one entry node for the values of an index, in the commit of the node or the edge."),
};

/** The options of `graphAdapter`. */
export interface GraphAdapterOptions {
  /** The catalog of the store. The adapter makes the graph follow it when it opens. */
  readonly catalog: Catalog;
  /** The graph store. The adapter closes it at its end. */
  readonly store: GraphStore;
}

/** The options of the method `path`. */
export interface GraphPathOptions {
  /** The most paths of the result. The default is `CORE_ROWS`. */
  readonly maxPaths?: number;
}

/** An adapter of a graph store. */
export interface GraphAdapter extends StoreAdapter {
  /**
   * This method gives each path that follows the links of a question, in the order of its ids. A path can go through one row more
   * than one time, as the joins of a query can. The question names a link by its id in the catalog.
   *
   * @throws RangeError when the steps of the question are not good for the catalog
   * @throws DatastoreRefusal with the code `TOO_MANY_ROWS` when the graph has more than `maxPaths` paths
   */
  path(query: GraphPathQuery, options?: GraphPathOptions): Promise<readonly GraphPath[]>;
}

/** This function gives the steps that give the rows of a table a new shape. */
function movedRows(before: GraphShape, after: GraphShape, rows: readonly DatastoreRow[]): GraphStep[] {
  // A dropped join table changes from edges to nodes, and an undo of the drop changes it back.
  const first: GraphStep = { type: before.kind === after.kind ? "unlink" : "clear", shape: before };
  return [first, ...rows.map((row): GraphStep => ({ type: "set", shape: after, record: graphRecordOf(after, row) }))];
}

/** This function makes the graph follow the shapes of a catalog, in one commit. The same shapes a second time change nothing. */
async function follow(store: GraphStore, next: GraphShapes): Promise<void> {
  const known = await store.shapes();
  const moved = [...next].flatMap(([stored, after]) => {
    const before = known.get(stored);
    return before !== undefined && JSON.stringify(before) === JSON.stringify(after) ? [] : [{ stored, before, after }];
  });
  if (moved.length === 0) return;
  await store.commit(
    // A table that the store does not know has no rows.
    moved.map(({ before, after }) => ({ shape: before ?? after })),
    (rows) => moved.flatMap(({ stored, before, after }, index): GraphStep[] => [...(before === undefined ? [] : movedRows(before, after, rows[index]!.map(rowOf))), { type: "shape", stored, shape: after }]),
  );
}

/** This function gives the reads of one table. */
function collectionOf(store: GraphStore, shape: GraphShape | undefined): StoreCollection {
  const read = async (ids?: readonly string[]): Promise<DatastoreRow[]> => (shape === undefined ? [] : (await store.read({ shape, ...(ids && { ids }) })).map(rowOf));
  const getIds = async (): Promise<string[]> => (shape === undefined ? [] : [...(await store.ids(shape))]);
  return {
    get: async (id) => (await read([id]))[0],
    getAll: () => read(),
    getBatch: async (ids) => new Map((await read(ids)).map((row) => [row.id, row])),
    getEntries: async () => (await read()).map((row): [string, DatastoreRow] => [row.id, row]),
    getIds,
    find: async (predicate) => (await read()).filter(predicate),
    has: async (id) => (await read([id])).length > 0,
    size: async () => (await getIds()).length,
  };
}

/** This function gives the order of two paths: the order of the ids of their rows, and then of their edges. */
const byIds = (a: string, b: string): number => (a < b ? -1 : Number(a > b));

/** This function opens an adapter of a graph store with the tables of a catalog. */
export async function graphAdapter({ catalog: first, store }: GraphAdapterOptions): Promise<GraphAdapter> {
  const listeners = new StorageListeners<readonly StoreChange[]>();
  const telemetry = datastoreTelemetry(store.system, isDatastoreRefusal);
  const versionOf = (row: DatastoreRow): string => canonicalHash(row);
  let catalog = first;
  let shapes = graphShapes(catalog);
  try {
    await follow(store, shapes);
    await followParts(store, shapes, catalog);
  } catch (error) {
    await store.close();
    throw error;
  }

  /** This function gives the shape of a table for a write. */
  const shapeFor = (stored: string): GraphShape => {
    const shape = shapes.get(stored);
    if (shape === undefined) throw new DatastoreRefusal("NO_TABLE", `The store has no table ${stored}`);
    return shape;
  };

  return {
    system: store.system,
    // A graph store with no session for the texts of a person takes none.
    capabilities: store.native === undefined ? { ...GRAPH_CAPABILITIES, ...NO_NATIVE_LINES } : GRAPH_CAPABILITIES,
    ...(store.native !== undefined && { native: store.native }),
    versionOf,
    collection: (stored) => collectionOf(store, shapes.get(stored)),
    write: async (batch, { origin } = {}) => {
      // A row that has no copy throws here, before the first write.
      const writes = copyOf(batch);
      const steps = writes.map((write): GraphStep => {
        const shape = shapeFor(write.collection);
        if (write.type === "set") return { type: "set", shape, record: graphRecordOf(shape, write.row) };
        return write.type === "delete" ? { type: "delete", shape, id: write.id } : { type: "clear", shape };
      });
      const expected = writes.flatMap((write) => (write.type === "clear" || write.expectedVersion === undefined ? [] : [{ shape: shapeFor(write.collection), id: write.id, version: write.expectedVersion }]));
      const done = await store.commit(
        expected.map(({ shape, id }) => ({ shape, ids: [id] })),
        (rows) => {
          const conflicts = expected.flatMap(({ id, version }, index) => {
            const found = rows[index]![0];
            return versionConflicts([[id, version]], () => (found === undefined ? { found: false } : { found: true, value: rowOf(found) }), versionOf);
          });
          if (conflicts.length > 0) throw new VersionConflictError(conflicts);
          return steps;
        },
      );
      const changes = changesOfBatch(writes, done, origin);
      if (changes.length > 0) listeners.emit(changes);
      return done;
    },
    reshape: async ({ after }) => {
      const next = graphShapes(after);
      await follow(store, next);
      await followParts(store, next, after);
      catalog = after;
      shapes = next;
    },
    observe: (listener) => listeners.add(listener),
    graph: (_container, form) => storeGraphOf(store, () => shapes, form),
    path: (query, { maxPaths = CORE_ROWS } = {}) =>
      telemetry.operation(
        "path",
        async () => {
          const walk = walkOf(catalog, shapes, query);
          const paths = await telemetry.store("path", () => withFaults("read", () => store.walk(walk, maxPaths + 1)));
          if (paths.length > maxPaths) throw new DatastoreRefusal("TOO_MANY_ROWS", `The graph has more than ${maxPaths} paths for the question`, { capability: "path" });
          const keys = new Map(paths.map((path) => [path, JSON.stringify([path.nodes, path.edges.map(({ id }) => id)])]));
          return [...paths].sort((a, b) => byIds(keys.get(a)!, keys.get(b)!));
        },
        (paths) => ({ outcome: "ok", spanAttributes: { [DATASTORE_ATTRIBUTES.rows]: paths.length } }),
      ),
    close: async () => {
      listeners.clear();
      await store.close();
    },
  };
}
