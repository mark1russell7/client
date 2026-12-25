/**
 * A graph store on SQLite. One table has the nodes, and one table has the edges. A recursive `WITH` follows a path.
 *
 * Each end of an edge is a foreign key to a node. SQLite checks it at the commit, so a batch can write an edge before its nodes.
 */

import { openDatabase, transaction, type OpenOptions } from "@mark1russell7/sqlite";
import { migrate, type Migration } from "@mark1russell7/sqlite/portable";
import { sqliteSessions } from "../sql/native/sqlite.js";
import { refusalOf } from "../sqlite/refusals.js";
import { edgeTypesOf, type GraphRecord, type GraphShape, type NodeShape } from "./model.js";
import type { GraphPage, GraphPath, GraphRead, GraphStep, GraphStore } from "./store.js";

/** The options of `sqliteGraph`. */
export interface SqliteGraphOptions {
  /** The path of the file. The default is `:memory:`, a database with no file. */
  readonly path?: string;
  /** The options of `openDatabase`. The option `trace` gives a span to each statement. No text of a statement has a stored name. */
  readonly open?: OpenOptions;
}

/** The steps of the schema of the file. The names have a prefix, so the file can have other tables too. */
const MIGRATIONS: readonly Migration[] = [
  (db) => {
    db.exec(`
CREATE TABLE graph_shapes (stored TEXT PRIMARY KEY NOT NULL, shape TEXT NOT NULL) STRICT;
CREATE TABLE graph_nodes (seq INTEGER PRIMARY KEY, label TEXT NOT NULL, id TEXT NOT NULL, properties TEXT NOT NULL, UNIQUE (label, id)) STRICT;
CREATE TABLE graph_edges (
  seq INTEGER PRIMARY KEY, type TEXT NOT NULL, id TEXT NOT NULL,
  from_label TEXT NOT NULL, from_id TEXT NOT NULL, to_label TEXT NOT NULL, to_id TEXT NOT NULL,
  properties TEXT NOT NULL,
  UNIQUE (type, id),
  FOREIGN KEY (from_label, from_id) REFERENCES graph_nodes (label, id) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (to_label, to_id) REFERENCES graph_nodes (label, id) DEFERRABLE INITIALLY DEFERRED
) STRICT;
CREATE INDEX graph_edges_from ON graph_edges (from_label, from_id, type);
CREATE INDEX graph_edges_to ON graph_edges (to_label, to_id, type);`);
  },
];

/** The texts of the edges of a node: an object with the id at the end of each edge, by its type. */
const NODES = `SELECT id, properties, (SELECT json_group_object(type, to_id) FROM graph_edges AS e WHERE e.type IN (SELECT value FROM json_each(?1)) AND e.id = n.id) AS ends FROM graph_nodes AS n WHERE label = ?2`;
const EDGES = "SELECT id, properties, from_id, to_id FROM graph_edges WHERE type = ?1";
/** The end of a read of some ids. `n` is the number of its first parameter. */
const onlySql = (n: number): string => `AND id IN (SELECT value FROM json_each(?${n})) ORDER BY seq`;
/** The end of a read of a page. The largest code point after a prefix is the end of the ids with the prefix. Unicode gives this code point no character. */
const pageSql = (n: number): string => `AND id >= ?${n} AND id < ?${n} || char(1114111) AND id > ?${n + 1} ORDER BY id LIMIT ?${n + 2}`;

const SET_NODE = "INSERT INTO graph_nodes (label, id, properties) VALUES (?, ?, ?) ON CONFLICT (label, id) DO UPDATE SET properties = excluded.properties";
const SET_EDGE = `INSERT INTO graph_edges (type, id, from_label, from_id, to_label, to_id, properties) VALUES (?, ?, ?, ?, ?, ?, ?)
ON CONFLICT (type, id) DO UPDATE SET from_label = excluded.from_label, from_id = excluded.from_id, to_label = excluded.to_label, to_id = excluded.to_id, properties = excluded.properties`;

