/**
 * The GraphQL schema of a catalog for one caller. The rights come first: a table or a column that the caller cannot read
 * is not in the schema. Thus it is not in an answer, a filter, an order or an introspection, and no error text names it.
 *
 * | Part of the catalog | Part of the schema |
 * | --- | --- |
 * | A table, and the join table of a link | A type, and a field of `Query` with `where`, `order` and `limit`. |
 * | The id of a row | The field `_id`. |
 * | A column of text, a link, a number, a yes-no or a date | A field with a scalar. A field with `!` has a value in each row. |
 * | A `ref` column | A field with the row that it points to. |
 * | The other side of a link | A list of rows, or one row for a link from one to one. |
 * | A table that the caller can write | The fields `<table>_add`, `<table>_change` and `<table>_delete` of `Mutation`. |
 *
 * A column of a different type, for example `json`, a file or a formula, is not in the schema, because `query/1` does not
 * read it. `collections.ts` has the parts of a collection of documents. A character that GraphQL does not permit in a name is `_`.
 */

import { parseQuery, ROW_ID_COLUMN } from "@mark1russell7/coeval/query";
import {
  GraphQLBoolean,
  GraphQLEnumType,
  GraphQLError,
  GraphQLFloat,
  GraphQLID,
  GraphQLInputObjectType,
  GraphQLInt,
  GraphQLList,
  GraphQLNonNull,
  GraphQLObjectType,
  GraphQLScalarType,
  GraphQLSchema,
  GraphQLString,
  type GraphQLEnumValueConfigMap,
  type GraphQLFieldConfig,
  type GraphQLFieldConfigArgumentMap,
  type GraphQLFieldConfigMap,
  type GraphQLFieldResolver,
  type GraphQLInputFieldConfig,
  type GraphQLInputFieldConfigMap,
} from "graphql";
import { REF_TYPE, type ColumnRecord, type TableRecord } from "../catalog/records.js";
import type { Datastore } from "../contract/datastore.js";
import { isDay, schemaOf, type TableView } from "../contract/schema.js";
import { collectionsOf, type FaceCollection, type GraphqlCollections } from "./collections.js";
import { namesWithout } from "./names.js";

/** The limits of one request. */
export interface GraphqlLimits {
  /** The most fields inside each other. The default is 8. */
  readonly depth?: number | undefined;
  /** The most fields, with each fragment in its place. The default is 500. */
  readonly fields?: number | undefined;
  /** The most rows that the request reads, for all its lists. The default is 5000, and 9999 is the most. */
  readonly rows?: number | undefined;
  /** The most tokens of the text. The default is 5000. */
  readonly tokens?: number | undefined;
}

/**
 * An open store for one caller. `may` is the decision of the host about a table, or about a column of it. It has no
 * default, so a host cannot forget it. The rights on rows are a part of the store that the host gives.
 */
export type GraphqlStore = Pick<Datastore, "catalog" | "query" | "data" | "capabilities"> & {
  readonly may: (use: "read" | "write", table: TableRecord, column?: ColumnRecord) => boolean;
  /** The collections of documents that a request can read. Without it, the schema has the tables only. */
  readonly collections?: GraphqlCollections | undefined;
  /** The limits of each request of the caller. A limit that is not there has its default. */
  readonly limits?: GraphqlLimits | undefined;
};

/** One field of a type. The names of the tables and the columns are the names of `query/1`. */
export type FaceField =
  | { readonly kind: "id" }
  | { readonly kind: "cell"; readonly column: ColumnRecord }
  | { readonly kind: "ref"; readonly column: ColumnRecord; readonly table: FaceTable }
  /** The rows of a table whose `ref` column points to this row. */
  | { readonly kind: "back"; readonly column: ColumnRecord; readonly table: FaceTable; readonly one: boolean }
  /** The rows of the other side of a link from many to many. */
  | { readonly kind: "pairs"; readonly join: TableRecord; readonly mine: ColumnRecord; readonly other: ColumnRecord; readonly table: FaceTable };

