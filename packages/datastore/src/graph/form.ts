/**
 * The form of a graph container: the kinds of its nodes and its edges, as its records in the catalog say. The fields of a
 * kind have the form of a document, so one set of checks is for documents, nodes and edges.
 */

import { canonicalJson } from "@mark1russell7/rigor-generators";
import { isLive, type Cardinality, type Catalog, type CatalogRecord } from "../catalog/records.js";
import { recordsIn, type ContainerRecord, type FieldRecord, type RelationRecord } from "../catalog/shapes.js";
import { addPaths, indexesOf, KEY_TYPES, levelOf, permitsAll, vectorProblems, type DocumentForm, type DocumentPath } from "../document/form.js";

/** Two kinds of nodes that a kind of edges joins: one relation of the graph. An edge goes from its left side to its right side. */
export interface GraphPair {
  /** The id of the relation. */
  readonly id: string;
  /** The id of the kind of the node where the edge starts. */
  readonly from: string;
  /** The id of the kind of the node where the edge ends. */
  readonly to: string;
  readonly cardinality: Cardinality;
}

/** One kind of nodes or edges. */
export interface GraphKind {
  readonly id: string;
  readonly kind: "node" | "edge";
  /** The fields, the keys, the indexes and the rules of the kind. */
  readonly form: DocumentForm;
  /** The pairs of a kind of edges. A kind of nodes has none. */
  readonly pairs: readonly GraphPair[];
}

/** The form of one graph container. */
export interface GraphForm {
  readonly id: string;
  readonly stored: string;
  readonly kinds: readonly GraphKind[];
}

/** This function gives the live records of a container. */
const own = <T extends CatalogRecord & { readonly container: string }>(records: readonly T[], container: string): T[] => records.filter((one) => one.container === container && isLive(one));

/** This function gives the relations of the catalog that are in a graph, with the dropped ones. The rule S1 gives each live one two kinds of nodes. */
export const graphRelations = (catalog: Catalog): readonly RelationRecord[] => {
  const graphs = new Set(recordsIn(catalog, "containers").filter(({ shape }) => shape === "graph").map(({ id }) => id));
  return recordsIn(catalog, "relations").filter(({ right }) => graphs.has(right.container));
};

/** This function gives the pair of a relation of a graph. */
export const pairOf = ({ id, left, right, cardinality }: RelationRecord): GraphPair => ({ id, from: left.part!, to: right.part!, cardinality });

/** This function gives the places of the fields of one kind, by the id of each field. */
function placesOf(level: DocumentForm["fields"]): ReadonlyMap<string, DocumentPath> {
  const paths = new Map<string, DocumentPath>();
  addPaths(paths, level, [], 0);
  return paths;
}

function kindOf(catalog: Catalog, { id, stored, kind }: FieldRecord, container: string): GraphKind {
  const fields = levelOf(recordsIn(catalog, "fields").filter((one) => one.container === container).sort((a, b) => a.order - b.order), id);
  const places = placesOf(fields);
  // A part with fields of two kinds is in no kind, and `graphFormProblems` names it.
  const partsOf = <T extends { readonly id: string; readonly fields: readonly string[] }>(parts: readonly T[]): (Omit<T, "fields"> & { readonly fields: readonly DocumentPath[] })[] =>
    parts.flatMap((part) => (part.fields.every((field) => places.has(field)) ? [{ ...part, fields: part.fields.map((field) => places.get(field)!) }] : []));
  return {
    id,
    kind: kind as GraphKind["kind"],
    form: {
      id,
      stored,
      fields,
      keys: partsOf(own(recordsIn(catalog, "keys"), container)).map((key) => ({ id: key.id, fields: key.fields })),
      indexes: partsOf(indexesOf(catalog, container)).map((index) => ({ id: index.id, kind: index.kind, fields: index.fields })),
      // A rule that names the kind checks the full node or edge.
      rules: own(recordsIn(catalog, "rules"), container).flatMap(({ id: rule, field, schema }) => (field === id ? [{ id: rule, schema }] : places.has(field!) ? [{ id: rule, schema, field: places.get(field!)! }] : [])),
    },
    pairs: graphRelations(catalog).filter((relation) => isLive(relation) && relation.via === id).map(pairOf),
  };
}