/** This function gives the part of a walk that follows the edges of one direction. `CROSS JOIN` keeps the order of the tables. */
const hopSql = (forward: 0 | 1, near: "from" | "to", far: "from" | "to"): string => `
  SELECT h.next, h.label, e.${far}_id, json_insert(w.nodes, '$[#]', e.${far}_id), json_insert(w.edges, '$[#]', json_object('id', e.id, 'properties', json(e.properties)))
  FROM walk AS w CROSS JOIN hops AS h CROSS JOIN graph_edges AS e
  WHERE h.state = w.state AND h.forward = ${forward} AND e.type = h.type AND e.${near}_label = w.label AND e.${near}_id = w.id AND e.${far}_label = h.label`;

/** This function gives the text of a walk. The database evaluates each path one time, and it stops at the limit. */
const walkSql = (only: boolean): string => `
WITH RECURSIVE hops (state, next, type, forward, label) AS MATERIALIZED (
  SELECT value ->> 'state', value ->> 'next', value ->> 'type', value ->> 'forward', value ->> 'label' FROM json_each(?1)
), walk (state, label, id, nodes, edges) AS (
  SELECT 0, label, id, json_array(id), json_array() FROM graph_nodes WHERE label = ?2 ${only ? "AND id IN (SELECT value FROM json_each(?5))" : ""}
  UNION ALL ${hopSql(1, "from", "to")}
  UNION ALL ${hopSql(0, "to", "from")}
)
SELECT nodes, edges FROM walk WHERE state IN (SELECT value FROM json_each(?3)) LIMIT ?4`;

