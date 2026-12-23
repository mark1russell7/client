/**
 * The graph of a catalog, as data. This module has no store.
 *
 * - A table is a label, and each row is a node with its cells as properties.
 * - A live `ref` column is a type of an edge. The edge goes from the row to the row that the cell names.
 * - A join table is a type of an edge too. Each row is one edge from the left row to the right row. The other cells
 *   of the row are the properties of the edge. Thus the edge has the data of the link.
 * - A kind of nodes of a graph container is a label too. Each relation of a kind of edges is a type of an edge.
 * - A dropped relation keeps its edges as nodes, so they hold no node of a live kind.
 * - A dropped column is a property. A dropped table is a label with no edges, so it does not hold a row of a live table.
 */

import { isLive, type Catalog, type LinkRecord } from "../catalog/records.js";
import { CATALOG_OF_CATALOG } from "../catalog/self.js";
import { recordsIn } from "../catalog/shapes.js";
import type { DatastoreRow } from "../contract/adapter.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { schemaOf, type TableView } from "../contract/schema.js";
import { graphRelations, pairOf } from "./form.js";

/** One end of the edges of a table: the stored name of the `ref` column, and the label of the nodes that it names. */
export interface GraphEnd {
  readonly column: string;
  readonly label: string;
}

/** The nodes of a table. Each `ref` column gives one type of an edge from the node. */
export interface NodeShape {
  readonly kind: "node";
  /** The stored name of the table. It is the label. */
  readonly label: string;
  readonly refs: readonly (GraphEnd & { readonly type: string })[];
}

/** The edges of a join table. */
export interface EdgeShape {
  readonly kind: "edge";
  readonly type: string;
  readonly from: GraphEnd;
  readonly to: GraphEnd;
}

/** The place of the rows of one table in a graph. */
export type GraphShape = NodeShape | EdgeShape;

/** The shapes of the tables of a catalog, by the stored name of each table. */
export type GraphShapes = ReadonlyMap<string, GraphShape>;

/** One row in a graph: the properties of its node or edge, and the id at each end that has a value. */
export interface GraphRecord {
  readonly id: string;
  readonly properties: Readonly<Record<string, unknown>>;
  readonly ends: Readonly<Record<string, string>>;
}

/** This function gives the type of an edge. The type has the stored name of the table, and of the column for a `ref` column. */
const typeOf = (...names: readonly string[]): string => JSON.stringify(names);

/** This function gives the shape of one live table. */
function shapeOf(view: TableView, tables: ReadonlyMap<string, TableView>): GraphShape {
  const { stored, kind } = view.record;
  const ends = view.refs.map(({ column, target }) => ({ side: column.side, column: column.stored, label: tables.get(target)!.record.stored }));
  if (kind !== "join") return { kind: "node", label: stored, refs: ends.map(({ column, label }) => ({ column, label, type: typeOf(stored, column) })) };
  // The rule C7 gives each live join table one required `ref` column for each side.
  const end = (which: "left" | "right"): GraphEnd => {
    const { column, label } = ends.find(({ side }) => side === which)!;
    return { column, label };
  };
  return { kind: "edge", type: typeOf(stored), from: end("left"), to: end("right") };
}

/** The names of the two ends of an edge of a graph container. No field of the first level starts with `_`. */
export const EDGE_ENDS = { from: "_from", to: "_to" } as const;

/** This function gives the label of a kind of nodes of a graph container. The label has the id, so a rename changes nothing. */
export const nodeKey = (kind: string): string => JSON.stringify(["graph", kind]);

/** This function gives the type of the edges of a relation of a graph container. */
export const edgeKey = (relation: string): string => JSON.stringify(["graph", relation]);

/** This function adds the shapes of the kinds and the relations of the graph containers. */
function addGraphs(shapes: Map<string, GraphShape>, catalog: Catalog): void {
  for (const { id, kind } of recordsIn(catalog, "fields")) if (kind === "node") shapes.set(nodeKey(id), { kind: "node", label: nodeKey(id), refs: [] });
  for (const relation of graphRelations(catalog)) {
    const { id, from, to } = pairOf(relation);
    const type = edgeKey(id);
    shapes.set(type, isLive(relation) ? { kind: "edge", type, from: { column: EDGE_ENDS.from, label: nodeKey(from) }, to: { column: EDGE_ENDS.to, label: nodeKey(to) } } : { kind: "node", label: type, refs: [] });
  }
}

/** This function gives the shapes of a good catalog, with the tables of the catalog of the catalog. */
export function graphShapes(catalog: Catalog): GraphShapes {
  const shapes = new Map<string, GraphShape>();
  for (const one of [CATALOG_OF_CATALOG, catalog]) {
    const { byId } = schemaOf(one);
    for (const { stored, dropped, kind } of one.tables) if (dropped && kind !== "view") shapes.set(stored, { kind: "node", label: stored, refs: [] });
    for (const view of byId.values()) shapes.set(view.record.stored, shapeOf(view, byId));
  }
  addGraphs(shapes, catalog);
  return shapes;
}

/** This function gives the types of the edges of a table. */
export const edgeTypesOf = (shape: GraphShape): string[] => (shape.kind === "edge" ? [shape.type] : shape.refs.map(({ type }) => type));

