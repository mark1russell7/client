/**
 * A fake of a GraphQL service, in memory. It is not a GraphQL server of a product: it has a small parser of a schema and of
 * a document. It answers the introspection query, and it refuses a document with a wrong field, argument or value. Thus a
 * document that the adapter makes wrongly fails a test here.
 */

import type { GraphqlAnswer, GraphqlCall, GraphqlRequest, GraphqlSubscribe } from "../src/graphql/index.js";
import type { Catalog } from "../src/catalog/index.js";
import { recordsIn } from "../src/catalog/index.js";

type Bag = Readonly<Record<string, unknown>>;
interface TypeRef {
  readonly kind: string;
  readonly name: string | null;
  readonly ofType: TypeRef | null;
}
interface Input {
  readonly name: string;
  readonly type: TypeRef;
  readonly defaultValue: string | null;
}
interface Field {
  readonly name: string;
  readonly args: readonly Input[];
  readonly type: TypeRef;
}
interface Type {
  readonly kind: string;
  readonly name: string;
  readonly fields: readonly Field[] | null;
  readonly inputFields: readonly Input[] | null;
  readonly enumValues: readonly { readonly name: string }[] | null;
}

/** The answer of one field. It gets the object that holds the field, and the arguments. */
export type Resolver = (args: Bag, holder: Bag) => unknown;

/** The resolvers by `<type>.<field>`. A field with no resolver gives the field of its object. */
export type Resolvers = Readonly<Record<string, Resolver>>;

/** The error of a resolver, with a code. */
export class FakeError extends Error {
  readonly code: string | undefined;
  constructor(message: string, code?: string) {
    super(message);
    this.code = code;
  }
}

/** A fake service, with the requests that it got. */
export interface FakeService {
  readonly call: GraphqlCall;
  readonly subscribe: GraphqlSubscribe;
  readonly requests: GraphqlRequest[];
  /** This method gives a value to each subscription of a field. */
  publish(field: string, value: unknown): void;
  /** This method gives an error to each subscription. */
  fail(error: unknown): void;
  /** The count of the open subscriptions. */
  readonly open: () => number;
}

