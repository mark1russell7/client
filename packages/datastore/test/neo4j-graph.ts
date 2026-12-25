/**
 * A graph store on Neo4j, for the contract tests in CI only. The package does not ship it, and it needs no driver: it calls the
 * transactional HTTP API of the server.
 *
 * - Each store has a namespace. It is the first part of each label and of each type of an edge, so many stores use one server.
 * - A cell with a text, a boolean or a number is a property. The other cells are together in the property `_json`.
 * - An edge can come before its node in a batch. Then the store makes the node with the label `missing`. A commit with a missing
 *   node at an end of an edge is refused.
 * - A text of a person is one statement of Cypher, with the values as `$v1`, `$v2` and so on. The header `access-mode` holds its transaction to reads.
 * - A read of the server takes no lock, and the server shows the parts of a commit one by one. So a read can give a row with old and
 *   new cells. Each read of this store first takes the lock of the commits, in the same transaction.
 */

import type { NativeRow, NativeValue, StoreNativeAnswer } from "../src/contract/native.js";
import { DatastoreRefusal, refusedWrite } from "../src/contract/refusal.js";
import type { GraphHop, GraphPage, GraphPath, GraphRead, GraphRecord, GraphShape, GraphStep, GraphStore, GraphWalk } from "../src/graph/index.js";
import { edgeTypesOf } from "../src/graph/model.js";

/** The options of `neo4jGraph`. */
export interface Neo4jGraphOptions {
  /** The address of the HTTP API of the server, for example `http://localhost:7474`. */
  readonly url: string;
  readonly namespace: string;
  /** The name of the database. The default is `neo4j`, the one database of the Community Edition. */
  readonly database?: string;
  /** The fetch of the calls. The default is the `fetch` of the program. */
  readonly fetch?: typeof fetch;
}

/** One statement of Cypher with its parameters. */
interface Statement {
  readonly statement: string;
  readonly parameters?: Readonly<Record<string, unknown>>;
}

type Row = readonly unknown[];

/** The answer of the HTTP API. An error has the status 200 too. */
interface Answer {
  readonly results: readonly { readonly data: readonly { readonly row: Row }[] }[];
  readonly errors: readonly { readonly code: string; readonly message: string }[];
  readonly commit?: string;
}

/** The codes of the server for a write in a transaction that reads. */
const READ_ONLY_CODES = new Set(["Neo.ClientError.Statement.AccessMode", "Neo.ClientError.Security.Forbidden"]);

/** The counts of a statement that are writes of a node, an edge or a property. */
const WRITTEN = ["nodes_created", "nodes_deleted", "relationships_created", "relationship_deleted", "properties_set"] as const;

type Properties = Readonly<Record<string, unknown>>;

/** The largest number of steps of one commit. The place of a row is the number of its commit, and then of its step. */
const STEPS = 1_000_000;

/** This function gives a name in Cypher. */
const quoted = (name: string): string => `\`${name.replaceAll("`", "``")}\``;

/** This function tells if a cell can be a property that comes back with no change. */
const isNative = (name: string, value: unknown): boolean =>
  !name.startsWith("_") && (typeof value === "string" || typeof value === "boolean" || (typeof value === "number" && (Number.isSafeInteger(value) || !Number.isInteger(value))));

/** This function gives the properties of a node or an edge of the server. */
function toServer(id: string, properties: Properties): Properties {
  const cells = Object.entries(properties);
  const others = cells.filter(([name, value]) => !isNative(name, value));
  return { ...Object.fromEntries(cells.filter(([name, value]) => isNative(name, value))), _id: id, _json: JSON.stringify(Object.fromEntries(others)) };
}

/** This function gives the cells of a node or an edge of the server. */
function fromServer({ _id, _json, _seq, ...cells }: Properties): Properties {
  return { ...cells, ...(JSON.parse(_json as string) as Properties) };
}

/** This function gives each way from the start of a walk to an end that the question accepts. */
function waysOf({ hops, accept }: GraphWalk): GraphHop[][] {
  const ways: GraphHop[][] = [];
  const go = (state: number, way: GraphHop[]): void => {
    if (accept.includes(state)) ways.push(way);
    for (const hop of hops) if (hop.state === state) go(hop.next, [...way, hop]);
  };
  go(0, []);
  return ways;
}

