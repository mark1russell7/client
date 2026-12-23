/**
 * The tables that a query reads from the containers of other shapes. The rows are the files of a bucket, the events of a log,
 * the values of a series or the objects of a GraphQL service. The container and its fields give the records of these tables.
 * Thus a query, a plan and a search need no part for a shape.
 *
 * - A derived table has the id of its container or of its type, and a stored name that `placeOf` reads.
 * - A fixed column, for example the time of an event, has a stored name that starts with `$`.
 * - A table of the catalog keeps its name. A derived table with the same name gets the name of its container in front.
 */

import { matchKey } from "@mark1russell7/text/search";
import { isLive, REF_TYPE, type Catalog, type ColumnRecord, type LinkRecord, type TableRecord } from "../catalog/records.js";
import { fieldsOf, recordsIn, type ContainerRecord, type FieldView, type Shape, type ValueType } from "../catalog/shapes.js";

/** Where the rows of a derived table come from. */
export interface TableSource {
  /** The id of the container. */
  readonly container: string;
  /** The stored name of the container. */
  readonly stored: string;
  readonly shape: Shape;
  /** The reason why a write is refused. Without it, the adapter decides. */
  readonly readOnly?: string;
}

/** The derived tables of a catalog, with the source of each one by the id of the table. */
export interface ContainerTables {
  readonly tables: readonly TableRecord[];
  readonly columns: readonly ColumnRecord[];
  readonly links: readonly LinkRecord[];
  readonly sources: ReadonlyMap<string, TableSource>;
}

/** The place of a derived table in its container. */
export interface TablePlace {
  /** The id of the container. */
  readonly container: string;
  /** The stored name of the type. A table of the full container has none. */
  readonly type?: string;
  /** This field is `true` for the readers of an event log. */
  readonly readers?: true;
}

