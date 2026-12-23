/**
 * A GraphQL request over one open store.
 *
 * - Each list, and each step along a link, is one `query/1` document for all the parents. So one planner and one check of
 *   rights serve GraphQL and SQL, and a list in a list does not read row by row.
 * - The request has limits: its depth, its fields, its tokens and the rows that it reads. A request above a limit is
 *   refused with a code, and no list is cut in silence.
 * - The answer has the form of the GraphQL specification: `data` and `errors`. Each error has a code in `extensions`.
 * - A fault of the store is not an answer. The request throws it, as a query of the datastore does.
 */

import { MAX_QUERY_ROWS, ROW_ID_COLUMN } from "@mark1russell7/coeval/query";
import { isRecord } from "@mark1russell7/optional/read";
import {
  execute,
  getArgumentValues,
  getDirectiveValues,
  getNamedType,
  getOperationAST,
  GraphQLError,
  GraphQLIncludeDirective,
  GraphQLSkipDirective,
  isInputObjectType,
  Kind,
  OperationTypeNode,
  parse,
  printSchema,
  validate,
  type DocumentNode,
  type FieldNode,
  type GraphQLFieldResolver,
  type GraphQLInputObjectType,
  type GraphQLResolveInfo,
  type SelectionNode,
} from "graphql";
import { DatastoreRefusal, isDatastoreRefusal } from "../contract/refusal.js";
import { serial } from "../serial.js";
import { thrownAs } from "../thrown.js";
import { graphqlSchemaOf, type FaceResolvers, type FaceTable, type GraphqlLimits, type GraphqlStore } from "./schema.js";
import { sizeOfRequest } from "./size.js";

/** The defaults of the limits of a request. */
export const GRAPHQL_LIMITS: Readonly<Record<keyof GraphqlLimits, number>> = { depth: 8, fields: 500, rows: 5000, tokens: 5000 };

/** One request, with the names of the GraphQL specification. */
export interface GraphqlRequest {
  readonly query: string;
  readonly variables?: Readonly<Record<string, unknown>> | undefined;
  /** The operation to start, when the text has two or more. */
  readonly operationName?: string | undefined;
}

/** The operations of a request: `query` only reads, and `mutation` writes. */
export type GraphqlOperation = "query" | "mutation";

/** One error of an answer. */
export interface GraphqlProblem {
  readonly message: string;
  readonly locations?: readonly { readonly line: number; readonly column: number }[];
  /** The place of the field in the answer. */
  readonly path?: readonly (string | number)[];
  readonly extensions: Readonly<Record<string, unknown>> & { readonly code: string };
}

/** The answer of a request. An answer with no `data` is of a request that did not start. */
export interface GraphqlAnswer {
  readonly data?: Readonly<Record<string, unknown>> | null;
  readonly errors?: readonly GraphqlProblem[];
}

/** An answer with the facts of its report. The facts have no name and no value. */
export interface GraphqlRun {
  readonly answer: GraphqlAnswer;
  /** The number of fields inside each other. A request that has an error in its text has none. */
  readonly depth?: number;
  /** The rows that the request read. */
  readonly rows: number;
}

/** The longest list of `$in` in the filter language of `query/1`. */
const LIST = 256;

/** The state of one request. */
interface Run {
  readonly store: GraphqlStore;
  /** The rows that the request can still read. */
  left: number;
  readonly most: number;
  /** The faults of the store. */
  readonly faults: unknown[];
  /** One list at a time: thus the count of the rows is correct before each read. */
  readonly inOrder: <T>(task: () => Promise<T>) => Promise<T>;
}

/** The arguments of a list, after GraphQL checked them against the schema. */
interface ListArguments {
  readonly where?: Readonly<Record<string, unknown>> | null;
  readonly order?: readonly { readonly column: string; readonly direction: string | null }[] | null;
  readonly limit?: number | null;
}

/** The parents of a list: the column that has their ids, and the ids. A step from many to many has the join table too. */
interface Parents {
  readonly column: string;
  readonly ids: readonly string[];
  readonly through?: { readonly table: string; readonly other: string };
}

