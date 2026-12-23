/**
 * The operations of a GraphQL service for each of its types. They are the query of many objects, the query of one object, the
 * mutations and the subscriptions. A service gives no such record, so this file finds each one by its name and its types. The
 * host can name an operation that has a different name.
 */

import type { StoreCondition } from "../contract/adapter.js";
import { isTable, needsMore, operationsOf, type GraphqlField, type GraphqlInput, type GraphqlRef, type GraphqlSchema, type GraphqlType } from "./schema.js";

/** The names of the operations of one type, for a service with other names. An operation with no name here is found by its name. */
export interface TypeOperations {
  readonly list?: string | undefined;
  readonly get?: string | undefined;
  /** The mutation that saves an object, new or not. */
  readonly save?: string | undefined;
  readonly create?: string | undefined;
  readonly update?: string | undefined;
  readonly delete?: string | undefined;
  /** The subscriptions that give a new or changed object. */
  readonly changed?: readonly string[] | undefined;
  /** The subscriptions that give a deleted object, or its id. */
  readonly deleted?: readonly string[] | undefined;
}

/** One field of a type that is a cell of a row: a value, or the id of a different object. */
export interface ModelColumn {
  readonly name: string;
  readonly isLink: boolean;
}

/** The query that gives the objects of a type. */
export interface ListQuery {
  readonly field: GraphqlField;
  /** Where the objects are in the result: the result itself, its `nodes`, or the `node` of each of its `edges`. */
  readonly form: "rows" | "nodes" | "edges";
  readonly limit?: GraphqlInput;
  /** The argument of the next page: a cursor, or a count of objects. */
  readonly next?: { readonly by: "cursor" | "count"; readonly input: GraphqlInput };
  readonly filter?: GraphqlInput;
}

/** The operations of one type. */
export interface TypeModel {
  readonly type: GraphqlType;
  readonly columns: readonly ModelColumn[];
  /** The fields of a document that give a row. */
  readonly selection: string;
  /** The query, or the reason why the service gives no list. */
  readonly list: ListQuery | string;
  readonly get?: GraphqlField;
  readonly save?: GraphqlField;
  readonly create?: GraphqlField;
  readonly update?: GraphqlField;
  readonly delete?: GraphqlField;
  readonly changed: readonly GraphqlField[];
  readonly deleted: readonly GraphqlField[];
  /** This field is `true` when the subscriptions tell each new, changed and deleted object. */
  readonly isFeedFull: boolean;
}

/** This function gives a name in small letters with no mark, so `delete_book` and `deleteBook` are equal. */
const plain = (name: string): string => name.replaceAll("_", "").toLowerCase();

/** This function gives the names of many objects of a type. A type with a different plural needs the option `operations`. */
const pluralsOf = (type: string): string[] => [`${type}s`, `${type}es`, ...(type.endsWith("y") ? [`${type.slice(0, -1)}ies`] : [])];

/** The verbs of the mutations. */
const VERBS = {
  save: ["save", "upsert", "set", "put", "createorupdate"],
  create: ["create", "add", "insert", "new"],
  update: ["update", "edit", "patch", "change", "modify"],
  delete: ["delete", "remove", "destroy"],
} as const;

/** The words at the end of the subscriptions. One word of `each` tells a new object and a changed one. */
const EVENTS = { each: ["changed", "saved", "upserted"], made: ["created", "added"], changed: ["updated"], deleted: ["deleted", "removed"] } as const;

/** The arguments of a list. */
const LIMITS = ["first", "limit", "take", "pageSize"];
const COUNTS = ["offset", "skip"];
const CURSORS = ["after", "cursor"];
const FILTERS = ["where", "filter", "filters"];

/** This function gives the fields of a type that are cells of its rows. An object with no id and a list of objects are not. */
function columnsOf(schema: GraphqlSchema, type: GraphqlType): ModelColumn[] {
  return type.fields.flatMap(({ name, type: ref, args }): ModelColumn[] => {
    if (name === "id" || needsMore(args, [])) return [];
    if (ref.kind === "SCALAR" || ref.kind === "ENUM") return [{ name, isLink: false }];
    return !ref.isList && isTable(schema.types.get(ref.name)) ? [{ name, isLink: true }] : [];
  });
}

