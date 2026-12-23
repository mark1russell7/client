/**
 * The nodes and the edges of a graph container on a `GraphStore`.
 *
 * - Each kind of nodes is a label, and each relation of a kind of edges is a type of an edge. An edge id is in its kind one time.
 * - Each key, each index and each side of a relation with one node is a part of its kind. A part has one entry node for each
 *   node or edge with its values. The commit of a node or an edge also writes its entries, so the parts are always correct.
 * - The id of the entry of a key is the text of its values, so two entries with the same values cannot be there.
 * - The id of the entry of an index also has the id of its owner. Thus a page of a prefix gives the owners in their order.
 */

import { canonicalHash } from "@mark1russell7/rigor-generators";
import { VersionConflictError, versionConflicts } from "@procedures/client/query";
import type { Catalog } from "../catalog/records.js";
import { byCodePoint } from "../code-points.js";
import type { StoreGraph, StoreGraphEntry } from "../contract/graphs.js";
import { DatastoreRefusal } from "../contract/refusal.js";
import { copyOf } from "../copy.js";
import { keyText } from "../document/check.js";
import { graphForms, onceOf, type GraphForm, type GraphKind } from "./form.js";
import { edgeKey, EDGE_ENDS, nodeKey, rowOf, type GraphRecord, type GraphShape, type GraphShapes, type NodeShape } from "./model.js";
import type { GraphRead, GraphStep, GraphStore } from "./store.js";

/** The value of a node or an edge, with its ends. */
type Content = Pick<StoreGraphEntry, "value" | "ends">;

/** One key, one index or one side of a relation, with its entry nodes. */
interface GraphPart {
  readonly id: string;
  /** The key of the part in the shapes of the store. */
  readonly key: string;
  /** The nodes of the entries. The label has a hash of the definition, so a changed part gets new entries. */
  readonly shape: NodeShape;
  /** This function gives the id of the entry of a node or an edge, or nothing for one that is not in the part. */
  readonly entryOf: (id: string, content: Content) => string | undefined;
  /** The problem of a second node or edge with the same entry. An index has none. */
  readonly problem?: string;
  readonly kind?: "key" | "value";
}

/** The start of the key of each part. No table and no kind has such a key. */
const PART = '["part",';
const partKey = (id: string, ...more: readonly string[]): string => JSON.stringify(["part", id, ...more]);
/** The label of a part that the store holds no more. */
const NO_LABEL = "";

/** This function gives the parts of a kind. */
function partsOf({ form, pairs }: GraphKind): GraphPart[] {
  const part = (id: string, definition: unknown, rest: Pick<GraphPart, "entryOf" | "problem" | "kind">, ...more: readonly string[]): GraphPart => {
    const key = partKey(id, ...more);
    return { id, key, shape: { kind: "node", label: JSON.stringify([key, canonicalHash(definition)]), refs: [] }, ...rest };
  };
  return [
    ...form.keys.map(({ id, fields }) => part(id, fields, { kind: "key", entryOf: (_id, { value }) => keyText(fields, value), problem: "a different node or edge has the values of a key" })),
    ...form.indexes.map(({ id, fields }) =>
      part(id, fields, {
        kind: "value",
        entryOf: (owner, { value }) => {
          const text = keyText(fields, value);
          return text && `${text}${owner}`;
        },
      }),
    ),
    ...pairs.flatMap((pair) => onceOf(pair).map((end) => part(pair.id, end, { entryOf: (_id, { ends }) => (ends!.relation === pair.id ? ends![end] : undefined), problem: "a different edge has the node, and the relation permits one edge" }, end))),
  ];
}

/** This function gives the entry node of an owner. */
const entryNode = (id: string, owner: string): GraphRecord => ({ id, properties: { owner }, ends: {} });

/** One place of the records of a kind: the relation of its edges, and the shape in the store. */
interface Place {
  readonly relation?: string;
  readonly shape: GraphShape;
}