/** The form of the stored name of a derived table. A stored name of a table of the catalog has no such form. */
const PLACE = /^(ctr-[a-z0-9]{10})([/#])(.*)$/su;

/** This function reads the stored name of a derived table. A different stored name gives nothing. */
export function placeOf(stored: string): TablePlace | undefined {
  const [, container, kind, type] = PLACE.exec(stored) ?? [];
  if (container === undefined) return undefined;
  if (kind === "#") return { container, readers: true };
  return type === "" ? { container } : { container, type: type! };
}

/** This function gives the stored name of the table of a full container, or of one of its types. */
export const storedOf = (container: string, type = ""): string => `${container}/${type}`;

/** The most characters of a name in a query. */
const NAME_LIMIT = 40;

/** This function gives the first free name: the name, the longer name, or the longer name with a number. */
function freeName(used: Set<string>, name: string, longer: string, mark: string): string {
  let free = used.has(name) ? longer : name;
  for (let n = 2; used.has(free); n++) free = `${longer.slice(0, NAME_LIMIT - 4)}${mark}${n}`;
  used.add(free);
  return free;
}

/** This function gives a name that a query can have for a table, for example `order-line` for `OrderLine`. */
function tableName(text: string): string {
  const key = matchKey(text.replaceAll(/([a-z0-9])([A-Z])/g, "$1-$2"), "-").normalize("NFKD").replaceAll(/[^a-z0-9-]/g, "");
  return (/^[a-z]/.test(key) ? key : `t-${key}`).slice(0, NAME_LIMIT).replace(/-+$/, "");
}

/** This function gives a name that a query can have for a column. */
function columnName(text: string): string {
  const key = text.replaceAll(/[^A-Za-z0-9_]+/g, "_");
  return (/^[A-Za-z]/.test(key) ? key : `f_${key}`).slice(0, NAME_LIMIT);
}

/** This function gives the type of a column for a type of a value. A list and an object are JSON. */
export function columnTypeOf({ type, format }: ValueType): string {
  if (type === "number" || type === "integer") return "number";
  if (type === "boolean") return "yes-no";
  if (type !== "string") return "json";
  return format === "date" ? "date" : format === "uri" || format === "uri-reference" ? "link" : "text";
}

/** The fixed columns of a table: the name and the type of each one. */
type FixedColumns = Readonly<Record<string, string>>;

/** The fixed columns of the files of a container. */
const FILE_COLUMNS: FixedColumns = { name: "text", folder: "text", type: "text", size: "number", time: "text", metadata: "json" };

/** The fixed columns of the events of one type. The table of all events also has the type and the data. */
const EVENT_COLUMNS: FixedColumns = { time: "text", subject: "text", source: "text", workspace: "text", actor: "text" };

/** The fixed columns of the readers of an event log. The lag is the count of the events after the position. */
const READER_COLUMNS: FixedColumns = { consumer: "text", position: "text", lag: "number", time: "text" };

/** The fixed columns of the values of a series. The hour and the day are for a group. */
const TIME_COLUMNS: FixedColumns = { time: "text", value: "number", hour: "text", day: "date" };

/** The reason why the rows of a shape change in no write. */
const READ_ONLY: Readonly<Partial<Record<Shape, string>>> = {
  file: "The rows are the metadata of files. Write a file through its bucket.",
  event: "An event of a log does not change. The producer appends a new event.",
  time: "The rows are values that a source measured. The datastore only reads them.",
};

/** One derived table before it has a name in a query. */
interface Draft {
  readonly id: string;
  readonly stored: string;
  readonly name: string;
  readonly longer: string;
  readonly title: string;
  readonly fixed: FixedColumns;
  readonly fields: readonly FieldView[];
}

/** This function tells if a type of a GraphQL schema has rows: it is an object with an id. */
const hasRows = (type: FieldView, fields: readonly FieldView[]): boolean => (type.value.type ?? "object") === "object" && type.value.format === undefined && fields.some(({ stored }) => stored === "id");

/** This function tells if a value is not an object and not a list of objects. An enum and a scalar of a service are types with such a value. */
const isScalar = ({ type, items }: ValueType): boolean => (type === "array" ? items === undefined || isScalar(items) : type !== "object");

/** This function gives the tables of one container. */
function draftsOf(catalog: Catalog, { id, name, title, shape }: ContainerRecord): Draft[] {
  const fields = fieldsOf(catalog, id);
  const own = tableName(name);
  const inType = (type: FieldView): FieldView[] => fields.filter(({ kind, parent }) => kind === "field" && parent === type.id);
  const typed = (fixed: FixedColumns): Draft[] =>
    fields
      .filter(({ kind }) => kind === "type")
      .map((type) => ({ id: type.id, stored: storedOf(id, type.stored), name: tableName(type.name), longer: tableName(`${own}-${tableName(type.name)}`), title: type.name, fixed, fields: inType(type) }));
  const whole = (fixed: FixedColumns, more: readonly FieldView[] = []): Draft => ({ id, stored: storedOf(id), name: own, longer: tableName(`${shape}-${own}`), title, fixed, fields: more });
  switch (shape) {
    case "file":
      return [whole(FILE_COLUMNS, fields)];
    case "event":
      return [whole({ type: "text", ...EVENT_COLUMNS, data: "json" }), { ...whole(READER_COLUMNS), id: `${id}.readers`, stored: `${id}#readers`, name: tableName(`${own}-readers`), longer: tableName(`event-${own}-readers`) }, ...typed(EVENT_COLUMNS)];
    case "time":
      return typed(TIME_COLUMNS);
    case "graphql":
      return typed({}).filter((draft) => hasRows(fields.find(({ id: type }) => type === draft.id)!, draft.fields));
    default:
      return [];
  }
}

/** This function gives the tables that a query reads from the live containers of a catalog. */
export function containerTables(catalog: Catalog): ContainerTables {
  const tables: TableRecord[] = [];
  const columns: ColumnRecord[] = [];
  const links: LinkRecord[] = [];
  const sources = new Map<string, TableSource>();
  // A query reads a container of keys by its own name, so that name is not free.
  const keys = recordsIn(catalog, "containers").filter((record) => isLive(record) && record.shape === "key");
  const used = new Set([...catalog.tables.filter(isLive), ...keys].map(({ name }) => name));
  for (const container of recordsIn(catalog, "containers").filter(isLive)) {
    const { shape } = container;
    const readOnly = READ_ONLY[shape];
    const drafts = draftsOf(catalog, container);
    const known = new Set(drafts.map(({ id }) => id));
    // A query has no arguments, so a field that needs one has no column.
    const needsArgument = new Set(fieldsOf(catalog, container.id).filter(({ record }) => "kind" in record && record.kind === "argument" && record.required === true).map(({ parent }) => parent));
    for (const { id, stored, name, longer, title, fixed, fields } of drafts) {
      tables.push({ id, name: freeName(used, name, longer, "-"), title, kind: "table", stored });
      sources.set(id, { container: container.id, stored: container.stored, shape, ...(readOnly === undefined ? {} : { readOnly }) });
      const taken = new Set<string>();
      const add = (column: Pick<ColumnRecord, "id" | "stored" | "type" | "link" | "side">, wanted: string): void => {
        const free = freeName(taken, wanted, columnName(`data_${wanted}`), "_");
        columns.push({ ...column, table: id, name: free, order: columns.length });
      };
      for (const [one, type] of Object.entries(fixed)) add({ id: `${id}.${one}`, stored: `$${one}`, type }, one);
      for (const field of fields) {
        // The id of an object is the id of its row.
        if (shape === "graphql" && field.stored === "id") continue;
        const target = "of" in field.record ? field.record.of : undefined;
        const wanted = columnName(field.name);
        if (needsArgument.has(field.id)) continue;
        if (target === undefined || isScalar(field.value)) add({ id: field.id, stored: field.stored, type: columnTypeOf(field.value) }, wanted);
        else if (known.has(target) && field.value.type !== "array") {
          links.push({ id: field.id, cardinality: "one-to-many", left: { table: target, name: wanted }, right: { table: id }, onDelete: "refuse" });
          add({ id: field.id, stored: field.stored, type: REF_TYPE, link: field.id, side: "left" }, wanted);
        }
      }
    }
  }
  return { tables, columns, links, sources };
}