/** This function reads the form of a query that can give a list of a type, or gives the reason why it is not one. */
function listOf(schema: GraphqlSchema, field: GraphqlField, type: string): ListQuery | string {
  const { args, type: result } = field;
  const page = schema.types.get(result.name);
  const inPage = (name: string): GraphqlRef | undefined => page?.fields.find((one) => one.name === name)?.type;
  const node = schema.types.get(inPage("edges")?.name ?? "")?.fields.find(({ name }) => name === "node")?.type;
  const form = result.name === type && result.isList ? "rows" : inPage("nodes")?.name === type ? "nodes" : node?.name === type ? "edges" : undefined;
  if (form === undefined) return `The query ${field.name} gives no list of ${type}`;
  const argOf = (names: readonly string[]): GraphqlInput | undefined => args.find(({ name }) => names.includes(name));
  const limit = argOf(LIMITS);
  const count = argOf(COUNTS);
  const info = schema.types.get(inPage("pageInfo")?.name ?? "")?.fields.map(({ name }) => name) ?? [];
  const cursor = info.includes("hasNextPage") && info.includes("endCursor") ? argOf(CURSORS) : undefined;
  const filter = args.find(({ name, type: ref }) => FILTERS.includes(name) && ref.kind === "INPUT_OBJECT" && !ref.isList);
  const next = cursor !== undefined ? ({ by: "cursor", input: cursor } as const) : count !== undefined ? ({ by: "count", input: count } as const) : undefined;
  if (needsMore(args, [limit, next?.input].flatMap((one) => (one === undefined ? [] : [one.name])))) return `The query ${field.name} needs an argument that the datastore does not have`;
  // A service can give fewer objects than the limit, so only a next page tells that there are more.
  if (next === undefined && (limit !== undefined || form !== "rows")) return `The query ${field.name} has a limit and no next page, so objects can be missing with no sign`;
  return { field, form, ...(limit === undefined ? {} : { limit }), ...(next === undefined ? {} : { next }), ...(filter === undefined ? {} : { filter }) };
}

/** This function gives the operations of one type. */
function typeModel(schema: GraphqlSchema, type: GraphqlType, own: TypeOperations): TypeModel {
  const word = plain(type.name);
  const queries = operationsOf(schema, "query");
  const mutations = operationsOf(schema, "mutation");
  const subscriptions = operationsOf(schema, "subscription");
  /** This function gives the operation that the host named. */
  const named = (fields: readonly GraphqlField[], name: string): GraphqlField => {
    const found = fields.find((field) => field.name === name);
    if (found === undefined) throw new RangeError(`The service has no operation ${name} for the type ${type.name}`);
    return found;
  };
  const find = (fields: readonly GraphqlField[], name: string | undefined, isGood: (field: GraphqlField) => boolean): GraphqlField | undefined => (name === undefined ? fields.find(isGood) : named(fields, name));
  const manyNames = new Set(pluralsOf(word).flatMap((many) => [many, `all${many}`, `list${many}`, `get${many}`, `find${many}`]).concat([`${word}list`, `${word}connection`, `${word}collection`, `all${word}`, `list${word}`]));

  const lists = queries.filter(({ name }) => (own.list === undefined ? manyNames.has(plain(name)) || pluralsOf(word).some((many) => plain(name) === `${many}connection`) : name === own.list)).map((field) => listOf(schema, field, type.name));
  if (own.list !== undefined) named(queries, own.list);
  const good = lists.filter((one) => typeof one !== "string");
  // A list with a filter reads fewer objects.
  const list = good.find(({ filter }) => filter !== undefined) ?? good[0] ?? (lists[0] as string | undefined) ?? `The service has no query with the name of a list of ${type.name}`;

  const oneNames = new Set([word, `get${word}`, `find${word}`, `${word}byid`, `get${word}byid`, `find${word}byid`]);
  const get = find(queries, own.get, ({ name, type: ref, args }) => oneNames.has(plain(name)) && ref.name === type.name && !ref.isList && args.some((arg) => arg.name === "id" && !arg.type.isList) && !needsMore(args, ["id"]));
  const mutationOf = (kind: keyof typeof VERBS): GraphqlField | undefined => find(mutations, own[kind], ({ name }) => VERBS[kind].some((verb) => [`${verb}${word}`, `${word}${verb}`].includes(plain(name))));
  const subscribed = (ends: readonly string[], isGood: (field: GraphqlField) => boolean): GraphqlField[] =>
    subscriptions.filter((field) => ends.some((end) => [`${word}${end}`, `on${word}${end}`].includes(plain(field.name))) && !needsMore(field.args, []) && isGood(field));
  const isOne = ({ type: ref }: GraphqlField): boolean => ref.name === type.name && !ref.isList;
  const [each, made, edited] = [EVENTS.each, EVENTS.made, EVENTS.changed].map((ends) => subscribed(ends, isOne)) as [GraphqlField[], GraphqlField[], GraphqlField[]];
  const changed = own.changed?.map((name) => named(subscriptions, name)) ?? [...each, ...made, ...edited];
  const deleted = own.deleted?.map((name) => named(subscriptions, name)) ?? subscribed(EVENTS.deleted, (field) => isOne(field) || (field.type.kind === "SCALAR" && !field.type.isList));
  const isChangeTold = own.changed === undefined ? each.length > 0 || (made.length > 0 && edited.length > 0) : changed.length > 0;

  const columns = columnsOf(schema, type);
  const [save, create, update, remove] = [mutationOf("save"), mutationOf("create"), mutationOf("update"), mutationOf("delete")];
  return {
    type,
    columns,
    selection: ["id", ...columns.map(({ name, isLink }) => (isLink ? `${name} { id }` : name))].join(" "),
    list,
    ...(get === undefined ? {} : { get }),
    ...(save === undefined ? {} : { save }),
    ...(create === undefined ? {} : { create }),
    ...(update === undefined ? {} : { update }),
    ...(remove === undefined ? {} : { delete: remove }),
    changed,
    deleted,
    isFeedFull: isChangeTold && deleted.length > 0,
  };
}