/** One row that a list found: its id, its parent, and its fields by the names of the answer. */
interface Found {
  readonly id: string;
  readonly parent: string;
  readonly node: Record<string, unknown>;
}

/** This function makes an error with a code. */
const refused = (code: string, message: string, more: Readonly<Record<string, unknown>> = {}): GraphQLError => new GraphQLError(message, { extensions: { code, ...more } });

/** This function gives the parts of a list with `LIST` values at most. */
const chunksOf = (ids: readonly string[]): string[][] => Array.from({ length: Math.ceil(ids.length / LIST) }, (_, index) => ids.slice(index * LIST, (index + 1) * LIST));

/** This function gives the fields of selections by their names in the answer. Two fields with one name are one field with the parts of the two. */
function selectedFields(info: GraphQLResolveInfo, nodes: readonly FieldNode[]): Map<string, FieldNode[]> {
  const found = new Map<string, FieldNode[]>();
  const visit = (selections: readonly SelectionNode[]): void => {
    for (const one of selections) {
      if (getDirectiveValues(GraphQLSkipDirective, one, info.variableValues)?.["if"] === true || getDirectiveValues(GraphQLIncludeDirective, one, info.variableValues)?.["if"] === false) continue;
      // Each type is an object, and the validation refuses a fragment of a different type.
      if (one.kind === Kind.FRAGMENT_SPREAD) visit(info.fragments[one.name.value]!.selectionSet.selections);
      else if (one.kind === Kind.INLINE_FRAGMENT) visit(one.selectionSet.selections);
      else {
        const name = one.alias?.value ?? one.name.value;
        found.set(name, [...(found.get(name) ?? []), one]);
      }
    }
  };
  for (const node of nodes) visit(node.selectionSet?.selections ?? []);
  return found;
}

/** This function changes the filter of a caller to a filter of `query/1`. */
function filterOf(type: GraphQLInputObjectType, where: Readonly<Record<string, unknown>>): Record<string, unknown> {
  const fields = type.getFields();
  const parts = Object.entries(where).flatMap(([name, condition]): Record<string, unknown>[] => {
    const { column, logic } = fields[name]!.extensions as { readonly column?: string; readonly logic?: string };
    if (condition === null || condition === undefined) throw refused("BAD_REQUEST", `The filter ${name} is null. For an empty cell, give { eq: null }`);
    if (logic !== undefined) return [{ [logic]: (condition as Readonly<Record<string, unknown>>[]).map((one) => filterOf(type, one)) }];
    const operators = Object.entries(condition).map(([operator, value]) => [`$${operator}`, value]);
    return operators.length === 0 ? [] : [{ [`t.${column}`]: Object.fromEntries(operators) }];
  });
  return parts.length === 1 ? parts[0]! : parts.length === 0 ? {} : { $and: parts };
}

/** This function sends one document to the store, and counts its rows. */
async function rowsOf(run: Run, query: Readonly<Record<string, unknown>>): Promise<readonly Readonly<Record<string, unknown>>[]> {
  const answer = await run.store.query(query);
  if (!answer.ok) throw refused(answer.stopped === "rows" ? "TOO_MANY_ROWS" : "BAD_REQUEST", `The store cannot answer this field: ${answer.problems.map(({ problem }) => problem).join(" ")}`);
  if (answer.rows.length > run.left) throw refused("TOO_MANY_ROWS", `The request reads more than ${run.most} rows. Give a filter or a limit`);
  run.left -= answer.rows.length;
  return answer.rows;
}

