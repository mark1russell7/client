/**
 * The calls of a GraphQL service: the document of an operation, its answer and its errors. The host gives the transport, so
 * this file opens no connection. `graphqlPost` and `graphqlAnswer` are the two ends of a transport over HTTP.
 */

import { isRecord } from "@mark1russell7/optional/read";

/** One request of a service. */
export interface GraphqlRequest {
  readonly query: string;
  readonly variables: Readonly<Record<string, unknown>>;
  readonly operationName: string;
}

/** One error of an answer. */
export interface GraphqlProblem {
  readonly message: string;
  readonly extensions?: Readonly<Record<string, unknown>> | undefined;
}

/** The answer of a service. */
export interface GraphqlAnswer {
  readonly data?: unknown;
  readonly errors?: readonly GraphqlProblem[] | undefined;
}

/** This function sends a query or a mutation, and gives its answer. */
export type GraphqlCall = (request: GraphqlRequest) => Promise<GraphqlAnswer>;

/** This function starts a subscription, and gives the function that stops it. */
export type GraphqlSubscribe = (request: GraphqlRequest, listener: { readonly next: (answer: GraphqlAnswer) => void; readonly error: (error: unknown) => void }) => () => void;

/** The error of a service. The service got the request and refused it. */
export class GraphqlError extends Error {
  override readonly name = "GraphqlError";
  /** The code of the first error, for example `FORBIDDEN`. Without one, it is `GRAPHQL_ERROR`. */
  readonly code: string;
  readonly errors: readonly GraphqlProblem[];

  constructor(errors: readonly GraphqlProblem[]) {
    super(`The service gave an error: ${errors.map(({ message }) => message).join(". ")}`);
    const code = errors[0]?.extensions?.["code"];
    this.code = typeof code === "string" && code !== "" ? code : "GRAPHQL_ERROR";
    this.errors = errors;
  }
}

/** This function gives the data of an answer. An answer with an error and some data is an error too. */
export function dataOf({ data, errors }: GraphqlAnswer): unknown {
  if (errors !== undefined && errors.length > 0) throw new GraphqlError(errors);
  return data;
}

/** The name of the result of an operation in each document. */
const RESULT = "result";

/** This function gives the result of the one operation of an answer. */
export const resultOf = (answer: GraphqlAnswer): unknown => (dataOf(answer) as Readonly<Record<string, unknown>> | null | undefined)?.[RESULT] ?? null;

/** The parts of an operation that its document needs. A field of a root type has them. */
export interface GraphqlOperation {
  readonly name: string;
  readonly args: readonly { readonly name: string; readonly type: { readonly text: string } }[];
}

/** This function makes the request of one operation. Each argument is a variable, so no value is in the document. */
export function requestOf(kind: "query" | "mutation" | "subscription", { name, args }: GraphqlOperation, values: Readonly<Record<string, unknown>>, selection: string): GraphqlRequest {
  const own = args.filter((arg) => arg.name in values);
  const variables = own.length === 0 ? "" : `(${own.map((arg) => `$${arg.name}: ${arg.type.text}`).join(", ")})`;
  const given = own.length === 0 ? "" : `(${own.map((arg) => `${arg.name}: $${arg.name}`).join(", ")})`;
  const operationName = `Datastore_${name}`;
  return { query: `${kind} ${operationName}${variables} { ${RESULT}: ${name}${given}${selection === "" ? "" : ` { ${selection} }`} }`, variables: values, operationName };
}

/** The parts of a request over HTTP. */
export interface GraphqlPost {
  readonly url: string;
  readonly method: "POST";
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string;
}

/** This function makes the HTTP request of a GraphQL request. The caller sends it with its own `fetch`. */
export const graphqlPost = (url: string, request: GraphqlRequest, headers: Readonly<Record<string, string>> = {}): GraphqlPost => ({
  url,
  method: "POST",
  headers: { ...headers, "content-type": "application/json", "accept": "application/graphql-response+json, application/json;q=0.9" },
  body: JSON.stringify(request),
});

/**
 * This function reads the body of an HTTP answer. A service can give a GraphQL error with each status.
 *
 * @throws Error when the body is not a GraphQL answer. The text has the status, and not the body.
 */
export function graphqlAnswer(status: number, body: string): GraphqlAnswer {
  let value: unknown;
  try {
    value = JSON.parse(body);
  } catch {
    value = undefined;
  }
  if (!isRecord(value) || !("data" in value || Array.isArray(value["errors"]))) throw new Error(`The service gave no GraphQL answer. Its HTTP status is ${status}`);
  const errors = Array.isArray(value["errors"]) ? value["errors"].map((one): GraphqlProblem => (isRecord(one) ? { ...one, message: String(one["message"]) } : { message: String(one) })) : undefined;
  return { data: value["data"], ...(errors === undefined ? {} : { errors }) };
}
