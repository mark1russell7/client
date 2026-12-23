/** The schema of a GraphQL service, from the answer of its introspection. */

import { isRecord } from "@mark1russell7/optional/read";
import { dataOf, type GraphqlCall } from "./call.js";

/** The kinds of a type of a GraphQL schema that has a name. */
export type GraphqlKind = "SCALAR" | "OBJECT" | "INTERFACE" | "UNION" | "ENUM" | "INPUT_OBJECT";

/** The type of a field or an argument. */
export interface GraphqlRef {
  /** The name of the type, with no list and no `!`. */
  readonly name: string;
  readonly kind: GraphqlKind;
  readonly isList: boolean;
  readonly isRequired: boolean;
  /** The type in a document, for example `[ID!]!`. */
  readonly text: string;
}

/** One argument, or one field of an input type. */
export interface GraphqlInput {
  readonly name: string;
  readonly type: GraphqlRef;
  /** This field is `true` when a call must give a value. */
  readonly isNeeded: boolean;
}

/** One field of a type, or one operation. */
export interface GraphqlField {
  readonly name: string;
  readonly type: GraphqlRef;
  readonly args: readonly GraphqlInput[];
}

/** One type of a schema. */
export interface GraphqlType {
  readonly name: string;
  readonly kind: GraphqlKind;
  readonly fields: readonly GraphqlField[];
  /** The fields of an input type. */
  readonly inputs: readonly GraphqlInput[];
  /** The values of an enum. */
  readonly values: readonly string[];
}

/** The schema of a service: its types by name, and the names of its root types. */
export interface GraphqlSchema {
  readonly types: ReadonlyMap<string, GraphqlType>;
  readonly query?: string;
  readonly mutation?: string;
  readonly subscription?: string;
}

/** A type of a type in the introspection. Seven levels have each list of lists that a service uses. */
const TYPE_REF = Array.from({ length: 7 }).reduce<string>((inner) => `kind name${inner === "" ? "" : ` ofType { ${inner} }`}`, "");

/** The introspection query. A service with no introspection refuses it. */
export const INTROSPECTION_QUERY: string = `query Introspection { __schema { queryType { name } mutationType { name } subscriptionType { name } types { kind name fields { name args { name defaultValue type { ${TYPE_REF} } } type { ${TYPE_REF} } } inputFields { name defaultValue type { ${TYPE_REF} } } enumValues { name } } } }`;

const wrong = (what: string): never => {
  throw new TypeError(`The introspection of the service has a wrong form: ${what}`);
};
const record = (value: unknown, what: string): Readonly<Record<string, unknown>> => (isRecord(value) ? value : wrong(what));
const text = (value: unknown, what: string): string => (typeof value === "string" ? value : wrong(what));
const list = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

/** This function reads the type of a field. */
function refOf(value: unknown): GraphqlRef {
  const { kind, name, ofType } = record(value, "a type is not an object");
  if (kind === "NON_NULL") {
    const inner = refOf(ofType);
    return { ...inner, isRequired: true, text: `${inner.text}!` };
  }
  if (kind === "LIST") {
    const inner = refOf(ofType);
    return { ...inner, isList: true, isRequired: false, text: `[${inner.text}]` };
  }
  const own = text(name, "a type has no name");
  return { name: own, kind: text(kind, "a type has no kind") as GraphqlKind, isList: false, isRequired: false, text: own };
}

/** This function reads an argument or a field of an input type. */
function inputOf(value: unknown): GraphqlInput {
  const { name, type, defaultValue } = record(value, "an argument is not an object");
  const ref = refOf(type);
  return { name: text(name, "an argument has no name"), type: ref, isNeeded: ref.isRequired && typeof defaultValue !== "string" };
}

/**
 * This function reads the data of an introspection.
 *
 * @throws TypeError when the data has a wrong form
 */
export function graphqlSchemaOf(data: unknown): GraphqlSchema {
  const schema = record(record(data, "no data")["__schema"], "no __schema");
  const rootOf = (key: string): string | undefined => (isRecord(schema[key]) ? text(schema[key]["name"], `${key} has no name`) : undefined);
  const types = list(schema["types"]).map((value): GraphqlType => {
    const { kind, name, fields, inputFields, enumValues } = record(value, "a type is not an object");
    return {
      name: text(name, "a type has no name"),
      kind: text(kind, "a type has no kind") as GraphqlKind,
      fields: list(fields).map((one) => {
        const field = record(one, "a field is not an object");
        return { name: text(field["name"], "a field has no name"), type: refOf(field["type"]), args: list(field["args"]).map(inputOf) };
      }),
      inputs: list(inputFields).map(inputOf),
      values: list(enumValues).map((one) => text(record(one, "a value of an enum is not an object")["name"], "a value of an enum has no name")),
    };
  });
  const [query, mutation, subscription] = ["queryType", "mutationType", "subscriptionType"].map(rootOf);
  return { types: new Map(types.map((type) => [type.name, type])), ...(query === undefined ? {} : { query }), ...(mutation === undefined ? {} : { mutation }), ...(subscription === undefined ? {} : { subscription }) };
}

/**
 * This function asks a service for its schema.
 *
 * @throws GraphqlError when the service refuses the introspection
 */
export const readGraphqlSchema = async (call: GraphqlCall): Promise<GraphqlSchema> => graphqlSchemaOf(dataOf(await call({ query: INTROSPECTION_QUERY, variables: {}, operationName: "Introspection" })));

/** This function gives the operations of a root type. */
export const operationsOf = (schema: GraphqlSchema, root: "query" | "mutation" | "subscription"): readonly GraphqlField[] => schema.types.get(schema[root] ?? "")?.fields ?? [];

/** This function tells if an operation or a field needs an argument that is not in a list. */
export const needsMore = (inputs: readonly GraphqlInput[], given: readonly string[]): boolean => inputs.some(({ name, isNeeded }) => isNeeded && !given.includes(name));

/** This function tells if a type is an object with an id. Such a type is a table. */
export const isTable = (type: GraphqlType | undefined): type is GraphqlType => type?.kind === "OBJECT" && type.fields.some(({ name, args }) => name === "id" && !needsMore(args, []));