/** This function reads the rows of a table with the selected fields. Then it reads each selected link, with one document for all the rows. */
async function readRows(run: Run, info: GraphQLResolveInfo, table: FaceTable, nodes: readonly FieldNode[], args: ListArguments, filter: GraphQLInputObjectType | undefined, parents?: Parents): Promise<readonly Found[]> {
  const picks = [...selectedFields(info, nodes)].flatMap(([name, own]) => {
    const field = table.fields.get(own[0]!.name.value);
    return field === undefined ? [] : [{ name, own, field }];
  });
  const aliases = new Map<string, string>();
  for (const { field } of picks) if ((field.kind === "cell" || field.kind === "ref") && !aliases.has(field.column.name)) aliases.set(field.column.name, `c${aliases.size}`);
  const { where, order, limit } = args;
  if (typeof limit === "number" && (limit < 1 || limit > MAX_QUERY_ROWS)) throw refused("BAD_REQUEST", `The limit is a number from 1 to ${MAX_QUERY_ROWS}`);
  const through = parents?.through;
  const parent = parents === undefined ? undefined : `${through === undefined ? "t" : "j"}.${parents.column}`;
  const own = isRecord(where) ? [filterOf(filter!, where)] : [];
  const target = { table: table.record.name, as: "t" };
  const found: Found[] = [];
  for (const ids of parents === undefined ? [undefined] : chunksOf(parents.ids)) {
    const conditions = [...(ids === undefined ? [] : [{ [parent!]: { $in: ids } }]), ...own];
    // The limit is for each parent, so the store can use it for one parent only.
    const most = Math.min(run.left + 1, ids === undefined || ids.length === 1 ? (limit ?? MAX_QUERY_ROWS) : MAX_QUERY_ROWS);
    const rows = await rowsOf(run, {
      format: "query/1",
      ...(through === undefined ? { from: target } : { from: { table: through.table, as: "j" }, joins: [{ ...target, on: [{ left: `j.${through.other}`, right: `t.${ROW_ID_COLUMN}` }] }] }),
      ...(conditions.length > 0 && { where: conditions.length === 1 ? conditions[0] : { $and: conditions } }),
      order: [...(order ?? []).map(({ column, direction }) => ({ column: `t.${column}`, direction: direction ?? "asc" })), { column: `t.${ROW_ID_COLUMN}` }],
      limit: most,
      select: [{ column: `t.${ROW_ID_COLUMN}`, as: "id" }, ...(parent === undefined ? [] : [{ column: parent, as: "parent" }]), ...[...aliases].map(([column, as]) => ({ column: `t.${column}`, as }))],
    });
    const counts = new Map<string, number>();
    for (const row of rows) {
      const [id, of] = [row["id"] as string, String(row["parent"] ?? "")];
      const count = (counts.get(of) ?? 0) + 1;
      counts.set(of, count);
      if (count > (limit ?? Number.POSITIVE_INFINITY)) continue;
      const cells = picks.map(({ name, field }): [string, unknown] => [name, field.kind === "id" ? id : field.kind === "cell" || field.kind === "ref" ? row[aliases.get(field.column.name)!] : null]);
      found.push({ id, parent: of, node: Object.fromEntries(cells) });
    }
  }
  for (const { name, own: fieldNodes, field } of picks) {
    if (field.kind === "id" || field.kind === "cell") continue;
    if (field.kind === "ref") {
      const ids = [...new Set(found.flatMap(({ node }) => (typeof node[name] === "string" ? [node[name]] : [])))];
      const rows = await readRows(run, info, field.table, fieldNodes, {}, undefined, { column: ROW_ID_COLUMN, ids });
      const byId = new Map(rows.map(({ id, node }) => [id, node]));
      for (const { node } of found) node[name] = byId.get(node[name] as string) ?? null;
      continue;
    }
    const definition = table.type.getFields()[fieldNodes[0]!.name.value]!;
    const ids = [...new Set(found.map(({ id }) => id))];
    const children = await readRows(run, info, field.table, fieldNodes, getArgumentValues(definition, fieldNodes[0]!, info.variableValues), whereType(definition.args), {
      column: field.kind === "back" ? field.column.name : field.mine.name,
      ids,
      ...(field.kind === "pairs" && { through: { table: field.join.name, other: field.other.name } }),
    });
    const byParent = new Map<string, Record<string, unknown>[]>(ids.map((id) => [id, []]));
    for (const { parent: of, node } of children) byParent.get(of)!.push(node);
    for (const { id, node } of found) node[name] = field.kind === "back" && field.one ? (byParent.get(id)![0] ?? null) : byParent.get(id)!;
  }
  return found;
}