/** The tokens of a text, with a cursor. */
function reader(text: string) {
  const tokens = text.replaceAll(/#.*$/gm, "").match(/"[^"]*"|\.\.\.|[A-Za-z_]\w*|-?\d+(?:\.\d+)?|[{}()[\]:!=$|&]/g) ?? [];
  let at = 0;
  const peek = (): string | undefined => tokens[at];
  const next = (): string => {
    const token = tokens[at++];
    if (token === undefined) throw new FakeError("Syntax Error: the text ends too soon", "GRAPHQL_PARSE_FAILED");
    return token;
  };
  const take = (token: string): boolean => (peek() === token ? ((at += 1), true) : false);
  const need = (token: string): void => {
    const found = next();
    if (found !== token) throw new FakeError(`Syntax Error: Expected ${token}, found ${found}`, "GRAPHQL_PARSE_FAILED");
  };
  /** This function reads the parts between two tokens. */
  const many = <T>(open: string, close: string, one: () => T): T[] => {
    const list: T[] = [];
    if (!take(open)) return list;
    while (!take(close)) list.push(one());
    return list;
  };
  return { peek, next, take, need, many };
}

const SCALARS = ["ID", "String", "Int", "Float", "Boolean"];

/** This function reads the text of a schema. */
function typesOf(sdl: string): Map<string, Type> {
  const { peek, next, take, need, many } = reader(sdl);
  const types = new Map<string, Type>();
  const add = (kind: string, name: string, parts: Partial<Type> = {}): void => void types.set(name, { kind, name, fields: null, inputFields: null, enumValues: null, ...parts });
  SCALARS.forEach((name) => add("SCALAR", name));
  const ref = (): TypeRef => {
    let type: TypeRef;
    if (take("[")) {
      type = { kind: "LIST", name: null, ofType: ref() };
      need("]");
    } else {
      const name = next();
      // The kind of a type that comes later in the text is not known here.
      type = { get kind() { return types.get(name)!.kind; }, name, ofType: null };
    }
    return take("!") ? { kind: "NON_NULL", name: null, ofType: type } : type;
  };
  const input = (): Input => {
    const name = next();
    need(":");
    return { name, type: ref(), defaultValue: take("=") ? next() : null };
  };
  const field = (): Field => {
    const name = next();
    const args = many("(", ")", input);
    need(":");
    return { name, args, type: ref() };
  };
  while (peek() !== undefined) {
    const word = next();
    const name = next();
    if (word === "scalar") add("SCALAR", name);
    else if (word === "enum") add("ENUM", name, { enumValues: many("{", "}", () => ({ name: next() })) });
    else if (word === "input") add("INPUT_OBJECT", name, { inputFields: many("{", "}", input) });
    else if (word === "union") {
      need("=");
      do next();
      while (take("|"));
      add("UNION", name);
    } else {
      // The names after `implements` have no part in the introspection query of the adapter.
      while (peek() !== "{") next();
      add(word === "interface" ? "INTERFACE" : "OBJECT", name, { fields: many("{", "}", field) });
    }
  }
  return types;
}

/** One field of a document. */
interface Selected {
  readonly alias: string;
  readonly name: string;
  readonly args: Readonly<Record<string, string>>;
  readonly inner: readonly Selected[];
}

/** This function reads a document of the adapter. Each argument is a variable. */
function documentOf(query: string) {
  const { peek, next, take, need, many } = reader(query);
  const kind = next();
  const name = next();
  const typeText = (): string => {
    const text = take("[") ? `[${typeText()}` : next();
    const closed = text.startsWith("[") ? (need("]"), `${text}]`) : text;
    return take("!") ? `${closed}!` : closed;
  };
  const variables = Object.fromEntries(many("(", ")", () => (need("$"), [next(), (need(":"), typeText())] as [string, string])));
  const select = (): Selected => {
    const first = next();
    const own = take(":") ? next() : first;
    const args = Object.fromEntries(many("(", ")", () => [next(), (need(":"), need("$"), next())] as [string, string]));
    return { alias: first, name: own, args, inner: many("{", "}", select) };
  };
  const inner = many("{", "}", select);
  if (peek() !== undefined) throw new FakeError(`Syntax Error: Unexpected ${peek()}`, "GRAPHQL_PARSE_FAILED");
  return { kind, name, variables, inner };
}

const refText = (type: TypeRef): string => (type.kind === "NON_NULL" ? `${refText(type.ofType!)}!` : type.kind === "LIST" ? `[${refText(type.ofType!)}]` : type.name!);
const namedOf = (type: TypeRef): string => type.name ?? namedOf(type.ofType!);
const bad = (message: string): never => {
  throw new FakeError(message, "GRAPHQL_VALIDATION_FAILED");
};

/** This function makes a fake service from the text of its schema and its resolvers. */
export function fakeGraphql(sdl: string, resolvers: Resolvers): FakeService {
  const types = typesOf(sdl);
  const requests: GraphqlRequest[] = [];
  const open = new Set<{ readonly field: Selected; readonly next: (answer: GraphqlAnswer) => void; readonly error: (error: unknown) => void }>();
  /** The values of the subscriptions go out one after the other. */
  let sending = Promise.resolve();
  const named = (name: string) => (types.has(name) ? { name } : null);
  const introspection = { queryType: named("Query"), mutationType: named("Mutation"), subscriptionType: named("Subscription"), types: [...types.values()] };

  /** This function checks a value of a variable against its type, as a server does. */
  const check = (type: TypeRef, value: unknown, path: string): void => {
    if (type.kind === "NON_NULL") return value === null || value === undefined ? bad(`${path} of the type ${refText(type)} has no value`) : check(type.ofType!, value, path);
    if (value === null || value === undefined) return;
    if (type.kind === "LIST") return void (Array.isArray(value) ? value : [value]).forEach((item) => check(type.ofType!, item, path));
    const { kind, enumValues, inputFields } = types.get(type.name!)!;
    if (kind === "INPUT_OBJECT") {
      const known = new Set(inputFields!.map(({ name }) => name));
      for (const name of Object.keys(value)) if (!known.has(name)) bad(`${path} has no field ${name} in the type ${type.name}`);
      for (const one of inputFields!) if (one.defaultValue === null) check(one.type, (value as Bag)[one.name], `${path}.${one.name}`);
      return;
    }
    const isGood = {
      ID: typeof value === "string" || Number.isInteger(value),
      String: typeof value === "string",
      Boolean: typeof value === "boolean",
      Float: typeof value === "number",
      Int: Number.isInteger(value) && Math.abs(value as number) <= 2 ** 31,
    }[type.name!];
    if (!(isGood ?? (enumValues === null || enumValues.some(({ name }) => name === value)))) bad(`${path} cannot have the value ${JSON.stringify(value)} for the type ${refText(type)}`);
  };

  /** This function completes a value with the fields of a selection. */
  const complete = async (typeName: string | undefined, value: unknown, inner: readonly Selected[], variables: Bag): Promise<unknown> => {
    if (value === null || value === undefined) return null;
    if (Array.isArray(value)) return Promise.all(value.map((item) => complete(typeName, item, inner, variables)));
    const isLeaf = typeName === undefined ? typeof value !== "object" : ["SCALAR", "ENUM"].includes(types.get(typeName)!.kind);
    if (isLeaf !== (inner.length === 0)) return bad(isLeaf ? `The type ${typeName} has no fields` : `A value of the type ${typeName} needs a selection of fields`);
    if (isLeaf) return value;
    const entries = inner.map(async (one) => [one.alias, await resolve(typeName, value as Bag, one, variables)] as const);
    return Object.fromEntries(await Promise.all(entries));
  };
  const resolve = async (typeName: string | undefined, holder: Bag, { name, args, inner }: Selected, variables: Bag): Promise<unknown> => {
    // The objects of the introspection have no type here.
    if (typeName === undefined) return complete(undefined, holder[name], inner, variables);
    if (name === "__typename") return holder["__typename"] ?? typeName;
    if (name === "__schema") return complete(undefined, introspection, inner, variables);
    const field = types.get(typeName)!.fields?.find((one) => one.name === name) ?? bad(`Cannot query field "${name}" on type "${typeName}"`);
    for (const given of Object.keys(args)) if (!field.args.some((one) => one.name === given)) bad(`Unknown argument "${given}" on field "${typeName}.${name}"`);
    const values: Record<string, unknown> = {};
    for (const one of field.args) {
      const value = args[one.name] === undefined ? undefined : variables[args[one.name]!];
      if (one.defaultValue === null) check(one.type, value, one.name);
      if (value !== undefined) values[one.name] = value;
    }
    const own = resolvers[`${typeName}.${name}`];
    return complete(namedOf(field.type), own === undefined ? holder[name] : await own(values, holder), inner, variables);
  };

  const problem = (error: unknown): GraphqlAnswer => ({ data: null, errors: [{ message: (error as Error).message, ...(error instanceof FakeError && error.code !== undefined ? { extensions: { code: error.code } } : {}) }] });
  const prepare = ({ query, operationName, variables: values }: GraphqlRequest) => {
    const document = documentOf(query);
    if (document.name !== operationName) bad(`Unknown operation named "${operationName}"`);
    for (const name of Object.keys(values)) if (!(name in document.variables)) bad(`The variable ${name} is not in the document`);
    return document;
  };
  return {
    requests,
    open: () => open.size,
    call: async (request) => {
      requests.push(request);
      try {
        const { kind, inner } = prepare(request);
        const data: Record<string, unknown> = {};
        for (const one of inner) data[one.alias] = await resolve(kind === "query" ? "Query" : "Mutation", {}, one, request.variables);
        return { data };
      } catch (error) {
        return problem(error);
      }
    },
    subscribe: (request, { next, error }) => {
      const field = prepare(request).inner[0]!;
      if (!types.get("Subscription")!.fields!.some(({ name }) => name === field.name)) bad(`The type Subscription has no field ${field.name}`);
      const one = { field, next, error };
      open.add(one);
      return () => void open.delete(one);
    },
    publish: (name, value) => {
      for (const { field, next } of open) {
        if (field.name !== name) continue;
        sending = sending.then(() => resolve("Subscription", { [name]: value }, field, {})).then((result) => next({ data: { [field.alias]: result } }), (error: unknown) => next(problem(error)));
      }
    },
    fail: (error) => {
      for (const one of open) one.error(error);
    },
  };
}

/** The type of the service for each type of a column. */
const COLUMN_TYPES: Readonly<Record<string, string>> = { "text": "String", "number": "Float", "yes-no": "Boolean", "date": "Date", "link": "String" };

const upper = (text: string): string => `${text[0]!.toUpperCase()}${text.slice(1)}`;
const lower = (text: string): string => `${text[0]!.toLowerCase()}${text.slice(1)}`;

/** A fake service for a catalog, and the type of each table of the catalog. */
export interface CatalogService extends FakeService {
  readonly types: Readonly<Record<string, string>>;
}

/**
 * This function makes a service with a type for each table and each GraphQL type of a catalog. Each type has a list with
 * a filter and pages, a query of one object, a mutation that saves, a mutation that deletes, and two subscriptions.
 */
export function serviceOf(catalog: Catalog): CatalogService {
  const linked = new Map(catalog.links.map(({ id, left, right }) => [id, { left: left.table, right: right.table }]));
  const tableType = new Map(catalog.tables.map(({ id, name }) => [id, upper(name)]));
  const fields = recordsIn(catalog, "fields");
  const service = new Set(recordsIn(catalog, "containers").filter(({ shape }) => shape === "graphql").map(({ id }) => id));
  const typeName = (id: string): string => fields.find((one) => one.id === id)!.stored;
  const all: [name: string, fields: [name: string, type: string, isLink: boolean][]][] = [
    ...catalog.tables.map(({ id }): (typeof all)[number] => [
      tableType.get(id)!,
      catalog.columns.filter(({ table }) => table === id).map(({ stored, type, link, side, dropped }) => (link === undefined ? [stored, dropped === true ? "JSON" : (COLUMN_TYPES[type] ?? "JSON"), false] : [stored, tableType.get(linked.get(link)![side!])!, true])),
    ]),
    ...fields.filter(({ kind, container }) => kind === "type" && service.has(container)).map(({ id, stored }): (typeof all)[number] => [
      stored,
      fields.filter(({ parent, stored: own }) => parent === id && own !== "id").map(({ stored: own, value, of }) => (of === undefined ? [own, value?.type === "integer" ? "Int" : "String", false] : [own, typeName(of), true])),
    ]),
  ];
  const sdl = ["scalar JSON scalar Date input IdFilter { eq: ID in: [ID!] } input TextFilter { eq: String in: [String!] }"];
  const roots: Record<"Query" | "Mutation" | "Subscription", string[]> = { Query: [], Mutation: [], Subscription: [] };
  const resolvers: Record<string, Resolver> = {};
  const data = new Map<string, Map<string, Bag>>();
  const publish: { now?: FakeService["publish"] } = {};
  for (const [name, own] of all) {
    const rows = new Map<string, Bag>();
    data.set(name, rows);
    const one = lower(name);
    const filters = own.filter(([, type]) => type === "String").map(([field]) => `${field}: TextFilter`);
    sdl.push(`type ${name} { id: ID! ${own.map(([field, type]) => `${field}: ${type}`).join(" ")} }`);
    sdl.push(`input ${name}Input { id: ID! ${own.map(([field, type, isLink]) => `${field}: ${isLink ? "ID" : type}`).join(" ")} } input ${name}Filter { id: IdFilter ${filters.join(" ")} }`);
    roots.Query.push(`${one}(id: ID!): ${name} ${one}s(where: ${name}Filter, limit: Int, offset: Int): [${name}!]!`);
    roots.Mutation.push(`save${name}(input: ${name}Input!): ${name}! delete${name}(id: ID!): Boolean!`);
    roots.Subscription.push(`${one}Saved: ${name}! ${one}Deleted: ID!`);
    resolvers[`Query.${one}`] = ({ id }) => rows.get(id as string);
    resolvers[`Query.${one}s`] = ({ where = {}, limit = 1000, offset = 0 }) => {
      const tests = Object.entries(where as Record<string, { eq?: string; in?: string[] }>);
      const found = [...rows.values()].filter((row) => tests.every(([field, test]) => (test.eq === undefined || row[field] === test.eq) && (test.in?.includes(row[field] as string) ?? true)));
      return found.slice(offset as number, (offset as number) + (limit as number));
    };
    resolvers[`Mutation.save${name}`] = ({ input }) => {
      const row = input as Bag;
      const saved = { ...rows.get(row["id"] as string), ...row };
      rows.set(row["id"] as string, saved);
      publish.now!(`${one}Saved`, saved);
      return saved;
    };
    resolvers[`Mutation.delete${name}`] = ({ id }) => {
      const isGone = rows.delete(id as string);
      if (isGone) publish.now!(`${one}Deleted`, id);
      return isGone;
    };
    for (const [field, type, isLink] of own) if (isLink) resolvers[`${name}.${field}`] = (_args, row) => data.get(type)!.get(row[field] as string);
  }
  const fake = fakeGraphql([...sdl, ...Object.entries(roots).map(([name, parts]) => `type ${name} { ${parts.join(" ")} }`)].join("\n"), resolvers);
  publish.now = fake.publish;
  return { ...fake, types: Object.fromEntries(catalog.tables.map(({ id, stored }) => [stored, tableType.get(id)!])) };
}