/**
 * This function gives the operations of each type with an id, by the name of the type.
 *
 * @throws RangeError when the host names an operation that the service does not have
 */
export function graphqlModel(schema: GraphqlSchema, operations: Readonly<Record<string, TypeOperations>> = {}): ReadonlyMap<string, TypeModel> {
  const roots = [schema.query, schema.mutation, schema.subscription];
  const types = [...schema.types.values()].filter((type) => isTable(type) && !roots.includes(type.name));
  return new Map(types.map((type) => [type.name, typeModel(schema, type, operations[type.name] ?? {})]));
}

/** The names of each operator in the input types of the services. */
const OPERATORS: Readonly<Record<StoreCondition["operator"], readonly string[]>> = {
  $eq: ["eq", "_eq", "equals", "equalTo"],
  $in: ["in", "_in"],
  $gt: ["gt", "_gt", "greaterThan"],
  $gte: ["gte", "_gte", "greaterThanOrEqualTo"],
  $lt: ["lt", "_lt", "lessThan"],
  $lte: ["lte", "_lte", "lessThanOrEqualTo"],
};

/** The place of a value in the arguments of an operation, with its type. */
export interface InputPlace {
  readonly path: readonly string[];
  readonly type: GraphqlRef;
}

/** The highest value of the type `Int`. */
const INT_LIMIT = 2 ** 31;

/** This function gives a value in the form of an input type, or nothing when the type does not have the value. */
export function inputValue(schema: GraphqlSchema, type: GraphqlRef, value: unknown, isId = false): unknown {
  if (type.isList) {
    if (!Array.isArray(value)) return undefined;
    const items = value.map((item) => inputValue(schema, { ...type, isList: false }, item, isId));
    return items.includes(undefined) ? undefined : items;
  }
  switch (type.name) {
    case "Int": {
      const number = isId && typeof value === "string" && /^-?\d{1,10}$/.test(value) ? Number(value) : value;
      return typeof number === "number" && Number.isInteger(number) && number >= -INT_LIMIT && number < INT_LIMIT ? number : undefined;
    }
    case "Float":
      return typeof value === "number" ? value : undefined;
    case "Boolean":
      return typeof value === "boolean" ? value : undefined;
    case "ID":
    case "String":
      return typeof value === "string" ? value : undefined;
    default:
      if (type.kind === "ENUM") return typeof value === "string" && schema.types.get(type.name)?.values.includes(value) ? value : undefined;
      return type.kind === "SCALAR" ? value : undefined;
  }
}

/** This function gives the names of the input of a column. A link can have the id of its object with the name `authorId`. */
const inputNames = ({ name, isLink }: ModelColumn): string[] => (isLink ? [name, `${name}Id`, `${name}_id`, `${name}ID`] : [name]);