/** This function gives the type of the argument `where` of a list. */
function whereType(args: readonly { readonly name: string; readonly type: unknown }[]): GraphQLInputObjectType | undefined {
  const type = getNamedType(args.find(({ name }) => name === "where")?.type as GraphQLInputObjectType | undefined);
  return isInputObjectType(type) ? type : undefined;
}

/** This function gives an error of the store as an error of the answer. A fault goes to `faults`, and then the request throws it. */
function errorOf(run: Run, table: FaceTable, error: unknown): unknown {
  if (error instanceof GraphQLError) return error;
  if (!isDatastoreRefusal(error)) {
    run.faults.push(error);
    return error;
  }
  if (!(error instanceof DatastoreRefusal)) return refused("VERSION_CONFLICT", "A different write changed the row at the same time. Read the row again");
  // A problem names a column only when the caller can read it.
  const names = new Map([...table.fields].flatMap(([name, field]) => (field.kind === "cell" || field.kind === "ref" ? [[field.column.id, name] as const] : [])));
  const problems = error.problems.map(({ column, problem }) => ({ problem, ...(column !== undefined && names.has(column) && { field: names.get(column) }) }));
  return refused(error.code, error.message, { ...(error.capability !== undefined && { capability: error.capability }), ...(problems.length > 0 && { problems }) });
}

/** The arguments of a mutation. */
interface WriteArguments {
  readonly [ROW_ID_COLUMN]: string;
  readonly values: Readonly<Record<string, unknown>>;
}

/** This function makes the functions that answer the fields of `Query` and `Mutation`. */
function resolversOf(): FaceResolvers<Run> {
  type Answer = (run: Run, info: GraphQLResolveInfo, args: never) => Promise<unknown>;
  const guarded =
    (table: FaceTable, answer: Answer): GraphQLFieldResolver<unknown, Run> =>
    (_source, args, run, info) =>
      run.inOrder(async () => {
        try {
          return await answer(run, info, args as never);
        } catch (error) {
          throw errorOf(run, table, error);
        }
      });
  const rowOf = async (run: Run, info: GraphQLResolveInfo, table: FaceTable, id: string): Promise<unknown> => (await readRows(run, info, table, info.fieldNodes, {}, undefined, { column: ROW_ID_COLUMN, ids: [id] }))[0]?.node ?? null;
  /** This function gives the cells of the input by the stored name of each column. */
  const cellsOf = (info: GraphQLResolveInfo, values: WriteArguments["values"]): Record<string, unknown> => {
    const type = getNamedType(info.parentType.getFields()[info.fieldName]!.args.find(({ name }) => name === "values")!.type) as GraphQLInputObjectType;
    return Object.fromEntries(Object.entries(values).map(([name, value]) => [type.getFields()[name]!.extensions["stored"] as string, value]));
  };
  return {
    list: (table) => guarded(table, async (run, info, args: ListArguments) => (await readRows(run, info, table, info.fieldNodes, args, whereType(info.parentType.getFields()[info.fieldName]!.args))).map(({ node }) => node)),
    add: (table) =>
      guarded(table, async (run, info, { [ROW_ID_COLUMN]: id, values }: WriteArguments) => {
        if (id === "") throw refused("BAD_ROWS", "The id of a row is a text with one character or more");
        const data = run.store.data(table.record.id);
        const versions = run.store.capabilities["version"].level !== "none";
        if ((await data.get(id)) !== undefined) throw refused("ROW_EXISTS", "The table has a row with this id. Change the row, or give a different id");
        const cells = Object.fromEntries(Object.entries(cellsOf(info, values)).filter(([, value]) => value !== null));
        await data.write(id, cells, versions ? { expectedVersion: null } : {});
        return rowOf(run, info, table, id);
      }),
    change: (table) =>
      guarded(table, async (run, info, { [ROW_ID_COLUMN]: id, values }: WriteArguments) => {
        // `patch` keeps the other cells, so a cell that the caller cannot read does not get lost.
        const changed = await run.store.data(table.record.id).patch(id, cellsOf(info, values));
        return changed === undefined ? null : rowOf(run, info, table, id);
      }),
    remove: (table) => guarded(table, (run, _info, { [ROW_ID_COLUMN]: id }: WriteArguments) => run.store.data(table.record.id).delete(id)),
  };
}