/** This function gives the places of a kind. A relation that the store does not have yet has no edge. */
function placesOf(shapes: GraphShapes, { id, kind, pairs }: GraphKind): Place[] {
  if (kind === "node") return [{ shape: shapes.get(nodeKey(id))! }];
  return pairs.flatMap((pair) => {
    const shape = shapes.get(edgeKey(pair.id));
    return shape === undefined ? [] : [{ relation: pair.id, shape }];
  });
}

/** This function gives the entry of a record of a place. */
function entryAt({ relation }: Place, record: GraphRecord): StoreGraphEntry {
  const { [EDGE_ENDS.from]: from, [EDGE_ENDS.to]: to, ...value } = rowOf(record).values;
  const content: Content = relation === undefined ? { value } : { value, ends: { relation, from: from as string, to: to as string } };
  return { id: record.id, ...content, version: canonicalHash(content) };
}

/** This function gives the record of a node or an edge for its place. */
const graphRecordOf = (id: string, { value, ends }: Content): GraphRecord => ({ id, properties: value, ends: ends === undefined ? {} : { [EDGE_ENDS.from]: ends.from, [EDGE_ENDS.to]: ends.to } });

/** This function makes the nodes and the edges of one container of a graph store. */
export function storeGraphOf(store: GraphStore, shapes: () => GraphShapes, form: () => GraphForm): StoreGraph {
  const kindOf = (id: string): GraphKind => form().kinds.find((kind) => kind.id === id)!;
  /** This function gives the records of some ids of a kind, or a page of them. */
  const entriesOf = async (kind: GraphKind, read: (shape: GraphShape) => Promise<readonly GraphRecord[]>): Promise<StoreGraphEntry[]> => (await Promise.all(placesOf(shapes(), kind).map(async (place) => (await read(place.shape)).map((record) => entryAt(place, record))))).flat();

  /** This function changes one record of a kind and its entries in one commit. It gives `true` when the record was there. */
  const save = async (kind: GraphKind, id: string, next: Content | undefined, expectedVersion?: string | null): Promise<boolean> => {
    const places = placesOf(shapes(), kind);
    const parts = partsOf(kind).map((part) => ({ ...part, now: next === undefined ? undefined : part.entryOf(id, next) }));
    const once = parts.filter(({ problem, now }) => problem !== undefined && now !== undefined);
    const reads: GraphRead[] = [...places.map(({ shape }) => ({ shape, ids: [id] })), ...once.map(({ shape, now }) => ({ shape, ids: [now!] }))];
    let was = false;
    await store.commit(reads, (rows) => {
      const at = places.findIndex((_place, n) => rows[n]!.length > 0);
      const old = at < 0 ? undefined : entryAt(places[at]!, rows[at]![0]!);
      was = old !== undefined;
      if (expectedVersion !== undefined) {
        const conflicts = versionConflicts([[id, expectedVersion]], () => (old === undefined ? { found: false } : { found: true, value: old }), (value) => (value as StoreGraphEntry).version);
        if (conflicts.length > 0) throw new VersionConflictError(conflicts);
      }
      const taken = once.find((_part, n) => rows[places.length + n]!.some(({ properties }) => properties["owner"] !== id));
      if (taken !== undefined) throw new DatastoreRefusal("BAD_ROWS", `A record of a graph breaks a rule of the catalog: ${taken.problem}`, { problems: [{ capability: "unique", table: form().id, row: id, column: kind.id, problem: taken.problem! }] });
      const steps: GraphStep[] = [];
      const target = places.find(({ relation }) => relation === next?.ends?.relation);
      // An edge can move to a different relation of its kind.
      if (old !== undefined && (next === undefined || places[at] !== target)) steps.push({ type: "delete", shape: places[at]!.shape, id });
      if (next !== undefined) steps.push({ type: "set", shape: target!.shape, record: graphRecordOf(id, next) });
      for (const { shape, entryOf, now } of parts) {
        const before = old && entryOf(id, old);
        if (before === now) continue;
        if (before !== undefined) steps.push({ type: "delete", shape, id: before });
        if (now !== undefined) steps.push({ type: "set", shape, record: entryNode(now, id) });
      }
      return steps;
    });
    return was;
  };

  return {
    get: async (kind, id) => (await entriesOf(kindOf(kind), (shape) => store.read({ shape, ids: [id] })))[0],
    set: async (kind, id, entry, { expectedVersion }) => {
      await save(kindOf(kind), id, copyOf(entry), expectedVersion);
    },
    delete: (kind, id) => save(kindOf(kind), id, undefined),
    list: async (kind, page) => (await entriesOf(kindOf(kind), (shape) => store.page(shape, page))).sort((a, b) => byCodePoint(a.id, b.id)).slice(0, page.limit),
    find: async (kindId, index, values, { after, limit }) => {
      const kind = kindOf(kindId);
      const { shape, entryOf } = partsOf(kind).find(({ id }) => id === index)!;
      const { fields } = kind.form.indexes.find(({ id }) => id === index)!;
      // The entry of an empty owner is the start of each entry with the values.
      const prefix = entryOf("", { value: valueWith(fields.map(({ path }) => path), values) })!;
      const owners = (await store.page(shape, { prefix, limit, ...(after === undefined ? {} : { after: `${prefix}${after}` }) })).map(({ properties }) => properties["owner"] as string);
      const found = await entriesOf(kind, (one) => store.read({ shape: one, ids: owners }));
      // A write between the two reads can change a value, so the entry of each record is tested again.
      return found.filter((one) => entryOf(one.id, one) === `${prefix}${one.id}`).sort((a, b) => byCodePoint(a.id, b.id));
    },
    indexes: async () => {
      const held = await store.shapes();
      return form().kinds.flatMap((own) => partsOf(own).flatMap(({ id, key, shape, kind }) => (kind !== undefined && labelOf(held.get(key)) === shape.label ? [{ id, kind }] : [])));
    },
  };
}