/** This function finds the input of a condition in the arguments, or in the fields of an input type. */
function conditionPlace(schema: GraphqlSchema, inputs: readonly GraphqlInput[], column: ModelColumn, operator: StoreCondition["operator"]): InputPlace | undefined {
  const words = OPERATORS[operator];
  for (const name of inputNames(column)) {
    const own = inputs.find((input) => input.name === name);
    const inner = own === undefined ? undefined : schema.types.get(own.type.name);
    if (own !== undefined && inner?.kind === "INPUT_OBJECT" && !own.type.isList) {
      const found = inner.inputs.find((input) => words.includes(input.name));
      if (found !== undefined && !needsMore(inner.inputs, [found.name])) return { path: [name, found.name], type: found.type };
      const deeper = column.isLink && !needsMore(inner.inputs, ["id"]) ? conditionPlace(schema, inner.inputs, { name: "id", isLink: false }, operator) : undefined;
      if (deeper !== undefined) return { ...deeper, path: [name, ...deeper.path] };
    } else if (own !== undefined && operator === "$eq" && !own.type.isList) return { path: [name], type: own.type };
    const joined = inputs.find((input) => words.some((word) => input.name === `${name}_${word}`));
    if (joined !== undefined) return { path: [joined.name], type: joined.type };
  }
  return undefined;
}

/**
 * This function gives the place and the value of a condition in the arguments of a list. For a condition that the service does
 * not take, it gives the reason.
 */
export function filterOf(schema: GraphqlSchema, model: TypeModel, { column: stored, type, operator, value }: StoreCondition): { readonly path: readonly string[]; readonly value: unknown } | string {
  const { list } = model;
  if (typeof list === "string") return list;
  const isId = stored === "_id";
  const column = isId ? { name: "id", isLink: false } : model.columns.find(({ name }) => name === stored);
  if (column === undefined) return `The type ${model.type.name} has no field ${stored}`;
  const isRange = operator !== "$eq" && operator !== "$in";
  if (isRange && type !== "number" && type !== "date") return "A service can have a different order of texts.";
  const { filter, field } = list;
  const fields = filter === undefined ? [] : schema.types.get(filter.type.name)!.inputs;
  const inFilter = conditionPlace(schema, fields, column, operator);
  const place = inFilter === undefined ? conditionPlace(schema, field.args.filter((arg) => arg !== filter), column, operator) : { ...inFilter, path: [filter!.name, ...inFilter.path] };
  if (place === undefined || (inFilter !== undefined && needsMore(fields, [inFilter.path[0]!]))) return `The query ${field.name} has no filter ${operator.slice(1)} for the field ${column.name}`;
  const given = inputValue(schema, place.type, value, isId || column.isLink);
  return given === undefined ? `The filter of the field ${column.name} has the type ${place.type.text}, and the value is not of it` : { path: place.path, value: given };
}

/** The arguments that hold the cells of a mutation, and the arguments that hold only the id of its object. */
const CELL_HOLDERS = ["input", "data", "patch", "set", "object", "values", "fields", "record"];
const ID_HOLDERS = ["where", "key", "by"];

/** This function finds the input of a cell or of the id in the arguments of a mutation. */
export function mutationPlace(schema: GraphqlSchema, model: TypeModel, mutation: GraphqlField, column: ModelColumn | "id"): InputPlace | undefined {
  const word = plain(model.type.name);
  const names = column === "id" ? ["id", ...mutation.args.concat(...mutation.args.map(({ type }) => schema.types.get(type.name)?.inputs ?? [])).map(({ name }) => name).filter((name) => plain(name) === `${word}id`)] : inputNames(column);
  const holders = [...CELL_HOLDERS, ...(column === "id" ? ID_HOLDERS : [])];
  const search = (inputs: readonly GraphqlInput[], depth: number): InputPlace | undefined => {
    const own = names.flatMap((name) => inputs.filter((input) => input.name === name && input.type.kind !== "INPUT_OBJECT"))[0];
    if (own !== undefined) return { path: [own.name], type: own.type };
    if (depth === 0) return undefined;
    for (const { name, type } of inputs) {
      if (type.kind !== "INPUT_OBJECT" || type.isList || !(holders.includes(name) || plain(name) === word)) continue;
      const found = search(schema.types.get(type.name)!.inputs, depth - 1);
      if (found !== undefined) return { ...found, path: [name, ...found.path] };
    }
    return undefined;
  };
  return search(mutation.args, 2);
}