const RESOLVERS: FaceResolvers<Run> = resolversOf();

/** This function gives the text of the GraphQL schema of a caller. It gives nothing when the caller can read no table. */
export function graphqlSchemaText(store: Pick<GraphqlStore, "catalog" | "may">): string | undefined {
  const schema = graphqlSchemaOf(store, RESOLVERS);
  return schema && printSchema(schema);
}

/** This function gives an error of GraphQL as data. */
function problemOf(error: GraphQLError, code: string): GraphqlProblem {
  const { message, locations, path, extensions } = error.toJSON();
  return { message, ...(locations !== undefined && { locations }), ...(path !== undefined && { path }), extensions: { code, ...extensions } };
}

/** This function parses the text of a request, or gives its error. */
function parsed(text: string, maxTokens: number): DocumentNode | GraphQLError {
  try {
    return parse(text, { maxTokens });
  } catch (error) {
    return thrownAs(error, GraphQLError);
  }
}

/**
 * This function answers a GraphQL request for the caller of a store. The host permits one kind of operation, `query` or
 * `mutation`. Each mutation of a request is a write of its own, in the order of the text.
 *
 * @throws The fault of the store, when a read or a write fails. A refusal is an error of the answer.
 */
export async function runGraphql(store: GraphqlStore, request: GraphqlRequest, permitted: GraphqlOperation): Promise<GraphqlRun> {
  const { limits = {} } = store;
  const most = Math.min(limits.rows ?? GRAPHQL_LIMITS.rows, MAX_QUERY_ROWS - 1);
  const stop = (depth: number | undefined, errors: readonly GraphqlProblem[]): GraphqlRun => ({ answer: { errors }, rows: 0, ...(depth !== undefined && Number.isFinite(depth) && { depth }) });
  const fail = (code: string, message: string, depth?: number): GraphqlRun => stop(depth, [problemOf(new GraphQLError(message), code)]);

  const document = parsed(request.query, limits.tokens ?? GRAPHQL_LIMITS.tokens);
  if (document instanceof GraphQLError) return stop(undefined, [problemOf(document, "BAD_SYNTAX")]);
  const operation = getOperationAST(document, request.operationName);
  if (!operation) return fail("BAD_REQUEST", "Give the name of one operation of the text in operationName");
  if (operation.operation !== (permitted as OperationTypeNode)) return fail("NOT_PERMITTED", `This call starts an operation of the kind ${permitted} only`);

  const { depth, fields } = sizeOfRequest(document, operation.selectionSet);
  const [mostDepth, mostFields] = [limits.depth ?? GRAPHQL_LIMITS.depth, limits.fields ?? GRAPHQL_LIMITS.fields];
  if (depth > mostDepth) return fail("TOO_DEEP", `The request has ${Number.isFinite(depth) ? depth : "endless"} levels of fields, and ${mostDepth} is the most`, depth);
  if (fields > mostFields) return fail("TOO_LARGE", `The request has ${fields} fields, and ${mostFields} is the most`, depth);

  const schema = graphqlSchemaOf(store, RESOLVERS);
  if (schema === undefined) return fail("NO_TABLE", "The caller can read no table of the store", depth);
  if (permitted === "mutation" && !schema.getMutationType()) return fail("BAD_REQUEST", "The caller can write no table of the store", depth);
  const wrong = validate(schema, document);
  if (wrong.length > 0) return stop(depth, wrong.map((error) => problemOf(error, "BAD_REQUEST")));

  const run: Run = { store, left: most, most, faults: [], inOrder: serial() };
  const result = await execute({
    schema,
    document,
    contextValue: run,
    variableValues: request.variables,
    operationName: request.operationName,
    fieldResolver: (source, _args, _run, info) => (source as Readonly<Record<string, unknown>>)[info.path.key],
  });
  if (run.faults.length > 0) throw run.faults[0];
  const started = "data" in result;
  const errors = result.errors?.map((error) => problemOf(error, started ? "BAD_VALUE" : "BAD_REQUEST"));
  return { answer: { ...(started && { data: result.data }), ...(errors !== undefined && { errors }) }, depth, rows: most - run.left };
}