/** One table of the schema of a caller. */
export interface FaceTable {
  readonly record: TableRecord;
  readonly type: GraphQLObjectType;
  /** Each field by its name in the schema. */
  readonly fields: ReadonlyMap<string, FaceField>;
}

/** The functions that answer the fields of `Query` and `Mutation`. */
export interface FaceResolvers<Context> {
  readonly list: (table: FaceTable) => GraphQLFieldResolver<unknown, Context>;
  readonly documents: (collection: FaceCollection) => GraphQLFieldResolver<unknown, Context>;
  readonly add: (table: FaceTable) => GraphQLFieldResolver<unknown, Context>;
  readonly change: (table: FaceTable) => GraphQLFieldResolver<unknown, Context>;
  readonly remove: (table: FaceTable) => GraphQLFieldResolver<unknown, Context>;
}

/** This function tells if `query/1` can read a table with this name. */
const isQueryTable = (table: string): boolean => parseQuery({ format: "query/1", from: { table } }).ok;

/** The scalar of a day of the calendar. */
const DAY = new GraphQLScalarType<string, string>({
  name: "Date",
  description: "A day of the calendar, for example 2026-02-28",
  parseValue: (value) => {
    if (typeof value === "string" && isDay(value)) return value;
    throw new GraphQLError("A Date is a day of the calendar, for example 2026-02-28");
  },
});

/** The scalar of each type of a column. */
const SCALARS: ReadonlyMap<string, GraphQLScalarType> = new Map<string, GraphQLScalarType>([
  ["text", GraphQLString],
  ["link", GraphQLString],
  ["number", GraphQLFloat],
  ["yes-no", GraphQLBoolean],
  ["date", DAY],
  [REF_TYPE, GraphQLID],
]);

/** This function makes the filter of the cells of a scalar. Each field is an operator of the filter language, with no `$`. */
const filterOf = (name: string, type: GraphQLScalarType): GraphQLInputObjectType => {
  const list = new GraphQLList(type);
  const order: GraphQLInputFieldConfigMap = type === GraphQLBoolean ? {} : { gt: { type }, gte: { type }, lt: { type }, lte: { type } };
  return new GraphQLInputObjectType({ name, description: "The conditions of a cell. Each one must be true", fields: { eq: { type }, ne: { type }, ...order, in: { type: list }, nin: { type: list }, exists: { type: GraphQLBoolean } } });
};

const nonNull = <T extends GraphQLScalarType | GraphQLObjectType | GraphQLEnumType | GraphQLInputObjectType | GraphQLList<GraphQLNonNull<GraphQLObjectType>>>(type: T): GraphQLNonNull<T> => new GraphQLNonNull(type);

/** The names of the types that each schema has. A table with one of these names gets one more `_`. */
const OWN_TYPES = ["Query", "Mutation", "Subscription", "String", "Int", "Float", "Boolean", "ID", DAY.name];