/** This function gives a value with one cell at each path. */
function valueWith(paths: readonly (readonly string[])[], cells: readonly unknown[]): Record<string, unknown> {
  const value: Record<string, unknown> = {};
  for (const [n, path] of paths.entries()) {
    let level = value;
    for (const name of path.slice(0, -1)) level = (level[name] ??= {}) as Record<string, unknown>;
    level[path.at(-1)!] = cells[n];
  }
  return value;
}

const labelOf = (shape: GraphShape | undefined): string => (shape?.kind === "node" ? shape.label : NO_LABEL);

/** This function makes the entries of the parts of a catalog, in one commit. A part that did not change costs nothing. */
export async function followParts(store: GraphStore, shapes: GraphShapes, catalog: Catalog): Promise<void> {
  const known = new Map([...(await store.shapes())].filter(([key]) => key.startsWith(PART)));
  const wanted = [...graphForms(catalog).values()].flatMap(({ kinds }) => kinds.flatMap((kind) => partsOf(kind).map((part) => ({ part, places: placesOf(shapes, kind) }))));
  const isWanted = new Set(wanted.map(({ part }) => part.key));
  const gone = [...known].filter(([key, shape]) => !isWanted.has(key) && labelOf(shape) !== NO_LABEL);
  const made = wanted.filter(({ part }) => labelOf(known.get(part.key)) !== part.shape.label);
  if (gone.length + made.length === 0) return;
  const clear = (shape: GraphShape | undefined): GraphStep[] => (shape === undefined || labelOf(shape) === NO_LABEL ? [] : [{ type: "clear", shape }]);
  await store.commit(
    made.flatMap(({ places }) => places.map(({ shape }) => ({ shape }))),
    (rows) => {
      let next = 0;
      return [
        ...gone.flatMap(([stored, shape]): GraphStep[] => [...clear(shape), { type: "shape", stored, shape: { kind: "node", label: NO_LABEL, refs: [] } }]),
        ...made.flatMap(({ part: { key, shape, entryOf }, places }): GraphStep[] => {
          const entries = places.flatMap((place) => rows[next++]!.map((record) => entryAt(place, record)));
          const nodes = entries.flatMap((entry): GraphStep[] => {
            const id = entryOf(entry.id, entry);
            return id === undefined ? [] : [{ type: "set", shape, record: entryNode(id, entry.id) }];
          });
          return [...clear(known.get(key)), ...nodes, { type: "shape", stored: key, shape }];
        }),
      ];
    },
  );
}
