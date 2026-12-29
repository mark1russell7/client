/**
 * The part of a catalog that a reader sees. A hidden part is a missing part, and no record of the answer names it.
 *
 * - The test of the caller is for a container and for a field of its first level. A nested field goes with the field that holds it.
 * - A record goes with each part that it names. For example, a view that reads a hidden column is not in the part.
 * - A rule of a full record needs each field of its container.
 * - A setting that names a hidden field goes too. So the part of a correct catalog is a correct catalog.
 */

import { readsOfProgram, readsOfQuery } from "@mark1russell7/coeval/query";
import { isLive, type Catalog, type ColumnRecord, type TableRecord } from "../catalog/records.js";
import { refsOf } from "../catalog/shape-refs.js";
import { recordsIn, SHAPE_COLLECTION_NAMES, type ContainerRecord, type FieldRecord, type ShapeCollection, type ShapeRecords } from "../catalog/shapes.js";

/** The test of one container or of one of its fields. The field is a column of a table, or a field of the first level. */
export type CatalogReads = (container: TableRecord | ContainerRecord, field?: ColumnRecord | FieldRecord) => boolean;

/** This function gives the live records of a collection. */
const liveIn = <K extends ShapeCollection>(catalog: Catalog, collection: K): readonly ShapeRecords[K][] => (recordsIn(catalog, collection) as readonly ShapeRecords[K][]).filter(isLive);

/** This function gives the live containers of a catalog that are not a table. */
export const liveContainers = (catalog: Catalog): readonly ContainerRecord[] => liveIn(catalog, "containers");

/** This function gives the live fields of a container that have one parent, in their order. With no parent, they are the fields of the first level. */
export const fieldsUnder = (catalog: Catalog, container: string, parent?: string): readonly FieldRecord[] =>
  liveIn(catalog, "fields")
    .filter((one) => one.container === container && one.parent === parent)
    .sort((one, two) => one.order - two.order);

/** The ids that each live record needs. A record stays only when each of them stays. */
type Needs = ReadonlyMap<string, readonly string[]>;

/** This function gives the ids of some reads. */
const idsOf = (reads: Iterable<{ readonly id: string }>): string[] => Array.from(reads, ({ id }) => id);

/** This function gives the ids that each live record of a catalog needs. A setting, a namespace and a feature have their own rules. */
function needsOf(catalog: Catalog): Needs {
  const tables = catalog.tables.filter(isLive);
  const columns = catalog.columns.filter(isLive);
  // A link needs each column that holds it, and its join table.
  const parts = Map.groupBy([...tables, ...columns].filter(({ link }) => link !== undefined), ({ link }) => link!);
  return new Map<string, readonly string[]>([
    ...tables.map(({ id, query, link }) => [id, [...(link === undefined ? [] : [link]), ...(query === undefined ? [] : idsOf(readsOfQuery(query)))]] as const),
    ...columns.map(({ id, table, link, program }) => [id, [table, ...(link === undefined ? [] : [link]), ...(program === undefined ? [] : idsOf(readsOfProgram(program)))]] as const),
    ...catalog.links.filter(isLive).map(({ id, left, right }) => [id, [left.table, right.table, ...idsOf(parts.get(id) ?? [])]] as const),
    ...SHAPE_COLLECTION_NAMES.filter((one) => one !== "containers" && one !== "namespaces" && one !== "features").flatMap((collection) => liveIn(catalog, collection).map((record) => [record.id, idsOf(refsOf(collection, record))] as const)),
    ...liveContainers(catalog).map(({ id }) => [id, []] as const),
  ]);
}

/** This function gives the ids of the records that the test hides by itself. A record that names one of them goes later. */
function hiddenBy(catalog: Catalog, reads: CatalogReads): string[] {
  const holders = new Map([...catalog.tables.filter(isLive), ...liveContainers(catalog)].map((one) => [one.id, one] as const));
  const isHidden = (container: string, field: ColumnRecord | FieldRecord): boolean => {
    const holder = holders.get(container);
    return holder === undefined || !reads(holder, field);
  };
  return idsOf([
    ...[...holders.values()].filter((one) => !reads(one)),
    ...catalog.columns.filter((one) => isLive(one) && isHidden(one.table, one)),
    ...liveIn(catalog, "fields").filter((one) => one.parent === undefined && isHidden(one.container, one)),
  ]);
}

