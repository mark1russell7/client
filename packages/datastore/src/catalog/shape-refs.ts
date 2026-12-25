/**
 * The references of the records of the shapes, as data. The rule S4 checks them, and a drop reads them to find the live
 * records that use a record. Thus the two cannot disagree.
 */

import type { Path } from "@mark1russell7/optional/read";
import { isLive, type Catalog, type TableRecord } from "./records.js";
import { recordsIn, SHAPE_COLLECTION_NAMES, SHAPE_COLLECTIONS, type FieldKind, type ShapeCollection, type ShapeRecords } from "./shapes.js";

/** One reference of a record: the id, its path in the record, and what the id names. */
export type ShapeRef =
  /** `rows` is a table record, or a feature of a kind with rows. */
  | { readonly id: string; readonly path: Path; readonly want: "namespace" | "container" | "any container" | "rows" }
  /** A column of a table, or a field of a container, of one of the kinds. */
  | { readonly id: string; readonly path: Path; readonly want: "field"; readonly container: string; readonly kinds: readonly FieldKind[] };

type RefsOf = { readonly [K in ShapeCollection]: (record: ShapeRecords[K]) => readonly ShapeRef[] };

const VALUES: readonly FieldKind[] = ["field"];
const own = (container: string): ShapeRef => ({ id: container, path: ["container"], want: "any container" });
/** This function gives the reference of an optional field, or nothing. */
const optional = (id: string | undefined, ref: (id: string) => ShapeRef): ShapeRef[] => (id === undefined ? [] : [ref(id)]);

const listed = ({ container, fields }: { readonly container: string; readonly fields: readonly string[] }): ShapeRef[] => [own(container), ...fields.map((id, n): ShapeRef => ({ id, path: ["fields", n], want: "field", container, kinds: VALUES }))];

const REFS: RefsOf = {
  namespaces: () => [],
  containers: ({ id: container, namespace, timeLimit, timeField }) => [
    ...optional(namespace, (id) => ({ id, path: ["namespace"], want: "namespace" })),
    ...optional(timeLimit?.field, (id) => ({ id, path: ["timeLimit", "field"], want: "field", container, kinds: VALUES })),
    ...optional(timeField, (id) => ({ id, path: ["timeField"], want: "field", container, kinds: VALUES })),
  ],
  fields: ({ container, parent, of }) => [
    { id: container, path: ["container"], want: "container" },
    ...optional(parent, (id) => ({ id, path: ["parent"], want: "field", container, kinds: ["field", "node", "edge", "type", "operation", "argument"] })),
    ...optional(of, (id) => ({ id, path: ["of"], want: "field", container, kinds: ["type"] })),
  ],
  keys: listed,
  indexes: listed,
  rules: ({ container, field }) => [own(container), ...optional(field, (id) => ({ id, path: ["field"], want: "field", container, kinds: ["field", "node", "edge"] }))],
  relations: ({ left, right, via }) => [
    ...(["left", "right"] as const).flatMap((side): ShapeRef[] => {
      const { container, part } = { left, right }[side];
      return [{ id: container, path: [side, "container"], want: "any container" }, ...optional(part, (id) => ({ id, path: [side, "part"], want: "field", container, kinds: ["field", "node"] }))];
    }),
    { id: via, path: ["via"], want: "field", container: right.container, kinds: ["field", "edge"] },
  ],
  features: ({ container }) => optional(container, (id) => ({ id, path: ["container"], want: "rows" })),
};

/** This function gives the references of one record. */
export function refsOf<K extends ShapeCollection>(collection: K, record: ShapeRecords[K]): readonly ShapeRef[] {
  return REFS[collection](record);
}

/** A live record that names one of the records of a question. */
export interface ShapeUser {
  readonly id: string;
  /** The words for a person, for example `the key "email"`. */
  readonly words: string;
}

/** This function gives the reference of a table to its namespace, or nothing. */
export const namespaceOf = ({ namespace }: TableRecord): readonly ShapeRef[] => optional(namespace, (id) => ({ id, path: ["namespace"], want: "namespace" }));

/** This function gives the live tables of a namespace and the live records of the shapes that name one of the ids. A record of the ids does not count. */
export function usersOf(catalog: Catalog, ids: ReadonlySet<string>): ShapeUser[] {
  const tables = catalog.tables.filter((table) => isLive(table) && !ids.has(table.id) && namespaceOf(table).some(({ id }) => ids.has(id))).map(({ id, name }) => ({ id, words: `the table "${name}"` }));
  const shapes = SHAPE_COLLECTION_NAMES.flatMap((collection) =>
    recordsIn(catalog, collection)
      .filter((record) => isLive(record) && !ids.has(record.id) && refsOf(collection, record).some(({ id }) => ids.has(id)))
      .map(({ id, name }) => ({ id, words: `the ${SHAPE_COLLECTIONS[collection]} "${name}"` })),
  );
  return [...tables, ...shapes];
}
