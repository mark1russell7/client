/** The parts that a list of rows and a list of documents share: the state of a request, its filter, its limit and its errors. */

import { MAX_QUERY_ROWS, type QueryResult } from "@mark1russell7/coeval/query";
import {
  getDirectiveValues,
  getNamedType,
  GraphQLError,
  GraphQLIncludeDirective,
  GraphQLSkipDirective,
  isInputObjectType,
  Kind,
  type FieldNode,
  type GraphQLInputObjectType,
  type GraphQLResolveInfo,
  type SelectionNode,
} from "graphql";
import type { GraphqlStore } from "./schema.js";

/** The longest list of `$in` in the filter language of `query/1`. */
const LIST = 256;

/** The state of one request. */
export interface Run {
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
export interface ListArguments {
  readonly where?: Readonly<Record<string, unknown>> | null;
  readonly order?: readonly { readonly column: string; readonly direction: string | null }[] | null;
  readonly limit?: number | null;
}

/** This function makes an error with a code. */
export const refused = (code: string, message: string, more: Readonly<Record<string, unknown>> = {}): GraphQLError => new GraphQLError(message, { extensions: { code, ...more } });

/** This function gives the parts of a list with `LIST` values at most. */
export const chunksOf = (ids: readonly string[]): string[][] => Array.from({ length: Math.ceil(ids.length / LIST) }, (_, index) => ids.slice(index * LIST, (index + 1) * LIST));

/** This function gives the fields of selections by their names in the answer. Two fields with one name are one field with the parts of the two. */
export function selectedFields(info: GraphQLResolveInfo, nodes: readonly FieldNode[]): Map<string, FieldNode[]> {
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

/** This function gives the limit of a list, or nothing when the request gives none. */
export function checkedLimit({ limit }: ListArguments): number | undefined {
  if (typeof limit === "number" && (limit < 1 || limit > MAX_QUERY_ROWS)) throw refused("BAD_REQUEST", `The limit is a number from 1 to ${MAX_QUERY_ROWS}`);
  return limit ?? undefined;
}

/** This function changes the filter of a caller to a filter of `query/1`. The source of the columns has the short name `t`. */
export function filterOf(type: GraphQLInputObjectType, where: Readonly<Record<string, unknown>>): Record<string, unknown> {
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

/** This function sends one query to the store, and counts its rows. */
export async function rowsOf(run: Run, ask: (query: Readonly<Record<string, unknown>>) => Promise<QueryResult>, query: Readonly<Record<string, unknown>>): Promise<readonly Readonly<Record<string, unknown>>[]> {
  const answer = await ask(query);
  if (!answer.ok) throw refused(answer.stopped === "rows" ? "TOO_MANY_ROWS" : "BAD_REQUEST", `The store cannot answer this field: ${answer.problems.map(({ problem }) => problem).join(" ")}`);
  if (answer.rows.length > run.left) throw refused("TOO_MANY_ROWS", `The request reads more than ${run.most} rows. Give a filter or a limit`);
  run.left -= answer.rows.length;
  return answer.rows;
}

/** This function gives the type of the argument `where` of a list. */
export function whereType(args: readonly { readonly name: string; readonly type: unknown }[]): GraphQLInputObjectType | undefined {
  const type = getNamedType(args.find(({ name }) => name === "where")?.type as GraphQLInputObjectType | undefined);
  return isInputObjectType(type) ? type : undefined;
}