/** This function gives the ends of the edges of a row of a table. */
export const endsOf = (shape: GraphShape): readonly GraphEnd[] => (shape.kind === "edge" ? [shape.from, shape.to] : shape.refs);

/**
 * This function gives a row in the form of a graph.
 *
 * @throws DatastoreRefusal with the code `BAD_ROWS` when a cell of a `ref` column has no id, or an edge has no end
 */
export function graphRecordOf(shape: GraphShape, { id, values }: DatastoreRow): GraphRecord {
  const properties: Record<string, unknown> = { ...values };
  const ends: Record<string, string> = {};
  for (const { column } of endsOf(shape)) {
    const cell = properties[column];
    delete properties[column];
    if (typeof cell === "string") ends[column] = cell;
    else if (shape.kind === "edge" || (cell !== undefined && cell !== null)) throw new DatastoreRefusal("BAD_ROWS", "A row breaks a rule of the catalog: a cell of a link has no id of a row");
  }
  return { id, properties, ends };
}

/** This function gives the row of a record of a graph. */
export const rowOf = ({ id, properties, ends }: GraphRecord): DatastoreRow => ({ id, values: { ...properties, ...ends } });

/** The most steps of one path. */
export const MAX_PATH_STEPS = 64;

/** One step of a path: a link and the side that the step goes to. */
export interface GraphPathStep {
  /** The id of a live link. */
  readonly link: string;
  /** The side of the link where the step ends. */
  readonly toward: "left" | "right";
  /** The least number of times that the path follows the link. The default is 1. */
  readonly min?: number;
  /** The largest number of times that the path follows the link. The default is `min`. */
  readonly max?: number;
}

/** A question for the paths of a graph. */
export interface GraphPathQuery {
  /** The ids of the rows where a path starts. Without them, a path starts at each row of the table of the first step. */
  readonly from?: readonly string[];
  /** The steps in their order. The table where a step ends is the table where the next step starts. */
  readonly steps: readonly GraphPathStep[];
}

/** One way along an edge, from a state of a walk to its next state. */
export interface GraphHop {
  readonly state: number;
  readonly next: number;
  readonly type: string;
  /** `true` when the walk goes from the start of the edge to its end, and `false` when it goes back. */
  readonly forward: boolean;
  /** The label of the node after the hop. */
  readonly label: string;
}

/** The work of a store for a question. A walk starts in state 0 at a node of `label`, and each state of `accept` ends a path. */
export interface GraphWalk {
  readonly label: string;
  readonly from?: readonly string[];
  readonly hops: readonly GraphHop[];
  readonly accept: readonly number[];
}

/** This function gives the table where a step starts, the label where it ends, and its edge. */
function wayOf(shapes: GraphShapes, catalog: Catalog, link: LinkRecord, toward: "left" | "right"): { readonly start: string; readonly end: string; readonly type: string; readonly forward: boolean } {
  const { byId } = schemaOf(catalog);
  const nameOf = (side: "left" | "right"): string => byId.get(link[side].table)!.record.stored;
  // The rules C5 and C7 put the `ref` column of a link to one row in the right table, and it names a row of the left table.
  const ref = catalog.columns.find((column) => isLive(column) && column.link === link.id)!;
  const shape = shapes.get(byId.get(ref.table)!.record.stored)!;
  const type = shape.kind === "edge" ? shape.type : shape.refs.find(({ column }) => column === ref.stored)!.type;
  const forward = shape.kind === "edge" ? toward === "right" : toward === "left";
  return { start: nameOf(toward === "left" ? "right" : "left"), end: nameOf(toward), type, forward };
}

/**
 * This function gives the walk of a question.
 *
 * @throws RangeError when a step has no live link, does not start where the step before it ends, or has a wrong number of times
 */
export function walkOf(catalog: Catalog, shapes: GraphShapes, { from, steps }: GraphPathQuery): GraphWalk {
  if (steps.length === 0) throw new RangeError("A path has one step at least");
  const hops: GraphHop[] = [];
  let label: string | undefined;
  let start = "";
  let accept: number[] = [0];
  let state = 0;
  for (const [index, { link: id, toward, min = 1, max = min }] of steps.entries()) {
    const link = catalog.links.find((one) => one.id === id && isLive(one));
    if (link === undefined) throw new RangeError(`Step ${index + 1} of the path names a link that is not live: ${id}`);
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 1 || max < min) throw new RangeError(`Step ${index + 1} of the path needs whole numbers with 1 <= min <= max`);
    if (state + max > MAX_PATH_STEPS) throw new RangeError(`A path has ${MAX_PATH_STEPS} steps at most`);
    const way = wayOf(shapes, catalog, link, toward);
    if (label !== undefined && way.start !== label) throw new RangeError(`Step ${index + 1} of the path does not start at the table where the step before it ends`);
    if (max > 1 && way.start !== way.end) throw new RangeError(`Step ${index + 1} of the path follows a link more than one time, and the link goes to a different table`);
    if (label === undefined) start = way.start;
    const ends: number[] = [];
    for (let times = 1; times <= max; times += 1) {
      const before = times === 1 ? accept : [state];
      state += 1;
      for (const one of before) hops.push({ state: one, next: state, type: way.type, forward: way.forward, label: way.end });
      if (times >= min) ends.push(state);
    }
    accept = ends;
    label = way.end;
  }
  return { label: start, ...(from === undefined ? {} : { from }), hops, accept };
}
