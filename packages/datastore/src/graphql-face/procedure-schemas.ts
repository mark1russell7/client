/** The schemas of the procedures `datastore.graphql.*`. The input and the answer have the names of the GraphQL specification. */

import * as z from "zod";
import type { GraphqlAnswer, GraphqlRequest } from "./request.js";

/** The input of `datastore.graphql.schema`. */
export interface GraphqlSchemaInput {
  /** The id of a store of the host. */
  readonly store: string;
}

/** The output of `datastore.graphql.schema`. */
export type GraphqlSchemaOutput = { readonly ok: true; readonly schema: string } | { readonly ok: false; readonly code: "NOT_FOUND" };

/** The input of `datastore.graphql.query` and `datastore.graphql.mutate`. */
export interface GraphqlRequestInput extends GraphqlSchemaInput, GraphqlRequest {}

const STORE = z.string().min(1).describe("The id of the store");

/** The input schema of `datastore.graphql.schema`. */
export const GraphqlSchemaInputSchema: z.ZodType<GraphqlSchemaInput> = z.strictObject({ store: STORE });

/** The output schema of `datastore.graphql.schema`. */
export const GraphqlSchemaOutputSchema: z.ZodType<GraphqlSchemaOutput> = z.discriminatedUnion("ok", [
  z.object({ ok: z.literal(true), schema: z.string().describe("The schema in the GraphQL schema language. It has only the tables, the collections and the fields that the caller can read") }),
  z.object({ ok: z.literal(false), code: z.literal("NOT_FOUND").describe("The host gives no store with this id to this caller, or the caller can read no table and no collection of it") }),
]) as unknown as z.ZodType<GraphqlSchemaOutput>;

/** The input schema of `datastore.graphql.query` and `datastore.graphql.mutate`. */
export const GraphqlRequestInputSchema: z.ZodType<GraphqlRequestInput> = z.strictObject({
  store: STORE,
  query: z.string().min(1).describe("The text of the GraphQL request"),
  variables: z.record(z.string(), z.unknown()).optional().describe("The values of the variables of the text"),
  operationName: z.string().optional().describe("The operation to start, when the text has two or more"),
});

/** The output schema of `datastore.graphql.query` and `datastore.graphql.mutate`. */
export const GraphqlAnswerSchema: z.ZodType<GraphqlAnswer> = z.object({
  data: z.record(z.string(), z.unknown()).nullable().optional().describe("The answer, with the names of the request. It is not there when the request did not start"),
  errors: z
    .array(
      z.object({
        message: z.string(),
        locations: z.array(z.object({ line: z.number(), column: z.number() })).optional().describe("The places in the text of the request"),
        path: z.array(z.union([z.string(), z.number()])).optional().describe("The place in the answer"),
        extensions: z.looseObject({ code: z.string().describe("The reason, for example TOO_DEEP, TOO_MANY_ROWS, BAD_REQUEST, NOT_FOUND or BAD_ROWS") }),
      }),
    )
    .optional(),
}) as unknown as z.ZodType<GraphqlAnswer>;