/** This function makes a graph store on a Neo4j server. */
export async function neo4jGraph({ url, namespace, database = "neo4j", fetch: send = fetch }: Neo4jGraphOptions): Promise<GraphStore> {
  const api = `${url.replace(/\/$/, "")}/db/${database}/tx`;
  const name = (text: string): string => quoted(`${namespace}:${text}`);
  const typesOf = (shape: GraphShape): string[] => edgeTypesOf(shape).map((type) => `${namespace}:${type}`);
  const [LOCK, SHAPE, MISSING] = [name("lock"), name("shape"), name("missing")];
  let isClosed = false;

  /** This function does one call of the HTTP API, and gives the rows of each statement. */
  const call = async (path: string, statements: readonly Statement[], method = "POST"): Promise<{ readonly rows: Row[][]; readonly commit?: string }> => {
    if (isClosed) throw new Error("The graph store is closed");
    const response = await send(`${api}${path}`, { method, headers: { "accept": "application/json", "content-type": "application/json" }, ...(method === "POST" && { body: JSON.stringify({ statements }) }) });
    if (!response.ok) throw new Error(`The graph server gives the status ${response.status}`);
    const { results, errors, commit } = (await response.json()) as Answer;
    if (errors[0] !== undefined) throw new Error(`The graph server gives the error ${errors[0].code}: ${errors[0].message}`);
    return { rows: results.map(({ data }) => data.map(({ row }) => row)), ...(commit !== undefined && { commit }) };
  };
  /** This function gives the session of a text. The server holds its transaction to the access mode, and refuses a write in a transaction of reads. */
  const session = (mode: "READ" | "WRITE") => async (text: string, values: readonly NativeValue[], most: number): Promise<StoreNativeAnswer> => {
    if (isClosed) throw new Error("The graph store is closed");
    const statement = { statement: text, parameters: Object.fromEntries(values.map((value, index) => [`v${index + 1}`, value])), includeStats: true };
    const response = await send(`${api}/commit`, { method: "POST", headers: { "accept": "application/json", "content-type": "application/json", "access-mode": mode }, body: JSON.stringify({ statements: [statement] }) });
    if (!response.ok) throw new Error(`The graph server gives the status ${response.status}`);
    const { results, errors } = (await response.json()) as { readonly results: readonly { readonly columns: readonly string[]; readonly data: readonly { readonly row: Row }[]; readonly stats: Readonly<Record<string, number>> }[]; readonly errors: Answer["errors"] };
    const [error] = errors;
    if (error !== undefined) throw mode === "READ" && READ_ONLY_CODES.has(error.code) ? refusedWrite() : Object.assign(new Error(error.message), { code: error.code });
    const { columns, data, stats } = results[0]!;
    const rows = data.slice(0, most).map(({ row }): NativeRow => Object.fromEntries(columns.map((column, index) => [column, row[index]])));
    return { rows, changes: WRITTEN.reduce((sum, name) => sum + (stats[name] ?? 0), 0) };
  };
  /**
   * This statement takes the lock that each commit takes, and the server keeps it to the end of the transaction. It changes no property
   * that a commit reads: `SET l.commits = l.commits` can put an old number back.
   */
  const lock: Statement = { statement: `MATCH (l:${LOCK}) SET l.reads = true REMOVE l.reads` };
  /** This function does reads between two commits, in one transaction, and gives the rows of each one. */
  const askAll = async (statements: readonly Statement[]): Promise<Row[][]> => (await call("/commit", [lock, ...statements])).rows.slice(1);
  const ask = async (statement: Statement): Promise<Row[]> => (await askAll([statement]))[0]!;

  /** This function gives the read of the rows of a table: some of them, a page of them, or each one. */
  const readOf = ({ shape, ids, page }: GraphRead & { readonly page?: GraphPage }): Statement => {
    const parts = (item: string) => ({
      where: ids ? `WHERE ${item}._id IN $ids` : page ? `WHERE ${item}._id STARTS WITH $prefix AND ${item}._id > $after` : "",
      end: page ? `ORDER BY ${item}._id LIMIT ${page.limit}` : `ORDER BY ${item}._seq`,
    });
    const some = { ids, prefix: page?.prefix ?? "", after: page?.after ?? "" };
    if (shape.kind === "edge") {
      const { where, end } = parts("e");
      return { statement: `MATCH (a)-[e:${name(shape.type)}]->(b) ${where} RETURN properties(e), a._id, b._id ${end}`, parameters: some };
    }
    const { where, end } = parts("n");
    return {
      statement: `MATCH (n:${name(shape.label)}) ${where}
OPTIONAL MATCH (n)-[e]->(m) WHERE type(e) IN $types
WITH n, collect(CASE WHEN e IS NULL THEN null ELSE [type(e), m._id] END) AS ends
RETURN properties(n), ends ${end}`,
      parameters: { ...some, types: typesOf(shape) },
    };
  };

  const recordsOf = ({ shape }: GraphRead, rows: readonly Row[]): GraphRecord[] =>
    rows.map(([cells, first, second]) => {
      const properties = cells as Properties;
      const base = { id: properties["_id"] as string, properties: fromServer(properties) };
      if (shape.kind === "edge") return { ...base, ends: { [shape.from.column]: first as string, [shape.to.column]: second as string } };
      const ends = new Map(first as [string, string][]);
      return { ...base, ends: Object.fromEntries(shape.refs.flatMap(({ column, type }) => (ends.has(`${namespace}:${type}`) ? [[column, ends.get(`${namespace}:${type}`)!]] : []))) };
    });

  /** This function gives the statements of one step. The first row of the last statement has the count of the changes. */
  const statementsOf = (step: GraphStep, seq: number): Statement[] => {
    const { shape } = step;
    switch (step.type) {
      case "set": {
        const { id, ends, properties } = step.record;
        const cells = toServer(id, properties);
        if (shape.kind === "edge") {
          return [{
            statement: `OPTIONAL MATCH ()-[old:${name(shape.type)} {_id: $id}]->()
WITH old, old._seq AS place
DELETE old
WITH place
MERGE (a:${name(shape.from.label)} {_id: $from}) ON CREATE SET a:${MISSING}
MERGE (b:${name(shape.to.label)} {_id: $to}) ON CREATE SET b:${MISSING}
CREATE (a)-[e:${name(shape.type)}]->(b)
SET e = $cells
SET e._seq = coalesce(place, $seq)
RETURN 1`,
            parameters: { id, from: ends[shape.from.column], to: ends[shape.to.column], cells, seq },
          }];
        }
        const label = name(shape.label);
        return [
          { statement: `MATCH (n:${label} {_id: $id})-[e]->() WHERE type(e) IN $types DELETE e`, parameters: { id, types: typesOf(shape) } },
          {
            statement: `MERGE (n:${label} {_id: $id})
WITH n, CASE WHEN n:${MISSING} THEN null ELSE n._seq END AS place
SET n = $cells
SET n._seq = coalesce(place, $seq)
REMOVE n:${MISSING}`,
            parameters: { id, cells, seq },
          },
          ...shape.refs.flatMap(({ column, label: far, type }): Statement[] => (ends[column] === undefined ? [] : [{
            statement: `MATCH (n:${label} {_id: $id})
MERGE (m:${name(far)} {_id: $end}) ON CREATE SET m:${MISSING}
CREATE (n)-[:${name(type)} {_id: $id, _json: '{}'}]->(m)`,
            parameters: { id, end: ends[column] },
          }])),
          { statement: "RETURN 1" },
        ];
      }
      case "delete":
      case "clear": {
        const id = step.type === "delete" ? step.id : null;
        if (shape.kind === "edge") return [{ statement: `MATCH ()-[e:${name(shape.type)}]->() WHERE $id IS NULL OR e._id = $id DELETE e RETURN count(*)`, parameters: { id } }];
        return [{
          statement: `MATCH (n:${name(shape.label)}) WHERE ($id IS NULL OR n._id = $id) AND NOT n:${MISSING}
OPTIONAL MATCH (n)-[e]->() WHERE type(e) IN $types
DELETE e
WITH DISTINCT n
SET n = {_id: n._id}
SET n:${MISSING}
RETURN count(n)`,
          parameters: { id, types: typesOf(shape) },
        }];
      }
      case "unlink":
        return [{ statement: "MATCH ()-[e]->() WHERE type(e) IN $types DELETE e RETURN count(*)", parameters: { types: typesOf(shape) } }];
      case "shape":
        return [{ statement: `MERGE (s:${SHAPE} {stored: $stored}) SET s.shape = $shape RETURN 1`, parameters: { stored: step.stored, shape: JSON.stringify(shape) } }];
    }
  };

  await call("/commit", [{ statement: `MERGE (l:${LOCK}) ON CREATE SET l.commits = 0` }]);
  return {
    system: "neo4j",
    native: { read: session("READ"), write: session("WRITE") },
    shapes: async () => new Map((await ask({ statement: `MATCH (s:${SHAPE}) RETURN s.stored, s.shape` })).map(([stored, shape]) => [stored as string, JSON.parse(shape as string) as GraphShape])),
    read: async (read) => recordsOf(read, await ask(readOf(read))),
    page: async (shape, page) => recordsOf({ shape }, await ask(readOf({ shape, page }))),
    ids: async (shape) => {
      const statement = shape.kind === "edge" ? `MATCH ()-[e:${name(shape.type)}]->() RETURN e._id ORDER BY e._seq` : `MATCH (n:${name(shape.label)}) RETURN n._id ORDER BY n._seq`;
      return (await ask({ statement })).map(([id]) => id as string);
    },
    commit: async (reads, plan) => {
      // The write to the lock node comes first, so a second commit waits until this one ends.
      const begun = await call("", [{ statement: `MATCH (l:${LOCK}) SET l.commits = l.commits + 1 RETURN l.commits` }]);
      const transaction = /\/tx(\/[^/]+)\/commit$/.exec(begun.commit!)![1]!;
      try {
        const place = (begun.rows[0]![0]![0] as number) * STEPS;
        const found = await call(transaction, reads.map(readOf));
        const steps = plan(reads.map((read, index) => recordsOf(read, found.rows[index]!)));
        const texts = steps.map((step, index) => statementsOf(step, place + index));
        const { rows } = await call(transaction, [
          ...texts.flat(),
          { statement: `MATCH (n:${MISSING}) WHERE NOT (n)--() DELETE n` },
          { statement: `MATCH (n:${MISSING}) RETURN count(n)` },
        ]);
        if (rows.at(-1)![0]![0] !== 0) throw new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: an edge has no node at an end");
        await call(`${transaction}/commit`, []);
        let last = -1;
        return texts.map((some) => {
          last += some.length;
          return (rows[last]![0]![0] as number) > 0;
        });
      } catch (error) {
        // The server ends a transaction itself after an error of a statement. Then this call has no work, and its error tells nothing new.
        await call(transaction, [], "DELETE").catch(() => undefined);
        throw error;
      }
    },
    walk: async (walk, limit) => {
      // One MATCH for each hop: in one MATCH, a path cannot use an edge two times.
      const statements = waysOf(walk).map((way): Statement => {
        const matches = way.map(({ type, forward, label }, index) => `MATCH (n${index})${forward ? "-" : "<-"}[e${index}:${name(type)}]${forward ? "->" : "-"}(n${index + 1}:${name(label)})`);
        const nodes = [0, ...way.map((_hop, index) => index + 1)].map((index) => `n${index}._id`);
        return {
          statement: `MATCH (n0:${name(walk.label)}) ${walk.from ? "WHERE n0._id IN $from" : ""}\n${matches.join("\n")}\nRETURN [${nodes.join(", ")}], [${way.map((_hop, index) => `properties(e${index})`).join(", ")}] LIMIT ${limit}`,
          parameters: { from: walk.from },
        };
      });
      return (await askAll(statements)).flat().slice(0, limit).map(([nodes, edges]): GraphPath => ({ nodes: nodes as string[], edges: (edges as Properties[]).map((edge) => ({ id: edge["_id"] as string, properties: fromServer(edge) })) }));
    },
    close: async () => {
      isClosed = true;
    },
  };
}

/** This function removes each node and each edge of the namespaces that start with a text. */
export async function clearNeo4j(url: string, prefix: string): Promise<void> {
  const response = await fetch(`${url.replace(/\/$/, "")}/db/neo4j/tx/commit`, {
    method: "POST",
    headers: { "accept": "application/json", "content-type": "application/json" },
    body: JSON.stringify({ statements: [{ statement: "MATCH (n) WHERE any(label IN labels(n) WHERE label STARTS WITH $prefix) DETACH DELETE n", parameters: { prefix } }] }),
  });
  const { errors } = (await response.json()) as Answer;
  if (errors.length > 0) throw new Error(`The graph server did not remove the rows of the tests: ${errors[0]!.message}`);
}