/** This function gives the ids that stay: it removes each record that needs a missing one, until no record goes. */
function keptIds(needs: Needs, hidden: readonly string[]): ReadonlySet<string> {
  const users = new Map<string, string[]>();
  const missing = new Set(hidden);
  for (const [id, needed] of needs) {
    for (const one of needed) {
      if (needs.has(one)) users.set(one, [...(users.get(one) ?? []), id]);
      else missing.add(id);
    }
  }
  // A set gives each id that comes in during the loop.
  for (const id of missing) for (const user of users.get(id) ?? []) missing.add(user);
  return new Set([...needs.keys()].filter((id) => !missing.has(id)));
}

/** This function gives a container with no setting that names a field outside of the part. */
function settingsOf({ timeLimit, timeField, ...rest }: ContainerRecord, kept: ReadonlySet<string>): ContainerRecord {
  const keepsLimit = timeLimit !== undefined && (timeLimit.field === undefined || kept.has(timeLimit.field));
  return { ...rest, ...(keepsLimit ? { timeLimit } : {}), ...(timeField !== undefined && kept.has(timeField) ? { timeField } : {}) };
}

/** This function gives the records of the shapes that stay. A collection with no record is not in the answer. */
function shapesOf(catalog: Catalog, kept: ReadonlySet<string>): Partial<Catalog> {
  const cells = [...catalog.columns.filter(isLive).map(({ id, table }) => ({ id, container: table })), ...liveIn(catalog, "fields")];
  const cut = new Set(cells.filter(({ id }) => !kept.has(id)).map(({ container }) => container));
  const holders = [...catalog.tables.filter(isLive), ...liveContainers(catalog)];
  const seenSpaces = new Set(holders.filter(({ id }) => kept.has(id)).map(({ namespace }) => namespace));
  const hiddenSpaces = new Set(holders.filter(({ id }) => !kept.has(id)).map(({ namespace }) => namespace));
  const isFull = cut.size === 0 && holders.every(({ id }) => kept.has(id));
  const stays = ({ id }: { readonly id: string }): boolean => kept.has(id);
  const shapes = {
    // A namespace with hidden containers only tells that they are there.
    namespaces: liveIn(catalog, "namespaces").filter(({ id }) => seenSpaces.has(id) || !hiddenSpaces.has(id)),
    containers: liveContainers(catalog).filter(stays).map((one) => settingsOf(one, kept)),
    fields: liveIn(catalog, "fields").filter(stays),
    keys: liveIn(catalog, "keys").filter(stays),
    indexes: liveIn(catalog, "indexes").filter(stays),
    rules: liveIn(catalog, "rules").filter((one) => stays(one) && (one.field !== undefined || !cut.has(one.container))),
    relations: liveIn(catalog, "relations").filter(stays),
    // The text of a feature can name each part of the store, so only a reader of each part gets the features.
    features: isFull ? liveIn(catalog, "features") : [],
  } satisfies { readonly [K in ShapeCollection]: readonly ShapeRecords[K][] };
  return Object.fromEntries(Object.entries(shapes).filter(([, records]) => records.length > 0));
}

/** This function gives the part of a catalog that a reader sees: the live records that `reads` accepts and that name no hidden record. */
export function readablePart(catalog: Catalog, reads: CatalogReads): Catalog {
  const kept = keptIds(needsOf(catalog), hiddenBy(catalog, reads));
  const stays = ({ id }: { readonly id: string }): boolean => kept.has(id);
  return { workspace: catalog.workspace, tables: catalog.tables.filter(stays), columns: catalog.columns.filter(stays), links: catalog.links.filter(stays), ...shapesOf(catalog, kept) };
}

/** One field of a container in the form of a column: its two names, and a plain type. */
export interface PlainField {
  readonly name: string;
  readonly stored: string;
  readonly type: "text" | "number" | "yes-no";
}

/** One container of any shape in the form of a table. */
export interface PlainContainer {
  readonly record: ContainerRecord;
  readonly fields: readonly PlainField[];
}

/** This function gives the plain type of a value. Each type that is not a number and not a yes or no is a text. */
const plainType = ({ value }: FieldRecord): PlainField["type"] => (value?.type === "number" || value?.type === "integer" ? "number" : value?.type === "boolean" ? "yes-no" : "text");

/**
 * This function gives each live container that is not a table with its fields of the first level. A list of rights then names
 * the fields of each shape in one form.
 */
export const plainContainers = (catalog: Catalog): readonly PlainContainer[] =>
  liveContainers(catalog).map((record) => ({ record, fields: fieldsUnder(catalog, record.id).map((field) => ({ name: field.name, stored: field.stored, type: plainType(field) })) }));