/** This function makes a graph store on a SQLite file. It makes the tables of the file, and it operates in Node.js only. */
export function sqliteGraph({ path = ":memory:", open = {} }: SqliteGraphOptions = {}): GraphStore {
  const db = openDatabase(path, open);
  const statements = new Map<string, ReturnType<typeof db.prepare>>();
  let isClosed = false;
  try {
    migrate(db, MIGRATIONS, { part: "datastore-graph", name: "the graph of the datastore" });
  } catch (error) {
    db.close();
    throw error;
  }

  /** This function gives a prepared statement. Each text is constant, so the count of the statements has a limit. */
  const sql = (text: string): ReturnType<typeof db.prepare> => {
    const statement = statements.get(text) ?? db.prepare(text);
    statements.set(text, statement);
    return statement;
  };
  const changes = (text: string, ...values: string[]): boolean => Number(sql(text).run(...values).changes) > 0;

  /** This function gives the rows of a table. `endSql` gives the end of the text for the number of its first parameter. */
  const rowsNow = (shape: GraphShape, endSql: (n: number) => string, values: readonly (string | number)[]): GraphRecord[] => {
    if (shape.kind === "edge") {
      const rows = sql(`${EDGES} ${endSql(2)}`).all(shape.type, ...values) as unknown as { id: string; properties: string; from_id: string; to_id: string }[];
      return rows.map(({ id, properties, from_id, to_id }) => ({ id, properties: JSON.parse(properties) as object, ends: { [shape.from.column]: from_id, [shape.to.column]: to_id } }) as GraphRecord);
    }
    const rows = sql(`${NODES} ${endSql(3)}`).all(JSON.stringify(edgeTypesOf(shape)), shape.label, ...values) as unknown as { id: string; properties: string; ends: string }[];
    return rows.map(({ id, properties, ends: text }) => {
      const ends = JSON.parse(text) as Record<string, string>;
      return { id, properties: JSON.parse(properties) as Record<string, unknown>, ends: Object.fromEntries(shape.refs.flatMap(({ column, type }) => (ends[type] === undefined ? [] : [[column, ends[type]]]))) };
    });
  };

  const readNow = ({ shape, ids }: GraphRead): GraphRecord[] => (ids === undefined ? rowsNow(shape, () => "ORDER BY seq", []) : rowsNow(shape, onlySql, [JSON.stringify(ids)]));

  const unlink = (shape: GraphShape): boolean => changes("DELETE FROM graph_edges WHERE type IN (SELECT value FROM json_each(?))", JSON.stringify(edgeTypesOf(shape)));

  const setNode = (shape: NodeShape, { id, properties, ends }: GraphRecord): void => {
    sql(SET_NODE).run(shape.label, id, JSON.stringify(properties));
    for (const { column, label, type } of shape.refs) {
      const end = ends[column];
      if (end === undefined) sql("DELETE FROM graph_edges WHERE type = ? AND id = ?").run(type, id);
      else sql(SET_EDGE).run(type, id, shape.label, id, label, end, "{}");
    }
  };

  const doStep = (step: GraphStep): boolean => {
    const { shape } = step;
    switch (step.type) {
      case "set": {
        const { id, properties, ends } = step.record;
        if (shape.kind === "node") setNode(shape, step.record);
        else sql(SET_EDGE).run(shape.type, id, shape.from.label, ends[shape.from.column]!, shape.to.label, ends[shape.to.column]!, JSON.stringify(properties));
        return true;
      }
      case "delete": {
        const hadEdges = changes("DELETE FROM graph_edges WHERE type IN (SELECT value FROM json_each(?)) AND id = ?", JSON.stringify(edgeTypesOf(shape)), step.id);
        return shape.kind === "edge" ? hadEdges : changes("DELETE FROM graph_nodes WHERE label = ? AND id = ?", shape.label, step.id);
      }
      case "clear": {
        const hadEdges = unlink(shape);
        return shape.kind === "edge" ? hadEdges : changes("DELETE FROM graph_nodes WHERE label = ?", shape.label);
      }
      case "unlink":
        return unlink(shape);
      case "shape":
        return changes("INSERT INTO graph_shapes (stored, shape) VALUES (?, ?) ON CONFLICT (stored) DO UPDATE SET shape = excluded.shape", step.stored, JSON.stringify(shape));
    }
  };

  const sessions = sqliteSessions(db, (work) => transaction(db, work));

  return {
    system: "sqlite",
    ...(sessions !== undefined && {
      native: {
        read: sessions.read,
        write: (...call) =>
          sessions.write(...call).catch((error: unknown) => {
            throw refusalOf(error);
          }),
      },
    }),
    shapes: async () => new Map((sql("SELECT stored, shape FROM graph_shapes").all() as { stored: string; shape: string }[]).map(({ stored, shape }) => [stored, JSON.parse(shape) as GraphShape])),
    read: async (read) => readNow(read),
    page: async (shape, { prefix = "", after = "", limit }: GraphPage) => rowsNow(shape, pageSql, [prefix, after, limit]),
    ids: async (shape) => {
      const rows = shape.kind === "edge" ? sql("SELECT id FROM graph_edges WHERE type = ? ORDER BY seq").all(shape.type) : sql("SELECT id FROM graph_nodes WHERE label = ? ORDER BY seq").all(shape.label);
      return (rows as { id: string }[]).map(({ id }) => id);
    },
    commit: async (reads, plan) => {
      try {
        return transaction(db, () => plan(reads.map(readNow)).map(doStep));
      } catch (error) {
        throw refusalOf(error);
      }
    },
    walk: async ({ label, from, hops, accept }, limit) => {
      const texts = JSON.stringify(hops.map((hop) => ({ ...hop, forward: Number(hop.forward) })));
      const only = from === undefined ? [] : [JSON.stringify(from)];
      const rows = sql(walkSql(from !== undefined)).all(texts, label, JSON.stringify(accept), limit, ...only) as { nodes: string; edges: string }[];
      return rows.map(({ nodes, edges }) => ({ nodes: JSON.parse(nodes), edges: JSON.parse(edges) }) as GraphPath);
    },
    close: async () => {
      if (isClosed) return;
      isClosed = true;
      statements.clear();
      db.close();
    },
  };
}