const formOf = (catalog: Catalog, { id, stored }: ContainerRecord): GraphForm => ({ id, stored, kinds: own(recordsIn(catalog, "fields"), id).filter(({ kind }) => kind !== "field").map((record) => kindOf(catalog, record, id)) });

const FORMS = new WeakMap<Catalog, ReadonlyMap<string, GraphForm>>();

/** This function gives the forms of the live graph containers of a good catalog, by the id of the container. */
export function graphForms(catalog: Catalog): ReadonlyMap<string, GraphForm> {
  const known = FORMS.get(catalog);
  if (known !== undefined) return known;
  const forms = new Map(recordsIn(catalog, "containers").filter((record) => isLive(record) && record.shape === "graph").map((record) => [record.id, formOf(catalog, record)]));
  FORMS.set(catalog, forms);
  return forms;
}

/** This function gives the problems of the graph containers that no graph store can hold. The rules of a catalog do not find them. */
export function graphFormProblems(catalog: Catalog): string[] {
  const problems: string[] = [];
  for (const { id: container, kinds } of graphForms(catalog).values()) {
    const name = `The container ${container}`;
    problems.push(...vectorProblems(catalog, container));
    const held = new Set(kinds.flatMap(({ form }) => [...form.keys, ...form.indexes, ...form.rules].map(({ id }) => id)));
    for (const { id } of [...own(recordsIn(catalog, "keys"), container), ...indexesOf(catalog, container)]) if (!held.has(id)) problems.push(`${name}: the fields of the key or the index ${id} are not in one kind of nodes or edges.`);
    for (const { id } of own(recordsIn(catalog, "rules"), container)) if (!held.has(id)) problems.push(`${name}: the rule ${id} names no kind of nodes or edges, and no field of one.`);
    for (const { form } of kinds) {
      for (const { id, stored } of form.fields) if (stored.startsWith("_")) problems.push(`${name}: the stored name of the field ${id} starts with _. The store has its own fields with such names.`);
      for (const { id, fields } of [...form.keys, ...form.indexes]) if (fields.some(({ lists, type }) => lists > 0 || !KEY_TYPES.includes(type))) problems.push(`${name}: the key or the index ${id} has a field that is not one text, one number or one yes-no value.`);
      for (const { id, kind } of form.indexes) if (kind === "text") problems.push(`${name}: the index ${id} is an index of the words, and a graph has no such index.`);
    }
  }
  return problems;
}

/** This function gives the problems of a change that a graph store cannot follow. A relation keeps its two sides and its kind of edges. */
export function graphHistoryProblems(before: Catalog, after: Catalog): string[] {
  const sidesOf = ({ left, right, via }: RelationRecord): string => canonicalJson([left, right, via]);
  const known = new Map(graphRelations(before).map((relation) => [relation.id, sidesOf(relation)]));
  return graphRelations(after).flatMap((relation) => {
    const old = known.get(relation.id);
    return old === undefined || old === sidesOf(relation) ? [] : [`The relation ${relation.id} of a graph keeps its two sides and its kind of edges. Make a new relation.`];
  });
}

/** This function tells if a changed kind permits each node or edge that it permitted before. `made` has the ids of the relations of the old catalog. */
export function permitsKind(old: GraphKind, next: GraphKind, made: ReadonlySet<string>): boolean {
  const has = (list: readonly GraphPair[], pair: GraphPair): boolean => list.some((one) => canonicalJson(one) === canonicalJson(pair));
  return permitsAll(old.form, next.form) && old.pairs.every((pair) => has(next.pairs, pair)) && next.pairs.every((pair) => has(old.pairs, pair) || !made.has(pair.id));
}

/** The ends of an edge that can be in only one edge of the relation. The left side of a relation from one to many has the one node. */
export const onceOf = ({ cardinality }: GraphPair): readonly ("from" | "to")[] => (cardinality === "many-to-many" ? [] : cardinality === "one-to-many" ? ["to"] : ["from", "to"]);