/** This function makes the schema of the caller of a store. It gives nothing when the caller can read no table and no collection. */
export function graphqlSchemaOf<Context>(store: Pick<GraphqlStore, "catalog" | "may" | "collections">, resolvers: FaceResolvers<Context>): GraphQLSchema | undefined {
  const { may } = store;
  const schema = schemaOf(store.catalog);
  const typeName = namesWithout(OWN_TYPES);
  /** A table with the parts that the schema of GraphQL reads late, because two tables can point to each other. */
  interface Draft extends FaceTable {
    readonly view: TableView;
    readonly fields: Map<string, FaceField>;
    readonly columns: readonly ColumnRecord[];
  }
  const tables = new Map<string, Draft>();
  for (const view of schema.byId.values()) {
    const { record } = view;
    if (!may("read", record) || !isQueryTable(record.name)) continue;
    const columns = view.columns.filter((column) => SCALARS.has(column.type) && column.name !== ROW_ID_COLUMN && may("read", record, column));
    const type = new GraphQLObjectType({ name: typeName(record.name), description: record.title, fields: () => outputFields(tables.get(record.id)!) });
    tables.set(record.id, { record, view, type, columns, fields: new Map() });
  }
  const collections = store.collections === undefined ? [] : collectionsOf(store.catalog, store.collections, typeName, SCALARS);
  if (tables.size === 0 && collections.length === 0) return undefined;

  for (const { record, view, columns, fields } of tables.values()) {
    const fieldName = namesWithout([ROW_ID_COLUMN]);
    fields.set(ROW_ID_COLUMN, { kind: "id" });
    for (const column of columns) {
      if (column.type !== REF_TYPE) fields.set(fieldName(column.name), { kind: "cell", column });
      const target = tables.get(view.refs.find((ref) => ref.column === column)?.target ?? "");
      if (target !== undefined) fields.set(fieldName(column.name), { kind: "ref", column, table: target });
    }
    for (const { from, ref } of schema.incoming.get(record.id) ?? []) {
      const source = tables.get(from.record.id);
      if (source?.columns.includes(ref.column) !== true) continue;
      const name = ref.link[ref.column.side!].name;
      if (from.record.kind !== "join") {
        fields.set(fieldName(name ?? from.record.name), { kind: "back", column: ref.column, table: source, one: ref.link.cardinality === "one-to-one" });
        continue;
      }
      const other = from.refs.find(({ column }) => column !== ref.column)!;
      const target = tables.get(other.target);
      if (target !== undefined && source.columns.includes(other.column)) fields.set(fieldName(name ?? target.record.name), { kind: "pairs", join: from.record, mine: ref.column, other: other.column, table: target });
    }
  }

  const filters = new Map([...new Set(SCALARS.values())].map((type) => [type, filterOf(typeName(`${type.name}_filter`), type)]));
  const direction = new GraphQLEnumType({ name: typeName("order_direction"), values: { asc: {}, desc: {} } });
  const lists = new Map([...tables.values()].map((table) => [table, listArguments(table.type.name, "row", cellFields(table))]));

  /** This function gives the name and the column of each field with a cell: an id, a cell or a `ref`. */
  function cellFields({ fields }: FaceTable): [name: string, column: string, type: GraphQLScalarType][] {
    return [...fields].flatMap(([name, field]): [string, string, GraphQLScalarType][] => {
      if (field.kind === "id") return [[name, ROW_ID_COLUMN, GraphQLID]];
      return field.kind === "cell" || field.kind === "ref" ? [[name, field.column.name, SCALARS.get(field.column.type)!]] : [];
    });
  }

  /** This function makes the arguments of a list: a filter, an order and a limit. */
  function listArguments(owner: string, one: "row" | "document", cells: FaceCollection["cells"]): GraphQLFieldConfigArgumentMap {
    const where: GraphQLInputObjectType = new GraphQLInputObjectType({
      name: typeName(`${owner}_filter`),
      description: `The conditions of a ${one}. Each one must be true.${one === "row" ? " A condition of a link is on the id of its row" : ""}`,
      fields: () => {
        const taken = namesWithout(cells.map(([name]) => name));
        const some = { type: new GraphQLList(nonNull(where)) };
        const own = cells.map(([name, column, type]): [string, GraphQLInputFieldConfig] => [name, { type: filters.get(type)!, extensions: { column } }]);
        return { ...Object.fromEntries(own), [taken("_and")]: { ...some, extensions: { logic: "$and" } }, [taken("_or")]: { ...some, extensions: { logic: "$or" } }, [taken("_nor")]: { ...some, extensions: { logic: "$nor" } } };
      },
    });
    // GraphQL permits no enum value with one of these three names.
    const valueName = namesWithout(["true", "false", "null"]);
    const values: GraphQLEnumValueConfigMap = Object.fromEntries(cells.map(([name, column]) => [valueName(name), { value: column }]));
    const column = new GraphQLEnumType({ name: typeName(`${owner}_column`), values });
    const order = new GraphQLInputObjectType({ name: typeName(`${owner}_order`), fields: { column: { type: nonNull(column) }, direction: { type: direction, defaultValue: "asc" } } });
    return { where: { type: where }, order: { type: new GraphQLList(nonNull(order)), description: `The ${one}s with equal cells have the order of their ids` }, limit: { type: GraphQLInt, description: one === "row" ? "The most rows for each parent. Without it, the field gives all the rows" : "The most documents. Without it, the field gives all of them" } };
  }

  /** This function makes the fields of the type of a table. */
  function outputFields(table: Draft): GraphQLFieldConfigMap<unknown, Context> {
    return Object.fromEntries(
      [...table.fields].map(([name, field]): [string, GraphQLFieldConfig<unknown, Context>] => {
        if (field.kind === "id") return [name, { type: nonNull(GraphQLID) }];
        if (field.kind === "ref" || (field.kind === "back" && field.one)) return [name, { type: field.table.type }];
        if (field.kind !== "cell") return [name, { type: rowsOf(field.table), args: lists.get(tables.get(field.table.record.id)!)! }];
        const type = SCALARS.get(field.column.type)!;
        return [name, { type: field.column.required === true ? nonNull(type) : type }];
      }),
    );
  }

  /** This function gives the type of a list of rows. */
  function rowsOf({ type }: FaceTable): GraphQLNonNull<GraphQLList<GraphQLNonNull<GraphQLObjectType>>> {
    return new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(type)));
  }

  const reads: GraphQLFieldConfigMap<unknown, Context> = {};
  const writes: GraphQLFieldConfigMap<unknown, Context> = {};
  for (const collection of collections) {
    const { record, type, cells } = collection;
    reads[type.name] = { type: new GraphQLNonNull(new GraphQLList(new GraphQLNonNull(type))), args: listArguments(type.name, "document", cells), description: record.title, resolve: resolvers.documents(collection) };
  }
  for (const table of tables.values()) {
    const { record, type } = table;
    reads[type.name] = { type: rowsOf(table), args: lists.get(table)!, description: record.title, resolve: resolvers.list(table) };
    if (!may("write", record)) continue;
    const id = { [ROW_ID_COLUMN]: { type: nonNull(GraphQLID) } };
    const cells = [...table.fields].flatMap(([name, field]): [string, ColumnRecord][] => ((field.kind === "cell" || field.kind === "ref") && may("write", record, field.column) ? [[name, field.column]] : []));
    if (cells.length > 0) {
      const fields: GraphQLInputFieldConfigMap = Object.fromEntries(cells.map(([name, column]) => [name, { type: SCALARS.get(column.type)!, extensions: { stored: column.stored } }]));
      const values = new GraphQLInputObjectType({ name: typeName(`${type.name}_values`), description: "The new cells of a row. The value null makes a cell empty. The value of a link is the id of its row", fields });
      const args = { ...id, values: { type: nonNull(values) } };
      writes[`${type.name}_add`] = { type, args, description: "Add a row. A row with the same id refuses the call", resolve: resolvers.add(table) };
      writes[`${type.name}_change`] = { type, args, description: "Change some cells of a row, and give the new row. It gives null when no row has the id", resolve: resolvers.change(table) };
    }
    writes[`${type.name}_delete`] = { type: nonNull(GraphQLBoolean), args: id, description: "Remove a row, and tell if it was there. The delete rules of the links apply", resolve: resolvers.remove(table) };
  }
  return new GraphQLSchema({
    query: new GraphQLObjectType({ name: "Query", fields: reads }),
    ...(Object.keys(writes).length > 0 && { mutation: new GraphQLObjectType({ name: "Mutation", fields: writes }) }),
  });
}
