/**
 * The procedures `datastore.graphql.*`: the GraphQL schema of a store for a caller, and the answer of a request.
 *
 * The host gives an open store with the rights of the caller. With no such part, each call has the answer `NOT_FOUND`.
 * The engine of GraphQL loads at the first call, so a program that does not use it does not pay for it.
 */

import { createProcedure, pathToKey, type AnyProcedure, type Effects, type ProcedureContext } from "@procedures/client";
import { READ_EFFECTS } from "../document/procedures.js";
import { DATASTORE_ATTRIBUTES, observed, type CallReport } from "../telemetry.js";
import {
  GraphqlAnswerSchema,
  GraphqlRequestInputSchema,
  GraphqlSchemaInputSchema,
  GraphqlSchemaOutputSchema,
  type GraphqlRequestInput,
  type GraphqlSchemaInput,
  type GraphqlSchemaOutput,
} from "./procedure-schemas.js";
import type { GraphqlOperation, GraphqlRun } from "./request.js";
import type { GraphqlStore } from "./schema.js";

/**
 * This function of a host gives an open store with the rights of the caller of the context. It gives `undefined` for a
 * store that is not there and for a caller with no right. The two cases have one answer.
 */
export type GraphqlHost = (place: { readonly store: string; readonly use: "read" | "write" }, context: ProcedureContext) => GraphqlStore | undefined | Promise<GraphqlStore | undefined>;

/** Two adds of one row are not one add: the second one is refused. */
const WRITE_EFFECTS: Effects = { reads: ["datastore"], writes: ["datastore"], idempotent: false, destructive: true };

const NOT_FOUND: GraphqlRun = { rows: 0, answer: { errors: [{ message: "The host gives no such store to this caller", extensions: { code: "NOT_FOUND" } }] } };

/** This function gives the report of a request: counts and codes, and no name, value or text of the request. */
function reportOf(operation: GraphqlOperation, { answer: { errors }, depth, rows }: GraphqlRun): CallReport {
  return {
    outcome: errors === undefined ? "ok" : "problems",
    spanAttributes: {
      [DATASTORE_ATTRIBUTES.graphqlOperation]: operation,
      [DATASTORE_ATTRIBUTES.rows]: rows,
      ...(depth !== undefined && { [DATASTORE_ATTRIBUTES.graphqlDepth]: depth }),
      ...(errors !== undefined && { [DATASTORE_ATTRIBUTES.problems]: errors.length, [DATASTORE_ATTRIBUTES.problemCodes]: [...new Set(errors.map(({ extensions }) => extensions.code))] }),
    },
  };
}

/** This function makes the procedures `datastore.graphql.*` for the stores of a host. */
export function graphqlProcedures(graphqlOf: GraphqlHost | undefined): AnyProcedure[] {
  const schemaPath = ["datastore", "graphql", "schema"];
  /** This function makes the procedure of one kind of operation. */
  const requestProcedure = (name: string, operation: GraphqlOperation, use: "read" | "write", effects: Effects, description: string): AnyProcedure => {
    const path = ["datastore", "graphql", name];
    return createProcedure()
      .path(path)
      .input(GraphqlRequestInputSchema)
      .output(GraphqlAnswerSchema)
      .meta({ description, tags: ["datastore", "graphql", name], args: ["store", "query"], shorts: {}, output: "json", effects })
      .handler(async ({ store: id, ...request }: GraphqlRequestInput, context: ProcedureContext) => {
        const { answer } = await observed(
          pathToKey(path),
          async () => {
            const store = await graphqlOf?.({ store: id, use }, context);
            if (store === undefined) return NOT_FOUND;
            const { runGraphql } = await import("./request.js");
            return runGraphql(store, request, operation);
          },
          (run) => reportOf(operation, run),
        );
        return answer;
      })
      .build();
  };

  return [
    createProcedure()
      .path(schemaPath)
      .input(GraphqlSchemaInputSchema)
      .output(GraphqlSchemaOutputSchema)
      .meta({
        description: "Give the GraphQL schema of a store: a type for each table, with its columns, its links, filters and mutations, and a type for each collection of documents that the host gives. It has only the fields that the caller can read. It reads no row",
        tags: ["datastore", "graphql", "schema"],
        args: ["store"],
        shorts: {},
        output: "json",
        effects: READ_EFFECTS,
      })
      .handler(async ({ store: id }: GraphqlSchemaInput, context: ProcedureContext) =>
        observed(
          pathToKey(schemaPath),
          async (): Promise<GraphqlSchemaOutput> => {
            const store = await graphqlOf?.({ store: id, use: "read" }, context);
            if (store === undefined) return { ok: false, code: "NOT_FOUND" };
            const { graphqlSchemaText } = await import("./request.js");
            const schema = graphqlSchemaText(store);
            return schema === undefined ? { ok: false, code: "NOT_FOUND" } : { ok: true, schema };
          },
          (answer) => (answer.ok ? { outcome: "ok" } : { outcome: "problems", spanAttributes: { [DATASTORE_ATTRIBUTES.problemCodes]: [answer.code] } }),
        ),
      )
      .build(),
    requestProcedure("query", "query", "read", READ_EFFECTS, "Answer a GraphQL query over the tables and the collections of a store. Each list is one query document, so GraphQL and SQL give the same rows. A request that is too deep or reads too many rows is refused with a code. It refuses a mutation"),
    requestProcedure("mutate", "mutation", "write", WRITE_EFFECTS, "Start a GraphQL mutation on the tables of a store: add, change or delete a row by its id. Each mutation of the text is a write of its own, in order. A refused write is an error with a code. It refuses a query"),
  ];
}
